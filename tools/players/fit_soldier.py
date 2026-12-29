"""Fits soldier_parts.glb (14 parts, limbs hanging along -Y, facing +Z) to the names and joints the game animates.
   python3 tools/players/fit_soldier.py soldier_parts.glb src/assets/models/players/soldier.glb
The game calls the +x arm and leg "R". Its palms face +z when the arm hangs, the soldier's face inwards, so his forearms are turned a quarter."""
import json, struct, sys
import numpy as np

JOINT = {'hips': (0, .98, 0), 'upperL': (-.205, 1.5, 0), 'foreL': (-.205, 1.22, 0), 'upperR': (.205, 1.5, 0), 'foreR': (.205, 1.22, 0), 'head': (0, 1.705, 0),
         'thighL': (-.095, .93, 0), 'shinL': (-.095, .48, 0), 'thighR': (.095, .93, 0), 'shinR': (.095, .48, 0)}
# part: (name in the game, joint it hangs on, offset from that joint)
PART = {'torso': ('torso', 'hips', (0, -.048, 0)), 'head': ('head', 'head', (0, 0, 0))}
for his, ours in (('L', 'R'), ('R', 'L')):
    PART.update({f'upperArm{his}': (f'upper{ours}', f'upper{ours}', (0, 0, 0)), f'forearm{his}': (f'fore{ours}', f'fore{ours}', (0, 0, 0)),
                 f'hand{his}': (f'hand{ours}', f'fore{ours}', (0, -.262, 0)), f'thigh{his}': (f'thigh{ours}', f'thigh{ours}', (0, 0, 0)),
                 f'shin{his}': (f'shin{ours}', f'shin{ours}', (0, 0, 0)), f'foot{his}': (f'foot{ours}', f'shin{ours}', (0, -.405, 0))})

raw = open(sys.argv[1], 'rb').read()
n = struct.unpack('<I', raw[12:16])[0]
doc, data = json.loads(raw[20:20 + n]), bytearray(raw[28 + n:])

def view(i):
    a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]
    assert a['componentType'] == 5126 and a['type'] == 'VEC3' and v.get('byteStride', 12) == 12
    return np.frombuffer(memoryview(data), '<f4', a['count'] * 3, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, 3)

def turned(v, angle):
    c, s = np.cos(angle), np.sin(angle)
    return np.stack([v[:, 0] * c + v[:, 2] * s, v[:, 1], -v[:, 0] * s + v[:, 2] * c], 1)

nodes = []
for node in doc['nodes']:
    if 'mesh' not in node: continue
    part, (name, joint, off) = node['name'], PART[node['name']]
    prim = doc['meshes'][node['mesh']]['primitives'][0]['attributes']
    pos, nor = view(prim['POSITION']), view(prim['NORMAL'])
    if part[:-1] in ('forearm', 'hand'):
        way = np.pi / 2 if part[-1] == 'L' else -np.pi / 2
        t = np.clip(-pos[:, 1] / .24, 0, 1) if part[:-1] == 'forearm' else np.ones(len(pos))
        t = t * t * (3 - 2 * t)
        pos[:], nor[:] = turned(pos, way * t), turned(nor, way * t)
        a = doc['accessors'][prim['POSITION']]; a['min'], a['max'] = pos.min(0).tolist(), pos.max(0).tolist()
    nodes.append({'name': 'soldier_' + name, 'mesh': node['mesh'], 'translation': [float(j + o) for j, o in zip(JOINT[joint], off)]})
nodes.append({'name': 'soldier_root', 'children': list(range(len(nodes)))})
doc['nodes'], doc['scenes'] = nodes, [{'nodes': [len(nodes) - 1]}]
doc['materials'][0]['name'] = 'M_soldier'
text = json.dumps(doc, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
out = struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(data)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(data), b'BIN\0') + bytes(data)
open(sys.argv[2], 'wb').write(out)
