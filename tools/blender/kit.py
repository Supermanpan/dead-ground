"""Parts for building guns in Blender. Everything is given in the game's own axes: x right, y up, z back
(so -z is forward), in metres. Side outlines are lists of (z, y) or (z, y, corner radius)."""
import math
import bpy
import bmesh
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from shapely.geometry import Point, Polygon

SEAT = {}
_items = []          # (object, part)
_part = 'body'
ROUND = 5            # steps in a small rounded corner


def reset():
    global ROUND
    ROUND = 5
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _items.clear()
    part('body')


def part(name):
    global _part
    _part = name


def items():
    return _items


def B(x, y, z):
    return (x, -z, y)


def fillet(pts, n=0, least=0):
    """Rounds the corners. A radius of 9 means as round as the sides next to it allow."""
    n = n or ROUND
    out = []
    k = len(pts)
    for i, p in enumerate(pts):
        r = max(p[2] if len(p) > 2 else 0, least)
        if not r:
            out.append((p[0], p[1]))
            continue
        a, b = pts[i - 1], pts[(i + 1) % k]
        ua, ub = (a[0] - p[0], a[1] - p[1]), (b[0] - p[0], b[1] - p[1])
        la, lb = math.hypot(*ua), math.hypot(*ub)
        if la < 1e-6 or lb < 1e-6:
            out.append((p[0], p[1]))
            continue
        ua, ub = (ua[0] / la, ua[1] / la), (ub[0] / lb, ub[1] / lb)
        ang = math.acos(max(-1, min(1, ua[0] * ub[0] + ua[1] * ub[1])))
        if ang > 3.1 or ang < .02:
            out.append((p[0], p[1]))
            continue
        d = min(r / math.tan(ang / 2), la * .49, lb * .49)
        s, e = (p[0] + ua[0] * d, p[1] + ua[1] * d), (p[0] + ub[0] * d, p[1] + ub[1] * d)
        k2 = 9 if d > .012 else n
        for j in range(k2 + 1):
            t = j / k2
            out.append(tuple((1 - t) ** 2 * s[q] + 2 * t * (1 - t) * p[q] + t * t * e[q] for q in (0, 1)))
    clean = []
    for q in out:
        if not clean or math.hypot(q[0] - clean[-1][0], q[1] - clean[-1][1]) > 2e-4:
            clean.append(q)
    return clean


def _object(bm, mat, bevel, seg, name='p'):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o['mat'], o['bevel'], o['seg'] = mat, bevel, seg
    return o


def add(o):
    _items.append((o, _part))
    return o


def _prism(pts, w, x, least=0):
    bm = bmesh.new()
    pts = fillet(pts, least=least)
    l = [bm.verts.new(B(x - w / 2, y, z)) for z, y in pts]
    r = [bm.verts.new(B(x + w / 2, y, z)) for z, y in pts]
    bm.faces.new(l)
    bm.faces.new(r[::-1])
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        bm.faces.new((l[i], r[i], r[j], l[j]))
    return bm


def cut(o, cutter, way='DIFFERENCE'):
    """Takes a shape out of an object."""
    m = o.modifiers.new('c', 'BOOLEAN')
    m.operation, m.solver, m.object = way, 'EXACT', cutter
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4], ngon_method='EAR_CLIP')
    bm.to_mesh(me)
    bm.free()
    o.data = me
    o['cut'] = 1
    bpy.data.objects.remove(cutter)
    return o


