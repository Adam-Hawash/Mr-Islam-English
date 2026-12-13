/* ر2 — تغيير اسم الواجب والامتحان في كل المنصات — تطبيق آلي بمحققات صريحة */
const fs = require('fs')
const path = require('path')
const ROOT = '/home/z/my-project'

const TITLE_BLOCK_HW = `
    /* (ر2 — طلب المستر) تغيير اسم الواجب بعد النشر — الأسئلة والتسليمات متتلمسش */
    if (body.title !== undefined) {
      var tiN = String(body.title == null ? '' : body.title).trim()
      if (!tiN) return NextResponse.json({ error: 'الاسم مطلوب — اكتب الاسم الجديد' }, { status: 400 })
      if (tiN.length > 200) tiN = tiN.slice(0, 200)
      data.title = tiN
    }
`
const TITLE_BLOCK_EX = `
    /* (ر2 — طلب المستر) تغيير اسم الامتحان بعد النشر — الأسئلة والنتايج متتلمسش */
    if (body.title !== undefined) {
      var tiN = String(body.title == null ? '' : body.title).trim()
      if (!tiN) return NextResponse.json({ error: 'الاسم مطلوب — اكتب الاسم الجديد' }, { status: 400 })
      if (tiN.length > 200) tiN = tiN.slice(0, 200)
      data.title = tiN
    }
`
const NAME_STATES = `
  /* (ر2 — طلب المستر) تغيير اسم الواجب بعد النشر */
  const [nameEditId, setNameEditId] = useState<string | null>(null)
  const [nameEditVal, setNameEditVal] = useState('')
  const [nameSaving, setNameSaving] = useState(false)`
const PATCH_HW_TITLE = `
  /* (ر2 — طلب المستر) PATCH تغيير اسم الواجب — نفس تحقق الأدمن */
  const patchHwTitle = async function (id: string, title: string) {
    if (!currentAdminId) { toast.error('مفيش جلسة أدمن — سجل دخول تاني', { duration: 8000 }); return }
    setNameSaving(true)
    try {
      var res = await fetch(\`\${apiPath}/\${id}\`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminId: currentAdminId, title }),
      })
      if (res.ok) {
        toast.success('تم تغيير اسم الواجب إلى «' + title + '»')
        setNameEditId(null); setNameEditVal('')
        loadItems(false); if (onRefresh) onRefresh()
      } else {
        var dT: any = {}
        try { dT = await res.json() } catch (e) {}
        toast.error(dT.error || 'خطأ في تغيير الاسم', { duration: 8000 })
      }
    } catch { toast.error('خطأ في الاتصال', { duration: 8000 }) }
    setNameSaving(false)
  }`
const BTN_RENAME_HW = `
                  {/* (ر2 — طلب المستر) زرار تغيير اسم الواجب */}
                  {isHomeworkManager && (
                    <Button size="icon" variant="ghost"
                      className={'h-8 w-8 shrink-0 ' + (nameEditId === item.id ? 'text-amber-600' : 'text-muted-foreground')}
                      title="تغيير اسم الواجب"
                      onClick={function () {
                        if (nameEditId === item.id) { setNameEditId(null); setNameEditVal('') }
                        else { setNameEditId(item.id); setNameEditVal(item.title || '') }
                      }}>
                      📝
                    </Button>
                  )}`
const NAME_EDITOR = `
                {/* (ر2 — طلب المستر) محرر تغيير اسم الواجب المضغوط */}
                {isHomeworkManager && nameEditId === item.id && (
                  <div className="flex items-center gap-1.5 flex-wrap p-2 rounded-lg border border-dashed border-amber-500/40 bg-amber-500/5">
                    <span className="text-[10px] font-medium shrink-0">الاسم الجديد:</span>
                    <Input value={nameEditVal} onChange={function (e) { setNameEditVal(e.target.value) }}
                      placeholder={renderTitle(item)}
                      className="h-7 text-[11px] max-w-[260px]" />
                    <Button type="button" variant="outline" size="sm" className="h-7 text-[10px] px-2"
                      disabled={nameSaving || !nameEditVal.trim()}
                      onClick={function () { patchHwTitle(item.id, nameEditVal.trim()) }}>
                      حفظ الاسم
                    </Button>
                    <Button type="button" variant="ghost" size="sm" className="h-7 text-[10px] px-2"
                      disabled={nameSaving}
                      onClick={function () { setNameEditId(null); setNameEditVal('') }}>
                      إلغاء
                    </Button>
                  </div>
                )}`
