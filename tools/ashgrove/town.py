"""Ashgrove: a small town at dusk. x east, z south, metres. Every place has at least two ways out."""
import math
import props as p
from props import R
from shell import *
PI, H = math.pi, math.pi / 2
N, S_, E, W = PI, 0, H, -H                    # which way a prop's front looks

# where nothing of the ground shows
ROADS = [(-76, -5, -17, 5), (17, -5, 76, 5), (-5, -39.5, 5, -17), (-5, 17, 5, 43)]
LANES = [(-72, -44, -9, -39.5), (9, -44, 72, -39.5), (-72, 43, 71, 47.5), (-70.5, -39.5, -66, -8), (-70.5, 8, -66, 43), (66.5, -39.5, 71, -8), (66.5, 8, 71, 43)]
YARDS = [(20, 8, 37, 20), (41, 8, 66, 18), (-39, 28, -20, 43)]
CHIPS = (18.5, -38.5, 39.5, -28.5)
SLABS = [(-61, -27, -47, -20), (37, -34, 43, -8), (-20, 8, -8, 28)]
HARD = ROADS + LANES + YARDS + SLABS + [CHIPS, (-9, -44, 9, -39.5), (-17, -17, 17, 17), (-76, -8, -17, 8), (17, -8, 76, 8), (-8, -39.5, 8, -17), (-8, 17, 8, 43), (-36, -38, -20, -8), (-58, -20, -42, -8), (-60, -38, -48, -27), (20, -26, 37, -8), (43, -34, 65, -8), (-9, -68, 9, -44), (-38, 8, -20, 28), (-64, 8, -43, 40), (20, 20, 37, 36), (41, 18, 65, 20.5), (43, 20.5, 63, 30), (-10, 50, 10, 70)]
# ================================================= ground =================================================
def ground():
    g = 'ground'
    for i in range(-5, 5):
        for j in range(-5, 5):
            for a in range(6):
                for b in range(6):
                    x, z = i * 18 + a * 3, j * 18 + b * 3
                    near = [q for q in HARD if q[0] < x + 3 and q[1] < z + 3 and q[2] > x and q[3] > z]
                    if not near: floor(g, 'earth', 0xffffff, x, z, x + 3, z + 3, 0, 3); continue
                    for r in range(6):                                          # cut exactly along the edge of the paving
                        zz, runs = z + r * 0.5, []
                        for c in range(6):
                            xx = x + c * 0.5
                            if any(q[0] <= xx and q[1] <= zz and q[2] >= xx + 0.5 and q[3] >= zz + 0.5 for q in near): continue
                            if runs and runs[-1][1] == xx: runs[-1][1] = xx + 0.5
                            else: runs.append([xx, xx + 0.5])
                        for u, v in runs: floor(g, 'earth', 0xffffff, u, zz, v, zz + 0.5, 0, 3)
    for a in ((-240, -240, 240, -90), (-240, 90, 240, 240), (-240, -90, -90, 90), (90, -90, 240, 90)): floor(g, 'earth', 0xffffff, *a, 0, 30)
    for a in ROADS: floor(g, 'asphalt', 0xffffff, *a, 0.012, 2)
    for a in LANES: floor(g, 'asphalt', 0xb8b0a0, *a, 0.008, 2)
    for a in YARDS: floor(g, 'asphalt', 0xc8c0b0, *a, 0.014, 2)
    for a in SLABS: floor(g, 'concrete', 0xffffff, *a, 0.012, 2)
    floor(g, 'earth', 0xd89a5c, *CHIPS, 0.01, 2)                                   # bark chips under the playground
    floor(g, 'pavers', 0xffffff, -17, -17, 17, 17, 0.02, 2)
    for z0, z1 in ((-8, -5), (5, 8)):
        for x0, x1 in ((-76, -17), (17, 76)): floor(g, 'concrete', 0xffffff, x0, z0, x1, z1, 0.02, 2)
    for x0, x1 in ((-8, -5), (5, 8)):
        for z0, z1 in ((-39.5, -17), (17, 43)): floor(g, 'concrete', 0xffffff, x0, z0, x1, z1, 0.02, 2)
    k = zone(g)
    for x in range(-74, 76, 6):
        if abs(x) > 18: k.grid('paint', 0xb8a24a, (x, 0.018, 0.08), (2.6, 0, 0), (0, 0, -0.16))
    for z in range(-36, 42, 6):
        if abs(z) > 18: k.grid('paint', 0xb8a24a, (-0.08, 0.018, z + 2.6), (0.16, 0, 0), (0, 0, -2.6))
    for x0 in (18.5, -21): [k.grid('paint', 0xc8c4b8, (x0, 0.018, -4.2 + i * 1.2), (2.5, 0, 0), (0, 0, -0.55)) for i in range(8)]
    for a, b, c, d in ((-9, -44, 9, -39.5),): floor(g, 'pavers', 0xffffff, a, b, c, d, 0.016, 3)
    # the edge of town: a high fence, then trees
    for x in range(-75, 76, 3):
        for z in (-71.5, 72): put('edge_' + ('n' if z < 0 else 's') + ('w' if x < 0 else 'e'), p.fence(3.0, 'chain'), x, z)
    for z in range(-70, 72, 3):
        for x in (-76.5, 76.5): put('edge_' + ('w' if x < 0 else 'e') + ('n' if z < 0 else 's'), p.fence(3.0, 'chain'), x, z + 0.5, H)
    for x0, z0, x1, z1 in ((-78, -73, 78, -71.4), (-78, 71.9, 78, 74), (-78, -73, -76.4, 74), (76.4, -73, 78, 74)): block(x0, z0, x1, z1, 6)
    for i in range(150):
        a = i / 150 * 2 * PI; d = R.uniform(4, 17); x, z = math.cos(a) * 1.35, math.sin(a) * 1.35; m = max(abs(x) / (77 + d), abs(z) / (73 + d)); T['trees'].append([x / m, z / m, R.uniform(0.95, 1.5), 0])

# ================================================= the square and streets =================================================
def square():
    s = 'square'; k = zone(s)
    # bandstand in the middle: up two steps, open all round
    for r, h in ((4.6, 0.25), (4.1, 0.5)): k.cyl('pavers', 0xffffff, 0, 0, 0, r, h, n=8); block(-r * 0.92, -r * 0.42, r * 0.92, r * 0.42, h); block(-r * 0.42, -r * 0.92, r * 0.42, r * 0.92, h); block(-r * 0.7, -r * 0.7, r * 0.7, r * 0.7, h)
    k.cyl('planks', 0xffffff, 0, 0.5, 0, 3.9, 0.02, n=8)
    for i in range(8):
        a = (i + 0.5) * PI / 4 + PI / 8 * 0; a = i * PI / 4; x, z = 3.75 * math.cos(a), 3.75 * math.sin(a); k.box('wood', 0xd8d2c2, x, 0.5, z, 0.2, 3.0, 0.2, 0.02); block(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 3.5, 0.0)
        if i % 2:
            b = (i + 1) * PI / 4; x2, z2 = 3.75 * math.cos(b), 3.75 * math.sin(b)
            for y in (0.62, 1.3): k.tube('wood', 0xd8d2c2, [(x, y, z), (x2, y, z2)], 0.05, 5)
            for t in range(1, 9): q = t / 9; k.box('wood', 0xd8d2c2, x + (x2 - x) * q, 0.6, z + (z2 - z) * q, 0.05, 0.72, 0.05)
            m, L = ((x + x2) / 2, (z + z2) / 2), math.hypot(x2 - x, z2 - z); T['obstacles'].append([m[0], m[1], L / 2, 0.07, 1.4, 0.5, -math.atan2(z2 - z, x2 - x)])
    k.cyl('wood', 0xd8d2c2, 0, 3.45, 0, 4.1, 0.2, n=8); k.lathe('rooftile', 0xffffff, 0, 3.6, 0, [(4.7, 0), (3.0, 1.0), (0.25, 2.3)], 8, False); k.lathe('planks', 0xffffff, 0, 3.58, 0, [(0.2, 2.2), (3.0, 0.95), (4.6, 0)], 8, False); k.ball('metal', 0xb08a3a, 0, 6.1, 0, 0.18); block(-3.6, -3.6, 3.6, 3.6, 3.7, 3.45)
    lamp(0, 3.2, 0, 1.3, real=1); put(s, p.bulb(0.4), 0, 0, 0, 3.45, False)
    for x, z in ((-13, -13), (13, -13), (-13, 13), (13, 13)): T['trees'].append([x, z, 0.8, 1]); k.box('brick', 0xffffff, x, 0, z, 2.4, 0.5, 2.4); k.box('earth', 0xffffff, x, 0.5, z, 2.0, 0.02, 2.0); block(x - 1.2, z - 1.2, x + 1.2, z + 1.2, 0.5)
    for x, z, r in ((-8.5, -13.5, S_), (8.5, -13.5, S_), (-8.5, 13.5, N), (8.5, 13.5, N), (13.5, 8, W)): put(s, p.bench(), x, z, r)
    for x, z in ((-9.5, -9.5), (9.5, 9.5), (9.5, -9.5), (-9.5, 9.5)): put(s, p.lamppost(), x, z); lamp(x, 3.4, z, 0.9)
    put(s, p.phonebooth(), 15.6, -8.6, W); put(s, p.newsbox(), 15.8, 10.2, W); put(s, p.mailbox(), -15.8, 9.6, E); put(s, p.sandbags(), -6.5, 8.6, 0.6); put(s, p.sandbags(), 7.4, -7.6, 0.7); put(s, p.crate(), -11.6, 4.2, 0.3); put(s, p.crate(0.7), -11.4, 5.2, 0.8)
    put(s, p.body(), 5.6, 6.2, 0.7); put(s, p.body(), -6.8, -5.2, 2.2); blood(s, 'drag', 7.4, 4.4, 3.4, 1.1, 0.8)
    st = 'streets'; k = zone(st)
    for x in (-68, -39.5, 39.5, 69.5):
        for z in (-6.6, 6.6): put(st, p.lamppost(), x, z); lamp(x, 3.4, z, 0.8)
    for x, z in ((-6.6, -28), (6.6, -34), (-6.6, 34), (6.6, 26)): put(st, p.lamppost(), x, z); lamp(x, 3.4, z, 0.8)
    for x in (-72, -40.7, -18.6, 18.6, 40, 67): put(st, p.pole(), x, -7.4)
    for a, b in ((-72, -40.7), (-40.7, -18.6), (18.6, 40), (40, 67)):
        for o in (-0.95, 0.95): k.tube('paint', 0x101010, [(a + (b - a) * i / 10, 7.35 - 0.9 * math.sin(PI * i / 10), -7.4 + o * 0.1) for i in range(11)], 0.018, 3)
    for x, z in ((-19.2, 6.8), (38.6, -7), (-62.5, -6.9)): put(st, p.hydrant(), x, z)
    put(st, p.bench(), -60.8, -7.2, S_); put(st, p.bin(), -39.4, -7.2); put(st, p.mailbox(), 38.7, 7.2, N); put(st, p.newsbox(), -18.6, -7.2, S_); put(st, p.bench(), 6.9, 36, W)
    # wreckage and roadblocks: [kind, x, z, turn, colour or flag]
    T['things'] += [['car', -28, 2.2, 0.15, 0x5a2a24], ['car', -47, -2.4, 3.0, 0x2e4256], ['burnt', 27, -1.8, -0.35, 0], ['car', 49, 2.4, 0.1, 0x6b5a2a], ['burnt', -1.8, 27, 1.35, 0], ['car', 2.2, -31, 1.7, 0x33383e], ['car', 58, 13, H, 0x4a2e3e], ['car', 47.5, 13, H + 0.05, 0x2c3a30], ['car', 53, 12.6, H, 0x33383e],
        ['barrier', -72.5, -2, H, 0], ['barrier', -72.5, 1, H, 0], ['barrier', 72.8, -1.5, H, 0], ['barrier', 72.8, 1.5, H, 0], ['barrier', 36, 0.8, H, 0], ['barrier', -36.5, 3.2, 1.3, 0], ['barrier', 4.2, 40.6, 0.1, 0],
        ['dumpster', -40.2, -24, H, 0], ['dumpster', 39.2, -29, H, 0], ['dumpster', -18.6, 24, -H, 0], ['dumpster', 38.6, 26, H, 0], ['dumpster', -12, 31, 0.2, 0], ['burnt', -68.2, 24, H, 0], ['car', 68.6, -24, H + 0.1, 0x585049],
        ['red', 33, 3.6, 0, 0], ['red', -33, -3.4, 0, 0], ['red', 38.7, 36.5, 0, 0], ['red', 64.6, -4.3, 0, 0], ['red', -12, 52.6, 0, 0], ['red', 6.6, -41, 0, 0], ['red', -66.8, -30, 0, 0], ['red', 20.8, 37.6, 0, 0], ['red', -17, -48, 0, 0], ['red', 43.6, 40.5, 0, 0],
        ['fire', 14.5, -14.6, 0, 0], ['fire', -39.5, 14, 0, 0], ['fire', 40.2, -12, 0, 0], ['fire', -14, 45.2, 0, 0], ['fire', 12, 57, 0, 0], ['blue', -40.8, -22, 0, 0], ['blue', 38.6, 24, 0, 0], ['cone', 30, 3.2, 0, 0], ['cone', 33.6, -3.4, 0, 0], ['cone', -34, 4.4, 0, 0]]
    for x, z, a in ((-62, 0.4, 0.1), (61, -1.2, 0.5), (1, 37, 0.9), (31, 1.4, 0.2)): put(st, p.body(), x, z, a)
    put(st, p.bus(), -29.5, 36, 0.06)
    picture(st, 'town', -74.6, 2.3, 5.9, 2.6, 1.3, E); [k.box('metal', 0x5a6060, -74.7, 0, 5.9 + d, 0.08, 1.8, 0.08) for d in (-0.9, 0.9)]; [block(-74.76, 5.9 + d - 0.05, -74.64, 5.9 + d + 0.05, 2.9) for d in (-0.9, 0.9)]
    for x, z, r in ((-17.8, 5.7, E), (17.8, -5.7, W), (-5.7, -17.8, S_), (5.7, 17.8, N)): k.cyl('metal', 0x6a7070, x, 0, z, 0.03, 2.4, n=6); T['obstacles'].append([x, z, 0.06, 0.06, 2.4, 0, 0]); a = {E: (0.04, 0), W: (-0.04, 0), S_: (0, 0.04), N: (0, -0.04)}[r]; picture(st, 'stop', x + a[0], 2.25, z + a[1], 0.7, 0.7, r, 0, 'decal')
    for x, z, w, h, r in ((-24, -1, 2.4, 2.4, 0.3), (8, 1.5, 2, 2, 1), (-9, 7, 2.6, 2.6, 2), (44, 0, 2.2, 2.2, 0), (0.5, 22, 2.6, 2.6, 1), (-52, 2, 2, 2, 2), (0, -24, 2.4, 2.4, 0)): blood(st, R.choice(('pool1', 'pool2')), x, z, w, h, r, 0.026)

