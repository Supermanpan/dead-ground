"""Makes the light game version of the temple monkey: python3 bake.py shape.npz out.glb (needs bpy)
18000 triangles, with the hair and the worn gold baked into 1024 pictures."""
import bpy, sys, numpy as np, tempfile, os
SRC, OUT = sys.argv[1:3]; SIZE = 1024
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; D = np.load(SRC)
def solid(name):
    me = bpy.data.meshes.new(name); me.from_pydata((D['v'][:, [0, 2, 1]] * [1, -1, 1]).tolist(), [], D['t'].tolist()); me.update()
    o = bpy.data.objects.new(name, me); s.collection.objects.link(o); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.shade_smooth(); return o
hi = solid('high'); a = hi.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
h = np.clip(D['hair'] / 2.2, -1, 1)[:, None]; gold, deep, shine = np.array([.86, .47, .075]), np.array([.30, .12, .015]), np.array([1.0, .66, .19])
c = gold + (h < 0) * -h * (deep - gold) * .75 + (h > 0) * h * (shine - gold) * .7; c = c + D['bare'][:, None] * (shine - c) * .22; c[D['metal']] = [1.0, .62, .14]; c[D['eyes']] = [.012, .03, .016]
a.data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1))], 1).astype('f4').ravel())
lo = solid('vidol_body'); d = lo.modifiers.new('d', 'DECIMATE'); d.ratio = 18000 / len(lo.data.polygons); bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
mh = bpy.data.materials.new('h'); mh.use_nodes = True; t = mh.node_tree; e = t.nodes.new('ShaderNodeEmission'); v = t.nodes.new('ShaderNodeVertexColor'); v.layer_name = 'c'
t.links.new(v.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], t.nodes['Material Output'].inputs[0]); hi.data.materials.append(mh)
ml = bpy.data.materials.new('M_vidol'); ml.use_nodes = True; lo.data.materials.append(ml); n = ml.node_tree; tex = n.nodes.new('ShaderNodeTexImage'); n.nodes.active = tex
s.render.engine = 'CYCLES'; s.render.bake.use_selected_to_active = True; s.render.bake.cage_extrusion = .012; s.render.bake.max_ray_distance = .03; s.render.bake.margin = 8
hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo; pic = {}
for kind, n_ in (('EMIT', 4), ('NORMAL', 8), ('AO', 64)):
    im = bpy.data.images.new(kind, SIZE, SIZE, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; tex.image = im; s.cycles.samples = n_; bpy.ops.object.bake(type=kind)
    q = np.empty(SIZE * SIZE * 4, 'f4'); im.pixels.foreach_get(q); pic[kind] = q.reshape(SIZE, SIZE, 4)[..., :3]
base, ao = pic['EMIT'], pic['AO'][..., :1]; eye = base[..., :1] < .05
base = np.clip(base, 0, 1) * (.32 + .68 * ao); srgb = np.where(base < .0031, base * 12.92, 1.055 * np.maximum(base, 1e-6) ** (1 / 2.4) - .055)
orm = np.concatenate([ao, np.where(eye, .1, .24 + .34 * (1 - ao)), np.where(eye, 0, .95)], -1); tmp = tempfile.mkdtemp()
def image(name, a, space):
    im = bpy.data.images.new(name, SIZE, SIZE); im.colorspace_settings.name = space; im.pixels.foreach_set(np.concatenate([np.clip(a, 0, 1), np.ones((SIZE, SIZE, 1))], -1).astype('f4').ravel())
    im.filepath_raw = os.path.join(tmp, name + '.png'); im.file_format = 'PNG'; im.save(); return im
b = n.nodes['Principled BSDF']; n.nodes.remove(tex)
x = n.nodes.new('ShaderNodeTexImage'); x.image = image('base', srgb, 'sRGB'); n.links.new(x.outputs[0], b.inputs['Base Color'])
y = n.nodes.new('ShaderNodeTexImage'); y.image = image('orm', orm, 'Non-Color'); k = n.nodes.new('ShaderNodeSeparateColor'); n.links.new(y.outputs[0], k.inputs[0]); n.links.new(k.outputs[1], b.inputs['Roughness']); n.links.new(k.outputs[2], b.inputs['Metallic'])
z = n.nodes.new('ShaderNodeTexImage'); z.image = image('normal', pic['NORMAL'], 'Non-Color'); m = n.nodes.new('ShaderNodeNormalMap'); n.links.new(z.outputs[0], m.inputs[1]); n.links.new(m.outputs[0], b.inputs['Normal'])
bpy.data.objects.remove(hi); root = bpy.data.objects.new('vidol_root', None); s.collection.objects.link(root); lo.parent = root
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='WEBP', export_image_quality=82, export_yup=True, export_animations=False)
print('triangles', len(lo.data.polygons), 'bytes', os.path.getsize(OUT))
