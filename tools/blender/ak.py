"""The AK-47, measured off square-on photographs of a real one. X is millimetres back from the muzzle, Y millimetres above
the middle of the barrel. SCALE matches the M4s, which are also a fifth over life size next to the hands."""
import math

import bmesh

import kit
from kit import B, _object, _prism, add, cut, items, part

S, X0, Y0 = .0012, 540, .012


def zz(x):
    return (x - X0) * S


def yy(y):
    return y * S + Y0


def side(pts):
    return [(zz(p[0]), yy(p[1]), *(q * S for q in p[2:])) for p in pts]


def P(pts, w, mat, bevel=.8, x=0, holes=(), seg=2):
    if seg == 2 and max(max(p[i] for p in pts) - min(p[i] for p in pts) for i in (0, 1)) < 50:
        seg = 1                                       # small pieces: the painted-in roundness is enough
    return kit.P(side(pts), w * S, mat, bevel * S, x * S, [side(h) for h in holes], seg)


def lathe(steps, y, mat, x=0, n=24, bore=0, bevel=.5, sx=1):
    return kit.lathe([(zz(a), r * S) for a, r in steps], yy(y), mat, x * S, n, bore * S, bevel * S, sx)


def pin(x, y, r, w, mat='steel', at=0, n=10):
    return kit.pin(zz(x), yy(y), r * S, w * S, mat, at * S, n)


def rivet(x, y, r=3.1, half=15.5, mat='blued', sides=(-1, 1)):
    """A flattened dome on the side of the receiver."""
    for s in sides:
        bm = bmesh.new()
        rows = []
        for k, (rr, out) in enumerate(((1, -.1), (.92, .6), (.5, 1.1))):
            rows.append([bm.verts.new(B(s * (half + out) * S, yy(y) + math.sin(math.tau * i / 10) * r * rr * S, zz(x) + math.cos(math.tau * i / 10) * r * rr * S)) for i in range(10)])
        for a, b in zip(rows, rows[1:]):
            for i in range(10):
                bm.faces.new((a[i], a[(i + 1) % 10], b[(i + 1) % 10], b[i]))
        bm.faces.new(rows[-1])
        bm.faces.new(rows[0][::-1])
        add(_object(bm, mat, 0, 1))


def loft(rows, mat, n=36, bevel=0):
    """A shape swept through slices. Each row: (x, y) of its middle, half height, half width, squareness (2 = oval),
    lean in degrees (0 = upright slice, 90 = flat), and how much narrower the top is than the bottom."""
    bm = bmesh.new()
    rings = []
    for cx, cy, h, w, sq, lean, *more in rows:
        thin = more[0] if more else 0
        a = math.radians(lean)
        ring = []
        for i in range(n):
            t = math.tau * i / n
            c, s = math.cos(t), math.sin(t)
            u = math.copysign(abs(c) ** (2 / sq), c) * w
            v = math.copysign(abs(s) ** (2 / sq), s) * h
            u *= 1 - thin * v / h
            ring.append(bm.verts.new(B(u * S, yy(cy + v * math.cos(a)), zz(cx + v * math.sin(a)))))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])
    return add(_object(bm, mat, bevel * S, 2))


def slab(section, x0, x1, mat, bevel=.6):
    """A cross-section (x, y) pulled along the gun."""
    bm = bmesh.new()
    a, b = ([bm.verts.new(B(u * S, yy(v), zz(x))) for u, v in section] for x in (x0, x1))
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(len(section)):
        j = (i + 1) % len(section)
        bm.faces.new((a[i], b[i], b[j], a[j]))
    return add(_object(bm, mat, bevel * S, 2 if bevel > 1 else 1))


def notch(o, pts, w, x=0):
    return cut(o, _object(_prism(side(pts), w * S, x * S), 'x', 0, 1))


def skin(rows, mat, bevel=0):
    """Joins cross-sections: each row is (x, [(u, y), ...]) with the same number of points all round."""
    bm = bmesh.new()
    rings = [[bm.verts.new(B(u * S, yy(y), zz(x))) for u, y in pts] for x, pts in rows]
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])
    return add(_object(bm, mat, bevel * S, 1))


def lerp(table, x):
    """Reads a curve given as (x, value) points, smoothly."""
    if x <= table[0][0]:
        return table[0][1]
    for (a, va), (b, vb) in zip(table, table[1:]):
        if x <= b:
            t = (x - a) / (b - a)
            return va + (vb - va) * t
    return table[-1][1]