# ================================================= cinema =================================================
def cinema():
    z = 'cinema'; h = 5.6; o = dict(out='brick', inn='plaster', oc=0xffffff, ic=0xa86a5c, base=0xb8b4a8)
    wall(z, 'x', -8, -36, -20, 0, h, ways=[(-32.6, 2.2, 'door'), (-28, 4.4, 'shop'), (-23.4, 2.2, 'door')], side=1, **o); wall(z, 'x', -38, -36, -20, 0, h, side=-1, **o)
    wall(z, 'z', -36, -38, -8, 0, h, ways=[(-34.5, 1.6, 'door'), (-13, 1.4, 'win')], side=-1, **o); wall(z, 'z', -20, -38, -8, 0, h, ways=[(-34.5, 1.6, 'door'), (-11.5, 1.6, 'door')], side=1, **o)
    wall(z, 'x', -18, -35.85, -20.15, 0, h, 'plaster', 'plaster', [(-33.8, 1.9, 'arch'), (-22.2, 1.9, 'arch')], 1, 0xa86a5c, 0x7a4a44, 0.2)
    floor(z, 'tiles', 0xc8a890, -36, -18, -20, -8); floor(z, 'cloth', 0x5a1c20, -36, -38, -20, -18); lid(z, -36, -38, -20, -8, h, ic=0x8a6a60, parapet=0.9)
    room(z, -36, -18, -20, -8, 0, h, 0.4); room(z, -36, -38, -20, -18, 0, h, 0.4)
    put(z, p.screen(10, 4.2), -28, -37.7, S_, 0, False); lamp(-28, 3.2, -35.4, 1.7, 0xcfd8e0); block(-33.4, -37.85, -22.6, -37.4, 5.5)
    for i in range(7):
        for x in (-31.2, -24.8): put(z, p.seats(6), x, -21.2 - i * 1.55, N)
    put(z, p.projector(), -28, -18.9, N); put(z, p.reels(), -29.3, -18.6); put(z, p.reels(), -26.9, -18.6)
    put(z, p.ticketbooth(), -28, -10.2, S_); put(z, p.glasscase(3.0), -33.4, -14.6, E); put(z, p.popcorn(), -35.35, -15.9, E); put(z, p.cabinet(1.6, 0.9, 0.5, 0x5a2a22), -35.55, -13.9, E); put(z, p.register(), -33.4, -13.6, W, 0.97)
    put(z, p.rope(), -29.6, -13.1, 0.0); put(z, p.rope(), -26.4, -13.1, 0); put(z, p.bin(), -20.7, -17.4); put(z, p.bin(), -35.3, -8.7); put(z, p.sofa(0x6a1c22), -24.6, -17.3, S_); put(z, p.plant(), -26.6, -17.4)
    for i, x in enumerate((-31.2, -29.2, -25.2, -30.2)):
        if i < 3: picture(z, f'poster{i + 1}', x, 2.0, -17.87, 1.25, 1.85)
    picture(z, 'poster4', -20.17, 2.0, -14.4, 1.25, 1.85, W); picture(z, 'poster2', -20.17, 2.0, -16.4, 1.25, 1.85, W); picture(z, 'exit', -35.83, 2.75, -34.5, 0.8, 0.35, E); picture(z, 'exit', -20.17, 2.75, -34.5, 0.8, 0.35, W)
    k = zone(z); k.box('paint', 0x3a1014, -28, 3.1, -6.9, 13, 0.75, 2.3, 0.03); picture(z, 'orpheum', -28, 3.5, -5.73, 7.6, 0.66); block(-34.5, -8.1, -21.5, -5.75, 3.85, 3.1)
    [k.ball('glow', 0xffd890, -34.2 + i * 0.62, 3.08, -5.95, 0.06, n=6, m=4) for i in range(21)]; k.box('paint', 0x6a1418, -28, 3.85, -7.6, 1.5, 6.2, 0.7, 0.04); picture(z, 'orpheum', -28, 7.2, -7.24, 5.2, 1.0, 0, 0); [k.box('glow', 0xff7a3a, -28 + s * 0.68, 4.1, -7.23, 0.05, 5.6, 0.03) for s in (-1, 1)]
    lamp(-28, 2.8, -6.6, 1.6, 0xffd090); lamp(-32, 3.6, -13, 1.1); lamp(-24, 3.6, -13, 1.1); [put(z, p.bulb(1.3), x, -13, 0, h, False) for x in (-32, -24)]; [lamp(x, 2, zz, 1.1, 0xff9a62) for x in (-35.6, -20.4) for zz in (-23, -29)]; [zone(z).box('glow', 0xffa860, x, 2.2, zz, 0.12, 0.3, 0.2, 0.02) for x in (-35.8, -20.2) for zz in (-23, -29)]
    blood(z, 'pool1', -28, -31.8, 2.2, 2.2); blood(z, 'drag', -30.4, -33.6, 4, 1.2, 0.4); put(z, p.body(), -26.4, -33.2, 1.2); picture(z, 'run', -35.83, 1.7, -27, 1.6, 1.2, E, 0, 'decal'); picture(z, 'graf3', -20.17, 1.9, -26.5, 4.2, 1.1, W, 0, 'decal')
    spawn(-28, -35.6); spawn(-38.5, -30)

# ================================================= diner =================================================
def diner():
    z = 'diner'; h = 3.4; o = dict(out='siding', inn='plaster', oc=0xb8d0cc, ic=0xd8cba8, base=0x8a867c)
    wall(z, 'x', -8, -58, -42, 0, h, ways=[(-54.6, 4, 'shop'), (-50, 2.2, 'door'), (-45.4, 4, 'shop')], side=1, **o); wall(z, 'x', -20, -58, -42, 0, h, ways=[(-44.4, 1.5, 'door'), (-52, 1.6, 'win')], side=-1, **o)
    wall(z, 'z', -58, -20, -8, 0, h, ways=[(-11.4, 2, 'win'), (-17.5, 1.4, 'win')], side=-1, **o); wall(z, 'z', -42, -20, -8, 0, h, ways=[(-10.6, 1.5, 'door')], side=1, **o)
    wall(z, 'x', -15.2, -57.85, -42.15, 0, h, 'plaster', 'tiles', [(-56.4, 1.5, 'door'), (-49.8, 3.0, 'pass'), (-44, 1.5, 'arch')], 1, 0xd8cba8, 0xffffff, 0.2)
    k = zone(z); [k.box('tiles', 0x2c2a2a if (i + j) % 2 else 0xd8d4c8, -57.5 + i, 0.028, -14.6 + j, 1, 0.004, 1, faces='Y') for i in range(16) for j in range(7)]; floor(z, 'tiles', 0xffffff, -58, -20, -42, -15.1); lid(z, -58, -20, -42, -8, h, ic=0xd2cab8, pm='siding', pc=0xb8d0cc)
    room(z, -58, -15.2, -42, -8, 0, h, 0.42); room(z, -58, -20, -42, -15.2, 0, h, 0.32)
    put(z, p.dinercounter(6.4), -50, -13.1, S_); [put(z, p.stool(), -52.7 + i * 1.08, -12.15) for i in range(6)]
    for x, zz in ((-56.6, -9.4), (-56.6, -12.1)): put(z, p.booth(), x, zz, H)
    for x, zz in ((-46.8, -9.4), (-44.2, -9.4)): put(z, p.booth(), x, zz, 0) if False else None
    put(z, p.booth(), -46.0, -9.45, 0); put(z, p.jukebox(), -46.2, -14.75, S_); put(z, p.coffee(), -52.4, -13.1, N, 1.0); put(z, p.register(), -47.5, -13.1, N, 1.0); put(z, p.piecase(), -49.4, -13.05, S_, 1.0); put(z, p.bin(), -42.7, -14.6)
    picture(z, 'menu', -53.4, 2.35, -15.07, 1.5, 1.45); picture(z, 'poster2', -57.83, 1.9, -13.9, 0.9, 1.3, E); picture(z, 'hand', -42.17, 1.4, -12.6, 0.4, 0.44, W, 0, 'decal')
    put(z, p.griddle(), -50.6, -19.45, S_); put(z, p.stove(), -49.4, -19.5, S_); put(z, p.stove(), -48.6, -19.5, S_); put(z, p.hood(3.2), -49.8, -19.4, S_, 0, False); put(z, p.fridge(), -57.4, -19.45, S_); put(z, p.fridge(0xb8bcb8), -56.55, -19.45, S_); put(z, p.sink(), -55, -19.5, S_); put(z, p.preptable(2.4), -50, -17.35); put(z, p.panrack(), -50, -17.35, 0, 2.45, False); put(z, p.cartons(), -46.6, -19.4); put(z, p.shelf(1.4, 2.0, 0.4, 0x7a7e80, 'cans', 4), -47.3, -15.65, N)
    [zone(z).box('metal', 0x2f5c58, -50, y, -7.8, 16.1, 0.12, 0.12) for y in (3.0, 3.2)]; zone(z).box('paint', 0x0f3c3c, -50, 3.95, -7.6, 8.2, 1.7, 0.25, 0.03); picture(z, 'diner', -50, 4.8, -7.46, 7.4, 1.5)
    for x in (-54, -46): put(z, p.bulb(0.8), x, -10.6, 0, h, False); lamp(x, 2.5, -10.6, 1.2)
    put(z, p.striplight(), -52, -17.4, 0, h, False); lamp(-50, 3, -17.4, 1.0, 0xe8f0e8); lamp(-50, 4.4, -6, 1.6, 0x9ad8d0)
    blood(z, 'pool2', -53.6, -17.4, 1.7, 1.7); blood(z, 'drag', -55.2, -16.8, 2.6, 0.9, 0.3); put(z, p.body(), -44, -17.6, 0.2); spawn(-43.6, -23)

