// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { readSession, requireAdmin, audit } from '@/lib/auth'

// ============================================================
// (2026-س) إعدادات المنصة:
//  - القراءة العامة بترجع الإعدادات الظاهرة بس — المفاتيح السرية
//    (مفاتيح API / أسرار / توقيعات ويب / مفاتيح النظام) ممنوع تخرج
//    في أي رد مهما كان — كانت بتترجع كلها للعامة (تسريب resend_api_key).
//  - الكتابة للأدمن بس — كانت مفتوحة لأي حد يغيّر إعدادات الموقع!
// ============================================================

/** مفاتيح النظام — للأدمن بس، وعمرها ما تخرج في رد عام */
const SYSTEM_KEYS = [
  'session_secret_v1',
  'pwd_secure_v1',
  'pwd_force_reset',
  'device_reset_v5',
  'player_config',
]

/** أي مفتاح شكله سر يتصنف من الردود العامة */
function isSecretKey(key) {
  var k = String(key || '').toLowerCase()
  if (SYSTEM_KEYS.indexOf(k) !== -1) return true
  return /api[_-]?key|apikey|secret|token|password|webhook|private|whatsapp[_-]?token|bearer|credential/.test(k)
}

export async function GET(request) {
  try {
    const session = readSession(request)
    const isAdmin = !!session && session.role === 'admin' && session.scope === 'full'

    const configs = await db.siteConfig.findMany({ orderBy: { updatedAt: 'desc' } })
    const visible = configs.filter(function (c) {
      if (isSecretKey(c.key)) return false // السرية ممنوعة على الجميع
      if (!isAdmin && SYSTEM_KEYS.indexOf(c.key) !== -1) return false
      return true
    })
    return NextResponse.json(visible, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch configs' }, { status: 500 })
  }
}

const keySchema = z.object({
  key: z.string().min(1).max(120),
  value: z.string().max(20000),
})

export async function PUT(request) {
  try {
    const admin = await requireAdmin(request)
    if (admin instanceof NextResponse) return admin

    const parsed = keySchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json({ error: 'بيانات غير صحيحة' }, { status: 400 })
    }
    const { key, value } = parsed.data
    // مفاتيح النظام الداخلية ممنوع تتكتب من API حتى للأدمن (بتتدار داخليًا)
    if (['session_secret_v1', 'pwd_secure_v1'].indexOf(key) !== -1) {
      return NextResponse.json({ error: 'مفتاح نظام محمي' }, { status: 400 })
    }
    const updated = await db.siteConfig.upsert({
      where: { key },
      update: { value, updatedAt: new Date() },
      create: { key, value },
    })
    await audit({ actor: 'admin', actorId: admin.session.sub, action: 'site_config_update', target: key, ip: admin.ip })
    return NextResponse.json(updated, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update config' }, { status: 500 })
  }
}

export async function POST(request) {
  try {
    const admin = await requireAdmin(request)
    if (admin instanceof NextResponse) return admin

    const parsed = keySchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json({ error: 'بيانات غير صحيحة' }, { status: 400 })
    }
    const { key, value } = parsed.data
    if (['session_secret_v1', 'pwd_secure_v1'].indexOf(key) !== -1) {
      return NextResponse.json({ error: 'مفتاح نظام محمي' }, { status: 400 })
    }
    const created = await db.siteConfig.create({ data: { key, value } })
    await audit({ actor: 'admin', actorId: admin.session.sub, action: 'site_config_create', target: key, ip: admin.ip })
    return NextResponse.json(created, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to create config' }, { status: 500 })
  }
}