def _pillow(pts, holes, w, x, b, seg):
    """A thick outline whose rims, those of its holes too, are rounded by `b`. Rings of ever smaller outlines are stitched together."""
    shape = Polygon(fillet(pts, least=b * .6), [fillet(h) for h in holes]).buffer(0)
    bm = bmesh.new()
    made = {}

    def vert(p, level, side):
        k = (round(p[0], 6), round(p[1], 6), level, side)
        if k not in made:
            t = math.pi / 2 * level / seg
            made[k] = bm.verts.new(B(x + side * (w / 2 - b + b * math.sin(t)), p[1], p[0]))
        return made[k]

    def loops(g):
        for q in getattr(g, 'geoms', [g]):
            if not q.is_empty:
                yield from ([c for c in r.coords][:-1] for r in [q.exterior, *q.interiors])
    level = [shape.buffer(-b * (1 - math.cos(math.pi / 2 * i / seg)), join_style='mitre', mitre_limit=2).simplify(2e-5) for i in range(seg + 1)]
    for side in (-1, 1):
        for i in range(seg + 1):
            area = level[i].difference(level[i + 1]) if i < seg else level[i]
            verts, edges, owner = [], [], []
            for j in (i, i + 1) if i < seg else (i,):
                for lp in loops(level[j]):
                    n = len(verts)
                    verts += [Vector(p) for p in lp]
                    owner += [j] * len(lp)
                    edges += [(n + q, n + (q + 1) % len(lp)) for q in range(len(lp))]
            v, _, f, orig, *_ = delaunay_2d_cdt(verts, edges, [], 0, 1e-7)
            grown = area.buffer(1e-7)
            for tri in f:
                c = sum((v[q] for q in tri), Vector((0, 0))) / 3
                if grown.contains(Point(c)):
                    vs = [vert(v[q], owner[orig[q][0]] if orig[q] else i, side) for q in tri]
                    if len(set(vs)) == 3:
                        try:
                            bm.faces.new(vs)
                        except ValueError:
                            pass
    for lp in loops(level[0]):
        for q in range(len(lp)):
            p, r = lp[q], lp[(q + 1) % len(lp)]
            bm.faces.new((vert(p, 0, -1), vert(r, 0, -1), vert(r, 0, 1), vert(p, 0, 1)))
    return bm


def P(pts, w, mat, bevel=.0025, x=0, holes=(), seg=2):
    """A side outline with a thickness."""
    if seg > 2:
        return add(_object(_pillow(pts, holes, w, x, bevel, seg), mat, .0011, 1))
    o = _object(_prism(pts, w, x), mat, bevel, seg)
    for h in holes:
        cut(o, _object(_prism(h, w * 3 + .1, x), mat, 0, 1))
    return add(o)


def dig(o, pts, depth, w, sides=(-1, 1)):
    """Presses an outline into the sides of a part that is `w` wide."""
    for s in sides:
        cut(o, _object(_prism(pts, .04, s * (w / 2 - depth + .02)), 'x', 0, 1))
    return o


def box(w, h, d, x, y, z, mat, bevel=.0012, seg=1):
    return P([(z + d / 2, y - h / 2), (z + d / 2, y + h / 2), (z - d / 2, y + h / 2), (z - d / 2, y - h / 2)], w, mat, bevel, x, seg=seg)


def _ring(bm, r, y, z, x, n, sx=1):
    return [bm.verts.new(B(x + math.cos(2 * math.pi * i / n) * r * sx, y + math.sin(2 * math.pi * i / n) * r, z)) for i in range(n)]


def lathe(steps, y, mat, x=0, n=24, bore=0, bevel=.0008, sx=1):
    """Round parts along the barrel: steps are (z, radius) from back to front. bore: depth of the hole in the front."""
    bm = bmesh.new()
    rings = [_ring(bm, r, y, z, x, n, sx) for z, r in steps]
    if bore:
        z, r = steps[-1]
        rings += [_ring(bm, r * .62, y, z, x, n, sx), _ring(bm, r * .62, y, z + bore, x, n, sx)]
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])
    return add(_object(bm, mat, bevel, 1))


def T(r, y, z0, z1, mat, x=0, r2=None, n=24, bore=0):
    return lathe([(z0, r), (z1, r if r2 is None else r2)], y, mat, x, n, bore)


def pin(z, y, r, w, mat='steel', x=0, n=12):
    """A pin or screw straight through the gun."""
    bm = bmesh.new()
    a, b = ([bm.verts.new(B(x + s * w / 2, y + math.sin(2 * math.pi * i / n) * r, z + math.cos(2 * math.pi * i / n) * r)) for i in range(n)] for s in (-1, 1))
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], b[i], b[j], a[j]))
    return add(_object(bm, mat, .0006, 1))


