"""Builds the guns and bakes their paint: python3 bake.py mp7,aug [folder]. Needs `pip install bpy pillow`.
Each gun becomes one file with the parts body, mag and action, sharing a colour, a normal and a roughness/metal picture."""
import json
import math
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy
import mathutils
import numpy as np
import kit
import look
from arsenal import NEW
from guns import GUNS

from arsenal import KEEP, SIGHTS

# colour, colour where it is worn, metal, roughness, how much it wears, grain, radius of the rounded edges
M = {
    'metal': ((.06, .063, .07), (.42, .42, .43), .85, .38, .95, .25, .0011), 'grey': ((.13, .134, .142), (.48, .48, .49), .85, .38, .6, .25, .0011),
    'steel': ((.36, .365, .38), (.6, .6, .6), 1, .28, .3, .2, .0008), 'poly': ((.027, .028, .03), (.13, .13, .132), 0, .55, .8, .8, .0016),
    'polygrip': ((.022, .023, .024), (.11, .11, .11), 0, .7, .7, 1, .0022), 'green': ((.078, .098, .042), (.2, .22, .13), 0, .56, .6, .7, .002),
    'tan': ((.3, .215, .12), (.5, .42, .3), 0, .56, .65, .7, .0018), 'wood': ((.2, .066, .018), (.4, .2, .08), 0, .4, .5, 1, .002),
    'woodgrip': ((.13, .04, .012), (.3, .13, .05), 0, .45, .5, 1, .002), 'rubber': ((.016, .016, .017), (.05, .05, .05), 0, .88, .3, .6, .0018),
    'smoke': ((.04, .036, .03), (.13, .12, .1), 0, .2, .3, .2, .0014), 'amber': ((.13, .072, .026), (.3, .2, .1), 0, .24, .4, .2, .0014),
    'brass': ((.5, .31, .08), (.7, .5, .22), .3, .32, .2, .1, .0008), 'lens': ((.015, .035, .09), (.02, .04, .1), 0, .06, 0, 0, .0002), 'blued': ((.092, .086, .068), (.42, .37, .27), .72, .37, .75, 1.2, .0010), 'cover': ((.1, .093, .073), (.46, .4, .29), .72, .33, .85, 1.1, .0012),
    'maga': ((.082, .077, .061), (.44, .38, .27), .72, .35, .85, 1.1, .0012), 'bare': ((.42, .42, .42), (.62, .62, .61), 1, .26, .3, .15, .0008),
    'dark': ((.006, .006, .006), (.006, .006, .006), 0, .9, 0, 0, .0004), 'tip': ((.95, .95, .9), (.8, .8, .78), 0, .6, .2, 0, .0002), 'copper': ((.42, .17, .08), (.6, .3, .17), .6, .34, .2, .1, .0008), 'plum': ((.105, .034, .027), (.27, .13, .1), 0, .33, .5, .8, .0018), 'carrier': ((.085, .083, .08), (.42, .41, .39), .9, .3, .6, .3, .0009), 'mark': ((.55, .54, .5), (.3, .3, .3), 0, .6, .4, 0, .0002),
    'akwood': ((.245, .105, .034), (.6, .43, .26), 0, .34, 1., 1, .0030), 'akgrip': ((.22, .068, .018), (.38, .19, .08), 0, .38, .8, 1, .002),
    'gpoly': ((.064, .062, .053), (.24, .225, .18), 0, .52, .55, 1.3, .0014), 'gcheck': ((.056, .054, .045), (.24, .22, .17), 0, .6, .6, 1.2, .0016),
    'black': ((.036, .036, .035), (.16, .155, .14), 0, .55, .6, 1.2, .0014), 'gsteel': ((.13, .125, .108), (.46, .43, .36), .78, .34, .7, .8, .0010),
    'chrome': ((.31, .31, .3), (.55, .55, .53), .95, .27, .45, .3, .0010), 'nickel': ((.19, .19, .18), (.5, .49, .46), .9, .28, .6, .4, .0010),
    'olive': ((.135, .15, .075), (.32, .33, .22), 0, .5, .6, 1.2, .0016), 'sand': ((.4, .285, .16), (.62, .52, .38), 0, .52, .6, 1.2, .0016),
    'alu': ((.27, .27, .255), (.5, .5, .48), .8, .4, .6, .8, .0012), 'waffle': ((.36, .27, .15), (.55, .45, .3), 0, .3, .5, .8, .0014),
    'walnut': ((.155, .062, .025), (.42, .25, .14), 0, .3, .8, 1, .0022), 'fire': ((.5, .11, .02), (.8, .4, .2), 0, .5, .3, .3, .0012),
    'white': ((.62, .63, .62), (.8, .8, .78), 0, .45, .5, .6, .0014), 'red': ((.4, .025, .02), (.6, .2, .16), .1, .45, .6, .6, .0014),
    'yellow': ((.62, .45, .03), (.8, .7, .4), 0, .5, .5, .5, .0012), 'teal': ((.02, .5, .34), (.4, .75, .62), 0, .4, .3, .3, .0012),
    'pbox': ((.055, .115, .062), (.3, .4, .3), 0, .5, .55, 1.4, .0024), 'camo': ((.21, .25, .14), (.45, .45, .33), 0, .92, .25, 2.4, .003),
    'khaki': ((.36, .33, .13), (.55, .52, .32), 0, .75, .5, 2.2, .0014), 'gold': ((.42, .28, .09), (.7, .52, .25), .85, .34, .5, .4, .0008),
    'skin': ((.52, .5, .44), (.7, .68, .6), 0, .6, .3, 3, .001), 'zeus': ((.052, .042, .034), (.26, .18, .1), .15, .42, .7, 1, .0012),
    'zlit': ((.03, .62, .36), (.2, .8, .55), 0, .35, .2, .2, .0008), 'zglow': ((.1, .85, .55), (.3, .9, .7), 0, .3, .1, .1, .0006),
    'cast': ((.058, .06, .055), (.28, .27, .24), .2, .55, .5, 2.6, .0014), 'olivemetal': ((.14, .135, .075), (.42, .4, .32), .5, .42, .8, .6, .0008),
    'gunblue': ((.1, .12, .115), (.42, .44, .42), .7, .36, .7, .5, .0008), 'tanpaint': ((.42, .29, .18), (.6, .5, .4), 0, .5, .7, .8, .001),
    'label': ((.5, .46, .36), (.62, .58, .5), 0, .8, .3, .6, .0006), 'rag': ((.17, .13, .11), (.3, .27, .25), 0, .92, .3, 2.6, .0016),
    'army': ((.092, .102, .058), (.34, .34, .26), .25, .55, .7, 1.2, .002), 'clay': ((.44, .35, .22), (.6, .53, .4), 0, .8, .4, 1.6, .003), 'tape': ((.4, .41, .42), (.6, .6, .6), .45, .4, .5, .8, .001),
    'lcd': ((.17, .19, .03), (.3, .32, .1), 0, .2, .2, .1, .0008), 'key': ((.5, .49, .44), (.62, .6, .55), 0, .5, .4, .5, .001), 'ribbon': ((.42, .42, .42), (.6, .6, .6), 0, .55, .2, .2, .0006),
    'canvas': ((.112, .115, .075), (.3, .29, .2), 0, .95, .35, 2.6, .003), 'strap': ((.115, .078, .045), (.3, .24, .16), 0, .9, .3, 2.2, .0012), 'golddark': ((.27, .16, .03), (.6, .42, .16), .85, .45, .4, .6, .001),
    'plank': ((.27, .18, .1), (.46, .36, .24), 0, .75, .6, 1, .004), 'chute': ((.46, .05, .035), (.6, .2, .16), 0, .85, .2, 2, .004), 'redbox': ((.34, .05, .04), (.5, .26, .2), 0, .7, .5, .8, .002),
    'screen': ((.008, .03, .024), (.02, .06, .05), 0, .12, 0, 0, .001),
    'glass': ((.02, .06, .02), (.12, .2, .12), 0, .1, .3, .1, .0014), 'cloth': ((.34, .28, .2), (.5, .45, .36), 0, .95, .3, 2.4, .0016),
    'edge': ((.5, .5, .49), (.75, .75, .74), 1, .2, .3, .2, .0006), 'cord': ((.03, .03, .034), (.12, .12, .12), 0, .8, .3, 1.6, .0012),
    'pcb': ((.04, .3, .06), (.3, .5, .3), 0, .5, .3, .4, .001), 'blue': ((.03, .1, .42), (.3, .4, .6), 0, .45, .5, .5, .0012),
    'x': ((.03, .03, .03), (.1, .1, .1), 1, .5, 0, 0, .001),
}


