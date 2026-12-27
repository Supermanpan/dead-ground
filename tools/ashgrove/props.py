"""Everything that stands in Ashgrove. Each function returns a Kit whose front looks south (+z), standing on y = 0,
centred on x = 0, z = 0. `hit=True` (or k.hit) is what stops people; anything without it is too small to matter."""
import math, random
from functools import lru_cache
from kit import Kit
R = random.Random(5)
WHITE, STEEL, DARK, BLACK, OAK, PINE, WALNUT, RED, CREAM = 0xd8d6ce, 0x8c9298, 0x2b2d30, 0x141416, 0x8a6238, 0xb08a58, 0x4e3322, 0x9c2a22, 0xd9cba4
def prop(f):
    @lru_cache(None)
    def make(*a, **kw):
        k = Kit(f.__name__ + ''.join('_%s' % v for v in (*a, *kw.values())).replace('.', 'p'))
        f(k, *a, **kw)
        return k
    make.__name__ = f.__name__
    return make
def legs(k, mat, col, w, d, h, t=0.05, y=0):
    for x in (-1, 1):
        for z in (-1, 1): k.box(mat, col, x * (w / 2 - t), y, z * (d / 2 - t), t, h, t)

# ---------------- furniture ----------------
@prop
def table(k, w=1.4, d=0.8, h=0.75, col=OAK):
    k.box('wood', col, 0, h - 0.05, 0, w, 0.05, d, 0.012); k.box('wood', col, 0, h - 0.13, 0, w - 0.12, 0.08, d - 0.12); legs(k, 'wood', col, w - 0.06, d - 0.06, h - 0.05, 0.06); k.hit(0, 0, 0, w, h, d)
@prop
def chair(k, col=OAK, seat=None):
    legs(k, 'wood', col, 0.42, 0.42, 0.44, 0.04); k.box('cloth' if seat else 'wood', seat or col, 0, 0.44, 0, 0.44, 0.05, 0.44, 0.015)
    for x in (-0.18, 0.18): k.box('wood', col, x, 0.44, -0.2, 0.04, 0.5, 0.04)
    for y in (0.62, 0.76, 0.9): k.box('wood', col, 0, y, -0.2, 0.34, 0.06, 0.025)
    k.hit(0, 0, 0, 0.44, 0.92, 0.44)
@prop
def stool(k, col=RED):
    k.cyl('metal', STEEL, 0, 0, 0, 0.2, 0.04, 0.16, 14); k.cyl('metal', STEEL, 0, 0.04, 0, 0.035, 0.6, n=8); k.cyl('gloss', col, 0, 0.64, 0, 0.19, 0.09, 0.18, 16); k.cyl('metal', STEEL, 0, 0.62, 0, 0.2, 0.03, n=16); k.hit(0, 0, 0, 0.36, 0.73, 0.36)
@prop
def shelf(k, w=1.2, h=2.0, d=0.35, col=WALNUT, fill='books', rows=5):
    for x in (-1, 1): k.box('wood', col, x * (w / 2 - 0.02), 0, 0, 0.04, h, d)
    k.box('wood', col, 0, 0, -d / 2 + 0.01, w, h, 0.02)
    for i in range(rows + 1):
        y = 0.06 + i * (h - 0.1) / rows; k.box('wood', col, 0, y, 0, w - 0.06, 0.035, d - 0.03)
        if i < rows and fill and (i * 7 + int(w * 10)) % 5: k.picture(fill, 0, y + 0.035 + (h - 0.1) / rows * 0.36, d / 2 - 0.09, w - 0.1, (h - 0.1) / rows * 0.72)
    k.hit(0, 0, 0, w, h, d)
@prop
def cabinet(k, w=0.9, h=0.9, d=0.55, col=CREAM, top=0x55524c, doors=2):
    k.box('paint', col, 0, 0.08, 0, w, h - 0.12, d, 0.01); k.box('paint', DARK, 0, 0, -0.03, w - 0.04, 0.08, d - 0.08); k.box('gloss', top, 0, h - 0.04, 0.01, w + 0.02, 0.04, d + 0.04, 0.008)
    for i in range(doors):
        x = (i - (doors - 1) / 2) * w / doors; k.box('paint', col, x, 0.13, d / 2, w / doors - 0.03, h - 0.23, 0.025, 0.008); k.box('metal', STEEL, x + (0.1 if i % 2 == 0 else -0.1) * w, h - 0.26, d / 2 + 0.025, 0.02, 0.12, 0.02)
    k.hit(0, 0, 0, w, h, d)
@prop
def upper(k, w=0.9, h=0.65, col=CREAM):
    k.box('paint', col, 0, 1.45, -0.02, w, h, 0.32, 0.01)
    for i in (-1, 1): k.box('paint', col, i * w / 4, 1.48, 0.15, w / 2 - 0.03, h - 0.06, 0.02, 0.006)
@prop
def sink(k):
    cabinet(); k.box('paint', CREAM, 0, 0.08, 0, 0.9, 0.78, 0.55, 0.01); k.box('paint', DARK, 0, 0, -0.03, 0.86, 0.08, 0.47); k.box('metal', STEEL, 0, 0.86, 0.01, 0.92, 0.04, 0.59, 0.01); k.box('metal', 0x3c4044, 0, 0.902, 0.03, 0.56, 0.004, 0.36); k.tube('metal', STEEL, [(0, 0.9, -0.22), (0, 1.15, -0.22), (0, 1.2, -0.12), (0, 1.12, -0.04)], 0.018); k.hit(0, 0, 0, 0.9, 0.9, 0.55)
@prop
def stove(k):
    k.box('gloss', WHITE, 0, 0.05, 0, 0.76, 0.85, 0.62, 0.015); k.box('gloss', BLACK, 0, 0.25, 0.315, 0.56, 0.38, 0.02, 0.01); k.box('metal', STEEL, 0, 0.68, 0.35, 0.58, 0.025, 0.025); k.box('gloss', BLACK, 0, 0.9, 0, 0.74, 0.02, 0.6); k.box('gloss', WHITE, 0, 0.9, -0.28, 0.76, 0.2, 0.06, 0.01)
    for x in (-0.19, 0.19):
        for z in (-0.14, 0.14): k.cyl('metal', DARK, x, 0.92, z, 0.1, 0.015, n=14)
    for i in range(5): k.cyl('metal', DARK, -0.26 + i * 0.13, 0.8, 0.32, 0.022, 0.03, axis='z', n=8)
    k.hit(0, 0, 0, 0.76, 0.92, 0.62)
@prop
def fridge(k, col=0xcfd2cc):
    k.box('gloss', col, 0, 0.04, 0, 0.78, 1.72, 0.68, 0.03); k.box('gloss', col, 0, 0.08, 0.35, 0.76, 1.08, 0.05, 0.02); k.box('gloss', col, 0, 1.2, 0.35, 0.76, 0.54, 0.05, 0.02)
    for y, h in ((0.7, 0.4), (1.26, 0.25)): k.box('metal', STEEL, -0.31, y, 0.4, 0.025, h, 0.03)
    k.hit(0, 0, 0.02, 0.78, 1.76, 0.74)
@prop
def bed(k, w=1.4, col=0x6a7484, frame=WALNUT):
    k.box('wood', frame, 0, 0, -0.98, w + 0.06, 1.0, 0.06, 0.02); k.box('wood', frame, 0, 0, 0.98, w + 0.06, 0.55, 0.06, 0.02); k.box('wood', frame, 0, 0.12, 0, w, 0.16, 1.92); k.box('cloth', 0xd2cab8, 0, 0.28, 0, w - 0.02, 0.22, 1.88, 0.05); k.box('cloth', col, 0.02, 0.4, 0.22, w + 0.03, 0.13, 1.4, 0.05)
    for i in range(2 if w > 1.1 else 1): k.box('cloth', 0xe0dacb, (i - 0.5) * 0.62 if w > 1.1 else 0, 0.5, -0.72, 0.52, 0.12, 0.34, 0.05, ry=0.1 * (i - 0.5))
    k.hit(0, 0, 0, w + 0.04, 0.55, 2.0); k.hit(0, 0, -0.98, w + 0.06, 1.0, 0.1)
@prop
def nightstand(k, lamp=True):
    k.box('wood', WALNUT, 0, 0, 0, 0.46, 0.52, 0.4, 0.012); k.box('wood', 0x5c3e2a, 0, 0.28, 0.2, 0.4, 0.17, 0.02, 0.006)
    if lamp: k.lathe('gloss', 0x7a5a3a, 0, 0.52, 0, [(0.08, 0), (0.03, 0.05), (0.07, 0.14), (0.02, 0.24)], 10); k.lathe('glow', 0xffcf8a, 0, 0.74, 0, [(0.15, 0), (0.09, 0.2)], 12, False)
    k.hit(0, 0, 0, 0.46, 0.94 if lamp else 0.52, 0.4)
@prop
def dresser(k, w=1.2):
    k.box('wood', WALNUT, 0, 0, 0, w, 0.85, 0.48, 0.015)
    for i in range(2):
        for j in range(3): x = (i - 0.5) * w / 2; k.box('wood', 0x5c3e2a, x, 0.08 + j * 0.25, 0.24, w / 2 - 0.05, 0.21, 0.025, 0.008); k.box('metal', 0xa08a4a, x, 0.17 + j * 0.25, 0.265, 0.12, 0.02, 0.02)
    k.hit(0, 0, 0, w, 0.85, 0.48)
@prop
def wardrobe(k):
    k.box('wood', WALNUT, 0, 0, 0, 1.2, 2.0, 0.6, 0.02); k.box('wood', WALNUT, 0, 2.0, 0.01, 1.28, 0.07, 0.66, 0.02)
    for x in (-0.3, 0.3): k.box('wood', 0x5c3e2a, x, 0.12, 0.3, 0.55, 1.8, 0.03, 0.01); k.box('metal', 0xa08a4a, x * 0.2, 0.95, 0.33, 0.025, 0.14, 0.03)
    k.hit(0, 0, 0, 1.2, 2.05, 0.62)
@prop
def sofa(k, col=0x5c4a3a, w=2.0):
    k.box('cloth', col, 0, 0.1, 0, w, 0.3, 0.85, 0.05); k.box('cloth', col, 0, 0.3, -0.34, w, 0.52, 0.22, 0.07)
    for x in (-1, 1): k.box('cloth', col, x * (w / 2 - 0.1), 0.1, 0.02, 0.2, 0.5, 0.88, 0.07)
    n = 2 if w < 1.9 else 3
    for i in range(n): k.box('cloth', col + 0x080808, (i - (n - 1) / 2) * (w - 0.42) / n, 0.38, 0.06, (w - 0.42) / n - 0.02, 0.13, 0.62, 0.05)
    k.hit(0, 0, 0.08, w, 0.45, 0.72); k.hit(0, 0, -0.34, w, 0.82, 0.22)
@prop
def armchair(k, col=0x6a2f2a): 
    k.box('cloth', col, 0, 0.1, 0, 0.9, 0.3, 0.8, 0.05); k.box('cloth', col, 0, 0.3, -0.3, 0.9, 0.62, 0.22, 0.07); [k.box('cloth', col, x, 0.1, 0.02, 0.18, 0.5, 0.82, 0.07) for x in (-0.36, 0.36)]; k.box('cloth', col + 0x0a0606, 0, 0.38, 0.06, 0.52, 0.12, 0.58, 0.05); k.hit(0, 0, 0, 0.9, 0.6, 0.82); k.hit(0, 0, -0.3, 0.9, 0.92, 0.22)
@prop
def tv(k, stand=True):
    y = 0.5 if stand else 0
    if stand: k.box('wood', WALNUT, 0, 0, 0, 0.9, 0.5, 0.45, 0.015); k.hit(0, 0, 0, 0.9, 1.02, 0.48)
    k.box('wood', 0x3a2a1e, 0, y, 0, 0.68, 0.52, 0.42, 0.03); k.box('gloss', BLACK, -0.07, y + 0.07, 0.21, 0.48, 0.38, 0.02, 0.02); k.picture('static', -0.07, y + 0.26, 0.232, 0.42, 0.32, mat='sign')
    [k.cyl('metal', STEEL, 0.25, y + 0.36 - i * 0.12, 0.22, 0.03, 0.03, axis='z', n=8) for i in range(2)]; [k.tube('metal', STEEL, [(0, y + 0.52, 0), (s * 0.2, y + 0.92, 0)], 0.006, 4) for s in (-1, 1)]
