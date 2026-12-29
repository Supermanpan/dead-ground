"""Building with real measurements. X is millimetres back from the front of the gun, Y millimetres above the middle
of the barrel, u millimetres to the right. frame() says how big it becomes and where the gun sits in the game."""
import math

import bmesh

import kit
from kit import B, _object, _prism, add, part  # noqa: F401  (part is used by the guns)

S, X0, Y0 = .0012, 0, 0
pi = math.pi


def frame(x0, y0, s=.0012):
    global S, X0, Y0
    S, X0, Y0 = s, x0, y0
    kit.ROUND = 3


def zz(x):
    return (x - X0) * S


def yy(y):
    return y * S + Y0


def at(x, y, u=0):
    """A spot on the gun in the game's own axes."""
    return [round(u * S, 4), round(yy(y), 4), round(zz(x), 4)]


def side(pts):
    return [(zz(p[0]), yy(p[1]), *(q * S for q in p[2:])) for p in pts]


def P(pts, w, mat, bevel=.8, x=0, holes=(), seg=2):
    """A side outline with a thickness."""
    if seg == 2 and max(max(p[i] for p in pts) - min(p[i] for p in pts) for i in (0, 1)) < 40:
        seg = 1
    return kit.P(side(pts), w * S, mat, bevel * S, x * S, [side(h) for h in holes], seg)


def box(x0, x1, y0, y1, w, mat, bevel=.8, x=0, r=0):
    return P([(x0, y0, r), (x0, y1, r), (x1, y1, r), (x1, y0, r)], w, mat, bevel, x)


def lathe(steps, y, mat, x=0, n=24, bore=0, bevel=.4, sx=1):
    """Round parts along the barrel, from back to front: (X, radius)."""
    if bore > 4:                                                                                                     # nothing to see down there
        f, r = steps[-1]
        kit.lathe([(zz(f + bore * .8), r * .61 * S), (zz(f + bore * .8 - .6), r * .61 * S)], yy(y), 'dark', x * S, 16, 0, 0, sx)
    return kit.lathe([(zz(a), r * S) for a, r in steps], yy(y), mat, x * S, n, bore * S, bevel * S, sx)


def pin(x, y, r, w, mat='steel', at_=0, n=12):
    return kit.pin(zz(x), yy(y), r * S, w * S, mat, at_ * S, n)


def up(u, x, y0, y1, r, mat, n=12):
    return kit.up(u * S, zz(x), yy(y0), yy(y1), r * S, mat, n)


def screw(x, y, r, half, sides=(-1, 1), mat='steel', turn=.6):
    """A slotted screw head on the side."""
    for s in sides:
        o = pin(x, y, r, 1.2, mat, s * half, 14)
        c, d = math.cos(turn), math.sin(turn)
        notch(o, [(x + c * r * 1.2 - d * r * .16, y + d * r * 1.2 + c * r * .16), (x - c * r * 1.2 - d * r * .16, y - d * r * 1.2 + c * r * .16),
                  (x - c * r * 1.2 + d * r * .16, y - d * r * 1.2 - c * r * .16), (x + c * r * 1.2 + d * r * .16, y + d * r * 1.2 - c * r * .16)], 1, s * (half + .75))


def rivet(x, y, r=3, half=15.5, mat='blued', sides=(-1, 1)):
    for s in sides:
        bm = bmesh.new()
        rows = [[bm.verts.new(B(s * (half + out) * S, yy(y) + math.sin(math.tau * i / 10) * r * rr * S, zz(x) + math.cos(math.tau * i / 10) * r * rr * S)) for i in range(10)]
                for rr, out in ((1, -.1), (.92, .6), (.5, 1.1))]
        for a, b in zip(rows, rows[1:]):
            for i in range(10):
                bm.faces.new((a[i], a[(i + 1) % 10], b[(i + 1) % 10], b[i]))
        bm.faces.new(rows[-1])
        bm.faces.new(rows[0][::-1])
        add(_object(bm, mat, 0, 1))


