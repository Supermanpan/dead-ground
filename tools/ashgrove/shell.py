"""Walls, floors, stairs and roofs for Ashgrove. Each call adds what you see and what stops you together."""
import math
from kit import Kit
from props import R
T = {'zones': {}, 'put': [], 'obstacles': [], 'floors': [], 'ramps': [], 'rooms': [], 'mouths': [], 'lamps': [], 'spawns': [], 'trees': [], 'things': [], 'signs': [], 'grass': []}
WAY = {'door': (0, 2.3), 'arch': (0, 2.6), 'win': (1.0, 2.25), 'shop': (0.5, 2.7), 'high': (2.3, 3.0), 'gar': (0, 3.2), 'barn': (0, 3.0), 'pass': (1.02, 2.0)}
def zone(name):
    return T['zones'].setdefault(name, Kit(name))
def block(x0, z0, x1, z1, top, y0=0.0, **o):
    T['obstacles'].append([(x0 + x1) / 2, (z0 + z1) / 2, abs(x1 - x0) / 2, abs(z1 - z0) / 2, top, y0, 0, o] if o else [(x0 + x1) / 2, (z0 + z1) / 2, abs(x1 - x0) / 2, abs(z1 - z0) / 2, top, y0, 0])
def put(z, kit, x, zz, ry=0, y=0.0, hits=True):
    """Stands a prop somewhere and brings its hitboxes along."""
    T['put'].append((z, kit, x, y, zz, ry))
    if hits:
        c, s = math.cos(ry), math.sin(ry)
        for hx, hz, hw, hd, top, y0, yaw in kit.hits:
            T['obstacles'].append([x + hx * c + hz * s, zz - hx * s + hz * c, hw, hd, y + top, y + y0, yaw + ry])
def lamp(x, y, z, power=1.0, col=0xffc98a, real=0): T['lamps'].append([x, y, z, power, col, real])
def spawn(x, z, y=0): T['spawns'].append([x, z, y])
def room(name, x0, z0, x1, z1, y0, y1, dark=0.3): T['rooms'].append([name, x0, z0, x1, z1, y0, y1, dark])

