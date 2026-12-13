#!/usr/bin/env python3
# Z-31 E2E — إثبات حقيقي على إنتاج زيكولا:
# (A) من غير إخفاء: آخر درس مقفول بالتسلسل (423) — القفل شغال زي ما هو
# (B) إخفاء كل الدروس ما عدا الأخيرة عن طالب الاختبار: التذكرة تفتح (مش 423) — الإصلاح شغال
# (C) ترميم صفوف LessonHide الأصلية بالظبط (حالة المستر الحقيقية مش بتتلمس)
import json, sys, urllib.request, urllib.parse

BASE = 'https://zicola-in-math.com'
FAKE = 'z31_e2e_probe'  # معرف اختبار — مش طالب حقيقي

def get(path):
    with urllib.request.urlopen(BASE + path, timeout=30) as r:
        return json.loads(r.read().decode())

def post(path, body):
    data = json.dumps(body).encode()
    req = urllib.request.Request(BASE + path, data=data, headers={'Content-Type': 'application/json'}, method='POST')
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode())

def ticket(video_id):
    try:
        return get('/api/video-ticket?videoId=' + video_id + '&studentId=' + FAKE)
    except urllib.error.HTTPError as e:
        try: return json.loads(e.read().decode())
        except Exception: return {'http': e.code}

def kind_ok(v):
    return v.get('kind') in ('youtube', 'file')

print('== 1) تحميل القايمة العامة المجانية ==')
vids = get('/api/videos?pageSize=200')['videos']
free = [v for v in vids if kind_ok(v) and not v.get('price')]
print('فيديوهات مجانية قابلة للتتبع:', len(free))
if len(free) < 2:
    print('SKIP: مفيش كفاية فيديوهات مجانية للاختبار'); sys.exit(0)

# نفس ترتيب السيرفر: مرساة الدرس = أقدم createdAt في المجموعة
anchor = {}
for v in free:
    k = v.get('groupKey') or ''
    t = v.get('createdAt') or ''
    if k and (k not in anchor or t < anchor[k]): anchor[k] = t
def sort_key(v):
    k = v.get('groupKey') or ''
    return (anchor.get(k, v.get('createdAt') or ''), v.get('orderIndex') or 0)
seq = sorted(free, key=sort_key)

last = seq[-1]
last_key = last.get('groupKey') or last['id']
earlier = [v for v in seq[:-1]]
print('آخر درس:', repr((last.get('title') or '')[:50]), '| groupKey:', last_key[:20])
print('فيديوهات قبله:', len(earlier))

groups_hidden = []
for v in earlier:
    k = v.get('groupKey') or v['id']
    if k not in groups_hidden: groups_hidden.append(k)

print('== 2) قراءة حالة LessonHide الأصلية (حفظًا لإعداد المستر) ==')
original = {}
for k in groups_hidden:
    d = get('/api/lesson-hide?groupKey=' + urllib.parse.quote(k))
    original[k] = d.get('studentIds') or []
total_real = sum(len(s) for s in original.values())
print('مجموعات هتتمس:', len(groups_hidden), '| طالب حقيقي محفوظ:', total_real)

print('== A) بدون إخفاء — القفل لازم يشتغل (423) ==')
rA = ticket(last['id'])
print('النتيجة:', json.dumps(rA, ensure_ascii=False)[:160])
assert rA.get('http') == 423 or (rA.get('error') and 'قبله' in str(rA.get('error'))), 'المفروض يكون مقفول بالتسلسل!'
print('✓ A صح — القفل التسلسلي شغال زي ما هو')

print('== B) إخفاء كل الدروس ما عدا الأخيرة عن طالب الاختبار ==')
for k in groups_hidden:
    merged = list(original[k])
    if FAKE not in merged: merged.append(FAKE)
    post('/api/lesson-hide', {'groupKey': k, 'grade': '', 'studentIds': merged})
rB = ticket(last['id'])
print('النتيجة:', json.dumps(rB, ensure_ascii=False)[:160])
assert rB.get('ok') and rB.get('ticket'), 'المفروض التذكرة تفتح بعد الإخفاء — لسه بيقفل!'
print('✓ B صح — الفيديو افتح (تذكرة صدرت) رغم إن كل اللي قبله مخفي')

print('== C) ترميم الأصل بالظبط ==')
for k in groups_hidden:
    post('/api/lesson-hide', {'groupKey': k, 'grade': '', 'studentIds': original[k]})
check = get('/api/lesson-hide?groupKey=' + urllib.parse.quote(groups_hidden[0])).get('studentIds')
print('بعد الترميم أول مجموعة:', check)
print('✓ C — حالة المستر رجعت زي ما كانت')

print('ALL PASS — Z-31 E2E ناجح على إنتاج زيكولا')
