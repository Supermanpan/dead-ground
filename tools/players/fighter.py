"""Turns the two player models into bodies that bend: one skin over 21 joints, all built the same way, so the same movement fits both.
   python3 tools/players/fighter.py terrorist cs2_terrorist.glb src/assets/models/players/terrorist.glb
   python3 tools/players/fighter.py soldier soldier_parts_as_fitted.glb src/assets/models/players/soldier.glb
Every joint is turned so that "no rotation" means the same pose for everybody: standing straight, arms hanging, palms forward.
Metres, Y up, facing +Z; "L" is the person's own left, at +X. Needs numpy, Pillow and, for the terrorist's bare arms, bpy."""
import io
import json
import struct
import sys

import numpy as np
from PIL import Image, ImageFilter

TYPES = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
SIZE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
JOINTS = [('pelvis', None), ('spine', 'pelvis'), ('chest', 'spine'), ('neck', 'chest'), ('head', 'neck')]
for _s in 'LR':
    JOINTS += [('clav' + _s, 'chest'), ('arm' + _s, 'clav' + _s), ('fore' + _s, 'arm' + _s), ('hand' + _s, 'fore' + _s),
               ('thigh' + _s, 'pelvis'), ('shin' + _s, 'thigh' + _s), ('foot' + _s, 'shin' + _s), ('toe' + _s, 'foot' + _s)]
NAMES = [j[0] for j in JOINTS]


class Glb:
    def __init__(self, path):
        raw = open(path, 'rb').read()
        n = struct.unpack('<I', raw[12:16])[0]
        self.doc, self.bin = json.loads(raw[20:20 + n]), raw[28 + n:]

    def get(self, i):
        a = self.doc['accessors'][i]
        v = self.doc['bufferViews'][a['bufferView']]
        t, c = np.dtype(TYPES[a['componentType']]), SIZE[a['type']]
        at, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride', t.itemsize * c)
        rows = np.ndarray((a['count'], c), t, self.bin, at, (step, t.itemsize))
        return rows.astype(np.float64 if t.kind == 'f' else np.int64)

    def image(self, i):
        v = self.doc['bufferViews'][self.doc['images'][i]['bufferView']]
        at = v.get('byteOffset', 0)
        return self.bin[at:at + v['byteLength']], self.doc['images'][i]['mimeType']


def unit(v):
    return v / np.linalg.norm(v)


def frame(way, front):
    """The limb runs along -Y, `front` is as near to +Z as it can be."""
    y = -unit(way)
    x = unit(np.cross(y, front))
    return np.stack([x, y, np.cross(x, y)], 1)


def quat(m):
    w = np.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2
    if w > 1e-3:
        q = np.array([(m[2, 1] - m[1, 2]) / (4 * w), (m[0, 2] - m[2, 0]) / (4 * w), (m[1, 0] - m[0, 1]) / (4 * w), w])
    else:
        i = int(np.argmax(np.diag(m)))
        j, k = (i + 1) % 3, (i + 2) % 3
        s = np.sqrt(1 + m[i, i] - m[j, j] - m[k, k]) * 2
        q = np.zeros(4)
        q[i], q[j], q[k], q[3] = s / 4, (m[j, i] + m[i, j]) / s, (m[k, i] + m[i, k]) / s, (m[k, j] - m[j, k]) / s
    return q / np.linalg.norm(q)


