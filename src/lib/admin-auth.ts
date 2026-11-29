import { NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_TOKEN } from "@/lib/admin-config";
import { ADMIN_COOKIE, makeToken as phMakeToken } from "@/lib/pharmacy/auth";

/** هل جلسة المشرف سارية؟ — حارس مسارات الإدارة */
export function isAdminRequest(req: NextRequest): boolean {
  return req.cookies.get(SESSION_COOKIE)?.value === SESSION_TOKEN;
}

/* ===== واجهة المشرف لوحدة الصيدلية (بأمر إصلاح البناء 2026-11-29) =====
   راوتات /api/pharmacy/admin بتستورد hashPassword وmakeToken و
   getAdminEmailFromRequest من هنا — التنفيذ الفعلي في src/lib/pharmacy/auth.ts
   (كوكي ph_admin موقّع HMAC — التوقيع بيمنع التلاعب والإيميل بيرجع منه). */
export { hashPassword, makeToken } from "@/lib/pharmacy/auth";

/** إيميل المشرف من كوكي الجلسة الموقّع — null لو مفيش جلسة صالحة */
export function getAdminEmailFromRequest(req: NextRequest): string | null {
  try {
    const raw = req.cookies.get(ADMIN_COOKIE)?.value;
    if (!raw) return null;
    const idx = raw.lastIndexOf(".");
    if (idx < 1) return null;
    const email = raw.slice(0, idx);
    const token = raw.slice(idx + 1);
    if (phMakeToken(email) !== token) return null;
    return email;
  } catch {
    return null;
  }
}
