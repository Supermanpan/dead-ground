"""Turns the uploaded Dust 2 into the game's version: python3 build.py de_dust2.glb upscaled_folder out.glb
Metres, Y up, the lowest floor at 0, sharper pictures with relief, and the shade of tunnels and corners baked into one picture. Needs bpy."""
import io, json, struct, sys
import bpy                                                    # first: it brings its own numpy settings
import numpy as np
from PIL import Image, ImageFilter

SRC, TEX, OUT = sys.argv[1:4]
U, CX, CZ, LOW = .0254, -320, 1120, 192                       # one unit is an inch; the middle of the plan; the lowest floor
HIDDEN = {'material_18', 'material_19', 'material_24', 'material_3'}      # two sealed rooms with the makers' notes, out of reach
RELIEF = {'material_1': 2.4, 'material_4': 2.4, 'material_5': 3, 'material_6': 1.4, 'material_22': 1.6, 'material_10': 1.2, 'material_11': 3, 'material_12': 2, 'material_2': 2, 'material_7': 1.6}
METAL = {'material_20', 'material_21', 'material_31', 'material_32', 'material_33'}
LAMP = 'material_33'
SIZE = 2048

raw = open(SRC, 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; g = json.loads(raw[20:20 + n]); data = raw[28 + n:]
KIND = {5123: '<u2', 5125: '<u4', 5126: '<f4'}; WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}
def acc(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = np.dtype(KIND[a['componentType']]); c = WIDE[a['type']]
    return np.ndarray((a['count'], c), t, data, v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', t.itemsize * c), t.itemsize)).copy()

pieces = []
for m in g['meshes']:
    for p in m['primitives']:
        name = g['materials'][p['material']]['name']
        if name in HIDDEN: continue
        q = acc(p['attributes']['POSITION']); q = np.stack([(q[:, 0] - CX) * U, (-q[:, 1] + LOW) * U, (CZ - q[:, 2]) * U], 1)
        t = acc(p['indices']).reshape(-1, 3)
        e = np.linalg.norm(np.cross(q[t[:, 1]] - q[t[:, 0]], q[t[:, 2]] - q[t[:, 0]]), axis=1); t = t[e > 1e-6]
        pieces.append((name, q, acc(p['attributes']['TEXCOORD_0']), t))
allp = np.concatenate([p[1] for p in pieces]); print('size', allp.min(0), allp.max(0))

# ---- one mesh in Blender, laid out flat for the baked shade
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 48; s.cycles.max_bounces = 3; s.cycles.diffuse_bounces = 3
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
V, T, uv, mi = [], [], [], []; k = 0
for i, (name, q, tuv, t) in enumerate(pieces):
    V.append(np.stack([q[:, 0], -q[:, 2], q[:, 1]], 1)); T.append(t + k); k += len(q); uv.append(tuv); mi += [i] * len(t)
V, T, uv = np.concatenate(V), np.concatenate(T), np.concatenate(uv)
me = bpy.data.meshes.new('map'); me.from_pydata(V.tolist(), [], T.tolist()); me.update()
img = bpy.data.images.new('shade', SIZE, SIZE, float_buffer=True)
for name, *_ in pieces:
    mat = bpy.data.materials.new(name); mat.use_nodes = True; nt = mat.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (.55, .5, .44, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0
    if name == LAMP: b.inputs['Emission Color'].default_value = (1, 1, 1, 1); b.inputs['Emission Strength'].default_value = 60
    x = nt.nodes.new('ShaderNodeTexImage'); x.image = img; nt.nodes.active = x; me.materials.append(mat)
me.polygons.foreach_set('material_index', mi)
o = bpy.data.objects.new('map', me); s.collection.objects.link(o); o.select_set(True); bpy.context.view_layer.objects.active = o
me.uv_layers.new(name='flat')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.001)
# faces that meet flat share a patch, so the shade runs across them without a seam
bpy.ops.uv.smart_project(angle_limit=.4, island_margin=.0012, area_weight=0, correct_aspect=False, scale_to_bounds=False)
bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.0012, rotate=True)
bpy.ops.object.mode_set(mode='OBJECT')
s.render.bake.use_pass_direct = True; s.render.bake.use_pass_indirect = True; s.render.bake.use_pass_color = False
print('baking', len(me.polygons), len(T), flush=True)
bpy.ops.object.bake(type='DIFFUSE', margin=6)
a = np.array(img.pixels[:], 'f4').reshape(SIZE, SIZE, 4)[::-1, :, 0]; print('shade', np.percentile(a, [1, 10, 50, 90, 99]))
a = np.asarray(Image.fromarray(np.clip(a * 255, 0, 255).astype('u1')).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1)), 'f4') / 255      # the grain of the bake
shade = .2 + .8 * np.clip(a, 0, 1) ** .8                      # nowhere so dark that you cannot see who is there
# where the game's sun can reach at all: its live shadows leave thin bright lines at the corners of tunnels
w.node_tree.nodes['Background'].inputs[1].default_value = 0
lamp = next(m for m in me.materials if m.name == LAMP); lamp.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.data.angle = .01; s.collection.objects.link(sun)
from mathutils import Vector
sun.rotation_euler = Vector((38, -24, -52)).to_track_quat('-Z', 'Y').to_euler()      # SUN in renderer.js: (-38, 52, -24)
s.render.bake.use_pass_indirect = False; s.cycles.samples = 6; s.render.bake.margin = 6
bpy.ops.object.bake(type='DIFFUSE', margin=6)
lit = np.array(img.pixels[:], 'f4').reshape(SIZE, SIZE, 4)[::-1, :, 0]; lit = Image.fromarray(((lit > .02) * 255).astype('u1')).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(1.5))
flat = np.zeros(len(me.loops) * 2, 'f4'); me.uv_layers['flat'].data.foreach_get('uv', flat); flat = flat.reshape(-1, 3, 2)
# welding may have dropped or turned nothing, but look each triangle up by its middle to be sure
mid = np.array([[c for c in p.center] for p in me.polygons]); own = {}
for i, c in enumerate(np.round(mid, 3).tolist()): own.setdefault(tuple(c), []).append(i)
loops = np.array([[list(me.vertices[me.loops[l].vertex_index].co) for l in p.loop_indices] for p in me.polygons], 'f4')

