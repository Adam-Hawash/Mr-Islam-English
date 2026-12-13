/* التحقق الحي CDP لحارس ر18 — محاكاة سيناريو المستر الحرفي على سيرفر إنتاج محلي 3100 */
const CHROME = '/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome'
const BASE = 'http://localhost:3100'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const proc = Bun.spawn([
  CHROME, '--headless=new', '--remote-debugging-port=9333',
  '--window-size=1280,900', '--user-data-dir=/tmp/mg-cdp-profile-' + Date.now(),
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank',
], { stdout: 'ignore', stderr: 'ignore' })

async function main() {
  await sleep(1800)
  const list: any[] = await (await fetch('http://127.0.0.1:9333/json/list')).json()
  const page = list.find((t) => t.type === 'page') || list[0]
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  let idc = 0
  const pending = new Map<number, (m: any) => void>()
  let pausedCount = 0
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data as string)
    if (m.id && pending.has(m.id)) { pending.get(m.id)!(m); pending.delete(m.id) }
    else if (m.method === 'Debugger.paused') pausedCount++
  }
  const send = (method: string, params: any = {}) => new Promise<any>((resolve, reject) => {
    const id = ++idc
    pending.set(id, (m) => (m.error ? reject(new Error(method + ': ' + JSON.stringify(m.error))) : resolve(m.result)))
    ws.send(JSON.stringify({ id, method, params }))
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error(method + ' timeout')) } }, 10000)
  })
  const ev = async (expr: string) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result?.value
  const waitLoad = async () => { for (let i = 0; i < 50; i++) { if (await ev('document.readyState') === 'complete') return; await sleep(200) } throw new Error('load timeout') }
  const blkText = `(function(){var b=document.getElementById('mg-guard-black'); return b ? (b.innerText||'').replace(/\\n/g,' | ').slice(0,90) : null})()`

  await new Promise((r) => { ws.onopen = r })
  await send('Page.enable'); await send('Runtime.enable'); await send('Debugger.enable')

  /* تحميل نضيف — التأكد إن صفحة المستر بتترسم بحقيقة */
  await send('Page.navigate', { url: BASE }); await waitLoad(); await sleep(700)
  const title = await ev('document.title')
  const head = await ev(`(document.body.innerText||'').replace(/\\n/g,' | ').slice(0,120)`)
  console.log('RENDER: title=' + JSON.stringify(title))
  console.log('RENDER: body=' + JSON.stringify(head))

  /* جلسة طالب حقيقية الشكل + محاكاة ديسكتوب صافي (كروم headless مش بيطبق hover/pointer) */
  await ev(`localStorage.setItem('mg_student', JSON.stringify({id:'verify-student-r18', name:'طالب التحقق'})); 'ok'`)
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'hover' }, { name: 'pointer', value: 'fine' }] })
  const fine = await ev(`matchMedia('(hover: hover) and (pointer: fine)').matches`)
  console.log('ENV: desktopFine=' + fine)

  /* ===== اختبار 1 (سيناريو المستر بالحرف): الصفحة محمّلة → فتح أدوات دوكي → السودة فورية من غير أي توقّف ===== */
  await send('Emulation.setDeviceMetricsOverride', { width: 820, height: 800, deviceScaleFactor: 1, mobile: false })
  await sleep(1100)
  const blk1 = await ev(blkText)
  const paused1 = pausedCount
  console.log('TEST1 open-tools-after-load: ' + (blk1 ? JSON.stringify(blk1) : 'NULL') + ' | paused-so-far=' + paused1)
  try {
    const shot = await send('Page.captureScreenshot', { format: 'png' })
    await Bun.write('/home/z/my-project/verify-mg-r18-armed.png', Buffer.from(shot.data, 'base64'))
    console.log('SCREENSHOT: saved verify-mg-r18-armed.png')
  } catch (e) { console.log('SCREENSHOT-FAIL: ' + e) }

  /* ===== اختبار 2: قفل الأدوات → السودة تروح فورًا والتمرير يرجع ===== */
  await send('Emulation.clearDeviceMetricsOverride'); await sleep(1300)
  const blk2 = await ev(`!!document.getElementById('mg-guard-black')`)
  const overflow2 = await ev(`document.body.style.overflow || ''`)
  console.log('TEST2 after-close: blackScreen=' + blk2 + ' overflow=' + JSON.stringify(overflow2))

  /* ===== اختبار 3: أدوات دوكي مفتوحة من قبل التحميل (فجوة عرضية كبيرة/طولية صغيرة) → تسليح تحميل صامت ===== */
  await send('Emulation.setDeviceMetricsOverride', { width: 820, height: 800, deviceScaleFactor: 1, mobile: false })
  await send('Page.reload', { ignoreCache: true }); await waitLoad(); await sleep(1700)
  const blk3 = await ev(blkText)
  console.log('TEST3 tools-open-at-load: ' + (blk3 ? JSON.stringify(blk3) : 'NULL'))
  await send('Emulation.clearDeviceMetricsOverride'); await sleep(1300)
  const blk3b = await ev(`!!document.getElementById('mg-guard-black')`)
  console.log('TEST3b after-close: blackScreen=' + blk3b)

  /* ===== اختبار 4: شكل الزووم (الاتنين كبيران) → صمت تمام صفر إنذار ===== */
  await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 400, deviceScaleFactor: 1, mobile: false })
  await send('Page.reload', { ignoreCache: true }); await waitLoad(); await sleep(1700)
  const blk4 = await ev(`!!document.getElementById('mg-guard-black')`)
  console.log('TEST4 zoom-shape: blackScreen=' + blk4 + ' (المتوقع false — صمت)')
  await send('Emulation.clearDeviceMetricsOverride')

  console.log('---')
  console.log('DEBUGGER-PAUSED-TOTAL: ' + pausedCount + ' (المتوقع 0 — صفر Paused in debugger)')
  const p1 = blk1 && String(blk1).includes('أدوات')
  const p3 = blk3 && String(blk3).includes('أدوات')
  console.log('RESULT: ' + [
    'T1(' + (p1 && paused1 === 0 ? 'PASS' : 'FAIL') + ')',
    'T2(' + (!blk2 && overflow2 !== 'hidden' ? 'PASS' : 'FAIL') + ')',
    'T3(' + (p3 && !blk3b ? 'PASS' : 'FAIL') + ')',
    'T4(' + (!blk4 ? 'PASS' : 'FAIL') + ')',
    'PAUSE(' + (pausedCount === 0 ? 'PASS' : 'FAIL') + ')',
  ].join(' '))
  ws.close()
}
main().then(() => { proc.kill(); process.exit(0) }).catch((e) => { console.error('HARNESS-ERROR: ' + e); proc.kill(); process.exit(1) })
