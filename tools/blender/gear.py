"""Blades, the Zeus, the grenades and the bolt-on sights. Here X, Y and u are millimetres in the game itself: X back, Y up, u right."""
import bmesh

import kit
import mm
from kit import _object, _prism
from mm import *  # noqa: F403


def turned(rows, mat, n=32, x=0, u=0, sq=2, bevel=0):
    """Round things that stand upright: (Y, radius) from top to bottom."""
    o = upright([(y, x - r, x + r, r) for y, r in rows], mat, n, sq, 0)
    if u:
        for v in o.data.vertices:
            v.co.x += u * mm.S
    o['bevel'] = bevel * mm.S
    return o


def drill(o, holes, r, a, b):
    """Round holes through a wall. holes: (angle, y); a..b: how far from the middle."""
    from mathutils import Vector
    bm = bmesh.new()
    for t, y in holes:
        d = Vector((math.cos(t), math.sin(t), 0))
        e = Vector((-d.y, d.x, 0))
        z = Vector((0, 0, 1))
        c = Vector((0, 0, mm.yy(y)))
        rings = [[bm.verts.new(c + (d * k + e * math.cos(math.tau * i / 14) * r + z * math.sin(math.tau * i / 14) * r) * mm.S) for i in range(14)] for k in (a, b)]
        for i in range(14):
            bm.faces.new((rings[0][i], rings[0][(i + 1) % 14], rings[1][(i + 1) % 14], rings[1][i]))
        bm.faces.new(rings[0])
        bm.faces.new(rings[1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return kit.cut(o, _object(bm, 'x', 0, 1))


# ------------------------------------------------------------------------------------------------ knife
def knife():
    frame(0, 0, .001)
    part('body')

    def blade_row(x, up_, down, t):
        m = 3 + (up_ + down) / 2 * .12
        return x, [(.18, up_), (t, m + 1.7), (t, m - 1.7), (.18, down), (-.18, down), (-t, m - 1.7), (-t, m + 1.7), (-.18, up_)]
    rows = [(-50, 17, -11, 3), (-58, 19, -13, 3), (-66, 20.4, -14.4, 2.9), (-120, 21, -15, 2.8), (-170, 20.6, -14.6, 2.6), (-206, 18.4, -12.4, 2.3), (-236, 14, -8, 1.9), (-256, 9.4, -3.4, 1.3), (-268, 5.4, .6, .7), (-272, 3.4, 2.6, .25)]
    o = skin([blade_row(*r) for r in rows], 'edge', 0)
    teeth = []
    for i in range(9):
        x = -68 - i * 6
        teeth.append([(x, 24), (x - 5, 24), (x - 4.6, 18.6, 1), (x - 1, 18.6, 1)])
        teeth.append([(x, -18), (x - 5, -18), (x - 4.6, -12.6, 1), (x - 1, -12.6, 1)])
    many(o, teeth, 20)
    skin([(x, [(t + .12, 3.9), (t + .12, 2.1), (-t - .12, 2.1), (-t - .12, 3.9)]) for x, t in ((-60, 2.9), (-120, 2.8), (-170, 2.6), (-204, 2.3))], 'bare', 0)   # flat of the ridge
    # guard with curled ends
    P([(-54, 14, 2), (-52, 30, 5), (-60, 41, 3), (-55, 42.6, 2), (-44, 32, 5), (-41, 14, 2), (-41, -8, 2), (-44, -26, 5), (-55, -36.6, 2), (-60, -35, 3), (-52, -24, 5), (-54, -8, 2)], 21, 'chrome', 2.4, seg=3)
    # wrapped handle, swelling and flaring out into the pommel
    prof = [(-42, 12.6), (-36, 13.4), (-20, 14.4), (0, 14.9), (24, 14.4), (46, 13.6), (62, 13.4), (72, 14.4), (80, 16.6), (87, 17.4), (92, 16.4), (94, 13)]
    st = []
    for i, x in enumerate(steps(-42, 94, 68)):
        r = lerp(prof, x)
        st.append((x, 2.6, r, r * .8, 2.3, 0, 0))
    loft(st, 'khaki', 34)
    for x in (-24, -4, 16, 36, 56):
        r = lerp(prof, x) + .5
        loft([(x - 1.1, 2.6, r - .8, r * .8 - .6, 2.3, 0), (x - .5, 2.6, r, r * .8, 2.3, 0), (x + .5, 2.6, r, r * .8, 2.3, 0), (x + 1.1, 2.6, r - .8, r * .8 - .6, 2.3, 0)], 'khaki', 34)
    screw(-31, 3, 4.6, 11.4, (-1, 1), 'chrome')
    pin(82, 3, 3, 27, 'chrome')


# ------------------------------------------------------------------------------------------------ katana
def katana():
    frame(0, 0, .001)
    part('body')

    def mid(x):                                      # the line of the back: a gentle curve upwards
        t = max(0, (-x - 158) / 800)
        return 23 + 84 * t ** 1.75
    top, low = [], []
    xs = steps(-158, -900, 40) + [-915, -930, -940, -948, -953]
    for x in xs:
        b = mid(x)
        t = min(1, (-x - 158) / 742)
        deep = 29 - 6 * t                            # from back to edge
        if x < -900:
            deep *= max(.03, 1 - ((-x - 900) / 54) ** 1.6)
        w = 3.5 - 1.1 * t
        if x < -900:
            w *= max(.1, 1 - ((-x - 900) / 56) ** 2)
        ridge, line = b - deep * .34, b - deep * .72
        k = .42                                      # how thick it still is at the tempered line
        top.append((x, [(w * .55, b), (w, ridge), (w * k, line), (-w * k, line), (-w, ridge), (-w * .55, b)]))
        low.append((x, [(w * k, line + .02), (.1, b - deep), (-.1, b - deep), (-w * k, line + .02)]))
    skin(top, 'bare', 0)
    skin(low, 'edge', 0)
    # collar, washers, guard
    y = 10
    loft([(-184, y + 1, 15.4, 4.4, 5, 0), (-182, y + 1, 16, 5, 5, 0), (-160, y, 17, 5.6, 5, 0), (-158, y, 17, 5.6, 5, 0)], 'gold', 28)
    for x in (-158, -148):
        loft([(x - 1, y, 22, 13, 2.2, 0), (x + 1, y, 22, 13, 2.2, 0)], 'gold', 32)
    g = loft([(-157, y, 38, 34, 2.1, 0), (-155.6, y, 39.4, 35.4, 2.1, 0), (-150.6, y, 39.4, 35.4, 2.1, 0), (-149, y, 38, 34, 2.1, 0)], 'blued', 48)
    around(g, 4, [(-162, -144, 13)], 25, 33, y, pi / 4)
    around(loft([(-157.6, y, 36, 32, 2.1, 0), (-148.4, y, 36, 32, 2.1, 0)], 'blued', 40), 16, [(-162, -144, 3)], 33, 38, y)
    # handle: ray skin under crossed cord
    def grip_(x, out=0):
        w = 1 - .1 * math.sin(pi * (x + 146) / 280)
        return (x, y + (x + 146) * -.012, 18.6 * w + out, 12.6 * w + out, 2.4, 0)
    loft([grip_(x) for x in steps(-146, 132, 30)], 'skin', 32)
    step = 21.4
    for lean, out in ((1, 2.2), (-1, 3)):
        o = loft([grip_(x, out) for x in steps(-136, 122, 30)], 'cord', 32)
        bm = bmesh.new()
        for i in range(-1, 13):
            a = -136 + i * step
            pts = [(a, -20), (a + 11, -20), (a + 11 + lean * step, 40), (a + lean * step, 40)]
            b = _prism(side([(q, v + 0) for q, v in pts]), 90 * mm.S, 0)
            vs = [bm.verts.new(v.co) for v in b.verts]
            b.verts.index_update()
            for f in b.faces:
                bm.faces.new([vs[v.index] for v in f.verts])
            b.free()
        kit.cut(o, _object(bm, 'x', 0, 1), 'INTERSECT')
        o['bevel'] = .5 * mm.S
    loft([grip_(-147, 2.4), grip_(-145, 3.4), grip_(-134, 3.4), grip_(-132, 2.4)], 'blued', 36)
    loft([grip_(120, 2.4), grip_(122, 3.6), grip_(134, 3.4), (140, y - 3.4, 18, 12, 2.4, 0), (143, y - 3.4, 12, 8, 2.4, 0)], 'blued', 36)
    for s in (-1, 1):
        for x in (-86, 60):
            rod((x - 11, y, s * 12.4), (x + 11, y - .4, s * 12.4), 3, 'gold', 10, 2)


# ------------------------------------------------------------------------------------------------ Zeus
def zeus():
    frame(0, 0, .001)
    part('body')
    # boxy shell: faceted nose, stepped top
    sec = lambda w, lo, hi, c=6: [(w - c, lo), (w, lo + c), (w, hi - c * 1.2), (w - c * 1.2, hi), (-w + c * 1.2, hi), (-w, hi - c * 1.2), (-w, lo + c), (-w + c, lo)]
    skin([(-140, sec(19, 1, 46)), (-136, sec(21, -1, 49)), (-96, sec(22.6, -4, 53)), (-60, sec(22.6, -6, 55)), (40, sec(22, -8, 56)), (62, sec(21, -4, 55)), (72, sec(18, 6, 50))], 'zeus', 1.6)
    for s in (-1, 1):
        for r, k in ((12.4, .8), (9.6, 1.8), (6.4, 2.6)):
            pin(-88, 26, r, 1.6, 'zeus' if r != 9.6 else 'black', s * (22 + k), 28)
        P([(-46, 44, 2), (-6, 44, 2), (-6, 27, 2), (-46, 27, 2)], 2, 'black', .7, s * 22.2)
        P([(-43, 41.4, 1), (-9, 41.4, 1), (-9, 29.6, 1), (-43, 29.6, 1)], 1.6, 'zlit', .3, s * 23)
        for i in range(5):
            P([(-41 + i * 6.8, 41), (-37.6 + i * 6.8, 41), (-39.6 + i * 6.8, 37.4), (-43 + i * 6.8, 37.4)], .8, 'black', 0, s * 24)
        P([(-56, 48, 3), (-54, 18, 4), (8, 18, 6), (22, 6, 6), (64, 6, 4), (64, 0, 3), (18, 0, 5), (4, 12, 6), (-60, 12, 3), (-62, 48, 3)], 2.4, 'zeus', 1, s * 21.8)
        P([(26, 44, 3), (44, 45, 3), (44, 32, 4), (36, 24, 4), (28, 34, 3)], 3, 'black', 1, s * 21.8)
        rod((34, 39, s * 22), (34, 39, s * 27), 4.4, 'gsteel', 16)
        rod((30, 39, s * 26), (46, 38, s * 26), 3, 'gsteel', 12)
        for x, y in ((-122, 8), (-122, 42), (56, 14)):
            screw(x, y, 2.4, 20.6, (s,), 'gsteel')
    P([(-92, 53, 3), (-86, 60, 4), (-62, 61, 4), (-54, 54, 3)], 21, 'zeus', 2)
    P([(28, 54, 2), (31, 62, 2), (40, 62, 2), (42, 54, 2)], 18, 'black', 1.2)
    P([(-80, 60, 1), (-78, 64, 1), (-70, 64, 1), (-68, 60, 1)], 4, 'zlit', .5)
    # light under the nose, striped module, trigger, guard
    P([(-126, 2, 3), (-60, 0, 3), (-60, -14, 5), (-108, -10, 5), (-126, -4, 3)], 30, 'gsteel', 2.4)
    P([(-62, 0, 3), (-46, 0, 3), (-46, -28, 5), (-60, -28, 5)], 24, 'nickel', 2)
    pin(-54, -20, 3.4, 26, 'dark')
    P([(-46, -4, 2), (6, -6, 2), (8, -26, 4), (-46, -28, 3)], 29, 'black', 2)
    for s in (-1, 1):
        for i in range(5):
            P([(-42 + i * 9.4, -8), (-37.6 + i * 9.4, -8), (-41.6 + i * 9.4, -24.6), (-46 + i * 9.4 + (4 if i == 0 else 0), -24.6)], .9, 'zlit', 0, s * 14.8)
    P([(4, -20, 2), (46, -22, 2), (46, -29, 2), (6, -27, 3)], 14, 'zeus', 2)
    P([(8, -6, 2), (18, -6, 2), (19, -24, 3), (12, -25, 3)], 11, 'gsteel', 2.6, seg=3)
    # tall handle, pale strap down its front
    g = [(-2, 20, 74, 14), (-14, 21, 69, 14.6), (-30, 23, 67, 15), (-54, 26, 70, 15.2), (-80, 29.6, 74, 15.4), (-106, 33, 78, 15.6), (-122, 35, 80, 15.4), (-127, 37, 79, 14.4)]
    upright(g, 'zeus', 34, 3.2, 8)
    patch(g, [[(0, -28), (32, -28), (44, -122), (0, -122)]], 'gsteel', .9, sq=3.2, lean=8)
    patch(g, [[(38, -30, 6), (64, -30, 7), (73, -114, 7), (50, -114, 6)]], 'gcheck', .8, sq=3.2, lean=8)
    pin(56, -72, 6, 33.6, 'black', n=22)
    # the cartridge: a glowing green block, the two darts behind its doors
    part('mag')
    Y = 25
    P([(-160, Y - 17, 3), (-160, Y + 17, 3), (-128, Y + 19, 2), (-100, Y + 17, 2), (-100, Y - 17, 2), (-128, Y - 19, 2)], 34, 'zlit', 2, seg=3)
    for s in (-1, 1):
        P([(-162, Y + s * 15, 1), (-162, Y + s * 2, 1), (-158, Y + s * 2, 1), (-158, Y + s * 15, 1)], 27, 'zglow', .8)
        P([(-150, Y + s * 20, 1), (-150, Y + s * 13, 1), (-138, Y + s * 13, 1), (-138, Y + s * 20, 1)], 12, 'gsteel', 1)
        box(-146, -132, Y - 11, Y + 11, 2, 'gsteel', .6, s * 17.4)
    return {'muzzle': at(-164, 25), 'sight': yy(64), 'top': yy(56), 'dot': 0, 'act': [0, .025, -.12]}


# ------------------------------------------------------------------------------------------------ grenades
def fuze(top, reach, mat='olivemetal', side_=16):
    """Head, long lever and pull ring. reach: how far down the lever hangs; side_: how far out the body is."""
    turned([(top + 9, 9), (top + 7, 10), (top - 4, 10)], 'gsteel', 20)
    box(-7, 7, top + 6, top + 19, 19, mat, 1.4, 0, 2)
    y = top
    pts = [(8, y + 18), (12, y + 22), (-4, y + 24), (-12, y + 21), (-side_ - 7, y + 4), (-side_ - 9, y - 6), (-side_ - 7, reach), (-side_ - 5, reach), (-side_ - 6.6, y - 6), (-side_ - 4.6, y + 3), (-10, y + 17), (-6, y + 18)]
    bm = bmesh.new()                                 # the lever lies across: drawn in (u, y), with a depth along z
    rings = [[bm.verts.new(mm.B(u * mm.S, mm.yy(v), mm.zz(x))) for u, v in pts] for x in (-5.6, 5.6)]
    mm._tube(bm, rings, mat, .6)
    rod((-9, y + 15, 3), (9, y + 15, 3), 1.5, 'nickel', 10)
    from mathutils import Matrix
    r = hoop(0, 0, 11.4, 1.9, 1.9, 'nickel', n=26)   # ring
    r.data.transform(Matrix.Rotation(.5, 4, 'Z') @ Matrix.Rotation(.25, 4, 'X'))
    r.data.transform(Matrix.Translation(mm.B(14 * mm.S, mm.yy(y + 8), mm.zz(10))))


def grenades():
    frame(0, 0, .001)
    part('he')
    turned([(35.6, 9), (34, 13.6), (30, 20.6), (22, 28.4), (12, 33.6), (0, 35.8), (-12, 33.8), (-22, 28.4), (-30, 20.4), (-34, 13), (-36, 6)], 'cast', 40)
    turned([(5.6, 36), (5, 36.5), (-3.4, 36.5), (-4, 36)], 'yellow', 40)
    turned([(44, 10.4), (34, 11), (32, 13)], 'gsteel', 24)
    fuze(40, -14, 'olivemetal', 27)
    for kind, band in (('flash', 'teal'), ('decoy', 'red')):
        part(kind)
        o = turned([(44, 24.4), (43, 25.4), (-43, 25.4), (-44, 24.4)], 'tanpaint', 36)
        # the band is its own ring, a hair fatter
        holes = [(math.tau * i / 6 + (.52 if j % 2 else 0), 24 - j * 24) for j in range(3) for i in range(6)]
        drill(o, holes, 6.8, 18, 32)
        b = turned([(11, 25.4), (10.6, 25.9), (-10.6, 25.9), (-11, 25.4)], band, 36)
        drill(b, [h for h in holes if h[1] == 0], 6.8, 18, 32)
        turned([(42, 19.6), (-42, 19.6)], 'blued', 24)
        for y in (24, 0, -24):
            turned([(y + 5, 20.4), (y - 5, 20.4)], 'yellow' if kind == 'flash' and y else 'red' if kind == 'flash' else 'gsteel', 24)
        for a, b_ in ((58, 40), (-40, -58)):
            turned([(a, 27.4), (a - 2.4, 30.4), (b_ + 2.4, 30.4), (b_, 27.4)], 'tanpaint', 6, sq=2)
        turned([(62, 12), (57, 15)], 'gsteel', 22)
        fuze(60, -22, 'gunblue', 23)
    part('smoke')
    turned([(56, 24), (55, 27), (51, 27.6), (50, 27), (-51, 27), (-52, 27.6), (-55, 27), (-56, 24)], 'white', 40)
    for y in (34, -36):
        turned([(y + 6, 27.2), (y + 5.6, 27.5), (y - 5.6, 27.5), (y - 6, 27.2)], 'fire', 40)
    turned([(63, 11), (55, 15)], 'gsteel', 22)
    fuze(60, -30, 'olivemetal', 21)
    part('molotov')
    turned([(97, 9.6), (96, 11), (90, 11), (89, 9.6), (66, 10.4), (52, 15), (42, 23), (34, 28), (26, 29.6), (-50, 29.6), (-54, 28), (-55, 22)], 'glass', 40)
    o = turned([(22, 29.7), (21.6, 30.1), (-42, 30.1), (-42.4, 29.7)], 'label', 40)
    bm = _prism(side([(-60, 60), (60, 60), (60, -80), (-60, -80)]), 60 * mm.S, (22 + 30) * mm.S)
    kit.cut(o, _object(bm, 'x', 0, 1))
    # soaked rag stuffed in the neck, hanging over one side
    loft([(0, 92, 5, 7, 2.2, 90), (0, 100, 7.4, 8.4, 2.4, 90), (1, 108, 8.6, 9, 2.4, 90), (0, 116, 8, 9.6, 2.2, 80), (2, 123, 8.4, 8, 2.4, 50)], 'rag', 20)
    skin([(-7, [(-3, 118), (8, 126), (17, 122), (22, 108), (23, 88), (21, 66), (17, 65), (16, 88), (14, 106), (6, 114)]), (0, [(-4, 120), (9, 128), (20, 124), (26, 109), (28, 86), (25, 60), (18, 58), (18, 87), (16, 107), (6, 116)]),
          (8, [(-3, 117), (8, 125), (17, 121), (23, 107), (24, 90), (23, 70), (18, 69), (17, 88), (14, 105), (6, 113)])], 'rag', .8)


GRENADES = ['he', 'flash', 'smoke', 'molotov', 'decoy']


# ------------------------------------------------------------------------------------------------ sights
def reddot():
    """Y = 0 is where it stands on the gun; the middle of the glass is at 36, the hole is 17.6 wide."""
    frame(0, 0, .001)
    part('body')
    P([(-26, 0), (-26, 8, 2), (-20, 12, 3), (20, 12, 3), (26, 8, 2), (26, 0)], 24, 'black', 1.5)
    P([(-20, 1), (-20, 7.5, 2), (20, 7.5, 2), (20, 1)], 31, 'blued', 2)
    for x in (-12, 12):
        pin(x, 4.5, 3.8, 35, 'gsteel', n=6)
        pin(x, 4.5, 2, 36.4, 'dark')
    P([(-14, 10), (-11, 20, 3), (11, 20, 3), (14, 10)], 16, 'black', 1.5)
    o = ringed([(23.5, 19.8, 17.8), (22, 21, 17.6), (13, 21, 17.6), (11, 20, 17.6), (-11, 20, 17.6), (-13, 21, 17.6), (-22, 21, 17.6), (-24, 19.8, 17.8)], 36, 'black')
    for k in range(18):
        a = math.tau * k / 18
        rod((-20.6, 36 + math.sin(a) * 20.8, math.cos(a) * 20.8), (-14.6, 36 + math.sin(a) * 20.8, math.cos(a) * 20.8), .9, 'black', 6)
    up(0, 0, 54, 62, 8.4, 'blued', 24)
    up(0, 0, 62, 63.4, 6.4, 'black', 20)
    box(-5, 5, 63, 64, 1.4, 'dark', .2)
    knob(0, 36, 19, 28, 9.6, 'blued', 24)
    knob(0, 36, 28, 31, 7, 'black', 20)
    for x in (-17, 17):
        box(x - 2, x + 2, 15, 18, 22, 'black', .6)


def optic():
    """The scope a survivor can buy; it stands on the gun at Y = 0 with its middle at 26."""
    frame(0, 0, .001)
    part('body')
    scope(30, 62, -112, 14, 19, 25, (-24, 24), -2, 'black', 30, 40, 0, 26)


def attachments():
    """The six things the gun shop bolts on. Each is made round the spot where it is fixed: see tools/blender/spots.py."""
    frame(0, 0, .001)
    part('comp')                                                                                                     # X = 0 is the gun's muzzle, forward is negative
    o = lathe([(16, 13), (12, 15), (-44, 15), (-48, 13)], 0, 'gsteel', n=28, bore=42, bevel=.6)
    many(o, [[(-8 - i * 13, 2), (-8 - i * 13, 22), (-15 - i * 13, 24), (-15 - i * 13, 4)] for i in range(3)], 60)
    around(lathe([(17, 16), (8, 16)], 0, 'black', n=28, bevel=.6), 8, [(6, 19, 3)], 14, 19)
    part('barrel')
    lathe([(18, 11), (14, 13.4), (2, 13.4), (0, 10), (-78, 9.4), (-80, 11), (-96, 11), (-98, 9.6)], 0, 'blued', n=26, bore=60, bevel=.5)
    around(lathe([(-10, 11.4), (-68, 10.8)], 0, 'blued', n=26, bevel=.3), 6, [(-64, -14, 3.6)], 9.6, 14)
    part('laser')                                                                                                    # u = 0 is the side of the gun
    P([(-34, 11, 3), (-30, 14, 3), (34, 14, 4), (34, -12, 4), (-30, -12, 3), (-34, -9, 3)], 20, 'black', 1.8, 11, seg=3)
    box(-20, 22, 13, 17, 10, 'gsteel', 1.4, 11)
    lathe([(-32, 6.4), (-39, 6.4), (-40, 5.4)], 2, 'gsteel', 11, 20, bore=6)
    lathe([(-37.4, 4), (-38.6, 4)], 2, 'red', 11, 16, bevel=0)
    knob(18, 1, 20, 24, 5.4, 'gsteel')
    for i in range(4):
        box(-20 + i * 7, -17 + i * 7, -8, 9, 2, 'dark', .5, 21)
    P([(-14, 6, 2), (20, 6, 2), (20, -6, 2), (-14, -6, 2)], 6, 'gsteel', 1.2, 0)
    part('grip')                                                                                                     # Y = 0 is the underside of the fore-end
    P([(-34, 5, 2), (34, 5, 2), (34, -9, 3), (-34, -9, 3)], 25, 'black', 2)
    g = [(-6, -20, 20, 12), (-16, -18, 17, 13), (-30, -17, 15, 14), (-48, -16, 15, 14.4), (-66, -17, 16, 14), (-84, -18, 18, 14.6), (-92, -17, 17, 13.6)]
    upright(g, 'gpoly', 30, 2.6, 0)
    patch(g, [[(-40, -24 - i * 9), (40, -24 - i * 9), (40, -28.6 - i * 9), (-40, -28.6 - i * 9)] for i in range(6)], 'gcheck', 1, sq=2.6)
    pin(0, -2, 5, 30, 'gsteel')
    part('extmag')                                                                                                   # one unit wide, deep and high: stretched to the magazine
    P([(-30, 6, 3), (30, 6, 3), (32, -38, 3), (-32, -38, 3)], 60, 'black', 3, seg=3)
    P([(-34, -34, 3), (34, -34, 3), (35, -46, 5), (-35, -46, 5)], 66, 'black', 3, seg=3)
    for s in (-1, 1):
        for i in range(3):
            box(-22, 22, -28 + i * 10, -23 + i * 10, 3, 'gsteel', 1, s * 30)
    part('quick')                                                                                                    # a rubber thumb shelf; u = 0 is the side of the gun
    P([(-26, 6, 5), (20, 9, 5), (30, 4, 4), (28, -9, 4), (-22, -8, 5)], 6, 'sand', 1.6, 2, seg=3)
    flat([(-22, 2), (-18, 15), (22, 15), (28, 2)], -8, -3, 'sand', 1.4)
    for i in range(4):
        box(-14 + i * 9, -9 + i * 9, -3, 4, 1.4, 'dark', .4, 5)


ATTACH = ['comp', 'barrel', 'laser', 'grip', 'extmag', 'quick']
GEAR = {'knife': knife, 'katana': katana, 'zeus': zeus, 'nade': grenades, 'reddot': reddot, 'optic': optic, 'attach': attachments}