@prop
def rug(k, w=2.6, d=1.8, col=0x6a2a26):
    k.box('cloth', col, 0, 0, 0, w, 0.012, d); k.box('cloth', 0xb09a6a, 0, 0.012, 0, w - 0.3, 0.003, d - 0.3); k.box('cloth', col, 0, 0.015, 0, w - 0.42, 0.003, d - 0.42)
@prop
def fireplace(k):
    k.box('brick', 0xffffff, -0.75, 0, 0, 0.4, 1.2, 0.6); k.box('brick', 0xffffff, 0.75, 0, 0, 0.4, 1.2, 0.6); k.box('brick', 0xffffff, 0, 0.85, 0, 1.1, 0.35, 0.6); k.box('paint', 0x120e0c, 0, 0, -0.25, 1.1, 0.85, 0.06); k.box('wood', WALNUT, 0, 1.2, 0.03, 2.1, 0.09, 0.72, 0.02); k.box('brick', 0xffffff, 0, 1.29, -0.12, 1.3, 1.9, 0.36); k.box('concrete', 0x9a948a, 0, 0, 0.5, 2.0, 0.05, 0.5)
    [k.cyl('bark', 0xffffff, 0, 0.12 + i * 0.1, (i % 2) * 0.12 - 0.05, 0.06, 0.7, axis='x', n=8) for i in range(3)]; k.hit(0, 0, 0, 1.9, 1.28, 0.62); k.hit(0, 1.29, -0.12, 1.3, 1.9, 0.36)
@prop
def toilet(k):
    k.box('gloss', WHITE, 0, 0.36, -0.24, 0.42, 0.42, 0.18, 0.03); k.lathe('gloss', WHITE, 0, 0, 0.08, [(0.13, 0), (0.11, 0.14), (0.2, 0.36), (0.22, 0.4)], 14); k.cyl('gloss', 0xc6c2b6, 0, 0.4, 0.08, 0.21, 0.03, n=16); k.hit(0, 0, 0, 0.42, 0.6, 0.62)
@prop
def basin(k): k.lathe('gloss', WHITE, 0, 0, 0, [(0.12, 0), (0.08, 0.1), (0.08, 0.6), (0.2, 0.72), (0.26, 0.84)], 14); k.tube('metal', STEEL, [(0, 0.84, -0.18), (0, 0.98, -0.18), (0, 1.0, -0.05)], 0.014); k.box('gloss', 0x9fb0b4, 0, 1.25, -0.24, 0.5, 0.65, 0.03, 0.01); k.hit(0, 0, 0, 0.5, 0.85, 0.48)
@prop
def tub(k): 
    k.box('gloss', WHITE, 0, 0, 0, 1.6, 0.12, 0.72, 0.02); [k.box('gloss', WHITE, 0, 0.1, z, 1.6, 0.46, 0.07, 0.03) for z in (-0.33, 0.33)]; [k.box('gloss', WHITE, x, 0.1, 0, 0.07, 0.46, 0.72, 0.03) for x in (-0.77, 0.77)]; k.box('paint', 0x4a1512, 0, 0.3, 0, 1.48, 0.01, 0.6); k.hit(0, 0, 0, 1.6, 0.56, 0.73)
@prop
def radiator(k, w=1.0): [k.box('paint', 0xb8b2a2, -w / 2 + 0.05 + i * 0.1, 0.08, 0, 0.07, 0.6, 0.12, 0.02) for i in range(int(w / 0.1))]; k.box('paint', 0xb8b2a2, 0, 0.14, 0, w, 0.04, 0.05); k.hit(0, 0, 0, w, 0.68, 0.14)
@prop
def bin(k, col=0x4a5250): k.cyl('metal', col, 0, 0, 0, 0.2, 0.55, 0.24, 14, hit=True); k.cyl('metal', DARK, 0, 0.55, 0, 0.25, 0.03, n=14)
@prop
def crt(k): k.box('paint', 0xb9b3a0, 0, 0.05, -0.05, 0.4, 0.34, 0.36, 0.03); k.box('paint', 0xb9b3a0, 0, 0, -0.05, 0.24, 0.05, 0.24); k.box('gloss', BLACK, 0, 0.1, 0.13, 0.33, 0.25, 0.01); k.picture('crt', 0, 0.225, 0.137, 0.3, 0.22); k.box('paint', 0xa9a390, 0, 0, 0.28, 0.42, 0.03, 0.15, 0.008)
@prop
def desk(k, comp=True, col=0x7a5a3c, w=1.5):
    k.box('wood', col, 0, 0.7, 0, w, 0.05, 0.75, 0.012); [k.box('wood', col, x * (w / 2 - 0.2), 0, 0, 0.38, 0.7, 0.7, 0.01) for x in (-1, 1)]; k.box('wood', col, 0, 0.2, 0.33, w - 0.7, 0.5, 0.03)
    for x in (-1, 1): [k.box('metal', STEEL, x * (w / 2 - 0.2), 0.12 + j * 0.22, -0.36, 0.12, 0.02, 0.02) for j in range(3)]
    if comp:
        with k.at(0.15, 0.75, 0, math.pi): crt_into(k)
        [k.box('paint', 0xd9d4c4, -0.45 + i * 0.05, 0.75 + i * 0.006, 0.05 * i, 0.21, 0.006, 0.29, ry=0.3 * i) for i in range(3)]; k.hit(0.15, 0.75, 0, 0.42, 0.45, 0.45)
    k.hit(0, 0, 0, w, 0.75, 0.75)
def crt_into(k):
    s = crt(); n = len(k.v); k.v += [k.pt(p) for p in s.v]; k.f += [(tuple(n + i for i in f[0]), *f[1:]) for f in s.f]
def into(k, s, x=0, y=0, z=0, ry=0, hits=True):
    """Copies one prop into another."""
    with k.at(x, y, z, ry):
        n = len(k.v); k.v += [k.pt(p) for p in s.v]; k.f += [(tuple(n + i for i in f[0]), *f[1:]) for f in s.f]
        if hits: [k.hit(h[0], h[5], h[1], 2 * h[2], h[4] - h[5], 2 * h[3], h[6]) for h in s.hits]
@prop
def files(k, col=0x5e665f): 
    k.box('metal', col, 0, 0, 0, 0.46, 1.32, 0.6, 0.01); [(k.box('metal', col, 0, 0.05 + i * 0.315, 0.3, 0.42, 0.29, 0.02, 0.006), k.box('metal', STEEL, 0, 0.22 + i * 0.315, 0.32, 0.12, 0.02, 0.02)) for i in range(4)]; k.hit(0, 0, 0, 0.46, 1.32, 0.62)
@prop
def plant(k): k.cyl('paint', 0x8a4a30, 0, 0, 0, 0.16, 0.34, 0.22, 12, hit=True); [k.tube('paint', 0x4a4a26, [(0, 0.3, 0), (0.18 * math.cos(a), 0.75, 0.18 * math.sin(a)), (0.4 * math.cos(a), 0.72, 0.4 * math.sin(a))], 0.012, 4) for a in (0.2, 1.5, 2.7, 4.1, 5.3)]
@prop
def crate(k, s=0.9):
    k.box('planks', 0xffffff, 0, 0.03, 0, s - 0.06, s - 0.06, s - 0.06)
    for x in (-1, 1):
        for z in (-1, 1): k.box('wood', PINE, x * (s / 2 - 0.05), 0, z * (s / 2 - 0.05), 0.1, s, 0.1, 0.01)
        for y in (0, s - 0.1): k.box('wood', PINE, 0, y, x * (s / 2 - 0.04), s, 0.1, 0.08, 0.01); k.box('wood', PINE, x * (s / 2 - 0.04), y, 0, 0.08, 0.1, s, 0.01)
    k.hit(0, 0, 0, s, s, s)
@prop
def cartons(k): [k.box('paint', c, x, y, z, w, h, d, 0.01, ry=r) for c, x, y, z, w, h, d, r in ((0xa07c50, 0, 0, 0, 0.7, 0.5, 0.55, 0.05), (0x94703f, 0.05, 0.5, 0.02, 0.5, 0.38, 0.45, 0.3), (0xa88458, 0.72, 0, 0.1, 0.5, 0.4, 0.5, -0.2))]; k.hit(0, 0, 0, 0.7, 0.88, 0.55, 0.05); k.hit(0.72, 0, 0.1, 0.5, 0.4, 0.5, -0.2)
@prop
def pallet(k, load=0):
    [k.box('wood', PINE, 0, 0.1, -0.5 + i * 0.2, 1.2, 0.025, 0.14) for i in range(6)]; [k.box('wood', PINE, x, 0, 0, 0.1, 0.1, 1.1) for x in (-0.5, 0, 0.5)]
    for i in range(load): [k.box('cloth', 0xb7a888, x, 0.125 + i * 0.17, z, 0.56, 0.17, 0.5, 0.05, ry=0.06 * ((i + j) % 3 - 1)) for j, (x, z) in enumerate(((-0.29, -0.26), (0.29, -0.26), (-0.29, 0.26), (0.29, 0.26)))]
    k.hit(0, 0, 0, 1.2, 0.125 + 0.17 * load, 1.1)
@prop
def drum(k, col=0x2f5a7a): k.lathe('metal', col, 0, 0, 0, [(0.29, 0), (0.29, 0.28), (0.305, 0.3), (0.29, 0.32), (0.29, 0.58), (0.305, 0.6), (0.29, 0.62), (0.29, 0.88)], 16); k.hit(0, 0, 0, 0.55, 0.88, 0.55)
@prop
def striplight(k): k.box('metal', 0xb5b8b4, 0, -0.1, 0, 1.3, 0.08, 0.2, 0.01); k.box('glow', 0xf3f0dc, 0, -0.13, 0, 1.2, 0.03, 0.1)
@prop
def bulb(k, drop=0.7): k.tube('paint', BLACK, [(0, 0, 0), (0, -drop, 0)], 0.008, 4); k.lathe('metal', 0x3a4a3e, 0, -drop - 0.12, 0, [(0.2, 0), (0.05, 0.13), (0.03, 0.18)], 14, False); k.ball('glow', 0xffd79a, 0, -drop - 0.1, 0, 0.055)

# ---------------- diner ----------------
@prop
def booth(k):
    for s in (-1, 1):
        with k.at(0, 0, s * 0.82, 0 if s < 0 else math.pi):
            k.box('wood', 0x3c2a20, 0, 0, 0, 1.3, 0.3, 0.55); k.box('gloss', RED, 0, 0.3, 0.02, 1.3, 0.16, 0.56, 0.05); k.box('gloss', RED, 0, 0.42, -0.24, 1.3, 0.66, 0.13, 0.05); k.box('metal', STEEL, 0, 1.06, -0.24, 1.32, 0.04, 0.15, 0.01); k.hit(0, 0, 0, 1.3, 0.46, 0.55); k.hit(0, 0, -0.24, 1.3, 1.1, 0.15)
    k.box('gloss', 0xd8d2c2, 0, 0.72, 0, 1.25, 0.04, 0.68, 0.012); k.box('metal', STEEL, 0, 0.715, 0, 1.27, 0.03, 0.7); k.cyl('metal', STEEL, 0, 0, 0, 0.05, 0.72, n=10); k.cyl('metal', DARK, 0, 0, 0, 0.25, 0.03, n=14); k.hit(0, 0, 0, 1.25, 0.76, 0.68)
    k.cyl('gloss', RED, 0.42, 0.76, 0.05, 0.03, 0.17, 0.02, 8); k.cyl('gloss', 0xc99a2a, 0.5, 0.76, 0.0, 0.03, 0.16, 0.02, 8); k.box('metal', STEEL, 0.46, 0.76, -0.16, 0.11, 0.1, 0.11, 0.01); k.cyl('gloss', WHITE, -0.3, 0.76, 0.12, 0.12, 0.015, 0.13, 14); k.cyl('gloss', WHITE, -0.38, 0.76, -0.16, 0.04, 0.08, 0.045, 10)
@prop
def dinercounter(k, w=6.0):
    k.box('metal', STEEL, 0, 0, 0, w, 0.08, 0.6); k.box('gloss', 0x175c5a, 0, 0.08, 0, w, 0.86, 0.6)
    [k.box('metal', STEEL, 0, y, 0.305, w, 0.025, 0.015) for y in (0.2, 0.4, 0.6, 0.8)]; k.box('gloss', 0xd8d2c2, 0, 0.94, 0.05, w + 0.06, 0.06, 0.78, 0.02); k.box('metal', STEEL, 0, 0.95, 0.44, w + 0.06, 0.04, 0.02); k.hit(0, 0, 0.05, w, 1.0, 0.78)
