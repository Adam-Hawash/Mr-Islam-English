
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { pruneStudentActivity } from '@/lib/auto-clean'
import { readSession, sanitizeStudent } from '@/lib/auth'

export async function POST(request: NextRequest) {
  try {
    // الطالب سجل دخول حالًا — لازم جلسة طالب صالحة، والطالب هو نفسه بس
    const session = readSession(request)
    if (!session || session.role !== 'student' || session.scope !== 'full') {
      return NextResponse.json({ error: 'مطلوب تسجيل الدخول' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
    }
    const studentId = session.sub

    const student = await db.student.update({
      where: { id: studentId },
      data: {
        loginCount: { increment: 1 },
        lastLogin: new Date(),
      },
    })

    await db.studentActivity.create({
      data: { studentId, action: 'login', details: `Login #${student.loginCount}` },
    })

    /* (2026-و86) التنظيف التلقائي: النشاط النهارده بس (كل يوم بيومه) + حد 20/طالب */
    try { await pruneStudentActivity() } catch (e) {}

    return NextResponse.json(
      { message: 'Login tracked', student: sanitizeStudent(student) },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    console.error('Track login error:', error)
    return NextResponse.json({ error: 'Failed to track login' }, { status: 500 })
  }
}