def loft(rows, mat, n=32, bevel=0):
    """A shape swept through slices: (x, y) of the middle, half height, half width, squareness (2 = oval), lean in degrees
    (0 upright slice, 90 flat), how much narrower the top is."""
    bm = bmesh.new()
    rings = []
    for cx, cy, h, w, sq, lean, *more in rows:
        thin, a, ring = (more[0] if more else 0), math.radians(lean), []
        for i in range(n):
            t = math.tau * i / n
            c, s = math.cos(t), math.sin(t)
            u = math.copysign(abs(c) ** (2 / sq), c) * w
            v = math.copysign(abs(s) ** (2 / sq), s) * h
            u *= 1 - thin * v / h
            ring.append(bm.verts.new(B(u * S, yy(cy + v * math.cos(a)), zz(cx + v * math.sin(a)))))
        rings.append(ring)
    return _tube(bm, rings, mat, bevel)


def _tube(bm, rings, mat, bevel, close=True):
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if close:
        bm.faces.new(rings[0])
        bm.faces.new(rings[-1][::-1])
    return add(_object(bm, mat, bevel * S, 1))


def along(top, low, wide, xs, mat, sq=3, n=36, thin=0, bevel=0, end=0):
    """A long shape given by its upper edge, lower edge and half width as curves over X. end rounds its two ends off."""
    rows = []
    for x in xs:
        e = min(1, min(x - xs[0], xs[-1] - x) / end) if end else 1
        e = 1 - (1 - e) ** 2
        t, b = lerp(top, x) - (1 - e) * 1.6, lerp(low, x) + (1 - e) * 1.6
        rows.append((x, (t + b) / 2, (t - b) / 2, lerp(wide, x) - (1 - e) * 1.6, lerp(sq, x) if isinstance(sq, list) else sq, 0, thin))
    return loft(rows, mat, n, bevel)


def upright(rows, mat, n=28, sq=3, lean=0, close=.8):
    """A handle: rows from top to bottom of (Y, X of its front, X of its back, half width). lean tips the slices."""
    out = []
    for y, f, b, w, *more in rows:
        out.append(((f + b) / 2, y, (b - f) / 2, w, more[0] if more else sq, 90 - lean, 0))
    return loft(out, mat, n)


def patch(rows, outlines, mat, out=.8, n=34, sq=3, lean=0, bevel=.3):
    """Panels that follow a handle made with upright(): the same handle a little fatter, kept only inside the outlines."""
    o = upright([(y, f - out * .3, b + out * .3, w + out, *m) for y, f, b, w, *m in rows], mat, n, sq, lean)
    bm = bmesh.new()
    for pts in outlines:
        b = _prism(side(pts), 90 * S, 0)
        vs = [bm.verts.new(v.co) for v in b.verts]
        b.verts.index_update()
        for f in b.faces:
            bm.faces.new([vs[v.index] for v in f.verts])
        b.free()
    kit.cut(o, _object(bm, 'x', 0, 1), 'INTERSECT')
    o['bevel'] = bevel * S
    return o


def skin(rows, mat, bevel=0):
    """Joins cross-sections: each row is (X, [(u, Y), ...]) with the same number of points."""
    bm = bmesh.new()
    return _tube(bm, [[bm.verts.new(B(u * S, yy(y), zz(x))) for u, y in pts] for x, pts in rows], mat, bevel)


def slab(section, x0, x1, mat, bevel=.6):
    """A cross-section (u, Y) pulled along the gun."""
    bm = bmesh.new()
    return _tube(bm, [[bm.verts.new(B(u * S, yy(v), zz(x))) for u, v in section] for x in (x0, x1)], mat, bevel)


def house(w, low, top, c1=2, c2=2, foot=0):
    """Cross-section of a slide or receiver: flat sides, sloped shoulders. c1 across, c2 down."""
    return [(w, low + foot), (w, top - c2), (w - c1, top), (-w + c1, top), (-w, top - c2), (-w, low + foot), (-w + foot, low), (w - foot, low)] if foot else \
        [(w, low), (w, top - c2), (w - c1, top), (-w + c1, top), (-w, top - c2), (-w, low)]


