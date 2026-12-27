"""Shapes for Ashgrove, made in Blender. Everything is written in the game's own directions: x east, y up, z south,
metres. A shape can carry its own hitbox, so what you see and what stops you come from the same line."""
import math
from contextlib import contextmanager
import bpy

SURF = ['brick', 'brick2', 'plaster', 'concrete', 'asphalt', 'planks', 'siding', 'rooftile', 'rust', 'pavers', 'rock', 'bark', 'earth', 'tiles',
        'paint', 'metal', 'cloth', 'wood', 'gloss', 'glass', 'glow', 'sign', 'decal', 'bough', 'grass', 'chain']


def lin(c):
    out = []
    for s in (16, 8, 0):
        v = ((c >> s) & 255) / 255
        out.append(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4)
    return tuple(out)


class Kit:
    """Collects faces and hitboxes. `at` moves and turns whatever is added inside it."""

    def __init__(self, name):
        self.name, self.v, self.f, self.hits, self.stack = name, [], [], [], [(1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0.0)]
        self.mesh = None

    @contextmanager
    def at(self, x=0, y=0, z=0, ry=0, rx=0, rz=0):
        cy, sy, cx, sx, cz, sz = math.cos(ry), math.sin(ry), math.cos(rx), math.sin(rx), math.cos(rz), math.sin(rz)
        # Ry * Rx * Rz
        r = (cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, cx * sz, cx * cz, -sx, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx)
        a = self.stack[-1]
        m = [sum(a[3 * i + k] * r[3 * k + j] for k in range(3)) for i in range(3) for j in range(3)]
        t = [a[3 * i] * x + a[3 * i + 1] * y + a[3 * i + 2] * z + a[9 + i] for i in range(3)]
        self.stack.append((*m, *t, a[12] + ry))
        yield
        self.stack.pop()

    def pt(self, p):
        a = self.stack[-1]
        return tuple(a[3 * i] * p[0] + a[3 * i + 1] * p[1] + a[3 * i + 2] * p[2] + a[9 + i] for i in range(3))

    def add(self, verts, faces, mat, col, smooth=False, uvs=None):
        n = len(self.v)
        self.v += [self.pt(p) for p in verts]
        for i, f in enumerate(faces):
            self.f.append((tuple(n + k for k in f), mat, col, smooth, uvs[i] if uvs else None))

    def sheet(self, verts, faces, mat, col, smooth=False):
        """Cloth or glass, to be seen from both sides. Blender throws away a face that lies exactly on another, so each side has corners of its own."""
        self.add(verts, faces, mat, col, smooth)
        self.add(verts, [tuple(reversed(f)) for f in faces], mat, col, smooth)

    def hit(self, x, y, z, w, h, d, ry=0):
        """A hitbox: centre x, z, bottom y."""
        px, py, pz = self.pt((x, y, z))
        self.hits.append((px, pz, w / 2, d / 2, py + h, py, self.stack[-1][12] + ry))

    def box(self, mat, col, x, y, z, w, h, d, bev=0.0, ry=0, hit=False, faces='xXyYzZ'):
        """Centre x, z; bottom y."""
        if hit:
            self.hit(x, y, z, w, h, d, ry)
        a, b, c = w / 2, h, d / 2
        with self.at(x, y, z, ry):
            if bev <= 0:
                v = [(-a, 0, -c), (a, 0, -c), (a, 0, c), (-a, 0, c), (-a, b, -c), (a, b, -c), (a, b, c), (-a, b, c)]
                s = {'y': (0, 1, 2, 3), 'Y': (4, 7, 6, 5), 'z': (0, 4, 5, 1), 'Z': (3, 2, 6, 7), 'x': (0, 3, 7, 4), 'X': (1, 5, 6, 2)}
                self.add(v, [s[k] for k in faces], mat, col)
                return
            e = min(bev, a * 0.45, b * 0.45, c * 0.45)
            v = []
            for sx in (-1, 1):
                for sy in (0, 1):
                    for sz in (-1, 1):
                        ys = e if sy == 0 else b - e
                        v += [(sx * a, ys, sz * (c - e)), (sx * (a - e), b if sy else 0, sz * (c - e)), (sx * (a - e), ys, sz * c)]
            i = lambda sx, sy, sz, k: (sx * 4 + sy * 2 + sz) * 3 + k
            q = [(i(0, 0, 0, 0), i(0, 0, 1, 0), i(0, 1, 1, 0), i(0, 1, 0, 0)), (i(1, 0, 0, 0), i(1, 1, 0, 0), i(1, 1, 1, 0), i(1, 0, 1, 0)),
                 (i(0, 0, 0, 1), i(1, 0, 0, 1), i(1, 0, 1, 1), i(0, 0, 1, 1)), (i(0, 1, 0, 1), i(0, 1, 1, 1), i(1, 1, 1, 1), i(1, 1, 0, 1)),
                 (i(0, 0, 0, 2), i(0, 1, 0, 2), i(1, 1, 0, 2), i(1, 0, 0, 2)), (i(0, 0, 1, 2), i(1, 0, 1, 2), i(1, 1, 1, 2), i(0, 1, 1, 2))]
            # edges and corners; their directions are put right below
            for p in (0, 1):
                for r in (0, 1):
                    q.append((i(p, r, 0, 0), i(p, r, 1, 0), i(p, r, 1, 1), i(p, r, 0, 1)))
                    q.append((i(p, 0, r, 0), i(p, 1, r, 0), i(p, 1, r, 2), i(p, 0, r, 2)))
                    q.append((i(0, p, r, 1), i(1, p, r, 1), i(1, p, r, 2), i(0, p, r, 2)))
                    for t in (0, 1):
                        q.append((i(p, r, t, 0), i(p, r, t, 1), i(p, r, t, 2)))
            out = []
            for f in q:
                P = [v[k] for k in f]
                u1, u2 = [P[1][k] - P[0][k] for k in range(3)], [P[2][k] - P[0][k] for k in range(3)]
                n = (u1[1] * u2[2] - u1[2] * u2[1], u1[2] * u2[0] - u1[0] * u2[2], u1[0] * u2[1] - u1[1] * u2[0])
                m = [sum(p[k] for p in P) / len(P) - (0, b / 2, 0)[k] for k in range(3)]
                out.append(f if sum(n[k] * m[k] for k in range(3)) > 0 else tuple(reversed(f)))
            self.add(v, out, mat, col)

    def cyl(self, mat, col, x, y, z, r, h, r2=None, n=12, axis='y', hit=False, caps=True):
        """Standing on y, or lying along x or z from its centre."""
        r2 = r if r2 is None else r2
        if hit:
            k = max(r, r2) * 0.92
            if axis == 'y':
                self.hit(x, y, z, 2 * k, h, 2 * k)
            else:
                self.hit(x, y - k, z, h if axis == 'x' else 2 * k, 2 * k, h if axis == 'z' else 2 * k)
        turn = {'y': {}, 'x': {'rz': -math.pi / 2}, 'z': {'rx': math.pi / 2}}[axis]
        with self.at(x, y, z, **turn):
            b = 0 if axis == 'y' else -h / 2
            self.lathe(mat, col, 0, b, 0, [(r, 0), (r2, h)], n, caps)

    def lathe(self, mat, col, x, y, z, prof, n=12, caps=True):
        v, f = [], []
        for r, h in prof:
            v += [(x + r * math.cos(2 * math.pi * k / n), y + h, z + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
        for j in range(len(prof) - 1):
            for k in range(n):
                a, b = j * n + k, j * n + (k + 1) % n
                f.append((a, a + n, b + n, b))
        self.add(v, f, mat, col, True)
        if caps:
            self.add(v[:n], [tuple(range(n))], mat, col)
            self.add(v[-n:], [tuple(reversed(range(n)))], mat, col)

    def ball(self, mat, col, x, y, z, r, sy=1.0, n=10, m=6, half=False):
        top = [(r * math.sin(math.pi * (j / m) * (0.5 if half else 1)), r * sy * math.cos(math.pi * (j / m) * (0.5 if half else 1))) for j in range(m + 1)]
        self.lathe(mat, col, x, y, z, [(max(a, 0.001), b) for a, b in reversed(top)], n, False)

    def tube(self, mat, col, pts, r, n=6):
        v, f = [], []
        for i, p in enumerate(pts):
            a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
            d = [b[k] - a[k] for k in range(3)]
            L = math.sqrt(sum(q * q for q in d)) or 1
            d = [q / L for q in d]
            u = (0, 1, 0) if abs(d[1]) < 0.9 else (1, 0, 0)
            s = (d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0])
            L = math.sqrt(sum(q * q for q in s))
            s = [q / L for q in s]
            t = (s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0])
            v += [tuple(p[k] + r * (math.cos(2 * math.pi * j / n) * s[k] + math.sin(2 * math.pi * j / n) * t[k]) for k in range(3)) for j in range(n)]
        for i in range(len(pts) - 1):
            for j in range(n):
                a, b = i * n + j, i * n + (j + 1) % n
                f.append((a, b, b + n, a + n))
        self.add(v, f, mat, col, True)

    def prism(self, mat, col, poly, depth, plane='xy', x=0, y=0, z=0):
        """A flat outline (anticlockwise) pushed out evenly to both sides. plane 'xy': outline seen from the south."""
        n, h = len(poly), depth / 2
        turn = 0 if plane == 'xy' else math.pi / 2
        with self.at(x, y, z, turn):
            v = [(a, b, h) for a, b in poly] + [(a, b, -h) for a, b in poly]
            self.add(v, [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], mat, col)

    def grid(self, mat, col, o, u, v, step=1.7):
        """A flat panel cut into squares, so light can fall off across it. Faces u x v."""
        lu, lv = math.dist((0, 0, 0), u), math.dist((0, 0, 0), v)
        a, b = max(1, math.ceil(lu / step)), max(1, math.ceil(lv / step))
        P = [tuple(o[k] + u[k] * i / a + v[k] * j / b for k in range(3)) for j in range(b + 1) for i in range(a + 1)]
        w = a + 1
        self.add(P, [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(b) for i in range(a)], mat, col)

    def picture(self, region, x, y, z, w, h, ry=0, rx=0, mat='sign', col=0xffffff):
        """A picture from the sheet, facing south, centred on x, y, z."""
        u0, v0, u1, v1 = REGIONS[region]
        with self.at(x, y, z, ry, rx):
            self.add([(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [(0, 1, 2, 3)], mat, col,
                     uvs=[[(u0, v1), (u1, v1), (u1, v0), (u0, v0)]])

    # ---- Blender ----
    def to_mesh(self):
        if self.mesh:
            return self.mesh
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([(x, -z, y) for x, y, z in self.v], [], [f[0] for f in self.f])
        used = sorted({f[1] for f in self.f}, key=SURF.index)
        for m in used:
            me.materials.append(material(m))
        me.polygons.foreach_set('material_index', [used.index(f[1]) for f in self.f])
        me.polygons.foreach_set('use_smooth', [f[3] for f in self.f])
        col = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
        uv = me.uv_layers.new(name='UVMap')
        c, t = [], []
        cache = {}
        for f in self.f:
            k = cache.setdefault(f[2], (*lin(f[2]), 1.0))
            for i in range(len(f[0])):
                c += k
                t += (f[4][i][0], 1 - f[4][i][1]) if f[4] else (0.0, 0.0)
        col.data.foreach_set('color', c)
        uv.data.foreach_set('uv', t)
        me.set_sharp_from_angle(angle=math.radians(38))
        me.validate()
        me.update()
        self.mesh = me
        return me


REGIONS = {}
_mats = {}
LOOK = {'brick': 0x6f4434, 'brick2': 0x7d6a58, 'plaster': 0xb4ad9f, 'concrete': 0x77756e, 'asphalt': 0x2e2e30, 'planks': 0x6b543e, 'siding': 0xb9b3a2, 'rooftile': 0x5a4038,
        'rust': 0x5a3722, 'pavers': 0x77736a, 'rock': 0x6a665b, 'bark': 0x574632, 'earth': 0x5a5a36, 'tiles': 0xb8b6ae, 'glass': 0x9fb4b8, 'glow': 0xffe0a8, 'bough': 0x8a5a24, 'grass': 0x7a7436}


def material(name):
    """In Blender: a plain look for each material. The game puts its own weathered pictures on them by name."""
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes.get('Principled BSDF')
    a = nt.nodes.new('ShaderNodeVertexColor')
    a.layer_name = 'Color'
    if name in ('sign', 'decal'):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.get('ashgrove_signs.png')
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if name == 'decal':
            nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    else:
        mix = nt.nodes.new('ShaderNodeMixRGB')
        mix.blend_type, mix.inputs[0].default_value = 'MULTIPLY', 1
        mix.inputs[2].default_value = (*lin(LOOK.get(name, 0xffffff)), 1)
        nt.links.new(a.outputs['Color'], mix.inputs[1])
        nt.links.new(mix.outputs[0], b.inputs['Base Color'])
        if name == 'glow':
            nt.links.new(mix.outputs[0], b.inputs['Emission Color'])
            b.inputs['Emission Strength'].default_value = 3
    b.inputs['Roughness'].default_value = {'gloss': 0.3, 'metal': 0.45, 'glass': 0.1}.get(name, 0.85)
    b.inputs['Metallic'].default_value = 0.7 if name == 'metal' else 0
    if name in ('glass', 'chain'):
        b.inputs['Alpha'].default_value = 0.35
    _mats[name] = m
    return m
