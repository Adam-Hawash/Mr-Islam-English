// سكريبت نقل ر1/ر2 + Z-41 إلى منصة الأوائل (Mr-Mohamed-Sabry) — منقولة من Maths-Genius
import fs from 'fs'

const ROOT = '/home/z/my-project/Mr-Mohamed-Sabry'
let FAIL = 0

function edit(path, ops) {
  let src = fs.readFileSync(path, 'utf8')
  for (const op of ops) {
    const c = src.split(op.anchor).length - 1
    if (c !== (op.expect || 1)) {
      console.error('ANCHOR FAIL [' + op.tag + '] count=' + c + ' expected=' + (op.expect || 1) + ' :: ' + JSON.stringify(op.anchor.slice(0, 70)))
      FAIL = 1
      continue
    }
    if (op.mode === 'replace') {
      src = src.replace(op.anchor, op.insert)
    } else if (op.mode === 'before') {
      src = src.replace(op.anchor, op.insert + op.anchor)
    } else {
      src = src.replace(op.anchor, op.anchor + op.insert)
    }
    console.log('OK [' + op.tag + '] ' + path)
  }
  if (!FAIL) fs.writeFileSync(path, src)
}

// ============ 1) AdminDashboard.tsx ============
edit(ROOT + '/src/components/admin/AdminDashboard.tsx', [
  {
    tag: 'A1-حالات-ر1-ر2',
    mode: 'after',
    anchor: "  const [schedSaving, setSchedSaving] = useState(false)\n",
    insert:
"  /* (ر1 — طلب المستر) تغيير صف الواجب بعد النشر: سادسة → رابعة بأي وقت */\n" +
"  const [gradeEditId, setGradeEditId] = useState<string | null>(null)\n" +
"  const [gradeEditVal, setGradeEditVal] = useState('')\n" +
"  const [gradeSaving, setGradeSaving] = useState(false)\n" +
"  /* (ر2 — طلب المستر) تغيير اسم الواجب بعد النشر */\n" +
"  const [nameEditId, setNameEditId] = useState<string | null>(null)\n" +
"  const [nameEditVal, setNameEditVal] = useState('')\n" +
"  const [nameSaving, setNameSaving] = useState(false)\n"
  },
  {
    tag: 'A2-دوال-PATCH-ر1-ر2',
    mode: 'after',
    anchor: "    setSchedSaving(false)\n  }\n",
    insert:
"\n" +
"  /* (ر1 — طلب المستر) PATCH تغيير صف الواجب — نفس تحقق الأدمن بتاع الموعد */\n" +
"  const patchHwGrade = async function (id: string, grade: string) {\n" +
"    if (!currentAdminId) { toast.error('مفيش جلسة أدمن — سجل دخول تاني', { duration: 8000 }); return }\n" +
"    setGradeSaving(true)\n" +
"    try {\n" +
"      var res = await fetch(`${apiPath}/${id}`, {\n" +
"        method: 'PATCH',\n" +
"        headers: { 'Content-Type': 'application/json' },\n" +
"        body: JSON.stringify({ adminId: currentAdminId, grade }),\n" +
"      })\n" +
"      if (res.ok) {\n" +
"        toast.success('تم تغيير صف الواجب إلى «' + grade + '» — ظاهر دلوقتي لطلاب الصف الجديد')\n" +
"        setGradeEditId(null); setGradeEditVal('')\n" +
"        loadItems(false); if (onRefresh) onRefresh()\n" +
"      } else {\n" +
"        var dG: any = {}\n" +
"        try { dG = await res.json() } catch (e) {}\n" +
"        toast.error(dG.error || 'خطأ في تغيير الصف', { duration: 8000 })\n" +
"      }\n" +
"    } catch { toast.error('خطأ في الاتصال', { duration: 8000 }) }\n" +
"    setGradeSaving(false)\n" +
"  }\n" +
"\n" +
"\n" +
"  /* (ر2 — طلب المستر) PATCH تغيير اسم الواجب — نفس تحقق الأدمن */\n" +
"  const patchHwTitle = async function (id: string, title: string) {\n" +
"    if (!currentAdminId) { toast.error('مفيش جلسة أدمن — سجل دخول تاني', { duration: 8000 }); return }\n" +
"    setNameSaving(true)\n" +
"    try {\n" +
"      var res = await fetch(`${apiPath}/${id}`, {\n" +
"        method: 'PATCH',\n" +
"        headers: { 'Content-Type': 'application/json' },\n" +
"        body: JSON.stringify({ adminId: currentAdminId, title }),\n" +
"      })\n" +
"      if (res.ok) {\n" +
"        toast.success('تم تغيير اسم الواجب إلى «' + title + '»')\n" +
"        setNameEditId(null); setNameEditVal('')\n" +
"        loadItems(false); if (onRefresh) onRefresh()\n" +
"      } else {\n" +
"        var dT: any = {}\n" +
"        try { dT = await res.json() } catch (e) {}\n" +
"        toast.error(dT.error || 'خطأ في تغيير الاسم', { duration: 8000 })\n" +
"      }\n" +
"    } catch { toast.error('خطأ في الاتصال', { duration: 8000 }) }\n" +
"    setNameSaving(false)\n" +
"  }\n"
  },
  {
    tag: 'A3-زرارين-🎓-📝',
    mode: 'after',
    anchor: "                      📅\n                    </Button>\n                  )}\n",
    insert:
"                  {/* (ر1 — طلب المستر) زرار تغيير صف الواجب — ينقل الواجب من صف لصف تاني */}\n" +
"                  {isHomeworkManager && (\n" +
"                    <Button size=\"icon\" variant=\"ghost\"\n" +
"                      className={'h-8 w-8 shrink-0 ' + (gradeEditId === item.id ? 'text-emerald-600' : 'text-muted-foreground')}\n" +
"                      title=\"تغيير صف الواجب — مثال: من سادسة لرابعة\"\n" +
"                      onClick={function () {\n" +
"                        if (gradeEditId === item.id) { setGradeEditId(null); setGradeEditVal('') }\n" +
"                        else { setGradeEditId(item.id); setGradeEditVal(item.grade) }\n" +
"                      }}>\n" +
"                      🎓\n" +
"                    </Button>\n" +
"                  )}\n" +
"\n" +
"                  {/* (ر2 — طلب المستر) زرار تغيير اسم الواجب */}\n" +
"                  {isHomeworkManager && (\n" +
"                    <Button size=\"icon\" variant=\"ghost\"\n" +
"                      className={'h-8 w-8 shrink-0 ' + (nameEditId === item.id ? 'text-amber-600' : 'text-muted-foreground')}\n" +
"                      title=\"تغيير اسم الواجب\"\n" +
"                      onClick={function () {\n" +
"                        if (nameEditId === item.id) { setNameEditId(null); setNameEditVal('') }\n" +
"                        else { setNameEditId(item.id); setNameEditVal(item.title || '') }\n" +
"                      }}>\n" +
"                      📝\n" +
"                    </Button>\n" +
"                  )}\n"
  },
  {
    tag: 'A4-محررا-الصف-والاسم',
    mode: 'before',
    anchor: "              </div>\n            ))}\n          </div>\n        )}\n        {supportMCQ && (",
    insert:
"                {/* (ر1 — طلب المستر) محرر تغيير الصف المضغوط — الواجب بيتنقل من صف لصف */}\n" +
"                {isHomeworkManager && gradeEditId === item.id && (\n" +
"                  <div className=\"flex items-center gap-1.5 flex-wrap p-2 rounded-lg border border-dashed border-emerald-500/40 bg-emerald-500/5\">\n" +
"                    <span className=\"text-[10px] font-medium shrink-0\">الصف الحالي: {item.grade} — الصف الجديد:</span>\n" +
"                    <select value={gradeEditVal} onChange={function (e) { setGradeEditVal(e.target.value) }}\n" +
"                      className=\"h-7 rounded-md border border-input bg-transparent px-2 text-[11px]\">\n" +
"                      <option value=\"\">اختار الصف…</option>\n" +
"                      {gradesList.map(function (g) { return <option key={g.ar} value={g.ar}>{(g.emoji ? g.emoji + ' ' : '') + g.ar}</option> })}\n" +
"                    </select>\n" +
"                    <Button type=\"button\" variant=\"outline\" size=\"sm\" className=\"h-7 text-[10px] px-2\"\n" +
"                      disabled={gradeSaving || !gradeEditVal || gradeEditVal === item.grade}\n" +
"                      onClick={function () { patchHwGrade(item.id, gradeEditVal) }}>\n" +
"                      حفظ الصف\n" +
"                    </Button>\n" +
"                    <Button type=\"button\" variant=\"ghost\" size=\"sm\" className=\"h-7 text-[10px] px-2\"\n" +
"                      disabled={gradeSaving}\n" +
"                      onClick={function () { setGradeEditId(null); setGradeEditVal('') }}>\n" +
"                      إلغاء\n" +
"                    </Button>\n" +
"                  </div>\n" +
"                )}\n" +
"\n" +
"                {/* (ر2 — طلب المستر) محرر تغيير اسم الواجب المضغوط */}\n" +
"                {isHomeworkManager && nameEditId === item.id && (\n" +
"                  <div className=\"flex items-center gap-1.5 flex-wrap p-2 rounded-lg border border-dashed border-amber-500/40 bg-amber-500/5\">\n" +
"                    <span className=\"text-[10px] font-medium shrink-0\">الاسم الجديد:</span>\n" +
"                    <Input value={nameEditVal} onChange={function (e) { setNameEditVal(e.target.value) }}\n" +
"                      placeholder={renderTitle(item)}\n" +
"                      className=\"h-7 text-[11px] max-w-[260px]\" />\n" +
"                    <Button type=\"button\" variant=\"outline\" size=\"sm\" className=\"h-7 text-[10px] px-2\"\n" +
"                      disabled={nameSaving || !nameEditVal.trim()}\n" +
"                      onClick={function () { patchHwTitle(item.id, nameEditVal.trim()) }}>\n" +
"                      حفظ الاسم\n" +
"                    </Button>\n" +
"                    <Button type=\"button\" variant=\"ghost\" size=\"sm\" className=\"h-7 text-[10px] px-2\"\n" +
"                      disabled={nameSaving}\n" +
"                      onClick={function () { setNameEditId(null); setNameEditVal('') }}>\n" +
"                      إلغاء\n" +
"                    </Button>\n" +
"                  </div>\n" +
"                )}\n"
  },
  {
    tag: 'A5-دالة-اسم-الامتحان',
    mode: 'before',
    anchor: "  const toggleShowResult = async function (checked: boolean) {",
    insert:
"  /* (ر2 — طلب المستر) تغيير اسم الامتحان بعد النشر */\n" +
"  const [renaming, setRenaming] = useState(false)\n" +
"  const [nameVal, setNameVal] = useState('')\n" +
"  const [savingName, setSavingName] = useState(false)\n" +
"\n" +
"  const saveExamName = async function () {\n" +
"    var nv = nameVal.trim()\n" +
"    if (!nv) { toast.error('اكتب الاسم الجديد الأول'); return }\n" +
"    setSavingName(true)\n" +
"    var ok = await patchExam({ title: nv }, 'تم تغيير اسم الامتحان إلى «' + nv + '»')\n" +
"    if (ok) { setNameVal(''); setRenaming(false); onChanged() }\n" +
"    setSavingName(false)\n" +
"  }\n" +
"\n"
  },
  {
    tag: 'A6-سطر-اسم-الامتحان-UI',
    mode: 'before',
    anchor: "      <div className=\"flex items-center justify-between gap-2 flex-wrap\">\n        <div className=\"flex items-center gap-2\">\n          <Switch checked={showResult} onCheckedChange={toggleShowResult} disabled={toggling} />\n",
    insert:
"      {/* (ر2 — طلب المستر) سطر تغيير اسم الامتحان */}\n" +
"      <div className=\"flex items-center gap-1.5 flex-wrap\">\n" +
"        {!renaming ? (\n" +
"          <Button type=\"button\" variant=\"outline\" size=\"sm\" className=\"h-7 text-[10px] px-2\"\n" +
"            onClick={function () { setRenaming(true); setNameVal(exam.title || '') }}>\n" +
"            📝 تغيير الاسم\n" +
"          </Button>\n" +
"        ) : (\n" +
"          <>\n" +
"            <Input value={nameVal} onChange={function (e) { setNameVal(e.target.value) }}\n" +
"              placeholder={exam.title || ''} className=\"h-7 text-[11px] max-w-[240px]\" />\n" +
"            <Button type=\"button\" variant=\"outline\" size=\"sm\" className=\"h-7 text-[10px] px-2\"\n" +
"              disabled={savingName || !nameVal.trim()} onClick={saveExamName}>حفظ الاسم</Button>\n" +
"            <Button type=\"button\" variant=\"ghost\" size=\"sm\" className=\"h-7 text-[10px] px-2\"\n" +
"              disabled={savingName} onClick={function () { setRenaming(false); setNameVal('') }}>إلغاء</Button>\n" +
"          </>\n" +
"        )}\n" +
"      </div>\n"
  },
  {
    tag: 'A7-Z41-امتحان-مسار-المصدر',
    mode: 'after',
    anchor: "                initialQuestionsRaw={examEditTarget ? (examEditTarget as any).questions : null}\n",
    insert:
"                /* (Z-41) ملف المصدر المخزن — منه زرار ✂️ عدّل القص بيفتح صفحة الأصل */\n" +
"                sourceFilePath={examEditTarget ? String((examEditTarget as any).filePath || '') : ''}\n"
  },
  {
    tag: 'A8-Z41-عناصر-مسار-المصدر',
    mode: 'after',
    anchor: "            initialQuestionsRaw={editTarget ? (editTarget as any).questions : null}\n",
    insert:
"            /* (Z-41) ملف المصدر المخزن — منه زرار ✂️ عدّل القص بيفتح صفحة الأصل */\n" +
"            sourceFilePath={editTarget ? String((editTarget as any).filePath || '') : ''}\n"
  }
])