const EXAM_RENAME_STATE = `
  /* (ر2 — طلب المستر) تغيير اسم الامتحان بعد النشر */
  const [renaming, setRenaming] = useState(false)
  const [nameVal, setNameVal] = useState('')
  const [savingName, setSavingName] = useState(false)

  const saveExamName = async function () {
    var nv = nameVal.trim()
    if (!nv) { toast.error('اكتب الاسم الجديد الأول'); return }
    setSavingName(true)
    var ok = await patchExam({ title: nv }, 'تم تغيير اسم الامتحان إلى «' + nv + '»')
    if (ok) { setNameVal(''); setRenaming(false); onChanged() }
    setSavingName(false)
  }`
const EXAM_RENAME_UI = `
      {/* (ر2 — طلب المستر) سطر تغيير اسم الامتحان */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {!renaming ? (
          <Button type="button" variant="outline" size="sm" className="h-7 text-[10px] px-2"
            onClick={function () { setRenaming(true); setNameVal(exam.title || '') }}>
            📝 تغيير الاسم
          </Button>
        ) : (
          <>
            <Input value={nameVal} onChange={function (e) { setNameVal(e.target.value) }}
              placeholder={exam.title || ''} className="h-7 text-[11px] max-w-[240px]" />
            <Button type="button" variant="outline" size="sm" className="h-7 text-[10px] px-2"
              disabled={savingName || !nameVal.trim()} onClick={saveExamName}>حفظ الاسم</Button>
            <Button type="button" variant="ghost" size="sm" className="h-7 text-[10px] px-2"
              disabled={savingName} onClick={function () { setRenaming(false); setNameVal('') }}>إلغاء</Button>
          </>
        )}
      </div>`

function replaceOnce(s, anchor, insert, label, file) {
  const n = s.split(anchor).length - 1
  if (n !== 1) throw new Error(`[${file}] anchor not unique (${n}) for: ${label}`)
  const i = s.indexOf(anchor)
  const at = i + anchor.length
  return s.slice(0, at) + insert + s.slice(at)
}

const CAL_BLOCK_END = `                      📅
                    </Button>
                  )}`
const GRADE_BLOCK_END = `                      🎓
                    </Button>
                  )}`
const GRADE_STATE_END = `  const [gradeSaving, setGradeSaving] = useState(false)`
const SCHED_STATE_END = `  const [schedSaving, setSchedSaving] = useState(false)`
const GRADE_FN_END = `    setGradeSaving(false)
  }
`
const SCHED_FN_END = `    setSchedSaving(false)
  }
`
const GRADE_EDITOR_END = `                    <Button type="button" variant="ghost" size="sm" className="h-7 text-[10px] px-2"
                      disabled={gradeSaving}
                      onClick={function () { setGradeEditId(null); setGradeEditVal('') }}>
                      إلغاء
                    </Button>
                  </div>
                )}`
const SCHED_EDITOR_END_SABRY = `                        onClick={function () { patchHwSchedule(item.id, null, 'تم إلغاء الجدولة — الواجب ظاهر للطلاب فورًا') }}>
                        إلغاء الجدولة
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ))}`
const PATCH_EXAM_END = `    } catch { toast.error('خطأ في الاتصال', { duration: 8000 }); return false }
  }
`
const EXROW_OPEN = `    <div className="mt-2 p-2 rounded-lg border border-dashed border-emerald-500/40 bg-emerald-500/5 space-y-1.5"
      onClick={function (e) { e.stopPropagation() }}>
      {/* سطر 1: سوتش الإجابات + بادج الجدولة */}`

