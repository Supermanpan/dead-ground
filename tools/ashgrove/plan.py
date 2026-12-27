"""Draws the floor plan and checks, without the game, that everything can be reached. Same rules as the game's own pathfinder."""
import json, math, sys
sys.path.insert(0, '.')
import kit; kit.REGIONS.update(json.load(open('regions.json')))
import numpy as np
from collections import deque
from PIL import Image, ImageDraw
C, X0, Z0, NX, NZ, BODY = 0.5, -78, -74, 312, 296, 0.42
def over(o, x, z, pad):
    dx, dz = x - o[0], z - o[1]
    if o[6]: c, s = math.cos(o[6]), math.sin(o[6]); dx, dz = dx * c - dz * s, dx * s + dz * c
    return abs(dx) <= o[2] + pad and abs(dz) <= o[3] + pad
def nav(T, body=BODY, things=()):
    obs = T['obstacles'] + list(things)
    gx, gz = X0 + (np.arange(NX) + .5) * C, Z0 + (np.arange(NZ) + .5) * C
    level = [[[] for _ in range(NZ)] for _ in range(NX)]
    for i in range(NX):
        for j in range(NZ): level[i][j].append(0.0)
    def cells(x0, x1, z0, z1): return range(max(0, int((x0 - X0) / C)), min(NX, int((x1 - X0) / C) + 1)), range(max(0, int((z0 - Z0) / C)), min(NZ, int((z1 - Z0) / C) + 1))
    for x, z, hw, hd, y in T['floors']:
        for i in cells(x - hw, x + hw, 0, 0)[0]:
            for j in cells(0, 0, z - hd, z + hd)[1]:
                if abs(gx[i] - x) <= hw and abs(gz[j] - z) <= hd: level[i][j].append(y)
    for r in T['ramps']:
        a, b = cells(r['x0'], r['x1'], r['z0'], r['z1'])
        for i in a:
            for j in b:
                if r['x0'] <= gx[i] <= r['x1'] and r['z0'] <= gz[j] <= r['z1']:
                    t = (gx[i] - r['x0']) / (r['x1'] - r['x0']) if r['axis'] == 'x' else (gz[j] - r['z0']) / (r['z1'] - r['z0']); level[i][j].append(r['y0'] + (r['y1'] - r['y0']) * t)
    bad = {}
    for o in obs:
        R = math.hypot(o[2], o[3]) + body if o[6] else None
        a, b = cells(o[0] - (R or o[2] + body), o[0] + (R or o[2] + body), o[1] - (R or o[3] + body), o[1] + (R or o[3] + body))
        for i in a:
            for j in b:
                for n, y in enumerate(level[i][j]):
                    if o[4] > y + 0.55 and o[5] < y + 1.7 and (i, j, n) not in bad and over(o, gx[i], gz[j], body): bad[(i, j, n)] = 1
    return gx, gz, level, bad
def flood(level, bad, start):
    seen, q = {start}, deque([start])
    while q:
        i, j, n = q.popleft(); y = level[i][j][n]
        for a, b in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
            if 0 <= a < NX and 0 <= b < NZ:
                for m, yy in enumerate(level[a][b]):
                    if abs(yy - y) <= 0.42 and (a, b, m) not in bad and (a, b, m) not in seen: seen.add((a, b, m)); q.append((a, b, m))
    return seen
SIZE = {'car': (2.33, 0.94, 1.5), 'burnt': (2.33, 0.94, 1.5), 'barrier': (1.31, 0.3, 1.03), 'dumpster': (1.17, 0.62, 1.42), 'red': (0.32, 0.32, 0.96), 'fire': (0.32, 0.32, 0.96), 'blue': (0.32, 0.32, 0.96)}
def things(T): return [[t[1], t[2], SIZE[t[0]][0], SIZE[t[0]][1], SIZE[t[0]][2], 0, t[3]] for t in T['things'] if t[0] in SIZE] + [[x, z, 0.3, 0.3, 6, 0, 0] for x, z, s, inside in T['trees'] if inside]
if __name__ == '__main__':
    import town; T = town.build(); T['obstacles'] += things(T)
    gx, gz, level, bad = nav(T); start = (int((0 - X0) / C), int((9 - Z0) / C), 0); seen = flood(level, bad, start)
    S = 5; im = Image.new('RGB', (NX * S, NZ * S), (28, 30, 32)); d = ImageDraw.Draw(im); P = lambda x, z: ((x - X0) / C * S, (z - Z0) / C * S)
    lost = {}
    for i in range(NX):
        for j in range(NZ):
            for n, y in enumerate(level[i][j]):
                if (i, j, n) in bad: continue
                c = (62, 84, 66) if (i, j, n) in seen else (190, 40, 40)
                if n == 0 or (i, j, n) not in seen: d.rectangle((i * S, j * S, i * S + S - 1, j * S + S - 1), fill=c)
                elif n: d.point((i * S + 2, j * S + 2), fill=(240, 220, 90)); d.point((i * S + 1, j * S + 2), fill=(240, 220, 90))
                if (i, j, n) not in seen: lost.setdefault((round(gx[i] / 6) * 6, round(gz[j] / 6) * 6, round(y, 1)), [0])[0] += 1
    for o in T['obstacles']:
        if o[5] > 1.6: continue
        c, s = math.cos(o[6]), math.sin(o[6]); pts = [P(o[0] + a * o[2] * c + b * o[3] * s, o[1] - a * o[2] * s + b * o[3] * c) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        d.polygon(pts, fill=(196, 188, 170) if o[4] > 2 else (132, 108, 84), outline=(20, 20, 20))
    for x, z, y in T['spawns']: q = P(x, z); d.ellipse((q[0] - 5, q[1] - 5, q[0] + 5, q[1] + 5), fill=(230, 60, 60))
    im.save('/tmp/plan.png'); print('reached', len(seen), 'closed off:', {k: v[0] for k, v in lost.items() if v[0] > 3})

    # nothing may stand inside a wall or in a doorway: every way through has to be walkable, for the big ones as well
    for body in (0.42, 0.62):
        gx, gz, level, bad = nav(T, body); seen = flood(level, bad, start); at = lambda x, z, y: any((i, j, n) in seen for i in range(int((x - .8 - X0) / C), int((x + .8 - X0) / C) + 1) for j in range(int((z - .8 - Z0) / C), int((z + .8 - Z0) / C) + 1) for n, yy in enumerate(level[i][j]) if abs(yy - y) < .5)
        out = []
        for name, x0, z0, x1, z1, y0, y1, _ in T['rooms']:
            free = [(i, j, n) for i in range(int((x0 - X0) / C), int((x1 - X0) / C)) for j in range(int((z0 - Z0) / C), int((z1 - Z0) / C)) for n, yy in enumerate(level[i][j]) if y0 - .2 <= yy < y1 - 1.5 and (i, j, n) not in bad]
            out.append((name, round(y0, 1), len(free), round(sum(q in seen for q in free) / max(1, len(free)), 2)))
        print(body, len(seen), out); print('  spawns cut off:', [s for s in T['spawns'] if not at(*s)])
