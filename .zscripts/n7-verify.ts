/* (وN7) التحقق من التصحيح الذكي — بيستخرج الدوال الحقيقية من الملفات الحقيقية
 * ويختبرها: كل الحروف كابتن = سمول + كل المسافات + تطبيع عربي + رموز رياضية.
 * usage: bun /home/z/my-project/.zscripts/n7-verify.ts <platform-dir>
 * exit 0 = كل الاختبارات نجحت، exit 1 = فيه فشل.
 */
import fs from 'fs'
import os from 'os'
import path from 'path'

function extractFn(src: string, name: string): string {
  var needle = 'function ' + name + '('
  var idx = src.indexOf(needle)
  if (idx === -1) throw new Error('not found: ' + name)
  var braceStart = src.indexOf('{', idx)
  if (braceStart === -1) throw new Error('no brace: ' + name)
  var depth = 0
  var end = -1
  for (var i = braceStart; i < src.length; i++) {
    var c = src[i]
    if (c === '{') depth++
    else if (c === '}') { depth--; if (depth === 0) { end = i; break } }
  }
  if (end === -1) throw new Error('unbalanced braces: ' + name)
  return src.substring(idx, end + 1)
}

async function loadMod(fns: string[]): Promise<any> {
  var code = fns.map(function (s) { return 'export ' + s }).join('\n\n')
  var tmp = path.join(os.tmpdir(), 'n7-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.ts')
  fs.writeFileSync(tmp, code)
  var mod = await import(tmp)
  try { fs.unlinkSync(tmp) } catch (e) {}
  return mod
}

var platform = process.argv[2] || 'Mr-Sherif-ElSayed'
var base = '/home/z/my-project/' + platform + '/src/lib'
var pass = 0
var fail = 0
var failures: string[] = []

function check(label: string, actual: any, expected: any) {
  var ok = actual === expected
  if (ok) { pass++ } else { fail++; failures.push(label + ' → got ' + JSON.stringify(String(actual)) + ' expected ' + JSON.stringify(String(expected))) }
}

/* ---------- correct-key.ts ---------- */
try {
  var srcKey = fs.readFileSync(path.join(base, 'correct-key.ts'), 'utf8')
  var mKey = await loadMod([extractFn(srcKey, 'normalizeKeyText')])
  var n = mKey.normalizeKeyText
  check('K - 18 === k-18', n('K - 18'), n('k-18'))
  check('K - 18 → k-18', n('K - 18'), 'k-18')
  check('K  -  18 → k-18', n('K  -  18'), 'k-18')
  check('k- 18 → k-18', n('k- 18'), 'k-18')
  check('K-18 === K - 18', n('K-18'), n('K - 18'))
  check('أب === اب', n('أب'), n('اب'))
  check('إب === اب', n('إب'), n('اب'))
  check('آب === اب', n('آب'), n('اب'))
  check('مُستطيل === مستطيل', n('مُستطيل'), n('مستطيل'))
  check('مربعة === مربعه', n('مربعة'), n('مربعه'))
  check('على === علي', n('على'), n('علي'))
  check('٤٢ → 42', n('٤٢'), '42')
  check('۲۳ → 23', n('۲۳'), '23')
  check('2 × 3 → 2*3', n('2 × 3'), '2*3')
  check('2 ÷ 3 → 2/3', n('2 ÷ 3'), '2/3')
  check('18 − 5 → 18-5', n('18 − 5'), '18-5')
  check('Hello. → hello', n('Hello.'), 'hello')
  check('A === a', n('A'), n('a'))
  check('ABC === abc', n('ABC'), n('abc'))
  check('7 cm. → 7cm', n('7 cm.'), '7cm')
} catch (e) {
  fail++; failures.push('correct-key load error: ' + (e && e.message))
}

/* ---------- smart-grader.ts ---------- */
try {
  var srcSmart = fs.readFileSync(path.join(base, 'smart-grader.ts'), 'utf8')
  var mSmart = await loadMod([extractFn(srcSmart, 'normalizeForMatch')])
  var f = mSmart.normalizeForMatch
  check('smart: K - 18 → k-18', f('K - 18'), 'k-18')
  check('smart: spaces removed', f('  Hello   World  '), 'helloworld')
  check('smart: x = 5. → x=5', f('x = 5.'), 'x=5')
  check('smart: ٤٢ سم → 42سم', f('٤٢ سم'), '42سم')
  check('smart: مسافات كتير', f('K  -   18'), f('k-18'))
} catch (e) {
  fail++; failures.push('smart-grader load error: ' + (e && e.message))
}

/* ---------- ai-image-grader.ts (normalizeFinalAnswer + exactEquivalent) ---------- */
try {
  var srcAi = fs.readFileSync(path.join(base, 'ai-image-grader.ts'), 'utf8')
  var mAi = await loadMod([
    extractFn(srcAi, 'normalizeFinalAnswer'),
    extractFn(srcAi, 'isBareVariable'),
    extractFn(srcAi, 'canonicalMonomial'),
    extractFn(srcAi, 'tryNumeric'),
    extractFn(srcAi, 'exactEquivalent'),
  ])
  var nfa = mAi.normalizeFinalAnswer
  var eq = mAi.exactEquivalent
  check('nfa: K - 18 → k-18', nfa('K - 18'), 'k-18')
  check('nfa: K  -  18 → k-18', nfa('K  -  18'), 'k-18')
  check('nfa: 2 × 3 → 2*3', nfa('2 × 3'), '2*3')
  check('nfa: 18 − 5 → 18-5', nfa('18 − 5'), '18-5')
  check('nfa: أب → اب', nfa('أب'), 'اب')
  check('nfa: X = 5. → x=5', nfa('X = 5.'), 'x=5')
  check('eq: K - 18 === k-18', eq('K - 18', 'k-18'), true)
  check('eq: k - 18 === K - 18', eq('k - 18', 'K - 18'), true)
  check('eq: k-18 === K  -  18', eq('k-18', 'K  -  18'), true)
  check('eq: 2 × 3 === 2*3', eq('2 × 3', '2*3'), true)
  check('eq: أب === اب', eq('أب', 'اب'), true)
  check('eq: 1/2 === 0.5 (regression)', eq('1/2', '0.5'), true)
  check('eq: 2^10 === 1024 (regression)', eq('2^10', '1024'), true)
  check('eq: 50% === 0.5 (regression)', eq('50%', '0.5'), true)
  check('eq: x^6y^4 === y^4x^6 (regression)', eq('x^6y^4', 'y^4x^6'), true)
  check('eq: 18 !== 19', eq('18', '19'), false)
  check('eq: 25 !== 2^5', eq('25', '2^5'), false)
} catch (e) {
  fail++; failures.push('ai-image-grader load error: ' + (e && e.message))
}

console.log('[' + platform + '] PASS=' + pass + ' FAIL=' + fail)
if (fail > 0) {
  failures.forEach(function (x) { console.log('  FAIL: ' + x) })
  process.exit(1)
}
