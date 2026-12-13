import zlib

def make_page(n):
    c  = b'BT /F1 22 Tf 50 740 Td (Page %d - Math Exam) Tj ET' % n
    c += b'\nBT /F1 14 Tf 50 700 Td 16 TL (Q%d: In the opposite figure, find the area of the shaded triangle ABC.) Tj T* (A) 10 (cm2) Tj T* (B) 12 (cm2) Tj T* (C) 6 (cm2) Tj T* (D) 24 (cm2) Tj ET' % n
    # coordinate axes
    c += b'\n0 0 0 RG 2 w 100 300 m 350 300 l S'   # x-axis
    c += b' 225 500 m 225 150 l S'                  # y-axis
    # triangle ABC
    c += b'\n1 0 0 RG 2 w 140 310 m 310 310 l 225 470 l h S'
    # labels
    c += b'\nBT /F1 12 Tf 130 290 Td (A) Tj 160 0 Td (B) Tj -80 150 Td (C) Tj ET'
    return c

npages = 6
objs = []
objs.append(b'<< /Type /Catalog /Pages 2 0 R >>')
kids = b' '.join(('%d 0 R' % (4 + i * 2)).encode() for i in range(npages))
objs.append(b'<< /Type /Pages /Kids [' + kids + b'] /Count %d >>' % npages)
objs.append(b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
for i in range(1, npages + 1):
    stream = zlib.compress(make_page(i))
    objs.append(b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents %d 0 R >>' % (4 + i * 2 + 1))
    objs.append(b'<< /Length %d /Filter /FlateDecode >>\nstream\n' % len(stream) + stream + b'\nendstream')

out = b'%PDF-1.4\n'
offsets = []
for i, o in enumerate(objs):
    offsets.append(len(out))
    out += b'%d 0 obj\n' % (i + 1) + o + b'\nendobj\n'
xref_pos = len(out)
out += b'xref\n0 %d\n' % (len(objs) + 1)
out += b'0000000000 65535 f \n'
for off in offsets:
    out += ('%010d 00000 n \n' % off).encode()
out += b'trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF' % (len(objs) + 1, xref_pos)
open('/tmp/fig-test2.pdf', 'wb').write(out)
print('written', len(out))