def turn(axis, deg):
    x, y, z = unit(axis)
    c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg))
    t = 1 - c
    return np.array([[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
                     [t * x * z - s * y, t * y * z + s * x, t * z * z + c]])


def step(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def frames(at, palm, toes):
    """at: where each joint is. palm: which way each palm faces. toes: which way each foot points."""
    out = {n: np.eye(3) for n in NAMES}
    fwd = np.array([0, 0, 1.])
    for s in 'LR':
        a, e, w, k = at['arm' + s], at['fore' + s], at['hand' + s], at['knuckle' + s]
        out['arm' + s] = frame(e - a, (w - e) if np.linalg.norm(np.cross(unit(e - a), unit(w - e))) > .05 else fwd)
        out['fore' + s], out['hand' + s] = frame(w - e, palm[s]), frame(k - w, palm[s])
        out['thigh' + s] = frame(at['shin' + s] - at['thigh' + s], fwd)
        out['shin' + s] = frame(at['foot' + s] - at['shin' + s], fwd)
        flat = unit(np.array([toes[s][0], 0, toes[s][2]]))
        out['foot' + s] = out['toe' + s] = np.stack([np.cross([0, 1., 0], flat), [0, 1., 0], flat], 1)
    return out


def write(path, name, pos, nor, uv, tri, weights, at, rot, extras, images, material):
    """weights: one column for each joint."""
    order = np.argsort(-weights, 1)[:, :4]
    w = np.take_along_axis(weights, order, 1)
    w[w < .02] = 0
    w /= w.sum(1, keepdims=True)
    order[w == 0] = 0
    b = np.round(w * 255).astype(int)
    b[:, 0] += 255 - b.sum(1)
    doc = {'asset': {'version': '2.0', 'generator': 'dead-ground fighter.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [], 'accessors': [], 'bufferViews': []}
    if extras.get('credit'):
        doc['asset']['copyright'] = extras['credit']
    blob = bytearray()

    def view(data, target=None):
        blob.extend(b'\0' * (-len(blob) % 4))
        v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)}
        if target:
            v['target'] = target
        doc['bufferViews'].append(v)
        blob.extend(data)
        return len(doc['bufferViews']) - 1

    def acc(a, kind, ctype, target=None, norm=False, ends=False):
        d = {'bufferView': view(a.tobytes(), target), 'componentType': ctype, 'count': len(a) if kind != 'SCALAR' else a.size, 'type': kind}
        if norm:
            d['normalized'] = True
        if ends:
            d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        doc['accessors'].append(d)
        return len(doc['accessors']) - 1

    n8 = np.zeros((len(nor), 4), 'i1')
    n8[:, :3] = np.round(nor / np.linalg.norm(nor, axis=1, keepdims=True) * 127)
    normal = acc(n8, 'VEC3', 5120, 34962, True)
    doc['bufferViews'][-1]['byteStride'] = 4
    attr = {'POSITION': acc(pos.astype('<f4'), 'VEC3', 5126, 34962, ends=True), 'NORMAL': normal, 'TEXCOORD_0': acc(uv.astype('<f4'), 'VEC2', 5126, 34962),
            'JOINTS_0': acc(order.astype('u1'), 'VEC4', 5121, 34962), 'WEIGHTS_0': acc(b.astype('u1'), 'VEC4', 5121, 34962, True)}
    prim = {'attributes': attr, 'indices': acc(tri.astype('<u2').reshape(-1), 'SCALAR', 5123, 34963), 'material': 0}
    doc['meshes'] = [{'name': name, 'primitives': [prim]}]
    inv = []
    doc['nodes'] = [{'name': name + '_root', 'children': [1, 2], 'extras': extras}, {'name': name + '_skin', 'mesh': 0, 'skin': 0}]
    for n, up in JOINTS:
        m = np.eye(4)
        m[:3, :3], m[:3, 3] = rot[n], at[n]
        inv.append(np.linalg.inv(m).T.reshape(-1))
        r, p = (rot[n], at[n]) if up is None else (rot[up].T @ rot[n], rot[up].T @ (at[n] - at[up]))
        doc['nodes'].append({'name': name + '_' + n, 'translation': p.tolist(), 'rotation': quat(r).tolist()})
        if up:
            doc['nodes'][2 + NAMES.index(up)].setdefault('children', []).append(len(doc['nodes']) - 1)
    doc['skins'] = [{'joints': list(range(2, 2 + len(NAMES))), 'skeleton': 2, 'inverseBindMatrices': acc(np.array(inv, '<f4'), 'MAT4', 5126)}]
    doc['images'] = [{'bufferView': view(d), 'mimeType': m} for d, m in images]
    doc['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
    doc['textures'] = [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': i}}} if m == 'image/webp' else {'source': i, 'sampler': 0} for i, (_, m) in enumerate(images)]
    if any(m == 'image/webp' for _, m in images):
        doc['extensionsUsed'] = doc['extensionsRequired'] = ['EXT_texture_webp']
    doc['materials'] = [material]
    blob.extend(b'\0' * (-len(blob) % 4))
    doc['buffers'] = [{'byteLength': len(blob)}]
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    print(path, len(pos), 'points', len(tri), 'triangles', round((28 + len(text) + len(blob)) / 1e6, 2), 'MB')


def hand_facts(pos, weights, at, rot):
    """Where something held sits, measured from the wrist in the hand's own frame: along the hand, and out of the palm."""
    out = {}
    for s in 'LR':
        own = weights[:, NAMES.index('hand' + s)] > .8
        local = (pos[own] - at['hand' + s]) @ rot['hand' + s]
        out[s] = [float(local[:, i].min()) for i in range(3)] + [float(local[:, i].max()) for i in range(3)]
    return out


# ---------------------------------------------------------------- the terrorist
def bare_arms(parts, size):
    """Skin and glove pictures for the two pieces that came without any: soft shadows from the shape, plus pores and weave."""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine, s.cycles.samples = 'CYCLES', 48
    s.world = bpy.data.worlds.new('w')
    out = {}
    obs = {}
    for k, (p, n, uv, t) in parts.items():
        me = bpy.data.meshes.new(k)
        me.from_pydata(p.tolist(), [], t.tolist())
        me.polygons.foreach_set('use_smooth', [True] * len(t))
        lay = me.uv_layers.new(name='uv')
        lay.data.foreach_set('uv', np.stack([uv[t.reshape(-1), 0], 1 - uv[t.reshape(-1), 1]], 1).reshape(-1))
        o = obs[k] = bpy.data.objects.new(k, me)
        s.collection.objects.link(o)
    for k in ('arms', 'gloves'):
        img = bpy.data.images.new(k, size, size, float_buffer=True)
        mat = bpy.data.materials.new(k)
        mat.use_nodes = True
        node = mat.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = img
        mat.node_tree.nodes.active = node
        obs[k].data.materials.append(mat)
        for o in bpy.data.objects:
            o.select_set(False)
        obs[k].select_set(True)
        bpy.context.view_layer.objects.active = obs[k]
        s.world.light_settings.distance = .12
        bpy.ops.object.bake(type='AO', margin=12)
        out[k] = np.array(img.pixels[:], 'f4').reshape(size, size, 4)[::-1, :, 0]
    return out


def terrorist(src, dst):
    g = Glb(src)
    skin = g.doc['skins'][0]
    inv = g.get(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    bones = [g.doc['nodes'][j]['name'].split(':')[-1].rsplit('_', 1)[0] for j in skin['joints']]
    scale = 1.87 / 77.55
    where = {n: np.linalg.inv(m)[:3, 3] * scale for n, m in zip(bones, inv)}
    P, N, UV, T, W, part = [], [], [], [], [], {}
    at0 = 0
    quarter = [(0, 0, .5, .5), (.5, 0, .5, .5), (0, .5, .5, .5), (.5, .5, .25, .5), (.75, .5, .25, .5)]      # head, legs, shirt, arms, gloves
    for i, key in enumerate(('head', 'legs', 'shirt', 'arms', 'gloves')):
        pr = g.doc['meshes'][i]['primitives'][0]
        a = pr['attributes']
        p, n, uv, tri = g.get(a['POSITION']) * scale, g.get(a['NORMAL']), g.get(a['TEXCOORD_0']), g.get(pr['indices']).reshape(-1, 3)
        w = np.zeros((len(p), len(bones)))
        np.add.at(w, (np.arange(len(p))[:, None], g.get(a['JOINTS_0'])), g.get(a['WEIGHTS_0']))
        x, y, sx, sy = quarter[i]
        part[key] = (p, n, uv, tri)
        P.append(p), N.append(n), W.append(w), T.append(tri + at0)
        UV.append(np.stack([x + np.clip(uv[:, 0], .002, .998) * sx, y + np.clip(uv[:, 1], .002, .998) * sy], 1))
        at0 += len(p)
    P, N, UV, T, W = map(np.concatenate, (P, N, UV, T, W))

    # close the hands around something the size of a pistol grip
    palm = {}
    move = {n: (np.eye(3), np.zeros(3)) for n in bones}
    for s, side in (('L', 'Left'), ('R', 'Right')):
        h = where[side + 'Hand']
        way = unit(where[side + 'HandMiddle1'] - h)
        n = np.cross(way, where[side + 'HandIndex1'] - where[side + 'HandPinky1'])
        n = unit(n - way * (n @ way)) * (1 if n[0] * (-1 if s == 'L' else 1) > 0 else -1)
        palm[s] = n
        for f, bend in (('Index', (30, 38, 22) if s == 'R' else (46, 52, 34)), ('Middle', (52, 60, 38)), ('Ring', (56, 62, 40)), ('Pinky', (60, 62, 42)), ('Thumb', (16, 26, 30))):
            up = (np.eye(3), np.zeros(3))
            for k, deg in enumerate(bend, 1):
                b = f'{side}Hand{f}{k}'
                nxt = where.get(f'{side}Hand{f}{k + 1}')
                d = unit((nxt if nxt is not None and np.linalg.norm(nxt) > .1 else 2 * where[b] - where[f'{side}Hand{f}{k - 1}']) - where[b])
                axis = np.cross(d, n) if f != 'Thumb' else np.cross(d, unit(n + .5 * (where[side + 'HandMiddle1'] - where[side + 'HandIndex1']) / .02))
                r, c = turn(axis, deg), where[b]
                up = (up[0] @ r, up[0] @ (c - r @ c) + up[1])
                move[b] = up
            move[f'{side}Hand{f}4'] = up
    newP, newN = np.zeros_like(P), np.zeros_like(N)
    for i, b in enumerate(bones):
        r, t = move[b]
        newP += W[:, i:i + 1] * (P @ r.T + t)
        newN += W[:, i:i + 1] * (N @ r.T)
    P, N = newP, newN

    mine = {'pelvis': 'Hips', 'spine': 'Spine', 'chest': 'Spine2', 'neck': 'Neck', 'head': 'Head'}
    for s, side in (('L', 'Left'), ('R', 'Right')):
        mine.update({'clav' + s: side + 'Shoulder', 'arm' + s: side + 'Arm', 'fore' + s: side + 'ForeArm', 'hand' + s: side + 'Hand',
                     'thigh' + s: side + 'UpLeg', 'shin' + s: side + 'Leg', 'foot' + s: side + 'Foot', 'toe' + s: side + 'ToeBase'})
    at = {k: where[v] for k, v in mine.items()}
    out = np.zeros((len(P), len(NAMES)))
    for i, b in enumerate(bones):
        k = [m for m, v in mine.items() if v == b]
        if k:
            out[:, NAMES.index(k[0])] += W[:, i]
        elif b == 'Spine1':
            out[:, NAMES.index('spine')] += W[:, i] * .5
            out[:, NAMES.index('chest')] += W[:, i] * .5
        elif 'Hand' in b:
            out[:, NAMES.index('hand' + b[0])] += W[:, i]
        elif 'Toe' in b:
            out[:, NAMES.index('toe' + b[0])] += W[:, i]
        else:
            out[:, NAMES.index('head' if 'Head' in b else 'pelvis')] += W[:, i]
    for s, side in (('L', 'Left'), ('R', 'Right')):
        at['knuckle' + s] = where[side + 'HandMiddle1']
    rot = frames(at, palm, {s: at['toe' + s] - at['foot' + s] for s in 'LR'})

    # one picture for everything
    ao = bare_arms(part, 1024)
    rng = np.random.default_rng(3)

    def grain(r, k=1.):
        im = Image.fromarray((rng.random((1024, 1024)) * 255).astype('u1')).filter(ImageFilter.GaussianBlur(r))
        v = np.asarray(im, 'f4')
        return (v - v.mean()) / v.std() * k

    shade = np.clip(ao['arms'], 0, 1)[..., None]
    skin_c = np.array([158, 112, 84.])[None, None] * (.62 + .38 * shade ** 1.2) * np.array([1, .97, .95]) ** (2 * (1 - shade))
    skin_c = skin_c + (grain(1.2, 2.2) + grain(9, 3.5) + grain(50, 3))[..., None] * np.array([1, .85, .75])
    g_ao = np.clip(ao['gloves'], 0, 1)[..., None]
    yy, xx = np.mgrid[:1024, :1024]
    weave = (np.sin(xx * 2 * np.pi / 7) * np.sin(yy * 2 * np.pi / 7))[..., None]
    glove_c = np.array([44, 42, 40.])[None, None] * (.45 + .55 * g_ao) + weave * 3 + (grain(1, 2) + grain(25, 2.5))[..., None]
    sheet = Image.new('RGB', (2048, 2048))
    for i, xy in enumerate(((0, 0), (1024, 0), (0, 1024))):
        sheet.paste(Image.open(io.BytesIO(g.image(i)[0])).convert('RGB'), xy)
    for a, x in ((skin_c, 1024), (glove_c, 1536)):
        sheet.paste(Image.fromarray(np.clip(a, 0, 255).astype('u1')).resize((512, 1024), Image.LANCZOS), (x, 1024))
    grey = np.asarray(sheet.convert('L').resize((1024, 1024), Image.LANCZOS), 'f4') / 255
    wide = np.asarray(Image.fromarray((grey * 255).astype('u1')).filter(ImageFilter.GaussianBlur(6)), 'f4') / 255
    h = np.clip(grey - wide, -.12, .12) * np.where(np.add.outer(np.arange(1024) < 512, 0 * np.arange(1024)) & (np.arange(1024) < 512)[None], .5, 1)
    dy, dx = np.gradient(h)
    nm = np.stack([-dx * 3.2, dy * 3.2 * -1, np.ones_like(h)], 2)                 # +Y up in the picture, as glTF wants
    nm[..., 1] = dy * 3.2
    nm /= np.linalg.norm(nm, axis=2, keepdims=True)

    def jpg(im, q):
        f = io.BytesIO()
        im.save(f, 'JPEG', quality=q, subsampling=0 if q > 88 else 2, optimize=True)
        return f.getvalue(), 'image/jpeg'

    pics = [jpg(sheet, 86), jpg(Image.fromarray(np.round(nm * 127.5 + 127.5).astype('u1')), 85)]
    extras = {'hand': hand_facts(P, out, at, rot), 'credit': '"Cs2 Terrorist" by Toast (sketchfab.com/T04st), CC-BY-4.0, changed for Dead Ground'}
    write(dst, 'terrorist', P, N, UV, T, out, at, rot, extras, pics,
          {'name': 'M_terrorist', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': .86}, 'normalTexture': {'index': 1}})


# ---------------------------------------------------------------- the soldier
def soldier(src, dst):
    """Made of 14 pieces that overlap at the joints. A point's weights depend on where it is, so pieces that overlap move together."""
    g = Glb(src)
    J = {'hips': (0, .98, 0), 'head': (0, 1.602, .005), 'arm': (.185, 1.527, -.026), 'fore': (.185, 1.249, -.026), 'thigh': (.112, .932, 0), 'shin': (.112, .53, 0)}
    old = {'hips': (0, .98, 0), 'head': (0, 1.705, 0), 'arm': (.205, 1.5, 0), 'fore': (.205, 1.22, 0), 'thigh': (.095, .93, 0), 'shin': (.095, .48, 0)}
    hang = {'torso': 'hips', 'head': 'head', 'upper': 'arm', 'fore': 'fore', 'hand': 'fore', 'thigh': 'thigh', 'shin': 'shin', 'foot': 'shin'}
    P, N, UV, T, W = [], [], [], [], []
    at0 = 0
    col = NAMES.index
    for node in g.doc['nodes']:
        if 'mesh' not in node:
            continue
        name = node['name'].split('_')[1]
        kind, sign = (name[:-1], 1 if name[-1] == 'R' else -1) if name[-1] in 'LR' else (name, 0)      # his file calls +X "R"
        s = {1: 'L', -1: 'R', 0: ''}[sign]
        pr = g.doc['meshes'][node['mesh']]['primitives'][0]
        a = pr['attributes']
        j = hang[kind]
        shift = np.array(J[j]) - np.array(old[j])
        shift[0] *= sign
        p = g.get(a['POSITION']) + np.array(node['translation']) + shift
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        w = np.zeros((len(p), len(NAMES)))
        if kind in ('torso', 'head'):
            up = [step(y, .96, 1.10), step(y, 1.10, 1.30), step(y, 1.53, 1.60) * step(.17 - x, 0, .04), step(y, 1.60, 1.66)]
            if kind == 'head':
                up[2] = np.ones(len(p)); up[3] = step(y, 1.565, 1.625)
            w[:, col('pelvis')] = 1 - up[0]
            w[:, col('spine')] = up[0] * (1 - up[1])
            w[:, col('chest')] = up[1] * (1 - up[2])
            w[:, col('neck')] = up[1] * up[2] * (1 - up[3])
            w[:, col('head')] = up[1] * up[2] * up[3]
            for q in 'LR':
                own = (p[:, 0] > 0) == (q == 'L')
                k = own * step(x, .13, .23) * step(y, 1.42, 1.50) * .6
                m = own * step(-y, -.93, -.80) * step(x, .02, .10) * .7
                w *= (1 - k - m)[:, None]
                w[:, col('arm' + q)] += k * .5
                w[:, col('clav' + q)] += k * .5
                w[:, col('thigh' + q)] += m
        elif kind == 'upper':
            root = 1 - step(x, .07, .19) * 1.0
            root = np.where(y < 1.42, root * step(y, 1.32, 1.42), root)
            low = step(-y, -1.30, -1.195)
            w[:, col('clav' + s)] = root * (1 - low)
            w[:, col('arm' + s)] = (1 - root) * (1 - low)
            w[:, col('fore' + s)] = low
        elif kind in ('fore', 'hand'):
            top, end = step(y, 1.195, 1.30), step(-y, -1.015, -.965)
            w[:, col('arm' + s)] = top
            w[:, col('hand' + s)] = end
            w[:, col('fore' + s)] = 1 - top - end
        elif kind == 'thigh':
            top, low = step(y, .87, 1.0) * .85, step(-y, -.60, -.46)
            w[:, col('pelvis')] = top
            w[:, col('shin' + s)] = low
            w[:, col('thigh' + s)] = 1 - top - low
        else:
            top, end = step(y, .46, .60), step(-y, -.17, -.09)
            toe = end * step(z, .085, .15)
            w[:, col('thigh' + s)] = top
            w[:, col('toe' + s)] = toe
            w[:, col('foot' + s)] = end - toe
            w[:, col('shin' + s)] = 1 - top - end
        P.append(p), N.append(g.get(a['NORMAL'])), UV.append(g.get(a['TEXCOORD_0'])), W.append(w), T.append(g.get(pr['indices']).reshape(-1, 3) + at0)
        at0 += len(p)
    P, N, UV, T, W = map(np.concatenate, (P, N, UV, T, W))
    at = {'pelvis': (0, .97, 0), 'spine': (0, 1.06, -.01), 'chest': (0, 1.22, -.02), 'neck': (0, 1.555, -.02), 'head': (0, 1.63, .005)}
    for s, k in (('L', 1), ('R', -1)):
        at.update({'clav' + s: (k * .05, 1.49, -.02), 'arm' + s: (k * .185, 1.527, -.026), 'fore' + s: (k * .185, 1.249, -.026), 'hand' + s: (k * .185, .987, -.026),
                   'knuckle' + s: (k * .185, .90, -.026), 'thigh' + s: (k * .112, .932, 0), 'shin' + s: (k * .112, .53, 0), 'foot' + s: (k * .112, .125, 0), 'toe' + s: (k * .112, .03, .12)})
    at = {k: np.array(v, float) for k, v in at.items()}
    fwd = np.array([0, 0, 1.])
    rot = frames(at, {s: fwd for s in 'LR'}, {s: fwd for s in 'LR'})
    mat = g.doc['materials'][0]
    pics = [g.image(i) for i in range(len(g.doc['images']))]
    tex = [t['source'] if 'source' in t else t['extensions']['EXT_texture_webp']['source'] for t in g.doc['textures']]
    for d in (mat['pbrMetallicRoughness'].get('baseColorTexture'), mat['pbrMetallicRoughness'].get('metallicRoughnessTexture'), mat.get('normalTexture'), mat.get('occlusionTexture')):
        if d:
            d['index'] = tex[d['index']]
    write(dst, 'soldier', P, N, UV, T, W, at, rot, {'hand': hand_facts(P, W, at, rot)}, pics, mat)


if __name__ == '__main__':
    {'terrorist': terrorist, 'soldier': soldier}[sys.argv[1]](sys.argv[2], sys.argv[3])
