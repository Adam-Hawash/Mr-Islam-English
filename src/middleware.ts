// ============================================================
// (2026-س) بوابة الحماية لكل مسارات /api
// ============================================================
// القاعدة: أي طلب /api من غير جلسة صالحة يترفض 401 — إلا القائمة
// العامة الصريحة تحت (الراوتات دي برضه بتحمي نفسها جوّه بالتفصيل —
// البوابة دي طبقة أولى، والـ requireRole في كل راوت هو القفل الفعلي).
//
// كمان:
//   - Cache-Control: no-store على كل ردود الـ API (ممنوع الكاش يخزن بيانات)
//   - حد انفجار للمسارات الكتابية (30/دقيقة لكل IP) — والدخول أشد
//     (10/دقيقة) جوّه الراوتات نفسها
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { GATE_HEADER, GATE_TOKEN } from '@/lib/gate'

const SESSION_COOKIE = 'p_session'

/** مسارات عامة بأي ميثود (تسجيل دخول/حساب جديد/ويب هوك/جهاز-محدد) */
const PUBLIC_ANY: string[] = [
  '/api/auth/login',
  '/api/auth/admin-login',
  '/api/auth/student-register',
  '/api/parents/login',
  '/api/parents/register',
  '/api/health',
  '/api/bootstrap',
  '/api/cron/',
  '/api/notify-admin',
  '/api/notify-sweep',
  '/api/notify-sweep/',
  '/api/security/', // حارس أدوات المطوّر — فحص الحظر (devtools-check) وبلاغ المخالفة (devtools-strike) لازم يشتغلوا لأي زائر من غير جلسة
  '/api/arena/',
  '/api/player/',
  '/api/video-ticket',
  '/api/video-ticket/',
  '/api/device-messages',
  '/api/push/',
  '/api/page-image',
  '/api/complaints', // POST شكوى عامة — GET بيحرس جوّه للأدمن
]

/** مسارات عامة للقراءة بس (محتوى الموقع — من غير بيانات شخصية) */
const PUBLIC_GET: string[] = [
  '/api/config',
  '/api/site-config',
  '/api/catalog',
  '/api/books',
  '/api/gallery',
  '/api/announcements',
  '/api/leaderboard',
  '/api/social-links',
  '/api/videos',
  '/api/video-thumb/',
  '/api/video-duration',
  '/api/video-schedule',
  '/api/video-group-schedule',
  '/api/resolve-video',
  '/api/video-play',
  '/api/exams',
  '/api/homework',
  '/api/lessons',
  '/api/mindmap',
  '/api/discussions',
  '/api/grades',
  '/api/files/',
  '/api/gamify/leaderboards',
  '/api/products',
  '/api/orders', // POST طلب متجر عام — GET بيحرس جوّه
  '/api/promo',
]

function isPublicApi(pathname: string, method: string, search: URLSearchParams): boolean {
  // تسجيل دخول الطالب: GET /api/students?phone=&password= — الراوت نفسه
  // بيحرس ويصدر الجلسة. أي قراءة تانية لـ /api/students من غير جلسة = 401
  if (pathname === '/api/students') {
    if (method === 'GET' && search.has('phone')) return true
    if (method === 'POST') return true // إنشاء حساب جديد (عام)
    return false
  }
  // شكوى جديدة عامة / قراءة الشكاوى للأدمن بس (الراوت بيحرس)
  if (pathname === '/api/complaints' && method === 'POST') return true
  // صيدلية عامة — لكن /api/pharmacy/admin محمية
  if (pathname.startsWith('/api/pharmacy/') && !pathname.startsWith('/api/pharmacy/admin')) return true
  if (pathname.startsWith('/api/pharmacy')) return true

  if (PUBLIC_ANY.indexOf(pathname) !== -1) return true
  for (const p of PUBLIC_ANY) {
    if (p.endsWith('/') && pathname.startsWith(p)) return true
  }
  if (method === 'GET' || method === 'HEAD') {
    if (PUBLIC_GET.indexOf(pathname) !== -1) return true
    for (const p of PUBLIC_GET) {
      if (p.endsWith('/') && pathname.startsWith(p)) return true
    }
    // تفاصيل الإعلانات/الدروس/الامتحانات/الواجبات بالمفتاح — عامة للقراءة
    // (الراوت بيشيل نموذج الإجابة لغير الأدمن)
    if (/^\/api\/(announcements|lessons|exams|homework|gallery|books|mindmap|videos)\/[^/]+$/.test(pathname)) {
      return true
    }
  }
  return false
}

