"""Builds Ashgrove in Blender: python build.py  (needs `pip install bpy pillow`, and signs.py run once before).
Writes ashgrove.blend to look at and change, and the model and hitboxes the game loads."""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); os.chdir(os.path.dirname(os.path.abspath(__file__)))
import bpy
import kit
kit.REGIONS.update(json.load(open('regions.json')))
kit.SURF.append('glowsign')
bpy.ops.wm.read_factory_settings(use_empty=True)
img = bpy.data.images.load('/tmp/ashgrove_signs.png'); img.name = 'ashgrove_signs.png'; img.pack()
import town
T = town.build()
scene = bpy.context.scene
def group(name):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if name not in scene.collection.children: scene.collection.children.link(c)
    return c
for name, k in T['zones'].items():
    o = bpy.data.objects.new(name + '|walls', k.to_mesh()); group(name).objects.link(o)
for n, (zone, k, x, y, z, ry) in enumerate(T['put']):
    o = bpy.data.objects.new(f'{zone}|{k.name}.{n:03d}', k.to_mesh()); o.location = (x, -z, y); o.rotation_euler[2] = ry; group(zone).objects.link(o)
# where the pictures of lights go, so the scene can be looked at in Blender too
sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); sun.data.energy = 2.4; sun.data.color = (1, .72, .5); sun.rotation_euler = (math.radians(58), 0, math.radians(-62)); scene.collection.objects.link(sun)
for i, (x, y, z, power, col, real) in enumerate(T['lamps']):
    l = bpy.data.lights.new(f'Lamp{i}', 'POINT'); l.energy = power * 60; l.color = kit.lin(col); l.shadow_soft_size = .15; o = bpy.data.objects.new(f'Lamp{i}', l); o.location = (x, -z, y); group('lamps').objects.link(o)
w = bpy.data.worlds.new('Dusk'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.22, .2, .26, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7; scene.world = w
cam = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera')); cam.location = (-95, -115, 90); cam.rotation_euler = (math.radians(58), 0, math.radians(-39)); cam.data.lens = 32; cam.data.clip_end = 600; scene.collection.objects.link(cam); scene.camera = cam
out = '/tmp/ashgrove'; os.makedirs(out, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=f'{out}/ashgrove.blend', compress=True)
# the game paints its own materials by name, so only shapes, colours and names go over
for m in bpy.data.materials:
    for node in list(m.node_tree.nodes):
        if node.type == 'TEX_IMAGE': m.node_tree.nodes.remove(node)
for o in scene.objects: o.select_set(o.type == 'MESH')
bpy.ops.export_scene.gltf(filepath=f'{out}/ashgrove.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_vertex_color='ACTIVE', export_normals=True, export_texcoords=True, export_image_format='NONE')
r3 = lambda v: [r3(q) for q in v] if isinstance(v, (list, tuple)) else round(v, 3) if isinstance(v, float) else v
data = {k: r3(T[k]) for k in ('obstacles', 'floors', 'rooms', 'mouths', 'lamps', 'spawns', 'trees', 'things', 'grass')}
data['ramps'] = [{k: r3(v) for k, v in r.items()} for r in T['ramps']]
data['obstacles'] = [o[:7] if len(o) == 7 or not o[7] else o[:7] + [1] for o in data['obstacles']]
json.dump(data, open('../../src/modes/ashgrove.json', 'w'), separators=(',', ':'))
print('objects', len(scene.objects), 'meshes', len(bpy.data.meshes), 'triangles', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in scene.objects if o.type == 'MESH'), os.path.getsize(f'{out}/ashgrove.glb'), os.path.getsize('../../src/modes/ashgrove.json'))
