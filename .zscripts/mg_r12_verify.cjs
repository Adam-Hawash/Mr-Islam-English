/* ر12 verification — Maths-Genius DevToolsGuard
   Scenario A (negative): student session, NO debugger attached → 22s → no black screen, scroll fine.
   Scenario B (positive): Debugger.enable (DevTools "open") → dbgFn pauses → resume →
                          diff > 100ms → guard arms → black screen + countdown visible.
   Runs BEFORE the 8s countdown reaches zero; never triggers punish on a real account. */
const { spawn } = require('child_process')
const http = require('http')
const fs = require('fs')

function WS(url) {
  const ws = new globalThis.WebSocket(url)
  return ws
}

const CHROME = '/home/z/.cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome'
const BASE = 'http://127.0.0.1:3100'
const SHOT_DIR = '/tmp'

function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }

function httpJson(method, url) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { method }, res => {
      let d = ''
      res.on('data', c => (d += c))
      res.on('end', () => { try { resolve(JSON.parse(d)) } catch (e) { reject(new Error('bad json: ' + d.slice(0, 100))) } })
    })
    req.on('error', reject)
    req.end()
  })
}

function launchChrome(port, profile) {
  const proc = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run',
    '--remote-debugging-port=' + port,
    '--user-data-dir=' + profile,
    '--window-size=1280,900', 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] })
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('chrome devtools line timeout')), 15000)
    proc.stderr.on('data', d => {
      const m = String(d).match(/DevTools listening on (ws:\/\/\S+)/)
      if (m) { clearTimeout(t); resolve(proc) }
    })
    proc.on('exit', c => { clearTimeout(t); reject(new Error('chrome exited early ' + c)) })
  })
}

function cdpClient(wsUrl) {
  const ws = WS(wsUrl)
  let id = 0
  const pending = new Map()
  const handlers = []
  const timers = new Map()
  ws.onmessage = ev => {
    const msg = JSON.parse(String(ev.data))
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      const to = timers.get(msg.id)
      if (to) { clearTimeout(to); timers.delete(msg.id) }
      if (msg.error) reject(new Error(msg.method + ': ' + JSON.stringify(msg.error)))
      else resolve(msg.result)
    } else if (msg.method) {
      for (const h of handlers) h(msg)
    }
  }
  const openP = new Promise((res, rej) => { ws.onopen = () => res(); ws.onerror = e => rej(new Error('ws error')) })
  const send = (method, params = {}, timeoutMs = 10000) => new Promise((resolve, reject) => {
    const mid = ++id
    pending.set(mid, { resolve, reject })
    const to = setTimeout(() => { if (pending.has(mid)) { pending.delete(mid); reject(new Error('CDP timeout ' + method)) } }, timeoutMs)
    timers.set(mid, to)
    ws.send(JSON.stringify({ id: mid, method, params }))
  })
  return { open: openP, send, onEvent: h => handlers.push(h), close: () => { try { ws.close() } catch (e) {} } }
}

async function makePage(port, { withDebugger }) {
  const t = await httpJson('PUT', 'http://127.0.0.1:' + port + '/json/new?about:blank')
  const c = cdpClient(t.webSocketDebuggerUrl)
  await c.open
  await c.send('Page.enable')
  await c.send('Runtime.enable')
  await c.send('Page.addScriptToEvaluateOnNewDocument', {
    source: "try { localStorage.setItem('mg_student', JSON.stringify({ id: 'r12-verify', name: 'R12 Verify' })) } catch (e) {}",
  })
  const events = { paused: 0, consoleObjects: 0, loadFired: false }
  if (withDebugger) await c.send('Debugger.enable')
  c.onEvent(msg => {
    if (msg.method === 'Debugger.paused') {
      events.paused++
      /* محاكاة ضغطة Continue في DevTools بعد 1.8 ثانية */
      setTimeout(() => { c.send('Debugger.resume').catch(() => {}) }, 1800)
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'log') events.consoleObjects++
    if (msg.method === 'Page.loadEventFired') events.loadFired = true
  })
  return { c, events, targetId: t.id }
}

async function evalJson(c, expr, timeoutMs = 9000) {
  const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, timeoutMs)
  return r.result ? r.result.value : undefined
}

async function shoot(c, file) {
  const r = await c.send('Page.captureScreenshot', { format: 'png' })
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'))
  return file
}

(async () => {
  /* ===== Scenario A: NEGATIVE — طالب عادي بدون أدوات: صفر إنذار ===== */
  console.log('=== SCENARIO A (negative): student session, no devtools ===')
  const chromeA = await launchChrome(9223, '/tmp/mg-prof-neg')
  try {
    const A = await makePage(9223, { withDebugger: false })
    await A.c.send('Page.navigate', { url: BASE + '/' })
    await sleep(22000)
    const st = await evalJson(A.c, `JSON.stringify({
      black: !!document.getElementById('mg-guard-black'),
      final: !!document.getElementById('mg-guard-final'),
      bodyOverflow: document.body.style.overflow || '(unset)',
      studentSession: !!localStorage.getItem('mg_student'),
      title: document.title.slice(0, 40),
    })`)
    await evalJson(A.c, 'window.scrollTo(0, 300)')
    await sleep(400)
    const sc = await evalJson(A.c, 'window.scrollY')
    await shoot(A.c, SHOT_DIR + '/mg_r12_negative.png')
    const aOk = st && !JSON.parse(st).black && !JSON.parse(st).final && Number(sc) > 0
    console.log('A-state:', st, '| scrollY:', sc, '| trapLogs:', A.events.consoleObjects)
    console.log(aOk ? 'A-PASS: صفر إنذار كاذب — مفيش شاشة سودة والتمرير شغال' : 'A-FAIL')
  } finally { chromeA.kill('SIGKILL') }

  /* ===== Scenario B: POSITIVE — أدوات مفتوحة (Debugger.enable): العداد يظهر ===== */
  console.log('=== SCENARIO B (positive): Debugger enabled = devtools open ===')
  const chromeB = await launchChrome(9222, '/tmp/mg-prof-pos')
  try {
    const B = await makePage(9222, { withDebugger: true })
    await B.c.send('Page.navigate', { url: BASE + '/' })
    /* prewarm pause عند الإعداد + probe pause في أول تيك → resume بعد
       1.8s → الفرق ثواني > 100ms → التسليح — نفحص عند 7 ثواني داخل العدّ
       (الصفر عند ~12s) قبل أي عقوبة وبعدها بنقفل البراوزر فورًا */
    await sleep(7000)
    const st2 = await evalJson(B.c, `JSON.stringify({
      black: !!document.getElementById('mg-guard-black'),
      num: (document.getElementById('mg-num') || {}).textContent || '',
      warnText: (document.body.innerText || '').includes('أدوات المطوّر ممنوعة'),
      overflow: document.body.style.overflow || '(unset)',
    })`, 15000)
    await shoot(B.c, SHOT_DIR + '/mg_r12_positive.png')
    console.log('B-state:', st2, '| debuggerPausedEvents:', B.events.paused)
    const p = st2 ? JSON.parse(st2) : {}
    const bOk = p.black && p.warnText && Number(p.num) >= 1 && Number(p.num) <= 8
    console.log(bOk ? 'B-PASS: فتح أدوات المطوّر = الشاشة السودة والعدّاد ظهر فورًا' : 'B-FAIL')
  } finally { chromeB.kill('SIGKILL') }

  process.exit(0)
})().catch(e => { console.error('VERIFY_ERROR:', e.message); process.exit(1) })