def notch(o, pts, w, x=0):
    """Takes an outline out of a part."""
    return kit.cut(o, _object(_prism(side(pts), w * S, x * S), 'x', 0, 1))


def many(o, outlines, w, x=0):
    """The same with many outlines that do not touch each other, in one go."""
    bm = bmesh.new()
    for pts in outlines:
        b = _prism(side(pts), w * S, x * S)
        vs = [bm.verts.new(v.co) for v in b.verts]
        b.verts.index_update()
        for f in b.faces:
            bm.faces.new([vs[v.index] for v in f.verts])
        b.free()
    return kit.cut(o, _object(bm, 'x', 0, 1))


def press(o, outlines, depth, half, sides=(-1, 1)):
    """Presses outlines into the sides of a part that reaches `half` from the middle."""
    for s in sides:
        many(o, outlines, 20, s * (half - depth + 10))
    return o


def bars(x0, x1, n, y0, y1, fill=.5, lean=0):
    """Outlines of a row of grooves, for press()."""
    step = (x1 - x0) / n
    return [[(x0 + i * step + lean, y1), (x0 + (i + fill) * step + lean, y1), (x0 + (i + fill) * step, y0), (x0 + i * step, y0)] for i in range(n)]


def lines(xa, xb, y0, y1, n, fill=.5):
    """The same lying down."""
    step = (y1 - y0) / n
    return [[(xa, y0 + i * step), (xb, y0 + i * step), (xb, y0 + (i + fill) * step), (xa, y0 + (i + fill) * step)] for i in range(n)]


def lerp(table, x):
    if not isinstance(table, (list, tuple)):
        return table
    if x <= table[0][0]:
        return table[0][1]
    for (a, va), (b, vb) in zip(table, table[1:]):
        if x <= b:
            t = (x - a) / (b - a)
            return va + (vb - va) * (t * t * (3 - 2 * t) * .5 + t * .5)
    return table[-1][1]


def steps(a, b, n):
    return [a + (b - a) * i / n for i in range(n + 1)]


def rail(x0, x1, y, w=21, mat='blued', down=False, u=0, pitch=10):
    """A sight rail with slots, its foot at y."""
    s, n = (-1 if down else 1), max(1, round((x1 - x0) / pitch))
    st = (x1 - x0) / n
    pts = [(x0, y)]
    for i in range(n):
        x = x0 + i * st
        pts += [(x, y + s * 5.6), (x + st * .54, y + s * 5.6), (x + st * .54, y + s * 2.8), (x + st, y + s * 2.8)]
    P(pts + [(x1, y)], w, mat, .4, u, seg=1)
    box(x0 + .5, x1 - .5, y - s * .5, y + s * 1.6, w * .72, mat, .3, u)


def guard(x0, x1, y, drop, w=11, mat='blued', thick=2.4, square=False, lean=0):
    """A trigger guard: from x0 (front) to x1 (back), hanging `drop` below y."""
    r = 6 if square else 12
    P([(x0, y + 1), (x0 + lean, y - drop, r), (x1 - 2, y - drop, r + 3), (x1, y + 1)], w, mat, 1.1,
      holes=[[(x0 + thick, y + 4), (x0 + thick + lean, y - drop + thick, r - 2), (x1 - 2 - thick, y - drop + thick, r + 1), (x1 - thick, y + 4)]])


def blade(x, y, l=22, w=6.5, mat='steel', curve=5):
    """A trigger. x: its middle at the top."""
    P([(x + 5, y + 2), (x + 4, y - l * .35, 6), (x - curve + 1, y - l, 1.6), (x - curve - 1.6, y - l + 1, 1.6), (x - .6, y - l * .42, 8), (x - 4, y + 2)], w, mat, 1.4, seg=3)


