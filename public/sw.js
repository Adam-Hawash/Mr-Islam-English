/* ============================================================
   sw.js — Service Worker موحد (دمج و89 + و106)
   (و89) إشعارات أولياء الأمور — push + notificationclick
   (و106) PWA — تثبيت المنصة كتطبيق + صفحة أوفلاين للتنقلات
   ============================================================ */

var PWA_CACHE = 'mg-pwa-v1'
var OFFLINE_URL = '/offline.html'

self.addEventListener('install', function (event) {
  /* (و89) skipWaiting الأصلي */
  self.skipWaiting()
  event.waitUntil(
    caches.open(PWA_CACHE).then(function (cache) {
      return cache.addAll([OFFLINE_URL])
    }).catch(function () {})
  )
})

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== PWA_CACHE }).map(function (k) { return caches.delete(k) })
      )
    }).then(function () {
      return self.clients.claim()
    })
  )
})

/* ===== (و106) PWA — التنقلات: شبكة أولاً وصفحة أوفلاين كاحتياط ===== */
self.addEventListener('fetch', function (event) {
  var req = event.request
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(function () {
        /* (و152) من غير Response.error() — بديل: أوفلاين من الكاش أو 503 HTML بتتنعرض عادي */
        return caches.match(OFFLINE_URL).then(function (hit) {
          if (hit) return hit;
          return caches.open(PWA_CACHE).then(function (c) {
            return c.add(OFFLINE_URL).then(function () { return c.match(OFFLINE_URL) });
          }).then(function (hit2) {
            if (hit2) return hit2;
            return new Response(
              '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>المنصة</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0F0D0A;color:#F5EFE0;font-family:system-ui,sans-serif;text-align:center"><div><h1 style="font-size:20px;color:#E5BE5A">المنصة بتقفل وتفتح لحظة — نشر جديد</h1><p style="color:#B9AF97">اعمل إعادة محاولة بعد ثواني</p><button onclick="location.reload()" style="background:#C49A38;color:#0F0D0A;font-weight:700;border:0;border-radius:12px;padding:12px 28px;font-size:15px;cursor:pointer">إعادة المحاولة</button></div></body></html>',
              { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
            );
          }).catch(function () {
            return new Response(
              '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>المنصة</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0F0D0A;color:#F5EFE0;font-family:system-ui,sans-serif;text-align:center"><div><h1 style="font-size:20px;color:#E5BE5A">المنصة بتقفل وتفتح لحظة — نشر جديد</h1><p style="color:#B9AF97">اعمل إعادة محاولة بعد ثواني</p><button onclick="location.reload()" style="background:#C49A38;color:#0F0D0A;font-weight:700;border:0;border-radius:12px;padding:12px 28px;font-size:15px;cursor:pointer">إعادة المحاولة</button></div></body></html>',
              { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
            );
          });
        });
      })
    )
  }
  /* غير التنقلات (API/ملفات) — تمرير عادي. ممنوع كاش أي API (بيانات حية) */
})

/* ===== (و89) إشعارات أولياء الأمور — زي ما هي حرفيًا ===== */
self.addEventListener('push', function (event) {
  var data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch (err) {
    data = { title: '🔔 إشعار جديد', body: event.data ? event.data.text() : '' }
  }
  var title = String(data.title || '🔔 إشعار جديد')
  var options = {
    body: String(data.body || ''),
    icon: String(data.icon || '/push-icon.png'),
    badge: String(data.badge || '/push-icon.png'),
    /* (و91) tag ثابت — بدل tag بيتغير كل مرة — عشان الإشعارات المتتالية
       بتستبدل بعضها في شريط الموبايل بدل ما تتكدس، وكروم مايعتبرهاش
       إشعارات مزعجة (سبام) وما يحولهاش صامتة */
    tag: String(data.tag || 'parent-notification'),
    vibrate: [200, 100, 200],
    requireInteraction: false,
    data: { url: String(data.url || '/#parent-login') },
  }
  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', function (event) {
  event.notification.close()
  var raw = (event.notification.data && event.notification.data.url) ? String(event.notification.data.url) : '/#parent-login'
  event.waitUntil(
    (async function () {
      var base = new URL(self.registration.scope)
      var target
      try { target = new URL(raw, base).href } catch (e) { target = base.origin + '/#parent-login' }
      var pathOnly = target.split('#')[0]

      var clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (var i = 0; i < clientList.length; i++) {
        var c = clientList[i]
        if (c.url && c.url.split('#')[0] === pathOnly) {
          try { await c.focus() } catch (eFocus) {}
          try { c.postMessage({ type: 'parent-notification-click', url: raw }) } catch (eMsg) {}
          return
        }
      }
      return self.clients.openWindow(target)
    })()
  )
})

self.addEventListener('message', function (event) {
  if (event.data === 'SKIP_WAITING') self.skipWaiting()
})