def wall(z, axis, c, a0, a1, y0, y1, out, inn, ways=(), side=1, oc=0xffffff, ic=0xffffff, t=0.3, frame=0x5a4a38, base=None, solid=True):
    """axis 'x': runs along x at z = c. side: which way is outdoors (+1 = towards larger z or x). ways: [(centre, width, kind)]"""
    k = zone(z); ways = sorted([(p - w / 2, p + w / 2, *WAY[kd], kd) for p, w, kd in ways]); h = t / 2
    def P(a, y, n): return (a, y, c + n) if axis == 'x' else (c + n, y, a)
    def face(mat, col, p0, p1, ya, yb, s):
        if p1 - p0 < 0.01 or yb - ya < 0.01: return
        fwd = (s > 0) == (axis == 'x'); a, w = (p0, p1 - p0) if fwd else (p1, p0 - p1)
        k.grid(mat, col, P(a, ya, s * h), (w, 0, 0) if axis == 'x' else (0, 0, w), (0, yb - ya, 0))
    def slab(p0, p1, ya, yb):
        face(out, oc, p0, p1, ya, yb, side); face(inn, ic, p0, p1, ya, yb, -side)
        if solid and p1 - p0 > 0.02 and yb - ya > 0.02: (block(p0, c - h, p1, c + h, yb, ya) if axis == 'x' else block(c - h, p0, c + h, p1, yb, ya))
    def B(mat, col, a, y, n, w, hh, d, bev=0.0):
        x, yy, zz = P(a, y, n); k.box(mat, col, x, yy, zz, w if axis == 'x' else d, hh, d if axis == 'x' else w, bev)
    at = a0
    for p0, p1, ya, yb, kd in ways:
        slab(at, p0, y0, y1); at = p1; yb = min(yb, y1 - y0)
        slab(p0, p1, y0 + yb, y1)
        if ya: slab(p0, p1, y0, y0 + ya)
        w, m = p1 - p0, (p0 + p1) / 2; f = 0.07; d = t + 0.06
        for a in (p0 + f / 2, p1 - f / 2): B('wood', frame, a, y0 + ya, 0, f, yb - ya, d)
        B('wood', frame, m, y0 + yb - f, 0, w, f, d)
        if ya: B('concrete' if out == 'brick' else 'wood', 0xd8d4c8 if out == 'brick' else frame, m, y0 + ya - 0.05, 0, w + 0.16, 0.06, t + 0.2)
        if kd in ('win', 'shop', 'high') and t > 0.22: T['mouths'].append([*P(m, 0, 0)[::2], y0 + (ya + yb) / 2, w])
        if kd in ('win', 'shop', 'high'):
            n = max(1, round(w / (1.5 if kd == 'shop' else 0.9)))
            for i in range(1, n):
                a = p0 + w * i / n; B('wood', frame, a, y0 + ya, 0, 0.045, yb - ya, 0.05)
                if kd == 'shop' and solid: (block(a - 0.03, c - 0.04, a + 0.03, c + 0.04, y0 + yb, y0) if axis == 'x' else block(c - 0.04, a - 0.03, c + 0.04, a + 0.03, y0 + yb, y0))
            if kd == 'win': B('wood', frame, m, y0 + (ya + yb) / 2, 0, w, 0.04, 0.045)
            for i in range(n):                                             # what is left of the panes
                q0, q1 = p0 + w * i / n + 0.05, p0 + w * (i + 1) / n - 0.05
                for cx, cy in ((q0, ya + 0.02), (q1, ya + 0.02), (q0, yb - 0.08), (q1, yb - 0.08)):
                    if R.random() < 0.75:
                        sx, sy = (1 if cx == q0 else -1) * R.uniform(0.12, 0.5) * (q1 - q0), (1 if cy < 1.5 + ya * 0.3 else -1) * R.uniform(0.15, 0.55)
                        k.add([P(cx, y0 + cy, 0), P(cx + sx, y0 + cy, 0), P(cx, y0 + cy + sy, 0)], [(0, 1, 2)], 'glass', 0xffffff)
            if kd == 'win' and R.random() < 0.4:                            # boarded from inside
                for i in range(R.randint(2, 3)): B('wood', R.choice((0x9a7a50, 0x846440, 0xa8865a)), m + R.uniform(-0.06, 0.06), y0 + ya + 0.1 + i * 0.4, -side * (h + 0.03), w + R.uniform(0.15, 0.4), 0.17, 0.03)
        elif kd != 'pass' and t > 0.22: T['mouths'].append([*P(m, 0, 0)[::2], y0 + 1.2, w * 1.3])
        if kd == 'door':                                                   # the door stands open against the wall, inside
            leaf, n = min(w, 1.5) - 0.1 if w < 1.9 else w / 2 - 0.06, -side * (h + 0.07)
            for e, s in ([(p0, -1)] if w < 1.9 else [(p0, -1), (p1, 1)]):
                q = e + s * leaf / 2; B('wood', 0x6a4a30, q, y0 + 0.02, n, leaf, 2.18, 0.05, 0.008); B('wood', 0x5a3e28, q, y0 + 1.25, n - side * 0.03, leaf - 0.3, 0.7, 0.02); B('wood', 0x5a3e28, q, y0 + 0.25, n - side * 0.03, leaf - 0.3, 0.8, 0.02); B('metal', 0xa08a4a, e + s * (leaf - 0.1), y0 + 1.05, n - side * 0.06, 0.05, 0.05, 0.08)
                if solid: (block(q - leaf / 2, c + n - 0.05, q + leaf / 2, c + n + 0.05, y0 + 2.2, y0) if axis == 'x' else block(c + n - 0.05, q - leaf / 2, c + n + 0.05, q + leaf / 2, y0 + 2.2, y0))
    slab(at, a1, y0, y1)
    if base: B('concrete', base, (a0 + a1) / 2, 0, side * (h + 0.02), a1 - a0, 0.3, 0.05) if not any(w[2] == 0 for w in ways) else [B('concrete', base, (q0 + q1) / 2, y0, side * (h + 0.02), q1 - q0, 0.3, 0.05) for q0, q1 in gaps(a0, a1, [w for w in ways if w[2] < 0.3])]
def gaps(a0, a1, ways):
    out, at = [], a0
    for w in ways: out.append((at, w[0])); at = w[1]
    out.append((at, a1)); return [q for q in out if q[1] - q[0] > 0.02]