# ================================================= house =================================================
def house():
    z = 'house'; a, b, c, d = -60, -38, -48, -27; h = 2.85; f = 3.1; o = dict(out='siding', inn='plaster', oc=0xd8d0b4, ic=0xc8c0a0, t=0.25)
    wall(z, 'x', d, a, c, 0, h, ways=[(-56.2, 1.5, 'door'), (-52, 1.8, 'win')], side=1, base=0x9a968a, **o); wall(z, 'x', b, a, c, 0, h, ways=[(-50, 1.5, 'door')], side=-1, base=0x9a968a, **o)
    wall(z, 'z', a, b, d, 0, h, ways=[(-29.6, 1.8, 'win')], side=-1, **o); wall(z, 'z', c, b, d, 0, h, ways=[(-34, 1.4, 'win'), (-29.6, 1.4, 'win')], side=1, **o)
    wall(z, 'x', d, a, c, f - 0.25, f + 2.6, ways=[], side=1, **o) if False else None
    up = dict(out='siding', inn='plaster', oc=0xd8d0b4, ic=0xb8bcb0, t=0.25)
    wall(z, 'x', d, a, c, f, f + 2.7, ways=[(-57, 1.4, 'win'), (-51, 1.4, 'win')], side=1, **up); wall(z, 'x', b, a, c, f, f + 2.7, ways=[(-51, 1.4, 'win')], side=-1, **up); wall(z, 'z', a, b, d, f, f + 2.7, ways=[(-30, 1.4, 'win')], side=-1, **up); wall(z, 'z', c, b, d, f, f + 2.7, ways=[(-33.4, 1.5, 'door')], side=1, **up)
    k = zone(z); [k.box('wood', 0xb9b2a0, (a + c) / 2, h, zz, c - a + 0.3, 0.27, 0.3) for zz in (b, d)]; [k.box('wood', 0xb9b2a0, x, h, (b + d) / 2, 0.3, 0.27, d - b) for x in (a, c)]
    floor(z, 'planks', 0xffffff, a, b, c, d)
    stairs(z, 'x', -59.7, -53.3, -37.85, -36.35, 0, f, 1, rail=(0, 1)); deck(z, 'planks', 0xffffff, 'plaster', 0xcfc8b8, a + 0.1, -36.35, c - 0.1, d - 0.1, f); deck(z, 'planks', 0xffffff, 'plaster', 0xcfc8b8, -53.3, b + 0.1, c - 0.1, -36.35, f); railing(z, a + 0.15, -36.3, -53.4, -36.3, f)
    ceiling(z, 'plaster', 0xcfc8b8, a, b, c, d, f + 2.7); block(a, b, c, d, f + 3, f + 2.7); gable(z, a, b, c, d, f + 2.7, 3.2, 'x', wallmat='siding', wc=0xd8d0b4)
    room(z, a, b, c, d, 0, f - 0.12, 0.36); room(z, a, b, c, d, f - 0.1, f + 2.7, 0.4)
    wall(z, 'z', -53.6, -36.2, d + 0.12, 0, h, 'plaster', 'plaster', [(-34.8, 1.6, 'arch'), (-29, 1.6, 'arch')], 1, 0xc8c0a0, 0xc8c0a0, 0.16)
    # living room, kitchen
    put(z, p.fireplace(), -59.45, -32.4, E) ; put(z, p.sofa(0x5a6a4a), -56.6, -32.4, W); put(z, p.rug(), -57.6, -32.4, H, 0.03, False); put(z, p.armchair(), -58.6, -29.7, 2.4); put(z, p.tv(), -58.9, -34.9, 2.2); put(z, p.shelf(1.2, 2.0, 0.32), -53.85, -31.8, W); put(z, p.plant(), -54.3, -27.7)
    for i, q in enumerate((p.cabinet(), p.sink(), p.stove(), p.cabinet())): put(z, q, -48.45, -36.8 + i * 0.92 - 0.3 + 0.35, W)
    put(z, p.upper(), -48.4, -33.0 + 1.0, W, 0, False); put(z, p.fridge(), -48.5, -32.9 , W); put(z, p.table(1.3, 0.85), -51.0, -30.0, 0.05); [put(z, p.chair(), x, zz, r) for x, zz, r in ((-51.4, -29.2, N), (-50.5, -29.25, N + 0.2), (-51.3, -30.85, 0.1))]
    # upstairs: two bedrooms and a bathroom
    wall(z, 'x', -31.6, a + 0.12, -53.6, f, f + 2.7, 'plaster', 'plaster', [(-55, 1.5, 'arch')], 1, 0xb8bcb0, 0xa8b4bc, 0.16); wall(z, 'z', -53.6, -31.6, d + 0.12 - 0.24, f, f + 2.7, 'plaster', 'plaster', [(-29.4, 1.5, 'arch')], 1, 0xb8bcb0, 0xa8b4bc, 0.16)
    put(z, p.bed(1.5, 0x7a4a4a), -58.6, -28.6 - 0.0, E, f); put(z, p.nightstand(), -59.5, -30.0, E, f); put(z, p.wardrobe(), -56.6, -31.15, S_, f); put(z, p.dresser(), -51.2, -27.5, N, f); put(z, p.bed(0.95, 0x4a6a8a), -48.8, -28.6, S_, f); put(z, p.rug(1.8, 1.2, 0x3a5a6a), -51, -30, 0, f + 0.03, False)
    put(z, p.tub(), -59.0, -34.9, 0, f) ; put(z, p.toilet(), -57.4, -32.1, N, f); put(z, p.basin(), -56.2, -31.95, N, f); put(z, p.shelf(1.0, 1.8, 0.3), -49.6, -37.7, S_, f)
    # balcony and the way down outside
    deck(z, 'planks', 0xffffff, 'planks', 0xffffff, -48.1, -36.4, -45.6, -28, f); [k.box('wood', 0xb9b2a0, -45.75, 0, zz, 0.16, f - 0.25, 0.16) for zz in (-36.2, -32.2, -28.2)]; [block(-45.85, zz - 0.1, -45.65, zz + 0.1, f - 0.25) for zz in (-36.2, -32.2, -28.2)]
    railing(z, -45.65, -36.35, -45.65, -28.05, f, 0xb9b2a0); railing(z, -47.8, -36.35, -45.65, -36.35, f, 0xb9b2a0); stairs(z, 'z', -28, -22.6, -47.6, -45.9, 0, f, -1, side='siding', sc=0xd8d0b4)
    lamp(-57, 2.4, -32, 1.1); lamp(-50.6, 2.4, -32, 1.0); lamp(-57, f + 2.3, -29.5, 0.9); lamp(-50.8, f + 2.3, -31, 0.9); [put(z, p.bulb(0.35), x, zz, 0, y, False) for x, zz, y in ((-57, -32, h), (-50.6, -32, h), (-57, -29.5, f + 2.7), (-50.8, -31, f + 2.7))]
    picture(z, 'graf4', -52.8, 1.6, d + 0.16 - 0.0, 0.01, 0.01); picture(z, 'hand', -53.5, 1.3, -33.2, 0.4, 0.44, E, 0, 'decal'); blood(z, 'pool1', -50.4, -34.4, 1.6, 1.6); blood(z, 'drag', -52, -34.9, 2.4, 0.8); put(z, p.body(), -55.6, -33.6 - 1.6, 1.4, f + 0.0, False) if False else None
    for x in range(-63, -44, 3): put('yards', p.fence(), x, -39.0 + 0.0, 0) if x not in (-51, -60) else None
    spawn(-63.5, -34); spawn(-54, -41.5)

# ================================================= police =================================================
def police():
    z = 'police'; h = 3.4; o = dict(out='brick2', inn='plaster', oc=0xffffff, ic=0xb8c0b8, base=0x8a8a88)
    wall(z, 'x', -8, 20, 37, 0, h, ways=[(23, 2.2, 'win'), (28.5, 2.4, 'door'), (34, 2.2, 'win')], side=1, **o); wall(z, 'x', -26, 20, 37, 0, h, ways=[(35.2, 1.6, 'door')], side=-1, **o)
    wall(z, 'z', 20, -26, -8, 0, h, ways=[(-10.4, 1.5, 'door')], side=-1, **o); wall(z, 'z', 37, -26, -8, 0, h, ways=[(-17, 1.6, 'door'), (-11, 1.6, 'win')], side=1, **o)
    floor(z, 'tiles', 0xa8aaa4, 20, -26, 37, -8); lid(z, 20, -26, 37, -8, h, ic=0xb8b8b0, pm='brick2'); room(z, 20, -26, 37, -20.8, 0, h, 0.24); room(z, 20, -20.8, 37, -8, 0, h, 0.36)
    put(z, p.frontdesk(5.2, 0x3a4658, 0x2a2c30), 28.4, -12.2, S_); put(z, p.crt(), 27.2, -12.3, N, 1.08); put(z, p.waitseats(3, 0x4a4e58), 23.2, -8.7 - 0.0, N); put(z, p.waitseats(3, 0x4a4e58), 34, -8.7, N); put(z, p.plant(), 36.4, -13.4)
    for x, zz, r in ((28.2, -15.6, 0), (31.6, -15.6, 0), (28.2, -18.2, PI), (31.6, -18.2, PI)): put(z, p.desk(), x, zz, r); put(z, p.chair(0x3a3c40, 0x2a2c30), x + 0.2, zz + (-0.85 if r == 0 else 0.85), r + 0.3)
    [put(z, p.files(), 26.0 + i * 0.48 + 8.3, -19.9 + 0.0, S_) if False else None for i in range(2)]; [put(z, p.files(), 36.6, -19.6 + i * 0.5 - 0.6, W) for i in range(3)]
    # armoury in the corner
    wall(z, 'z', 25.4, -19.4, -13.4, 0, h, 'plaster', 'plaster', [(-15, 1.6, 'arch')], 1, 0xb8c0b8, 0xa8b0a8, 0.18); wall(z, 'x', -13.4, 20.15, 25.49, 0, h, 'plaster', 'plaster', [], 1, 0xb8c0b8, 0xa8b0a8, 0.18); wall(z, 'x', -19.4, 20.15, 25.49, 0, h, 'plaster', 'plaster', [], -1, 0xb8c0b8, 0xa8b0a8, 0.18)
    put(z, p.gunlocker(), 20.5, -17.8, E); put(z, p.gunlocker(), 20.5, -15.6, E); put(z, p.crate(0.8), 22.4, -18.7, 0.1); put(z, p.crate(0.6), 23.3, -18.8, 0.4)
    # cells
    for i in range(3):
        x0 = 20.15 + i * 4.3; [put(z, p.bars(1.0, 3.35, False), x0 + 0.5, -20.8), put(z, p.bars(1.7, 3.35), x0 + 3.45, -20.8)] ; put(z, p.bars(5.0, 3.35, False), x0 + 4.3, -23.35, H); put(z, p.bunk(), x0 + 1.2, -25.4); put(z, p.toilet(), x0 + 3.6, -25.4, S_)
    picture(z, 'cells', 28.5, 2.75, -20.68, 1.9, 0.48) if False else None
    picture(z, 'notice', 36.83, 1.8, -14.2, 1.9, 1.4, W); picture(z, 'flag', 20.17, 2.0, -12.2, 1.3, 0.8, E); picture(z, 'graf3', 26.5, 1.7, -25.83, 3.0, 0.8, 0, 0, 'decal'); picture(z, 'run', 31, 1.5, -25.83, 1.3, 1.0, 0, 0, 'decal'); k = zone(z); k.box('paint', 0x16274d, 28.5, 3.5, -7.75, 6.2, 1.0, 0.16, 0.02); picture(z, 'police', 28.5, 4.0, -7.66, 5.8, 0.85)
    for x, zz in ((24, -10.6), (33, -10.6), (30, -17), (28, -23.2), (22.8, -16.4)): put(z, p.striplight(), x, zz, 0, h, False); lamp(x, 3, zz, 0.85, 0xdfe8ea)
    lamp(28.5, 3.2, -6.6, 1.5, 0x9ab8ff); blood(z, 'pool2', 26.8, -23, 1.8, 1.8); blood(z, 'spray', 33, -13.4, 1.6, 1.3, 1); put(z, p.body(), 34.2, -22.6, 0.5); T['signs'].append(1); spawn(35.4, -28.4); spawn(18, -20)