doc = {'asset': {'version': '2.0', 'generator': 'dead-ground tools/dust2/build.py', 'copyright': '"de_dust2 - CS map" by vrchris (sketchfab.com/vrchris), CC-BY-4.0, changed for Dead Ground'},
       'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': 'dust2', 'mesh': 0}], 'meshes': [{'name': 'dust2', 'primitives': []}], 'accessors': [], 'bufferViews': [],
       'materials': [], 'textures': [], 'images': [], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
       'extensionsUsed': ['EXT_texture_webp', 'KHR_mesh_quantization'], 'extensionsRequired': ['EXT_texture_webp', 'KHR_mesh_quantization']}
blob = bytearray()
def view(b, target=None, stride=None):
    blob.extend(b'\0' * (-len(blob) % 4)); v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b)}
    if target: v['target'] = target
    if stride: v['byteStride'] = stride
    doc['bufferViews'].append(v); blob.extend(b); return len(doc['bufferViews']) - 1
def put(arr, kind, ctype, target, **k):
    doc['accessors'].append({'bufferView': view(arr.tobytes(), target, k.pop('stride', None)), 'componentType': ctype, 'count': arr.size if kind == 'SCALAR' else len(arr), 'type': kind, **k}); return len(doc['accessors']) - 1
def picture(im, q):
    f = io.BytesIO(); im.save(f, 'WEBP', quality=q, method=6); doc['images'].append({'bufferView': view(f.getvalue()), 'mimeType': 'image/webp'})
    doc['textures'].append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(doc['images']) - 1}}}); return len(doc['textures']) - 1
