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
//
// (و154) التحصين الكامل — منقول من منصة مستر شريف بالحرف:
//   هيدرات الأمان على كل ردود المنصة (API + الصفحات) مش الـ API بس:
//   - HSTS: المتصفح بيفضل HTTPS إجباري سنتين بعد أول زيارة
//   - X-Content-Type-Options: nosniff — ممنوع تخمين أنواع الملفات
//   - Referrer-Policy: no-referrer — مفيش تسريب مسارات للمنصات التانية
//   - X-Frame-Options: SAMEORIGIN + frame-ancestors 'self' — ممنوع
//     موقع تاني يحط المنصة في iframe (كليك جاكينج)
//   - Permissions-Policy: كاميرا/مايك/موقع جغرافي مقفولين
//   - CSP كاملة لما الطلب https فعلًا: default-src 'self' +
//     script-src 'self' 'unsafe-inline' (الـ inline ضروري لسكربتات
//     hydration بتاع Next.js) + object-src 'none' + base-uri 'self'
//     + form-action 'self' + img/media/font/frame https عشان فيديوهات
//     المستر (YouTube/Vimeo/Streamable) والخطوط بره — http Plain بيتمنع
//   نشر Coolify عبر http://IP:PORT بيفضل شغال من غير ما يتقفل بره
//   (الـ CSP والـ redirect بيتحطوا لما الطلب فعلًا https بس).
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { GATE_HEADER, GATE_TOKEN } from '@/lib/gate'

const HSTS = 'max-age=63072000; includeSubDomains'
const CSP_STRICT = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; media-src 'self' blob: https:; font-src 'self' data: https://fonts.gstatic.com https:; connect-src 'self' https: wss:; frame-src 'self' https:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; upgrade-insecure-requests"

/** هيدرات الأمان الإجبارية على أي رد — من غير استثناء حتى الردود 401/403 */
function secure(res: NextResponse): NextResponse {
  res.headers.set('Cache-Control', 'no-store')
  res.headers.set('Strict-Transport-Security', HSTS)
  res.headers.set('X-Content-Type-Options', 'nosniff')
  res.headers.set('Referrer-Policy', 'no-referrer')
  res.headers.set('X-Frame-Options', 'SAMEORIGIN')
  res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  // (و154) مسح إعلان HTTP/3 الميت — UDP/443 مقفول على السيرفر بالقياس من
  // 10 دول والبروكسي معلن h3 بكاش 30 يوم — كروم بيجرب QUIC الميت فيقع في
  // «This page couldn't load». alt-svc: clear بيمسح الكاش فبترجع TCP فورًا
  // — RFC 7838 §4.1. harm-free لو البروكسي فوقنا بيكتبه.
  try {
    res.headers.set('Alt-Svc', 'clear')
  } catch (eA) {}
  return res
}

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
    return secure(
      NextResponse.json(
        { error: 'طلبات كثيرة جدًا — انتظر قليلاً ثم أعد المحاولة' },
        { status: 429, headers: { 'Retry-After': String(retry) } }
      )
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
  return secure(res)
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

  /* (و154) الصفحات والملفات — هيدرات الأمان + إجبار https للدومينات الحقيقية.
     الوصول عبر IP (نشر Coolify http://IP:PORT) بيفضل http زي ما هو. */
  if (!pathname.startsWith('/api')) {
    const proto = String(req.headers.get('x-forwarded-proto') || '')
    const host = String(req.headers.get('x-forwarded-host') || req.nextUrl.host || '')
    const hostNoPort = String(host.split(':')[0] || '')
    const isIpHost = /^\d{1,3}(\.\d{1,3}){3}$/.test(hostNoPort) || hostNoPort === 'localhost' || hostNoPort === '[::1]'
    const isHttps = proto.indexOf('https') !== -1
    /* ملفات المنصة الثابتة — تعدي عادي من غير هيدرات زايدة */
    if (
      pathname.startsWith('/_next/') ||
      pathname === '/favicon.ico' ||
      pathname === '/sw.js' ||
      pathname === '/manifest.json' ||
      pathname.startsWith('/images/') ||
      pathname.startsWith('/files/') ||
      pathname.startsWith('/icons/')
    ) {
      return NextResponse.next()
    }
    if (!isHttps && proto && proto.indexOf('http') !== -1 && !isIpHost) {
      const url = req.nextUrl.clone()
      url.protocol = 'https:'
      const redirect = NextResponse.redirect(url, 308)
      redirect.headers.set('Strict-Transport-Security', HSTS)
      return redirect
    }
    const pageRes = secure(NextResponse.next())
    if (isHttps) pageRes.headers.set('Content-Security-Policy', CSP_STRICT)
    return pageRes
  }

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

  return secure(
    NextResponse.json({ error: 'مطلوب تسجيل الدخول' }, { status: 401 })
  )
}

export const config = {
  matcher: ['/api/:path*', '/((?!api|_next/static|_next/image|favicon.ico|sw.js|images|files|icons|manifest).*)'],
}
