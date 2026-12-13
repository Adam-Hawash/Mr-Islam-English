'use client'
// ============================================================
// (2026-و111) رسايل حل الشكاوى على جهاز الطالب — Device Messages
// ------------------------------------------------------------
// بطلب المستر: طالب بيبعت شكوى (مثلاً ناسي الباسورد) من جهازه،
// والأدمن لما يحلها ويرد — الطالب أول ما يفتح المنصة من نفس
// الجهاز تظهرله رسالة فيها الحل (زي الباسورد الجديد).
// الجهاز بيتعرف من Device ID عشوائي محفوظ في localStorage —
// الرسالة بتتقري مرة واحدة وبعدين بتتعلم مقروءة.
// ثنائية اللغة من غير useT — بتقرأ مفتاح اللغة من localStorage
// (langKey) عشان نفس الملف يشتغل في كل المنصات.
// ============================================================
// (2026-س) بوابة قفل الجهاز — DeviceLockGate
// ------------------------------------------------------------
// بطلب المستر: «نغلق الجهاز» — لما الأدمن يقفل جهاز طالب من لوحة
// التحكم بتتبعت رسالة kind='lock' لجهازه، والبوابة دي بتقفل المنصة
// بالكامل (اوفرلاي ملء الشاشة) لحد ما توصل رسالة kind='unlock' أحدث.
// • فحص أول ما تتركيب + كل 60 ثانية طول ما هي مركّبة
// • الأحدث يغلب: آخر رسالة lock/unlock في القايمة هي اللي بتحدد الحالة
// • رسايل lock/unlock عمرها ما بتتعلم مقروءة من الكلينت — القفل عمره
//   ما بيرفع مع تعليم رسايل الشكاوى مقروءة، وبيفتح بس برسالة unlock
// ============================================================
import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { BadgeCheck, Lock } from 'lucide-react'

var DEVICE_KEY = 'mg-device-id'

/* Device ID عشوائي — بيتعمل مرة واحدة وبيفضل على الجهاز */
function readDeviceId(): string {
  try {
    var v = localStorage.getItem(DEVICE_KEY) || ''
    if (!v) {
      v = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : 'dev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 14)
      localStorage.setItem(DEVICE_KEY, v)
    }
    return v
  } catch (e) {
    return ''
  }
}

/* (2026-س) kind بييجي مع الرد دلوقتي — رسايل قفل/فتح الجهاز مش شكاوى */
type Msg = { id: string; title: string; body: string; kind?: string; createdAt?: string }

/* رسايل قفل/فتح الجهاز — ليها بوابة لوحدها (DeviceLockGate) وممنوع
   تظهر في دايلوج حل الشكاوى ولا تتعلم مقروءة مع الـ ack بتاعه */
function isLockKind(m: Msg): boolean {
  var k = String((m && m.kind) || '')
  return k === 'lock' || k === 'unlock'
}

