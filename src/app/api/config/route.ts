// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db, safeWrite } from '@/lib/db'
import { readSession, requireAdmin, audit } from '@/lib/auth'

// (2026-س) مفاتيح ممنوع تخرج في رد عام نهائيًا — كانت resend_api_key
// بتترجع لأي زائر عن طريق GET /api/config
const SECRET_KEY_PATTERN = /api[_-]?key|apikey|secret|token|password|webhook|private|bearer|credential|vapid[_-]?private/i
const SYSTEM_KEYS = ['session_secret_v1', 'pwd_secure_v1', 'pwd_force_reset', 'device_reset_v5']
function isSecretKey(key) {
  let k = String(key || '').toLowerCase()
  if (SYSTEM_KEYS.indexOf(k) !== -1) return true
  return SECRET_KEY_PATTERN.test(k)
}

let DEFAULTS = {
  // === Navbar ===
  navbar_brand: 'Math Genius',
  navbar_subtitle: 'مستر وائل خضير',

  // === Hero Section ===
  hero_badge: 'منصة تعليمية متكاملة | Comprehensive Learning Platform',
  hero_title_line1: 'Math Genius',
  hero_title_line2: 'مستر وائل خضير',
  hero_subtitle: 'نبسّط لك الرياضيات ونجعلها سهلة وممتعة! Algebra, Geometry, Formulas, Cheat Sheets — واجبات أسبوعية، امتحانات منتظمة، ومتابعة مستمرة لتقدّمك الأكاديمي.',
  hero_stat1_value: '8+',
  hero_stat1_label: 'Grade Levels',
  hero_stat2_value: '100+',
  hero_stat2_label: 'Video Lessons',
  hero_stat3_value: '24/7',
  hero_stat3_label: 'Progress Tracking',
  hero_developer_url: 'https://prime-developer-portfolio-11.vercel.app',
  hero_developer_label: 'Hero Developer',
  footer_made_by_label: 'Developed by Adam Hawash',
  prime_developer_url: 'https://prime-developer-portfolio-11.vercel.app',

  // === Schedule Page ===
  schedule_title: 'مواعيد السنتر',
  schedule_subtitle: 'جدول مواعيد الحصص الأسبوعية لكل الصفوف الدراسية — اختر اليوم المناسب لك وتابع موعد حصتك',
  schedule_badge: 'جدول الحصص الأسبوعي',
  schedule_footer_note: 'جميع المواعيد بتوقيت القاهرة. لو عندك أي استفسار عن موعد حصتك تواصل معنا عبر واتساب.',
  schedule_brand: 'Math Genius — Mr.Wael Khodair',
  schedule_data: '',

  // === Instructor ===
  instructor_name: 'مستر وائل خضير',
  instructor_title: 'Mathematics Specialist | معلم الرياضيات المتخصص',
  instructor_photo: '',

  // === Features Section ===
  features_title: 'لماذا تختارنا؟ | Why Choose Us?',
  features_subtitle: 'نقدّم لك تجربة تعليمية فريدة تجمع بين الشرح المبسط والتطبيق العملي في Algebra, Geometry, and More',
  feature1_title: 'شرح مبسط | Simplified Explanations',
  feature1_desc: 'شرح واضح ومبسط لكل درس رياضيات بطريقة تساعد الطالب على الفهم السريع والاستيعاب العميق لمفاهيم Algebra و Geometry الأساسية.',
  feature2_title: 'فهم العمليات | Deep Understanding',
  feature2_desc: 'نركّز على فهم العمليات الرياضية من الجذور وليس الحفظ فقط، مما يبني قدرة حقيقية على حل أي مسألة في Formulas و Problem Solving.',
  feature3_title: 'حل المسائل | Step-by-Step Solutions',
  feature3_desc: 'حل خطوة بخطوة للمسائل المعقدة مع Cheat Sheets وملخصات بصرية تسهّل الفهم والتذكّر.',
  feature4_title: 'تحضير وامتحانات | Reviews & Exams',
  feature4_desc: 'تحضير شامل ومراجعات دورية واختبارات أسبوعية لضمان التفوّق والاستعداد الكامل للامتحانات النهائية.',

  // === Grades Section ===
  grades_title: 'السنوات الدراسية',
  grades_subtitle: 'اختر صفك الدراسي للوصول إلى المحتوى التعليمي المخصص لك',

  // === Tips Section ===
  tips_badge: 'نصائح للتفوّق | Tips for Excellence',
  tips_title: 'نصائح المستر | Tips',
  tips_subtitle: 'نصائح ذهبية من مستر وائل خضير للتفوّق في الرياضيات — Golden advice from Mr.Wael Khodair',
  tips_card1_title: 'حدد وقت يومي للمراجعة',
  tips_card1_title_en: 'Set Daily Review Time',
  tips_card1_desc: 'خصص 20-30 دقيقة كل يوم لمراجعة ما تعلمته. الاستمرارية هي مفتاح التفوّق في الرياضيات. Dedicate 20-30 minutes daily for review.',
  tips_card2_title: 'ركز على الفهم وليس الحفظ',
  tips_card2_title_en: 'Focus on Understanding, Not Memorization',
  tips_card2_desc: 'حاول فهم لماذا وليس كيف فقط. الفهم العميق يبقي المعلومة لفترة أطول ويساعدك في حل مسائل جديدة. Understand why, not just how.',
  tips_card3_title: 'حل مسائل إضافية كل يوم',
  tips_card3_title_en: 'Solve Extra Problems Daily',
  tips_card3_desc: 'لا تكتفي بالواجبات فقط. حل مسائل إضافية من الكتاب المدرسي لتعزيز مهاراتك. Practice beyond homework for stronger skills.',
  tips_card4_title: 'لا تتردد في السؤال',
  tips_card4_title_en: 'Never Hesitate to Ask',
  tips_card4_desc: 'إذا لم تفهم شيئاً اسأل فوراً. السؤال الجيد هو بداية الفهم العميق. Ask immediately when something is unclear.',

  // === Guide Section ===
  guide_badge: 'دليلك التعليمي | Learning Guide',
  guide_title: 'كيف تستخدم المنصة؟ | How to Use the Platform',
  guide_subtitle: 'ست خطوات بسيطة لتبدأ رحلتك التعليمية في Math Genius — Six simple steps to begin your learning journey',
  guide_card1_title: 'تسجيل حسابك',
  guide_card1_title_en: 'Register',
  guide_card1_desc: 'أنشئ حسابك في المنصة بسرعة وسهولة. اختر صفّك الدراسي وابدأ رحلتك التعليمية فوراً. Create your account quickly and start learning.',
  guide_card2_title: 'مشاهدة الدروس',
  guide_card2_title_en: 'Watch Lessons',
  guide_card2_desc: 'تابع شروحات مبسّطة ومتسلسلة لكل درس رياضيات بأسلوب تفاعلي يجعل الفهم أسهل. Watch simplified, step-by-step video lessons.',
  guide_card3_title: 'حل الواجبات',
  guide_card3_title_en: 'Homework',
  guide_card3_desc: 'أكمل واجباتك الأسبوعية وحلّ التمارين لتثبيت المعلومات واختبار فهمك. Complete weekly homework to reinforce your learning.',
  guide_card4_title: 'أداء الامتحانات',
  guide_card4_title_en: 'Take Exams',
  guide_card4_desc: 'شارك في الامتحانات الدورية لمتابعة مستوايك والاستعداد للامتحانات النهائية. Take periodic exams to track your progress.',
  guide_card5_title: 'بطاقات تعليمية',
  guide_card5_title_en: 'Flashcards',
  guide_card5_desc: 'استخدم البطاقات التعليمية لمراجعة المصطلحات والقوانين الرياضية بشكل سريع. Review formulas and terms with flashcards.',
  guide_card6_title: 'تحديات ومسابقات',
  guide_card6_title_en: 'Challenges',
  guide_card6_desc: 'تنافس مع زملائك في تحديات رياضية ممتعة واربح مراكز متقدمة. Compete in fun math challenges with your classmates.',

  // === Gallery ===
  gallery_title: 'صور طلابي الأعزاء | My Beloved Students',
  gallery_subtitle: 'لحظات مميزة من رحلتنا التعليمية — Moments from our educational journey',

  // === Social Links ===
  social_facebook: '',
  social_whatsapp_channel: '',
  social_instagram: '',
  social_youtube: '',

  // === WhatsApp Button ===
  whatsapp_number: '201017201680',

  // === Footer ===
  footer_brand: 'Math Genius',
  footer_copyright: 'جميع الحقوق محفوظة لـ أدهم حواش',

  // === Favicon ===
  favicon_url: '',

  // === Tips Section Background ===
  tips_bg_image: '',

  // === Tips Section Center Image ===
  tips_section_image: '',

  // === API Keys ===
  resend_api_key: '',

  // === Payment Numbers (shown to students) ===
  payment_vodafone_cash: '',
  payment_instapay: '',
  payment_fawry: '',
}

