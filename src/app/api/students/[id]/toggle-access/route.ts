import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin, sanitizeStudentAdmin, audit } from "@/lib/auth";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // تبديل نوع الاشتراك للطالب — أمر أدمن
  const auth = await requireAdmin(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));

    const student = await db.student.findUnique({ where: { id } });
    if (!student) {
      return NextResponse.json({ error: "الطالب غير موجود" }, { status: 404 });
    }

    const newPaidAccess =
      typeof body.isPaidAccess === "boolean" ? body.isPaidAccess : !student.isPaidAccess;

    const updated = await db.student.update({
      where: { id },
      data: {
        isPaidAccess: newPaidAccess,
      },
    });

    await db.studentActivity.create({
      data: {
        studentId: id,
        action: "تغيير نوع الاشتراك",
        details: newPaidAccess
          ? "تم تفعيل الوصول المجاني الكامل لجميع الفيديوهات (✓)"
          : "تم تحويل الحساب لنظام الدفع لكل فيديو ($)",
      },
    });

    await audit({
      actor: 'admin',
      actorId: auth.session.sub,
      action: 'toggle_access',
      target: id,
      ip: auth.ip,
      details: newPaidAccess ? 'free-access enabled' : 'free-access disabled',
    });

    return NextResponse.json(
      {
        success: true,
        student: sanitizeStudentAdmin(updated),
        message: newPaidAccess
          ? "تم تفعيل الاشتراك المجاني الشامل للطالب بنجاح (✓)"
          : "تم ضبط الحساب على نظام الدفع لكل فيديو ($)",
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
