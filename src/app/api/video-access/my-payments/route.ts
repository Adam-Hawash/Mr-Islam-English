// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireSelfOrAdmin } from '@/lib/auth'

// GET /api/video-access/my-payments?studentId=xxx - Student's own payments
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const studentId = searchParams.get('studentId') || ''

  if (!studentId) {
    return NextResponse.json({ error: 'studentId required' }, { status: 400 })
  }

  // (حماية) مدفوعات طالب واحد = صاحبها أو أدمن
  const auth = await requireSelfOrAdmin(request, studentId)
  if (auth instanceof NextResponse) return auth

  try {
    const payments = await db.payment.findMany({
      where: { studentId },
      orderBy: { createdAt: 'desc' },
    })

    return NextResponse.json({ payments }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('My payments error:', error)
    return NextResponse.json({ error: 'Failed to fetch payments' }, { status: 500 })
  }
}
