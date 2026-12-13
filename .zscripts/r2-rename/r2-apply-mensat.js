/* ر2 — mensat-alqaid (قالب مختلف) — نسخة مصححة: INSERTions صرفة بعد الـ anchors */
const fs = require('fs')
const path = require('path')
const R = '/home/z/my-project/mensat-alqaid'
const P = (p) => path.join(R, p)

function insertAfter(s, anchor, insert, label, file) {
  const n = s.split(anchor).length - 1
  if (n !== 1) throw new Error(`[${file}] anchor not unique (${n}) for: ${label}`)
  const i = s.indexOf(anchor)
  const at = i + anchor.length
  return s.slice(0, at) + insert + s.slice(at)
}

/* 1) homework route */
let hw = fs.readFileSync(P('src/app/api/homework/[id]/route.ts'), 'utf8')
if (hw.includes('body.title !== undefined')) throw new Error('hw already has title')
hw = insertAfter(hw,
  `    var data: Record<string, unknown> = {}\n`,
  `
    /* (ر2 — طلب المستر) تغيير اسم الواجب بعد النشر — الأسئلة والتسليمات متتلمسش */
    if (body.title !== undefined) {
      var tiN = String(body.title == null ? '' : body.title).trim()
      if (!tiN) return NextResponse.json({ error: 'الاسم مطلوب — اكتب الاسم الجديد' }, { status: 400 })
      if (tiN.length > 200) tiN = tiN.slice(0, 200)
      data.title = tiN
    }
`,
  'hw data var', 'mensat/hw')
fs.writeFileSync(P('src/app/api/homework/[id]/route.ts'), hw)

/* 2) exams route */
let ex = fs.readFileSync(P('src/app/api/exams/[id]/route.ts'), 'utf8')
if (ex.includes('body.title !== undefined')) throw new Error('ex already has title')
ex = insertAfter(ex,
  `    const data: Record<string, unknown> = {}\n`,
  `
    /* (ر2 — طلب المستر) تغيير اسم الامتحان بعد النشر — الأسئلة والنتايج متتلمسش */
    if (body.title !== undefined) {
      var tiN = String(body.title == null ? '' : body.title).trim()
      if (!tiN) return NextResponse.json({ error: 'الاسم مطلوب — اكتب الاسم الجديد' }, { status: 400 })
      if (tiN.length > 200) tiN = tiN.slice(0, 200)
      data.title = tiN
    }
`,
  'ex data var', 'mensat/ex')
fs.writeFileSync(P('src/app/api/exams/[id]/route.ts'), ex)

/* 3) dashboard */
let d = fs.readFileSync(P('src/components/admin/AdminDashboard.tsx'), 'utf8')
if (d.includes('patchHwTitle')) throw new Error('dashboard already has patchHwTitle')

/* 3a states بعد سطر schedEditId */
d = insertAfter(d,
  `  const [schedEditId, setSchedEditId] = useState<string | null>(null)\n`,
  `  /* (ر2 — طلب المستر) تغيير اسم الواجب بعد النشر */
  const [nameEditId, setNameEditId] = useState<string | null>(null)
  const [nameEditVal, setNameEditVal] = useState('')
  const [nameSaving, setNameSaving] = useState(false)
`,
  'sched state', 'mensat/ui')

/* 3b patchHwTitle بعد نهاية patchSchedule وقبل return ( */
d = insertAfter(d,
  `    setSchedBusy(false)
  }
`,
  `
  /* (ر2 — طلب المستر) PATCH تغيير اسم الواجب — نفس تحقق الأدمن */
  const patchHwTitle = async function (id: string, title: string) {
    setNameSaving(true)
    try {
      var res = await fetch(\`\${apiPath}/\${id}\`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminId, title }),
      })
      if (res.ok) {
        toast.success('تم تغيير اسم الواجب إلى «' + title + '»')
        setNameEditId(null); setNameEditVal('')
        loadItems(false)
      } else {
        var dT: any = {}
        try { dT = await res.json() } catch {}
        toast.error(dT.error || 'خطأ في تغيير الاسم')
      }
    } catch { toast.error('خطأ في الاتصال') }
    setNameSaving(false)
  }
`,
  'patchSchedule end', 'mensat/ui')

/* 3c زرار 📝 بعد زرار التقويم */
d = insertAfter(d,
  `                      <CalendarClock className="h-4 w-4" />
                    </Button>
                  )}`,
  `
                  {/* (ر2 — طلب المستر) زرار تغيير اسم الواجب */}
                  {isHomeworkManager && (
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-primary shrink-0" title="تغيير اسم الواجب"
                      onClick={() => { if (nameEditId === item.id) { setNameEditId(null); setNameEditVal('') } else { setNameEditId(item.id); setNameEditVal(item.title || '') } }}>
                      📝
                    </Button>
                  )}`,
  'cal btn end', 'mensat/ui')