// محدد الانفجار — داخل الذاكرة لكل نسخة سيرفر
const burst = new Map<string, number[]>()
const WRITE_EXEMPT_HIGHER: Record<string, number> = {
  // نبضات تقدم الفيديو كل كم ثانية — حد أعلى عشان ما تكسرش
  '/api/video-progress': 90,
}

function burstLimit(pathname: string, ip: string): NextResponse | null {
  if (ip === 'unknown') return null
  const limit = WRITE_EXEMPT_HIGHER[pathname] ?? 30
  const key = 'w:' + ip + ':' + pathname
  const now = Date.now()
  const arr = (burst.get(key) || []).filter((t) => now - t < 60_000)
  if (arr.length >= limit) {
    burst.set(key, arr)
    const retry = Math.max(1, Math.ceil((60_000 - (now - arr[0])) / 1000))
    return NextResponse.json(
      { error: 'طلبات كثيرة جدًا — انتظر قليلاً ثم أعد المحاولة' },
      { status: 429, headers: { 'Retry-After': String(retry), 'Cache-Control': 'no-store' } }
    )
  }
  arr.push(now)
  burst.set(key, arr)
  if (burst.size > 10000) {
    for (const [k, v] of burst) {
      if (v.length === 0 || now - v[v.length - 1] > 60_000) burst.delete(k)
    }
  }
  return null
}

function withNoStore(res: NextResponse): NextResponse {
  res.headers.set('Cache-Control', 'no-store')
  return res
}

/* بوابة العملاء: أي نداء API من الكونسول (fetch/XHR يدوي من غير هيدر
   X-App-Gate) بيرجّع forbidden فورًا — طلب المستر الحرفي: كل حاجة
   في أدوات المطوّر تبقى Forbidden وما تجيبش أي معلومات زي المنصات الكبيرة.
   كود المنصة نفسه بيبعت الهيدر مع كل النداءات عبر باتش أول الـ body.
   تحميلات الصور/الفيديو/الـ iframe (Sec-Fetch-Dest مش empty) وما يطلع
   من السيرفر نفسه بتعدي عادي عبر فحص Sec-Fetch-Dest — فالمنصة بتشتغل
   والكونسول بس اللي بيتقفل. مسارات الحارس والـ push مستثناة. */
function gateOk(req: NextRequest): boolean {
  try {
    if (req.headers.get(GATE_HEADER) === GATE_TOKEN) return true
  } catch {}
  try {
    const dest = String(req.headers.get('sec-fetch-dest') || '').toLowerCase()
    if (!dest) return true
    if (dest !== 'empty') return true
  } catch {
    return true
  }
  return false
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl
  if (!pathname.startsWith('/api')) return NextResponse.next()

  const gateFree = pathname.startsWith('/api/security/') || pathname.startsWith('/api/push/')
  if (!gateFree && !gateOk(req)) {
    const fb = NextResponse.json({ error: 'forbidden' }, { status: 403 })
    return withNoStore(fb)
  }

  const method = req.method
  const xff = req.headers.get('x-forwarded-for') || ''
  const ip = xff ? xff.split(',')[0].trim().slice(0, 60) : 'unknown'

  if (isPublicApi(pathname, method, req.nextUrl.searchParams)) {
    // المسارات الكتابية العامة كمان ليها حد انفجار (anti-spam)
    if (method !== 'GET' && method !== 'HEAD') {
      const limited = burstLimit(pathname, ip)
      if (limited) return limited
    }
    return withNoStore(NextResponse.next())
  }

  // وجود كوكي الجلسة يخلي الطلب يعدي البوابة — التحقق التوقيعي وقاعدة
  // الصلاحية/الملكية بيحصلوا جوّه الراوت (requireRole / requireSelfOrAdmin)
  const hasSession = !!req.cookies.get(SESSION_COOKIE)?.value
  if (hasSession) {
    if (method !== 'GET' && method !== 'HEAD') {
      const limited = burstLimit(pathname, ip)
      if (limited) return limited
    }
    return withNoStore(NextResponse.next())
  }

  return NextResponse.json(
    { error: 'مطلوب تسجيل الدخول' },
    { status: 401, headers: { 'Cache-Control': 'no-store' } }
  )
}

export const config = {
  matcher: '/api/:path*',
}
