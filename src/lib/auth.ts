// ============================================================
// (2026-س) نظام الحماية المركزي — تحصين شامل بعد تسريب بيانات الطلاب
// ============================================================
// الحادثة: API كان بيرجّع كل بيانات الطلاب (وكلمات السر نص صريح) لأي حد
// من غير تسجيل دخول. الملف ده هو قفل الباب:
//   1) جلسات موقّعة HMAC (كوكي httpOnly) — الطالب/الأدمن/ولي الأمر
//   2) requireRole: يتحقق من الكوكي **ويحمّل المستخدم من قاعدة البيانات**
//      — عمرنا ما نثق في role/id/price من البادي أو الكويري أو الهيدر
//   3) sanitizeStudent: ممنوع كلمة السر تخرج في أي رد مهما كانت الصلاحية
//   4) rateLimit: حد أقصى للمحاولات (دخول 10/دقيقة لكل IP وكل حساب)
//   5) audit: سجل تدقيق — فشل الدخول، أفعال الأدمن، الأخطاء
//   6) hashPassword/verifyPassword: bcrypt على كلمات السر + ترقية تلقائية
//      للقيم القديمة النص الصريح أول ما صاحبها يسجل دخول
// ============================================================
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import bcrypt from 'bcryptjs'

export const SESSION_COOKIE = 'p_session'
export const SESSION_TTL_SEC = 60 * 60 * 24 * 7 // أسبوع

export type SessionRole = 'student' | 'admin' | 'parent'

export interface SessionPayload {
  v: 1
  sub: string
  role: SessionRole
  /** full = جلسة كاملة | reset = جلسة تحديد كلمة سر جديدة بس */
  scope: 'full' | 'reset'
  exp: number
  jti: string
}

// ------------------------------------------------------------
// السر السري للتوقيع — لا يُكتب في الكود ولا في git أبدًا
// الترتيب: SESSION_SECRET من البيئة (المطلوب في الإنتاج) → أسرار قاعدة
// البيانات الموجودة في بيئة التشغيل نفسها (سيرفر-أونلي، مش موجودة في
// المستعرض ولا في الريبو) → تحذير واضح في اللوج.
// ------------------------------------------------------------
let warnedNoSecret = false
function getSecret(): string {
  const envSecret = process.env.SESSION_SECRET
  if (envSecret && envSecret.length >= 16) return envSecret
  const dbish =
    process.env.TURSO_AUTH_TOKEN ||
    process.env.DATABASE_AUTH_TOKEN ||
    process.env.DATABASE_URL ||
    ''
  if (dbish) return createHmac('sha256', 'p-session-v1').update(dbish).digest('hex')
  if (!warnedNoSecret) {
    warnedNoSecret = true
    console.warn(
      '[auth] ⚠️ لا يوجد SESSION_SECRET في البيئة — يعمل الآن بسر تطويري مؤقت. يجب ضبط SESSION_SECRET في Coolify فورًا وإلا الجلسات قابلة للتزوير.'
    )
  }
  return 'dev-only-secret-' + 'rotate-me-in-production'
}

function b64url(buf: Buffer): string {
  return buf.toString('base64url')
}

function sign(data: string): string {
  return b64url(createHmac('sha256', getSecret()).update(data).digest())
}

/** إصدار توكن جلسة موقّع */
export function issueToken(
  payload: { sub: string; role: SessionRole; scope?: 'full' | 'reset' },
  ttlSec?: number
): string {
  const p: SessionPayload = {
    v: 1,
    sub: payload.sub,
    role: payload.role,
    scope: payload.scope || 'full',
    exp: Math.floor(Date.now() / 1000) + (ttlSec || SESSION_TTL_SEC),
    jti: randomBytes(12).toString('base64url'),
  }
  const data = b64url(Buffer.from(JSON.stringify(p)))
  return data + '.' + sign(data)
}

/** التحقق من التوكن — توقيع + صلاحية. مفيش أي ثقة في محتواه من غير التوقيع */
export function verifyToken(token: string | undefined | null): SessionPayload | null {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [data, sig] = parts
  const expected = sign(data)
  try {
    const a = Buffer.from(sig)
    const b = Buffer.from(expected)
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  } catch {
    return null
  }
  try {
    const p = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionPayload
    if (p.v !== 1 || !p.sub || !p.role) return null
    if (!p.exp || p.exp * 1000 < Date.now()) return null
    if (p.scope !== 'full' && p.scope !== 'reset') return null
    return p
  } catch {
    return null
  }
}

