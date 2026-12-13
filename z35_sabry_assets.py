#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Z-35: توليد أصول منصة الأوائل بالصورة الجديدة للمستر محمد صبري."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
# RAQM شغال — النص الخام بيتشكّل صح من غير reshaper

SRC = '/home/z/my-project/upload/20b0da6e-2d05-4d3f-91c9-4a7aed08dd14.png'
OUT = '/home/z/my-project/Mr-Mohamed-Sabry/public/'
FONT = '/tmp/z35fonts/ArefRuqaa.ttf'

GOLD = (212, 168, 67)        # #D4A843
GOLD_DEEP = (155, 115, 30)
ICON_BG = (30, 26, 23)       # #1E1A17
SPLASH_BG = (22, 19, 17)     # #161311

src = Image.open(SRC).convert('RGB')
W, H = src.size  # 1089 x 1445

# ---------- 1) teacher.jpg — 3:4 (864x1152) ----------
target_ratio = 864 / 1152  # 0.75
new_w = int(H * target_ratio)
x0 = (W - new_w) // 2
teacher = src.crop((x0, 0, x0 + new_w, H)).resize((864, 1152), Image.LANCZOS)
teacher.save(OUT + 'images/teacher.jpg', quality=90)
print('teacher.jpg OK')

# ---------- 2) قصّة مربعة للوجه (أفاتار) ----------
side = 820
cx, cy = W // 2, 360
fx0 = max(0, min(W - side, cx - side // 2))
fy0 = max(0, min(H - side, cy - side // 2))
face = src.crop((fx0, fy0, fx0 + side, fy0 + side))
print('face square OK', face.size)

def dashed_circle(d, cxy, r, color, width, dashes=14, gap_frac=0.45):
    for i in range(dashes):
        a0 = (360 / dashes) * i
        a1 = a0 + (360 / dashes) * (1 - gap_frac)
        d.arc([cxy[0] - r, cxy[1] - r, cxy[0] + r, cxy[1] + r], start=a0, end=a1, fill=color, width=width)

# ---------- 3) الأيقونات (RGBA بزوايا شفافة) ----------
def make_icon(size):
    im = Image.new('RGB', (size, size), ICON_BG)
    d = ImageDraw.Draw(im)
    dot_r = max(2, int(size * 0.017))
    off = int(size * 0.05)
    for cxy in [(size // 2, off), (size // 2, size - off), (off, size // 2), (size - off, size // 2)]:
        d.ellipse([cxy[0] - dot_r, cxy[1] - dot_r, cxy[0] + dot_r, cxy[1] + dot_r], fill=GOLD_DEEP)
    r_out = int(size * 0.415)
    d.ellipse([size//2 - r_out, size//2 - r_out, size//2 + r_out, size//2 + r_out],
              outline=GOLD_DEEP, width=max(2, int(size * 0.008)))
    r_in = int(size * 0.315)
    glow = Image.new('RGB', (size, size), ICON_BG)
    gd = ImageDraw.Draw(glow)
    gd.ellipse([size//2 - int(r_in*1.3), size//2 - int(r_in*1.3),
                size//2 + int(r_in*1.3), size//2 + int(r_in*1.3)], fill=(46, 38, 28))
    glow = glow.filter(ImageFilter.GaussianBlur(size * 0.05))
    im = Image.blend(im, glow, 0.5)
    d = ImageDraw.Draw(im)
    fbig = face.resize((r_in * 2, r_in * 2), Image.LANCZOS)
    fmask = Image.new('L', (r_in * 2, r_in * 2), 0)
    ImageDraw.Draw(fmask).ellipse([0, 0, r_in * 2 - 1, r_in * 2 - 1], fill=255)
    im.paste(fbig, (size//2 - r_in, size//2 - r_in), fmask)
    d.ellipse([size//2 - r_in, size//2 - r_in, size//2 + r_in, size//2 + r_in],
              outline=GOLD, width=max(3, int(size * 0.018)))
    rad = int(size * 0.11)
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=rad, fill=255)
    out = im.convert('RGBA')
    out.putalpha(mask)
    return out

for name, size in [('favicon.png', 64), ('pwa-icon-96.png', 96), ('pwa-icon-192.png', 192),
                   ('pwa-icon-512.png', 512), ('apple-touch-icon.png', 180),
                   ('push-icon.png', 192), ('push-icon-96.png', 96)]:
    make_icon(size).save(OUT + name)
    print(name, 'OK')

# ---------- 4) السبلاش ----------
SPLASHES = [(750, 1334), (828, 1792), (1125, 2436), (1170, 2532), (1179, 2556), (1284, 2778), (1290, 2796)]

def make_splash(w, h):
    im = Image.new('RGB', (w, h), SPLASH_BG)
    d = ImageDraw.Draw(im)
    s = w / 750.0
    dashed_circle(d, (int(600*s), int(280*s)), int(38*s), (90, 74, 55), max(1, int(1.6*s)))
    dashed_circle(d, (int(115*s), int(370*s)), int(30*s), (90, 74, 55), max(1, int(1.6*s)))
    dashed_circle(d, (int(150*s), int(h*0.92)), int(33*s), (90, 74, 55), max(1, int(1.6*s)))
    dashed_circle(d, (int(595*s), int(h*0.86)), int(38*s), (90, 74, 55), max(1, int(1.6*s)))
    r = int(w * 0.165)
    cy = int(h * 0.44)
    cx = w // 2
    glow = Image.new('RGB', (w, h), SPLASH_BG)
    gd = ImageDraw.Draw(glow)
    gd.ellipse([cx - int(r*1.7), cy - int(r*1.7), cx + int(r*1.7), cy + int(r*1.7)], fill=(44, 36, 26))
    glow = glow.filter(ImageFilter.GaussianBlur(w * 0.06))
    im = Image.blend(im, glow, 0.55)
    d = ImageDraw.Draw(im)
    fbig = face.resize((r * 2, r * 2), Image.LANCZOS)
    fmask = Image.new('L', (r * 2, r * 2), 0)
    ImageDraw.Draw(fmask).ellipse([0, 0, r * 2 - 1, r * 2 - 1], fill=255)
    im.paste(fbig, (cx - r, cy - r), fmask)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=GOLD, width=max(3, int(4 * s)))
    font1 = ImageFont.truetype(FONT, int(w * 0.105))
    font2 = ImageFont.truetype(FONT, int(w * 0.042))
    d.text((cx, int(h * 0.575)), 'منصة الأوائل', font=font1, fill=(217, 180, 91), anchor='mm', direction='rtl', language='ar')
    d.text((cx, int(h * 0.645)), 'مستر محمد صبري — اللغة العربية', font=font2, fill=(190, 165, 110), anchor='mm', direction='rtl', language='ar')
    return im

for (w, h) in SPLASHES:
    make_splash(w, h).save(OUT + 'splash-%dx%d.png' % (w, h))
    print('splash-%dx%d.png OK' % (w, h))

print('ALL DONE')