# ================================================= supermarket =================================================
def mart():
    z = 'mart'; h = 4.2; o = dict(out='brick2', inn='plaster', oc=0xe0d8c8, ic=0xd8d2be, base=0x8a8a88)
    wall(z, 'x', -8, 43, 65, 0, h, ways=[(45.6, 3, 'shop'), (49, 2.4, 'door'), (54, 5, 'shop'), (59.4, 2.4, 'door'), (62.9, 3, 'shop')], side=1, **o); wall(z, 'x', -34, 43, 65, 0, h, ways=[(54, 3.6, 'gar'), (46, 1.6, 'door')], side=-1, **o)
    wall(z, 'z', 43, -34, -8, 0, h, ways=[(-17, 1.6, 'door')], side=-1, **o); wall(z, 'z', 65, -34, -8, 0, h, ways=[(-24.5, 1.6, 'door')], side=1, **o)
    wall(z, 'x', -27, 43.15, 64.85, 0, h, 'plaster', 'concrete', [(46.4, 2.0, 'arch'), (61.6, 2.0, 'arch')], 1, 0xd8d2be, 0xffffff, 0.2)
    floor(z, 'tiles', 0xe8e4d8, 43, -27, 65, -8); floor(z, 'concrete', 0xffffff, 43, -34, 65, -27); lid(z, 43, -34, 65, -8, h, ic=0xc8c8c0, pm='brick2', pc=0xe0d8c8, parapet=1.1); room(z, 43, -27, 65, -8, 0, h, 0.4); room(z, 43, -34, 65, -27, 0, h, 0.28)
    for i, x in enumerate((48.6, 52.2, 55.8, 59.4)):
        for zz in (-16.9, -21.7): put(z, p.gondola(3, 'cans' if i % 2 else 'boxes', 'boxes' if i % 2 else 'meds'), x, zz, H)
        zone(z).tube('metal', 0x2a2c2e, [(x + 1.8, h, -19.2), (x + 1.8, 3.3, -19.2)], 0.01, 4) if i < 3 else None
        if i < 3: [picture(z, f'aisle{i + 2}', x + 1.8, 3.05, -19.2 + s * 0.02, 1.9, 0.48, 0 if s > 0 else PI) for s in (-1, 1)]
    [put(z, p.coldwall(2.5), 43.6, -20.6 - i * 2.5, E) for i in range(2)]; [put(z, p.freezer(2.4), 64.2, zz, W) for zz in (-16, -19.2)]; [put(z, p.fruitbin(), x, zz, r) for x, zz, r in ((45, -10.6, 0), (45, -12.4, 0), (62.6, -10.8, 0))]
    [put(z, p.checkout(), x, -11.6, 0) for x in (52, 54.4, 56.8)]; [put(z, p.cart(), x, zz, r) for x, zz, r in ((50.6, -9.2, 1.2), (61, -13.4, 0.5), (47, -19, 2.2), (64.2, -12.9, 0.1), (57.6, -24.6, 1.9))]
    [put(z, p.rack(), x, zz, r) for x, zz, r in ((50.2, -27.8, 0), (57.8, -27.8, 0), (64.2, -31.4, H), (44, -30, H))]; put(z, p.pallet(4), 49, -32, 0.1); put(z, p.pallet(2), 58.6, -32.2, 0); put(z, p.cartons(), 60.4, -32.6); put(z, p.cartons(), 51.2, -33, 0.4); put(z, p.drum(0x4a4e50), 47.9, -33.3)
    picture(z, 'aisle1', 45, 2.9, -15.0 + 0.0, 0.01, 0.01); k = zone(z); k.box('paint', 0x8a2418, 54, 4.4, -7.7, 12.4, 1.8, 0.25, 0.03); picture(z, 'mart', 54, 5.3, -7.56, 11.6, 1.55); [k.box('paint', RED2 if i % 2 else 0xe0d8c8, 43.5 + i, 3.2, -7.2, 1.0, 0.05, 1.3, faces='xXyYzZ') for i, RED2 in enumerate([0xa83226] * 22)]
    for x in (47, 54, 61):
        for zz in (-11.5, -19.2): put(z, p.striplight(), x, zz, 0, h, False); lamp(x, 3.8, zz, 1.0, 0xe4ece8)
    lamp(50, 3.6, -30.5, 0.9, 0xe4ece8); lamp(59, 3.6, -30.5, 0.9, 0xe4ece8); [put(z, p.striplight(), x, -30.5, 0, h, False) for x in (50, 59)]; lamp(54, 4.0, -6.4, 1.7, 0xffb890)
    blood(z, 'drag', 50.4, -22, 3.6, 1.2, H); blood(z, 'pool1', 57.6, -14.2, 2, 2); put(z, p.body(), 53.8, -24.8, 1.3); picture(z, 'graf1', 54, 1.9, -26.88, 5.4, 1.4, 0, 0, 'decal'); spawn(54, -36.5); spawn(67.5, -20)

# ================================================= church =================================================
def church():
    z = 'church'; h = 7.4; o = dict(out='rock', inn='plaster', oc=0xd0ccc0, ic=0xc8bea4, base=0x9a968c)
    wall(z, 'x', -44, -9, 9, 0, h, ways=[(0, 2.6, 'door')], side=1, **o); wall(z, 'x', -68, -9, 9, 0, h, side=-1, **o)
    for x, s in ((-9, -1), (9, 1)): wall(z, 'z', x, -68, -44, 0, h, ways=[(-62.6, 1.7, 'door')], side=s, **o)
    k = zone(z)
    for x, s in ((-9, -1), (9, 1)):
        for i, zz in enumerate((-65.6, -59.4, -56.2, -53, -49.8, -46.8)):
            y = 4.7
            for off, r in ((s * 0.17, H if s > 0 else W), (-s * 0.17, W if s > 0 else H)): picture(z, f'stained{i % 2 + 1}', x + off, y, zz, 1.1, 2.9, r, 0, 'glowsign')
            [k.box('rock', 0xe0dcd0, x + s * 0.18, y - 1.62, zz, 0.12, 0.14, 1.5), k.box('rock', 0xe0dcd0, x + s * 0.18, y + 1.46, zz, 0.12, 0.16, 1.5)]
    floor(z, 'pavers', 0xe8e0d0, -9, -68, 9, -44); ceiling(z, 'planks', 0xb8a890, -9, -68, 9, -44, h) if False else None
    gable(z, -9, -68, 9, -44, h, 5.4, 'z', wallmat='rock', wc=0xd0ccc0, inner='planks', ic=0xb8a890); block(-9, -68, 9, -44, h + 0.4, h + 0.1)
    for zz in range(-65, -44, 4): [k.box('wood', 0x4a3422, 0, h, zz, 18, 0.3, 0.25), k.box('wood', 0x4a3422, 0, h + 0.3, zz, 0.25, 4.6, 0.25)]; [k.box('rock', 0xc8c4b8, s * 9.35, 0, zz + 0.4, 0.6, 5.6, 0.7) for s in (-1, 1)]; [block(s * 9.35 - 0.3, zz + 0.05, s * 9.35 + 0.3, zz + 0.75, 5.6) for s in (-1, 1)]
    room(z, -9, -68, 9, -44, 0, h + 5.4, 0.34)
    k.box('pavers', 0xe0d8c8, 0, 0, -65.4, 9, 0.22, 4.6); block(-4.5, -67.7, 4.5, -63.1, 0.22); put(z, p.altar(), 0, -65.6, S_, 0.22); put(z, p.cross(3.4), 0, -67.7, S_, 1.6, False); put(z, p.pulpit(), -3.7, -63.9, 0.4, 0.22); [put(z, p.candles(), x, -64.4, 0, 0.22) for x in (-2.2, 2.2)]; put(z, p.coffin(), 3.6, -64.6, 0.35, 0.22)
    floor(z, 'cloth', 0x6a1c20, -1.1, -63.1, 1.1, -44.5, 0.045)
    for i in range(6): [put(z, p.pew(4.6), s * 4.1, -60.6 + i * 1.7 + (0.25 if (i, s) == (2, 1) else 0), N + (0.18 if (i, s) == (2, 1) else 0)) for s in (-1, 1)]
    put(z, p.confessional(), 7.9 + 0.35, -59.6, W)
    f = 3.5; deck(z, 'planks', 0xffffff, 'planks', 0xb8a890, -8.85, -50, 8.85, -44.15, f, 0.3); [stairs(z, 'z', -56.6, -50, min(s * 8.8, s * 7.25), max(s * 8.8, s * 7.25), 0, f, 1, rail=(1, 0) if s > 0 else (0, 1)) for s in (-1, 1)]; railing(z, -7.2, -49.95, 7.2, -49.95, f)
    [k.box('wood', 0x4a3422, x, 0, -49.7, 0.3, f - 0.3, 0.3) or block(x - 0.15, -49.85, x + 0.15, -49.55, f - 0.3) for x in (-5.2, -2.2, 2.2, 5.2)]
    put(z, p.organ(), 0, -44.85, N, f); [put(z, p.pew(3.0), s * 5, -46.4, N, f) for s in (-1, 1)]
    # the front: a rose window over the door, tall windows beside it, a stone arch
    for zz, r in ((-43.83, 0), (-44.17, PI)):
        for x in (-5.8, 5.8): picture(z, 'stained1' if x < 0 else 'stained2', x, 4.7 if r == 0 else 5.4, zz, 1.3, 3.2 if r == 0 else 1.6, r, 0, 'glowsign')
    for x in (-5.8, 5.8): k.box('rock', 0xe0dcd0, x, 3.0, -43.8, 1.7, 0.14, 0.14); k.box('rock', 0xe0dcd0, x, 6.3, -43.8, 1.7, 0.18, 0.16); [k.box('rock', 0xe0dcd0, x + s * 0.74, 3.1, -43.8, 0.16, 3.2, 0.12) for s in (-1, 1)]
    for i in range(12): a = i / 12 * 2 * PI; k.prism('glow', (0x3a5a9a, 0x8a2a2a, 0xb08a2a, 0x2a6a4a)[i % 4], [(0.35 * math.cos(a + 0.05), 0.35 * math.sin(a + 0.05)), (1.3 * math.cos(a + 0.03), 1.3 * math.sin(a + 0.03)), (1.3 * math.cos(a + 0.49), 1.3 * math.sin(a + 0.49)), (0.35 * math.cos(a + 0.47), 0.35 * math.sin(a + 0.47))], 0.04, x=0, y=5.4, z=-42.86); k.box('rock', 0xe0dcd0, 1.44 * math.cos(a), 5.4 + 1.44 * math.sin(a) - 0.14, -42.86, 0.42, 0.28, 0.16)
    k.cyl('glow', 0xc8b070, 0, 5.4, -42.86, 0.3, 0.05, axis='z', n=16); [k.box('rock', 0xe0dcd0, s * 1.6, 0, -43.75, 0.4, 2.75, 0.3) for s in (-1, 1)]; k.prism('rock', 0xe0dcd0, [(-1.9, 2.75), (1.9, 2.75), (0, 3.7)], 0.3, x=0, y=0, z=-43.75); [block(s * 1.6 - 0.2, -43.9, s * 1.6 + 0.2, -43.6, 2.75) for s in (-1, 1)]
    k.box('rock', 0xd0ccc0, 0, 3.9, -43.4, 5.4, 3.5, 1.0) ; block(-2.7, -43.9, 2.7, -42.9, 7.4, 3.9)
    # tower over the door, with the bell
    k.box('rock', 0xd0ccc0, 0, h, -45.6, 5.4, 6.4, 5.4); [k.box('rock', 0xd0ccc0, sx * 2.35, h + 6.4, -45.6 + sz * 2.35, 0.7, 3.0, 0.7) for sx in (-1, 1) for sz in (-1, 1)]; k.box('rock', 0xe0dcd0, 0, h + 9.4, -45.6, 5.9, 0.35, 5.9); k.lathe('rooftile', 0xffffff, 0, h + 9.75, -45.6, [(3.9, 0), (0.05, 7.5)], 4, False); put(z, p.bell(), 0, -45.6, 0, h + 7.4, False); k.box('metal', 0xb08a3a, 0, h + 17.1, -45.6, 0.12, 1.7, 0.12); k.box('metal', 0xb08a3a, 0, h + 18.1, -45.6, 0.9, 0.12, 0.12)
    k.tube('cloth', 0xc8b890, [(-3.4, 3.2, -45.1), (-3.38, 1.0, -45.1)], 0.02, 5) ; k.tube('cloth', 0xc8b890, [(-3.4, h, -45.1), (-3.4, 3.2, -45.1)], 0.02, 5); k.cyl('cloth', 0x8a2a22, -3.38, 0.95, -45.1, 0.035, 0.35, n=8)
    lamp(0, 5.2, -57, 1.8, 0xffc080, 1); lamp(0, 2.4, -65, 1.5, 0xffb060); lamp(0, 2.4, -47, 0.9); lamp(0, f + 2.6, -46.5, 1.0); [put(z, p.bulb(1.6), x, -57, 0, h, False) for x in (-4, 4)]; blood(z, 'pool2', 0, -62.4, 2.4, 2.4, 0, 0.06); blood(z, 'drag', 0.2, -59, 5, 1.2, H, 0.06); put(z, p.body(), -7.9, -58.4, 0.1)
    picture(z, 'graf2', 5.2, 2.1, -67.82, 3.6, 1.0, 0, 0, 'decal'); spawn(-12, -60); spawn(0, -66.4 + 4.6); spawn(12, -54)

