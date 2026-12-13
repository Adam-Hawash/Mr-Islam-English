
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireSelfOrAdmin, requireAdmin, sanitizeStudent, sanitizeStudentAdmin, audit } from '@/lib/auth'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    // (2026-س) الطالب يشوف بياناته هو بس — والأدمن يشوف الكل
    // قبل كده أي حد يخمن id كان يقرأ بيانات أي طالب
    const auth = await requireSelfOrAdmin(request, id)
    if (auth instanceof NextResponse) return auth

    const student = await db.student.findUnique({
      where: { id },
      include: {
        _count: { select: { activities: true } },
        activities: {
          where: { action: 'watched_video' },
          select: { details: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    })

    if (!student) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 })
    }

    // (2026-س) كلمة السر ممنوعة على كل الطرق — وحقول الجهاز للطالب نفسه كمان ممنوعة
    const safe = auth.session.role === 'admin' ? sanitizeStudentAdmin(student) : sanitizeStudent(student)
    return NextResponse.json(
      { student: safe },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    console.error('Student detail error:', error)
    return NextResponse.json({ error: 'Failed to fetch student' }, { status: 500 })
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    // (2026-س) تعديل الطالب للأدمن بس — كان مفتوح لأي حد يغيّر الحالة
    // أو يفك ربط الجهاز أو يفتح الوصول المدفوع!
    const admin = await requireAdmin(request)
    if (admin instanceof NextResponse) return admin

    const body = await request.json()
    const { name, phone, grade, status, isPaidAccess } = body

    const existing = await db.student.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 })
    }

    const updateData: Record<string, any> = {}
    if (name) updateData.name = name
    if (phone) updateData.phone = phone
    if (grade) updateData.grade = grade
    if (status) updateData.status = status
    if (typeof isPaidAccess === 'boolean') updateData.isPaidAccess = isPaidAccess
    // ===== ربط الجهاز: تحكم المستر =====
    // allowAllDevices: سماح لمرة واحدة — أول جهاز يدخل بعدها بيبقى جهاز الحساب
    // والسماح بيتقفل لوحده (شوف منطق الدخول في /api/students)
    if (typeof body.allowAllDevices === 'boolean') updateData.allowAllDevices = body.allowAllDevices
    // resetDevice: فك الربط الكامل (الزرار الوحيد للمستر) — أول جهاز يسجل
    // دخول بعد كده بيبقى هو جهاز الحساب الجديد **للأبد**
    if (body.resetDevice === true) {
      updateData.deviceId = ''
      updateData.deviceFp = ''
      updateData.deviceTraits = ''
      updateData.creationDeviceId = ''
      updateData.creationDeviceFp = ''
    }
    // bindDevice: ربط الحساب بجهاز محدد يدويًا (زرار "اربط جهازي الحالي" في
    // لوحة التحكم — بيربط الجهاز اللي المستر واقف عليه دلوقتي **بكل بياناته**:
    // الهوية الفريدة + البصمة + مكوّنات الجهاز + النوع — عشان أول دخول بعدها
    // يطابق مباشرة من غير أي مساومة)
    // **مهم**: الدخول بيفحص أعمدة الإنشاء الثابتة الأول — فالربط اليدوي لازم
    // يتكتب هناك كمان وإلا الجهاز المربوط يدويًا هيفضل مرفوض 403!
    if (typeof body.bindDevice === 'string' && body.bindDevice) {
      updateData.deviceId = body.bindDevice
      updateData.creationDeviceId = body.bindDevice
      if (typeof body.bindDeviceFp === 'string' && body.bindDeviceFp) {
        updateData.deviceFp = body.bindDeviceFp
        updateData.creationDeviceFp = body.bindDeviceFp
      }
      if (typeof body.bindDeviceTraits === 'string' && body.bindDeviceTraits.length <= 4000) {
        updateData.deviceTraits = body.bindDeviceTraits
      }
      if (typeof body.bindDeviceType === 'string' && ['mobile', 'tablet', 'computer'].indexOf(body.bindDeviceType) !== -1) {
        updateData.deviceType = body.bindDeviceType
      }
      // أي ربط يدوي بيلغي السماح المفتوح (الربط بقى محدد بدقة)
      if (existing.allowAllDevices === true) updateData.allowAllDevices = false
    }

    const student = await db.student.update({
      where: { id },
      data: updateData,
    })

    // Record status change activity
    if (status && status !== existing.status) {
      await db.studentActivity.create({
        data: { studentId: id, action: 'status_changed_to_' + status, details: 'Status changed from ' + existing.status + ' to ' + status },
      })
    }

    // Record device actions (للمستر يقدر يتتبع مين ااتربط وإمتى)
    if (updateData.creationDeviceId && updateData.creationDeviceId !== existing.creationDeviceId) {
      try {
        await db.studentActivity.create({
          data: { studentId: id, action: 'device_manual_bind', details: 'المستر ربط الحساب يدويًا بجهاز جديد من لوحة التحكم — الجهاز ده بقى جهاز الحساب' },
        })
      } catch (e) {}
    } else if (body.resetDevice === true) {
      try {
        await db.studentActivity.create({
          data: { studentId: id, action: 'device_unlinked', details: 'المستر فك ربط الجهاز — أول جهاز يسجل دخول بعد كده هيبقى هو جهاز الحساب' },
        })
      } catch (e) {}
    }

    return NextResponse.json({ message: 'Student updated', student: sanitizeStudentAdmin(student) })
  } catch (error) {
    console.error('Student update error:', error)
    return NextResponse.json({ error: 'Failed to update student' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    // (2026-س) حذف الطالب للأدمن بس + يسجل في سجل التدقيق
    const admin = await requireAdmin(request)
    if (admin instanceof NextResponse) return admin

    const existing = await db.student.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: 'Student not found' }, { status: 404 })
    }

    /* (2026-و81) حذف متسلسل — سبب انفخار قاعدة البيانات الرئيسي:
       مسح الطالب كان بيسيب كل صفوفه في الجداول التانية يتيمة للأبد
       (الفورين كي مش مفروضة فعليًا على داتابيز الإنتاج — اتعملت بـ raw SQL
       وSQLite مش بيفعّلها افتراضيًا). فبنمسح يدوي من كل جدول مرتبط بـ studentId
       — كل جدول في try/catch لوحده عشان فشل جدول واحد ما يمنعش الحذف —
       وصف الطالب نفسه بيتمسح في الآخر إجباري.
       ملاحظة: نتايج الامتحان (ExamResult) بتنمسح لوحدها بالـ FK cascade
       في السكيما الجديدة، بس بنمسحها هنا كمان احتياط للداتابيز القديمة. */
    var studentTables = [
      'StudentActivity',
      'ExamResult',
      'HomeworkResult',
      'VideoProgress',
      'VideoAccess',
      'Payment',
      'Notification',
      'Discussion',
      'Complaint',
      'ChallengeEntry',
      'ChallengeAttempt',
      'FlashcardScore',
      'BattlePlayer',
    ]
    for (var ti = 0; ti < studentTables.length; ti++) {
      try {
        await db.$executeRawUnsafe('DELETE FROM ' + studentTables[ti] + ' WHERE studentId = ?', id)
      } catch (e) {
        console.error('Cascade cleanup on student delete (' + studentTables[ti] + '):', e)
      }
    }

    // تذاكر التشغيل المرتبطة بالطالب
    try {
      await db.$executeRawUnsafe('DELETE FROM PlayTicket WHERE studentId = ?', id)
    } catch (e) {
      console.error('Cascade cleanup on student delete (PlayTicket):', e)
    }

    /* (2026-و80) حسابات أولياء الأمور — ولي الأمر مربوط بحساب ابنه بـ studentId
       (والأبناء المدموجين بـ ParentStudent). لو الابن الأساسي اتمسح، حساب ولي
       الأمر كله بيبقى يتيمة: بنجيب ids أولياء الأمور المسجلين على الطالب ده،
       نمسح روابط ParentStudent بتاعتهم (روابط الطالب الممسوح + روابط الأب
       الممسوح بأي ابن تاني)، وبعدين نمسح حسابات الأب نفسها. */
    var parentIds: string[] = []
    try {
      var pRows: any[] = await db.$queryRawUnsafe('SELECT id FROM Parent WHERE studentId = ?', id)
      parentIds = (pRows || []).map(function (r: any) { return String(r.id) }).filter(Boolean)
    } catch (e) {
      console.error('Cascade cleanup on student delete (Parent lookup):', e)
    }
    try {
      if (parentIds.length > 0) {
        var ph = parentIds.map(function () { return '?' }).join(',')
        await db.$executeRawUnsafe.apply(db, ['DELETE FROM ParentStudent WHERE studentId = ? OR parentId IN (' + ph + ')', id].concat(parentIds))
      } else {
        await db.$executeRawUnsafe('DELETE FROM ParentStudent WHERE studentId = ?', id)
      }
    } catch (e) {
      console.error('Cascade cleanup on student delete (ParentStudent):', e)
    }
    try {
      await db.$executeRawUnsafe('DELETE FROM Parent WHERE studentId = ?', id)
    } catch (e) {
      console.error('Cascade cleanup on student delete (Parent):', e)
    }

    await db.student.delete({ where: { id } })

    // (2026-س) حذف طالب = فعل أدمن حساس — يسجل بالاسم والرقم
    await audit({
      actor: 'admin',
      actorId: admin.session.sub,
      action: 'student_delete',
      target: id,
      ip: admin.ip,
      details: 'حذف الطالب: ' + String(existing.name || '') + ' (' + String(existing.phone || '') + ')',
    })

    return NextResponse.json({ message: 'Student deleted' })
  } catch (error) {
    console.error('Student delete error:', error)
    return NextResponse.json({ error: 'Failed to delete student' }, { status: 500 })
  }
}
