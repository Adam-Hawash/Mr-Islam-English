import { NextRequest, NextResponse } from "next/server";
import { readSession, clearSessionCookie, SESSION_COOKIE } from "@/lib/auth";
import { SESSION_COOKIE as LEGACY_ADMIN_COOKIE } from "@/lib/admin-config";

/** فحص الجلسة — تستخدمه الصفحة للدخول التلقائي للوحة التحكم */
export async function GET(req: NextRequest) {
  const session = readSession(req);
  return NextResponse.json(
    { authed: !!session && session.role === "admin" && session.scope === "full" },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/** تسجيل الخروج — مسح كوكي الجلسة */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  // مسح كوكي الجلسة القديمة (التوكن الثابت المسرّب) احتياطًا
  res.cookies.set(LEGACY_ADMIN_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
