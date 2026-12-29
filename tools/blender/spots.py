"""Finds where attachments go on every finished gun, by looking at its shape: python3 spots.py
Writes src/render/gunSpots.json: end (radius of the muzzle), under [y, z], side [x, y, z], back [x, y, z], mag [y, z, width, depth]."""
import json
import os
import re

import bpy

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
    part = {o.name.split('_')[1].split('.')[0]: [(v.co.x, v.co.z, -v.co.y) for v in (o.data.transform(o.matrix_world) or o.data.vertices)] for o in bpy.data.objects if o.type == 'MESH'}
    body = part['body'] + (part['action'] if name in ('launcher', 'shotgun', 'mag7') else [])
    m = a['muzzle']
    end = [abs(v[0]) for v in body if abs(v[2] - m[2]) < .012 and abs(v[1] - m[1]) < .03]
    hold = re.search(name + r":\[\{(?:sp:'act',)?(?:\.\.\.under\(\[|p:\[)([^\]]*)\]|" + name + r":\[under\(\[([^\]]*)\]", moves)
    z = float((hold[1] or hold[2]).split(',')[2]) if hold else -.05
    pistol = not hold or name == 'r8'
    z = max(m[2] + .06, z - (.03 if pistol else .1))
    near = [v for v in body if abs(v[2] - z) < .024]
    low = min(v[1] for v in near if abs(v[0]) < .014)
    if pistol:
        z = max(m[2] + .05, -.09)
        near = [v for v in body if abs(v[2] - z) < .024]
        low = min(v[1] for v in near if abs(v[0]) < .014)
    wide = [v for v in near if low + .008 < v[1] < m[1] + .03]
    x = max(v[0] for v in wide)
    y = sum(v[1] for v in wide if v[0] > x - .004) / len([1 for v in wide if v[0] > x - .004])
    rear = [v for v in part['body'] + part.get('action', []) if abs(v[2] - .0) < .03 and m[1] - .03 < v[1] < m[1] + .02]
    row = {'end': round(max(end or [.01]), 4), 'side': [round(x, 4), round(y, 4), round(z, 4)]}
    if name not in GRIPPED and not pistol:
        row['under'] = [round(low, 4), round(z, 4)]
    if rear:
        row['back'] = [round(max(v[0] for v in rear), 4), round(m[1] - .004, 4), 0]
    if 'mag' in part and name not in ('shotgun', 'xm1014', 'launcher', 'r8', 'p90', 'lmg', 'negev', 'bizon'):
        s = a['mag']
        b = min(v[1] for v in part['mag'])
        foot = [v for v in part['mag'] if v[1] < b + .02]
        row['mag'] = [round(b, 4), round(sum(v[2] for v in foot) / len(foot), 4), round(max(v[0] for v in foot) - min(v[0] for v in foot), 4), round(max(v[2] for v in foot) - min(v[2] for v in foot), 4)]
    out[name] = row
with open(SRC + '/render/gunSpots.json', 'w') as f:
    f.write('{\n' + ',\n'.join(f'  "{k}": {json.dumps(v)}' for k, v in sorted(out.items())) + '\n}\n')
print('SPOTS', len(out))
