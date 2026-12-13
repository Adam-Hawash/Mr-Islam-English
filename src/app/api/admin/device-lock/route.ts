// ============================================================
// FILE: src/app/api/admin/device-lock/route.ts
// PURPOSE: (2026-س) قفل/فتح جهاز طالب من لوحة التحكم — «نغلق الجهاز»
// ------------------------------------------------------------
// • POST { studentId, action: 'lock' | 'unlock', reason? }
// • بيتسجل DeviceMessage جديد لجهاز الطالب kind='lock'/'unlock' —
//   الكلينت (DeviceLockGate في بورتال الطالب) بيقرأ رسايل الجهاز وبيقفل
//   المنصة بالكامل لما آخر رسالة lock/unlock تكون lock، وبيفتحها برسالة
//   unlock أحدث منها (الأحدث يغلب).
// • الحماية: requireAdmin — جلسة أدمن كاملة (scope full) بس، ومفيش أي
//   ثقة في أي معرف من غير ما نتحقق منه من الداتابيز.
// • التدقيق: device_lock / device_unlock في AuditLog مع IP الأدمن والسبب.
// ============================================================
import { NextResponse } from 'next/server'
import { randomBytes } from 'node:crypto'
import { db } from '@/lib/db'
import { requireAdmin, audit } from '@/lib/auth'
import { ensureDeviceMessageTables } from '@/lib/device-messages'

export var maxDuration = 10

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin(request)
    if (auth instanceof NextResponse) return auth

    // (2026-س) self-heal idempotent — عمود kind لازم يكون موجود قبل أي إرسال
    // (نفس نمط ALTER في ensureDeviceMessageTables — فشله عادي لو موجود)
    await ensureDeviceMessageTables()
    try {
      await db.$executeRawUnsafe(`ALTER TABLE DeviceMessage ADD COLUMN kind TEXT DEFAULT 'info'`)
    } catch (e) {}

    var body: any = {}
    try { body = await request.json() } catch (e) {}
    var studentId = String((body && body.studentId) || '').trim()
    var action = (body && body.action) === 'unlock' ? 'unlock' : 'lock'
    var reason = String((body && body.reason) || '').trim().slice(0, 500)

    if (!studentId) return NextResponse.json({ error: 'studentId مطلوب' }, { status: 400 })

    // الطالب لازم يكون موجود فعلًا — ممنوع رسايل لأشباح
    var student: any = null
    try {
      student = await db.student.findUnique({ where: { id: studentId } })
    } catch (e) {
      student = null
    }
    if (!student) return NextResponse.json({ error: 'الطالب مش موجود' }, { status: 404 })

    // جهاز الطالب: deviceId الأساسي — ولو فاضي نجرب creationDeviceId
    var deviceId = String(student.deviceId || '').trim()
    if (!deviceId) deviceId = String(student.creationDeviceId || '').trim()

    var title = action === 'lock' ? 'قفل الجهاز' : 'فتح الجهاز'
    var bodyText = reason || (action === 'lock'
      ? 'المنصة مقفلة من المستر — لو ده غلط تواصل مع المستر'
      : 'تم فتح الجهاز — خش عادي وكمل معانا 👍')

    var msgId = randomBytes(16).toString('hex')
    await db.$executeRawUnsafe(
      `INSERT INTO DeviceMessage (id, deviceId, title, body, phone, kind, status, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, 'unread', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      msgId, deviceId, title.slice(0, 300), bodyText.slice(0, 2000), String(student.phone || '').slice(0, 20), action
    )

    await audit({
      actor: 'admin',
      actorId: auth.session.sub,
      action: action === 'lock' ? 'device_lock' : 'device_unlock',
      target: studentId,
      ip: auth.ip,
      details: reason,
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[DeviceLock] POST error:', error)
    return NextResponse.json({ error: 'حصل خطأ في تنفيذ الطلب' }, { status: 500 })
  }
}
