"""Stores the pictures of finished models a little tighter: python3 squeeze.py quality file.glb... (run once, on files fresh from bake.py)"""
import io
import json
import struct
import sys

from PIL import Image

q = int(sys.argv[1])
for path in sys.argv[2:]:
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    g, d = json.loads(b[20:20 + n]), b[28 + n:]
    if g['asset'].get('extras', {}).get('squeezed'):
        continue
    imgs, out = {i['bufferView'] for i in g['images']}, b''
    for k, v in enumerate(g['bufferViews']):
        raw = d[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
        if k in imgs:
            o = io.BytesIO()
            Image.open(io.BytesIO(raw)).save(o, 'WEBP', quality=q, method=6)
            raw = min(raw, o.getvalue(), key=len)
        out += b'\0' * (-len(out) % 4)
        v['byteOffset'], v['byteLength'] = len(out), len(raw)
        out += raw
    out += b'\0' * (-len(out) % 4)
    g['buffers'] = [{'byteLength': len(out)}]
    g['asset'].setdefault('extras', {})['squeezed'] = q
    j = json.dumps(g, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(out)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(out), b'BIN\0') + out)