def floor(z, mat, col, x0, z0, x1, z1, y=0.03, step=2.0): zone(z).grid(mat, col, (x0, y, z1), (x1 - x0, 0, 0), (0, 0, z0 - z1), step)
def ceiling(z, mat, col, x0, z0, x1, z1, y): zone(z).grid(mat, col, (x0, y, z0), (x1 - x0, 0, 0), (0, 0, z1 - z0), 2.0)
def deck(z, mat, col, under, uc, x0, z0, x1, z1, y, t=0.25, edge=0x5a4a38):
    """An upper floor you can walk on and stand under."""
    floor(z, mat, col, x0, z0, x1, z1, y); ceiling(z, under, uc, x0, z0, x1, z1, y - t)
    k = zone(z); w, d = x1 - x0, z1 - z0; k.box('wood', edge, (x0 + x1) / 2, y - t, (z0 + z1) / 2, w, t - 0.002, d, faces='xXzZ')
    block(x0, z0, x1, z1, y, y - t); T['floors'].append([(x0 + x1) / 2, (z0 + z1) / 2, w / 2, d / 2, y])
def lid(z, x0, z0, x1, z1, y, mat='concrete', col=0x8a867c, inner='plaster', ic=0xcfc8b8, t=0.3, parapet=0.5, pm=None, pc=0xffffff):
    """A flat roof with a low wall round it, and the ceiling below."""
    ceiling(z, inner, ic, x0, z0, x1, z1, y); k = zone(z); k.grid(mat, col, (x0, y + t, z1), (x1 - x0, 0, 0), (0, 0, z0 - z1), 4)
    block(x0, z0, x1, z1, y + t, y)
    if parapet:
        for a, b, c, d in ((x0, z0, x1, z0 + 0.3), (x0, z1 - 0.3, x1, z1), (x0, z0 + 0.3, x0 + 0.3, z1 - 0.3), (x1 - 0.3, z0 + 0.3, x1, z1 - 0.3)): k.box(pm or 'brick', pc, (a + c) / 2, y, (b + d) / 2, c - a, t + parapet, d - b); k.box('concrete', 0xc8c4b8, (a + c) / 2, y + t + parapet, (b + d) / 2, c - a + 0.1, 0.08, d - b + 0.1)
def gable(z, x0, z0, x1, z1, y, rise, axis='z', mat='rooftile', col=0xffffff, wallmat='siding', wc=0xffffff, over=0.45, inner=None, ic=0xffffff):
    """A pitched roof. axis: the way its ridge runs."""
    k = zone(z); t = 0.16
    a0, a1, b0, b1 = (x0, x1, z0, z1) if axis == 'z' else (z0, z1, x0, x1); m, w = (a0 + a1) / 2, (a1 - a0) / 2; s = rise / w
    def P(a, yy, b): return (a, yy, b) if axis == 'z' else (b, yy, a)
    for sg in (-1, 1):
        e = m + sg * (w + over); ye = y - over * s
        L = (b1 - b0) + 2 * over; top = [P(m, y + rise + t, b0 - over), P(m, y + rise + t, b1 + over), P(e, ye + t, b0 - over), P(e, ye + t, b1 + over)]
        o, u, v = P(e, ye + t, b0 - over), P(0, 0, L), tuple(P(m, y + rise + t, 0)[i] - P(e, ye + t, 0)[i] for i in range(3))
        def g(mt, cl, dy, flip):
            oo = (o[0], o[1] - dy, o[2]); uu = u
            n = (uu[1] * v[2] - uu[2] * v[1], uu[2] * v[0] - uu[0] * v[2], uu[0] * v[1] - uu[1] * v[0])
            if (n[1] > 0) == flip: oo, uu = tuple(oo[i] + u[i] for i in range(3)), tuple(-q for q in u)
            k.grid(mt, cl, oo, uu, v, 3)
        g(mat, col, 0, False); g(inner or 'planks', ic, t, True)
        k.tube('wood', 0xb9b2a0, [P(e, ye + t / 2, b0 - over), P(e, ye + t / 2, b1 + over)], 0.07, 4)
        for b in (b0 - over, b1 + over): k.tube('wood', 0xb9b2a0, [P(e, ye + t / 2, b), P(m, y + rise + t / 2, b)], 0.09, 4)
    for b, sg in ((b0, -1), (b1, 1)):
        for off, mt, cl in ((sg * 0.15, wallmat, wc), (-sg * 0.15, inner or 'planks', ic)):
            v = [P(a0, y, b + off), P(a1, y, b + off), P(m, y + rise, b + off)]; f = (0, 1, 2)
            if ((off > 0) if sg > 0 else (off > 0)) != (axis == 'z'): f = (2, 1, 0)
            k.add(v, [f], mt, cl)