def up(x, z, y0, y1, r, mat, n=16):
    """An upright round part."""
    bm = bmesh.new()
    a, b = ([bm.verts.new(B(x + math.cos(2 * math.pi * i / n) * r, y, z + math.sin(2 * math.pi * i / n) * r)) for i in range(n)] for y in (y0, y1))
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], b[i], b[j], a[j]))
    return add(_object(bm, mat, .0008, 1))


def hoop(r, t, y, z, mat='metal', x=0, n=24, m=8):
    bm = bmesh.new()
    rows = []
    for i in range(n):
        a = 2 * math.pi * i / n
        rows.append([bm.verts.new(B(x + math.cos(a) * (r + t * math.cos(2 * math.pi * j / m)), y + math.sin(a) * (r + t * math.cos(2 * math.pi * j / m)),
                                    z + 1.6 * t * math.sin(2 * math.pi * j / m))) for j in range(m)])
    for i in range(n):
        for j in range(m):
            bm.faces.new((rows[i][j], rows[(i + 1) % n][j], rows[(i + 1) % n][(j + 1) % m], rows[i][(j + 1) % m]))
    return add(_object(bm, mat, 0, 1))


# ---------- things most guns have ----------
def rail(z0, z1, y, w=.021, mat='metal', down=False):
    """Picatinny rail between two depths (z0 behind z1), standing on y."""
    s = -1 if down else 1
    n = max(1, round((z0 - z1) / .0125))
    step = (z0 - z1) / n
    pts = [(z0, y)]
    for i in range(n):
        z = z0 - i * step
        pts += [(z, y + s * .0075), (z - step * .56, y + s * .0075), (z - step * .56, y + s * .0042), (z - step, y + s * .0042)]
    pts += [(z1, y)]
    P(pts, w, mat, .0006, seg=1)


def grip(z, l=.11, mat='polygrip', w=.031, y=-.022, cap=True):
    """A pistol grip. The palm sits at the same place as on the first models, so the hands still fit."""
    o = P([(z + .052, y, .004), (z + .047, y - .022, 9), (z + .0565, y - .05, 9), (z + .076 + l * .2, y - .014 - l, .012), (z + .024 + l * .22, y - .021 - l, .012),
           (z + .02, y - .075, 9), (z + .0105, y - .056, 9), (z + .0045, y - .044, 9), (z - .001, y - .022, 9), (z - .008, y, .004)], w, mat, .0085, seg=4)
    if cap:
        P([(z + .074 + l * .2, y - .010 - l, .003), (z + .077 + l * .2, y - .017 - l, .003), (z + .026 + l * .22, y - .0235 - l, .003), (z + .025 + l * .22, y - .017 - l, .003)], w * .86, 'poly', .002)
    return o


def trigger(z, y, l=.082, d=.043, w=.011, mat='metal', blade='steel'):
    """Guard and trigger: z is the middle of the opening, y the underside of the receiver."""
    a, b = z + l / 2, z - l / 2
    P([(a, y), (a - .001, y - d, .012), (b + .006, y - d, .014), (b, y)], w, mat, .0016,
      holes=[[(a - .0055, y + .01), (a - .006, y - d + .0055, .009), (b + .011, y - d + .0055, .011), (b + .0055, y + .01)]])
    P([(z + .016, y + .003), (z + .012, y - .012, .01), (z + .002, y - .03, .002), (z - .0025, y - .029, .002), (z + .002, y - .013, .012), (z + .004, y + .003)], .007, blade, .0014)


def ring_sight(z, y, base, r=.011, mat='metal'):
    """An open ring on a foot, to look through."""
    hoop(r, .0023, y, z, mat)
    P([(z + .009, base), (z + .006, y - r - .001), (z - .006, y - r - .001), (z - .009, base)], .012, mat, .0012)


