// سكريبت v2 — إكمال الناقص على نسخة الريموت (بعد سحب وN8+ر2): ر1 + ز41 + بوابة ر2-فكس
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
    console.log('OK [' + op.tag + ']')
  }
  if (!FAIL) fs.writeFileSync(path, src)
  else console.error('FILE NOT WRITTEN (fail flag): ' + path)
}

// ============ homework/[id]/route.ts — بوابة ر2-فكس + بلوك الصف ر1 ============
edit(ROOT + '/src/app/api/homework/[id]/route.ts', [
  {
    tag: 'H1-بوابة-ر1-ور2فكس',
    mode: 'replace',
    anchor: "if (body.scheduledAt === undefined && body.targetStudentIds === undefined && body.targetGroupIds === undefined) {",
    insert: "if (body.scheduledAt === undefined && body.targetStudentIds === undefined && body.targetGroupIds === undefined && body.grade === undefined && body.title === undefined) {"
  },
  {
    tag: 'H2-بلوك-الصف-ر1',
    mode: 'after',
    anchor: "      data.title = tiN\n    }\n",
    insert:
"\n" +
"    /* (ر1 — طلب المستر) تغيير صف الواجب بعد النشر: مثال سادسة → رابعة.\n" +
"       الأسئلة والتسليمات متتلمسش — الواجب بس بيتنقل للصف الجديد ويظهر\n" +
"       لطلاب الصف الجديد فورًا. */\n" +
"    if (body.grade !== undefined) {\n" +
"      var grN = String(body.grade == null ? '' : body.grade).trim()\n" +
"      if (!grN) return NextResponse.json({ error: 'الصف مطلوب — اختار الصف الجديد' }, { status: 400 })\n" +
"      if (grN.length > 120) grN = grN.slice(0, 120)\n" +
"      data.grade = grN\n" +
"    }\n"
  }
])

// ============ AdminDashboard.tsx — ر1 واجهة + ز41 ============
edit(ROOT + '/src/components/admin/AdminDashboard.tsx', [
  {
    tag: 'A1-حالات-الصف-ر1',
    mode: 'after',
    anchor: "  const [schedSaving, setSchedSaving] = useState(false)\n",
    insert:
"  /* (ر1 — طلب المستر) تغيير صف الواجب بعد النشر: سادسة → رابعة بأي وقت */\n" +
"  const [gradeEditId, setGradeEditId] = useState<string | null>(null)\n" +
"  const [gradeEditVal, setGradeEditVal] = useState('')\n" +
"  const [gradeSaving, setGradeSaving] = useState(false)\n"
  },
  {
    tag: 'A2-dalat-الصف-قبل-ر2',
    mode: 'before',
    anchor: "  /* (ر2 — طلب المستر) PATCH تغيير اسم الواجب — نفس تحقق الأدمن */\n",
    insert:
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
"\n"
  },
  {
    tag: 'A3-زرار-🎓',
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
"                  )}\n"
  },
  {
    tag: 'A4-محرر-الصف-قبل-ر2',
    mode: 'before',
    anchor: "                {/* (ر2 — طلب المستر) محرر تغيير اسم الواجب المضغوط */}\n",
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
"\n"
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

console.log(FAIL ? 'FAILED' : 'ALL PORTED V2')
process.exit(FAIL)
