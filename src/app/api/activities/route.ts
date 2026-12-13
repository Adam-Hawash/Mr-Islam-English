import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { pruneStudentActivity, ACTIVITY_KEEP } from '@/lib/auto-clean'
import { readSession, requireAdmin, requireSelfOrAdmin } from '@/lib/auth'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const studentId = searchParams.get('studentId')
    const action = searchParams.get('action')

    /* (حماية) سجل نشاط طالب واحد = صاحبه أو أدمن — القايمة المجمعة للأدمن فقط */
    if (studentId) {
      const authSelf = await requireSelfOrAdmin(request, studentId)
      if (authSelf instanceof NextResponse) return authSelf
    } else {
      const authAdmin = await requireAdmin(request)
      if (authAdmin instanceof NextResponse) return authAdmin
    }

    /* (2026-و86) طلب المستر: «أول 20 متابعة بس... ما تزودش أكتر من كده» — سقف نهائي 20 */
    const pageSize = Math.min(parseInt(searchParams.get('pageSize') || '20') || 20, ACTIVITY_KEEP)

    const where: Record<string, unknown> = {}
    if (studentId) where.studentId = studentId
    if (action) where.action = action

    const activities = await db.studentActivity.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: pageSize,
      include: { student: { select: { name: true, grade: true, phone: true, status: true } } },
    })

    return NextResponse.json({ activities }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Activities fetch error:', error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    /* (حماية) كتابة سجل النشاط = للطالب المسجل نفسه (الأدمن لو احتاج) */
    const sess = readSession(request)
    if (!sess || sess.scope !== 'full') {
      return NextResponse.json({ error: 'مطلوب تسجيل الدخول' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
    }
    const body = await request.json().catch(() => ({} as any))
    let studentId = body.studentId
    const action = body.action
    const details = body.details

    if (sess.role === 'student') {
      studentId = sess.sub
    } else if (sess.role !== 'admin') {
      return NextResponse.json({ error: 'غير مصرّح' }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
    }

    if (!studentId || !action) {
      return NextResponse.json({ error: 'studentId and action are required' }, { status: 400 })
    }

    const activity = await db.studentActivity.create({
      data: { studentId, action, details: details || '' },
    })

    /* (2026-و86) التنظيف التلقائي: النهارده بس + حد 20/طالب */
    try { await pruneStudentActivity() } catch (e) {}

    return NextResponse.json({ activity }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Activity create error:', error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