def post_sight(z, y, base, r=.013, mat='metal'):
    """A front sight: hood, post and foot."""
    hoop(r, .0022, y, z, mat)
    P([(z + .012, base), (z + .007, y - r - .001), (z - .007, y - r - .001), (z - .012, base)], .013, mat, .0012)
    box(.0032, r + .001, .004, 0, y - r / 2, z, 'steel', .0004)


def muzzle(y, z0, z1, r, mat='metal', slots=5):
    """A flash hider with slots all round."""
    o = lathe([(z0, r * .8), (z0 - .004, r), (z1 + .002, r), (z1, r * .92)], y, mat, bore=.02)
    for i in range(slots):
        a = math.pi * (i + .5) / slots * 2
        c = _object(_prism([(z0 - .012, -.0022, .002), (z0 - .012, .0022, .002), (z1 + .008, .0022, .002), (z1 + .008, -.0022, .002)], .012, r + .001), 'x', 0, 1)
        import mathutils
        c.data.transform(mathutils.Matrix.Rotation(-a, 4, 'Y'))
        c.data.transform(mathutils.Matrix.Translation((0, 0, y)))
        cut(o, c)
    return o


def handle(z, y, x=.029, mat='steel'):
    """A charging handle on the right side."""
    lathe([(z + .012, .0052), (z + .010, .0066), (z - .010, .0066), (z - .012, .0052)], y, mat, x, 14)
    box(.02, .007, .011, .02, y, z, mat)


def port(z, y, l, h, x, mat='steel'):
    """An ejection port on the right: a dark frame with the bolt showing."""
    box(.003, h + .006, l + .008, x, y, z, 'metal', .0008)
    box(.0036, h, l, x, y, z, mat, .0004)
    for i in range(3):
        box(.0042, h * .8, .0015, x, y, z + l * .3 - i * .004, 'metal', 0)


def curve_mag(top, bottom, depth, bend, w, mat, ribs=3, n=9, lip=.004, taper=1, floor=True, ribmat=None, rw=.0022):
    """A magazine as a curved box. top and bottom are its middle line's ends (z, y), depth is front to back,
    bend how far the middle bows backwards (+z)."""
    def mid(t):
        z = top[0] + (bottom[0] - top[0]) * t + 4 * bend * t * (1 - t)
        y = top[1] + (bottom[1] - top[1]) * t
        dz = bottom[0] - top[0] + 4 * bend * (1 - 2 * t)
        dy = bottom[1] - top[1]
        l = math.hypot(dz, dy)
        return z, y, -dy / l, dz / l          # normal, pointing back
    back, front = [], []
    for i in range(n + 1):
        t = i / n
        z, y, nz, ny = mid(t)
        d = depth * (1 + (taper - 1) * t) / 2
        back.append((z + nz * d, y + ny * d))
        front.append((z - nz * d, y - ny * d))
    P(back + front[::-1], w, mat, .0028)
    for j in range(ribs):
        f = (j + 1) / (ribs + 1) - .5
        a, b = [], []
        for i in range(n + 1):
            t = .1 + .84 * i / n
            z, y, nz, ny = mid(t)
            a.append((z + nz * (depth * f + .0016), y + ny * (depth * f + .0016)))
            b.append((z + nz * (depth * f - .0016), y + ny * (depth * f - .0016)))
        P(a + b[::-1], w + rw, ribmat or mat, .0007, seg=1)
    if floor:
        z, y, nz, ny = mid(1)
        d = depth * taper / 2 + lip
        dz, dy = -ny, nz              # along the magazine, downwards
        dz, dy = (bottom[0] - mid(.97)[0]), (bottom[1] - mid(.97)[1])
        l = math.hypot(dz, dy)
        dz, dy = dz / l * .009, dy / l * .009
        P([(z + nz * d, y + ny * d, .002), (z + nz * d + dz, y + ny * d + dy, .002), (z - nz * d + dz, y - ny * d + dy, .002), (z - nz * d, y - ny * d, .002)], w + .005, 'metal' if mat in ('metal', 'grey') else 'poly', .0018)
