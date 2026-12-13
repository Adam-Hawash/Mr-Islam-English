import { NextRequest, NextResponse } from "next/server";
import { isAllFives, isPasswordValid } from "@/lib/admin-config";
import { loginRateLimit, rateLimited, logAuthFailure } from "@/lib/auth";

/**
 * الخطوة الأولى من الدخول — النموذج العام:
 * رقم تسجيل الدخول (كلها خمسات) + كلمة السر → يفتح صفحة «دخول المشرفين»
 *
 * (2026-س) دي بوابة واجهة بس — الأمان الحقيقي في /api/auth/admin-login.
 * اتضاف: حد محاولات 10/دقيقة لكل IP + تسجيل المحاولات الفاشلة.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const id = String(body?.id ?? "");
    const password = String(body?.password ?? "");

    const rl = loginRateLimit(req, "gate:" + String(id).slice(0, 40));
    if (!rl.ok) return rateLimited(rl.retryAfter);

    if (isAllFives(id) && isPasswordValid(password)) {
      return NextResponse.json({ ok: true, role: "admin-gate" });
    }

    await logAuthFailure("gate", id.slice(0, 40), req, "بيانات البوابة غلط");
    return NextResponse.json(
      { ok: false, error: "بيانات الدخول غير صحيحة" },
      { status: 401 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "حدث خطأ غير متوقع" },
      { status: 500 }
    );
  }
}