def magazine(x, y, tilt, bend, length, depth, w, mat='maga', ribs=(), foot=(3, 6), n=10, seam=False, taper=1, floor=None, bevel=1.6, rib_from=.12, rib_to=.9, rib=3, grow=1.6):
    """A magazine from its mouth (x, y) downwards. tilt: degrees its foot swings forward; bend: radius of its curve (0 = straight).
    Returns where a point lies: f(mm down, mm towards the back)."""
    a0 = math.radians(tilt)

    def spot(s, off):
        if bend:
            a = a0 + s / bend
            return x + bend * (math.cos(a) - math.cos(a0)) + off * math.cos(a), y - bend * (math.sin(a) - math.sin(a0)) - off * math.sin(a)
        return x - s * math.sin(a0) + off * math.cos(a0), y - s * math.cos(a0) - off * math.sin(a0)

    def strip(s0, s1, a, b, wide, m=mat, bv=.8, k=n, u=0):
        k = k if bend else 1
        g = lambda s: 1 + (taper - 1) * s / length
        l = [spot(s0 + (s1 - s0) * i / k, b * g(s0 + (s1 - s0) * i / k)) for i in range(k + 1)]
        r = [spot(s0 + (s1 - s0) * i / k, a * g(s0 + (s1 - s0) * i / k)) for i in range(k + 1)]
        return P(l + r[::-1], wide, m, bv, u, seg=2)
    h = depth / 2
    strip(0, length, -h, h, w, bv=bevel)
    for c in ribs:
        strip(length * rib_from, length * rib_to, c * depth - rib / 2, c * depth + rib / 2, w + grow, bv=1)
    if seam:
        strip(length * .1, length - 2, h - 5, h + .8, w + .8, bv=.8)
    if foot:
        strip(length - 1, length + foot[1], -h - foot[0], h + foot[0] * .7, w + 3, floor or mat, 1.2, 2)
    spot.strip = strip
    return spot


def rounds(x, y, l=30, r=4.8, tilt=0, rifle=False, u=3):
    """The top two cartridges of a magazine. x: their back end."""
    for s, d in ((-1, 0), (1, -r * .95)):
        if rifle:
            lathe([(x, r), (x - l * .1, r), (x - l * .1 - .4, r * .86), (x - l * .14, r), (x - l * .62, r * .93), (x - l * .7, r * .62), (x - l * .77, r * .6)], y + d, 'brass', s * u, 12, bevel=0)
            lathe([(x - l * .77, r * .56), (x - l * .9, r * .45), (x - l, r * .1)], y + d, 'copper', s * u, 12, bevel=0)
        else:
            lathe([(x, r), (x - l * .06, r), (x - l * .08, r * .85), (x - l * .12, r), (x - l * .64, r * .98)], y + d, 'brass', s * u, 12, bevel=0)
            lathe([(x - l * .64, r * .9), (x - l * .86, r * .72), (x - l, r * .25)], y + d, 'copper', s * u, 12, bevel=0)


def ring_pts(r, n, x=0, y=0, a0=0):
    return [(x + math.cos(a0 + math.tau * i / n) * r, y + math.sin(a0 + math.tau * i / n) * r) for i in range(n)]


def hexes(o, x0, x1, y, r, count):
    """Presses a ring of notches into a round part."""
    return o