/** قراءة الجلسة من الكوكي — تشتغل مع NextRequest ومع Request العادي */
export function readSession(req: NextRequest | Request): SessionPayload | null {
  let token: string | undefined
  const anyReq = req as any
  try {
    token = anyReq.cookies?.get?.(SESSION_COOKIE)?.value
  } catch {
    token = undefined
  }
  if (!token) {
    const header = req.headers.get('cookie') || ''
    for (const part of header.split(';')) {
      const [k, ...rest] = part.trim().split('=')
      if (k === SESSION_COOKIE) {
        token = rest.join('=')
        break
      }
    }
  }
  return verifyToken(token)
}

/** جلسة أدمن صالحة (جلسة تحديد كلمة سر لا تُحسب) */
export function isAdminSession(req: NextRequest | Request): boolean {
  const s = readSession(req)
  return !!s && s.role === 'admin' && s.scope === 'full'
}

export function setSessionCookie(res: NextResponse, token: string, ttlSec?: number) {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: ttlSec || SESSION_TTL_SEC,
    secure: process.env.NODE_ENV === 'production',
  })
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    secure: process.env.NODE_ENV === 'production',
  })
}

// ------------------------------------------------------------
// requireRole — القفل الموحد لكل راوتات البيانات
// يرجّع Authed عند النجاح أو NextResponse (401/403) عند الرفض.
// الاستخدام:
//   const auth = await requireRole(req, ['admin'])
//   if (auth instanceof NextResponse) return auth
// ------------------------------------------------------------
export interface Authed<T = any> {
  session: SessionPayload
  user: T
  ip: string
}

function unauthorized(): NextResponse {
  return NextResponse.json(
    { error: 'مطلوب تسجيل الدخول' },
    { status: 401, headers: { 'Cache-Control': 'no-store' } }
  )
}

function forbidden(): NextResponse {
  return NextResponse.json(
    { error: 'غير مصرّح' },
    { status: 403, headers: { 'Cache-Control': 'no-store' } }
  )
}

export async function requireRole(
  req: NextRequest | Request,
  roles: SessionRole[]
): Promise<Authed | NextResponse> {
  const session = readSession(req)
  if (!session) return unauthorized()
  if (roles.indexOf(session.role) === -1) return forbidden()
  // جلسة تحديد كلمة سر لا تفتح أي بيانات — بتفتح تغيير كلمة السر بس
  if (session.scope !== 'full') return unauthorized()

  let user: any = null
  try {
    if (session.role === 'student') {
      user = await db.student.findUnique({ where: { id: session.sub } })
      if (!user) return unauthorized()
      // الحسابات المرفوضة ممنوعة خالص
      if (user.status === 'rejected' || user.status === 'refused') return forbidden()
    } else if (session.role === 'parent') {
      const rows: any[] = await db.$queryRawUnsafe(
        'SELECT id, name, phone FROM Parent WHERE id = ? LIMIT 1',
        session.sub
      )
      user = rows && rows[0] ? rows[0] : null
      if (!user) return unauthorized()
    } else if (session.role === 'admin') {
      const rows: any[] = await db.$queryRawUnsafe(
        'SELECT id, email, name FROM Admin WHERE id = ? LIMIT 1',
        session.sub
      )
      user = rows && rows[0] ? rows[0] : null
      if (!user) return unauthorized()
    }
  } catch {
    return unauthorized()
  }

  return { session, user, ip: clientIp(req) }
}

export async function requireAdmin(req: NextRequest | Request) {
  return requireRole(req, ['admin'])
}