@prop
def coffee(k): k.box('metal', STEEL, 0, 0, 0, 0.5, 0.62, 0.42, 0.02); k.box('gloss', BLACK, 0, 0.1, 0.17, 0.42, 0.28, 0.1); [(k.lathe('glass', 0xffffff, x, 0.12, 0.2, [(0.07, 0), (0.085, 0.08), (0.05, 0.17)], 10), k.box('gloss', BLACK, x + 0.1, 0.15, 0.2, 0.02, 0.1, 0.03)) for x in (-0.11, 0.1)]
@prop
def register(k): k.box('metal', 0x6a6458, 0, 0, 0, 0.42, 0.14, 0.42, 0.015); k.box('metal', 0x7a7264, 0, 0.14, -0.06, 0.38, 0.2, 0.28, 0.03); [k.box('gloss', WHITE, -0.12 + i * 0.06, 0.2 - 0.0 * j, 0.1 + j * 0.035, 0.035, 0.02, 0.025) for i in range(5) for j in range(2)]; k.box('gloss', BLACK, 0, 0.34, -0.1, 0.22, 0.1, 0.08, 0.01)
@prop
def piecase(k):
    k.box('metal', STEEL, 0, 0, 0, 0.7, 0.04, 0.42)
    for y in (0.04, 0.24): k.box('metal', STEEL, 0, y, 0, 0.66, 0.012, 0.38); [(k.cyl('paint', 0xb07a3a, x, y + 0.012, 0, 0.13, 0.05, 0.15, 14), k.cyl('paint', 0x7a1f1a, x, y + 0.062, 0, 0.12, 0.012, n=14)) for x in (-0.17, 0.17)]
    k.box('glass', 0xffffff, 0, 0.04, 0, 0.7, 0.42, 0.42); k.box('metal', STEEL, 0, 0.46, 0, 0.72, 0.03, 0.44)
@prop
def jukebox(k):
    k.box('wood', 0x5a2a1a, 0, 0, 0, 0.9, 1.05, 0.6, 0.03)
    with k.at(0, 1.05, 0): k.prism('wood', 0x5a2a1a, [(0.45, 0)] + [(0.45 * math.cos(a), 0.45 * math.sin(a)) for a in [math.pi * i / 12 for i in range(1, 12)]] + [(-0.45, 0)], 0.6)
    pts = [(0.4, 0.1, 0.31), (0.4, 1.05, 0.31)] + [(0.4 * math.cos(a), 1.05 + 0.4 * math.sin(a), 0.31) for a in [math.pi * i / 10 for i in range(1, 10)]] + [(-0.4, 1.05, 0.31), (-0.4, 0.1, 0.31)]
    k.tube('glow', 0xff9a3a, pts, 0.035, 6); k.box('gloss', BLACK, 0, 0.85, 0.3, 0.6, 0.4, 0.03, 0.01); k.box('metal', STEEL, 0, 0.72, 0.33, 0.62, 0.09, 0.1, 0.02); [k.box('glow', c, -0.24 + i * 0.12, 0.12, 0.31, 0.06, 0.52, 0.02) for i, c in enumerate((0xd83a2a, 0xe8a02a, 0xf0e0a0, 0xe8a02a, 0xd83a2a))]; k.hit(0, 0, 0, 0.9, 1.45, 0.66)
@prop
def hood(k, w=2.4): k.box('metal', STEEL, 0, 2.0, 0.05, w, 0.25, 0.8, 0.02); k.box('metal', STEEL, 0, 2.25, -0.1, w * 0.5, 0.9, 0.4); [k.box('metal', DARK, -w / 3 + i * w / 3, 1.995, 0.05, w / 3 - 0.08, 0.01, 0.6) for i in range(3)]
@prop
def griddle(k, w=1.4): 
    k.box('metal', STEEL, 0, 0.1, 0, w, 0.76, 0.7, 0.01); k.box('metal', 0x2f3133, 0, 0.86, 0.02, w - 0.06, 0.05, 0.6); k.box('metal', STEEL, 0, 0.86, -0.32, w, 0.22, 0.05); [k.cyl('metal', DARK, -w / 2 + 0.2 + i * 0.25, 0.72, 0.36, 0.03, 0.04, axis='z', n=8) for i in range(int(w / 0.28))]; [k.cyl('paint', 0x3a2216, -0.3 + i * 0.22, 0.91, 0.05, 0.06, 0.02, n=10) for i in range(3)]; k.hit(0, 0, 0, w, 0.92, 0.72)
@prop
def preptable(k, w=1.8): k.box('metal', STEEL, 0, 0.85, 0, w, 0.04, 0.75, 0.01); k.box('metal', STEEL, 0, 0.3, 0, w - 0.1, 0.03, 0.65); legs(k, 'metal', STEEL, w, 0.75, 0.85, 0.045); k.cyl('metal', 0x9aa0a4, -0.5, 0.33, 0, 0.17, 0.28, n=14); k.cyl('metal', 0x9aa0a4, -0.05, 0.33, 0.05, 0.14, 0.2, n=14); k.box('wood', PINE, 0.3, 0.89, 0.08, 0.45, 0.025, 0.3, 0.008); k.box('metal', STEEL, 0.32, 0.918, 0.05, 0.22, 0.006, 0.05); k.box('wood', BLACK, 0.17, 0.918, 0.05, 0.11, 0.016, 0.025); k.hit(0, 0, 0, w, 0.89, 0.75)
@prop
def panrack(k): k.tube('metal', DARK, [(-0.7, 0, 0), (0.7, 0, 0)], 0.015, 5); [k.tube('metal', DARK, [(x, 0, 0), (x, 0.9, 0)], 0.008, 4) for x in (-0.6, 0.6)]; [(k.cyl('metal', c, x, -0.42, 0, r, 0.04, axis='z', n=14), k.box('metal', DARK, x, -0.42 + r, 0, 0.025, 0.42 - r, 0.012)) for x, r, c in ((-0.45, 0.14, DARK), (-0.12, 0.11, 0x8a4a2a), (0.18, 0.15, DARK), (0.48, 0.1, STEEL))]

# ---------------- cinema ----------------
@prop
def seats(k, n=5, col=0x7a1c20):
    w = 0.56
    for i in range(n):
        x = (i - (n - 1) / 2) * w; k.box('cloth', col, x, 0.4, 0.05, 0.47, 0.11, 0.44, 0.04); k.box('cloth', col, x, 0.45, -0.2, 0.48, 0.52, 0.11, 0.04); k.box('wood', 0x3a261a, x, 0.42, -0.265, 0.49, 0.5, 0.02)
    for i in range(n + 1): x = (i - n / 2) * w; k.box('metal', DARK, x, 0, -0.02, 0.05, 0.6, 0.34, 0.01); k.box('wood', 0x4a3020, x, 0.6, 0.02, 0.07, 0.04, 0.42, 0.01)
    k.hit(0, 0, 0, n * w + 0.06, 0.5, 0.5); k.hit(0, 0, -0.21, n * w + 0.06, 0.97, 0.14)
@prop
def ticketbooth(k):
    k.box('wood', 0x5a1a1a, 0, 0, 0, 1.6, 1.0, 1.2, 0.02); [k.box('metal', 0xb08a3a, x, 1.0, z, 0.06, 1.25, 0.06) for x in (-0.76, 0.76) for z in (-0.56, 0.56)]; k.box('glass', 0xffffff, 0, 1.0, 0.56, 1.5, 1.25, 0.02); k.box('wood', 0x5a1a1a, 0, 2.25, 0, 1.76, 0.28, 1.36, 0.04); k.box('metal', 0xb08a3a, 0, 1.0, 0.1, 1.68, 0.04, 1.24); k.box('glow', 0xffd890, 0, 2.23, 0, 0.9, 0.02, 0.5)
    into(k, register(), -0.2, 1.04, -0.05, 0, False); k.hit(0, 0, 0, 1.6, 2.5, 1.2)
@prop
def popcorn(k):
    k.box('gloss', RED, 0, 0, 0, 0.8, 0.85, 0.6, 0.02); k.box('metal', 0xb08a3a, 0, 0.85, 0, 0.84, 0.04, 0.64); [k.box('metal', 0xb08a3a, x, 0.89, z, 0.035, 0.75, 0.035) for x in (-0.38, 0.38) for z in (-0.28, 0.28)]; k.box('glass', 0xffffff, 0, 0.89, 0, 0.74, 0.75, 0.54); k.box('gloss', RED, 0, 1.64, 0, 0.86, 0.2, 0.66, 0.03); k.cyl('metal', STEEL, 0, 1.3, 0, 0.13, 0.17, 0.16, 12)
    [k.ball('paint', 0xe8d9a0, R.uniform(-0.3, 0.3), 0.93 + R.random() * 0.09, R.uniform(-0.2, 0.2), 0.045, n=5, m=3) for _ in range(34)]; k.box('glow', 0xffd890, 0, 1.6, 0, 0.5, 0.03, 0.3); k.hit(0, 0, 0, 0.82, 1.8, 0.64)
@prop
def glasscase(k, w=2.4, fill='boxes'):
    k.box('wood', 0x4a2a1c, 0, 0, 0, w, 0.4, 0.6, 0.01); k.box('glass', 0xffffff, 0, 0.4, 0, w, 0.52, 0.58); k.box('metal', 0xb08a3a, 0, 0.92, 0, w + 0.04, 0.05, 0.64, 0.01); [k.picture(fill, 0, 0.55 + i * 0.24, 0.1, w - 0.08, 0.22) for i in range(2)]; k.box('metal', STEEL, 0, 0.66, 0, w - 0.06, 0.015, 0.5); [k.box('metal', 0xb08a3a, x * w / 2, 0.4, z, 0.03, 0.52, 0.03) for x in (-1, 1) for z in (-0.29, 0.29)]; k.hit(0, 0, 0, w, 0.97, 0.62)
@prop
def rope(k, w=1.8):
    for x in (-w / 2, w / 2): k.cyl('metal', 0xb08a3a, x, 0, 0, 0.16, 0.03, n=14); k.cyl('metal', 0xb08a3a, x, 0.03, 0, 0.025, 0.9, n=8); k.ball('metal', 0xb08a3a, x, 0.96, 0, 0.045); k.hit(x, 0, 0, 0.2, 0.95, 0.2)
    k.tube('cloth', 0x7a1c20, [(-w / 2 + w * i / 8, 0.86 - 0.28 * math.sin(math.pi * i / 8), 0) for i in range(9)], 0.028, 6); k.hit(0, 0, 0, w, 0.88, 0.1)
@prop
def screen(k, w=9, h=4.2): k.box('paint', BLACK, 0, 0.9, 0, w + 0.5, h + 0.4, 0.12); k.picture('film', 0, 1.1 + h / 2, 0.07, w, h, mat='sign', col=0xffffff); [k.box('cloth', 0x6a1418, s * (w / 2 + 0.55) + i * 0.16 * s, 0, 0.12 + (i % 2) * 0.07, 0.17, h + 1.5, 0.12, 0.04) for s in (-1, 1) for i in range(6)]; [k.box('cloth', 0x6a1418, -w / 2 - 1 + i * 0.5, h + 1.15 - (i % 2) * 0.1, 0.16, 0.52, 0.5, 0.14, 0.05) for i in range(int(w * 2) + 5)]
@prop
def projector(k): k.box('wood', DARK, 0, 0, 0, 0.6, 0.95, 0.5, 0.01); k.box('metal', 0x3a3f44, 0, 0.95, 0, 0.34, 0.42, 0.7, 0.02); [k.cyl('metal', 0x4a4f55, 0, 1.62, z, 0.27, 0.05, axis='x', n=18) for z in (-0.24, 0.3)]; k.cyl('metal', STEEL, 0, 1.18, 0.45, 0.07, 0.25, axis='z', n=12); k.cyl('glow', 0xfff0c8, 0, 1.18, 0.58, 0.05, 0.01, axis='z', n=12); k.hit(0, 0, 0, 0.6, 1.85, 0.72)
@prop
def reels(k): [k.cyl('metal', 0x8a8f94, 0.02 * i, i * 0.05, 0.01 * i, 0.2, 0.045, n=16) for i in range(5)]; k.hit(0, 0, 0, 0.38, 0.25, 0.38)