# ================================================= clinic =================================================
def clinic():
    z = 'clinic'; h = 3.2; o = dict(out='plaster', inn='plaster', oc=0xd8d8cc, ic=0xc0d0c8, base=0x5a8a86)
    wall(z, 'x', 8, -38, -20, 0, h, ways=[(-35, 2.4, 'win'), (-29, 2.4, 'door'), (-23, 2.4, 'win')], side=-1, **o); wall(z, 'x', 28, -38, -20, 0, h, ways=[(-29, 1.7, 'door'), (-34.5, 1.8, 'win')], side=1, **o)
    wall(z, 'z', -38, 8, 28, 0, h, ways=[(18, 1.6, 'win'), (23, 1.6, 'win'), (11.4, 1.6, 'door')], side=-1, **o); wall(z, 'z', -20, 8, 28, 0, h, ways=[(26, 1.6, 'door'), (12, 1.6, 'win')], side=1, **o)
    i = dict(oc=0xc0d0c8, ic=0xc0d0c8, t=0.18); wall(z, 'x', 14.6, -37.85, -20.15, 0, h, 'plaster', 'plaster', [(-36, 1.6, 'arch'), (-29, 2.4, 'arch'), (-22, 1.6, 'arch')], -1, **i)
    wall(z, 'z', -30.9, 14.7, 27.85, 0, h, 'plaster', 'plaster', [(24.6, 1.8, 'arch')], 1, **i); wall(z, 'z', -27.1, 14.7, 27.85, 0, h, 'tiles', 'plaster', [(18.4, 1.7, 'arch'), (24.6, 1.6, 'arch')], -1, oc=0xc0d0c8, ic=0xffffff, t=0.18); wall(z, 'x', 21.4, -27, -20.15, 0, h, 'tiles', 'plaster', [], -1, oc=0xffffff, ic=0xc0d0c8, t=0.18)
    floor(z, 'tiles', 0xd8e0d8, -38, 8, -20, 28); lid(z, -38, 8, -20, 28, h, ic=0xd8dcd4, pm='plaster', pc=0xd8d8cc); room(z, -38, 8, -20, 14.6, 0, h, 0.45); room(z, -38, 14.6, -20, 28, 0, h, 0.34)
    put(z, p.frontdesk(3.4, 0xc8d0c8, 0x5a8a86), -33.6, 12.3, N); put(z, p.crt(), -34.2, 12.2, S_, 1.08); put(z, p.chair(0x4a5658, 0x3a5a60), -33.4, 13.3, N); put(z, p.waitseats(4), -23.4, 13.9, N); put(z, p.waitseats(3), -20.7, 10.6 - 0.0, W); put(z, p.plant(), -20.8, 13.7); put(z, p.vending(0x2a5a7a), -25.8, 8.7, S_) ; put(z, p.files(0x9aa49c), -37.5, 14.1, N) if False else None
    picture(z, 'office', -33.6, 2.6, 14.48, 1.5, 0.48, N); picture(z, 'eyechart', -26.4, 1.75, 14.48, 0.7, 1.05, N); k = zone(z)
    for n, zz in enumerate((16.4, 19.2, 22.0)): put(z, p.gurney(n == 1), -36.7, zz, H); put(z, p.drip(), -37.5, zz + 0.75); put(z, p.monitor(), -37.45, zz - 0.8, E); put(z, p.curtain(2.0), -36.7, zz + 1.4, 0)
    put(z, p.gurney(True), -32.0, 16.6, 0.0); put(z, p.medcabinet(1.2), -31.25, 20.2, W); put(z, p.sink(), -37.4, 26.2, E); put(z, p.wheelchair(), -32.4, 22.0, 2.4); put(z, p.gurney(), -30.2 + 0.0, 21.2, 0.0)
    put(z, p.optable(), -23.5, 18.0, H); put(z, p.oplamp(), -23.6, 18.0, 0, h, False); put(z, p.trolley(), -21.7, 19.6, 0.3); put(z, p.monitor(), -21.2, 17.3, W); put(z, p.drip(), -22.2, 16.8); put(z, p.medcabinet(1.6), -24.2, 21.0, N); put(z, p.sink(), -20.6, 15.6, W); put(z, p.lightbox(), -26.0, 1 and 14.76, S_, 1.75, False) ; lamp(-23.5, 2.2, 18, 1.5, 0xf4f8f0, 1)
    [put(z, p.medcabinet(1.4), x, 21.8, S_) for x in (-25.6, -24.1, -22.6)]; put(z, p.shelf(1.5, 2.0, 0.4, 0xb8bcb8, 'meds', 5), -26.6 , 27.4 - 0.0, N) if False else None; put(z, p.frontdesk(2.4, 0xc8d0c8, 0x5a8a86), -23.8, 24.6, S_); put(z, p.cartons(), -26.2, 27.3); put(z, p.shelf(1.6, 2.0, 0.4, 0xb8bcb8, 'meds', 5), -22.6, 27.55, N)
    picture(z, 'surgery', -27.21, 2.75, 18.4, 1.7, 0.42, W); picture(z, 'pharmacy', -27.21, 2.75, 24.6, 1.6, 0.4, W); k.box('paint', 0xe8ece8, -29, 3.4, 7.75, 6.0, 1.05, 0.16, 0.02); picture(z, 'clinic', -29, 3.92, 7.66, 5.7, 0.9, N)
    for x, zz in ((-34, 10.6), (-24, 10.6), (-29, 18), (-29, 25), (-34.6, 18), (-34.6, 24.6), (-23.6, 24.6)): put(z, p.striplight(), x, zz, 0, h, False); lamp(x, 2.8, zz, 0.8, 0xdcf0ec)
    lamp(-29, 3.0, 6.7, 1.5, 0xd0f0f0); blood(z, 'pool1', -23.4, 19.2, 2.0, 2.0); blood(z, 'drag', -29, 22, 5, 1.3, H); blood(z, 'spray', -33.4, 18, 1.8, 1.4); picture(z, 'hand', -31.0, 1.4, 22.6, 0.4, 0.44, W, 0, 'decal'); put(z, p.body(), -33.6, 25.6, 0.9); spawn(-40.5, 21); spawn(-29, 30.4)