/** جلسة «لازم تغير كلمة السر» — بتسمح بتغيير كلمة السر بس */
export async function requireResetSession(
  req: NextRequest | Request
): Promise<Authed | NextResponse> {
  const session = readSession(req)
  if (!session || session.scope !== 'reset') return unauthorized()
  const full = await requireRole(req, [session.role])
  if (full instanceof NextResponse) {
    // requireRole يرفض جلسة reset — بنعيد تحميل المستخدم هنا يدويًا
    try {
      if (session.role === 'student') {
        const user = await db.student.findUnique({ where: { id: session.sub } })
        if (!user) return unauthorized()
        return { session, user, ip: clientIp(req) }
      }
      if (session.role === 'parent') {
        const rows: any[] = await db.$queryRawUnsafe(
          'SELECT id, name, phone FROM Parent WHERE id = ? LIMIT 1',
          session.sub
        )
        if (!rows || !rows[0]) return unauthorized()
        return { session, user: rows[0], ip: clientIp(req) }
      }
    } catch {
      return unauthorized()
    }
    return unauthorized()
  }
  return full
}

/** الطالب يشوف بياناته هو بس — والأدمن يشوف الكل */
export async function requireSelfOrAdmin(
  req: NextRequest | Request,
  studentId: string
): Promise<Authed | NextResponse> {
  const auth = await requireRole(req, ['student', 'admin'])
  if (auth instanceof NextResponse) return auth
  if (auth.session.role === 'admin') return auth
  if (auth.session.sub !== studentId) return forbidden()
  return auth
}

// ------------------------------------------------------------
// تنقية الردود — كلمة السر ممنوعة على كل الطرق مهما كانت الصلاحية
// حقول ربط الجهاز بتتشال من ردود الطلاب (معرفتها تسمح بتزوير الربط)
// ------------------------------------------------------------
const STUDENT_SENSITIVE_FIELDS = [
  'password',
  'deviceId',
  'deviceFp',
  'deviceTraits',
  'creationDeviceId',
  'creationDeviceFp',
  'deviceType',
]

/** للطلاب وولياء الأمور — شيل كلمة السر وحقول الجهاز */
export function sanitizeStudent<T extends Record<string, any>>(s: T | null | undefined): any {
  if (!s) return s
  const out: any = { ...s }
  for (const f of STUDENT_SENSITIVE_FIELDS) delete out[f]
  return out
}

/** للأدمن فقط — يشوف حقول الجهاز (لوحة فك الربط) لكن **عمرنا ما** كلمة السر */
export function sanitizeStudentAdmin<T extends Record<string, any>>(s: T | null | undefined): any {
  if (!s) return s
  const out: any = { ...s }
  delete out.password
  return out
}

// ------------------------------------------------------------
// محدد المعدل — داخل الذاكرة لكل نسخة سيرفر (Docker = نسخة واحدة)
// ------------------------------------------------------------
const buckets = new Map<string, number[]>()

export function rateLimit(
  key: string,
  limit: number,
  windowMs = 60_000
): { ok: boolean; retryAfter: number } {
  const now = Date.now()
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs)
  if (arr.length >= limit) {
    buckets.set(key, arr)
    return { ok: false, retryAfter: Math.max(1, Math.ceil((windowMs - (now - arr[0])) / 1000)) }
  }
  arr.push(now)
  buckets.set(key, arr)
  // تنظيف دوري بسيط عشان الذاكرة ما تنتفخش
  if (buckets.size > 10000) {
    for (const [k, v] of buckets) {
      if (v.length === 0 || now - v[v.length - 1] > windowMs) buckets.delete(k)
    }
  }
  return { ok: true, retryAfter: 0 }
}

export function rateLimited(retryAfter: number): NextResponse {
  return NextResponse.json(
    { error: 'محاولات كثيرة جدًا — انتظر دقيقة ثم أعد المحاولة' },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfter),
        'Cache-Control': 'no-store',
      },
    }
  )
}

export function clientIp(req: NextRequest | Request): string {
  const xff = req.headers.get('x-forwarded-for')
  if (xff) return xff.split(',')[0].trim().slice(0, 60)
  return (req.headers.get('x-real-ip') || 'unknown').slice(0, 60)
}

/** حد الدخول: 10 محاولات/دقيقة لكل IP **و** لكل حساب (طلب المستر المباشر) */
export function loginRateLimit(req: NextRequest | Request, accountKey?: string) {
  const ip = clientIp(req)
  const byIp = rateLimit('login:ip:' + ip, 10)
  if (!byIp.ok) return byIp
  if (accountKey) {
    const byAcc = rateLimit('login:acc:' + accountKey, 10)
    if (!byAcc.ok) return byAcc
  }
  return { ok: true, retryAfter: 0 }
}