export function DeviceMessages({ langKey = 'mg_lang' }: { langKey?: string }) {
  var [open, setOpen] = useState(false)
  var [messages, setMessages] = useState<Msg[]>([])
  var [ar, setAr] = useState(false)

  useEffect(function () {
    /* لغة الجهاز — افتراضي إنجليزي (المستر بيفتح المنصة EN) */
    try { setAr(localStorage.getItem(langKey) === 'ar') } catch (e) {}
    /* تأخير بسيط عشان المودال ميتضاربش مع تحميل الصفحة */
    var t = setTimeout(async function () {
      try {
        var dev = readDeviceId()
        if (!dev) return
        var res = await fetch('/api/device-messages?deviceId=' + encodeURIComponent(dev))
        var data: any = {}
        try { data = await res.json() } catch (e) {}
        var list = Array.isArray(data && data.messages) ? data.messages : []
        /* (2026-س) رسايل lock/unlock بتتعامل في DeviceLockGate — مش هنا */
        var dialogMsgs = list.filter(function (m: Msg) { return !isLockKind(m) })
        if (dialogMsgs.length > 0) {
          setMessages(dialogMsgs)
          setOpen(true)
        }
      } catch (e) {}
    }, 1200)
    return function () { clearTimeout(t) }
  }, [])

  async function ack() {
    setOpen(false)
    try {
      var dev = readDeviceId()
      if (!dev) return
      await fetch('/api/device-messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: dev, ids: messages.map(function (m) { return m.id }) }),
      })
    } catch (e) {}
  }

  if (messages.length === 0 && !open) return null

  return (
    <Dialog open={open} onOpenChange={function (v) { if (!v) ack() }}>
      <DialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-md rounded-2xl" dir={ar ? 'rtl' : 'ltr'}>
        <DialogHeader className="text-center space-y-3">
          <span className="mx-auto h-14 w-14 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <BadgeCheck className="h-8 w-8" />
          </span>
          <DialogTitle className="text-lg font-extrabold leading-snug">
            {ar ? 'تم حل شكوى بتاعتك ✅' : 'Your issue has been resolved ✅'}
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed">
            {ar
              ? 'المستر رد على الشكوى اللي بعتّها من الجهاز ده — دي الرسالة بتاعتك:'
              : 'The teacher replied to the complaint you sent from this device — here is your message:'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2.5 max-h-[45vh] overflow-y-auto" style={{ scrollbarWidth: 'thin' }}>
          {messages.map(function (m) {
            return (
              <div key={m.id} className="rounded-xl border bg-card p-3.5 space-y-1.5">
                {m.title ? <p className="text-sm font-bold">{m.title}</p> : null}
                {m.body ? <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">{m.body}</p> : null}
              </div>
            )
          })}
        </div>
        <Button onClick={ack} className="w-full h-11 text-sm font-bold">
          {ar ? 'تمام، فهمت' : 'Got it'}
        </Button>
      </DialogContent>
    </Dialog>
  )
}

/* ============================================================
   (2026-س) DeviceLockGate — بوابة قفل الجهاز
   ------------------------------------------------------------
   بتركب في بورتال الطالب (StudentPortal) — بتفحص رسايل الجهاز أول
   ما تتركيب وكل 60 ثانية. لو آخر رسالة lock/unlock كانت lock:
   اوفرلاي ملء الشاشة بيقفل المنصة خالص + منع سكرول الصفحة.
   القفل مش بيرفع لو الرسايل اتعلّمت مقروءة — بيرفع بس برسالة unlock
   أحدث منه (الأحدث يغلب). مفيش زرار «فهمت» هنا عن قصد — القفل
   بيفتح من لوحة المستر بس.
   ============================================================ */
var LOCK_POLL_MS = 60000

export function DeviceLockGate() {
  var [locked, setLocked] = useState(false)
  var [lockBody, setLockBody] = useState('')

  /* فحص فوري أول ما تتركيب + كل 60 ثانية طول ما هي مركّبة */
  useEffect(function () {
    var tick = async function () {
      try {
        var dev = readDeviceId()
        if (!dev) return
        var res = await fetch('/api/device-messages?deviceId=' + encodeURIComponent(dev))
        var data: any = {}
        try { data = await res.json() } catch (e) {}
        var list = Array.isArray(data && data.messages) ? data.messages : []
        /* القايمة بترتب بالأحدث الأول — أول رسالة lock/unlock هي الأحدث */
        for (var i = 0; i < list.length; i++) {
          var k = String((list[i] && list[i].kind) || '')
          if (k !== 'lock' && k !== 'unlock') continue
          if (k === 'lock') {
            setLocked(true)
            setLockBody(String((list[i] && list[i].body) || ''))
          } else {
            setLocked(false)
            setLockBody('')
          }
          break
        }
      } catch (e) {}
    }
    tick()
    var iv = setInterval(tick, LOCK_POLL_MS)
    return function () { clearInterval(iv) }
  }, [])

  /* القفل بيقفل سكرول الصفحة خالص — وبيرجع زي ما كان لما يفتح */
  useEffect(function () {
    try {
      if (locked) document.body.style.overflow = 'hidden'
      else document.body.style.overflow = ''
    } catch (e) {}
    return function () {
      try { document.body.style.overflow = '' } catch (e) {}
    }
  }, [locked])

  if (!locked) return null

  return (
    <div className="fixed inset-0 z-[9999] bg-slate-950/95 flex items-center justify-center p-4" dir="rtl" role="alert">
      <div className="w-full max-w-sm rounded-2xl border border-rose-500/40 bg-slate-900 p-6 text-center shadow-2xl space-y-3">
        <span className="mx-auto h-16 w-16 rounded-full bg-rose-500/15 text-rose-400 flex items-center justify-center">
          <Lock className="h-8 w-8" />
        </span>
        <h2 className="text-xl font-black text-white">المنصة مقفلة</h2>
        <p className="text-sm text-slate-300 whitespace-pre-wrap break-words leading-relaxed">
          {lockBody || 'المنصة مقفلة من المستر — لو ده غلط تواصل مع المستر'}
        </p>
        <p className="text-xs text-slate-400 leading-relaxed">لو ده غلط تواصل مع المستر</p>
      </div>
    </div>
  )
}