/* 3d محرر الاسم بعد نهاية محرر الموعد (جوه الـ map) */
d = insertAfter(d,
  `onClick={() => patchSchedule(item.id, null)}>إلغاء الجدولة</Button>
                    )}
                  </div>
                )}
`,
  `                {/* (ر2 — طلب المستر) محرر تغيير اسم الواجب المضغوط */}
                {isHomeworkManager && nameEditId === item.id && (
                  <div className="w-full pt-2 mt-1 border-t border-dashed flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-medium shrink-0">الاسم الجديد:</span>
                    <Input value={nameEditVal} onChange={(e) => setNameEditVal(e.target.value)}
                      placeholder={renderTitle(item)}
                      className="h-7 w-[220px] text-[11px]" />
                    <Button type="button" size="sm" variant="outline" className="h-7 text-[10px] px-2"
                      disabled={nameSaving || !nameEditVal.trim()}
                      onClick={() => patchHwTitle(item.id, nameEditVal.trim())}>
                      حفظ الاسم
                    </Button>
                    <Button type="button" size="sm" variant="ghost" className="h-7 text-[10px] px-2"
                      disabled={nameSaving}
                      onClick={() => { setNameEditId(null); setNameEditVal('') }}>
                      إلغاء
                    </Button>
                  </div>
                )}
`,
  'sched editor end', 'mensat/ui')

/* 3e exam rename state + fn بعد نهاية patch في ExamSettingsRow */
d = insertAfter(d,
  `    } catch { toast.error('خطأ في الاتصال') }
    setBusy(false)
  }
`,
  `
  /* (ر2 — طلب المستر) تغيير اسم الامتحان بعد النشر */
  var [renaming, setRenaming] = useState(false)
  var [nameVal, setNameVal] = useState('')
  var saveExamName = function () {
    var nv = nameVal.trim()
    if (!nv) { toast.error('اكتب الاسم الجديد الأول'); return }
    patch({ title: nv }, 'تم تغيير اسم الامتحان إلى «' + nv + '»')
    setNameVal(''); setRenaming(false)
  }
`,
  'patch busy end', 'mensat/ui')

/* 3f exam rename UI — أول سطر جوه صندوق إعدادات الامتحان */
d = insertAfter(d,
  `    <div className="mt-2 pt-2 border-t border-dashed space-y-2" onClick={function (e) { e.stopPropagation() }}>\n`,
  `      {/* (ر2 — طلب المستر) سطر تغيير اسم الامتحان */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {!renaming ? (
          <Button type="button" size="sm" variant="outline" className="h-7 text-[10px] px-2"
            onClick={function () { setRenaming(true); setNameVal(exam.title || '') }}>
            📝 تغيير الاسم
          </Button>
        ) : (
          <>
            <Input value={nameVal} onChange={function (e) { setNameVal(e.target.value) }}
              placeholder={exam.title || ''} className="h-7 text-[11px] max-w-[240px]" />
            <Button type="button" size="sm" variant="outline" className="h-7 text-[10px] px-2"
              disabled={!nameVal.trim()} onClick={saveExamName}>حفظ الاسم</Button>
            <Button type="button" size="sm" variant="ghost" className="h-7 text-[10px] px-2"
              onClick={function () { setRenaming(false); setNameVal('') }}>إلغاء</Button>
          </>
        )}
      </div>
`,
  'exam row open', 'mensat/ui')

fs.writeFileSync(P('src/components/admin/AdminDashboard.tsx'), d)

/* 4) تحقق */
const d2 = fs.readFileSync(P('src/components/admin/AdminDashboard.tsx'), 'utf8')
const hw2 = fs.readFileSync(P('src/app/api/homework/[id]/route.ts'), 'utf8')
const ex2 = fs.readFileSync(P('src/app/api/exams/[id]/route.ts'), 'utf8')
const okD = ['patchHwTitle', 'nameEditId', 'حفظ الاسم', 'saveExamName', '📝 تغيير الاسم'].every(m => d2.includes(m))
const okHw = hw2.includes('body.title !== undefined') && hw2.includes('data.title = tiN')
const okEx = ex2.includes('body.title !== undefined') && ex2.includes('data.title = tiN')
console.log(`mensat-alqaid: dashboard=${okD ? 'OK' : 'FAIL'} hw=${okHw ? 'OK' : 'FAIL'} ex=${okEx ? 'OK' : 'FAIL'}`)
process.exit(okD && okHw && okEx ? 0 : 1)