// ------------------------------------------------------------
// سجل التدقيق — فشل الدخول + أفعال الأدمن + الحوادث
// ------------------------------------------------------------
export async function audit(entry: {
  actor?: string
  actorId?: string
  action: string
  target?: string
  ip?: string
  details?: string
}) {
  try {
    await db.$executeRawUnsafe(
      "INSERT INTO AuditLog (id, actor, actorId, action, target, ip, details, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)",
      randomBytes(16).toString('hex'),
      (entry.actor || '').slice(0, 60),
      (entry.actorId || '').slice(0, 64),
      (entry.action || '').slice(0, 60),
      (entry.target || '').slice(0, 120),
      (entry.ip || '').slice(0, 60),
      (entry.details || '').slice(0, 500)
    )
  } catch {
    // السجل ما يوقفش الطلب أبدًا
  }
}

export async function logAuthFailure(
  kind: string,
  identifier: string,
  req: NextRequest | Request,
  details?: string
) {
  await audit({
    actor: kind,
    action: 'auth_fail',
    target: identifier.slice(0, 80),
    ip: clientIp(req),
    details: details,
  })
}

// ------------------------------------------------------------
// كلمات السر — bcrypt + توافق مع القيم القديمة النص الصريح
// القديم كان بيطبّع كلمة السر (مسافات/أرقام عربية/حالة حروف) — التطبيع
// نفسه بيتطبق قبل الهاش عشان الدخول القديم يشتغل بعد الترقية.
// ------------------------------------------------------------
export function normalizePassword(v: string, foldArabic = false): string {
  let t = String(v || '')
  t = t.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  t = t.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
  // تشكيل/تطويل — نفس تطبيع الدخول القديم (squash) للأدمن
  t = t.replace(/[\u064B-\u065F\u0670\u0640]/g, '')
  if (foldArabic) {
    t = t
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
  }
  return t.replace(/\s+/g, '').trim().toLowerCase()
}

export function isHashedPassword(stored: string): boolean {
  const s = String(stored || '')
  return (
    s.startsWith('$2a$') || s.startsWith('$2b$') || s.startsWith('$2y$') || s.startsWith('$argon2')
  )
}

export function hashPassword(plain: string, foldArabic = false): string {
  return bcrypt.hashSync(normalizePassword(plain, foldArabic), 10)
}

/** يتحقق من كلمة السر ضد قيمة مخزنة (هاش أو نص قديم) */
export function verifyPassword(plain: string, stored: string, foldArabic = false): boolean {
  const s = String(stored || '')
  const norm = normalizePassword(plain, foldArabic)
  if (isHashedPassword(s)) {
    try {
      return bcrypt.compareSync(norm, s)
    } catch {
      return false
    }
  }
  return s.length > 0 && normalizePassword(s, foldArabic) === norm
}

export const BCRYPT_ROUNDS = 10

