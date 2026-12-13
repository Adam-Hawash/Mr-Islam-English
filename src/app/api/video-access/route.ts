// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireSelfOrAdmin } from '@/lib/auth'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const studentId = searchParams.get('studentId') || ''
  const videoId = searchParams.get('videoId') || ''

  if (!studentId) return NextResponse.json({ error: 'studentId required' }, { status: 400 })

  // (حماية) صلاحيات فيديو طالب واحد = صاحبها أو أدمن — بورتال الطالب بيقرا
  // قايمته هو، ولوحة الدفع (أدمن) بتقرا أي طالب
  const auth = await requireSelfOrAdmin(request, studentId)
  if (auth instanceof NextResponse) return auth

  try {
    // Case 1: Check access to specific video
    if (videoId) {
      const video = await db.video.findUnique({ where: { id: videoId } })
      if (!video) return NextResponse.json({ error: 'Video not found' }, { status: 404 })

      // Free video (price = 0 or not set) = always accessible
      if (!video.price || video.price === 0) {
        return NextResponse.json({ hasAccess: true, reason: 'free' }, { headers: { 'Cache-Control': 'no-store' } })
      }

      // A student's paid status only means they are eligible to purchase.
      // Access is granted only after this specific video's payment is approved.
      const access = await db.videoAccess.findUnique({
        where: { studentId_videoId: { studentId, videoId } },
      })

      return NextResponse.json({
        hasAccess: Boolean(access),
        reason: access ? 'granted' : 'payment_required',
      }, { headers: { 'Cache-Control': 'no-store' } })
    }

    // Case 2: List all accesses for a student
    const accesses = await db.videoAccess.findMany({
      where: { studentId },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({ accesses }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Video access error:', error)
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