# ---------------- police ----------------
@prop
def bars(k, w=3.0, h=2.9, door=True):
    n = int(w / 0.14)
    [k.cyl('metal', 0x4c5258, -w / 2 + 0.07 + i * (w - 0.14) / n, 0, 0, 0.014, h, n=6, caps=False) for i in range(n + 1)]; [k.box('metal', 0x4c5258, 0, y, 0, w, 0.06, 0.03) for y in (0.0, 1.1, 2.1, h - 0.06)]
    if door: k.box('metal', 0x5c6268, 0.42, 0.95, 0.03, 0.12, 0.26, 0.05, 0.01)
    k.hit(0, 0, 0, w, h, 0.1)
@prop
def bunk(k): 
    for y in (0.4, 1.35): k.box('metal', 0x5c6268, 0, y, 0, 1.95, 0.05, 0.75); k.box('cloth', 0x8a8674, 0, y + 0.05, 0, 1.88, 0.1, 0.7, 0.03); k.box('cloth', 0xc8c2b0, -0.75, y + 0.15, 0, 0.32, 0.09, 0.5, 0.04)
    legs(k, 'metal', 0x5c6268, 1.98, 0.78, 1.75, 0.05); k.hit(0, 0, 0, 1.98, 1.55, 0.78)
@prop
def gunlocker(k):
    k.box('metal', 0x39424c, 0, 0, -0.24, 1.6, 2.1, 0.04); [k.box('metal', 0x39424c, x, 0, 0, 0.05, 2.1, 0.5) for x in (-0.8, 0.8)]; [k.box('metal', 0x39424c, 0, y, 0, 1.6, 0.05, 0.5) for y in (0, 0.35, 2.05)]; k.box('wood', WALNUT, 0, 1.2, -0.08, 1.5, 0.06, 0.12)
    for i in range(6):
        x = -0.62 + i * 0.25
        if i != 3: k.box('wood', 0x3a2618, x, 0.4, 0, 0.045, 0.34, 0.12, 0.01); k.box('metal', DARK, x, 0.72, -0.02, 0.04, 0.3, 0.07, 0.008); k.cyl('metal', BLACK, x, 1.0, -0.03, 0.014, 0.66, n=8)
    [k.box('paint', 0x5a5a34, -0.5 + i * 0.36, 0.05, 0.02, 0.3, 0.2, 0.3, 0.01) for i in range(4)]; k.hit(0, 0, 0, 1.65, 2.1, 0.52)
@prop
def lockers(k, n=5, col=0x5a6e7a, h=1.8):
    for i in range(n):
        x = (i - (n - 1) / 2) * 0.38; k.box('metal', col, x, 0.06, 0, 0.375, h - 0.06, 0.45, 0.006); k.box('metal', col, x, 0.1, 0.23, 0.34, h - 0.16, 0.02, 0.006); [k.box('metal', BLACK, x, h - 0.3 - j * 0.05, 0.242, 0.2, 0.015, 0.004) for j in range(4)]; k.box('metal', STEEL, x + 0.12, h * 0.52, 0.245, 0.03, 0.1, 0.02)
    k.hit(0, 0, 0, n * 0.38, h, 0.48)
@prop
def frontdesk(k, w=3.6, col=0x5a4230, top=0x3a2c22):
    k.box('wood', col, 0, 0, 0, w, 1.02, 0.6, 0.01); [k.box('wood', 0x6e5340, -w / 2 + (i + 0.5) * w / int(w), 0.15, 0.3, w / int(w) - 0.14, 0.72, 0.025, 0.012) for i in range(int(w))]; k.box('wood', top, 0, 1.02, 0.03, w + 0.08, 0.06, 0.76, 0.015); k.hit(0, 0, 0.03, w, 1.08, 0.76)
@prop
def corkboard(k, r='notice', w=1.6, h=1.2): k.picture(r, 0, 0, 0.03, w, h); k.box('wood', 0x4c3622, 0, -h / 2 - 0.02, 0.01, w + 0.05, h + 0.05, 0.03)

# ---------------- supermarket ----------------
@prop
def gondola(k, n=3, a='cans', b='boxes'):
    w = n * 1.25; k.box('metal', 0xb9b4a4, 0, 0, 0, w, 0.16, 0.9, 0.01); k.box('metal', 0xb9b4a4, 0, 0.16, 0, w, 1.55, 0.06)
    for s, fill in ((1, a), (-1, b)):
        with k.at(0, 0, 0, 0 if s > 0 else math.pi):
            for j in range(4):
                y = 0.16 + j * 0.39
                if j: k.box('metal', 0xc8c3b2, 0, y, 0.23, w, 0.03, 0.4)
                k.box('paint', RED, 0, y + 0.0, 0.44, w, 0.045, 0.012)
                for i in range(n):
                    if (i * 5 + j * 3 + s) % 7 < 5: k.picture(fill, (i - (n - 1) / 2) * 1.25, y + 0.03 + 0.155, 0.33 - 0.08 * ((i + j) % 2), 1.2, 0.31)
    k.hit(0, 0, 0, w, 1.71, 0.92)
@prop
def checkout(k):
    k.box('metal', 0x9a958a, 0, 0, 0, 0.8, 0.86, 2.4, 0.02); k.box('gloss', BLACK, -0.05, 0.86, 0.45, 0.5, 0.02, 1.3); k.box('metal', STEEL, 0, 0.86, 0, 0.84, 0.05, 2.44, 0.01); k.box('gloss', BLACK, -0.05, 0.915, 0.45, 0.5, 0.006, 1.3); into(k, register(), 0.1, 0.91, -0.45, -math.pi / 2, False); k.box('metal', STEEL, 0.36, 0.9, 1.0, 0.04, 0.9, 0.04); k.box('glow', 0xffd25a, 0.36, 1.8, 1.0, 0.24, 0.2, 0.1); k.hit(0, 0, 0, 0.84, 0.92, 2.44)
@prop
def freezer(k, w=2.4): 
    k.box('gloss', WHITE, 0, 0, 0, w, 0.85, 0.95, 0.04); k.box('paint', 0x2c5a78, 0, 0.3, 0.478, w, 0.16, 0.008); k.box('gloss', 0x5c6a70, 0, 0.8, 0, w - 0.16, 0.06, 0.78); k.box('glass', 0xffffff, 0, 0.86, 0, w - 0.1, 0.02, 0.82); [k.box('paint', R.choice((0x2f6a8a, 0xb3322a, 0xd8d2c0, 0x4a7a3a)), -w / 2 + 0.25 + i * 0.24, 0.8, R.uniform(-0.2, 0.2), 0.2, 0.05, 0.3, ry=R.uniform(-0.3, 0.3)) for i in range(int(w / 0.27))]; k.hit(0, 0, 0, w, 0.88, 0.96)
@prop
def coldwall(k, w=2.5):
    k.box('gloss', WHITE, 0, 0, -0.32, w, 2.1, 0.1); [k.box('gloss', WHITE, s * (w / 2 - 0.03), 0, 0, 0.06, 2.1, 0.75, 0.01) for s in (-1, 1)]; k.box('gloss', WHITE, 0, 0, 0.05, w, 0.35, 0.8, 0.02); k.box('gloss', WHITE, 0, 1.9, 0, w, 0.22, 0.75, 0.02); k.box('glow', 0xdff2f4, 0, 1.87, 0.2, w - 0.2, 0.02, 0.06)
    for j in range(4): y = 0.36 + j * 0.38; k.box('metal', STEEL, 0, y, -0.02, w - 0.1, 0.02, 0.5); k.picture(('boxes', 'cans', 'meds', 'boxes')[j], 0, y + 0.18, 0.05, w - 0.14, 0.3)
    k.hit(0, 0, 0, w, 2.12, 0.8)
@prop
def fruitbin(k):
    k.box('wood', PINE, 0, 0, 0, 1.5, 0.55, 0.95, 0.01); [k.box('wood', 0x9c7646, 0, 0.55, z, 1.5, 0.16, 0.04) for z in (-0.46, 0.46)]; [k.box('wood', 0x9c7646, x, 0.55, 0, 0.04, 0.16, 0.95) for x in (-0.73, 0, 0.73)]
    for i in range(46): x = R.uniform(-0.66, 0.66); k.ball('paint', (0x8a2a1c, 0x9a7a24)[x > 0] if R.random() > 0.3 else 0x3a2a18, x, 0.56 + R.random() * 0.1, R.uniform(-0.38, 0.38), 0.055, n=6, m=4)
    k.hit(0, 0, 0, 1.5, 0.71, 0.96)
@prop
def cart(k): 
    c = 0x9aa0a4; [k.tube('metal', c, [(-0.25, y, -0.4), (0.25, y, -0.4), (0.22, y, 0.45), (-0.22, y, 0.45), (-0.25, y, -0.4)], 0.01, 4) for y in (0.5, 0.65, 0.8, 0.95)]; [k.tube('metal', c, [(x * 0.25, 0.5, z), (x * 0.25, 0.95, z)], 0.007, 4) for x in (-1, 1) for z in (-0.4, -0.2, 0, 0.2, 0.42)]; [k.tube('metal', c, [(x, 0.5, -0.4), (x, 0.5, 0.45)], 0.006, 4) for x in (-0.15, -0.05, 0.05, 0.15)]; [k.tube('metal', c, [(x, 0.95, -0.4), (x, 0.12, -0.38), (x, 0.15, 0.42)], 0.013, 4) for x in (-0.24, 0.24)]; k.tube('gloss', RED, [(-0.27, 1.0, -0.46), (0.27, 1.0, -0.46)], 0.02, 6); [k.cyl('paint', BLACK, x, 0.06, z, 0.06, 0.03, axis='x', n=8) for x in (-0.22, 0.22) for z in (-0.36, 0.4)]; k.hit(0, 0, 0, 0.52, 0.98, 0.92)
@prop
def rack(k, w=2.6, h=2.8):
    [k.box('metal', 0x2f4f7a, x, 0, z, 0.08, h, 0.08) for x in (-w / 2 + 0.04, w / 2 - 0.04) for z in (-0.45, 0.45)]
    for j in range(3):
        y = 0.12 + j * 1.0; [k.box('metal', 0xc8642a, 0, y, z, w, 0.1, 0.05) for z in (-0.45, 0.45)]; k.box('wood', PINE, 0, y + 0.1, 0, w - 0.1, 0.03, 0.92)
        for i in range(3):
            if (i + j * 2) % 5 != 3: k.box('paint', (0xa07c50, 0x94703f, 0xb7a888)[(i + j) % 3], (i - 1) * 0.8, y + 0.13, 0.02, 0.68, 0.45 + 0.2 * ((i + j) % 2), 0.7, 0.012, ry=0.05 * (i - 1))
    k.hit(0, 0, 0, w, h, 1.0)

# ---------------- clinic ----------------
@prop
def gurney(k, blood=False):
    k.box('metal', STEEL, 0, 0.62, 0, 0.62, 0.05, 1.9); k.box('cloth', 0xd6dcd8, 0, 0.67, 0, 0.6, 0.1, 1.86, 0.04); k.box('cloth', 0xe9ebe6, 0, 0.77, -0.7, 0.42, 0.08, 0.3, 0.03); [k.tube('metal', STEEL, [(x, 0.62, -0.7), (x, 0.12, 0.6)], 0.015, 5) for x in (-0.25, 0.25)]; [k.tube('metal', STEEL, [(x, 0.62, 0.7), (x, 0.12, -0.6)], 0.015, 5) for x in (-0.25, 0.25)]; [k.cyl('paint', BLACK, x, 0.06, z, 0.06, 0.03, axis='x', n=10) for x in (-0.26, 0.26) for z in (-0.65, 0.65)]; [k.tube('metal', STEEL, [(x, 0.68, -0.4), (x, 0.92, -0.35), (x, 0.92, 0.35), (x, 0.68, 0.4)], 0.012, 5) for x in (-0.32, 0.32)]
    if blood: k.picture('pool1', 0.02, 0.775, 0.2, 0.5, 0.7, rx=-math.pi / 2, mat='decal')
    k.hit(0, 0, 0, 0.66, 0.78, 1.92)
@prop
def curtain(k, w=2.2, col=0x8fb0a8): 
    k.tube('metal', STEEL, [(-w / 2, 2.15, 0), (w / 2, 2.15, 0)], 0.014, 5); n = int(w * 7); v = []
    for i in range(n + 1): x = -w / 2 + w * i / n; z = 0.05 * math.sin(i * 2.1); v += [(x, 0.3, z), (x, 2.13, z * 0.7)]
    k.sheet(v, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)], 'cloth', col, True); k.hit(0, 0, 0, w, 2.1, 0.14)
