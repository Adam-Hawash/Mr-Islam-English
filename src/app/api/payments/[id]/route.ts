import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdmin, audit } from '@/lib/auth'

// PUT /api/payments/[id] - Approve or reject a payment (admin only)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  var id = (await params).id

  try {
    // (2026-س) مراجعة الدفع للأدمن بس — وكان مفتوح لأي حد يقول approved!
    var adminPay = await requireAdmin(request)
    if (adminPay instanceof NextResponse) return adminPay

    var body = await request.json()
    var status = body.status || ''
    var adminNotes = body.adminNotes || ''
    // (2026-س) هوية المراجع من الجلسة — عمرنا ما من البادي
    var adminId = adminPay.session.sub

    if (!status || !['approved', 'rejected'].includes(status)) {
      return NextResponse.json({ error: 'Invalid status. Use approved or rejected' }, { status: 400 })
    }

    var payment = await db.payment.findUnique({ where: { id } })
    if (!payment) return NextResponse.json({ error: 'Payment not found' }, { status: 404 })

    if (payment.status !== 'pending') {
      return NextResponse.json({ error: 'تم مراجعة هذا الدفع بالفعل' }, { status: 400 })
    }

    var updated = await db.payment.update({
      where: { id },
      data: {
        status: status,
        reviewedAt: new Date(),
        reviewedBy: adminId,
        note: adminNotes ? (payment.note ? payment.note + ' | رفض: ' + adminNotes : adminNotes) : payment.note,
      },
    })

    if (status === 'approved' && payment.videoId) {
      try {
        await db.videoAccess.upsert({
          where: {
            videoId_studentId: {
              videoId: payment.videoId,
              studentId: payment.studentId,
            },
          },
          create: {
            videoId: payment.videoId,
            studentId: payment.studentId,
            grantedBy: adminId,
          },
          update: {},
        })
      } catch (err) {
        console.error('Error granting video access:', err)
      }

      try {
        await db.studentActivity.create({
          data: {
            studentId: payment.studentId,
            action: 'payment_approved',
            details: 'تم قبول الدفع (' + payment.amount + ' جنيه) - تم فتح الفيديو: ' + payment.videoTitle,
          },
        })
      } catch (e) { /* silent */ }
    }

    if (status === 'rejected') {
      try {
        await db.studentActivity.create({
          data: {
            studentId: payment.studentId,
            action: 'payment_rejected',
            details: 'تم رفض الدفع (' + payment.amount + ' جنيه) عن طريق ' + payment.method,
          },
        })
      } catch (e) { /* silent */ }
    }

    // (2026-س) مراجعة الدفع = فعل حساس — يسجل في سجل التدقيق
    await audit({
      actor: 'admin',
      actorId: adminPay.session.sub,
      action: 'payment_' + status,
      target: id,
      ip: adminPay.ip,
      details: 'طالب: ' + payment.studentName + ' (' + payment.studentPhone + ') — مبلغ: ' + payment.amount,
    })

    return NextResponse.json({ payment: updated })
  } catch (error) {
    console.error('Payment update error:', error)
    return NextResponse.json({ error: 'Failed to update payment' }, { status: 500 })
  }
}

// DELETE /api/payments/[id] - Delete a payment (admin only)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  var id = (await params).id

  try {
    // (2026-س) حذف الدفع للأدمن بس
    var adminDel = await requireAdmin(request)
    if (adminDel instanceof NextResponse) return adminDel

    await db.payment.delete({ where: { id } })
    await audit({ actor: 'admin', actorId: adminDel.session.sub, action: 'payment_delete', target: id, ip: adminDel.ip })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Payment delete error:', error)
    return NextResponse.json({ error: 'Failed to delete payment' }, { status: 500 })
  }
}
