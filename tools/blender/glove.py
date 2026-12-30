"""The gloves and sleeves of each character for your own view: python3 glove.py soldier|terrorist [folder]. Needs bpy, numpy, scikit-image.
Every piece is sculpted as a solid out of soft shapes, then a light copy takes over its folds and seams as pictures.
Joints, sizes and axes are those of fparms.glb (x right, y back of the hand, z towards the wrist), so all hand poses fit."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy
import mathutils
import numpy as np
from skimage.measure import marching_cubes

import bake as B

WHO = sys.argv[1] if len(sys.argv) > 1 else 'soldier'
SKIN, NAIL = (.40, .185, .105), (.50, .27, .19)
GLOVE, PAD, OLIVE, DARK = (.020, .019, .018), (.030, .028, .026), (.056, .048, .032), (.010, .010, .010)
if WHO == 'soldier':
    GLOVE, PAD, OLIVE, DARK = (.082, .058, .036), (.044, .032, .021), (.056, .048, .032), (.018, .015, .011)
rng = np.random.default_rng(4)


# ---------- shapes: distances in millimetres, negative inside ----------
def noise(x, y, z, size, seed=0, octaves=3):
    """Soft bumps between about -1 and 1."""
    r = np.random.default_rng(seed)
    out, amp, tot = 0, 1., 0.
    for o in range(octaves):
        s = size / 2 ** o
        for _ in range(5):
            d = r.normal(size=3)
            d /= np.linalg.norm(d)
            out = out + amp * np.sin((x * d[0] + y * d[1] + z * d[2]) * 2 * np.pi / s * r.uniform(.7, 1.3) + r.uniform(0, 6.28))
        tot += amp * 2.2
        amp *= .5
    return out / tot


def join(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def ell(x, y, z, c, r):
    p = np.sqrt(((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2)
    return (p - 1) * min(r)


def capsule(x, y, z, a, b, ra, rb, flat=1.):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d @ d), 0, 1)
    return np.sqrt((x - a[0] - d[0] * t) ** 2 + ((y - a[1] - d[1] * t) / flat) ** 2 + (z - a[2] - d[2] * t) ** 2) - (ra + (rb - ra) * t)


def step(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def groove(v, w):
    """1 on the line v = 0, fading out over w."""
    return np.exp(-(v / w) ** 2)


def palm(x, y, z):
    t = step(z, -38, 48)
    hx, hy = 40.5 - 11 * t, 13.5 + 3.5 * t
    qx, qy, qz = np.abs(x) - (hx - 12), np.abs(y - 1) - (hy - 12), np.abs(z + 1) - 25
    d = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2) + np.minimum(np.maximum(np.maximum(qx, qy), qz), 0) - 12
    for i, fx in enumerate((-30, -10.5, 9.5, 29)):
        d = join(d, ell(x, y, z, (fx, 2, -33 if i else -28), (11.2, 12.6, 13)), 5)
    d = join(d, capsule(x, y, z, (24, -8, 22), (31, -4, 6), 15, 13.5), 9)            # ball of the thumb
    d = join(d, ell(x, y, z, (-24, -9, 14), (15, 13, 27)), 9)
    wrist = np.sqrt((x / 29) ** 2 + (y / 24.5) ** 2) * 26 - 26
    d = join(d, np.maximum(wrist, np.abs(z - 57) - 34), 9)
    d = d + noise(x, y, z, 26, 1) * .55 * step(y, 16, -4)                             # the palm side creases
    back = step(y, 3, 9)
    # padded plate on the back of the hand, in three quilted fields
    m = back * step(np.abs(x + 1 + z * .06), 29, 26.5) * step(z, -16.5, -14) * step(z, 19, 16.5)
    lines = np.maximum(groove(x + 10 + z * .10, 1.1), groove(x - 10 + z * -.02, 1.1))
    puff = 2.6 * m * (1 - .85 * lines) * (.72 + .28 * np.cos(np.clip(z - 1, -17, 17) / 17 * 1.2))
    # knuckle pads
    k = 0
    for fx, z0 in ((-30, -26), (-10.5, -31), (9.5, -31), (29, -30)):
        k = np.maximum(k, step(np.sqrt(((x - fx) / 8.8) ** 2 + ((z - z0) / 8.6) ** 2), 1.12, .72))
    d = d - puff - 2.6 * k * step(y, 4, 10)
    # seams round the edge of the hand
    d = d + .8 * groove(y - 2.2, .9) * step(z, 38, 32) * step(np.abs(x), 20, 30)
    # cuff: a band, a strap over it and its tab
    band = step(z, 41, 43.4) * step(z, 90, 87)
    d = d - 1.6 * band
    strap = step(z, 49, 50.6) * step(z, 72, 70.4)
    d = d - 2.0 * strap - 1.8 * strap * back * step(np.abs(x + 3), 17, 15.5) * step(z, 51, 52.4) * step(z, 70, 68.6)
    d = d + .6 * band * (groove(z - 45.5, .8) + groove(z - 84.5, .8))
    d = np.maximum(d, z - 90)
    col = np.where((m > .5) | (k * step(y, 4, 10) > .5), 1, 0)
    col = np.where((band > .5), 0, col)
    col = np.where(strap > .5, 2, col)
    dark = np.maximum(np.maximum(lines * m, groove(y - 2.2, 1.1) * (np.abs(x) > 24) * (z < 38)), 0)
    return d * .8, col, dark


def finger(length, r0, r1, tip=False, thumb=False):
    def f(x, y, z):
        a = (0, 0, 0)
        b = (0, 0, -length)
        d = capsule(x, y, z, a, b, r0, r1, 1.03)
        if tip:
            d = join(d, ell(x, y, z, (0, -.8, -length), (r1 * .96, r1 * .9, r1 * 1.02)), 3)
        d = d + noise(x, y, z, 17, 3 + int(length)) * .35
        # rings of cloth where it bends, on the inside
        for c in (1, 6):
            d = d + .75 * groove(z + c, 1.2) * step(y, 3, -4)
        side = groove(y - .4, .75)
        d = d + .55 * side * step(z, 6, 0)                                             # seam down both sides
        pad = np.zeros_like(x)
        if not tip:
            lo, hi = -length + (4 if not thumb else 6), -5
            pad = step(np.abs(x), r0 * .72, r0 * .58) * step(y, 2, 5) * step(z, lo - 1.2, lo + .6) * step(z, hi + 1.2, hi - .6)
            d = d - 1.5 * pad * (1 - .7 * groove(z - (lo + hi) / 2, .8))
        else:
            d = d + .55 * groove(z + length - 1, .7)                                   # cap sewn on the tip
        return d * .85, np.where(pad > .5, 1, 0), side * .8
    return f


def crease_list():
    """Folds of the cloth: where each lies (millimetres up the arm, angle), how it runs, how long, wide and deep it is."""
    r = np.random.default_rng(12)
    out = []
    for lo, hi, n, deep in ((46, 130, 13, 1.), (130, 270, 11, .75), (270, 430, 16, 1.15), (430, 690, 16, .8)):
        for i in range(n):
            out.append((lo + (hi - lo) * (i + r.uniform(.1, .9)) / n, r.uniform(-np.pi, np.pi), r.uniform(-.55, .55), r.uniform(26, 58), r.uniform(5.5, 10), deep * r.uniform(2.2, 4.2)))
    return out


def sleeve(x, y, z):
    l = -y                                                                             # millimetres from the wrist up
    r = 33.5 + 17 * step(l, 10, 330) - 2 * step(l, 440, 700)
    a = np.arctan2(z, x)
    rr = np.sqrt(x ** 2 + (z / 1.03) ** 2)
    d = rr - r - noise(x, y, z, 95, 5, 2) * 2.6 * step(l, 30, 70) - noise(x, y, z, 34, 6, 2) * .7 * step(l, 34, 60)
    gully = 0
    for l0, a0, tilt, long, wide, deep in FOLDS:                                       # a raised roll with a valley under it
        u = (np.mod(a - a0 + np.pi, 2 * np.pi) - np.pi) * r
        v = l - l0 - u * tilt - u * u * .0035
        fade = np.exp(-(u / long) ** 4)
        d = d - deep * fade * np.exp(-(v / wide) ** 2)
        low = fade * np.exp(-((v + wide * 1.35) / (wide * .7)) ** 2)
        d = d + deep * .55 * low
        gully = np.maximum(gully, low * deep / 4)
    hem = step(l, 36, 33) * step(l, 9, 11)
    seam = np.mod(a + 2.2 + np.pi, 2 * np.pi) - np.pi
    d = d - 1.5 * hem + .8 * (groove(l - 31, .9) + groove(l - 14, .9)) + .9 * groove(seam * r, .9) * step(l, 34, 40)
    d = np.maximum(np.maximum(d, 10 - l), l - 700)
    return d * .6, np.full(x.shape, 3), np.clip(groove(l - 31, 1.2) + groove(l - 14, 1.2) + groove(seam * r, 1.2) + gully * .5, 0, 1)


def bare(length, r0, r1, tip=False, edge=None):
    """A finger out of a fingerless glove. edge: where the cloth stops, counted from the joint."""
    def f(x, y, z):
        d = capsule(x, y, z, (0, 0, 0), (0, 0, -length), r0, r1, 1.02)
        if tip:
            d = join(d, ell(x, y, z, (0, -.6, -length), (r1 * .97, r1 * .9, r1 * 1.05)), 3)
        d = d - .5 * step(np.abs(z), 7, 2) * step(y, -4, 5)                            # the knuckle
        for c, w in ((-1.6, .5), (.2, .55), (2., .5)):
            d = d + .42 * groove(z - c, w) * step(y, 3, 7)
        for c in (.5, 4.5):
            d = d + .5 * groove(z + c, .8) * step(y, -2, -6)                           # folds on the inside
        d = d + noise(x, y, z, 9, 3 + int(length)) * .12
        col, dark = np.full(x.shape, 4), np.zeros_like(x)
        if tip:
            u, v = x / (r1 * .66), (z + length - .5) / (r1 * .78)
            nail = step((u ** 4 + v ** 4) ** .25, 1.06, .96) * step(y, 2, 4)
            rim = np.exp(-(((u ** 4 + v ** 4) ** .25 - 1.06) / .07) ** 2) * step(y, 2, 4)
            d = d + .35 * rim - .15 * nail
            col, dark = np.where(nail > .5, 5, 4), rim * .7
        if edge is not None:
            on = step(z, -edge - .6, -edge + .6)
            hem = groove(z + edge - 1.6, 1.3)
            d = d - 1.5 * on - .5 * hem * on + .5 * on * groove(y - .4, .75) + on * noise(x, y, z, 15, 8) * .3
            col, dark = np.where(on > .5, 0, col), np.maximum(np.exp(-((z + edge + .5) / .7) ** 2) * .8, on * groove(z + edge - 3.4, .6))
        return d * .85, col, dark
    return f


def forearm(x, y, z):
    """A bare arm: narrow at the wrist, the muscle nearest the elbow."""
    l = -y
    r = 26.5 + 15 * step(l, 40, 250) - 3 * step(l, 330, 460) + 6 * step(l, 480, 700)
    a = np.arctan2(z, x)
    flat = 1 - .16 * step(l, 150, 20)
    d = np.sqrt(x ** 2 + (z / flat) ** 2) - r
    d = d - 1.6 * step(l, 60, 160) * np.cos(2 * a + l * .006) - noise(x, y, z, 120, 5, 2) * 1.5 - noise(x, y, z, 12, 6, 2) * .12
    vein = 0
    for a0, run, l0, l1 in ((1.2, .0032, 40, 300), (2.1, -.0026, 70, 330), (.5, .004, 110, 260)):
        u = (np.mod(a - a0 - (l - l0) * run - .12 * np.sin(l / 26) + np.pi, 2 * np.pi) - np.pi) * r
        vein = np.maximum(vein, np.exp(-(u / 2.1) ** 2) * step(l, l0, l0 + 25) * step(l, l1, l1 - 40))
    tendon = sum(np.exp(-(((a - q) * r) / 2.6) ** 2) for q in (-1.35, -1.75)) * step(l, 90, 30)
    d = d - .75 * vein - .8 * tendon
    d = np.maximum(np.maximum(d, 10 - l), l - 700)
    return d * .7, np.full(x.shape, 4), vein * .12


FOLDS = crease_list()
PARTS = {'palm': (palm, (-52, -34, -52), (52, 38, 94), .9, 2600), 'segA': (finger(31, 11.9, 11.4), (-16, -16, -46), (16, 18, 16), .55, 560),
         'segB': (finger(22, 11.4, 10.8), (-15, -15, -36), (15, 17, 15), .55, 520), 'segC': (finger(15, 10.8, 9.6, True), (-14, -14, -29), (14, 15, 14), .5, 520),
         'thA': (finger(30, 15, 13.2, False, True), (-20, -20, -47), (20, 21, 19), .65, 560), 'thB': (finger(22, 13.2, 11.4, True), (-17, -17, -37), (17, 18, 17), .6, 520),
         'sleeve': (sleeve, (-70, -704, -70), (70, 14, 70), 1.7, 3600)}


if WHO == 'terrorist':
    PARTS.update({'segA': (bare(31, 11.4, 10.6, edge=17), *PARTS['segA'][1:]), 'segB': (bare(22, 10.6, 9.8), *PARTS['segB'][1:]),
                  'segC': (bare(15, 9.8, 8.8, True), *PARTS['segC'][1:]), 'thA': (bare(30, 14.4, 12.4, edge=16), *PARTS['thA'][1:]),
                  'thB': (bare(22, 12.4, 10.8, True), *PARTS['thB'][1:]), 'sleeve': (forearm, *PARTS['sleeve'][1:])})


def solid(name):
    f, lo, hi, h, keep = PARTS[name]
    ax = [np.arange(a, b + h, h) for a, b in zip(lo, hi)]
    d, _, _ = f(*np.meshgrid(*ax, indexing='ij'))
    v, t, _, _ = marching_cubes(d.astype(np.float32), 0, spacing=(h, h, h))
    v = v + np.array(lo)
    # settle the points on the true surface: smoother than the grid
    for _ in range(2):
        e = .25
        x, y, z = v.T
        c = f(x, y, z)[0]
        g = np.stack([f(x + e, y, z)[0] - c, f(x, y + e, z)[0] - c, f(x, y, z + e)[0] - c], 1) / e
        v = v - np.clip(c / np.maximum((g ** 2).sum(1), .05), -h, h)[:, None] * g
    _, col, dark = f(*v.T)
    base = np.array([GLOVE, PAD, DARK, OLIVE, SKIN, NAIL])[col]
    x, y, z = v.T
    mott = noise(x, y, z, 55, 21) * .16 + noise(x, y, z, 14, 22) * .08
    rub = np.clip(noise(x, y, z, 38, 23) - .35, 0, 1)
    flesh = np.isin(col, (4, 5))
    mott, rub = np.where(flesh, mott * .55, mott), np.where(flesh, 0, rub)
    c = base * (1 + mott)[:, None] * (1 - .62 * np.clip(dark, 0, 1))[:, None] + rub[:, None] * np.array([.028, .022, .015])
    c = np.where(flesh[:, None], c * (1 + noise(x, y, z, 30, 31)[:, None] * np.array([.05, -.05, -.08])), c)
    bm = bpy.data.meshes.new(name + '_hi')
    P = np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1) / 1000                               # to Blender's axes, in metres
    bm.from_pydata(P.tolist(), [], t[:, ::-1].tolist())
    bm.update()
    at = bm.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.concatenate([np.clip(c, 0, 1), np.ones((len(c), 1))], 1).astype(np.float32).ravel())
    o = bpy.data.objects.new(name + '_hi', bm)
    bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.shade_smooth()
    low = o.copy()
    low.data = o.data.copy()
    low.name = low.data.name = f'fp{WHO}_' + name
    bpy.context.scene.collection.objects.link(low)
    m = low.modifiers.new('d', 'DECIMATE')
    m.ratio = keep / len(t)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.modifier_apply(modifier='d')
    return o, low


def cloth(image):
    m = bpy.data.materials.new('hi')
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    bs = N['Principled BSDF']
    c = N.new('ShaderNodeVertexColor')
    c.layer_name = 'c'
    co = N.new('ShaderNodeTexCoord')
    weave = N.new('ShaderNodeTexNoise')
    weave.inputs['Scale'].default_value, weave.inputs['Detail'].default_value = 1500, 2
    L.new(co.outputs['Object'], weave.inputs['Vector'])
    bump = N.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = .5, .0004
    L.new(weave.outputs[0], bump.inputs['Height'])
    L.new(bump.outputs[0], bs.inputs['Normal'])
    ao = N.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = .012
    curve = N.new('ShaderNodeMapRange')
    for i, v in ((1, .25), (2, .95), (3, .34), (4, 1.06)):
        curve.inputs[i].default_value = v
    L.new(ao.outputs['AO'], curve.inputs[0])
    dot = N.new('ShaderNodeMapRange')
    for i, v in ((1, .3), (2, .7), (3, .86), (4, 1.12)):
        dot.inputs[i].default_value = v
    L.new(weave.outputs[0], dot.inputs[0])
    mul = N.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    L.new(curve.outputs[0], mul.inputs[0])
    L.new(dot.outputs[0], mul.inputs[1])
    sc = N.new('ShaderNodeVectorMath')
    sc.operation = 'SCALE'
    L.new(c.outputs['Color'], sc.inputs[0])
    L.new(mul.outputs[0], sc.inputs['Scale'])
    em = N.new('ShaderNodeEmission')
    L.new(sc.outputs[0], em.inputs[0])
    m['em'] = em.name
    return m


def main(folder, size=1024):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    pairs = [solid(n) for n in PARTS]
    pics = {k: bpy.data.images.new('fps_' + k, size, size, alpha=True) for k in 'cn'}
    for p in pics.values():
        p.pixels.foreach_set(np.zeros(size * size * 4, np.float32))
    pics['n'].colorspace_settings.name = 'Non-Color'
    hi = cloth(pics['c'])
    lo = bpy.data.materials.new('M_fp' + WHO)
    lo.use_nodes = True
    N, L = lo.node_tree.nodes, lo.node_tree.links
    tex = {k: N.new('ShaderNodeTexImage') for k in 'cn'}
    for k in tex:
        tex[k].image = pics[k]
    bpy.ops.object.select_all(action='DESELECT')
    for a, b in pairs:
        a.data.materials.append(hi)
        b.data.materials.append(lo)
        while b.data.color_attributes:
            b.data.color_attributes.remove(b.data.color_attributes[0])
        b.data.uv_layers.new(name='uv')
        b.select_set(True)
    bpy.context.view_layer.objects.active = pairs[0][1]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=.004, area_weight=.4, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.use_denoising = False
    sc.render.bake.margin = 0
    sc.render.bake.use_selected_to_active = True
    sc.render.bake.cage_extrusion = .003
    sc.render.bake.max_ray_distance = .008
    out = hi.node_tree.nodes['Material Output'].inputs['Surface']
    for key, kind, samples in (('c', 'EMIT', 24), ('n', 'NORMAL', 8)):
        src = hi.node_tree.nodes[hi['em'] if key == 'c' else 'Principled BSDF']
        hi.node_tree.links.new(src.outputs[0], out)
        N.active = tex[key]
        sc.cycles.samples = samples
        for a, b in pairs:
            for p, q in pairs:
                p.hide_render = p is not a
                q.hide_render = q is not b
            bpy.ops.object.select_all(action='DESELECT')
            a.select_set(True)
            b.select_set(True)
            bpy.context.view_layer.objects.active = b
            bpy.ops.object.bake(type=kind, use_clear=False)
        B.spread(pics[key], size, 14, 'mean' if key == 'c' else (.5, .5, 1))
        pics[key].filepath_raw = f'/tmp/gv/fp{WHO}_{key}.png'
        pics[key].file_format = 'PNG'
        pics[key].save()
    bs = N['Principled BSDF']
    bs.inputs['Roughness'].default_value, bs.inputs['Metallic'].default_value = .92, 0
    L.new(tex['c'].outputs[0], bs.inputs['Base Color'])
    nm = N.new('ShaderNodeNormalMap')
    L.new(tex['n'].outputs[0], nm.inputs['Color'])
    L.new(nm.outputs[0], bs.inputs['Normal'])
    bpy.ops.object.select_all(action='DESELECT')
    for i, (a, b) in enumerate(pairs):
        bpy.data.objects.remove(a)
        b.hide_render = False
        b.select_set(True)
    path = os.path.join(folder, f'fp{WHO}.glb')
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_image_format='WEBP', export_image_quality=82, export_yup=True,
                              export_apply=True, export_animations=False, export_extras=False, export_tangents=False)
    B.slim(path)
    print('BUILT', os.path.getsize(path) // 1024, 'KB', {b.name: len(b.data.polygons) for _, b in pairs})


if __name__ == '__main__':
    main(sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '../../src/assets/models/players'))
