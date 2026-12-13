
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
/* (و46) إشعار الطلاب — طلب المستر: «في المجتمع لو حد بعت رسالة يجي له إشعار» */
import { notifyStudents } from '@/lib/notify'
/* (حماية) جلسة موقّعة — الطالب يكتب باسمه هو، ورد المستر للأدمن بس */
import { readSession, requireAdmin } from '@/lib/auth'

// GET — الفيد العام للمجتمع (بدون تسجيل دخول) — الحقول اسم/صف/نص بس
// (موديل Discussion مفيهوش تليفون ولا باسورد ولا بيانات جهاز)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const grade = searchParams.get('grade')
    const studentId = searchParams.get('studentId')
    const keyword = searchParams.get('keyword')
    const page = parseInt(searchParams.get('page') || '1')
    const pageSize = parseInt(searchParams.get('pageSize') || '20')

    const where: Record<string, unknown> = {}
    if (grade) where.grade = grade
    if (studentId) where.studentId = studentId
    if (keyword) {
      where.OR = [
        { content: { contains: keyword } },
        { studentName: { contains: keyword } },
      ]
    }

    const [discussions, total] = await Promise.all([
      db.discussion.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.discussion.count({ where }),
    ])

    return NextResponse.json({
      discussions,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    })
  } catch (error) {
    console.error('Discussions fetch error:', error)
    return NextResponse.json({ error: 'Failed to fetch discussions' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    /* (حماية) رسالة المجتمع لازم تيجي من جلسة موقّعة:
       طالب → اسمه وصفه وid من الداتابيز (مش من البادي)
       أدمن → رد المستر (isAdminReply) فقط */
    const sess = readSession(request)
    if (!sess || sess.scope !== 'full') {
      return NextResponse.json({ error: 'مطلوب تسجيل الدخول' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
    }

    const body = await request.json().catch(() => ({} as any))
    const content = body.content
    if (!content || !String(content).trim()) {
      return NextResponse.json({ error: 'grade and content are required' }, { status: 400 })
    }

    let studentId = ''
    let studentName = ''
    let grade = ''
    let isAdminReply = false

    if (sess.role === 'student') {
      var stu: any = null
      try { stu = await db.student.findUnique({ where: { id: sess.sub }, select: { id: true, name: true, grade: true } }) } catch (eS) {}
      if (!stu) {
        return NextResponse.json({ error: 'مطلوب تسجيل الدخول' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
      }
      studentId = String(stu.id)
      studentName = String(stu.name || '')
      grade = String(stu.grade || body.grade || '')
      isAdminReply = false // الطالب عمره ما يبعت رد باسم المستر
    } else if (sess.role === 'admin') {
      studentId = 'admin'
      studentName = String(body.studentName || 'Mr.Wael Khodair')
      grade = String(body.grade || '')
      isAdminReply = true
    } else {
      return NextResponse.json({ error: 'غير مصرّح' }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
    }

    if (!grade) {
      return NextResponse.json({ error: 'grade and content are required' }, { status: 400 })
    }

    const discussion = await db.discussion.create({
      data: {
        studentId,
        studentName,
        grade,
        content,
        isAdminReply,
      },
    })

    /* (و46) رد المستر في المجتمع → إشعار جرس لكل طلاب الصف ده
       (insert متسامح — أي فشل ما يبوّظش إرسال الرسالة) */
    if (isAdminReply) {
      try {
        await notifyStudents({
          grade: String(grade || ''),
          type: 'community',
          title: '💬 المستر ردّ في المجتمع',
          body: String(content || '').slice(0, 200),
        })
      } catch (nE) { /* صامت */ }
    }

    return NextResponse.json({ message: 'Discussion created', discussion }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Discussion create error:', error)
    return NextResponse.json({ error: 'Failed to create discussion' }, { status: 500 })
  }
}

/* (و62) تحكم المستر في رسايل المجتمع — «اقدر اعدل في الرسايل، اي مثلا
   حد باعت رسالة وحشة فانا ممكن اقدر امسحها، اقدر اعدل في الرسايل بتاعة
   الناس وامسحها من صفحة الادمن» */
export async function PATCH(request: NextRequest) {
  // تعديل رسالة أي حد — للمستر (أدمن) فقط
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  try {
    const body = await request.json()
    const { id, content } = body
    if (!id || !content || !String(content).trim()) {
      return NextResponse.json({ error: 'id and content are required' }, { status: 400 })
    }
    const existing = await db.discussion.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: 'Discussion not found' }, { status: 404 })
    const discussion = await db.discussion.update({
      where: { id },
      data: { content: String(content).trim() },
    })
    return NextResponse.json({ message: 'Discussion updated', discussion })
  } catch (error) {
    console.error('Discussion update error:', error)
    return NextResponse.json({ error: 'Failed to update discussion' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  // مسح رسالة من المجتمع — للمستر (أدمن) فقط
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
    const existing = await db.discussion.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: 'Discussion not found' }, { status: 404 })
    await db.discussion.delete({ where: { id } })
    return NextResponse.json({ message: 'Discussion deleted' })
  } catch (error) {
    console.error('Discussion delete error:', error)
    return NextResponse.json({ error: 'Failed to delete discussion' }, { status: 500 })
  }
}