def soft(table, x, r=5):
    return sum(lerp(table, x + d * r) for d in (-1, -.5, 0, .5, 1)) / 5


def tin(top, foot, w):
    """Cross-section of the top cover: upright sides, a pressed shoulder, a domed top."""
    h = top - foot
    k = min(1, h / 28)
    sh = foot + h * .52
    half = [(w, foot), (w, foot + h * .27), (w - .7 * k, foot + h * .29), (w - .7 * k, foot + h * .33), (w, foot + h * .35), (w, sh), (w - 1.5 * k, sh + 1.4 * k)]
    e = w - 1.5 * k
    y0 = sh + 1.4 * k
    for i in range(1, 9):
        t = math.pi / 2 * i / 8
        half.append((e * math.cos(t) ** .8, y0 + (top - y0) * math.sin(t) ** .92))
    half[-1] = (0, top)
    return half + [(-u, y) for u, y in half[-2::-1]]


def ak47():
    kit.ROUND = 3
    base = lambda x: -24.5 - (x - 392) * .0415           # the underside of the receiver runs down towards the back
    # ---- barrel and muzzle brake
    lathe([(236, 7.4), (150, 7.4), (32, 7.3)], 0, 'blued', n=26)
    o = lathe([(32, 8.2), (31, 9), (18, 9), (15, 8.6), (0, 8.6)], 0, 'blued', bore=26, n=26)
    notch(o, [(-4, 14), (-4, -3.4), (3, -2.2, 3), (13, 14)], 30)
    lathe([(33.6, 9.3), (31.4, 9.3)], 0, 'blued', n=26, bevel=.4)
    # ---- front sight: a tapering tower with a window, and two curved wings round the post
    lathe([(58, 8.8), (57, 9.8), (33.5, 9.8), (32.5, 8.8)], 0, 'blued', n=26, bevel=.6)
    P([(58.5, 5), (56, 20, 5), (53.2, 41, 3), (35.6, 41, 3), (34.2, 20, 5), (33, 5)], 10.5, 'blued', 1.6, seg=3,
      holes=[[(53.4, 14.2, 2.4), (52, 23.4, 3), (38, 23.4, 3), (37.6, 14.2, 2.4)]])
    for s in (-1, 1):
        arc = [math.radians(a) for a in range(-62, 63, 20)]
        ring = [(s * (math.cos(a) * 9.4), 45.5 + math.sin(a) * 10.2) for a in arc] + [(s * (math.cos(a) * 7), 45.5 + math.sin(a) * 7.8) for a in arc[::-1]]
        slab(ring, 52.8, 36, 'blued', .5)
    pin(44.6, 33, 4, 13, 'blued', n=16)
    pin(44.6, 33, 2.6, 13.8, 'steel', n=12)
    kit.up(0, zz(44), yy(38), yy(45), 2 * S, 'blued', 12)
    kit.up(0, zz(44), yy(45), yy(48.7), 1.8 * S, 'tip', 10)
    P([(57, -6), (56, -17, 3), (47, -18.4, 3), (43, -10, 2), (43, -6)], 9, 'blued', 1.3)
    kit.up(0, zz(35), yy(7), yy(12.5), 1.7 * S, 'steel', 8)
    # ---- gas block: a leg that leans back from the barrel into the tube
    lathe([(152, 9), (151, 10.2), (124.6, 10.2), (123.6, 9)], 0, 'blued', n=26, bevel=.6)
    P([(131, 5), (131.5, 11, 5), (150, 33.4, 5), (157, 34.7, 4), (177, 34.7, 1), (177, 17, 1), (162, 16.4, 9), (151, 12, 9), (150, 5)], 15, 'blued', 3, seg=3)
    lathe([(177.5, 9.3), (150, 9.3)], 25.8, 'blued', n=26)
    P([(134.5, -6), (134.5, -18, 1.4), (124.5, -18, 1.4), (124.5, -6)], 9.5, 'blued', 1)
    P([(149, -7), (149, -12.4, 1.5), (134, -12.4, 1), (134, -7)], 7, 'blued', .9)
    lathe([(180, 9.5), (179, 10), (177, 10), (176, 9.5)], 25.8, 'blued', n=26, bevel=.3)
    o = lathe([(236, 8.3), (214, 8.3), (212, 9), (180, 9)], 25.8, 'blued', n=26)
    for s in (-1, 1):                                                               # flutes pressed into the tube
        cut(o, _object(_prism(side([(186, 23.6, 1.6), (186, 27.4, 1.6), (210, 27.4, 1.6), (210, 23.6, 1.6)]), 4 * S, s * 10 * S), 'x', 0, 1))
    lathe([(240, 1.9), (30, 1.9), (29, 2.5), (24, 2.5)], -13.4, 'blued', n=10)
    # ---- wood
    rows = []
    for x in (230, 232.4, 235, 262, 304, 331, 333.6, 336):
        e = min(1, min(x - 230, 336 - x) / 5)
        top, low = 41.4 + 1.1 * e, 17.2
        rows.append((x, (top + low) / 2, (top - low) / 2, 13.2 + 1.2 * e, 2.7, 0, .1))
    loft(rows, 'akwood', 28)
    for a, b in ((230.5, 224.5), (342, 335.4)):
        rows = [(a, 29.2, 12.7, 14, 2.7, 0, .1), (b, 29.2, 12.7, 14, 2.7, 0, .1)]
        loft(rows, 'blued', 30, .9)
    low = [(231, -19.8), (300, -21.3), (330, -22.6), (352, -26.8), (366, -30.4), (377, -31), (385, -29)]
    wide = [(231, 16.6), (300, 18.4), (345, 19.6), (366, 20.4), (385, 19)]
    rows = []
    for x in (231, 233, 235.4, 262, 295, 322, 336, 346, 354, 362, 370, 377, 381.4, 383.4, 384.5):
        e = min(1, min(x - 231, 384.5 - x) / 4)
        t, b = 15.4 + .8 * e, soft(low, x, 6) + 1.4 * (1 - e)
        rows.append((x, (t + b) / 2, (t - b) / 2, soft(wide, x) - 1.3 * (1 - e), 3.4, 0, .04))
    loft(rows, 'akwood', 34)
    rows = [(x, -2.6, 18.6, 18, 3.4, 0, .04) for x in (232, 223)]
    loft(rows, 'blued', 34, 1.2)
    P([(230, 12, 2), (230, 19, 3), (225, 19, 3), (225, 12, 2)], 24, 'blued', 1)
    P([(236, 6, 2.4), (229, 8, 2), (222, 4, 2), (222, -2, 2), (229, -1, 2), (236, 1.6, 2.4)], 2.8, 'blued', .7, 18.4)
    P([(229.4, -7, 3), (232, -10, 4), (232, -27, 4.5), (221, -27, 4.5), (221, -10, 4), (223.6, -7, 3)], 2.8, 'blued', .8, -19.4,
      holes=[[(229.4, -12, 2.5), (229.4, -24.4, 2.8), (223.6, -24.4, 2.8), (223.6, -12, 2.5)]])
    # ---- rear sight
    P([(341, 6), (341, 40, 5), (346, 43.6, 3), (353, 43.6, 3), (358, 41, 4), (379, 39.4, 6), (392, 35.6, 5), (405, 37, 2), (405, 6)], 24.5, 'blued', 1.6, seg=2)
    for s in (-1, 1):
        P([(344, 38), (345, 47.6, 5), (355, 50.4, 4), (363, 49, 3), (374, 45.6, 4), (386, 43, 3), (388, 37)], 3, 'blued', .9, s * 9.7)
        pin(348.5, 43.4, 3.6, 1.6, 'blued', s * 12.4, 14)
    P([(350, 40.6, 1), (350, 43.4, 1.4), (412, 44, .8), (412, 41, 1)], 12, 'blued', .5)
    for i in range(8):
        y = 43.55 + i * .045
        P([(370 + i * 4.6, y), (370 + i * 4.6, y + .55), (370.8 + i * 4.6, y + .56), (370.8 + i * 4.6, y)], 6.5 if i % 2 else 10.5, 'mark', 0, seg=1)
    P([(394, 38.6, 1.4), (394, 44.8, 1.4), (403, 44.9, 1.4), (403, 38.8, 1.4)], 19, 'blued', 1)
    pin(398.5, 41.8, 2.9, 23, 'blued', n=12)
    o = P([(410, 40.6, .8), (410, 49, .8), (415, 49, .8), (415, 40.8, .8)], 18, 'blued', .6)
    notch(o, [(405, 56), (405, 44.2, .7), (420, 44.2, .7), (420, 56)], 6.8)
    # ---- receiver: folded steel, deeper at the back
    o = P([(650, 7.6, 1.2), (650, base(650), 4), (384.5, base(384.5), 3), (384.5, 10, 1.2)], 31, 'blued', 2, seg=3)
    notch(o, [(436, -14), (433, -50), (506, -50), (502, -14)], 26.5)
    for s in (-1, 1):
        cut(o, _object(_prism(side([(458, -10.6, 4.1), (458, -19, 4.1), (480, -19, 4.1), (480, -10.6, 4.1)]), 4 * S, s * (15.5 + .7) * S), 'x', 0, 1))
        P([(476.6, -13, 1.8), (476.6, -16.6, 1.8), (461.4, -16.6, 1.8), (461.4, -13, 1.8)], .5, 'blued', .2, s * 14.1)
    P([(412, 11, 3), (412, 21.5, 3), (386, 21.5, 2), (386, 9, 2)], 30.4, 'blued', 1.2)                    # shoulders of the front block
    P([(406, 7), (406, 36.5, 2), (388, 36.5, 2), (388, 7)], 25, 'blued', 1.4)
    P([(441, 8.2, .8), (441, 13.6, 1), (412, 14.4, 1), (412, 8.2, .8)], 31.6, 'blued', .5)
    for x, y in ((394, 4.4), (411, 3.6), (444, -12.6), (607, -9), (634, 3.8), (394, -18), (497, base(497) + 5)):
        rivet(x, y, 2.7, 15.5)
    for x, y in ((523, -17), (507, -18), (560, -22)):
        pin(x, y, 2.6, 32.8, 'carrier', n=12)
    # side plate on the left for a night sight, with its clamp
    P([(610, -8, 3), (604, -2.6, 3), (504, -1.6, 3), (494, -9, 3), (497, -21, 3), (508, base(508) + 1.6, 3), (590, base(590) + 3, 3), (610, -20, 3)], 3.4, 'blued', .9, -16.8)
    P([(604, -7.6, 2), (510, -6, 2), (510, -11.4, 2), (604, -13, 2)], 3, 'blued', .9, -18.6)
    P([(578, -16.6, 2.4), (516, -15.4, 2.4), (516, -22, 2.4), (546, -24.6, 3), (578, -23.4, 2.4)], 2.6, 'blued', .8, -18.4)
    for x, y in ((523, -18.6), (560, -20), (592, -19)):
        pin(x, y, 3, 2.2, 'carrier', -19.4, 12)
    # ---- top cover
    rows = []
    xs = [404, 408, *range(418, 616, 22), 619, 624, 632, 639, 643.5]
    for x in sorted({*xs, 432, 434.4, 436, 437.6, 440, 498, 500.4, 502, 503.6, 506, 567, 569.4, 571, 572.6, 575}):
        rise = max(math.exp(-((x - c) / 2.6) ** 2) for c in (436, 502, 571)) * .9
        top = soft([(404, 36.6), (617, 37.4), (641, 15), (644, 11)], x, 2.6)
        rows.append((x, [(u * (1 + rise / 24), y + (rise if y > 22 else 0) * (y - 22) / 15) for u, y in tin(top, 8, lerp([(404, 14.9), (616, 15.2), (644, 13.6)], x))]))
    o = skin(rows, 'cover')
    cut(o, _object(_prism(side([(413, 8.4, .5), (413, 28.4, 3), (494, 28.4, 4), (500, 17, 3), (572, 16.4, 2), (572, 8.4, .5)]), 22 * S, 12.6 * S), 'x', 0, 1))
    skin([(x, [(-1, 7.6), (-1, 27), (13, 25), (13, 7.6)]) for x in (412.5, 499)], 'dark')
    P([(652, 9, 2), (652, 15, 3.4), (643, 17.6, 3), (640, 9, 2)], 11, 'blued', 1.6)
    # ---- safety lever, up and out of the way of the bolt handle's slot
    P([(599, -3, 6), (593, -12.4, 6), (580, -11, 8), (506, 7.6, 3), (488, 8.6, 2), (488, 16.4, 2), (560, 16.8, 4), (578, 11, 8), (595, 6, 7)], 1.8, 'blued', .6, 17.2)
    P([(577, -5.6, 2), (510, 11, 1.4), (510, 13.6, 1.4), (570, 5.6, 2.4)], 1.6, 'blued', .7, 18.2)
    P([(503, 9.6, 1), (503, 15.4, 1), (490, 15.4, 1), (490, 9.6, 1)], 4.4, 'blued', .8, 19)
    lathe_x(588, -3, 5.4, 17, 19.6, 'blued')
    lathe_x(588, -3, 2.6, 19, 20.4, 'carrier')
    # ---- trigger group
    y = base(540)
    P([(582, base(582) + 1), (582, base(582) - 2.4, .8), (576, y - 3.2, 1), (573, y - 24, 9), (561, y - 34.6, 9), (521, y - 34.6, 5), (519.6, y - 2, .8), (503, base(503) - 2.2, .8), (503, base(503) + 1)], 13, 'blued', .8,
      holes=[[(573.4, y - 3.4, .8), (570.4, y - 23, 8), (560, y - 32.2, 8), (523.6, y - 32.2, 3), (522, y - 3.2, .8)]])
    P([(559, y + 3), (560, y - 9, 6), (556, y - 17, 8), (546.6, y - 26.6, 2), (544.4, y - 25.4, 2), (549, y - 17, 8), (549.4, y - 8, 5), (548, y + 3)], 6.6, 'blued', 1.6, seg=3)
    P([(520, y + 2), (520.6, y - 24, 2), (512, y - 25, 2), (510.6, y - 34, 1.6), (507.4, y - 34, 1.6), (505, y - 22, 4), (503.4, y + 2)], 12.4, 'blued', 1)
    pin(514, y - 14, 2.2, 15.4, 'carrier', n=10)
    # ---- pistol grip: a collar, then a raked, faceted handle
    y0 = base(604)
    P([(631, y0 + 2), (632, y0 - 3, 2), (627, y0 - 18, 4), (625, y0 - 22, 2), (582, y0 - 22, 4), (577, y0 - 10, 5), (575, y0 + 2)], 27.5, 'plum', 3, seg=3)
    rows = []
    for t, back, front, w in ((0, 625.4, 583, 12.2), (.08, 624.6, 584, 12.6), (.25, 627, 587.6, 13), (.45, 632.4, 592.4, 13.4), (.65, 639, 597.4, 13.8), (.82, 645, 601.6, 14.2), (.92, 646.6, 602.4, 14.2), (.97, 644.6, 604, 13.2), (1, 640, 607.6, 10.6)):
        rows.append(((back + front) / 2, y0 - 18 - 86.5 * t, (back - front) / 2, w, 2.9, 90 - 11 * t, 0))
    o = loft(rows, 'plum', 26)
    for s in (-1, 1):                                                               # the raised panel on each side
        P([(618, y0 - 27, 3), (592, y0 - 27, 3), (605.6, y0 - 91, 4), (637, y0 - 87, 5)], 2, 'plum', .9, s * 13)
    # ---- butt stock: a dip behind the receiver, then the hump of the cheek piece
    top = [(650, 6.6), (668, 5), (690, 1), (711, -4.4), (724, -2), (738, .8), (876, -.4), (880, -2)]
    under = [(650, -35), (700, -48.4), (826, -84.6), (858, -92.4), (874, -95.6), (880, -95)]
    broad = [(650, 14), (690, 13.2), (720, 14), (780, 16.4), (870, 18.4), (880, 18.2)]
    rows = []
    xs = [650.5, 655, 664, 676, 688, 698, 706, 712, 718, 725, 733, 744, 765, 810, 850, 870, 875.4]
    for x in xs:
        a, b = soft(top, x, 7), soft(under, x, 8)
        rows.append((x, (a + b) / 2, (a - b) / 2, soft(broad, x), lerp([(650, 3.6), (690, 2.4), (740, 2.7), (880, 3.3)], x), 0, .05))
    loft(rows, 'akwood', 34)
    last = rows[-1]
    loft([(875.4, last[1], last[2] + .4, last[3] + .3, last[4], 0, .05), (879, last[1], last[2] + .5, last[3] + .4, last[4], 0, .05), (880.6, last[1], last[2] - 1.4, last[3] - 1.4, last[4], 0, .05)], 'blued', 34)
    loft([(880.2, -46, 14, 7, 2.7, 0), (881.6, -46, 13.4, 6.4, 2.7, 0)], 'blued', 24)
    for y in (-13, -80):
        loft([(880.4, y, 4.2, 4.2, 2, 0), (881.6, y, 3.6, 3.6, 2, 0)], 'steel', 14)
    P([(684, 5.6, 2), (684, 0, 1), (648, 4, 1), (648, 8.6, 1.5)], 13, 'blued', .8)
    for x in (662, 676):
        kit.up(0, zz(x), yy(4), yy(8.4 - (x - 650) * .075), 3.4 * S, 'steel', 12)
    P([(846, -66, 3), (849, -72, 3), (836, -92, 4), (828, -92, 4), (826, -86, 4)], 2.6, 'blued', .8, -19.6,
      holes=[[(844.6, -70, 2), (834.6, -88.6, 3), (830, -88.6, 3), (829.6, -86, 2)]])
    P([(842, -62, 3), (842, -74, 3), (818, -72, 3), (818, -64, 3)], 3.6, 'blued', .9, -17.4)

    # ======== magazine: a tight curve, five long pressed ribs, a stepped foot
    part('mag')
    R, a0, xm, ym = 226, math.radians(8), 469, -26

    def along(s, off):
        a = a0 + s / R
        return xm + R * (math.cos(a) - math.cos(a0)) + off * math.cos(a), ym - R * (math.sin(a) - math.sin(a0)) - off * math.sin(a)

    def strip(s0, s1, a, b, w, mat='maga', bevel=.8, n=12, skew=0, seg=2):
        l = [along(s0 + (s1 - s0) * i / n, b) for i in range(n + 1)]
        r = [along(s0 + skew + (s1 - s0 - skew) * i / n, a) for i in range(n + 1)]
        return P(l + r[::-1], w, mat, bevel, 0, seg=seg)
    strip(-14, 183, -31, 31, 22.6, bevel=2.6, n=18)
    strip(-14, 176, -31.6, -18.6, 25.4, bevel=2.2, n=16)                            # smooth leading edge
    strip(-14, 16, -30, 31.4, 24.6, bevel=1.2, n=5)                                 # plain part that goes up into the gun
    strip(-6, 181, 27.6, 32, 24.6, bevel=1.4, n=16)                                 # folded seam at the back
    for i in range(5):
        c = -12.6 + i * 8.7
        strip(20 + abs(i - 2) * .8, 146 + i * 3, c - 3, c + 3, 26.4, bevel=1.9, n=14)
    strip(158, 163.5, -30, 28, 25.6, bevel=1.4, n=3)
    for c, a, b in ((-24, 163, 176), (-8, 165, 177), (8, 164, 177), (19, 166, 177)):
        strip(a, b, c - 3.4, c + 3.4, 26, bevel=1.5, n=2)
    strip(180, 185.6, -32.6, 33.6, 26.8, bevel=1.1, n=4)
    strip(185, 187, -22, 22, 15, bevel=.8, n=3)
    P([(503, -25, 1.5), (507.4, -34, 1.5), (506, -41, 1.5), (498, -42), (498, -24)], 9.5, 'maga', .8)
    P([(441, -14, 1.5), (436, -20, 1.5), (436, -27, 1.5), (444, -28), (444, -14)], 13, 'maga', .8)
    for u, y in ((-3.4, -11.6), (3.4, -16)):
        lathe([(498, 5), (497, 5.6), (495.6, 5.6), (495, 4.9), (494, 5.6), (468, 5.1), (463, 4.3), (459, 4.3)], y, 'brass', u, 14, bevel=0)
        lathe([(459.5, 3.9), (452, 3.7), (446, 2.4), (442.5, .9)], y, 'copper', u, 14, bevel=0)

    # ======== bolt carrier with its handle
    part('action')
    lathe([(541, 9.6), (540, 10.4), (419, 10.4), (417, 9.6)], 17, 'carrier', 1.6, 24)
    P([(538, 8.6, 1), (538, 23, 3), (456, 23, 3), (444, 10, 3), (430, 8.6, 1)], 4, 'carrier', .9, 11.8)
    P([(431, 9, 1.5), (431, 20, 3), (418, 20, 3), (418, 9, 1.5)], 13, 'carrier', 1.4, 17)
    loft_x([(22, 5.2), (25, 5.8), (31, 5), (37, 5.2), (41, 6.2), (43.5, 5.4), (44.5, 3.2)], 424, 14.6, 'carrier')


def lathe_x(x, y, r, a, b, mat):
    return pin(x, y, r, b - a, mat, (a + b) / 2, 18)


def loft_x(steps, x, y, mat, n=20):
    """A round knob that points out to the right, bent a little forward and up like the real handle."""
    bm = bmesh.new()
    rings = []
    for out, r in steps:
        k = max(0, out - 22) / 22
        rings.append([bm.verts.new(B(out * S, yy(y + 3 * k * k + math.sin(math.tau * i / n) * r), zz(x - 5 * k * k + math.cos(math.tau * i / n) * r))) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])
    return add(_object(bm, mat, .4 * S, 1))


SEAT = (0, yy(-92), zz(450))
