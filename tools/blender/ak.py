"""The AK-47, drawn from its real measurements. X is millimetres back from the muzzle, Y millimetres above
the middle of the barrel. SCALE matches the M4s, which are also a fifth over life size next to the hands."""
import math

import bmesh

import kit
from kit import B, _object, _prism, add, cut, items, part

S, X0, Y0 = .0012, 532, .012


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


def cover(grow=0, foot=5):
    """The rounded top of the receiver, seen from behind."""
    w, top = 14.6 + grow, 32 + grow
    arc = [(math.cos(t) * w, 17 + math.sin(t) * (top - 17)) for t in (math.pi * i / 16 for i in range(17))]
    return [(w, foot), *arc, (-w, foot)]


def smooth(a, b, t):
    return a + (b - a) * t * t * (3 - 2 * t)


def ak47():
    kit.ROUND = 3
    # ---- barrel, muzzle brake, front sight
    lathe([(214, 7.6), (90, 7.6), (76, 7.3), (24, 7.3)], 0, 'blued')
    o = lathe([(31, 9.6), (30, 11), (2, 11), (0, 10.4)], 0, 'blued', bore=26)
    notch(o, [(-6, 14), (-6, -1), (17, 14)], 30)                                    # the slanted lip
    for x in (27.5, 24.8):
        lathe([(x, 11.35), (x - 1.2, 11.35)], 0, 'blued', bevel=.2)
    lathe([(77, 10.4), (76, 11.6), (38, 11.6), (37, 10.4)], 0, 'blued')
    P([(75, 4), (70, 23, 7), (67.5, 33, 3), (43.5, 33, 3), (41, 22, 7), (38, 4)], 12.5, 'blued', 1.2)
    P([(70, -8), (70, -16.5, 2), (44, -16.5, 2), (42, -8)], 10, 'blued', 1)
    for s in (-1, 1):                                                               # the two ears that guard the post
        P([(66, 28), (67.5, 41, 5), (63.5, 62, 4), (49.5, 62, 4), (44.5, 41, 5), (46, 28)], 2.6, 'blued', .8, s * 9.6)
        P([(66, 29), (66, 34, 2), (46, 34, 2), (46, 29)], 6, 'blued', .6, s * 6)
    kit.up(0, zz(55), yy(31), yy(42), 2.6 * S, 'blued')
    kit.up(0, zz(55), yy(41), yy(46.5), 2 * S, 'blued', 12)
    kit.up(0, zz(55), yy(46.5), yy(50.2), 2 * S, 'tip', 12)                          # painted, so it can be found in the dark
    pin(56, 26, 3.4, 15.4, 'steel')
    pin(66, -1, 1.8, 24, 'steel')
    pin(46, -1, 1.8, 24, 'steel')
    kit.up(0, zz(41), yy(8), yy(15), 1.6 * S, 'steel', 10)
    # ---- gas block and tube
    lathe([(218, 11), (217, 12.4), (176, 12.4), (175, 11)], 0, 'blued')
    P([(216, 2), (216, 34, 4), (196, 36.5, 5), (188, 34, 6), (172, 9, 6), (172, 2)], 19, 'blued', 2)
    P([(212, -8), (212, -17, 1.5), (203, -17, 1.5), (201, -13.5, 1), (190, -13.5, 1), (188, -20, 1.5), (180, -20, 1.5), (178, -8)], 11, 'blued', .9)
    pin(208, 5, 1.9, 21.5, 'steel')
    pin(184, 5, 1.9, 21.5, 'steel')
    lathe([(222, 10.4), (221, 11.2), (212, 11.2), (211, 10.4)], 25.5, 'blued')
    lathe([(352, 8.8), (221, 8.8)], 25.5, 'blued')
    for i in range(4):                                                              # vents round the front of the tube
        for s in (-1, 1):
            pin(228, 20 + i * 3.8 - (1 if i > 1 else 0), 1.35, 1, 'dark', s * (8.75 - abs(i - 1.5) * .9), 10)
    # ---- wood round the barrel
    rows = []
    for i in range(11):
        t = i / 10
        end = min(1, min(t, 1 - t) * 14)
        rows.append((248 + 94 * t, 27.5, 12.2 + 1.3 * end, 13.2 + 1.8 * end + .8 * math.sin(math.pi * t), 2.5, 0, .12))
    loft(rows, 'akwood', 28)
    for x in (246, 344):
        lathe([(x + 2.4, 13.2), (x + 1.8, 14.4), (x - 1.8, 14.4), (x - 2.4, 13.2)], 26.5, 'blued', sx=1.04)
    rows = []
    for i in range(17):
        t = i / 16
        end = min(1, min(t, 1 - t) * 18)
        belly = math.sin(math.pi * min(1, max(0, (t - .06) / .8))) ** 1.3
        rows.append((239 + 152 * t, -8.5 - .8 * belly, 16.8 + 1.2 * end + 1.2 * belly, 17.4 + 1.8 * end + 3 * belly, 3, 0, .06))
    o = loft(rows, 'akwood', 32)
    for s in (-1, 1):                                                               # finger groove down each side
        cut(o, _object(_prism(side([(264, 1.4, 1.5), (264, -2.2, 1.5), (368, -2.2, 1.5), (368, 1.4, 1.5)]), 6 * S, s * 24.6 * S), 'x', 0, 1))
    P([(239, 11, 4), (239, -27, 6), (229, -26, 6), (229, 11, 4)], 38, 'blued', 1.8, seg=3)
    P([(236, 10, 2), (236, 16, 3), (231, 16, 3), (231, 10, 2)], 22, 'blued', 1)
    P([(236, 8, 2), (250, 5, 2.4), (250, 0, 2.4), (234, -2, 2)], 2.6, 'blued', .7, 19.6)       # its locking lever
    P([(238, -12, 3), (244, -14, 4), (244, -29, 4), (228, -29, 4), (228, -14, 4)], 2.8, 'steel', .8, -20.2,
      holes=[[(240.4, -16.5, 2.5), (240.4, -26, 2.5), (231.6, -26, 2.5), (231.6, -16.5, 2.5)]])
    lathe([(228, 2.1), (20, 2.1), (19, 2.9), (13, 2.9), (11, 2)], -13.4, 'steel', n=8)
    # ---- rear sight
    P([(346, 6), (346, 34, 4), (353, 38.6, 3), (372, 39.4, 3), (398, 37.4, 5), (427, 33.6, 2), (427, 6)], 25, 'blued', 1.4, seg=2)
    for s in (-1, 1):
        P([(357, 35), (357, 43.4, 4), (374, 43.4, 4), (384, 35)], 3.4, 'blued', .9, s * 9.6)
        pin(367, 30, 3.4, 1.4, 'steel', s * 12.6)
    P([(362, 39.6, 1), (362, 43, 1.4), (430, 46.2, 1), (430, 42.8, 1)], 12.6, 'blued', .5)
    for i in range(9):                                                              # range marks
        P([(380 + i * 5, 43.4 + i * .235), (380 + i * 5, 44.05 + i * .235), (380.8 + i * 5, 44.08 + i * .235), (380.8 + i * 5, 43.4 + i * .235)], 7 if i % 2 else 11, 'mark', 0, 0, seg=1)
    P([(391, 39.8, 1.5), (391, 45.4, 1.5), (401, 45.9, 1.5), (401, 40.2, 1.5)], 21, 'blued', 1)
    pin(396, 42.8, 2.4, 23, 'steel')
    o = P([(428, 42.6, .6), (428, 50.3, .6), (433, 50.3, .6), (433, 43, .6)], 17, 'blued', .5)
    notch(o, [(424, 56), (424, 45.2, .7), (438, 45.2, .7), (438, 56)], 6.6)
    # ---- receiver
    o = P([(655, 7.6, 1), (655, -34, 3), (648, -37, 3), (396, -37, 2), (392, -34, 2), (392, 7.6, 1)], 31, 'blued', 1.1)
    for s in (-1, 1):
        cut(o, _object(_prism(side([(442, -10, 3.4), (442, -17.4, 3.4), (470, -17.4, 3.4), (470, -10, 3.4)]), 4 * S, s * (15.5 + .9) * S), 'x', 0, 1))   # the guide pressed in above the magazine
    notch(o, [(425, -30), (425, -45), (490, -45), (490, -30)], 26.5)
    P([(655, 7.6, .8), (655, 4.9, .8), (424, 4.9, .8), (424, 7.6, .8)], 32.2, 'blued', .4)
    P([(424, 12, 2), (424, -36, 2), (392.5, -36, 2), (392.5, 12, 2)], 32.4, 'blued', .9)                  # front trunnion
    P([(424, 7, 2), (424, 31, 3), (400, 34, 5), (400, 7, 2)], 26, 'blued', 1.2)
    for x, y in ((399, 1), (399, -24), (411, 1), (411, -24), (418, -11), (434, -31), (482, -31), (646, -4), (646, -25), (632, -14), (497, -33)):
        rivet(x, y, 2.9 if y > -30 else 2.3, 16.2 if x < 424 else 15.5)
    for x, y, r in ((527, -15, 2.7), (549, -15, 2.7)):
        pin(x, y, r, 32.6, 'steel')
        pin(x, y, r + 1.6, 31.6, 'blued')
    pin(572, -9, 5, 33.2, 'blued')
    # ---- top cover with its pressed ribs, open on the right for the bolt
    o = slab(cover(), 424, 654, 'cover', 1.2)
    cut(o, _object(_prism(side([(436, 5.5, .5), (436, 24, 4), (522, 24, 4), (524, 17, 2), (566, 16, 2), (566, 5.5, .5)]), 24 * S, 14 * S), 'x', 0, 1))
    for x in (536, 556, 576, 596, 616, 636):
        for s0, s1 in ((0, 1),):
            slab(cover(.75, 18 if x < 570 else 9), x + 2.3, x - 2.3, 'cover', .5)
    slab([(-4, 30), (-4, 33.1), (4, 33.1), (4, 30)], 524, 448, 'cover', .5)
    P([(664, 12, 4), (664, 24, 5), (653, 25, 3), (653, 10, 3)], 10, 'blued', 1.6)                          # spring button
    slab([(-1, 8), (-1, 23), (13.2, 21), (13.2, 8)], 523, 437, 'dark', 0)
    # ---- safety lever
    P([(583, -9, 9), (572, -20, 8), (562, -13, 9), (545, -4.6, 9), (470, 3.6, 3), (446, 4.6, 2), (446, 11.6, 2.5), (486, 11.6, 5), (548, 5, 9), (575, 2.4, 9)], 1.9, 'blued', .6, 17.6)
    P([(556, -5.2, 2), (478, 5.4, 1.2), (478, 8.4, 1.2), (552, 1.2, 2)], 2.7, 'blued', .5, 17.7)
    P([(462, 3.4, 1), (462, 9, 1), (450, 9, 1), (450, 3.4, 1)], 5, 'blued', .8, 20)
    lathe_x(572, -9, 4.2, 18.6, 20.2, 'steel')
    # ---- trigger, guard, magazine catch
    P([(570, -36), (570, -39.4, 1), (560, -39.6, 1), (556, -52, 5), (549, -62.5, 9), (503, -62.5, 9), (497, -52, 5), (494, -39.4, 1), (486, -39.4, 1), (486, -36)], 13.5, 'blued', .7,
      holes=[[(557, -39.4, .5), (553.6, -52, 5), (547, -60.3, 8), (505, -60.3, 8), (499.4, -52, 5), (496.6, -39.4, .5)]])
    P([(540, -34), (538, -42, 6), (530, -51, 8), (521, -58, 2), (518, -56.4, 2), (525, -47, 8), (528, -39, 5), (527, -34)], 7, 'steel', 1.4, seg=3)
    P([(497, -34), (498, -47, 3), (494, -57, 3), (490, -57, 2), (490, -46, 4), (487, -34)], 11, 'blued', 1)
    pin(494, -41.5, 2, 15.4, 'steel')
    # ---- pistol grip
    rows = []
    for t, back, front, w in ((0, 600, 562, 12.4), (.05, 600.5, 562, 13), (.14, 599, 564.5, 13.2), (.28, 601, 568, 13.4), (.45, 608.5, 574, 14), (.62, 618, 580, 14.6), (.8, 627, 586, 14.7), (.92, 632.5, 590.5, 14.2), (.98, 633, 594, 13.2), (1, 630.5, 597.5, 11.2)):
        y = -36 - 101 * t
        mid, half = (back + front) / 2, (back - front) / 2
        rows.append((mid, y, half, w, 2.5, 90 - 13 * t, 0))
    loft(rows, 'akgrip', 26)
    P([(604, -34), (604, -40, 1.5), (560, -40, 1.5), (560, -34)], 27.6, 'blued', .8)
    # ---- butt stock
    rows = []
    n = 16
    for i in range(n + 1):
        t = i / n
        e = min(1, t * 13)
        top = 5.4 - 1 * (1 - e) - 23 * t ** 1.1
        low = -34.5 + 1 * (1 - e) - 95 * t ** 1.22
        wide = 13.4 + 1.2 * e + 3.6 * smooth(0, 1, t)
        rows.append((656 + 217 * t, (top + low) / 2, (top - low) / 2, wide, 2.9 + .5 * t, 3 * t, .06))
    loft(rows, 'akwood', 34)
    last = rows[-1]
    loft([(872.5, last[1], last[2] + .3, last[3] + .3, last[4], 3, .06), (876, last[1], last[2] + .5, last[3] + .5, last[4], 3, .06), (879, last[1], last[2] - .6, last[3] - .5, last[4], 3, .06), (880, last[1], last[2] - 3, last[3] - 3, last[4], 3, .06)], 'blued', 34)
    loft([(879.6, -70, 15, 7.5, 2.6, 2), (881, -70, 14.4, 7, 2.6, 2)], 'steel', 28)
    for y in (-32, -108):
        loft([(880, y, 4.4, 4.4, 2, 2), (881, y, 3.8, 3.8, 2, 2)], 'steel', 16)
    P([(694, 4.8, 2), (694, 2, 1), (652, 4, 1), (652, 9, 1.5)], 14, 'blued', .8)                         # tang
    for x in (668, 685):
        kit.up(0, zz(x), yy(6), yy(8.9 - (x - 656) * .058), 3.6 * S, 'steel')
    P([(816, -98, 3), (830, -101, 3), (830, -116, 5), (812, -113, 5)], 2.8, 'steel', .8, -15.5,
      holes=[[(817.8, -101.4, 2), (827.2, -103.4, 2), (827.2, -113, 3), (815, -110.5, 3)]])

    # ======== magazine
    part('mag')
    R, x_top, y_top = 285, 456.5, -16

    def along(s, off):                                    # s: millimetres down the curve; off: towards the back
        a = max(0, s - 22) / R
        cx, cy = x_top - R * (1 - math.cos(a)), y_top - min(s, 22) - R * math.sin(a)
        return cx + off * math.cos(a), cy - off * math.sin(a)

    def strip(s0, s1, a, b, w, mat='maga', bevel=.8, x=0, n=10):
        l = [along(s0 + (s1 - s0) * i / n, b) for i in range(n + 1)]
        r = [along(s0 + (s1 - s0) * i / n, a) for i in range(n + 1)]
        return P(l + r[::-1], w, mat, bevel, x)
    strip(0, 194, -32, 32, 23.4, bevel=2.4, n=14)
    strip(20, 56, -32.6, 32.6, 24.6, bevel=1)                                          # the collar that sits in the gun
    strip(54, 191, 22.4, 33.2, 25.2, bevel=1.6)                                      # folded back seam
    strip(54, 191, -32.9, -26, 24.8, bevel=1.4)
    for a, b, s0 in ((-20.5, -14, 70), (-7.2, -.7, 70), (6.1, 12.6, 70)):        # three long pressed ribs
        strip(s0, 183, a, b, 26.4, bevel=1.3)
    strip(60, 65.5, -28, 22.4, 25.2, bevel=.8, n=4)
    strip(191, 197.6, -35, 35.8, 27.4, 'blued', 1.1, n=4)                          # floor plate
    strip(197, 199.2, -14, 14, 17, 'blued', .8, n=4)
    P([(494, -22, 1.5), (498.5, -31, 1.5), (497, -40, 1.5), (490, -40), (489, -22)], 10, 'blued', .8)     # lug for the catch
    P([(427, -14, 1.5), (424, -24, 1.5), (424, -30, 1.5), (430, -30), (430, -14)], 14, 'blued', .8)
    for u, y in ((-3.4, -14.5), (3.4, -19)):                                       # the top two rounds, side by side
        lathe([(486, 5), (485, 5.6), (483.6, 5.6), (483, 4.9), (482, 5.6), (456, 5.1), (451, 4.3), (447, 4.3)], y, 'brass', u, 14, bevel=0)
        lathe([(447.5, 3.9), (440, 3.7), (434, 2.4), (430.5, .9)], y, 'copper', u, 14, bevel=0)
    slab([(-10, -30), (-10, -21), (10, -21), (10, -30)], 485, 431, 'dark', 0)

    # ======== bolt carrier with its handle
    part('action')
    lathe([(541, 10), (540, 11), (442, 11), (440, 10)], 14.5, 'bare', 1.4, 28)
    P([(538, 7.2, 1), (538, 20, 3), (470, 20, 3), (464, 7.2, 1)], 4, 'bare', .8, 11.4)
    P([(456, 7.4, 1.5), (456, 16, 2.5), (443, 16, 2.5), (443, 7.4, 1.5)], 14, 'bare', 1.2, 17)
    loft_x([(22, 5.6), (24, 6.2), (30, 5.4), (37, 5.6), (41, 6.6), (43.5, 5.8), (44.5, 3.4)], 449, 12, 'bare')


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


SEAT = (0, yy(-90), zz(444))