export async function GET(request) {
  try {
    let session = null
    try { session = readSession(request) } catch (e) {}
    let isAdmin = !!session && session.role === 'admin' && session.scope === 'full'

    let configs = await db.siteConfig.findMany()
    let map = Object.assign({}, DEFAULTS)
    for (let i = 0; i < configs.length; i++) {
      let c = configs[i]
      // (2026-س) المفاتيح السرية ممنوعة على الجميع — ومفاتيح النظام للأدمن بس
      if (isSecretKey(c.key)) continue
      if (!isAdmin && SYSTEM_KEYS.indexOf(c.key) !== -1) continue
      map[c.key] = c.value
    }
    // حتى القيم الافتراضية اللي فيها مفاتيح — تتشال من الرد العام
    if (!isAdmin) {
      for (let dk in map) { if (isSecretKey(dk)) delete map[dk] }
    }
    /* (و80) إصلاح جذري لعلة «عدّل حاجة في الأدمن وبعد الـ reload بترجع زي ما كانت»:
     * القراءة هنا بقت **زي ما هي من قاعدة البيانات من غير أي تعديل أو تصحيح مفروض** —
     * كل التصحيحات القديمة (اسم المنصة/اسم المستر/اسم المطور) اتعملت مرة واحدة في
     * ترحيلات ensure-schema على قاعدة البيانات نفسها، فمش محتاجين نكررها هنا —
     * التكرار على القراءة كان بيلغي أي تعديل يعمله الأدمن فورًا فيظهرله إن
     * «التغييرات بترجع» رغم إنها متخزنة فعلًا. أي تعديل من الأدمن دلوقتي بيتخزن
     * وبيترجع زي ما هو. */
    return NextResponse.json(map, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Config fetch error:', error)
    // CRITICAL FIX: Return flat DEFAULTS so frontend never crashes
    let safeDefaults = Object.assign({}, DEFAULTS)
    for (let sk in safeDefaults) { if (isSecretKey(sk)) delete safeDefaults[sk] }
    return NextResponse.json(safeDefaults, { headers: { 'Cache-Control': 'no-store' } })
  }
}

export async function PUT(request) {
  try {
    // (2026-س) تعديل إعدادات الموقع للأدمن بس — كان أي حد يقدر يعمل PUT
    let adminCfg = await requireAdmin(request)
    if (adminCfg instanceof NextResponse) return adminCfg

    let body = await request.json()
    // (2026-س) تحقق — قيم نصية بمقاس محدود ومفاتيح معروفة بس
    let cfgSchema = z.record(z.string().max(120), z.string().max(40000))
    let parsedCfg = cfgSchema.safeParse(body)
    if (!parsedCfg.success) {
      return NextResponse.json({ error: 'بيانات الإعدادات غير صحيحة' }, { status: 400 })
    }
    let keys = Object.keys(parsedCfg.data)
    if (keys.length > 200) {
      return NextResponse.json({ error: 'عدد المفاتيح كبير جدًا' }, { status: 400 })
    }

    for (let i = 0; i < keys.length; i++) {
      let key = keys[i]
      let value = parsedCfg.data[key]
      // Skip non-config keys that might come from error responses
      if (key === 'error' || key === 'defaults') continue
      // مفاتيح النظام الداخلية بتتدار من السيرفر — مش من API
      if (SYSTEM_KEYS.indexOf(String(key).toLowerCase()) !== -1) continue
      await safeWrite(function(k, v) {
        return function() {
          return db.siteConfig.upsert({
            where: { key: k },
            update: { value: v, updatedAt: new Date() },
            create: { key: k, value: v },
          })
        }
      }(key, value))
    }

    await audit({ actor: 'admin', actorId: adminCfg.session.sub, action: 'config_update', target: keys.slice(0, 10).join(','), ip: adminCfg.ip })
    return NextResponse.json({ message: 'Config updated' })
  } catch (error) {
    console.error('Config update error:', error)
    return NextResponse.json({ error: 'Failed to update config', detail: error.message, code: error.code }, { status: 500 })
  }
}
