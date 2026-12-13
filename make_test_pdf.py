import zlib

def make_page(n):
    c  = b'BT /F1 24 Tf 60 740 Td (Page %d - Test Math) Tj ET' % n
    c += b'\nBT /F1 16 Tf 60 690 Td 14 TL (Q%d: What is 2 + 2 ?) Tj T* (A) Tj T* (B) Tj T* (C) Tj T* (D) Tj ET' % n
    c += b'\n0 0 0 rg 400 500 120 80 re f'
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
open('/tmp/fig-test.pdf', 'wb').write(out)
print('written', len(out))