@prop
def drip(k): [k.tube('metal', STEEL, [(0, 0.08, 0), (0.26 * math.cos(a), 0.05, 0.26 * math.sin(a))], 0.012, 4) for a in (0, 1.26, 2.5, 3.8, 5)]; k.cyl('metal', STEEL, 0, 0.05, 0, 0.012, 1.85, n=6); k.tube('metal', STEEL, [(-0.14, 1.84, 0), (0.14, 1.84, 0)], 0.01, 4); k.box('gloss', 0xc8d8d4, 0.12, 1.52, 0, 0.13, 0.26, 0.04, 0.015); k.tube('gloss', 0xd8d8d0, [(0.12, 1.52, 0), (0.2, 1.1, 0.05), (0.1, 0.8, 0.1)], 0.005, 4); k.hit(0, 0, 0, 0.24, 1.9, 0.16)
@prop
def monitor(k): k.box('metal', 0x9aa4a4, 0, 0, 0, 0.5, 0.06, 0.45, 0.01); k.box('metal', 0x9aa4a4, 0, 0.06, 0, 0.42, 0.75, 0.36, 0.015); k.box('paint', 0xc9ccc2, 0, 0.85, 0, 0.42, 0.34, 0.32, 0.02); k.box('gloss', 0x0c2016, 0, 0.9, 0.162, 0.33, 0.22, 0.01); k.tube('glow', 0x58e08a, [(-0.15, 1.0, 0.17), (-0.05, 1.0, 0.17), (-0.02, 1.08, 0.17), (0.02, 0.94, 0.17), (0.05, 1.0, 0.17), (0.15, 1.0, 0.17)], 0.004, 3); k.hit(0, 0, 0, 0.48, 1.2, 0.42)
@prop
def optable(k):
    k.box('metal', STEEL, 0, 0, 0, 0.5, 0.08, 0.7, 0.02); k.box('metal', STEEL, 0, 0.08, 0, 0.26, 0.7, 0.34, 0.03); k.box('metal', STEEL, 0, 0.78, 0, 0.62, 0.05, 2.0, 0.01); k.box('gloss', 0x2f4a48, 0, 0.83, 0, 0.58, 0.08, 1.95, 0.03); k.picture('pool2', 0, 0.915, 0.1, 0.56, 1.1, rx=-math.pi / 2, mat='decal'); k.hit(0, 0, 0, 0.64, 0.92, 2.0)
@prop
def oplamp(k): k.tube('metal', STEEL, [(0, 0, 0), (0, -0.5, 0), (0.3, -0.75, 0)], 0.03, 8); k.lathe('gloss', WHITE, 0.3, -0.95, 0, [(0.38, 0), (0.34, 0.09), (0.12, 0.2)], 20, False); [k.cyl('glow', 0xfff6dc, 0.3 + 0.2 * math.cos(a), -0.955, 0.2 * math.sin(a), 0.07, 0.01, n=10) for a in (0, 1.26, 2.5, 3.8, 5)]
@prop
def trolley(k): [k.box('metal', STEEL, 0, y, 0, 0.75, 0.03, 0.45, 0.008) for y in (0.25, 0.82)]; legs(k, 'metal', STEEL, 0.75, 0.45, 0.85, 0.025); [k.box('metal', 0xb4babc, -0.25 + i * 0.1, 0.852, 0.02 * (i % 3), 0.015, 0.008, 0.2, ry=0.1 * i) for i in range(5)]; k.cyl('metal', STEEL, 0.25, 0.85, -0.08, 0.1, 0.05, 0.12, 12); k.hit(0, 0, 0, 0.75, 0.86, 0.45)
@prop
def medcabinet(k, w=1.0): shelf_into(k, w)
def shelf_into(k, w):
    k.box('gloss', WHITE, 0, 0, -0.17, w, 2.0, 0.04); [k.box('gloss', WHITE, s * (w / 2 - 0.02), 0, 0, 0.04, 2.0, 0.38) for s in (-1, 1)]; k.box('gloss', WHITE, 0, 0, 0, w, 0.7, 0.38, 0.01); k.box('gloss', WHITE, 0, 1.96, 0, w, 0.05, 0.4)
    for j in range(3): y = 0.72 + j * 0.42; k.box('gloss', WHITE, 0, y, 0, w - 0.06, 0.02, 0.34); k.picture('meds', 0, y + 0.18, 0.05, w - 0.1, 0.31)
    k.box('glass', 0xffffff, 0, 0.72, 0.19, w - 0.04, 1.24, 0.012); k.hit(0, 0, 0, w, 2.0, 0.4)
@prop
def wheelchair(k): 
    [k.tube('paint', BLACK, [(s * 0.29, 0.3 + 0.29 * math.sin(a), -0.05 + 0.29 * math.cos(a)) for a in [i * 6.2832 / 16 for i in range(17)]], 0.018, 5) for s in (-1, 1)]; k.box('gloss', 0x24405a, 0, 0.45, 0, 0.44, 0.05, 0.42, 0.015); k.box('gloss', 0x24405a, 0, 0.5, -0.22, 0.44, 0.42, 0.04, 0.015); [k.tube('metal', STEEL, [(s * 0.24, 0.1, 0.35), (s * 0.24, 0.45, 0.2), (s * 0.24, 0.68, 0.18), (s * 0.24, 0.68, -0.2), (s * 0.24, 1.0, -0.24), (s * 0.24, 1.0, -0.36)], 0.013, 5) for s in (-1, 1)]; [k.box('metal', STEEL, s * 0.13, 0.08, 0.42, 0.18, 0.015, 0.14) for s in (-1, 1)]; k.hit(0, 0, 0, 0.62, 0.92, 0.72)
@prop
def lightbox(k): k.box('metal', WHITE, 0, -0.42, 0, 1.0, 0.84, 0.08, 0.01); [k.picture('xray', x, 0, 0.045, 0.44, 0.7) for x in (-0.24, 0.24)]
@prop
def waitseats(k, n=4, col=0x3f6a74): [(k.box('gloss', col, (i - (n - 1) / 2) * 0.58, 0.42, 0, 0.5, 0.05, 0.45, 0.02), k.box('gloss', col, (i - (n - 1) / 2) * 0.58, 0.5, -0.22, 0.5, 0.4, 0.04, 0.02)) for i in range(n)]; k.box('metal', DARK, 0, 0.36, 0, n * 0.58, 0.05, 0.06); [k.box('metal', DARK, x, 0, 0, 0.05, 0.38, 0.4) for x in (-n * 0.26, n * 0.26)]; k.hit(0, 0, 0, n * 0.58, 0.48, 0.46); k.hit(0, 0, -0.22, n * 0.58, 0.9, 0.08)

# ---------------- school ----------------
@prop
def pupildesk(k): k.box('wood', PINE, 0, 0.68, 0, 0.62, 0.03, 0.46, 0.01); k.box('metal', 0x4a5a64, 0, 0.54, 0, 0.56, 0.14, 0.4); [k.tube('metal', DARK, [(x, 0, -0.2), (x, 0.55, -0.14), (x, 0.55, 0.14), (x, 0, 0.2)], 0.014, 5) for x in (-0.26, 0.26)]; k.box('wood', PINE, 0, 0.42, -0.55, 0.38, 0.03, 0.36, 0.01); k.box('wood', PINE, 0, 0.62, -0.74, 0.38, 0.22, 0.02, 0.008); [k.tube('metal', DARK, [(x, 0, -0.42), (x, 0.42, -0.45), (x, 0.42, -0.72), (x, 0.84, -0.75)], 0.012, 5) for x in (-0.17, 0.17)]; [k.tube('metal', DARK, [(x, 0.42, -0.68), (x, 0, -0.74)], 0.012, 5) for x in (-0.17, 0.17)]; k.hit(0, 0, 0, 0.62, 0.71, 0.46); k.hit(0, 0, -0.57, 0.4, 0.84, 0.4)
@prop
def globe(k): k.cyl('wood', WALNUT, 0, 0, 0, 0.12, 0.03, n=14); k.tube('metal', 0xa08a4a, [(0.2 * math.sin(a), 0.24 - 0.2 * math.cos(a), 0) for a in [i * 0.35 for i in range(10)]], 0.008, 4); k.ball('gloss', 0x3a6a86, 0, 0.24, 0, 0.17, n=14, m=8)
@prop
def hoop(k): k.box('paint', WHITE, 0, 2.9, 0, 1.7, 1.05, 0.05, 0.01); [k.box('paint', RED, x, 3.0, 0.03, 0.05, 0.45, 0.01) for x in (-0.3, 0.3)]; [k.box('paint', RED, 0, y, 0.03, 0.65, 0.05, 0.01) for y in (3.0, 3.42)]; k.tube('metal', 0xc85a1a, [(0.23 * math.cos(a), 3.02, 0.28 + 0.23 * math.sin(a)) for a in [i * 6.2832 / 16 for i in range(17)]], 0.014, 5); [k.tube('paint', WHITE, [(0.23 * math.cos(a), 3.0, 0.28 + 0.23 * math.sin(a)), (0.13 * math.cos(a + 0.3), 2.62, 0.28 + 0.13 * math.sin(a + 0.3))], 0.006, 3) for a in [i * 0.52 for i in range(12)]]; [k.tube('metal', DARK, [(x, 3.6, 0), (x, 3.9, -0.5)], 0.03, 5) for x in (-0.5, 0.5)]
@prop
def bleachers(k, w=6.0): 
    for i in range(3): k.box('wood', PINE, 0, 0.36 + i * 0.4, -i * 0.62, w, 0.05, 0.61, 0.012); k.box('metal', 0x4a525a, 0, i * 0.4, -i * 0.62 - 0.05, w - 0.1, 0.36, 0.2); k.hit(0, 0, -i * 0.62, w, 0.41 + i * 0.4, 0.62)
@prop
def ball(k): k.ball('paint', 0xa85a24, 0, 0.12, 0, 0.12, n=12, m=8)
@prop
def trophies(k): 
    shelf_glass = 1.8; k.box('wood', WALNUT, 0, 0, 0, shelf_glass, 0.5, 0.45, 0.01); k.box('wood', WALNUT, 0, 0.5, -0.2, shelf_glass, 1.5, 0.04); [k.box('wood', WALNUT, x, 0.5, 0, 0.05, 1.5, 0.45) for x in (-0.87, 0.87)]; k.box('wood', WALNUT, 0, 2.0, 0, shelf_glass + 0.06, 0.06, 0.48)
    for y in (0.5, 1.2):
        if y > 0.6: k.box('glass', 0xffffff, 0, y, 0, 1.7, 0.015, 0.4)
        [(k.lathe('metal', 0xc9a03a, x, y + 0.02, 0, [(0.07, 0), (0.07, 0.05), (0.02, 0.08), (0.02, 0.15), (0.08, 0.22), (0.1, 0.36)], 12), k.tube('metal', 0xc9a03a, [(x - 0.1, y + 0.35, 0), (x - 0.15, y + 0.28, 0), (x - 0.07, y + 0.2, 0)], 0.008, 4)) for x in (-0.6, -0.2, 0.25, 0.62)]
    k.box('glass', 0xffffff, 0, 0.5, 0.21, 1.72, 1.5, 0.012); k.hit(0, 0, 0, 1.86, 2.05, 0.46)

# ---------------- garage ----------------
@prop
def tyres(k, n=4): [k.lathe('paint', 0x1a1a1b, 0.02 * (i % 2), i * 0.2, 0.015 * (i % 3), [(0.17, 0.02), (0.3, 0), (0.33, 0.05), (0.33, 0.15), (0.3, 0.2), (0.17, 0.18), (0.17, 0.02)], 18, False) for i in range(n)]; k.hit(0, 0, 0, 0.62, n * 0.2, 0.62)
@prop
def toolchest(k): k.box('gloss', RED, 0, 0.12, 0, 0.75, 0.95, 0.48, 0.015); [(k.box('gloss', 0xb03026, 0, 0.18 + j * 0.17, 0.24, 0.69, 0.145, 0.02, 0.006), k.box('metal', STEEL, 0, 0.29 + j * 0.17, 0.262, 0.6, 0.018, 0.018)) for j in range(5)]; k.box('metal', DARK, 0, 1.07, 0, 0.76, 0.02, 0.49); [k.cyl('paint', BLACK, x, 0.06, z, 0.06, 0.04, axis='x', n=8) for x in (-0.3, 0.3) for z in (-0.17, 0.17)]; k.hit(0, 0, 0, 0.75, 1.09, 0.5)
@prop
def workbench(k, w=2.4):
    k.box('wood', 0x7a5a36, 0, 0.84, 0, w, 0.08, 0.7, 0.012); legs(k, 'wood', 0x6a4c2e, w, 0.7, 0.84, 0.09); k.box('wood', 0x6a4c2e, 0, 0.22, 0, w - 0.1, 0.04, 0.6); k.box('wood', 0x8a6a42, 0, 1.0, -0.33, w, 0.95, 0.03)
    k.box('metal', 0x3a5a7a, w / 2 - 0.35, 0.92, 0.2, 0.16, 0.16, 0.26, 0.02); k.box('metal', STEEL, w / 2 - 0.35, 1.02, 0.36, 0.2, 0.09, 0.05, 0.01)
    [k.box('metal', c, -w / 2 + 0.2 + i * 0.22, 1.2 + 0.1 * (i % 3), -0.305, 0.035, 0.36 - 0.06 * (i % 3), 0.015) for i, c in enumerate((STEEL, 0x8a2a20, STEEL, 0xc9a02a, STEEL, DARK, STEEL, 0x2f5a7a))]; k.cyl('metal', 0x8a7a2a, -0.6, 0.92, 0, 0.08, 0.16, n=10); k.box('metal', RED, -0.1, 0.92, 0.05, 0.42, 0.16, 0.2, 0.02); k.hit(0, 0, 0, w, 0.93, 0.7)