// ============ 2) homework/[id]/route.ts ============
edit(ROOT + '/src/app/api/homework/[id]/route.ts', [
  {
    tag: 'H1-بوابة-ر1-ر2',
    mode: 'replace',
    anchor: "if (body.scheduledAt === undefined && body.targetStudentIds === undefined && body.targetGroupIds === undefined) {",
    insert: "if (body.scheduledAt === undefined && body.targetStudentIds === undefined && body.targetGroupIds === undefined && body.grade === undefined && body.title === undefined) {"
  },
  {
    tag: 'H2-بلوك-الصف-والاسم',
    mode: 'before',
    anchor: "    if (body.scheduledAt !== undefined) {\n",
    insert:
"    /* (ر1 — طلب المستر) تغيير صف الواجب بعد النشر: مثال سادسة → رابعة.\n" +
"       الأسئلة والتسليمات متتلمسش — الواجب بس بيتنقل للصف الجديد ويظهر\n" +
"       لطلاب الصف الجديد فورًا. */\n" +
"    if (body.grade !== undefined) {\n" +
"      var grN = String(body.grade == null ? '' : body.grade).trim()\n" +
"      if (!grN) return NextResponse.json({ error: 'الصف مطلوب — اختار الصف الجديد' }, { status: 400 })\n" +
"      if (grN.length > 120) grN = grN.slice(0, 120)\n" +
"      data.grade = grN\n" +
"    }\n" +
"\n" +
"    /* (ر2 — طلب المستر) تغيير اسم الواجب بعد النشر — الأسئلة والتسليمات متتلمسش */\n" +
"    if (body.title !== undefined) {\n" +
"      var tiN = String(body.title == null ? '' : body.title).trim()\n" +
"      if (!tiN) return NextResponse.json({ error: 'الاسم مطلوب — اكتب الاسم الجديد' }, { status: 400 })\n" +
"      if (tiN.length > 200) tiN = tiN.slice(0, 200)\n" +
"      data.title = tiN\n" +
"    }\n" +
"\n"
  }
])

// ============ 3) exams/[id]/route.ts ============
edit(ROOT + '/src/app/api/exams/[id]/route.ts', [
  {
    tag: 'E1-بلوك-اسم-الامتحان',
    mode: 'after',
    anchor: "    const data: Record<string, unknown> = {}\n",
    insert:
"\n" +
"    /* (ر2 — طلب المستر) تغيير اسم الامتحان بعد النشر — الأسئلة والنتايج متتلمسش */\n" +
"    if (body.title !== undefined) {\n" +
"      var tiN = String(body.title == null ? '' : body.title).trim()\n" +
"      if (!tiN) return NextResponse.json({ error: 'الاسم مطلوب — اكتب الاسم الجديد' }, { status: 400 })\n" +
"      if (tiN.length > 200) tiN = tiN.slice(0, 200)\n" +
"      data.title = tiN\n" +
"    }\n"
  }
])

console.log(FAIL ? 'FAILED' : 'ALL PORTED')
process.exit(FAIL)