def ears(x, y, r, l=8, t=2, mat='blued', gap=60, u=0):
    """Two curved wings round a sight, open at the top."""
    for s in (-1, 1):
        arc = [math.radians(a) for a in range(-70, 91 - gap // 2 + 1, 15)]
        ring = [(u + s * math.cos(a) * r, y + math.sin(a) * r) for a in arc] + [(u + s * math.cos(a) * (r - t), y + math.sin(a) * (r - t)) for a in arc[::-1]]
        slab(ring, x + l / 2, x - l / 2, mat, .4)


def hoop(x, y, r, t=1.6, l=6, mat='blued', u=0, n=20):
    """A closed ring round a sight."""
    bm = bmesh.new()
    prof = [(r + t, -l / 2), (r + t, l / 2), (r, l / 2), (r, -l / 2)]
    rows = [[bm.verts.new(B((u + math.cos(a) * q) * S, yy(y + math.sin(a) * q), zz(x + d))) for q, d in prof] for a in (math.tau * i / n for i in range(n))]
    for i in range(n):
        for j in range(4):
            bm.faces.new((rows[i][j], rows[(i + 1) % n][j], rows[(i + 1) % n][(j + 1) % 4], rows[i][(j + 1) % 4]))
    return add(_object(bm, mat, .35 * S, 1))


def knob(x, y, u0, u1, r, mat='steel', n=16, dome=True):
    """A round knob pointing out to one side."""
    bm = bmesh.new()
    prof = [(u0, r), (u0 + (u1 - u0) * .8, r), (u1, r * .7)] if dome else [(u0, r), (u1, r)]
    return _tube(bm, [[bm.verts.new(B(u * S, yy(y + math.sin(math.tau * i / n) * q), zz(x + math.cos(math.tau * i / n) * q))) for i in range(n)] for u, q in prof], mat, .4)


def rod(a, b, r, mat='steel', n=12, r2=None):
    """A round rod between two spots given as (X, Y, u)."""
    from mathutils import Vector
    p, q = (Vector(B(v[2] * S, yy(v[1]), zz(v[0]))) for v in (a, b))
    d = (q - p).normalized()
    e = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized()
    f = d.cross(e)
    bm = bmesh.new()
    return _tube(bm, [[bm.verts.new(c + (e * math.cos(math.tau * i / n) + f * math.sin(math.tau * i / n)) * k * S) for i in range(n)] for c, k in ((p, r), (q, r if r2 is None else r2))], mat, .4)


def scope(y, eye, front, tube=15, eye_r=20, front_r=24, mount=(), base=20, mat='blued', eye_len=36, front_len=52, turret=None, w=30):
    """A rifle scope from its eyepiece (X = eye, at the back) to its front glass."""
    m = turret or (eye + front) / 2
    lathe([(eye, eye_r - 1), (eye - 2, eye_r), (eye - eye_len * .3, eye_r), (eye - eye_len * .34, eye_r - 1), (eye - eye_len * .5, eye_r - 1), (eye - eye_len * .54, eye_r), (eye - eye_len * .72, eye_r), (eye - eye_len, tube), (front + front_len, tube), (front + front_len * .62, front_r), (front + 1.5, front_r), (front, front_r - 1)], y, mat, n=32, bore=3)
    lathe([(eye + .4, eye_r - 3), (eye - .4, eye_r - 3)], y, 'lens', n=28, bevel=0)
    lathe([(front + 2.8, front_r - 3.4), (front + 2, front_r - 3.4)], y, 'lens', n=28, bevel=0)
    box(m - 15, m + 15, y - tube - 1, y + tube + 1, tube * 2 + 2, mat, 3, r=5)
    for ks in (0, 1, 2):
        if ks == 0:
            up(0, m, y + tube, y + tube + 11, 10.5, mat, 24)
            up(0, m, y + tube + 11, y + tube + 14, 9, mat, 24)
        else:
            s = 1 if ks == 1 else -1
            knob(m, y, s * tube, s * (tube + 12), 10, mat, 24)
    for x in mount:
        lathe([(x + 9, tube + 3), (x - 9, tube + 3)], y, mat, n=28, bevel=.8)
        box(x - 9, x + 9, base, y - tube + 2, w * .62, mat, 1)
        box(x - 9.8, x + 9.8, base - .4, base + 7, w, mat, 1.2)
        for s in (-1, 1):
            box(x - 9, x + 9, y - 3.4, y + 3.4, 5, mat, .8, s * (tube + 3.6))
            for d in (-5, 5):
                up(s * (tube + 3.6), x + d, y + 3, y + 4.6, 2, 'steel', 8)


def flat(pts, y0, y1, mat, bevel=.6):
    """A shape seen from above, (X, u), given a height."""
    bm = bmesh.new()
    return _tube(bm, [[bm.verts.new(B(u * S, yy(y), zz(x))) for x, u in pts] for y in (y0, y1)], mat, bevel)


def siderail(x0, x1, y, u, mat='blued', pitch=10, h=21, deep=5.4):
    """A sight rail on the side; its foot is u from the middle."""
    s, n = (1 if u > 0 else -1), max(1, round((x1 - x0) / pitch))
    st = (x1 - x0) / n
    pts = [(x0, u)]
    for i in range(n):
        x = x0 + i * st
        pts += [(x, u + s * deep), (x + st * .54, u + s * deep), (x + st * .54, u + s * deep * .5), (x + st, u + s * deep * .5)]
    flat(pts + [(x1, u)], y - h / 2, y + h / 2, mat, .4)


def around(o, n, cuts, r0, r1, y=0, a0=0, u=0):
    """Cuts slots all round a barrel-like part. cuts: (x0, x1, width); r0..r1: how deep, from the middle outwards."""
    bm = bmesh.new()
    for k in range(n):
        a = a0 + math.tau * k / n
        c, s = math.cos(a), math.sin(a)
        for x0, x1, w in cuts:
            vs = []
            for x in (x0, x1):
                for r, t in ((r0, -w / 2), (r1, -w / 2), (r1, w / 2), (r0, w / 2)):
                    vs.append(bm.verts.new(B((u + c * r - s * t) * S, yy(y + s * r + c * t), zz(x))))
            for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
                bm.faces.new([vs[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return kit.cut(o, _object(bm, 'x', 0, 1))


def birdcage(x0, x1, r, mat='gsteel', slots=6, bore=22, from_=.16, to=.62, w=4.4):
    o = lathe([(x1, r * .82), (x1 - (x1 - x0) * .16, r), (x0 + 1.4, r), (x0, r - 1.2)], 0, mat, n=26, bore=bore)
    L = x1 - x0
    return around(o, slots, [(x0 + L * from_, x0 + L * to, w)], r * .45, r * 1.3, a0=pi / 2 if slots % 2 else pi / slots)


def stanag(x, y, bottom=122, mat='alu', plate=None, w=22.6, depth=61):
    """The common ribbed magazine: straight at first, then bent forward."""
    part('mag')
    s = magazine(x, y, 5, 640, bottom, depth, w, mat, (-.2, .1, .34), (1.6, 5), 8, True, grow=1.5, floor=plate or mat, rib=5, rib_from=.1, rib_to=.97)
    rounds(x + 26, y + 3, 56, 4.7, rifle=True, u=2.6)
    part('body')
    return s


def a2grip(x, y, mat='gpoly', check='gcheck', lean=26, long=92, w=14):
    """A pistol grip under a receiver: (x, y) is the middle of its top."""
    t = math.tan(math.radians(lean))
    g = []
    for d, f, b, k in ((0, 21, 21, .8), (8, 18, 20, .92), (20, 17, 19.6, 1), (34, 18.6, 21, 1.04), (40, 21, 21.6, 1.04), (47, 18, 22.4, 1.04), (62, 18.4, 24, 1.03), (78, 19.6, 25.6, 1.04), (long, 21, 27, 1.05), (long + 3, 19.6, 25.6, .96)):
        g.append((y - d, x + d * t - f, x + d * t + b, w * k))
    upright(g, mat, 32, 2.8, 12)
    m = lambda d, o: (x + d * t + o, y - d)
    patch(g, [[(*m(24, -14), 4), (*m(24, 13), 6), (*m(long - 8, 19), 6), (*m(long - 8, -13), 5)]], check, .7, sq=2.8, lean=12)
    return g


def ringed(rows, y, mat, n=36):
    """An open tube: (X, outer radius, inner radius) from back to front."""
    bm = bmesh.new()
    rings = [[bm.verts.new(B(math.cos(math.tau * i / n) * r * S, yy(y + math.sin(math.tau * i / n) * r), zz(x))) for i in range(n)] for x, r in [(a, b) for a, b, _ in rows] + [(a, c) for a, _, c in rows[::-1]]]
    for a, b in zip(rings, rings[1:] + rings[:1]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    return add(_object(bm, mat, .0006, 1))