# ================================================= school =================================================
def school():
    z = 'school'; h = 3.5; g = 6.0; o = dict(out='brick', inn='plaster', oc=0xf0d8c0, ic=0xd8d0a8, base=0xb8b4a8); gy = dict(out='brick', inn='brick2', oc=0xf0d8c0, ic=0xe8dcc0, base=0xb8b4a8)
    wall(z, 'x', 8, -64, -43, 0, h, ways=[(-60, 3.4, 'win'), (-53.5, 2.4, 'door'), (-47, 3.4, 'win')], side=-1, **o); wall(z, 'z', -64, 8, 24, 0, h, ways=[(12, 2.4, 'win'), (20, 2.4, 'win')], side=-1, **o); wall(z, 'z', -43, 8, 24, 0, h, ways=[(12, 2.4, 'win'), (21.6, 1.6, 'door')], side=1, **o)
    wall(z, 'x', 24, -64, -43, 0, g, 'brick2', 'plaster', [(-53.5, 2.4, 'arch'), (-61, 1.6, 'arch')], 1, 0xe8dcc0, 0xd8d0a8, 0.3); wall(z, 'x', 40, -64, -43, 0, g, ways=[(-53.5, 2.4, 'door')], side=1, **gy); wall(z, 'z', -64, 24, 40, 0, g, ways=[(33, 1.7, 'door')], side=-1, **gy); wall(z, 'z', -43, 24, 40, 0, g, ways=[(33, 1.7, 'door')], side=1, **gy)
    i = dict(oc=0xd8d0a8, ic=0xd8d0a8, t=0.18); wall(z, 'z', -55.6, 8.15, 23.85, 0, h, 'plaster', 'plaster', [(14.4, 1.6, 'arch'), (18, 1.6, 'arch')], 1, **i); wall(z, 'z', -51.4, 8.15, 23.85, 0, h, 'plaster', 'plaster', [(14.4, 1.6, 'arch'), (21, 1.6, 'arch')], -1, **i)
    wall(z, 'x', 16, -63.85, -55.6, 0, h, 'plaster', 'plaster', [(-62.4, 1.6, 'arch')], 1, **i); wall(z, 'x', 16, -51.4, -43.15, 0, h, 'plaster', 'plaster', [(-44.6, 1.6, 'arch')], 1, **i)
    floor(z, 'tiles', 0xc8c0a0, -64, 8, -43, 24); floor(z, 'planks', 0xffe0b0, -64, 24, -43, 40); lid(z, -64, 8, -43, 23.85, h, ic=0xd8d4c4); lid(z, -64, 24, -43, 40, g, inner='planks', ic=0xc8b898, parapet=0.6); room(z, -64, 8, -43, 24, 0, h, 0.42); room(z, -64, 24, -43, 40, 0, g, 0.3)
    [put(z, p.lockers(5, c), x, zz, r) for c, x, zz, r in ((0x5a6e7a, -55.25, 10.4, E), (0x5a6e7a, -55.25, 12.3, E), (0x7a5a4a, -51.75, 10.4, W), (0x7a5a4a, -51.75, 12.3, W), (0x5a6e7a, -55.25, 20.6, E), (0x5a6e7a, -55.25, 22.5, E), (0x7a5a4a, -51.75, 17.6, W))]; put(z, p.trophies(), -57.6, 23.5, N) if False else None
    for (cx, bz, face) in ((-59.7, 8.0, 1), (-47.3, 8.0, 1)):                    # two classrooms, both facing the board on the partition
        picture(z, 'chalk', cx, 1.85, 15.88, 3.4, 1.4, N); zone(z).box('wood', 0x7a5a38, cx, 1.08, 15.86, 3.4, 0.05, 0.12); put(z, p.desk(False, 0x8a6a42), cx + 0.6, 14.3, N)
        for a in range(3):
            for b_ in range(2): put(z, p.pupildesk(), cx - 1.9 + a * 1.9, 12.2 - b_ * 1.9, 0 + R.uniform(-0.12, 0.12) + 0.0)
        put(z, p.globe(), cx + 0.1, 14.3, 0, 0.75)
    picture(z, 'world', -63.83, 2.0, 14.5, 2.2, 1.3, E); picture(z, 'world', -43.17, 2.0, 14.6, 1.9, 1.15, W); put(z, p.shelf(1.6, 1.9), -63.6, 9.4, E); put(z, p.shelf(1.6, 1.9), -43.4, 9.3, W)
    # library
    for zz in (18.4, 20.6): put(z, p.shelf(3.0, 1.9, 0.34), -60.6, zz + 0.18, S_); put(z, p.shelf(3.0, 1.9, 0.34), -60.6, zz - 0.18, N)
    put(z, p.shelf(3.2, 2.1), -63.65, 20, E); put(z, p.table(1.6, 0.9), -57.6, 21.8, 0.1); [put(z, p.chair(), x, zz, r) for x, zz, r in ((-57.9, 20.95, 0.1), (-57.2, 22.7, N))]
    # staff room
    put(z, p.desk(), -47.6, 18.4, 0); put(z, p.chair(0x3a3c40, 0x2a2c30), -47.4, 17.5, 0.2); put(z, p.files(), -49.4, 16.45, S_); put(z, p.files(), -48.9, 16.45, S_); put(z, p.sofa(0x4a5a5a, 1.8), -47.8, 23.3, N); put(z, p.cabinet(1.2), -44.4, 23.45, N) ; put(z, p.coffee(), -44.4, 23.45, N, 0.9); picture(z, 'notice', -51.27, 1.8, 18.6, 1.8, 1.35, E)
    # gym: the shelter that failed
    put(z, p.hoop(), -63.35, 32 - 3.0 + 0.6, E, 0, False) ; put(z, p.hoop(), -43.65, 29.6, W, 0, False); [put(z, p.bleachers(6.0), x, 38.2, N) for x in (-59.8, -47.2)]
    k = zone(z); [k.box('paint', 0xe8e0d0, *a) for a in ((-53.5, 0.034, 30, 0.08, 0.004, 11.6), (-53.5, 0.034, 24.7, 19.4, 0.004, 0.08), (-53.5, 0.034, 35.8, 19.4, 0.004, 0.08))]; k.lathe('paint', 0xa83226, -53.5, 0.036, 30.2, [(1.8, 0), (1.72, 0.002)], 28, False)
    for n, (x, zz, r) in enumerate(((-60.6, 27.2, 0), (-58.4, 27.2, 0), (-49.2, 27.2, 0), (-46.9, 27.4, 0.2), (-60.4, 32.4, 0.1), (-47.6, 32.0, 0))): put(z, p.bed(0.85, (0x5a6a4a, 0x6a6458, 0x4a5a6a)[n % 3], 0x4a4e50), x, zz, r)
    put(z, p.table(2.0, 0.8), -56.6, 34.4 - 0.0, 0); put(z, p.cartons(), -51.2, 34.6); put(z, p.ball(), -50.6, 30.6, 0, 0.03, False); put(z, p.pallet(2), -45, 36.0); put(z, p.crate(), -61.8, 35.2, 0.2) ; picture(z, 'gym', -53.5, 3.0, 23.83, 2.0, 0.5, N); picture(z, 'graf1', -53.5, 3.9, 24.17, 6.0, 1.5, 0, 0, 'decal'); picture(z, 'run', -57.6, 1.6, 24.17, 1.8, 1.3, 0, 0, 'decal')
    k.box('paint', 0x243c22, -53.5, 3.55, 7.75, 7.2, 1.0, 0.16, 0.02); picture(z, 'school', -53.5, 4.05, 7.66, 6.8, 0.9, N)
    for x, zz in ((-53.5, 11), (-53.5, 20), (-59.8, 12), (-47.3, 12), (-59.8, 20), (-47.3, 20)): put(z, p.striplight(), x, zz, 0, h, False); lamp(x, 3.1, zz, 0.8, 0xf0ecd8)
    for x in (-59, -48): [put(z, p.bulb(1.0), x, zz, 0, g, False) or lamp(x, 4.6, zz, 1.1) for zz in (29, 35)]
    lamp(-53.5, 3.0, 6.7, 1.5); blood(z, 'pool2', -53.5, 30, 3, 3); blood(z, 'drag', -55.5, 31.4, 5, 1.4, 0.5); blood(z, 'spray', -48.4, 29.6, 2.2, 1.7, 2); [put(z, p.body(), *a) for a in ((-51.6, 28.4, 0.4), (-55.8, 37.4, 1.7), (-59.4, 30.0, 2.6))]; blood(z, 'drag', -53.6, 16, 6, 1.4, H); spawn(-66.8, 30); spawn(-53.5, 41.8); spawn(-41, 36)

# ================================================= garage and petrol =================================================
def garage():
    z = 'garage'; h = 4.2; o = dict(out='brick2', inn='concrete', oc=0xd8c8a8, ic=0xffffff, base=0x8a8a88)
    wall(z, 'x', 20, 20, 37, 0, h, ways=[(23.6, 3.7, 'gar'), (28.6, 3.7, 'gar'), (34.4, 1.7, 'door')], side=-1, **o); wall(z, 'x', 36, 20, 37, 0, h, ways=[(26, 1.6, 'door'), (30, 1.6, 'win')], side=1, **o); wall(z, 'z', 20, 20, 36, 0, h, ways=[(32.4, 1.5, 'win')], side=-1, **o); wall(z, 'z', 37, 20, 36, 0, h, ways=[(33.4, 1.6, 'door'), (24, 1.8, 'win')], side=1, **o)
    wall(z, 'z', 31.6, 20.15, 35.85, 0, h, 'plaster', 'concrete', [(27.6, 1.6, 'arch'), (33.4, 1.6, 'arch')], 1, 0xc8c0a8, 0xffffff, 0.18); floor(z, 'concrete', 0xffffff, 20, 20, 31.6, 36); floor(z, 'tiles', 0xb8b0a0, 31.6, 20, 37, 36); lid(z, 20, 20, 37, 36, h, inner='concrete', ic=0xffffff, pm='brick2', pc=0xd8c8a8); room(z, 20, 20, 37, 36, 0, h, 0.36)
    put(z, p.carlift(), 23.6, 26.2); T['things'].append(['lifted', 23.6, 26.2, H, 0x5a2a24]); put(z, p.toolchest(), 20.55, 29.6, E); put(z, p.workbench(2.8), 22.4, 35.45, N); put(z, p.workbench(2.0), 29.4, 35.45, N) ; put(z, p.hoist(), 28.8, 31.6, 0.5); [put(z, p.tyres(n), x, zz) for n, x, zz in ((4, 20.6, 21.0), (3, 20.7, 22.2 - 0.4 + 0.2), (4, 31.0, 30.4), (2, 31.0, 31.2))]; [put(z, p.drum(c), x, zz) for c, x, zz in ((0x2f5a7a, 20.55, 33.8), (0x8a2a20, 20.55, 31.0), (0x2f5a7a, 31.1, 22.0))]; put(z, p.crate(0.7), 30.9, 25.0, 0.2)
    put(z, p.frontdesk(2.6, 0x7a5a3c), 34.6, 29.8, N); put(z, p.register(), 34.2, 29.8, N, 1.08); put(z, p.vending(), 36.45, 27.4, W); put(z, p.gondola(2, 'cans', 'boxes'), 34.2, 25.2, 0); put(z, p.shelf(2.4, 1.9, 0.4, 0x7a7e80, 'cans', 4), 34.4, 35.55, N); put(z, p.waitseats(3, 0x7a3a2a), 32.0, 23.4, E); picture(z, 'poster2', 31.71, 1.9, 25.4, 0.9, 1.3, E)
    # blood under the lift, forecourt with its canopy
    k = zone(z); k.box('paint', 0xc89a2a, 28.5, 4.3, 19.75, 7.0, 1.3, 0.2, 0.02); picture(z, 'garage', 28.5, 4.95, 19.63, 6.4, 1.15, N)
    c = 'forecourt'; q = zone(c); q.box('paint', 0xd8d2c2, 28.5, 4.3, 12.6, 14.5, 0.55, 8.4, 0.05); [q.box('paint', 0xa83226, 28.5, 4.45, zz, 14.54, 0.22, 0.03) for zz in (8.39, 16.81)]; [q.box('glow', 0xf3f0dc, x, 4.28, 12.6, 1.6, 0.03, 0.6) for x in (24.5, 32.5)]; block(21.25, 8.4, 35.75, 16.8, 4.85, 4.3)
    for x in (23.4, 33.6):
        q.box('metal', 0xb8b4a8, x, 0, 12.6, 0.35, 4.3, 0.35, 0.02); block(x - 0.18, 12.42, x + 0.18, 12.78, 4.3); put(c, p.pump(), x + 1.3 * (1 if x < 28 else -1), 12.6, H)
    q.cyl('metal', 0x8a8f94, 19.0, 0, 9.4, 0.09, 6.2, n=8); block(18.9, 9.3, 19.1, 9.5, 6.2); [picture(c, 'gas', 19.0, 5.3, 9.4 + s * 0.12, 1.7, 2.2, 0 if s > 0 else PI) for s in (-1, 1)]; q.box('metal', 0x8a8f94, 19.0, 4.15, 9.4, 1.8, 2.3, 0.2, 0.02)
    lamp(24.5, 4.1, 12.6, 1.6, 0xf0ecd8, 1); lamp(32.5, 4.1, 12.6, 1.6, 0xf0ecd8); lamp(26, 3.8, 24, 1.1); lamp(26, 3.8, 32, 1.1); lamp(34.4, 3.8, 24, 1.0, 0xf0ecd8); lamp(34.4, 3.8, 32, 1.0, 0xf0ecd8); [put(z, p.striplight(), x, zz, H, h, False) for x, zz in ((26, 24), (26, 32), (34.4, 24), (34.4, 32))]; blood(z, 'pool1', 26.6, 28.4, 2.2, 2.2); blood(c, 'pool2', 28.6, 14.8, 2.4, 2.4, 0, 0.03); put(z, p.body(), 29, 27.4, 1.0); put(c, p.body(), 28.8, 9.6, 2.0); spawn(23, 41.5); spawn(39.4, 21)

