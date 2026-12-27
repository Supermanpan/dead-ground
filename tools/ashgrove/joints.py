"""Walks over every upper floor and stair in 5 cm steps and lists places where the floor drops away without a wall or a rail."""
import json, math, sys
T = json.load(open('../../src/modes/ashgrove.json'))
def tops(x, z):
    out = [f[4] for f in T['floors'] if abs(x - f[0]) <= f[2] and abs(z - f[1]) <= f[3]]
    for r in T['ramps']:
        if r['x0'] <= x <= r['x1'] and r['z0'] <= z <= r['z1']:
            t = (x - r['x0']) / (r['x1'] - r['x0']) if r['axis'] == 'x' else (z - r['z0']) / (r['z1'] - r['z0']); out.append(r['y0'] + (r['y1'] - r['y0']) * t)
    return out
def wall(x, z, y, pad=0.3):
    for o in T['obstacles']:
        if o[4] <= y + 0.55 or o[5] > y + 1.7: continue
        dx, dz = x - o[0], z - o[1]
        if o[6]: c, s = math.cos(o[6]), math.sin(o[6]); dx, dz = dx * c - dz * s, dx * s + dz * c
        if abs(dx) <= o[2] + pad and abs(dz) <= o[3] + pad: return True
    return False
bad = {}
for f in T['floors']:
    n = int(f[2] * 2 / 0.05) + 9; m = int(f[3] * 2 / 0.05) + 9
    edge = [(f[0] - f[2] + 0.05 * i, f[1] + s * (f[3] + 0.03)) for i in range(n - 8) for s in (-1, 1)] + [(f[0] + s * (f[2] + 0.03), f[1] - f[3] + 0.05 * i) for i in range(m - 8) for s in (-1, 1)]
    for x, z in edge:
        if any(abs(y - f[4]) < 0.6 for y in tops(x, z)) or wall(x, z, f[4]): continue
        bad.setdefault((round(x), round(z), f[4]), []).append((round(x, 2), round(z, 2)))
for k, v in bad.items(): print(k, len(v), v[0], v[-1])
print('open edges:', len(bad))