@prop
def carlift(k): 
    for x in (-1.45, 1.45): k.box('metal', 0xb8902a, x, 0, 0, 0.3, 3.0, 0.34, 0.02); k.box('metal', DARK, x, 0, 0, 0.6, 0.05, 0.8); k.hit(x, 0, 0, 0.32, 3.0, 0.36); s = -1 if x > 0 else 1; [k.box('metal', DARK, x + s * 0.5, 1.76, z, 0.95, 0.1, 0.12, ry=s * z * 0.6) for z in (-0.5, 0.5)]
@prop
def hoist(k): k.tube('metal', 0xc8641e, [(0, 0.1, -0.5), (0, 1.8, -0.5), (0, 2.1, 0.5)], 0.05, 8); [k.box('metal', 0xc8641e, x, 0.06, 0, 0.08, 0.08, 1.4) for x in (-0.4, 0.4)]; k.box('metal', 0xc8641e, 0, 0.06, -0.5, 0.88, 0.08, 0.1); k.tube('metal', DARK, [(0, 2.05, 0.45), (0, 1.3, 0.45)], 0.012, 4); engine_into(k, 0, 0.75, 0.45); k.hit(0, 0, -0.5, 0.88, 1.9, 0.14); k.hit(0, 0.5, 0.45, 0.6, 0.85, 0.65)
def engine_into(k, x, y, z):
    with k.at(x, y, z): k.box('metal', 0x5a5e60, 0, 0, 0, 0.42, 0.34, 0.6, 0.02); [k.box('metal', 0x7a2a20, s * 0.17, 0.3, 0, 0.16, 0.14, 0.56, 0.02, ry=0) for s in (-1, 1)]; k.cyl('metal', DARK, 0, 0.44, 0, 0.13, 0.08, n=14); k.cyl('metal', STEEL, 0, 0.17, 0.33, 0.12, 0.05, axis='z', n=14)
@prop
def vending(k, col=0xa3241c, w=0.95): k.box('gloss', col, 0, 0.04, 0, w, 1.8, 0.8, 0.03); k.picture('cans', -0.1, 1.45, 0.406, w - 0.34, 0.3); k.picture('cans', -0.1, 1.05, 0.406, w - 0.34, 0.3); k.box('glow', 0xf3e6c0, -0.1, 1.64, 0.4, w - 0.32, 0.12, 0.012); k.box('gloss', BLACK, 0, 0.25, 0.4, 0.6, 0.22, 0.015); k.box('metal', STEEL, w / 2 - 0.13, 0.95, 0.4, 0.14, 0.4, 0.02, 0.005); k.hit(0, 0, 0, w, 1.84, 0.82)
@prop
def pump(k): k.box('concrete', 0xbab4a8, 0, 0, 0, 1.0, 0.14, 0.7, 0.02); k.box('gloss', 0xb03026, 0, 0.14, 0, 0.66, 1.3, 0.46, 0.03); k.box('gloss', WHITE, 0, 1.44, 0, 0.7, 0.34, 0.5, 0.03); [(k.box('gloss', BLACK, 0, 1.0, s * 0.235, 0.46, 0.3, 0.01), k.box('gloss', WHITE, 0, 1.12, s * 0.243, 0.4, 0.08, 0.004)) for s in (-1, 1)]; k.tube('paint', BLACK, [(0.34, 1.1, 0), (0.55, 0.9, 0.05), (0.52, 0.45, 0.08), (0.4, 0.62, 0.1), (0.37, 0.85, 0.05)], 0.02, 6); k.box('metal', STEEL, 0.37, 0.85, 0.05, 0.06, 0.22, 0.08, 0.01); k.hit(0, 0, 0, 1.0, 0.14, 0.7); k.hit(0, 0, 0, 0.72, 1.78, 0.5)

# ---------------- church ----------------
@prop
def pew(k, w=3.4): k.box('wood', WALNUT, 0, 0.42, 0.02, w, 0.05, 0.42, 0.012); k.box('wood', WALNUT, 0, 0.47, -0.2, w, 0.5, 0.05, 0.012); k.box('wood', WALNUT, 0, 0.95, -0.2, w, 0.05, 0.1, 0.012); [k.box('wood', 0x432b1c, x, 0, -0.02, 0.06, 0.95 if abs(x) > 1 else 0.42, 0.5, 0.015) for x in (-w / 2, 0, w / 2)]; k.box('wood', WALNUT, 0, 0.62, -0.29, w - 0.1, 0.1, 0.12); k.hit(0, 0, 0, w + 0.06, 0.48, 0.5); k.hit(0, 0, -0.22, w + 0.06, 1.0, 0.16); [k.hit(x, 0, -0.02, 0.07, 0.95, 0.5) for x in (-w / 2, w / 2)]
@prop
def altar(k): 
    k.box('concrete', 0xc4bcaa, 0, 0, 0, 2.2, 0.95, 0.85, 0.03); k.box('concrete', 0xd2cab8, 0, 0.95, 0, 2.4, 0.09, 1.0, 0.02); k.box('cloth', 0xd9d2c0, 0, 1.042, 0, 0.7, 0.012, 1.02); [k.box('cloth', 0xd9d2c0, 0, 0.5, s * 0.507, 0.7, 0.55, 0.012) for s in (-1, 1)]; [candle_into(k, x, 1.04, -0.15) for x in (-0.95, -0.75, 0.75, 0.95)]; k.box('paint', 0x5a1a16, 0.1, 1.055, 0.1, 0.36, 0.06, 0.26, 0.01, ry=0.15); k.hit(0, 0, 0, 2.3, 1.04, 0.95)
def candle_into(k, x, y, z, h=0.24): k.cyl('metal', 0xb08a3a, x, y, z, 0.045, 0.06, n=10); k.cyl('paint', 0xe9e2cc, x, y + 0.06, z, 0.028, h, n=8); k.ball('glow', 0xffc25a, x, y + h + 0.1, z, 0.02, 2.2, 6, 5)
@prop
def candles(k): k.cyl('metal', DARK, 0, 0, 0, 0.25, 0.04, 0.2, 12); k.cyl('metal', DARK, 0, 0.04, 0, 0.025, 1.0, n=8); k.tube('metal', DARK, [(-0.35, 1.1, 0), (0, 1.02, 0), (0.35, 1.1, 0)], 0.018, 5); [candle_into(k, x, 1.06, 0) for x in (-0.33, 0, 0.33)]; k.hit(0, 0, 0, 0.3, 1.1, 0.3)
@prop
def cross(k, h=2.6): k.box('wood', 0x3a261a, 0, 0, 0, 0.2, h, 0.12, 0.02); k.box('wood', 0x3a261a, 0, h * 0.64, 0, h * 0.56, 0.2, 0.12, 0.02)
@prop
def pulpit(k): k.box('wood', WALNUT, 0, 0, 0, 0.85, 1.05, 0.7, 0.03); k.box('wood', 0x5c3e2a, 0, 0.15, 0.35, 0.6, 0.7, 0.03, 0.02); k.box('wood', 0x3a261a, 0, 1.05, 0, 0.95, 0.06, 0.8, 0.02); k.box('paint', 0xd9d2c0, 0, 1.16, 0, 0.5, 0.04, 0.36, 0.01); k.box('wood', WALNUT, 0, 1.1, 0, 0.56, 0.05, 0.42, 0.01); k.hit(0, 0, 0, 0.9, 1.15, 0.76)
@prop
def organ(k): 
    k.box('wood', WALNUT, 0, 0, 0, 2.8, 1.1, 0.9, 0.02); k.box('wood', 0x3a261a, 0, 0.72, 0.6, 1.5, 0.08, 0.35, 0.01); k.box('gloss', WHITE, 0, 0.8, 0.62, 1.3, 0.02, 0.2); [k.box('gloss', BLACK, -0.62 + i * 0.05, 0.82, 0.57, 0.02, 0.012, 0.1) for i in range(26) if i % 7 not in (2, 6)]; k.box('wood', 0x3a261a, 0, 0, 1.1, 1.0, 0.5, 0.3, 0.02)
    for i in range(17): h = 1.2 + 1.3 * abs(math.cos(i * math.pi / 8)); x = -1.28 + i * 0.16; k.cyl('metal', 0xb8a878, x, 1.1, -0.1, 0.062, h, n=10)
    k.hit(0, 0, 0, 2.8, 1.1, 0.9); k.hit(0, 1.1, -0.22, 2.75, 2.4, 0.46); k.hit(0, 0, 0.6, 1.5, 0.82, 0.35); k.hit(0, 0, 1.1, 1.0, 0.5, 0.3)
@prop
def confessional(k): k.box('wood', WALNUT, 0, 0, -0.45, 2.1, 2.3, 0.06); [k.box('wood', WALNUT, x, 0, 0, 0.07, 2.3, 0.95, 0.01) for x in (-1.02, -0.34, 0.34, 1.02)]; k.box('wood', 0x3a261a, 0, 2.3, 0, 2.25, 0.14, 1.1, 0.03); [k.box('cloth', 0x5a1a20, x, 0.1, 0.42, 0.58, 2.1, 0.06, 0.02) for x in (-0.68, 0.68)]; k.box('wood', 0x5c3e2a, 0, 0, 0.44, 0.62, 2.2, 0.05, 0.015); k.hit(0, 0, 0, 2.1, 2.4, 1.0)
@prop
def coffin(k, open=False): 
    o = [(0.32, -1.0), (0.42, -0.45), (0.28, 1.0), (-0.28, 1.0), (-0.42, -0.45), (-0.32, -1.0)]
    v = [(x, 0, z) for x, z in o] + [(x * 1.05, 0.45, z * 1.02) for x, z in o]; k.add(v, [(0, 5, 4, 3, 2, 1)][::1] + [tuple(range(6, 12))[::1]] + [(i, (i + 1) % 6, (i + 1) % 6 + 6, i + 6) for i in range(6)], 'wood', 0x5a3a22); k.hit(0, 0, 0, 0.78, 0.5, 2.05)
@prop
def bell(k): k.lathe('metal', 0x9a7a3a, 0, 0, 0, [(0.62, 0), (0.56, 0.12), (0.4, 0.4), (0.33, 0.8), (0.24, 0.98), (0.05, 1.05)], 20, False); k.lathe('metal', 0x5a4622, 0, 0.01, 0, [(0.05, 1.0), (0.22, 0.95), (0.3, 0.8), (0.37, 0.4), (0.58, 0.0)], 20, False); k.ball('metal', DARK, 0, 0.05, 0, 0.1); k.box('wood', WALNUT, 0, 1.05, 0, 1.9, 0.22, 0.24, 0.02)

# ---------------- barn and farm ----------------
@prop
def bale(k, round=False):
    if round: k.cyl('cloth', 0xb8964e, 0, 0.7, 0, 0.7, 1.2, n=22, axis='x', hit=True); [k.tube('paint', 0x8a6c34, [(x, 0.7 + 0.71 * math.cos(a), 0.71 * math.sin(a)) for a in [i * 6.2832 / 20 for i in range(21)]], 0.012, 3) for x in (-0.35, 0, 0.35)]
    else: k.box('cloth', 0xb8964e, 0, 0, 0, 1.1, 0.48, 0.52, 0.05); [k.box('paint', 0x7a5c2c, x, -0.003, 0, 0.02, 0.488, 0.528) for x in (-0.28, 0.28)]; k.hit(0, 0, 0, 1.1, 0.48, 0.52)