# ================================================= motel =================================================
def motel():
    z = 'motel'; h = 2.85; f = 3.1; X = (43, 48, 53, 58, 63); a, b = 20.5, 30; o = dict(out='plaster', inn='plaster', oc=0xd8b890, t=0.25)
    for lv, y in ((0, 0), (1, f)):
        top = y + (h if lv == 0 else 2.7); wc = 0xc8c0a8
        wall(z, 'x', a, 43, 63, y, top, ways=[q for i in range(4) for q in ((X[i] + 1.3, 1.5, 'door'), (X[i] + 3.55, 1.7, 'win'))], side=-1, ic=wc, **o); wall(z, 'x', b, 43, 63, y, top, ways=[(45.5, 1.5, 'door'), (60.5, 1.5, 'door')] if lv == 0 else [(50.5, 1.2, 'win'), (55.5, 1.2, 'win')], side=1, ic=wc, **o)
        wall(z, 'z', 43, a, b, y, top, side=-1, ic=wc, **o); wall(z, 'z', 63, a, b, y, top, side=1, ic=wc, **o)
        for i, x in enumerate(X[1:4]): wall(z, 'z', x, a + 0.12, b - 0.12, y, top, 'plaster', 'plaster', [(28.4, 1.5, 'arch')], 1, (0xa8b8b0, 0xc0a890, 0xa8b0c0)[i], (0xc8c0a8, 0xa8b8b0, 0xc0a890)[i], 0.16)
        room(z, 43, a, 63, b, y - 0.1 * lv, f - 0.12 if lv == 0 else top, 0.36)
        for i in range(4):
            x0 = X[i]; lamp(x0 + 2.5, y + 2.3, 25, 1.0); put(z, p.bulb(0.35), x0 + 2.5, 25, 0, top, False)
            if lv == 0 and i == 0: continue
            put(z, p.bed(1.4, (0x8a4a3a, 0x3a6a6a, 0x7a6a3a, 0x5a4a6a)[(i + lv) % 4]), x0 + 3.7, 24.2, W + 0.0 if False else W, y); put(z, p.nightstand(), x0 + 4.6, 25.6, W, y); put(z, p.tv(), x0 + 0.55, 24.4, E, y); put(z, p.rug(1.8, 1.2, 0x5a4a3a), x0 + 2.0, 24.4, 0, y + 0.03, False)
            if i % 2: put(z, p.dresser(1.0), x0 + 0.45, 26.0, E, y)
            else: put(z, p.armchair(0x5a5a3a), x0 + 4.3, 22.0, W, y)
    floor(z, 'cloth', 0x5a5444, 43, a, 63, b); deck(z, 'cloth', 0x5a5444, 'plaster', 0xcfc8b8, 43.1, a + 0.1, 62.9, b - 0.1, f); k = zone(z); [k.box('wood', 0xb9b2a0, 53, h, zz, 20.3, 0.27, 0.3) for zz in (a, b)]; [k.box('wood', 0xb9b2a0, x, h, 25.25, 0.3, 0.27, 9.5) for x in (43, 63)]
    lid(z, 43, a, 63, b, f + 2.7, parapet=0.4, pm='plaster', pc=0xd8b890); floor(z, 'concrete', 0xffffff, 41, 18, 65, a, 0.03)
    # walkway with stairs at both ends
    deck(z, 'planks', 0xffffff, 'planks', 0xffffff, 41.1, 18, 64.9, a + 0.1, f); railing(z, 42.85, 18.05, 63.15, 18.05, f, 0x3a6a6a, mat='metal'); railing(z, 41.15, 18.1, 41.15, a - 0.15, f, 0x3a6a6a, mat='metal'); railing(z, 64.85, 18.1, 64.85, a - 0.15, f, 0x3a6a6a, mat='metal'); railing(z, 41.15, a - 0.15, 42.9, a - 0.15, f, 0x3a6a6a, mat='metal'); railing(z, 63.1, a - 0.15, 64.85, a - 0.15, f, 0x3a6a6a, mat='metal')
    [stairs(z, 'z', 11.6, 18, x, x + 1.6, 0, f, 1, 'concrete', 0xffffff, side='concrete', sc=0xc8c4b8) for x in (41.15, 63.25)]; [k.box('metal', 0x3a6a6a, x, 0, 18.15, 0.12, f - 0.25, 0.12) or block(x - 0.08, 18.07, x + 0.08, 18.23, f - 0.25) for x in (45.5, 50.5, 55.5, 60.5)]
    k.box('plaster', 0xd8b890, 53, f + 2.7, 19.2, 24, 0.2, 2.6); block(41, 17.9, 65, 20.5, f + 2.9, f + 2.7); [k.box('metal', 0x3a6a6a, x, f, 18.05, 0.1, 2.7, 0.1) for x in (41.2, 47, 53, 59, 64.8)]; [block(x - 0.05, 18, x + 0.05, 18.1, f + 2.7, f) for x in (47, 53, 59)]
    # office
    put(z, p.frontdesk(2.4), 45.8, 25.4, N); put(z, p.register(), 45.4, 25.4, N, 1.08); put(z, p.shelf(1.0, 1.9), 47.7, 24.0, W); put(z, p.waitseats(2, 0x8a5a2a), 43.5, 23.4, E); put(z, p.plant(), 47.4, 21.1); picture(z, 'office', 45.8, 2.3, 29.86, 1.3, 0.42, N); put(z, p.files(), 43.5, 28.8, E)
    put(z, p.vending(0x2a5a7a), 47.0 + 1.2, 20.0 - 0.0, N) if False else None; put(z, p.vending(), 52.2, 20.0 , N) ; put(z, p.bench(), 57.4 + 0.4, 20.1, N) if False else None
    k.cyl('metal', 0x3a4a4e, 39.6, 0, 9.6, 0.14, 6.0, n=10); block(39.46, 9.46, 39.74, 9.74, 6); k.box('paint', 0x1a2640, 39.6, 5.2, 9.6, 5.0, 1.8, 0.35, 0.04); [picture(z, 'motel', 39.6, 6.1, 9.6 + s * 0.19, 4.7, 1.55, 0 if s > 0 else PI) for s in (-1, 1)]; lamp(39.6, 4.6, 9.0, 1.4, 0xff9a60)
    [lamp(x, y + 2.4, 19.2, 0.8, 0xffc090) for x in (46, 53, 60) for y in (0, f)]; blood(z, 'pool1', 55.6, 27.4, 1.9, 1.9, 0, 0.045); blood(z, 'pool2', 50.4, 26.8, 1.8, 1.8, 0, f + 0.045); blood(z, 'drag', 58, 19.2, 4, 1.1, 0, f + 0.045); put(z, p.body(), 56.4, 28.8 - 0.4, 1.4) ; picture(z, 'graf4', 53, 1.7, 30.14, 4.6, 1.2, 0, 0, 'decal'); spawn(53, 33); spawn(67, 27)

# ================================================= barn and fields =================================================
def barn():
    z = 'barn'; h = 5.6; o = dict(out='siding', inn='planks', oc=0x9a3a2a, ic=0xffffff, t=0.25, frame=0xd8d2c2)
    wall(z, 'x', 50, -10, 10, 0, h, ways=[(0, 4.2, 'barn'), (-7, 1.2, 'win'), (7, 1.2, 'win')], side=-1, **o); wall(z, 'x', 70, -10, 10, 0, h, ways=[(0, 4.2, 'barn')], side=1, **o)
    for x, s in ((-10, -1), (10, 1)): wall(z, 'z', x, 50, 70, 0, h, ways=[(63, 2.0, 'arch'), (55, 1.2, 'win')], side=s, **o)
    gable(z, -10, 50, 10, 70, h, 4.2, 'z', 'rust', 0xffffff, 'siding', 0x9a3a2a, inner='planks'); block(-10, 50, 10, 70, h + 0.5, h + 0.2); floor(z, 'earth', 0xd8b890, -10, 50, 10, 70, 0.03); room(z, -10, 50, 10, 70, 0, h + 4.2, 0.36); k = zone(z)
    for zz in (54, 58, 62, 66): k.box('wood', 0x5e4428, 0, h, zz, 20, 0.28, 0.24)
    f = 3.3
    for s in (-1, 1):
        x0, x1 = sorted((s * 9.85, s * 4.6)); deck(z, 'planks', 0xffffff, 'planks', 0xffffff, x0, 58.8, x1, 69.85, f); e = sorted((s * 9.8, s * 8.2)); stairs(z, 'z', 52.2, 58.8, *e, 0, f, 1, rail=(1, 0) if s > 0 else (0, 1)); railing(z, s * 4.65, 58.85, s * 4.65, 67.0, f, 0x5e4428); railing(z, s * 4.65, 58.85, s * 8.15, 58.85, f, 0x5e4428)
        for zz in (59.0, 62.4, 66.8): k.box('wood', 0x5e4428, s * 4.75, 0, zz, 0.24, f - 0.25, 0.24); block(s * 4.75 - 0.12, zz - 0.12, s * 4.75 + 0.12, zz + 0.12, f - 0.25)
        put(z, p.stall(4.6), s * 7.4, 65.2, 0); put(z, p.stall(4.6), s * 7.4, 60.0, 0) if s < 0 else None; put(z, p.trough(), s * 9.4, 67.6, H)
    deck(z, 'planks', 0xffffff, 'planks', 0xffffff, -4.6, 67.0, 4.6, 69.85, f); railing(z, -4.6, 67.05, 4.6, 67.05, f, 0x5e4428)
    [put(z, p.bale(), x, zz, r, y) for x, zz, r, y in ((-8.9, 60.6, 0, f), (-8.9, 61.2, 0.05, f), (-8.8, 60.9, 0.1, f + 0.48), (8.9, 61.0, 0, f), (8.8, 66.4, H, f), (8.3, 66.4, H, f), (-6.6, 69.2, 0, f), (3.2, 58.6, 0.4, 0), (-3.4, 55.8, 1.2, 0), (7.6, 68.6, 0, 0), (7.6, 68.0, 0, 0))]; put(z, p.bale(True), 6.6, 55.0 , 0.5); put(z, p.sacks(), -6.0, 51.0, 0.2); put(z, p.pitchfork(), 3.3, 50.5, N, 0); put(z, p.drum(0x4a4e30), 4.0, 51.2) ; put(z, p.workbench(2.0), 7.0, 50.65, S_) if False else None; put(z, p.crate(), -4.0, 51.0, 0.3)
    put(z, p.lumber(), 5.6, 60.4 + 0.9, 0) if False else None
    [put(z, p.bulb(1.2), 0, zz, 0, h, False) or lamp(0, 4.2, zz, 1.4, real=int(zz == 60)) for zz in (54, 60, 66)]; [lamp(s * 7.2, 2.6, 63, 0.8) for s in (-1, 1)]; blood(z, 'pool2', 1.6, 62, 2.6, 2.6); blood(z, 'drag', 0, 65, 5, 1.4, H); put(z, p.body(), -7.6, 67.0, 0.2); spawn(-13, 63); spawn(13, 63); spawn(0, 70.9 + 0.3)
    y = 'farm'
    put(y, p.tractor(), 24, 53.2, 0.9); [put(y, p.bale(True), x, zz, r) for x, zz, r in ((18, 60, 0.3), (30, 58, 1.2), (35, 66, 0.1), (22, 67.5, 2.0), (41, 55, 0.8))]; put(y, p.scarecrow(), -28, 58, 0.4); put(y, p.scarecrow(), 29, 63, 2.9); [put(y, p.fence(3, 'rail'), 15.5 + i * 3, 49.6) for i in range(10) if i not in (2, 7)]; [put(y, p.fence(3, 'rail'), 14.2, 51.2 + i * 3, H) for i in range(6) if i != 2]; put(y, p.trough(), 38, 51.4, 0.1); put(y, p.sacks(), 27.6, 51.6, 0.6); spawn(33, 70); spawn(-30, 70); spawn(-45, 60); spawn(48, 62)
    # the corn hides whoever walks in it, and stops nobody
    for i in range(18):
        for j in range(30):
            x, zz = -45 + j * 1.05 + R.uniform(-0.2, 0.2), 50.5 + i * 1.12 + R.uniform(-0.15, 0.15)
            if not (abs(x + 28) < 2.4 and abs(zz - 58) < 2.4) and abs(zz - 60.5) > 1.0 and abs(x + 36) > 0.9 and abs(x + 20) > 0.9: T['grass'].append([round(x, 2), round(zz, 2), round(R.uniform(1.9, 2.5), 2), 1])
    [put(y, p.fence(3, 'rail'), -44.6 + i * 3, 49.2) for i in range(11) if i not in (3, 8)]

