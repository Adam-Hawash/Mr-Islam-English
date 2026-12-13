// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdmin, audit } from '@/lib/auth'

// (2026-س) حذف إعدادات الموقع للأدمن بس
export async function DELETE(request, { params }) {
  try {
    const admin = await requireAdmin(request)
    if (admin instanceof NextResponse) return admin
    const { id } = await params
    await db.siteConfig.delete({ where: { id } })
    await audit({ actor: 'admin', actorId: admin.session.sub, action: 'site_config_delete', target: id, ip: admin.ip })
    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to delete config' }, { status: 500 })
  }
}
