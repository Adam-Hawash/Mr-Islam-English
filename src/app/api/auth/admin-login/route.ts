import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  isAdminEmail,
  ADMIN_PASSWORD_RAW,
  ADMIN_EMAILS,
  squash,
} from "@/lib/admin-config";
import {
  issueToken,
  setSessionCookie,
  loginRateLimit,
  rateLimited,
  logAuthFailure,
  audit,
  ensureSecuritySchema,
  verifyPassword,
  hashPassword,
} from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * الخطوة الثانية — صفحة «دخول المشرفين»:
 * البريد الإلكتروني + كلمة السر → جلسة موقّعة httpOnly → لوحة التحكم
 *
 * (2026-س) إصلاح أمني جذري:
 *   - القديم: بيانات الأدمن متكتبة نص صريح في الكود (متسربة في git)
 *     وكوكي جلسة ثابت معروف للعامة.
 *   - جديد: صف Admin في قاعدة البيانات بكلمة سر bcrypt + جلسة موقّعة HMAC.
 *   - التهيئة الأولى: لو جدول Admin فاضي بننشئ صف الأدمن من متغيرات البيئة
 *     ADMIN_EMAIL + ADMIN_PASSWORD (المطلوبة في الإنتاج)، ولو مفيش بيئة
 *     بنستخدم بيانات الدخول القديمة مرة واحدة **مع إجبار تغيير كلمة السر**
 *     من صفحة الإعدادات (لأن القديمة كانت مكشوفة).
 */
export async function POST(req: NextRequest) {
  try {
    await ensureSecuritySchema();

    const body = await req.json().catch(() => ({}));
    const email = String(body?.email ?? "");
    const password = String(body?.password ?? "");

    // (2026-س) حد المحاولات: 10/دقيقة لكل IP وكل حساب
    const rl = loginRateLimit(req, "admin:" + squash(email));
    if (!rl.ok) {
      await audit({
        actor: "admin",
        action: "rate_limited",
        target: email.slice(0, 80),
        ip: undefined,
      });
      return rateLimited(rl.retryAfter);
    }

    // ===== تحميل صفوف الأدمن من قاعدة البيانات =====
    // (2026-س) أي صف أدمن موجود فعليًا في قاعدة البيانات يقدر يدخل —
    // والبوابة القديمة (isAdminEmail) بتطبق بس عند التهيئة الأولى.
    let adminRows: any[] = [];
    try {
      adminRows = await db.$queryRawUnsafe(
        "SELECT id, email, password, name, mustResetPassword FROM Admin"
      );
    } catch (e) {
      adminRows = [];
    }
    if (!adminRows || adminRows.length === 0) {
      const envEmail = (process.env.ADMIN_EMAIL || "").trim();
      const envPassword = process.env.ADMIN_PASSWORD || "";
      if (envEmail && envPassword.length >= 4) {
        // (2026-س) التهيئة الأولى من متغيرات البيئة — الطريق المفضل للإنتاج
        await db.$executeRawUnsafe(
          "INSERT INTO Admin (id, email, password, name, createdAt, updatedAt) VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
          randomBytes(16).toString("hex"),
          envEmail,
          hashPassword(envPassword),
          "Admin"
        );
        await audit({ actor: "system", action: "admin_seed_env", details: "أول صف أدمن من متغيرات البيئة" });
      } else {
        // بيانات الدخول القديمة (نفس السلوك السابق) + إجبار تغيير كلمة السر
        // لأنها كانت متكتبة نص صريح ومتسربة من الريبو.
        await db.$executeRawUnsafe(
          "INSERT INTO Admin (id, email, password, name, mustResetPassword, createdAt, updatedAt) VALUES (?, ?, ?, ?, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
          randomBytes(16).toString("hex"),
          ADMIN_EMAILS[0],
          hashPassword(ADMIN_PASSWORD_RAW),
          "Admin"
        );
        await audit({
          actor: "system",
          action: "admin_seed_legacy",
          details: "صف أدمن من بيانات قديمة — مطلوب تغيير كلمة السر فورًا",
        });
      }
      try {
        adminRows = await db.$queryRawUnsafe(
          "SELECT id, email, password, name, mustResetPassword FROM Admin"
        );
      } catch (e2) {
        adminRows = [];
      }
    }

    // ===== مطابقة البريد =====
    let admin: any = null;
    for (const row of adminRows || []) {
      if (squash(String(row.email || "")) === squash(email)) {
        admin = row;
        break;
      }
    }
    if (!admin) {
      await logAuthFailure("admin", email, req, "email-not-found");
      return NextResponse.json(
        { ok: false, error: "البريد الإلكتروني أو كلمة السر غير صحيحة" },
        { status: 401 }
      );
    }

    if (!password || !verifyPassword(password, String(admin.password || ""))) {
      await logAuthFailure("admin", email, req, "wrong-password");
      return NextResponse.json(
        { ok: false, error: "البريد الإلكتروني أو كلمة السر غير صحيحة" },
        { status: 401 }
      );
    }

    // ترقية تلقائية: أي كلمة سر قديمة غير مشفرة تتحول bcrypt فورًا
    try {
      if (admin.password && admin.password.indexOf("$2") !== 0) {
        await db.$executeRawUnsafe(
          "UPDATE Admin SET password = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
          hashPassword(password),
          String(admin.id)
        );
      }
    } catch (eUp) {}

    const mustChange = Number(admin.mustResetPassword) === 1;
    const token = issueToken({
      sub: String(admin.id),
      role: "admin",
      scope: mustChange ? "reset" : "full",
    });
    const res = NextResponse.json({ ok: true, mustChangePassword: mustChange });
    setSessionCookie(res, token);
    await audit({
      actor: "admin",
      actorId: String(admin.id),
      action: "admin_login",
      target: email.slice(0, 80),
      ip: undefined,
    });
    return res;
  } catch (e) {
    console.error("Admin login error:", e);
    return NextResponse.json(
      { ok: false, error: "حدث خطأ غير متوقع" },
      { status: 500 }
    );
  }
}