@prop
def stall(k, w=3.0): [k.box('planks', 0xffffff, 0, 0.12 + i * 0.26, 0, w, 0.22, 0.05) for i in range(5)]; [k.box('wood', 0x5e4428, x, 0, 0, 0.14, 1.55, 0.14, 0.01) for x in (-w / 2, 0, w / 2)]; k.hit(0, 0, 0, w, 1.45, 0.14)
@prop
def trough(k): k.box('planks', 0xffffff, 0, 0.15, 0, 1.8, 0.35, 0.5); k.box('paint', 0x2a3026, 0, 0.45, 0, 1.68, 0.052, 0.38); [k.box('wood', 0x5e4428, x, 0, 0, 0.1, 0.5, 0.56) for x in (-0.8, 0.8)]; k.hit(0, 0, 0, 1.8, 0.51, 0.52)
@prop
def sacks(k): [k.box('cloth', c, x, y, z, 0.75, 0.22, 0.45, 0.08, ry=r) for c, x, y, z, r in ((0xb7a077, 0, 0, 0, 0), (0xa8906a, 0.1, 0.2, 0.02, 0.2), (0xb7a077, -0.02, 0.4, 0, -0.1), (0xa8906a, 0.8, 0, 0.1, 0.5))]; k.hit(0, 0, 0, 0.8, 0.62, 0.48); k.hit(0.8, 0, 0.1, 0.72, 0.22, 0.42, 0.5)
@prop
def pitchfork(k): k.tube('wood', PINE, [(0, 0, 0.25), (0, 1.5, 0)], 0.016, 6); [k.tube('metal', DARK, [(x * 0.3, 1.5, 0), (x, 1.58, -0.01), (x, 1.85, -0.05)], 0.008, 4) for x in (-0.1, -0.03, 0.03, 0.1)]; k.hit(0, 0, 0.08, 0.2, 1.85, 0.3)
@prop
def tractor(k):
    g, y = 0x9c2a1e, 0xc9a22a
    k.box('metal', g, 0, 0.85, 0.75, 0.62, 0.62, 1.5, 0.06); k.box('metal', DARK, 0, 0.62, 0.2, 0.4, 0.4, 2.4, 0.03); k.box('metal', 0x24282a, 0, 0.95, 1.5, 0.5, 0.45, 0.03); k.cyl('metal', DARK, 0.18, 1.45, 0.9, 0.035, 0.75, n=8); k.box('metal', g, 0, 0.8, -0.75, 1.0, 0.35, 1.0, 0.05); k.box('gloss', BLACK, 0, 1.15, -0.7, 0.5, 0.1, 0.45, 0.03); k.box('gloss', BLACK, 0, 1.2, -0.95, 0.5, 0.42, 0.08, 0.03); k.tube('metal', DARK, [(0, 1.2, -0.1), (0, 1.55, -0.32)], 0.025, 6); k.tube('paint', BLACK, [(0.2 * math.cos(a), 1.58 + 0.1 * math.sin(a), -0.34 + 0.18 * math.sin(a)) for a in [i * 6.2832 / 14 for i in range(15)]], 0.018, 5)
    for s in (-1, 1):
        k.lathe_wheel = None
        with k.at(s * 0.78, 0.78, -0.75, 0, 0, -math.pi / 2): k.lathe('paint', 0x18181a, 0, -0.18, 0, [(0.45, 0.02), (0.7, 0), (0.78, 0.06), (0.78, 0.3), (0.7, 0.36), (0.45, 0.34)], 24); k.cyl('metal', y, 0, -0.1, 0, 0.45, 0.2, n=16)
        with k.at(s * 0.55, 0.42, 1.35, 0, 0, -math.pi / 2): k.lathe('paint', 0x18181a, 0, -0.1, 0, [(0.24, 0.01), (0.38, 0), (0.42, 0.05), (0.42, 0.16), (0.38, 0.2), (0.24, 0.19)], 18); k.cyl('metal', y, 0, -0.05, 0, 0.24, 0.1, n=12)
        k.box('metal', g, s * 0.72, 1.55, -0.75, 0.4, 0.05, 1.1, 0.02)
    k.hit(0, 0, 0.75, 1.3, 1.48, 1.7); k.hit(0, 0, -0.75, 1.95, 1.62, 1.6)
@prop
def scarecrow(k): k.box('wood', 0x5e4428, 0, 0, 0, 0.09, 2.1, 0.09); k.box('wood', 0x5e4428, 0, 1.45, 0, 1.6, 0.07, 0.07); k.box('cloth', 0x5a4a5a, 0, 0.95, 0, 0.5, 0.65, 0.26, 0.08); [k.box('cloth', 0x5a4a5a, s * 0.45, 1.36, 0, 0.55, 0.2, 0.18, 0.06) for s in (-1, 1)]; k.ball('cloth', 0xb7a077, 0, 1.8, 0, 0.19, 1.1, 10, 7); k.lathe('cloth', 0x3a2c1e, 0, 1.9, 0, [(0.36, 0), (0.2, 0.05), (0.17, 0.2), (0.05, 0.26)], 14); [k.box('paint', BLACK, x, 1.8, 0.18, 0.04, 0.05, 0.02) for x in (-0.07, 0.07)]; k.hit(0, 0, 0, 0.45, 2.1, 0.25)

# ---------------- outdoors ----------------
@prop
def bench(k): [k.box('wood', 0x7a5a3a, 0, 0.44, -0.14 + i * 0.14, 1.7, 0.035, 0.11, 0.008) for i in range(3)]; [k.box('wood', 0x7a5a3a, 0, 0.6 + i * 0.15, -0.24 - i * 0.02, 1.7, 0.11, 0.03, 0.008) for i in range(3)]; [(k.box('metal', DARK, x, 0, 0, 0.05, 0.44, 0.4), k.box('metal', DARK, x, 0.44, -0.24, 0.05, 0.58, 0.05)) for x in (-0.7, 0.7)]; k.hit(0, 0, 0, 1.7, 0.48, 0.44); k.hit(0, 0, -0.25, 1.7, 1.02, 0.1)
@prop
def lamppost(k, on=True): 
    k.lathe('metal', 0x23282a, 0, 0, 0, [(0.2, 0), (0.2, 0.12), (0.11, 0.3), (0.06, 0.55), (0.05, 3.3), (0.09, 3.42)], 10); k.lathe('glow' if on else 'gloss', 0xffd08a if on else 0x6a6458, 0, 3.42, 0, [(0.09, 0), (0.16, 0.32)], 8); k.lathe('metal', 0x23282a, 0, 3.74, 0, [(0.22, 0), (0.05, 0.16), (0.02, 0.28)], 8); k.hit(0, 0, 0, 0.34, 3.5, 0.34)
@prop
def pole(k): k.cyl('bark', 0xb8a890, 0, 0, 0, 0.15, 8.0, 0.11, 10); k.box('wood', 0x4a3828, 0, 7.1, 0, 2.2, 0.14, 0.12); k.box('wood', 0x4a3828, 0, 6.5, 0, 1.6, 0.12, 0.1); [k.cyl('gloss', 0x8aa09a, x, 7.24, 0, 0.05, 0.13, 0.03, 8) for x in (-0.95, -0.45, 0.45, 0.95)]; k.cyl('metal', 0x6a7070, 0.32, 5.6, 0, 0.2, 0.7, n=12); k.hit(0, 0, 0, 0.28, 8.0, 0.28)
@prop
def hydrant(k): k.lathe('gloss', 0xa32a1e, 0, 0, 0, [(0.17, 0), (0.17, 0.06), (0.11, 0.08), (0.11, 0.5), (0.15, 0.52), (0.13, 0.6), (0.05, 0.7)], 12); k.cyl('gloss', 0xa32a1e, 0, 0.38, 0, 0.06, 0.4, axis='x', n=10); k.hit(0, 0, 0, 0.3, 0.7, 0.28)
@prop
def mailbox(k): k.box('metal', 0x24406a, 0, 0.3, 0, 0.5, 0.75, 0.48, 0.03); k.cyl('metal', 0x24406a, 0, 1.05, 0, 0.24, 0.5, axis='x', n=16); legs(k, 'metal', DARK, 0.48, 0.46, 0.3, 0.05); k.box('metal', DARK, 0, 1.0, 0.22, 0.36, 0.04, 0.04); k.hit(0, 0, 0, 0.5, 1.26, 0.48)
@prop
def phonebooth(k): [k.box('gloss', 0x9a2418, x, 0, z, 0.08, 2.3, 0.08) for x in (-0.42, 0.42) for z in (-0.42, 0.42)]; [k.box('glass', 0xffffff, x, 0.4, 0, 0.02, 1.6, 0.76) for x in (-0.42, 0.42)]; k.box('glass', 0xffffff, 0, 0.4, -0.42, 0.76, 1.6, 0.02); [k.box('gloss', 0x9a2418, x, 0, 0, 0.05, 0.4, 0.8) for x in (-0.42, 0.42)]; k.box('gloss', 0x9a2418, 0, 0, -0.42, 0.8, 0.4, 0.05); k.box('gloss', 0x9a2418, 0, 2.05, 0, 0.98, 0.3, 0.98, 0.04); k.box('glow', 0xf3e6c0, 0, 2.14, 0.49, 0.7, 0.13, 0.01); k.box('metal', DARK, 0, 1.0, -0.34, 0.26, 0.5, 0.14, 0.02); k.tube('paint', BLACK, [(0.1, 1.2, -0.27), (0.18, 0.7, -0.2), (0.12, 0.5, -0.15)], 0.01, 4); k.hit(0, 0, 0, 0.94, 2.3, 0.94)
@prop
def newsbox(k): k.box('metal', 0xb8861e, 0, 0.2, 0, 0.45, 0.8, 0.4, 0.02); legs(k, 'metal', DARK, 0.44, 0.38, 0.2, 0.04); k.picture('paper', 0, 0.72, 0.206, 0.28, 0.35); k.hit(0, 0, 0, 0.45, 1.0, 0.4)
@prop
def picnic(k): [k.box('wood', 0x7a5a3a, 0, 0.72, -0.32 + i * 0.16, 1.8, 0.04, 0.14, 0.008) for i in range(5)]; [k.box('wood', 0x7a5a3a, 0, 0.42, z, 1.8, 0.04, 0.26, 0.008) for z in (-0.75, 0.75)]; [(k.box('wood', 0x6a4c2e, x, 0.38, 0, 0.08, 0.08, 1.7), [k.tube('wood', 0x6a4c2e, [(x, 0, s * 0.62), (x, 0.72, s * 0.25)], 0.04, 4) for s in (-1, 1)]) for x in (-0.65, 0.65)]; k.hit(0, 0, 0, 1.8, 0.76, 0.8); [k.hit(0, 0, z, 1.8, 0.46, 0.27) for z in (-0.75, 0.75)]
@prop
def swings(k):
    [k.tube('metal', 0x3a6a86, [(s * 1.9, 0, z), (s * 1.8, 2.4, 0)], 0.04, 6) for s in (-1, 1) for z in (-0.8, 0.8)]; k.tube('metal', 0x3a6a86, [(-1.85, 2.4, 0), (1.85, 2.4, 0)], 0.045, 6)
    for x, a in ((-0.85, 0.22), (0.8, -0.1)): [k.tube('metal', STEEL, [(x + d, 2.38, 0), (x + d, 0.5, a)], 0.008, 4) for d in (-0.22, 0.22)]; k.box('paint', BLACK, x, 0.48, a, 0.5, 0.03, 0.2, 0.01)
    [k.hit(s * 1.86, 0, 0, 0.2, 2.4, 1.6) for s in (-1, 1)]
@prop
def slide(k):
    k.prism('metal', 0xb8902a, [(-0.9, 1.6), (-0.9, 1.5), (0.9, 0.22), (1.5, 0.16), (1.5, 0.26), (0.95, 0.32)], 0.5); [k.prism('metal', RED, [(-0.9, 1.75), (-0.9, 1.5), (0.9, 0.22), (1.5, 0.16), (1.5, 0.38), (0.95, 0.46)], 0.04, z=z) for z in (-0.27, 0.27)]; [k.box('metal', 0x3a6a86, -1.0, 0.2 + i * 0.24, 0, 0.12, 0.04, 0.5) for i in range(6)]; [k.box('metal', 0x3a6a86, -1.0, 0, z, 0.06, 2.1, 0.05) for z in (-0.27, 0.27)]; k.hit(-0.65, 0, 0, 0.85, 1.6, 0.58); k.hit(0.15, 0, 0, 0.75, 1.0, 0.58); k.hit(1.0, 0, 0, 1.0, 0.45, 0.58)
