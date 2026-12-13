import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, rateLimit, rateLimited, clientIp, issueToken, setSessionCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    /* (حماية) حد أقصى 10 حسابات جديدة/دقيقة لكل IP — يمنع التسجيل الآلي */
    const rl = rateLimit("student-reg:" + clientIp(req), 10);
    if (!rl.ok) return rateLimited(rl.retryAfter);

    const body = await req.json().catch(() => ({}));
    const { name, phone, password, grade, parentName, parentPhone } = body;

    if (!name || !phone || !password) {
      return NextResponse.json(
        { error: "الرجاء إدخال الاسم، رقم الهاتف، وكلمة المرور" },
        { status: 400 }
      );
    }

    const cleanPhone = String(phone).trim();

    // التحقق هل رقم الهاتف مسجل مسبقاً
    const existing = await db.student.findUnique({
      where: { phone: cleanPhone },
    });

    if (existing) {
      return NextResponse.json(
        { error: "رقم الهاتف مسجل مسبقاً، يمكنك تسجيل الدخول مباشرة" },
        { status: 400 }
      );
    }

    // إنشاء حساب الطالب بنجاح — (حماية) كلمة السر تُخزَّن bcrypt، نص صريح ممنوع
    const student = await db.student.create({
      data: {
        name: String(name).trim(),
        phone: cleanPhone,
        password: hashPassword(String(password)),
        grade: grade || "تالتة إعدادي",
        parentName: parentName ? String(parentName).trim() : "",
        parentPhone: parentPhone ? String(parentPhone).trim() : "",
        status: "active",
        isPaidAccess: false,
        loginCount: 1,
        lastLogin: new Date(),
      },
    });

    /* (حماية) جلسة كاملة موقّعة httpOnly — الطالب يدخل جاهز بعد التسجيل */
    const res = NextResponse.json({
      success: true,
      student: {
        id: student.id,
        name: student.name,
        phone: student.phone,
        grade: student.grade,
        status: student.status,
        isPaidAccess: student.isPaidAccess,
      },
    }, { headers: { "Cache-Control": "no-store" } });
    setSessionCookie(res, issueToken({ sub: student.id, role: "student", scope: "full" }));
    return res;
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "حدث خطأ أثناء إنشاء الحساب" },
      { status: 500 }
    );
  }
}
