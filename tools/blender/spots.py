"""Finds where attachments go on every finished gun, by looking at its shape: python3 spots.py
Writes src/render/gunSpots.json: end (radius of the muzzle), under [y, z], side [x, y, z], back [x, y, z], mag [y, z, width, depth]."""
import json
import math
import os
import re

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '../../src')
anchors = json.load(open(SRC + '/render/gunAnchors.json'))
anchors['rifle'] = {'muzzle': [0, .012, -.67], 'mag': [0, -.0984, -.108]}
moves = open(SRC + '/render/reloadMoves.js').read()
moves = moves[moves.index('const HOLD'):moves.index('const TWO')]
GRIPPED = {'ump45', 'mp7', 'mp9', 'aug', 'cz75', 'mag7', 'p90'}                       # these have a front grip of their own
out = {}
for name, a in anchors.items():
    if name in ('zeus',):
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/assets/models/guns/g{name}.glb')
    meshes = {o.name.split('_')[1].split('.')[0]: o for o in bpy.data.objects if o.type == 'MESH'}
    for o in meshes.values():
        o.data.transform(o.matrix_world)
    part = {k: [(v.co.x, v.co.z, -v.co.y) for v in o.data.vertices] for k, o in meshes.items()}
    body = part['body'] + (part['action'] if name in ('launcher', 'shotgun', 'mag7') else [])
    solid = [meshes['body']] + ([meshes['action']] if name in ('launcher', 'shotgun', 'mag7') else [])
    trees = [BVHTree.FromPolygons([v.co for v in o.data.vertices], [p.vertices for p in o.data.polygons]) for o in solid]

    def ray(p, d):                                   # first thing met from outside, in game axes
        hits = [t.ray_cast(Vector((p[0], -p[2], p[1])), Vector((d[0], -d[2], d[1]))) for t in trees]
        hits = [h[0] for h in hits if h[0]]
        return hits and min(((h.x, h.z, -h.y) for h in hits), key=lambda h: sum((h[i] - p[i]) ** 2 for i in range(3)))
    m = a['muzzle']
    end = [abs(v[0]) for v in body if abs(v[2] - m[2]) < .012 and abs(v[1] - m[1]) < .03]
    hold = re.search(name + r":\[\{(?:sp:'act',)?(?:\.\.\.under\(\[|p:\[)([^\]]*)\]|" + name + r":\[under\(\[([^\]]*)\]", moves)
    z = float((hold[1] or hold[2]).split(',')[2]) if hold else -.05
    pistol = not hold or name == 'r8'
    z = max(m[2] + .06, z - (.03 if pistol else .1))
    if pistol:
        z = max(m[2] + .05, -.09)
    low = max(h[1] for h in (ray((q, -.5, z + e), (0, 1, 0)) for q in (-.004, .004) for e in (-.015, .015)) if h)
    y = m[1] - .012
    x = max(h[0] for h in (ray((.4, y + e, z + f), (-1, 0, 0)) for e in (-.006, .006) for f in (-.02, .02)) if h)
    rear = [h[0] for h in (ray((.4, m[1] - .004, e), (-1, 0, 0)) for e in (-.015, .015)) if h]
    row = {'end': round(max(end or [.01]), 4), 'side': [round(x, 4), round(y, 4), round(z, 4)]}
    if name not in GRIPPED and not pistol:
        row['under'] = [round(low, 4), round(z, 4)]
    if rear:
        row['back'] = [round(max(rear), 4), round(m[1] - .004, 4), 0]
    if 'mag' in part and name not in ('shotgun', 'xm1014', 'launcher', 'r8', 'p90', 'lmg', 'negev', 'bizon'):
        s = a['mag']
        b = min(v[1] for v in part['mag'])           # which way it leans, then its size measured along that
        bands = [[v for v in part['mag'] if b + lo <= v[1] < b + hi] for lo, hi in ((0, .035), (.045, .1))]
        c = [[sum(v[i] for v in q) / len(q) for i in (1, 2)] if q else None for q in bands]
        lean = math.atan2(c[0][1] - c[1][1], c[1][0] - c[0][0]) if c[0] and c[1] and name not in ('mag7', 'ssg08', 'sniper', 'scar20') else 0
        if name == 'rifle':
            lean = -.62                              # the banana magazine
        if name in ('smg', 'aug'):
            lean *= 1.35                             # still bending at its foot
        turned = [(v[0], v[1] * math.cos(lean) - v[2] * math.sin(lean), v[1] * math.sin(lean) + v[2] * math.cos(lean)) for v in part['mag']]
        b = min(v[1] for v in turned)
        foot = [v for v in turned if v[1] < b + .016]
        d0, d1 = min(v[2] for v in foot), max(v[2] for v in foot)
        mz, w = (d0 + d1) / 2, max(v[0] for v in foot) - min(v[0] for v in foot)
        row['mag'] = [round(b * math.cos(lean) + mz * math.sin(lean), 4), round(-b * math.sin(lean) + mz * math.cos(lean), 4), round(w, 4), round(d1 - d0 if name != 'rifle' else .066, 4), round(lean, 3)]
    out[name] = row
with open(SRC + '/render/gunSpots.json', 'w') as f:
    f.write('{\n' + ',\n'.join(f'  "{k}": {json.dumps(v)}' for k, v in sorted(out.items())) + '\n}\n')
print('SPOTS', len(out))