@prop
def roundabout(k): k.cyl('metal', 0x9a2a22, 0, 0.18, 0, 1.2, 0.06, n=24); k.cyl('metal', DARK, 0, 0, 0, 0.15, 0.95, n=10); [k.tube('metal', 0xc9a22a, [(0, 0.9, 0), (0.7 * math.cos(a), 0.9, 0.7 * math.sin(a)), (1.1 * math.cos(a), 0.24, 1.1 * math.sin(a))], 0.022, 5) for a in (0, 1.05, 2.1, 3.14, 4.2, 5.25)]; k.hit(0, 0, 0, 2.0, 0.26, 2.0); k.hit(0, 0, 0, 1.4, 0.9, 1.4)
@prop
def grave(k, i=0):
    c = (0x9a968a, 0x827e74, 0xa8a294)[i % 3]
    if i % 3 == 0: k.prism('rock', c + 0x505050, [(0.35, 0), (0.35, 0.65)] + [(0.35 * math.cos(a), 0.65 + 0.3 * math.sin(a)) for a in [math.pi * j / 8 for j in range(1, 8)]] + [(-0.35, 0.65), (-0.35, 0)], 0.14); k.hit(0, 0, 0, 0.7, 0.93, 0.16)
    elif i % 3 == 1: k.box('rock', 0xd0ccc0, 0, 0, 0, 0.5, 0.25, 0.3, 0.02); k.box('rock', 0xd0ccc0, 0, 0.25, 0, 0.14, 0.95, 0.12, 0.02); k.box('rock', 0xd0ccc0, 0, 0.75, 0, 0.55, 0.14, 0.12, 0.02); k.hit(0, 0, 0, 0.52, 1.2, 0.3)
    else: k.box('rock', 0xc8c4b8, 0, 0, 0, 0.75, 0.7, 0.16, 0.03); k.hit(0, 0, 0, 0.75, 0.7, 0.17)
    k.box('rock', 0xb8b4a8, 0, 0, 0, 0.95, 0.09, 0.34, 0.02)
@prop
def opengrave(k): k.box('paint', 0x0c0906, 0, 0.012, 0, 0.95, 0.004, 2.1); [k.box('earth', 0x9a7a5a, x, 0, 0, w, 0.09, 2.3, 0.04) for x, w in ((-0.62, 0.3),)]; k.ball('earth', 0x9a7a5a, 1.05, -0.04, 0, 0.75, 0.62, 12, 4, True); k.hit(1.05, 0, 0, 0.8, 0.4, 0.8)
@prop
def mausoleum(k):
    k.box('rock', 0xc8c4b8, 0, 0, 0, 4.2, 0.3, 5.0, 0.03); k.box('rock', 0xd6d2c6, 0, 0.3, -0.3, 3.6, 2.7, 4.0); k.box('metal', 0x2c3432, 0, 0.3, 1.71, 1.2, 2.1, 0.06); [k.cyl('rock', 0xe0dccf, x, 0.3, 2.05, 0.2, 2.7, 0.17, 12) for x in (-1.55, -0.85, 0.85, 1.55)]; k.box('rock', 0xc8c4b8, 0, 3.0, 0, 4.2, 0.3, 5.0, 0.03); k.prism('rock', 0xd6d2c6, [(2.1, 0), (0, 1.0), (-2.1, 0)], 4.9, y=3.3); k.hit(0, 0, 0, 4.2, 0.3, 5.0); k.hit(0, 0.3, -0.3, 3.6, 3.4, 4.0); [k.hit(x, 0, 2.05, 0.36, 3.0, 0.36) for x in (-1.55, -0.85, 0.85, 1.55)]; k.hit(0, 3.0, 0, 4.2, 1.2, 5.0)
@prop
def fence(k, w=3.0, kind='picket'):
    if kind == 'picket': [k.box('wood', 0xc9c2b0, -w / 2 + 0.08 + i * 0.16, 0.05, 0, 0.09, 0.95 + 0.04 * (i % 2), 0.02) for i in range(int(w / 0.16))]; [k.box('wood', 0xb9b2a0, 0, y, -0.03, w, 0.07, 0.035) for y in (0.25, 0.75)]; k.hit(0, 0, 0, w, 1.02, 0.12)
    elif kind == 'iron': [k.cyl('metal', 0x1c2022, -w / 2 + 0.07 + i * 0.14, 0, 0, 0.012, 1.45, 0.008, 5, caps=False) for i in range(int(w / 0.14))]; [k.box('metal', 0x1c2022, 0, y, 0, w, 0.03, 0.03) for y in (0.2, 1.2)]; k.box('brick', 0xffffff, -w / 2, 0, 0, 0.34, 1.5, 0.34); k.box('concrete', 0xffffff, -w / 2, 1.5, 0, 0.42, 0.08, 0.42); k.hit(0, 0, 0, w, 1.45, 0.14); k.hit(-w / 2, 0, 0, 0.36, 1.58, 0.36)
    elif kind == 'rail': [k.box('wood', 0x6e5640, 0, y, 0, w, 0.12, 0.05) for y in (0.35, 0.8)]; [k.box('wood', 0x5e4830, x, 0, 0, 0.12, 1.1, 0.12) for x in (-w / 2, w / 2)]; k.hit(0, 0, 0, w, 1.0, 0.14)
    else: 
        [k.cyl('metal', 0x7a8082, x, 0, 0, 0.035, 2.9, n=6) for x in (-w / 2, w / 2)]; [k.tube('metal', 0x7a8082, [(-w / 2, y, 0), (w / 2, y, 0)], 0.022, 5) for y in (0.06, 2.75)]; k.add([(-w / 2, 0.06, 0), (w / 2, 0.06, 0), (w / 2, 2.75, 0), (-w / 2, 2.75, 0)], [(0, 1, 2, 3)], 'chain', 0x9aa0a0, uvs=[[(0, 0), (w * 4, 0), (w * 4, 11), (0, 11)]]); [k.tube('metal', 0x6a6460, [(-w / 2 + w * j / 12, 2.9 + i * 0.12 + 0.05 * math.sin(j * 2.1), 0.05 * math.cos(j * 2.1)) for j in range(13)], 0.007, 3) for i in range(2)]; k.hit(0, 0, 0, w, 3.4, 0.14)
@prop
def boxcar(k, col=0x7a3222, open=True):
    """Lies along x. The doors stand open on both sides, so it is a way through."""
    L = 11.0; k.box('metal', DARK, 0, 0.75, 0, L, 0.3, 2.7); [k.box('metal', DARK, x, 0.35, 0, 2.2, 0.35, 1.6) for x in (-3.8, 3.8)]; [k.cyl('metal', 0x3c3a38, x + d, 0.45, z, 0.45, 0.14, axis='z', n=18) for x in (-3.8, 3.8) for d in (-0.75, 0.75) for z in (-0.78, 0.78)]
    for s in (-1, 1): [k.box('metal', col, sx * 3.45, 1.05, s * 1.33, 4.1, 2.5, 0.08) for sx in (-1, 1)]; [k.box('metal', col - 0x140a06, -L / 2 + 0.35 + i * 0.78, 1.05, s * 1.38, 0.07, 2.5, 0.05) for i in range(14) if abs(-L / 2 + 0.35 + i * 0.78) > 1.5]
    [k.box('metal', col, x, 1.05, 0, 0.08, 2.5, 2.66) for x in (-L / 2 + 0.04, L / 2 - 0.04)]; k.box('metal', 0x4a4440, 0, 3.55, 0, L + 0.1, 0.1, 2.9, 0.02); k.box('planks', 0xffffff, 0, 1.04, 0, L - 0.1, 0.04, 2.6)
    if not open: [(k.box('metal', col - 0x0a0502, 0, 1.05, s * 1.36, 2.9, 2.45, 0.06), k.box('metal', DARK, 1.2, 2.0, s * 1.41, 0.06, 0.4, 0.05), k.hit(0, 1.08, s * 1.36, 2.9, 2.5, 0.12)) for s in (-1, 1)]
    k.hit(0, 0, 0, L, 1.08, 2.7); [k.hit(sx * 3.45, 1.08, s * 1.33, 4.1, 2.5, 0.12) for sx in (-1, 1) for s in (-1, 1)]; [k.hit(x, 1.08, 0, 0.12, 2.5, 2.7) for x in (-L / 2 + 0.04, L / 2 - 0.04)]; k.hit(0, 3.55, 0, L, 0.12, 2.8)
@prop
def bus(k):
    """An abandoned school bus, lying along x with its nose to +x."""
    Y, D = 0xc8921c, 0x1c1e20; k.box('metal', Y, -0.55, 0.62, 0, 9.3, 0.95, 2.4, 0.06); k.box('metal', Y, -0.55, 2.3, 0, 9.3, 0.55, 2.4, 0.12); k.box('metal', Y, 4.6, 0.62, 0, 1.3, 1.0, 1.9, 0.12)
    k.box('gloss', D, 5.27, 0.8, 0, 0.05, 0.55, 1.2); [k.cyl('gloss', 0xe8e0c8, 5.26, 1.2, z, 0.13, 0.08, axis='x', n=12) for z in (-0.72, 0.72)]; [k.box('metal', D, x, 0.45, 0, 0.18, 0.28, 2.45, 0.03) for x in (-5.25, 5.3)]
    for s in (-1, 1):
        [k.box('metal', Y, -5.1 + i * 1.02, 1.55, s * 1.17, 0.12, 0.8, 0.05) for i in range(10)]; k.box('gloss', 0x20282c, -0.55, 1.55, s * 1.14, 9.0, 0.78, 0.02); [k.box('paint', D, -0.55, y, s * 1.215, 9.2, 0.06, 0.02) for y in (0.8, 1.4)]
        for x in (-3.2, 4.1): k.cyl('paint', 0x161618, x, 0.48, s * 1.02, 0.48, 0.3, axis='z', n=18); k.cyl('metal', 0x6a6c6c, x, 0.48, s * 1.14, 0.24, 0.1, axis='z', n=12)
    k.box('gloss', 0x20282c, 4.09, 1.6, 0, 0.03, 0.75, 2.1); k.box('gloss', 0x20282c, -5.2, 1.6, 0, 0.03, 0.75, 1.5); [k.box('metal', Y, 4.08, 1.5, z, 0.07, 0.85, 0.12) for z in (-1.12, 0, 1.12)]; [k.box('metal', Y, -5.18, 1.5, z, 0.07, 0.85, 0.4) for z in (-1.0, 1.0)]
    k.box('metal', DARK, -0.4, 0.4, 0, 9.0, 0.25, 1.4); k.hit(-0.55, 0, 0, 9.35, 2.86, 2.44); k.hit(4.65, 0, 0, 1.5, 1.62, 1.95)
@prop
def lumber(k): [k.box('wood', PINE, x, 0.12 * j, 0, 0.2, 0.1, 3.2, 0.006) for j in range(5) for x in (-0.44, -0.22, 0, 0.22, 0.44)]; k.hit(0, 0, 0, 1.1, 0.6, 3.2)
@prop
def rock(k, r=0.9): k.ball('rock', 0xffffff, 0, -0.12 * r, 0, r, 0.72, 9, 6); k.hit(0, 0, 0, r * 1.5, r * 0.55, r * 1.5)
@prop
def body(k, i=0):
    """Somebody who did not make it: lying, covered by a sheet."""
    k.ball('cloth', 0xb9b2a0, 0, 0, -0.72, 0.15, 1.0, 10, 5, True); [k.box('cloth', 0xb9b2a0, 0, 0, z, w, h, 0.42, 0.08) for z, w, h in ((-0.35, 0.52, 0.24), (0.02, 0.5, 0.22), (0.4, 0.44, 0.18), (0.75, 0.38, 0.15))]; k.picture('pool1', 0.05, 0.255, -0.3, 0.5, 0.5, rx=-math.pi / 2, mat='decal'); k.picture('pool2', 0.1, 0.012, -0.2, 1.6, 1.6, rx=-math.pi / 2, mat='decal')
@prop
def sandbags(k, w=2.4): 
    for j in range(3): n = int(w / 0.5) - (j % 2); [k.box('cloth', (0x9a8a62, 0x8c7c56)[(i + j) % 2], (i - (n - 1) / 2) * 0.5, j * 0.2, 0, 0.52, 0.22, 0.34, 0.08, ry=0.05 * ((i + j) % 3 - 1)) for i in range(n)]
    k.hit(0, 0, 0, w, 0.62, 0.36)