def stairs(z, axis, a0, a1, b0, b1, y0, y1, up=1, mat='planks', col=0xffffff, rail=(1, 1), side='wood', sc=0x6a5038):
    """Steps along `axis` between a0 and a1, going up towards larger values (up=1) or smaller (up=-1). b0..b1 is the width."""
    k = zone(z); n = max(8, round((y1 - y0) / 0.19)); L = a1 - a0; w = b1 - b0; m = (b0 + b1) / 2
    def bx(mt, cl, p0, p1, ya, yb, c, d, bev=0): (k.box(mt, cl, (p0 + p1) / 2, ya, c, p1 - p0, yb - ya, d, bev) if axis == 'x' else k.box(mt, cl, c, ya, (p0 + p1) / 2, d, yb - ya, p1 - p0, bev))
    for i in range(n):
        j = i if up > 0 else n - 1 - i; p0, p1 = a0 + L * i / n, a0 + L * (i + 1) / n; yb = y0 + (y1 - y0) * (j + 0.5) / n
        bx(side, sc, p0, p1, y0, yb - 0.04, m, w); bx(mat, col, p0 - 0.02, p1 + 0.02, yb - 0.05, yb, m, w - 0.02)
    r = {'axis': axis, 'y0': y0 if up > 0 else y1, 'y1': y1 if up > 0 else y0, 'x0': a0 if axis == 'x' else b0, 'x1': a1 if axis == 'x' else b1, 'z0': b0 if axis == 'x' else a0, 'z1': b1 if axis == 'x' else a1}
    r['x'], r['z'], r['hw'], r['hd'] = (r['x0'] + r['x1']) / 2, (r['z0'] + r['z1']) / 2, (r['x1'] - r['x0']) / 2, (r['z1'] - r['z0']) / 2; T['ramps'].append(r)
    s = 14
    for i in range(s):                                                     # kept just under the steps, so shots and grenades hit them
        j = i if up > 0 else s - 1 - i; p0, p1 = a0 + L * i / s, a0 + L * (i + 1) / s; top = y0 + (y1 - y0) * j / s
        if top - y0 > 0.05: (block(p0, b0, p1, b1, top, y0, slope=1) if axis == 'x' else block(b0, p0, b1, p1, top, y0, slope=1))
    for sgn, on in zip((-1, 1), rail):
        if not on: continue
        b = b0 + 0.05 if sgn < 0 else b1 - 0.05
        for i in range(0, n + 1, 2):
            j = i if up > 0 else n - i; p = a0 + L * i / n; yy = y0 + (y1 - y0) * j / n; p = min(max(p, a0 + 0.04), a1 - 0.04); bx('wood', 0x4e3a28, p - 0.025, p + 0.025, yy - 0.1, yy + 0.92, b, 0.05)
        ya, yb = (y0, y1) if up > 0 else (y1, y0); q = [(a0, ya + 0.95, b), (a1, yb + 0.95, b)]; k.tube('wood', 0x4e3a28, [(p, yy, c) if axis == 'x' else (c, yy, p) for p, yy, c in q], 0.045, 6)
        for i in range(s):
            j = (i + 1) if up > 0 else s - i; p0, p1 = a0 + L * i / s, a0 + L * (i + 1) / s; top = y0 + (y1 - y0) * j / s + 0.95; bot = y0
            (block(p0, b - 0.05, p1, b + 0.05, top, bot, slope=1) if axis == 'x' else block(b - 0.05, p0, b + 0.05, p1, top, bot, slope=1))
def railing(z, x0, z0, x1, z1, y, col=0x4e3a28, h=1.0, mat='wood'):
    k = zone(z); L = math.hypot(x1 - x0, z1 - z0); n = max(1, round(L / 0.22)); k.tube(mat, col, [(x0, y + h, z0), (x1, y + h, z1)], 0.045, 6); k.tube(mat, col, [(x0, y + 0.1, z0), (x1, y + 0.1, z1)], 0.03, 5)
    for i in range(n + 1): t = i / n; k.box(mat, col, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, 0.035 if i % 6 else 0.08, h, 0.035 if i % 6 else 0.08)
    block(min(x0, x1) - 0.05, min(z0, z1) - 0.05, max(x0, x1) + 0.05, max(z0, z1) + 0.05, y + h, y)
def picture(z, region, x, y, zz, w, h, ry=0, rx=0, mat='sign'): zone(z).picture(region, x, y, zz, w, h, ry, rx, mat)
def blood(z, region, x, zz, w, h, ry=0, y=0.045): zone(z).picture(region, x, y, zz, w, h, ry, -math.pi / 2, 'decal')