FRESH = {'blued', 'cover', 'maga', 'akwood', 'plum', 'carrier', 'gpoly', 'gcheck', 'black', 'gsteel', 'chrome', 'nickel', 'olive', 'sand', 'alu', 'waffle', 'walnut', 'white', 'red', 'yellow', 'teal', 'cloth', 'cord', 'blue', 'edge', 'pbox', 'camo', 'khaki', 'gold', 'skin', 'zeus', 'cast', 'olivemetal', 'gunblue', 'tanpaint', 'label', 'rag', 'army', 'clay', 'tape', 'key', 'canvas', 'strap', 'golddark', 'plank', 'chute', 'redbox'}
FAR = {'rifle', *NEW} - {'nade'}       # these also bring a light copy for other players' hands
SIZE = {**dict.fromkeys(['rifle', *NEW], 2048), 'knife': 1024, 'katana': 1024, 'reddot': 512, 'optic': 512, 'attach': 1024}        # the new guns get twice the detail


def material(name, pictures):
    col, worn, metal, rough, wear, grain, radius = M[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    N, L = t.nodes, t.links

    def node(kind, inputs=None, **attrs):
        n = N.new('ShaderNode' + kind)
        for k, v in attrs.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            if hasattr(v, 'links'):
                L.new(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v
        return n

    def math_(op, a, b=0., c=0.):
        return node('Math', {0: a, 1: b, 2: c}, operation=op).outputs[0]

    def ramp(v, a, b, lo=0., hi=1.):
        return node('MapRange', {0: v, 1: a, 2: b, 3: lo, 4: hi}, clamp=True).outputs[0]

    def blend(f, a, b):
        n = node('Mix', data_type='RGBA')
        L.new(f, n.inputs[0])
        for i, v in ((6, a), (7, b)):
            if hasattr(v, 'links'):
                L.new(v, n.inputs[i])
            else:
                n.inputs[i].default_value = (*v, 1)
        return n.outputs[2]
    co = node('TexCoord').outputs['Object']

    def noise(scale, detail=4, stretch=None):
        at = co
        if stretch:
            at = node('Mapping', {'Vector': co, 'Scale': stretch}).outputs[0]
        return node('TexNoise', {'Vector': at, 'Scale': scale, 'Detail': detail}).outputs[0]
    geo = node('NewGeometry')
    soft = node('Bevel', {'Radius': radius * 1.6}, samples=6).outputs[0]
    edge = math_('SUBTRACT', 1., node('VectorMath', {0: soft, 1: geo.outputs['Normal']}, operation='DOT_PRODUCT').outputs['Value'])
    ao = node('AmbientOcclusion', {'Distance': .016}, samples=8).outputs['AO']
    big, mid, fine = noise(26, 5), noise(95, 5), noise(900, 3)
    # worn edges, broken up; scuffs on the flats
    fresh = name in FRESH
    worn_edge = math_('MULTIPLY', ramp(edge, .03, .16), ramp(mid, .38, .56))
    if fresh:                                         # rubbed through here and there, not outlined
        patchy = math_('MULTIPLY', ramp(noise(48, 4), .5, .62), ramp(noise(210, 3), .42, .56))
        worn_edge = math_('MULTIPLY', ramp(edge, .05, .22), patchy)
        if name == 'akwood':                          # chips and rubbed varnish along the corners and in a few spots
            chips = math_('MULTIPLY', ramp(noise(70, 6, (1.6, .4, 1.6)), .6, .66), ramp(noise(17, 2), .5, .58))
            worn_edge = math_('MINIMUM', math_('ADD', worn_edge, math_('MULTIPLY', chips, .62)), 1.)
    scuff = math_('MULTIPLY', ramp(noise(60, 6, (1, .25, 1.6)), .66, .74), ramp(big, .5, .62))
    w = math_('MULTIPLY', math_('MINIMUM', math_('ADD', worn_edge, math_('MULTIPLY', scuff, .35)), 1.), wear)
    # thin scratches in three directions, in patches
    scratch = None
    for turn, thin, off in ((.35, 420, 0.), (-.6, 520, 3.), (1.25, 460, 7.)):
        at = node('Mapping', {'Vector': co, 'Rotation': (turn, 0, 0), 'Location': (off, off, off), 'Scale': (1, 24, 1)}, vector_type='TEXTURE').outputs[0]
        line = math_('MULTIPLY', ramp(node('TexNoise', {'Vector': at, 'Scale': thin, 'Detail': 1}).outputs[0], .7, .75), ramp(noise(31 + off, 3), .5, .62))
        scratch = line if scratch is None else math_('MAXIMUM', scratch, line)
    scratch = math_('MULTIPLY', scratch, (.28 if fresh else .55) * wear)
    w = math_('MAXIMUM', w, scratch)
    tint = blend(ramp(big, .3, .7), tuple(c * .78 for c in col), tuple(c * 1.2 for c in col))
    r = math_('ADD', ramp(mid, .3, .7, rough - .07, rough + .08), 0.)
    height = math_('MULTIPLY', fine, .35 * grain)
    if name in ('akwood', 'akgrip', 'walnut', 'plank'):           # layered wood under old varnish: long grain, thin glue lines, dark dents
        run = (lambda a, b: (a, a, b)) if name != 'akwood' else (lambda a, b: (a, b, a))
        grain = noise(48, 9, run(3.6, .1))
        pores = noise(420, 5, run(2.2, .035))
        tint = blend(ramp(grain, .3, .7), tuple(c * .62 for c in col), tuple(c * 1.28 for c in col))
        tint = blend(math_('MULTIPLY', ramp(pores, .5, .64), .75), tint, tuple(c * .3 for c in col))
        dents = math_('MULTIPLY', ramp(noise(75, 2), .68, .73), ramp(big, .45, .6))
        tint = blend(math_('MULTIPLY', dents, .7), tint, tuple(c * .22 for c in col))
        height = math_('SUBTRACT', math_('MULTIPLY', pores, -.45), math_('MULTIPLY', dents, 1.3))
    if name == 'camo':
        blot = noise(17, 2)
        tint = blend(ramp(blot, .5, .515), (.12, .165, .085), (.34, .3, .19))
        tint = blend(ramp(noise(21, 2, (1, 1.3, .8)), .57, .585), tint, (.1, .07, .04))
        weave = noise(1500, 1)
        height = math_('MULTIPLY', weave, 2.)
    if name.startswith('wood'):
        rings = noise(34, 6, (3.2, .22, 3.2))
        lines = noise(150, 4, (3, .06, 3))
        tint = blend(ramp(rings, .36, .64), tuple(c * .42 for c in col), tuple(c * 1.5 for c in col))
        tint = blend(math_('MULTIPLY', ramp(lines, .52, .66), .5), tint, tuple(c * .25 for c in col))
        height = math_('MULTIPLY', lines, .5)
    if name in ('polygrip', 'woodgrip', 'gcheck'):       # chequering
        xyz = node('SeparateXYZ', {0: co})
        a, b = math_('ADD', xyz.outputs[1], xyz.outputs[2]), math_('SUBTRACT', xyz.outputs[1], xyz.outputs[2])
        dots = math_('MULTIPLY', math_('ABSOLUTE', math_('SINE', math_('MULTIPLY', a, 560.))), math_('ABSOLUTE', math_('SINE', math_('MULTIPLY', b, 560.))))
        height = math_('ADD', height, math_('MULTIPLY', dots, 1.1 if name != 'woodgrip' else .7))
        tint = blend(ramp(dots, .15, .5, .4, 0.), tint, tuple(c * .4 for c in col))
    color = blend(w, tint, worn)
    grime = ramp(ao, .35, .95, .45 if fresh else .3, 1.)
    dirt = math_('MULTIPLY', ramp(ao, .85, .4), ramp(mid, .4, .65, .1, .55))
    if fresh:                                         # smudges and dust, so no surface is one flat colour
        haze = math_('MULTIPLY', ramp(noise(14, 6), .42, .7), .1 if name in ('gpoly', 'gcheck', 'black', 'zeus', 'olive', 'sand', 'white', 'army') else .3 if not name in ('chrome', 'nickel') else .17)
        dirt = math_('MAXIMUM', dirt, haze if name != 'akwood' else math_('MULTIPLY', haze, 1.4))
    color = blend(dirt, color, (.05, .038, .026))
    dark = node('Mix', {0: 1.}, data_type='RGBA', blend_type='MULTIPLY')
    L.new(color, dark.inputs[6])
    g = node('CombineColor', {0: grime, 1: grime, 2: grime})
    L.new(g.outputs[0], dark.inputs[7])
    keep = math_('SUBTRACT', 1., math_('MULTIPLY', dirt, .8))
    r = math_('ADD', math_('MULTIPLY', r, math_('SUBTRACT', 1., math_('MULTIPLY', w, .3))), math_('MULTIPLY', dirt, .3))
    rm = node('CombineColor', {0: 1., 1: r, 2: math_('MULTIPLY', keep, float(metal))})
    bs = N['Principled BSDF']
    bump = node('Bump', {'Height': height, 'Strength': .28, 'Distance': .0006, 'Normal': node('Bevel', {'Radius': radius}, samples=8).outputs[0]})
    L.new(bump.outputs[0], bs.inputs['Normal'])
    em = node('Emission')
    im = node('TexImage')
    im.name = 'target'
    im.image = pictures['c']
    N.active = im
    m['kind'] = name
    m['color'], m['rm'] = dark.outputs[2].node.name, rm.name
    return m


def collect(keep_apart=('body', 'mag', 'action')):
    """One finished mesh for each part."""
    out = {}
    dg = bpy.context.evaluated_depsgraph_get()
    for name in keep_apart:
        objs = [o for o, p in kit.items() if p == name]
        if not objs:
            continue
        made = []
        for o in objs:
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
            n = bpy.data.objects.new(name, me)
            bpy.context.scene.collection.objects.link(n)
            made.append(n)
        bpy.ops.object.select_all(action='DESELECT')
        for n in made:
            n.select_set(True)
        bpy.context.view_layer.objects.active = made[0]
        bpy.ops.object.join()
        out[name] = bpy.context.view_layer.objects.active
        out[name].name = name
    for o, _ in kit.items():
        bpy.data.objects.remove(o)
    return out


def spread(image, size, steps=8, rest=None):
    """Lets the paint run a little past the edge of every piece, without running into its neighbours."""
    a = np.empty(size * size * 4, np.float32)
    image.pixels.foreach_get(a)
    a = a.reshape(size, size, 4)
    full = a[..., 3] > .5
    if image.colorspace_settings.name == 'Non-Color':  # these pictures are never black, and come out of the baker marked as full everywhere
        full = a[..., :3].sum(-1) > .05
    for _ in range(steps):
        total, n = np.zeros_like(a[..., :3]), np.zeros((size, size), np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            f = np.roll(full, (dy, dx), (0, 1))
            total += np.roll(a[..., :3], (dy, dx), (0, 1)) * f[..., None]
            n += f
        new = ~full & (n > 0)
        a[new, :3] = total[new] / n[new][:, None]
        full |= new
    if rest:                                          # nothing dark left between the pieces to bleed in from far away
        a[~full, :3] = rest if rest != 'mean' else a[full, :3].mean(0)
    a[..., 3] = 1
    image.pixels.foreach_set(a.ravel())


def far(parts, pivots, name, keep=.24):
    """The whole gun in one light piece, for the hands of other players and the shop."""
    made = []
    for k, o in parts.items():
        c = o.copy()
        c.data = o.data.copy()
        v = pivots.get(k, (0, 0, 0))
        c.data.transform(mathutils.Matrix.Translation((v[0], -v[2], v[1])))
        bpy.context.scene.collection.objects.link(c)
        made.append(c)
    bpy.ops.object.select_all(action='DESELECT')
    for c in made:
        c.select_set(True)
    bpy.context.view_layer.objects.active = made[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio, m.delimit = keep, {'UV'}
    o.name = o.data.name = name + '_far'
    return o


def slim(path):
    """Stores directions and picture positions in small numbers. three.js reads them without a decoder."""
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    g, data = json.loads(b[20:20 + n]), b[20 + n + 8:]
    small = {}
    for m in g['meshes']:
        for p in m['primitives']:
            small[p['attributes']['NORMAL']], small[p['attributes']['TEXCOORD_0']] = 'n', 'u'
    views, out = [], b''

    def put(raw, **more):
        nonlocal out
        out += b'\0' * (-len(out) % 4)
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(raw), **more})
        out += raw
        return len(views) - 1
    for i, a in enumerate(g['accessors']):
        v = g['bufferViews'][a['bufferView']]
        raw = data[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
        if i in small:
            f = np.frombuffer(raw, '<f4').reshape(a['count'], -1)
            if small[i] == 'n':
                q = np.zeros((a['count'], 4), np.int8)
                q[:, :3] = np.round(np.clip(f, -1, 1) * 127)
                a['componentType'], a['normalized'] = 5120, True
            else:
                q = np.round(np.clip(f, 0, 1) * 65535).astype('<u2')
                a['componentType'], a['normalized'] = 5123, True
            a.pop('min', None)
            a.pop('max', None)
            a['bufferView'] = put(q.tobytes(), byteStride=4, target=34962)
        else:
            a['bufferView'] = put(raw, **({'target': v['target']} if 'target' in v else {}))
    for im in g['images']:
        v = g['bufferViews'][im['bufferView']]
        im['bufferView'] = put(data[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])
    out += b'\0' * (-len(out) % 4)
    g['bufferViews'], g['buffers'] = views, [{'byteLength': len(out)}]
    for k in ('extensionsUsed', 'extensionsRequired'):
        g[k] = sorted({*g.get(k, []), 'KHR_mesh_quantization'})
    j = json.dumps(g, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(out)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(out), b'BIN\0') + out)


def note(name, where):
    """Writes down where the muzzle, the sights and the magazine's hinge are, for the game to read."""
    path = os.path.join(HERE, '../../src/render/gunAnchors.json')
    book = json.load(open(path)) if os.path.exists(path) else {}
    book[name] = {k: [round(q, 4) for q in v] if isinstance(v, (list, tuple)) else round(v, 4) for k, v in where.items()}
    with open(path, 'w') as f:
        f.write('{\n' + ',\n'.join(f'  "{k}": {json.dumps(v)}' for k, v in sorted(book.items())) + '\n}\n')


def bake(name, parts, size, folder, pivots, prefix='g'):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.use_denoising = False
    sc.render.bake.margin = 0
    pics = {k: bpy.data.images.new(k, size, size, alpha=True, float_buffer=False) for k in 'cnr'}
    for p in pics.values():
        p.pixels.foreach_set(np.zeros(size * size * 4, np.float32))
        p.alpha_mode = 'CHANNEL_PACKED'
    pics['n'].colorspace_settings.name = pics['r'].colorspace_settings.name = 'Non-Color'
    mats = {}
    for o in parts.values():
        for i, s in enumerate(o.material_slots):
            k = s.material['kind']
            if k not in mats:
                mats[k] = material(k, pics)
            s.material = mats[k]
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts.values():
        o.select_set(True)
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.uv_layers.new(name='uv')
    bpy.context.view_layer.objects.active = next(iter(parts.values()))
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.0034 if name in SIZE else .0022, area_weight=.2, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for key, kind, samples in (('c', 'EMIT', 7), ('r', 'EMIT', 3), ('n', 'NORMAL', 7)):
        for m in mats.values():
            t = m.node_tree
            t.nodes['target'].image = pics[key]
            t.nodes.active = t.nodes['target']
            out = t.nodes['Material Output'].inputs['Surface']
            if key == 'n':
                t.links.new(t.nodes['Principled BSDF'].outputs[0], out)
            else:
                src = t.nodes[m['color']].outputs[2] if key == 'c' else t.nodes[m['rm']].outputs[0]
                t.links.new(src, t.nodes['Emission'].inputs[0])
                t.links.new(t.nodes['Emission'].outputs[0], out)
        sc.cycles.samples = samples
        for i, o in enumerate(parts.values()):       # one part at a time, so a magazine does not shade its own well
            for q in parts.values():
                q.hide_render = q is not o
            bpy.ops.object.select_all(action='DESELECT')
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.bake(type=kind, use_clear=False)
        spread(pics[key], size, *((40, (.5, .5, 1) if key == 'n' else 'mean') if name in SIZE else ()))
        if key == 'r' and size > 1024:                 # shine needs less detail than colour
            pics[key].scale(1024, 1024)
        pics[key].filepath_raw = f'/tmp/gv/{name}_{key}.png'
        pics[key].file_format = 'PNG'
        pics[key].save()
    final = bpy.data.materials.new('M_' + prefix + name)
    final.use_nodes = True
    t = final.node_tree
    bs = t.nodes['Principled BSDF']
    im = {k: t.nodes.new('ShaderNodeTexImage') for k in 'cnr'}
    for k in im:
        im[k].image = pics[k]
    t.links.new(im['c'].outputs[0], bs.inputs['Base Color'])
    sep = t.nodes.new('ShaderNodeSeparateColor')
    t.links.new(im['r'].outputs[0], sep.inputs[0])
    t.links.new(sep.outputs[1], bs.inputs['Roughness'])
    t.links.new(sep.outputs[2], bs.inputs['Metallic'])
    nm = t.nodes.new('ShaderNodeNormalMap')
    t.links.new(im['n'].outputs[0], nm.inputs['Color'])
    t.links.new(nm.outputs[0], bs.inputs['Normal'])
    for k, o in parts.items():
        o.hide_render = False
        o.data.materials.clear()
        o.data.materials.append(final)
        for p in o.data.polygons:
            p.material_index = 0
        v = pivots.get(k, (0, 0, 0))
        o.data.transform(mathutils.Matrix.Translation((-v[0], v[2], -v[1])))
        o.name = o.data.name = f'{prefix}{name}_{k}'
    if name in FAR:
        parts['far'] = far(parts, pivots, prefix + name)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts.values():
        o.select_set(True)
    path = os.path.join(folder, f'{prefix}{name}.glb')
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_image_format='WEBP', export_image_quality=78, export_yup=True,
                              export_apply=True, export_animations=False, export_extras=False, export_tangents=False)
    if name in SIZE:
        slim(path)
    print('BUILT', name, os.path.getsize(path) // 1024, 'KB', sum(len(o.data.loop_triangles) or len(o.data.polygons) for o in parts.values()))


if __name__ == '__main__':
    folder = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '../../src/assets/models/guns')
    for name in ([*GUNS, *SIGHTS] if sys.argv[1] == 'all' else sys.argv[1].split(',')):
        kit.reset()
        build, seat = GUNS[name] if name in GUNS else SIGHTS[name]
        where, seats = build(), {'mag': seat}
        if isinstance(where, dict):
            note(name, {**where, 'mag': seat})
            seats['action'] = where.get('act', (0, 0, 0))
        look.finish()
        bpy.context.view_layer.update()
        bake(name, collect(KEEP.get(name, ('body', 'mag', 'action'))), SIZE.get(name, 1024), folder, seats)
