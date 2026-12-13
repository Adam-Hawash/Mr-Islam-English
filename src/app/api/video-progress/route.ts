import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { readSession } from '@/lib/auth'

// GET /api/video-progress?studentId=xxx [&videoId=yyy]
// - with videoId → returns just that video's row (player resume)
// - without     → all rows for the student (list percentages)
// (حماية) self-or-admin: الطالب تقدمه هو بس — والأدمن الكل — وولي الأمر
// لابنه بس (ال_portal بتاع ولي الأمر بيبعت التقدم وهو بيسمع مع الابن).

/** تحقق ملكية الطالب لجلسة ولي الأمر (Parent.studentId أو ربط ParentStudent) */
async function parentOwnsStudent(parentId: string, studentId: string): Promise<boolean> {
  try {
    const linkRows: any[] = await db.$queryRawUnsafe(
      'SELECT 1 AS ok FROM ParentStudent WHERE parentId = ? AND studentId = ? LIMIT 1',
      parentId, studentId
    )
    if (linkRows && linkRows.length > 0) return true
  } catch (e) {}
  try {
    const pRows: any[] = await db.$queryRawUnsafe(
      'SELECT studentId FROM Parent WHERE id = ? LIMIT 1',
      parentId
    )
    return !!(pRows && pRows.length > 0 && pRows[0].studentId === studentId)
  } catch (e) {
    return false
  }
}

/** نبضة تقدم عالية التكرار — تحقق سريع بدون سجل تدقيق */
async function progressAccessAllowed(request: NextRequest, studentId: string): Promise<boolean> {
  const session = readSession(request)
  if (!session || session.scope !== 'full') return false
  if (session.role === 'admin') return true
  if (session.role === 'student') return session.sub === studentId
  if (session.role === 'parent') return await parentOwnsStudent(session.sub, studentId)
  return false
}

function denied(hasSession: boolean): NextResponse {
  return NextResponse.json(
    { error: hasSession ? 'غير مصرّح' : 'مطلوب تسجيل الدخول' },
    { status: hasSession ? 403 : 401, headers: { 'Cache-Control': 'no-store' } }
  )
}

export async function GET(request: NextRequest) {
  try {
    const studentId = request.nextUrl.searchParams.get('studentId')
    if (!studentId) return NextResponse.json({ error: 'studentId required' }, { status: 400 })

    const session = readSession(request)
    const allowed = await progressAccessAllowed(request, studentId)
    if (!allowed) return denied(!!session)

    const videoId = request.nextUrl.searchParams.get('videoId')
    const progress = await db.videoProgress.findMany({
      where: videoId ? { studentId, videoId } : { studentId },
      orderBy: { lastWatchedAt: 'desc' },
    })

    // ** تصليح السجلات القديمة الحبسة على 98/99% ** — أي سجل الطالب شاف فيه
    // 97% أو أكتر بيتسنى 100% مظبوطة (نفس منطق التسنية في POST) — بتتصلح
    // في الداتابيز نفسها مرة واحدة وبترجع للمُشغّل/القائمة مصلحة.
    for (var i = 0; i < progress.length; i++) {
      var row: any = progress[i]
      if (row && row.totalSeconds > 0 && row.watchedSeconds < row.totalSeconds && row.watchedSeconds / row.totalSeconds >= 0.97) {
        row.watchedSeconds = row.totalSeconds
        row.completed = true
        db.videoProgress.update({
          where: { id: row.id },
          data: { watchedSeconds: row.totalSeconds, completed: true },
        }).catch(function () {})
      }
    }

    return NextResponse.json({ progress }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Video progress fetch error:', error)
    return NextResponse.json({ error: 'Failed to fetch progress' }, { status: 500 })
  }
}

// POST /api/video-progress — save/update video progress.
// CUMULATIVE: the stored watchedSeconds is the MAX ever reached, so re-opening
// a video (or re-watching the beginning) can NEVER pull the percentage back.
// Watched 95% then closed → next session still starts from 95% and can only
// grow until the video reaches 100%.
export async function POST(request: NextRequest) {
  try {
    let body: any = {}
    try { body = await request.json() } catch (e) {}
    const studentId = body.studentId
    const videoId = body.videoId

    if (!studentId || !videoId) {
      return NextResponse.json({ error: 'studentId and videoId required' }, { status: 400 })
    }

    const session = readSession(request)
    const allowed = await progressAccessAllowed(request, studentId)
    if (!allowed) return denied(!!session)

    const watchedSeconds = body.watchedSeconds
    const totalSeconds = body.totalSeconds

    // Cap watchedSeconds to never exceed totalSeconds
    var safeTotal = Math.max(Number(totalSeconds) || 0, 0)
    var safeWatched = Math.max(Number(watchedSeconds) || 0, 0)
    // ** علامة "خلص الفيديو" (999999) — بتبعت لما الفيديو يخلص للآخر **
    // لازم تتاخد مكان أي تقدم قديم فورًا — دي أهم حاجة في النظام:
    // من غيرها النسبة بتفضل حبسة على 98/99% والأقفال مبتفتحش أبدًا.
    var endedMarker = safeWatched >= 999000
    // Also cap totalSeconds to a reasonable max (24 hours = 86400 seconds)
    if (safeTotal > 86400) safeTotal = 86400
    if (safeTotal > 0 && safeWatched > safeTotal) safeWatched = safeTotal

    // ---- CUMULATIVE MERGE: never regress ----
    var existing: any = null
    try {
      existing = await db.videoProgress.findUnique({
        where: { studentId_videoId: { studentId, videoId } },
      })
    } catch (e) {
      existing = null
    }

    var finalTotal = Math.max(existing?.totalSeconds || 0, safeTotal)
    var finalWatched = Math.max(existing?.watchedSeconds || 0, safeWatched)
    if (finalTotal > 0 && finalWatched > finalTotal) finalWatched = finalTotal
    // ** علامة الخلص بتكسب دايمًا ** — الفيديو خلص للآخر ⇒ 100% مظبوطة
    if (endedMarker && finalTotal > 0) finalWatched = finalTotal
    if (endedMarker && finalTotal === 0) { finalTotal = 1; finalWatched = 1 }
    // ** تسنية 100% (إصلاح 'حبسة على 99%'): يوتيوب عمره ما بيرجّع آخر ~نص
    // ثانية (getCurrentTime بيقف عند duration-0.4 تقريبًا) فالنسبة بتفضل
    // 98/99% للأبد. لو الطالب شاف 97% أو أكتر يبقى شاف الفيديو كامل عمليًا
    // ⇒ نسجل 100% مظبوطة عشان العرض والقفل التسلسلي يشتغلوا صح. **
    if (!endedMarker && finalTotal > 0 && finalWatched / finalTotal >= 0.97) {
      finalWatched = finalTotal
    }
    const completed = finalTotal > 0 && (finalWatched / finalTotal) >= 0.9

    const progress = await db.videoProgress.upsert({
      where: { studentId_videoId: { studentId, videoId } },
      update: {
        watchedSeconds: finalWatched,
        totalSeconds: finalTotal,
        completed,
        lastWatchedAt: new Date(),
      },
      create: {
        studentId,
        videoId,
        watchedSeconds: finalWatched,
        totalSeconds: finalTotal,
        completed,
      },
    })

    return NextResponse.json({ progress, completed }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Video progress save error:', error)
    return NextResponse.json({ error: 'Failed to save progress' }, { status: 500 })
  }
}

// GET /api/video-progress/admin?grade=xxx - Admin: get all students' video progress
export async function ADMIN_GET(request: NextRequest) {
  // This is handled via query param in GET
  return GET(request)
}