# ================================================= graveyard, camp, playground, railway =================================================
def outskirts():
    z = 'graveyard'
    for i in range(10):
        if i not in (4,): put(z, p.fence(3, 'iron'), 13.5 + i * 3, -45.4)
    for i in range(7):
        if i != 3: put(z, p.fence(3, 'iron'), 42.2, -46.8 - i * 3, H)
    n = 0
    for zz in (-49, -52.6, -56.2, -59.8, -63.4):
        for x in range(15, 41, 3):
            n += 1
            if (31 < x < 39 and -64 < zz < -55) or R.random() < 0.18 or abs(x - 27) < 1.2: continue
            put(z, p.opengrave() if n % 9 == 0 else p.grave(n % 3), x + R.uniform(-0.15, 0.15), zz, R.uniform(-0.08, 0.08))
            if n % 9 == 0: spawn(x, zz + 1.2)
    put(z, p.mausoleum(), 35, -60, 0); put(z, p.lamppost(), 27, -47.4); lamp(27, 3.4, -47.4, 0.8); put(z, p.lamppost(), 27, -62); lamp(27, 3.4, -62, 0.8); put(z, p.bench(), 29.4, -54.4, W); T['trees'] += [[17, -68, 1.0, 1], [31, -68, 0.9, 1], [39.6, -50.8, 0.8, 1], [44.8, -58, 1.0, 1]]; put(z, p.coffin(), 24.6, -57.8, 0.5)
    z = 'camp'; k = zone(z)
    for x, zz, r in ((-22, -55.5, 0), (-33, -58, 0.0)):                         # army tents, open at both ends
        L, w = 7.0, 4.6
        for s in (-1, 1): k.grid('cloth', 0x5a5e40, (x + s * w / 2, 0, zz + (L / 2 if s < 0 else -L / 2)), (0, 0, -L if s < 0 else L), (0, 1.9, 0)) if False else None
        for s in (-1, 1):
            k.box('cloth', 0x5a5e40, x + s * w / 2, 0, zz, 0.06, 1.9, L); block(x + s * w / 2 - 0.06, zz - L / 2, x + s * w / 2 + 0.06, zz + L / 2, 2.4)
            A, B, C, D = (x + s * (w / 2 + 0.2), 1.82, zz - L / 2), (x + s * (w / 2 + 0.2), 1.82, zz + L / 2), (x, 3.0, zz + L / 2), (x, 3.0, zz - L / 2); k.sheet([A, B, C, D], [(0, 1, 2, 3)], 'cloth', 0x646848)
        for e in (-1, 1): k.box('metal', 0x5a6060, x, 0, zz + e * L / 2, 0.07, 3.0, 0.07); block(x - 0.05, zz + e * L / 2 - 0.05, x + 0.05, zz + e * L / 2 + 0.05, 3.0)
        room('tent', x - w / 2, zz - L / 2, x + w / 2, zz + L / 2, 0, 3.0, 0.4); [T['mouths'].append([x, zz + e * L / 2, 1.2, 5]) for e in (-1, 1)]; lamp(x, 2.4, zz, 1.0); [put(z, p.bed(0.85, 0x5a6a4a, 0x4a4e50), x + s * 1.7, zz + d, 0) for s, d in ((-1, -1.6), (-1, 1.4), (1, -1.6))]; put(z, p.crate(0.7), x + 1.6, zz + 1.6, 0.2)
    [put(z, p.sandbags(3.0), x, zz, r) for x, zz, r in ((-14.4, -50, H), (-20, -47.6, 0.1), (-28, -47.4, -0.1), (-41, -54, H), (-27.4, -64, 0.2))]; put(z, p.table(2.0, 0.9), -27.6, -52.4, 0.3); put(z, p.crt(), -27.4, -52.4, 0.4, 0.75); [put(z, p.crate(s), x, zz, r) for s, x, zz, r in ((0.9, -28.4, -61, 0.2), (0.9, -29.5, -60.8, 0.5), (0.7, -28.8, -60.9, 0.1), (0.9, -16.4, -62, 0.3))]; put(z, p.pallet(4), -38.6, -51, 0.2); put(z, p.drum(0x4a4e30), -17.4, -52.4); put(z, p.drum(0x4a4e30), -17.0, -53.1); picture(z, 'tape', -14.4, 0.95, -50, 0.01, 0.01); [put(z, p.body(), *a) for a in ((-24.6, -61.6, 0.2), (-23.2, -61.8, 0.1), (-21.8, -61.5, 0.15), (-20.4, -61.7, 0.2))]
    T['trees'] += [[-44, -48, 1.0, 1], [-46.5, -62, 1.1, 1], [-14, -67.5, 1.0, 1], [-37, -67, 1.1, 1], [-52, -54, 1.2, 1], [-60, -62, 1.2, 1], [-66, -50, 1.1, 1], [-56.5, -47.6, 1.0, 1], [50, -46.6, 1.1, 1], [57, -56, 1.2, 1], [64, -48.6, 1.0, 1], [50, -66, 1.2, 1], [66, -64, 1.1, 1]]; spawn(-26, -68); spawn(-46, -56); spawn(-58, -57); spawn(55, -50); spawn(62, -58); spawn(46, -68); [put(z, p.rock(r), x, zz, a) for r, x, zz, a in ((1.1, -50, -66, 0.4), (0.9, -62, -55, 1), (1.2, 60, -66, 2), (0.9, 53, -60, 0.4))]
    z = 'playground'; put(z, p.swings(), 24, -34, 0); put(z, p.slide(), 32.4, -35.6, 0.2); put(z, p.roundabout(), 29.6, -31.4); put(z, p.bench(), 21.2, -29.4, S_); put(z, p.bench(), 36.6, -30.4, W); put(z, p.picnic(), 35.4, -33.4 + 0.0, 0.3) if False else None
    for i in range(7):
        if i not in (3,): put(z, p.fence(), 20.0 + i * 3, -38.9)
    put(z, p.fence(), 18.4, -36.4, H); put(z, p.fence(), 18.4, -30.4 + 0.0, H); T['trees'].append([37.6, -37, 0.8, 1])
    z = 'yards'; put(z, p.picnic(), -53.8, -23.4, 0.2); put(z, p.bin(), -48.8, -20.6 - 0.2); T['trees'] += [[-61.6, -24, 1.0, 1], [-63.4, -12, 0.9, 1], [-12, 36, 0.9, 1], [13, 38, 1.0, 1], [13.5, 26, 0.9, 1], [-13, 22.6, 0.8, 1], [-13.6, -26, 0.9, 1], [13, -28, 0.9, 1], [-13, -36, 1.0, 1], [48, 38, 1.0, 1], [60, 37.5, 0.9, 1], [-41, 32, 0.8, 1]]
    [put(z, p.fence(), x, zz, r) for x, zz, r in ((-11, -21.4, 0), (-14, -21.4, 0), (11, -21.4, 0), (-16.4, -29, H), (15.6, 31, H), (15.6, 34, H), (-9.6, 40.6, 0), (45, 41, 0), (51, 41, 0), (54, 41, 0), (60, 41, 0))]; put(z, p.bench(), 11, 31, S_); put(z, p.lumber(), -14.4, 38.4, 0.3)
    [put(z, p.picnic(), x, zz, r) for x, zz, r in ((11.4, -33, 0.4),)]; put(z, p.lamppost(), 12, 22); lamp(12, 3.4, 22, 0.8); spawn(-15, 40); spawn(17.4, 40); spawn(-15.6, -32); spawn(16.4, -23); spawn(56, 39.4); spawn(-41, 41)
    # railway: a dead goods train along the east side, with one car you can cross
    z = 'railway'; k = zone(z); X = 73.6
    [k.box('wood', 0x3e3226, X, 0, -69 + i * 0.75, 2.4, 0.08, 0.24) for i in range(188)]; [k.box('metal', 0x5a4a40, X + s * 0.72, 0.08, 0, 0.07, 0.14, 142) for s in (-1, 1)]
    for zz, c, op in ((-34, 0x7a3222, 1), (-22.4, 0x3a5244, 0), (24, 0x5a4a34, 1), (35.6, 0x7a3222, 0)): put(z, p.boxcar(c, op), X, zz, H)
    for zz in (-34, 24):                                                          # planks up to the open door
        stairs(z, 'x', 69.9, 72.2, zz - 1.1, zz + 1.1, 0, 1.08, 1, rail=(0, 0)); lamp(X, 3.0, zz, 0.9); room('boxcar', X - 1.3, zz - 5.4, X + 1.3, zz + 5.4, 1.0, 3.5, 0.4); T['mouths'].append([X - 1.3, zz, 2, 4]); T['floors'].append([X, zz, 1.45, 5.5, 1.08])
    [put(z, p.crate(0.8), X + 0.72, zz, 0.1, 1.08) for zz in (-37.8, 20.6, 27.9)]; put(z, p.body(), X, -31.0, 0.2, 1.1, False); spawn(68.8, -46); spawn(69, 45); spawn(69, 10); spawn(-68.5, -14); spawn(-68.5, 45); spawn(-73.4, -30); spawn(-73.6, 34); spawn(-74, -52); spawn(-74, 56); spawn(70, 58)
    T['trees'] += [[56, 54, 1.1, 1], [64, 62, 1.2, 1], [50, 68, 1.0, 1], [-52, 53, 1.0, 1], [-60, 62, 1.2, 1], [-68, 54, 1.0, 1], [-55, 69, 1.1, 1], [-73.4, 14, 0.9, 1], [-73.6, -18, 0.9, 1]]
    for _ in range(520):                                                            # long grass where nobody mows any more
        x, zz = R.uniform(-75, 72), R.uniform(-70, 71)
        if free(x, zz, 0.6): T['grass'].append([round(x, 2), round(zz, 2), round(R.uniform(0.45, 0.85), 2), 0])
PAVED = [(-76, -8, 76, 8), (-8, -44, 8, 48), (-17, -17, 17, 17), (-72, -44, 72, -39.5), (-72, 43, 71, 47.5), (-70.5, -44, -66, 47), (66.5, -44, 71, 47), (20, 8, 37, 36), (41, 8, 66, 30), (-39, 8, -20, 43), (-64, 8, -43, 40), (-36, -38, -20, -8), (-61, -38, -42, -8), (20, -26, 43, -8), (43, -34, 65, -8), (-10, -68, 10, -44), (-10, 50, 10, 70), (18, -39, 40, -28), (-20, 8, -8, 28), (72, -72, 76, 72), (-45, 50, -13, 71)]
def free(x, z, r=0.5): return not any(a - r < x < c + r and b - r < z < d + r for a, b, c, d in PAVED) and not any(abs(x - o[0]) < max(o[2], o[3]) + r and abs(z - o[1]) < max(o[2], o[3]) + r for o in T['obstacles'] if o[4] > 0.6 and o[2] < 6 and o[3] < 6)
def build():
    for f in (ground, square, cinema, diner, house, police, mart, church, clinic, school, garage, motel, barn, outskirts): f()
    return T