const repos = process.argv.slice(2)
let failures = 0
for (const r of repos) {
  try {
    const P = (p) => path.join(ROOT, r, p)
    const hasGrade = fs.readFileSync(P('src/components/admin/AdminDashboard.tsx'), 'utf8').includes(GRADE_STATE_END)

    /* 1) homework route */
    let hw = fs.readFileSync(P('src/app/api/homework/[id]/route.ts'), 'utf8')
    if (hw.includes('body.title !== undefined')) throw new Error('hw already has title')
    if (hasGrade) {
      hw = replaceOnce(hw, `      data.grade = grN\n    }\n`, TITLE_BLOCK_HW, 'hw grade block', r + '/hw')
    } else {
      hw = replaceOnce(hw, `    var data: Record<string, unknown> = {}\n`, TITLE_BLOCK_HW, 'hw data var', r + '/hw')
    }
    fs.writeFileSync(P('src/app/api/homework/[id]/route.ts'), hw)

    /* 2) exams route */
    let ex = fs.readFileSync(P('src/app/api/exams/[id]/route.ts'), 'utf8')
    if (ex.includes('body.title !== undefined')) throw new Error('ex already has title')
    ex = replaceOnce(ex, `    const data: Record<string, unknown> = {}\n`, TITLE_BLOCK_EX, 'ex data var', r + '/ex')
    fs.writeFileSync(P('src/app/api/exams/[id]/route.ts'), ex)

    /* 3) dashboard */
    let d = fs.readFileSync(P('src/components/admin/AdminDashboard.tsx'), 'utf8')
    if (d.includes('patchHwTitle')) throw new Error('dashboard already has patchHwTitle')

    /* 3a state */
    d = hasGrade
      ? replaceOnce(d, GRADE_STATE_END, NAME_STATES, 'grade state end', r + '/ui')
      : replaceOnce(d, SCHED_STATE_END, NAME_STATES, 'sched state end', r + '/ui')

    /* 3b function — بعد نهاية patchHwGrade أو patchHwSchedule وقبل return ( */
    if (hasGrade) {
      const nG = d.split(GRADE_FN_END).length - 1
      if (nG !== 1) throw new Error('grade fn end count=' + nG)
      d = replaceOnce(d, GRADE_FN_END, '\n' + PATCH_HW_TITLE, 'grade fn end', r + '/ui')
    } else {
      const n = d.split(SCHED_FN_END).length - 1
      if (n !== 1) throw new Error('sched fn end count=' + n)
      d = replaceOnce(d, SCHED_FN_END, '\n' + PATCH_HW_TITLE, 'sched fn end', r + '/ui')
    }

    /* 3c button — بعد زرار 🎓 لو موجود وإلا بعد زرار 📅 */
    d = d.includes(GRADE_BLOCK_END)
      ? replaceOnce(d, GRADE_BLOCK_END, '\n' + BTN_RENAME_HW, 'grade btn end', r + '/ui')
      : replaceOnce(d, CAL_BLOCK_END, '\n' + BTN_RENAME_HW, 'cal btn end', r + '/ui')

    /* 3d editor — بعد محرر الصف لو موجود وإلا بعد محرر الموعد */
    if (d.includes(GRADE_EDITOR_END)) {
      d = replaceOnce(d, GRADE_EDITOR_END, '\n' + NAME_EDITOR, 'grade editor end', r + '/ui')
    } else {
      d = replaceOnce(d, SCHED_EDITOR_END_SABRY, '\n' + NAME_EDITOR, 'sched editor end', r + '/ui')
    }

    /* 3e exam rename state + fn بعد patchExam */
    d = replaceOnce(d, PATCH_EXAM_END, '\n' + EXAM_RENAME_STATE, 'patchExam end', r + '/ui')

    /* 3f exam rename UI */
    d = replaceOnce(d, EXROW_OPEN, '\n' + EXAM_RENAME_UI, 'exam row open', r + '/ui')

    fs.writeFileSync(P('src/components/admin/AdminDashboard.tsx'), d)

    /* 4) تحقق */
    const d2 = fs.readFileSync(P('src/components/admin/AdminDashboard.tsx'), 'utf8')
    const hw2 = fs.readFileSync(P('src/app/api/homework/[id]/route.ts'), 'utf8')
    const ex2 = fs.readFileSync(P('src/app/api/exams/[id]/route.ts'), 'utf8')
    const okD = ['patchHwTitle', 'nameEditId', 'حفظ الاسم', 'saveExamName', '📝 تغيير الاسم'].every(m => d2.includes(m))
    const okHw = hw2.includes('body.title !== undefined') && hw2.includes('data.title = tiN')
    const okEx = ex2.includes('body.title !== undefined') && ex2.includes('data.title = tiN')
    console.log(`${r}: dashboard=${okD ? 'OK' : 'FAIL'} hw=${okHw ? 'OK' : 'FAIL'} ex=${okEx ? 'OK' : 'FAIL'} (gradeFeature=${hasGrade})`)
    if (!(okD && okHw && okEx)) { failures++; console.log('  !! check details') }
  } catch (e) {
    failures++
    console.log(`${r}: ERROR — ${e.message}`)
  }
}
process.exit(failures ? 1 : 0)
