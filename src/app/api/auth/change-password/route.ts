import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  requireRole,
  readSession,
  rateLimit,
  rateLimited,
  audit,
  ensureSecuritySchema,
  verifyPassword,
  hashPassword,
  setSessionCookie,
  issueToken,
  clientIp,
} from "@/lib/auth";
import { db } from "@/lib/db";

/**
 * (2026-س) تغيير كلمة السر — للطالب وولي الأمر والأدمن.
 *
 * وضعان:
 *  1) جلسة reset (بعد الدخول بكلمة سر قديمة كانت مكشوفة في الحادثة):
 *     يكفي كلمة السر الجديدة — الهوية اتحققت بالفعل عند الدخول.
 *  2) جلسة كاملة: مطلوب كلمة السر الحالية + الجديدة.
 *
 * بعد التغيير: تتحول كلمة السر إلى bcrypt وتتقفل جلسة reset بمطلوب.
 */
const schema = z.object({
  currentPassword: z.string().max(200).optional(),
  newPassword: z
    .string()
    .min(4, "كلمة السر لازم 4 حروف على الأقل")
    .max(72, "كلمة السر طويلة جدًا"),
});

export async function POST(req: NextRequest) {
  try {
    await ensureSecuritySchema();

    const rl = rateLimit("pwd:" + clientIp(req), 10);
    if (!rl.ok) return rateLimited(rl.retryAfter);

    const body = await req.json().catch(() => ({}));
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || "بيانات غير صحيحة" },
        { status: 400 }
      );
    }
    const { currentPassword, newPassword } = parsed.data;

    const session = readSession(req);
    if (!session) {
      return NextResponse.json({ ok: false, error: "مطلوب تسجيل الدخول" }, { status: 401 });
    }
    const isReset = session.scope === "reset";

    // ===== الطالب =====
    if (session.role === "student") {
      const student = await db.student.findUnique({ where: { id: session.sub } });
      if (!student) {
        return NextResponse.json({ ok: false, error: "الحساب غير موجود" }, { status: 401 });
      }
      if (!isReset) {
        const cur = await requireRole(req, ["student"]);
        if (cur instanceof NextResponse) return cur;
        if (!currentPassword || !verifyPassword(currentPassword, String(student.password || ""))) {
          await audit({
            actor: "student",
            actorId: session.sub,
            action: "pwd_change_fail",
            details: "كلمة السر الحالية غلط",
          });
          return NextResponse.json(
            { ok: false, error: "كلمة السر الحالية غير صحيحة" },
            { status: 401 }
          );
        }
      }
      await db.student.update({
        where: { id: session.sub },
        data: { password: hashPassword(newPassword), mustResetPassword: false } as any,
      });
      const res = NextResponse.json({ ok: true });
      setSessionCookie(res, issueToken({ sub: session.sub, role: "student", scope: "full" }));
      await audit({
        actor: "student",
        actorId: session.sub,
        action: "pwd_change",
        details: isReset ? "بعد التسريب (إجباري)" : "تطوعي",
      });
      return res;
    }

    // ===== ولي الأمر =====
    if (session.role === "parent") {
      const rows: any[] = await db.$queryRawUnsafe(
        "SELECT id, password FROM Parent WHERE id = ? LIMIT 1",
        session.sub
      );
      const parent = rows && rows[0];
      if (!parent) {
        return NextResponse.json({ ok: false, error: "الحساب غير موجود" }, { status: 401 });
      }
      if (!isReset) {
        const cur = await requireRole(req, ["parent"]);
        if (cur instanceof NextResponse) return cur;
        if (!currentPassword || !verifyPassword(currentPassword, String(parent.password || ""), true)) {
          await audit({
            actor: "parent",
            actorId: session.sub,
            action: "pwd_change_fail",
            details: "كلمة السر الحالية غلط",
          });
          return NextResponse.json(
            { ok: false, error: "كلمة السر الحالية غير صحيحة" },
            { status: 401 }
          );
        }
      }
      await db.$executeRawUnsafe(
        "UPDATE Parent SET password = ?, mustResetPassword = 0, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
        hashPassword(newPassword, true),
        session.sub
      );
      const res = NextResponse.json({ ok: true });
      setSessionCookie(res, issueToken({ sub: session.sub, role: "parent", scope: "full" }));
      await audit({
        actor: "parent",
        actorId: session.sub,
        action: "pwd_change",
        details: isReset ? "بعد التسريب (إجباري)" : "تطوعي",
      });
      return res;
    }

    // ===== الأدمن =====
    if (session.role === "admin") {
      const rows: any[] = await db.$queryRawUnsafe(
        "SELECT id, password FROM Admin WHERE id = ? LIMIT 1",
        session.sub
      );
      const admin = rows && rows[0];
      if (!admin) {
        return NextResponse.json({ ok: false, error: "الحساب غير موجود" }, { status: 401 });
      }
      if (!isReset) {
        const cur = await requireRole(req, ["admin"]);
        if (cur instanceof NextResponse) return cur;
        if (!currentPassword || !verifyPassword(currentPassword, String(admin.password || ""))) {
          await audit({
            actor: "admin",
            actorId: session.sub,
            action: "pwd_change_fail",
            details: "كلمة السر الحالية غلط",
          });
          return NextResponse.json(
            { ok: false, error: "كلمة السر الحالية غير صحيحة" },
            { status: 401 }
          );
        }
      }
      await db.$executeRawUnsafe(
        "UPDATE Admin SET password = ?, mustResetPassword = 0, updatedAt = CURRENT_TIMESTAMP WHERE id = ?",
        hashPassword(newPassword),
        session.sub
      );
      const res = NextResponse.json({ ok: true });
      setSessionCookie(res, issueToken({ sub: session.sub, role: "admin", scope: "full" }));
      await audit({
        actor: "admin",
        actorId: session.sub,
        action: "pwd_change",
        details: isReset ? "بعد التسريب (إجباري)" : "تطوعي",
      });
      return res;
    }

    return NextResponse.json({ ok: false, error: "نوع جلسة غير معروف" }, { status: 401 });
  } catch (e) {
    console.error("Change password error:", e);
    return NextResponse.json({ ok: false, error: "حدث خطأ غير متوقع" }, { status: 500 });
  }
}
