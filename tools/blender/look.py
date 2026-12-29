"""Quick side and three-quarter pictures of the shapes, before anything is baked."""
import math
import sys

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import bpy
import kit
from arsenal import SIGHTS
from guns import GUNS

GUNS = {**GUNS, **SIGHTS}

COL = {'metal': (.06, .062, .068), 'grey': (.1, .103, .11), 'steel': (.26, .265, .28), 'poly': (.05, .052, .055), 'polygrip': (.035, .036, .038), 'green': (.1, .13, .06), 'tan': (.4, .3, .18),
       'wood': (.35, .14, .05), 'woodgrip': (.22, .08, .03), 'rubber': (.02, .02, .02), 'smoke': (.2, .17, .13), 'amber': (.28, .17, .08), 'brass': (.7, .48, .15), 'lens': (.05, .12, .3), 'x': (1, 0, 1), 'blued': (.045, .048, .055), 'cover': (.05, .053, .06), 'maga': (.06, .062, .066), 'bare': (.3, .3, .31), 'dark': (.004, .004, .004), 'tip': (.9, .9, .9), 'copper': (.4, .18, .1), 'plum': (.16, .05, .05), 'carrier': (.1, .1, .1), 'mark': (.6, .6, .58),
       'akwood': (.34, .12, .035), 'akgrip': (.25, .08, .025)}


import bake_names

COL.update({k: v for k, v in bake_names.paints().items() if k not in COL})


def finish():
    for o, part in kit.items():
        m = bpy.data.materials.get(o['mat']) or bpy.data.materials.new(o['mat'])
        m.use_nodes, m['kind'] = True, o['mat']
        n = m.node_tree.nodes['Principled BSDF'].inputs
        n['Base Color'].default_value, n['Roughness'].default_value = (*[min(1, c * 1.8 + .02) for c in COL[o['mat']]], 1), .5
        o.data.materials.clear()
        o.data.materials.append(m)
        for p in o.data.polygons:
            p.use_smooth = True
            p.material_index = 0
        if o['bevel']:
            b = o.modifiers.new('b', 'BEVEL')
            b.width, b.segments, b.limit_method, b.angle_limit, b.harden_normals = o['bevel'], o['seg'], 'ANGLE', math.radians(32), False
        else:
            e = o.modifiers.new('e', 'EDGE_SPLIT')
            e.split_angle = math.radians(40)
        if o['bevel'] and o.get('cut'):
            e = o.modifiers.new('e', 'EDGE_SPLIT')
            e.split_angle = math.radians(29)
        w = o.modifiers.new('w', 'WEIGHTED_NORMAL')
        w.keep_sharp = True


def show(book):
    for name in book:
        kit.reset()
        try:
            book[name][0]()
        except Exception:
            import traceback
            print('FAILED', name, traceback.format_exc()[-420:])
            continue
        finish()
        sc = bpy.context.scene
        sc.render.engine = 'CYCLES'
        sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces = 10, True, 2
        sc.view_settings.view_transform = 'Standard'
        sc.world = bpy.data.worlds.new('w')
        sc.world.use_nodes = True
        sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.75, .78, .82, 1)
        sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
        sun.data.energy, sun.data.angle = 3, .3
        sun.rotation_euler = (.6, .5, .3)
        sc.collection.objects.link(sun)
        sc.render.resolution_x, sc.render.resolution_y = 900, 450
        vs = [o.matrix_world @ v.co for o, _ in kit.items() for v in o.data.vertices]
        lo = [min(v[i] for v in vs) for i in range(3)]
        hi = [max(v[i] for v in vs) for i in range(3)]
        mid = [(a + b) / 2 for a, b in zip(lo, hi)]
        cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
        sc.collection.objects.link(cam)
        sc.camera = cam
        cam.data.type = 'ORTHO'
        cam.data.ortho_scale = max(hi[1] - lo[1], (hi[2] - lo[2]) * 2) * 1.06
        import mathutils
        for tag, d in (('', (3, 0, 0)), ('_q', (2.4, -1.5, 1))):
            cam.location = [m + e for m, e in zip(mid, d)]
            cam.rotation_euler = (mathutils.Vector(mid) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = f'/tmp/gv/{name}{tag}.png'
            bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    show({k: GUNS[k] for k in sys.argv[1].split(',')})
