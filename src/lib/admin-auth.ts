import { NextRequest } from "next/server";
import { isAdminSession } from "@/lib/auth";

/**
 * (2026-س) حارس مسارات الإدارة — الجلسة الموقّعة بدل التوكن الثابت
 * القديم كان كوكي ثابت متكتب في الكود — أي حد يقرأ الريبو يبقى أدمن.
 * جديد: جلسة HMAC httpOnly role=admin + صف أدمن موجود في قاعدة البيانات.
 * ملاحظة: الدالة بقت async — كل مواضع الاستدعاء بتعمل await.
 */
export async function isAdminRequest(req: NextRequest): Promise<boolean> {
  try {
    return isAdminSession(req);
  } catch {
    return false;
  }
}