// ------------------------------------------------------------
// إصلاح ذاتي لجداول الحماية (AuditLog + أعمدة إجبار تغيير كلمة السر)
// + الترحيل لمرة واحدة: كل الحسابات اللي كلمة سرها كانت نص صريح واتسربت
// لازم تغير كلمة السر عند أول دخول (طلب صاحب المنصة بعد الحادثة).
// ده بيحصل مرة واحدة في أول اتصال — العلم pwd_secure_v1 بيمنع التكرار.
// لو المستر عايز يلغي الإجبار: خلي SiteConfig 'pwd_force_reset' = '0'
// قبل أول تشغيل بعد التحديث.
// ------------------------------------------------------------
let securitySchemaReady: Promise<void> | null = null
export function ensureSecuritySchema(): Promise<void> {
  if (!securitySchemaReady) {
    securitySchemaReady = (async () => {
      try {
        await db.$executeRawUnsafe(
          "CREATE TABLE IF NOT EXISTS AuditLog (id TEXT PRIMARY KEY, actor TEXT DEFAULT '', actorId TEXT DEFAULT '', action TEXT DEFAULT '', target TEXT DEFAULT '', ip TEXT DEFAULT '', details TEXT DEFAULT '', createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)"
        )
      } catch (e) {}
      try {
        await db.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS idx_audit_created ON AuditLog(createdAt)')
      } catch (e) {}
      try {
        await db.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS idx_audit_action ON AuditLog(action, createdAt)')
      } catch (e) {}
      try {
        await db.$executeRawUnsafe('ALTER TABLE Student ADD COLUMN mustResetPassword INTEGER NOT NULL DEFAULT 0')
      } catch (e) {}
      try {
        await db.$executeRawUnsafe('ALTER TABLE Parent ADD COLUMN mustResetPassword INTEGER NOT NULL DEFAULT 0')
      } catch (e) {}
      try {
        await db.$executeRawUnsafe('ALTER TABLE Admin ADD COLUMN mustResetPassword INTEGER NOT NULL DEFAULT 0')
      } catch (e) {}

      // الترحيل لمرة واحدة — إجبار تغيير كلمة السر لكل الحسابات
      try {
        let forceEnabled: any = null
        try {
          forceEnabled = await db.siteConfig.findUnique({ where: { key: 'pwd_force_reset' } })
        } catch (e0) {}
        // الافتراضي: مفعّل (الكلمات كانت مكشوفة فعلًا في الحادثة)
        if (!forceEnabled || forceEnabled.value !== '0') {
          let done: any = null
          try {
            done = await db.siteConfig.findUnique({ where: { key: 'pwd_secure_v1' } })
          } catch (e1) {}
          if (!done || done.value !== '1') {
            try {
              await db.$executeRawUnsafe('UPDATE Student SET mustResetPassword = 1')
            } catch (e2) {}
            try {
              await db.$executeRawUnsafe('UPDATE Parent SET mustResetPassword = 1')
            } catch (e3) {}
            // (2026-س) أي حساب أدمن/ولي أمر كلمة سره لسه نص صريح (مش هاش)
            // بيتعلّم إجبار تغيير فورًا — كانت مكشوفة في قاعدة البيانات
            try {
              await db.$executeRawUnsafe("UPDATE Admin SET mustResetPassword = 1 WHERE password NOT LIKE '$2%' AND password != ''")
            } catch (e6) {}
            try {
              await db.$executeRawUnsafe("UPDATE Parent SET mustResetPassword = 1 WHERE password NOT LIKE '$2%' AND password != ''")
            } catch (e7) {}
            try {
              await db.siteConfig.create({ data: { key: 'pwd_secure_v1', value: '1' } })
            } catch (e4) {
              try {
                await db.siteConfig.update({ where: { key: 'pwd_secure_v1' }, data: { value: '1' } })
              } catch (e5) {}
            }
            await audit({ actor: 'system', action: 'pwd_force_reset_migration', details: 'كل الحسابات مطالب بتغيير كلمة السر بعد التسريب' })
          }
        }
      } catch (eMig) {}

      // (2026-س) فحص الهاش مستقل عن العلم الأول — بيتشغل مرة واحدة برضه
      // (pwd_hash_audit_v1) وعلامته بتعلم أي حساب أدمن/ولي أمر كلمة سره
      // لسه نص صريح بأنه لازم يغير فورًا — حتى لو العلم الأول اشتغل قبل كده.
      try {
        let hashAudit: any = null
        try {
          hashAudit = await db.siteConfig.findUnique({ where: { key: 'pwd_hash_audit_v1' } })
        } catch (eH0) {}
        if (!hashAudit || hashAudit.value !== '1') {
          try {
            await db.$executeRawUnsafe("UPDATE Admin SET mustResetPassword = 1 WHERE password NOT LIKE '$2%' AND password != ''")
          } catch (eH1) {}
          try {
            await db.$executeRawUnsafe("UPDATE Parent SET mustResetPassword = 1 WHERE password NOT LIKE '$2%' AND password != ''")
          } catch (eH2) {}
          try {
            await db.siteConfig.create({ data: { key: 'pwd_hash_audit_v1', value: '1' } })
          } catch (eH3) {
            try {
              await db.siteConfig.update({ where: { key: 'pwd_hash_audit_v1' }, data: { value: '1' } })
            } catch (eH4) {}
          }
          await audit({ actor: 'system', action: 'pwd_hash_audit', details: 'الحسابات ذات كلمات السر النص الصريح اتعلّمت إجبار تغيير' })
        }
      } catch (eHashAudit) {}
    })()
  }
  return securitySchemaReady
}
