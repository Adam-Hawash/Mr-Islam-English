// @ts-nocheck
// FILE: src/app/api/gamify/admin/nag/route.ts
// (2026-غ1) تنبيه جماعي من المستر — «خش حل السؤال اليومي بسرعة»
//   بيوصل لكل طالب لسه ما حلش سؤال النهاردة + إشعار لأولياء أمورهم
import { NextRequest, NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/admin-auth'
import { ensureGamifyTables, nagUnsolvedStudents } from '@/lib/gamify'

export async function POST(req: NextRequest) {
  if (!await isAdminRequest(req)) return NextResponse.json({ error: 'غير مصرّح' }, { status: 401 })
  try {
    await ensureGamifyTables()
    var body = await req.json().catch(() => ({}))
    var grade = String(body.grade || '') || undefined
    var msg = String(body.message || '') || undefined
    var result = await nagUnsolvedStudents(grade, msg)
    return NextResponse.json({ ok: true, notified: result.notified })
  } catch (error) {
    console.error('gamify nag error:', error)
    return NextResponse.json({ error: 'خطأ في إرسال التنبيه' }, { status: 500 })
  }
}
