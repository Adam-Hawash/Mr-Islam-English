'use client'

// ============================================================
// FILE: src/components/student/gamify/useGamifyState.ts
// PURPOSE: (2026-غ1) حالة التحفيز الكاملة للطالب — نداء واحد على
//   GET /api/gamify/state يجيب: ملف XP + الستريك + السلسلة النشطة +
//   اليوم المفتوح + أسئلة النهاردة + صندوق الكنز + الشارات + التحذيرات
//   + ريفريش تلقائي كل 60 ثانية (التنضيف صارم عند الخروج)
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react'

export interface GamifyQuestion {
  id: string
  dayNumber: number
  text: string
  /* options.length === 0 → سؤال إجابة نصية (input) بدل اختيارات */
  options: string[]
  xpReward: number
  difficulty: string
  alreadyRewarded: boolean
}

export interface GamifySeries {
  id: string
  title: string
  totalDays: number
  prize: string
}

export interface GamifyBadge {
  id: string
  name: string
  desc: string
  icon: string
  rarity: string
  conditionType: string
  threshold: number
  unlocked: boolean
  unlockedAt: string | null
}

export interface GamifyState {
  profile: {
    xp: number
    streak: number
    bestStreak: number
    shield: number
    cosmetics: string[]
    lastActiveDate: string
  }
  series: GamifySeries | null
  unlockedDay: number /* 0 = لا يوجد تحدي / سلسلة فاضية */
  dayQuestions: GamifyQuestion[]
  todayAnsweredCount: number
  todayTotal: number
  totalQuestions: number
  streakReset: boolean
  boxReady: boolean
  boxCooldownMs: number
  windowUrgent: boolean
  hoursLeft: number
  badges: GamifyBadge[]
  today: string
}

export function useGamifyState(studentId: string, grade: string) {
  const [state, setState] = useState<GamifyState | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /* منع النداءات المتداخلة — الرفريش التلقائي + اليدوي ما يتراكموش */
  const inFlight = useRef(false)

  const refresh = useCallback(async function () {
    if (!studentId || inFlight.current) return
    inFlight.current = true
    try {
      const res = await fetch('/api/gamify/state?studentId=' + encodeURIComponent(studentId), { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) throw new Error(String((data && data.error) || 'خطأ في تحميل حالة التحدي'))
      setState(data as GamifyState)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'خطأ في تحميل حالة التحدي')
    } finally {
      inFlight.current = false
      setLoading(false)
    }
  }, [studentId])

  useEffect(function () {
    /* grade ضمن الاعتماديات — تغيير الصف يعيد الجلب مع الطالب الجديد */
    if (!studentId) { setLoading(false); return }
    setLoading(true)
    refresh()
    const timer = setInterval(function () { refresh() }, 60000)
    return function () { clearInterval(timer) }
  }, [studentId, grade, refresh])

  return { state, loading, error, refresh }
}