def relief(im, k):
    h = np.asarray(im.convert('L'), 'f4') / 255; p = np.pad(h, 32, 'wrap')
    soft = np.asarray(Image.fromarray((p * 255).astype('u1')).filter(ImageFilter.GaussianBlur(1.1)), 'f4') / 255; wide = np.asarray(Image.fromarray((p * 255).astype('u1')).filter(ImageFilter.GaussianBlur(18)), 'f4') / 255
    d = np.clip(soft - wide, -.25, .25); dy, dx = np.gradient(d); d = np.stack([-dx * k * 6, dy * k * 6, np.ones_like(d)], 2)[32:-32, 32:-32]
    d /= np.linalg.norm(d, axis=2, keepdims=True); return Image.fromarray(np.round(d * 127.5 + 127.5).astype('u1'))
grey = Image.fromarray(np.round(shade * 255).astype('u1')); ao = picture(Image.merge('RGB', (grey, lit, grey)), 90)      # red: shade, green: sun
lost = 0
for i, (name, q, tuv, t) in enumerate(pieces):
    P, N, A, B = [], [], [], []
    for tri in t:
        c = q[tri]; nrm = np.cross(c[1] - c[0], c[2] - c[0]); nrm /= np.linalg.norm(nrm)
        z = np.stack([c[:, 0], -c[:, 2], c[:, 1]], 1).astype('f4'); key = np.round(z.mean(0), 3); got = None
        for dx in (0, .001, -.001):
            for dy in (0, .001, -.001):
                for dz in (0, .001, -.001):
                    for f in own.get(tuple(np.round(key + (dx, dy, dz), 3).tolist()), []):
                        d = np.linalg.norm(loops[f][None] - z[:, None], axis=2)
                        if d.min(1).max() < .01: got = flat[f][d.argmin(1)]; break
                    if got is not None: break
                if got is not None: break
            if got is not None: break
        if got is None: lost += 1; got = np.zeros((3, 2), 'f4')
        P.append(c); N.append([nrm] * 3); A.append(tuv[tri]); B.append(np.stack([got[:, 0], 1 - got[:, 1]], 1))
    P, N, A, B = (np.concatenate(x).astype('f4') for x in (P, N, A, B))
    key = np.concatenate([np.round(P, 4), np.round(N, 2), np.round(A, 4), np.round(B, 5)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    n8 = np.zeros((len(first), 4), 'i1'); n8[:, :3] = np.round(N[first] * 127)
    try: im = Image.open(f'{TEX}/{name}.png').convert('RGB')
    except FileNotFoundError: im = Image.new('RGB', (8, 8), (90, 90, 90))
    m = {'name': name, 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': picture(im, 82)}, 'metallicFactor': .35 if name in METAL else 0, 'roughnessFactor': .6 if name in METAL else .95}, 'occlusionTexture': {'index': ao, 'texCoord': 1}}
    if name in RELIEF: m['normalTexture'] = {'index': picture(relief(im, RELIEF[name]), 80)}
    if name == LAMP: m['emissiveFactor'] = [1, .86, .62]
    doc['materials'].append(m); p = P[first]
    doc['meshes'][0]['primitives'].append({'material': len(doc['materials']) - 1, 'indices': put(inv.reshape(-1).astype('<u2'), 'SCALAR', 5123, 34963),
        'attributes': {'POSITION': put(p, 'VEC3', 5126, 34962, min=p.min(0).tolist(), max=p.max(0).tolist()), 'NORMAL': put(n8, 'VEC3', 5120, 34962, normalized=True, stride=4),
                       'TEXCOORD_0': put(A[first], 'VEC2', 5126, 34962), 'TEXCOORD_1': put(B[first], 'VEC2', 5126, 34962)}})
print('triangles without shade:', lost)
blob.extend(b'\0' * (-len(blob) % 4)); doc['buffers'] = [{'byteLength': len(blob)}]
j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(OUT, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
print(OUT, round((len(blob) + len(j)) / 1e6, 2), 'MB')
