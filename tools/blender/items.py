"""Things that lie or stand in the world. Millimetres: X towards the front, Y up from the ground, u to the right.
python3 items.py medkit,c4 [folder] bakes them; add --look for quick pictures only."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: F401
import bmesh

import kit
import mm
from gear import drill, fuze, turned
from kit import _object, _prism
from mm import *  # noqa: F403


def plate(x0, x1, u0, u1, y0, y1, mat, bevel=1, r=0):
    """A block seen from above, with rounded corners."""
    pts = [(x0, u0), (x0, u1), (x1, u1), (x1, u0)]
    if r:
        pts = [(x0 + r, u0), (x0, u0 + r), (x0, u1 - r), (x0 + r, u1), (x1 - r, u1), (x1, u1 - r), (x1, u0 + r), (x1 - r, u0)]
    return flat(pts, y0, y1, mat, bevel)


def wire(points, r, mat, n=8):
    """A soft cable through a few spots (X, Y, u)."""
    from mathutils import Vector
    p = [Vector(q) for q in points]
    p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    line = []
    for i in range(1, len(p) - 2):
        for k in range(6):
            t = k / 6
            line.append(.5 * ((2 * p[i]) + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t * t + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
    line.append(p[-2])
    bm = bmesh.new()
    rings = []
    for i, c in enumerate(line):
        d = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        e = d.cross(Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))).normalized()
        f = d.cross(e)
        rings.append([bm.verts.new(mm.B((c + (e * math.cos(math.tau * j / n) + f * math.sin(math.tau * j / n)) * r).z * mm.S, mm.yy((c + (e * math.cos(math.tau * j / n) + f * math.sin(math.tau * j / n)) * r).y), mm.zz((c + (e * math.cos(math.tau * j / n) + f * math.sin(math.tau * j / n)) * r).x))) for j in range(n)])
    return mm._tube(bm, rings, mat, 0)


def cross(x, y, size, thick, mat='red'):
    """A cross on a face that looks along X."""
    a, b = size / 2, size / 6
    s = [(-b, -a), (b, -a), (b, -b), (a, -b), (a, b), (b, b), (b, a), (-b, a), (-b, b), (-a, b), (-a, -b), (-b, -b)]
    slab([(u, y + v) for u, v in s], x, x + thick, mat, .6)


def latch(x, y, u, mat='nickel'):
    box(x, x + 5, y - 14, y + 12, 26, mat, 1.6, u, 3)
    box(x + 4, x + 8, y - 12, y - 2, 18, mat, 1.4, u, 2)
    rod((x + 5, y + 6, u - 11), (x + 5, y + 6, u + 11), 2.4, 'gsteel', 10)


# ------------------------------------------------------------------------------------------------ pickups
def medkit():
    frame(0, 0, .001)
    part('body')
    plate(-120, 120, -175, 175, -110, 22, 'white', 9, 26)
    plate(-120, 120, -175, 175, 26, 110, 'white', 9, 26)
    plate(-123, 123, -178, 178, 18, 30, 'gsteel', 2, 27)
    for s in (-1, 1):
        cross(s * 120 - (0 if s > 0 else 3), -42, 92, 3, 'red')
        for u in (-122, 122):
            if s > 0:
                latch(119, 24, u)
            else:
                rod((-124, 24, u - 26), (-124, 24, u + 26), 6, 'gsteel', 14)
        box(s * 120 - 2, s * 120 + 2, -96, -92, 300, 'gsteel', .6)
    wire([(8, 110, -70), (8, 140, -60), (8, 148, 0), (8, 140, 60), (8, 110, 70)], 9, 'rubber', 12)
    for u in (-70, 70):
        plate(-12, 28, u - 18, u + 18, 108, 118, 'gsteel', 2, 6)
    slab([(u, v) for u, v in ((-46, 108), (46, 108), (46, 111), (-46, 111))], -92, -40, 'red', .5)
    for x in (-108, 108):
        for u in (-162, 162):
            turned([(-108, 13), (-118, 11)], 'rubber', 14, x, u)


def ammobox():
    frame(0, 0, .001)
    part('body')
    plate(-90, 90, -165, 165, -115, 70, 'army', 7, 14)
    plate(-95, 95, -170, 170, 62, 92, 'army', 5, 15)
    for s in (-1, 1):
        for y in (-70, 20):
            plate(s * 90 - 3, s * 90 + 3, -140, 140, y - 5, y + 5, 'army', 2)
        for i in range(2):
            box(s * 91.6 - .8, s * 91.6 + .8, -36 + i * 18, -28 + i * 18, 120 - i * 40, 'yellow', .3, -40 + i * -20)
        P([(-26, 30, 4), (26, 30, 4), (26, -30, 4), (-26, -30, 4)], 8, 'gsteel', 2, s * 168)
        P([(-20, 82, 3), (20, 82, 3), (22, 40, 4), (14, 20, 4), (-14, 20, 4), (-22, 40, 4)], 7, 'gsteel', 2, s * 172)
        rod((-24, 60, s * 176), (24, 60, s * 176), 4, 'nickel', 12)
    plate(-20, 20, -96, 96, 88, 97, 'army', 3, 6)
    wire([(0, 94, -74), (0, 112, -66), (0, 116, 0), (0, 112, 66), (0, 94, 74)], 6, 'gsteel', 12)
    # loose belt lying over the lid
    for i in range(9):
        x, u, y = 48 + (i % 2) * 2, -110 + i * 26, 102
        lathe([(x + 34, 9), (x + 32, 9.6), (x + 30, 8), (x + 27, 9.4), (x - 14, 9), (x - 22, 6)], y, 'brass', u, 16, bevel=0)
        lathe([(x - 22, 5.6), (x - 36, 4.4), (x - 46, 1)], y, 'copper', u, 14, bevel=0)
        lathe([(x + 12, 10.4), (x - 4, 10.4)], y, 'gsteel', u, 16, bevel=0)
        if i:
            box(x, x + 8, y - 2, y + 2, 12, 'gsteel', .6, u - 13)


def coin():
    frame(0, 0, .001)
    part('body')
    r = 150
    o = lathe([(15, r - 5), (12, r), (-12, r), (-15, r - 5)], 0, 'gold', n=40, bevel=1.4)
    for s in (-1, 1):
        ringface = lathe([(s * 15 + 5, r - 14), (s * 15 - 5, r - 14)], 0, 'golddark', n=40, bevel=1)
        lathe([(s * 17 + 4, r - 26), (s * 17 - 4, r - 26)], 0, 'gold', n=40, bevel=1.6)
        star = []
        for k in range(10):
            a = pi / 2 + k * pi / 5
            q = 82 if k % 2 == 0 else 38
            star.append((math.cos(a) * q, math.sin(a) * q))
        slab(star, s * 19 - 6, s * 19 + 6, 'golddark', 2)
    for k in range(40):
        a = math.tau * k / 40
        if k % 2 == 0:
            rod((-9, math.sin(a) * (r - .5), math.cos(a) * (r - .5)), (9, math.sin(a) * (r - .5), math.cos(a) * (r - .5)), 3.4, 'gold', 6)


# ------------------------------------------------------------------------------------------------ bomb and kit
def c4():
    """Lies flat; its keypad looks up, the display end is at -X."""
    frame(0, 0, .001)
    part('body')
    for i in range(3):                                                                                               # three wrapped blocks
        u = -92 + i * 92
        plate(-195, 195, u - 44, u + 44, -50, 14, 'clay', 9, 14)
        box(-196, 196, -20, -17, 89, 'clay', 1, u)
    for x in (-84, 142):                                                                                             # silver tape, all the way round
        flat([(x - 26, -141), (x + 24, -141), (x + 28, 141), (x - 22, 141)], -53, 18, 'tape', 4)
    # display board with its screen
    flat([(-166, -78), (-100, -78), (-100, 92), (-166, 92)], 18, 22, 'pcb', .6)
    flat([(-160, -66), (-108, -66), (-108, 82), (-160, 82)], 22, 40, 'black', 3)
    flat([(-150, -54), (-120, -54), (-120, 70), (-150, 70)], 38, 41, 'lcd', .8)
    for u in (-72, 86):
        for x in (-160, -106):
            turned([(25, 4), (21, 4)], 'nickel', 10, x, u)
    # keypad on a second board
    flat([(-36, -84), (128, -72), (118, 84), (-44, 74)], 18, 22, 'pcb', .6)
    flat([(-22, -58), (112, -50), (106, 64), (-28, 56)], 22, 42, 'black', 4)
    for i in range(4):
        for j in range(3):
            x, u = -4 + i * 31, -33 + j * 34 + i * 1.6
            plate(x - 11, x + 11, u - 11.5, u + 11.5, 40, 50, 'key', 2.4, 3)
            digit(i * 3 + j, x, u, 50.2)
    for i in range(3):
        turned([(50, 6), (22, 6.6)], 'blued', 16, -34, -14 + i * 18)
        turned([(51, 5.6), (49.6, 5.6)], 'nickel', 16, -34, -14 + i * 18)
    turned([(34, 7), (28, 9), (22, 7)], 'yellow', 14, -38, -40)
    # battery with its red cap at the corner
    plate(-160, -40, -152, -120, -6, 34, 'black', 4, 6)
    plate(-172, -100, -156, -114, 2, 44, 'red', 6, 8)
    for x in (-150, -122):
        turned([(50, 6), (42, 7)], 'nickel', 14, x, -134)
    # ribbon cables and wires
    for a in ([(20, 24, -80), (24, 34, -112), (66, 22, -122), (106, 30, -110), (104, 24, -74)], [(-128, 26, 90), (-90, 40, 118), (-40, 26, 122), (20, 40, 118), (60, 28, 90)]):
        for k in range(7):
            wire([(x + (k - 3) * 3.1, y + (.3 if k % 2 else 0), u) for x, y, u in a], 1.7, 'red' if k == 0 else 'ribbon', 5)
    wire([(-150, 48, -134), (-206, 60, -100), (-214, 46, -20), (-196, 40, 60), (-150, 52, 112), (-60, 44, 128), (0, 30, 92)], 3.4, 'red')
    wire([(-122, 48, -134), (-96, 58, -96), (-60, 40, -60), (-34, 28, -46)], 3.4, 'red')
    wire([(-196, 6, 100), (-214, 40, 96), (-180, 60, 110), (-100, 50, 134), (-10, 44, 118), (10, 28, 86)], 3.4, 'yellow')
    wire([(-196, 6, 10), (-212, 44, 16), (-190, 56, 70), (-120, 54, 126), (-20, 40, 108), (24, 28, 84)], 3.4, 'cord')
    for u in (10, 100, -80):
        rod((-200, 0, u), (-170, 0, u), 6, 'nickel', 12)
    flat([(-88, -70), (-66, -92), (-52, -80), (-74, -56)], 38, 40, 'cord', .6)


def digit(k, x, u, y):
    """The numbers of a phone, as strokes."""
    seg = {'1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'gfabcd', '0': 'abcdef', '*': 'xy', '#': 'hijk'}['123456789*0#'[k]]
    w, h = 3.4, 5.6                                                                                                  # half sizes; up on the key is -X
    lines = {'a': ((-h, -w), (-h, w)), 'b': ((-h, w), (0, w)), 'c': ((0, w), (h, w)), 'd': ((h, -w), (h, w)), 'e': ((0, -w), (h, -w)), 'f': ((-h, -w), (0, -w)), 'g': ((0, -w), (0, w)),
             'x': ((-3, -3), (3, 3)), 'y': ((-3, 3), (3, -3)), 'h': ((-2, -5), (-2, 5)), 'i': ((2, -5), (2, 5)), 'j': ((-5, -2), (5, -2)), 'k': ((-5, 2), (5, 2))}
    for c in seg:
        (a, b), (p, q) = lines[c]
        rod((x + a, y, u + b), (x + p, y, u + q), .95, 'dark', 5)


def kitbag():
    """The defuse kit: two olive pouches side by side with pliers and a screwdriver."""
    frame(0, 0, .001)
    part('body')
    for u0, w in ((-96, 84), (84, 92)):
        plate(-52, 52, u0 - w, u0 + w, -92, 74, 'canvas', 12, 22)
        P([(-58, 60, 6), (-50, 88, 9), (40, 90, 12), (60, 76, 9), (63, 6, 5), (56, 4, 4), (52, 62, 8), (-50, 62, 6)], w * 2 + 6, 'canvas', 3, u0, seg=3)
        box(60, 64, 2, 8, w * 2 + 8, 'gsteel', 1.4, u0)
        for u in (u0 - w * .52, u0 + w * .52):
            box(60, 68, -78, 60, 27, 'strap', 2, u)
            box(64, 76, -22, 20, 37, 'black', 4, u, 5)
            box(70, 78, -10, 8, 21, 'black', 2, u, 3)
        for u in (u0 - w + 14, u0 + w - 14):
            rod((50, -78, u), (54, -78, u), 5, 'nickel', 14)
        box(50, 54, -90, 58, 4, 'gsteel', .8, u0 + w - 4)
    # tools under a loop
    box(66, 90, 24, 84, 34, 'strap', 3, 84, 5)
    rod((82, 62, -30), (80, 72, 118), 4.4, 'nickel', 14)
    loft_ = rod((80, 72, 116), (79, 77, 196), 14, 'blue', 18, 13)
    rod((80, 73, 126), (80, 73.4, 132), 15.6, 'blue', 18)
    for a, b in (((82, 44, 104), (84, 56, 20)), ((82, 36, 104), (86, -4, 6))):
        rod(a, b, 7.4, 'red', 14, 8)
    pin_ = rod((76, 40, 112), (90, 40, 112), 12, 'nickel', 20)
    for d in (1, -1):
        rod((82, 40, 116), (82, 40 + d * 13, 146), 7, 'nickel', 12, 6)
        rod((82, 40 + d * 13, 146), (82, 40 + d * 3, 168), 6, 'nickel', 12, 2)


def pliers():
    """For the hand while a bomb is being defused. Jaws point along +X."""
    frame(0, 0, .001)
    part('body')
    for s in (-1, 1):
        P([(-8, 6 * s, 4), (10, 9 * s, 4), (34, 11 * s, 4), (58, 3 * s, 2), (58, .3 * s, 1), (30, 1 * s, 2), (8, -4 * s, 4), (-8, -8 * s, 4)][::s], 9, 'nickel', 1.4, s * 1.2)
        line = [(-6, -3 * s, 0), (-34, 11 * s, 0), (-70, 17 * s, 0), (-120, 14 * s, 0), (-138, 17 * s, 0)]
        wire([(x, y, 0) for x, y, _ in line], 5.4, 'red', 12)
    lathe_ = pin(0, 0, 9, 13, 'gsteel', n=22)
    pin(0, 0, 4, 14.4, 'nickel', n=14)


# ------------------------------------------------------------------------------------------------ helpers of the survivors
def turret():
    frame(0, 0, .001)
    part('base')
    turned([(610, 60), (600, 70), (540, 70), (530, 62), (420, 58), (410, 74), (350, 78), (340, 66), (300, 60), (290, 40)], 'gsteel', 32, bevel=2)
    turned([(780, 66), (770, 92), (742, 92), (736, 78), (610, 54)], 'black', 36, bevel=2)
    turned([(766, 95), (748, 95)], 'nickel', 40, bevel=1)
    for k in range(3):                                                                                               # splayed legs with feet and struts
        a = math.tau * k / 3 + pi
        c, s = math.cos(a), math.sin(a)
        at_ = lambda r, y: (c * r, y, s * r)
        rod(at_(60, 384), at_(300, 180), 24, 'army', 16)
        rod(at_(290, 190), at_(470, 34), 17, 'gsteel', 16)
        rod(at_(276, 200), at_(306, 174), 32, 'black', 18)
        rod(at_(54, 320), at_(260, 176), 9, 'nickel', 12)
        for q in (120, 180, 240):
            rod(at_(q, 384 - (q - 60) * .85 + 2), at_(q + 10, 384 - (q - 50) * .85 + 2), 26, 'black', 16)
        turned([(40, 26), (30, 52), (12, 58), (0, 58)], 'rubber', 20, c * 474, s * 474)
        rod(at_(66, 384), at_(20, 384), 34, 'gsteel', 18)
    plate(-70, 70, -100, -64, 420, 560, 'army', 8, 10)                                                               # battery on the post
    box(-40, 40, 470, 510, 3, 'zlit', 1, -101)
    wire([(0, 560, -84), (20, 640, -104), (40, 700, -90), (20, 760, -60)], 8, 'cord', 10)

    frame(0, .92 * 0, .001)
    part('head')                                                                                                     # measured from the pivot at 920
    sec = lambda w, lo, hi, c: [(w - c, lo), (w, lo + c), (w, hi - c), (w - c, hi), (-w + c, hi), (-w, hi - c), (-w, lo + c), (-w + c, lo)]
    o = skin([(-300, sec(130, -110, 120, 40)), (-270, sec(170, -140, 150, 44)), (180, sec(180, -140, 150, 44)), (270, sec(160, -120, 110, 40)), (310, sec(120, -90, 70, 34))], 'army', 7)
    turned([(-130, 74), (-190, 74)], 'black', 32)
    for s in (-1, 1):
        P([(-210, 96, 14), (130, 96, 20), (180, 40, 14), (150, -70, 14), (-210, -70, 14)], 26, 'army', 7, s * 182, seg=3)
        for i in range(5):
            P([(-190 + i * 36, 70, 5), (-172 + i * 36, 70, 5), (-190 + i * 36, 0, 5), (-208 + i * 36, 0, 5)], 8, 'dark', 1, s * 193)
        P([(30, 60, 5), (120, 60, 5), (140, 36, 5), (30, 36, 5)], 6, 'zlit', 1.4, s * 195)
        for x, y in ((-190, -50), (120, -50), (-190, 84), (110, 84)):
            screw(x, y, 9, 195, (s,), 'nickel')
        # barrel shrouds
        o = lathe([(560, 52), (550, 56), (300, 56), (290, 48)], 30, 'gsteel', s * 90, 28, bevel=2)
        around(o, 6, [(340, 400, 22), (430, 490, 22)], 30, 70, 30, 0, s * 90)
        # belt drums at the sides
        lathe_ = pin(-60, -40, 118, 70, 'army', s * 236, 40)
        pin(-60, -40, 96, 78, 'gsteel', s * 236, 40)
        pin(-60, -40, 40, 86, 'black', s * 236, 28)
        for k in range(6):
            a = math.tau * k / 6
            pin(-60 + math.cos(a) * 68, -40 + math.sin(a) * 68, 14, 80, 'black', s * 236, 16)
        P([(20, 20, 6), (60, 60, 8), (100, 60, 6), (100, 20, 6), (40, -40, 8)], 60, 'gsteel', 5, s * 222)
    # sensor cluster above, eye socket in front
    P([(-150, 146, 6), (-140, 176, 10), (140, 176, 14), (190, 146, 8)], 190, 'black', 7, seg=3)
    P([(-110, 172, 6), (-96, 236, 16), (70, 236, 20), (110, 200, 12), (110, 172, 6)], 130, 'army', 8, seg=3)
    lathe([(122, 34), (112, 38), (96, 38)], 206, 'black', -24, 28, bevel=2)
    lathe([(124, 26), (118, 26)], 206, 'lens', -24, 24, bevel=0)
    lathe([(122, 20), (112, 24), (96, 24)], 206, 'black', 34, 24, bevel=2)
    lathe([(124, 14), (118, 14)], 206, 'lens', 34, 20, bevel=0)
    lathe([(330, 84), (316, 92), (290, 92)], 40, 'black', 0, 36, bevel=3, bore=70)
    rod((-90, 230, 50), (-110, 470, 56), 5, 'black', 10, 2.4)
    rod((-90, 230, 50), (-92, 262, 50.6), 12, 'gsteel', 14)
    P([(-300, 70, 8), (-344, 60, 10), (-344, -50, 10), (-300, -70, 8)], 150, 'black', 8)
    wire([(-330, -30, 60), (-380, -80, 40), (-330, -150, 20), (-200, -170, 0)], 9, 'cord', 10)
    part('barrel')                                                                                                   # one of the two, along +X from its breech
    lathe([(420, 24), (416, 34), (356, 34), (350, 24), (0, 24)], 0, 'blued', n=26, bore=60, bevel=1.4)
    around(lathe([(412, 36), (360, 36)], 0, 'gsteel', n=26, bevel=1), 6, [(372, 400, 9)], 26, 44)


def _drone(med):
    frame(0, 0, .001)
    part('body')
    col, trim = ('white', 'red') if med else ('gunblue', 'black')
    along([(-300, 20), (-180, 100), (40, 130), (220, 90), (320, 20)], [(-300, -20), (-180, -90), (60, -110), (240, -80), (320, -20)], [(-300, 50), (-140, 150), (60, 170), (240, 130), (320, 60)],
          [-300, -290, -260, -200, -120, -40, 40, 120, 200, 260, 300, 316], col, 2.7, 36)
    P([(-190, 96, 10), (-150, 146, 16), (60, 152, 20), (160, 108, 14), (120, 84, 9), (-150, 80, 9)], 170, trim if not med else 'white', 9, seg=3)
    for s in (-1, 1):
        P([(-120, 60, 8), (120, 60, 8), (160, 20, 8), (-140, 20, 8)], 12, trim, 3, s * 160)
        for i in range(4):
            box(-90 + i * 34, -74 + i * 34, 28, 54, 4, 'dark' if not med else 'white', 1, s * 167)
        # landing skids
        rod((-150, -80, s * 90), (-170, -200, s * 150), 9, 'gsteel', 12)
        rod((110, -90, s * 90), (130, -200, s * 150), 9, 'gsteel', 12)
        wire([(-240, -196, s * 150), (-200, -202, s * 150), (0, -204, s * 150), (170, -202, s * 150), (210, -190, s * 150)], 11, 'rubber', 12)
        for x in (-300, 300):
            # arms with motors and rings round the rotors
            rod((x * .34, 40, s * 90), (x, 96, s * 340), 24, col, 18, 17)
            rod((x * .42, 47, s * 120), (x * .5, 53, s * 146), 28, trim, 18)
            turned([(150, 24), (144, 34), (100, 38), (70, 34), (64, 20)], 'black', 24, x, s * 340, bevel=2)
            turned([(124, 39), (110, 39)], 'zlit' if not med else 'red', 24, x, s * 340, bevel=1)
            bm = bmesh.new()
            n = 36
            prof = [(222, 118), (232, 122), (232, 150), (222, 154), (216, 150), (216, 122)]
            rows = [[bm.verts.new(mm.B((s * 340 + math.sin(math.tau * i / n) * q) * mm.S, mm.yy(y), mm.zz(x + math.cos(math.tau * i / n) * q))) for q, y in prof] for i in range(n)]
            for i in range(n):
                for j in range(6):
                    bm.faces.new((rows[i][j], rows[(i + 1) % n][j], rows[(i + 1) % n][(j + 1) % 6], rows[i][(j + 1) % 6]))
            add(_object(bm, 'black', .001, 1))
            for k in range(3):
                a = math.tau * k / 3 + .5
                rod((x + math.cos(a) * 30, 104, s * 340 + math.sin(a) * 30), (x + math.cos(a) * 218, 134, s * 340 + math.sin(a) * 218), 6, 'black', 8)
    # nose: camera ball, light bar
    lathe([(330, 40), (318, 56), (270, 62)], 10, 'black', n=30, bevel=3)
    lathe([(334, 28), (326, 28)], 10, 'lens', n=26, bevel=0)
    box(292, 306, 58, 68, 130, 'zlit' if not med else 'zglow', 2)
    rod((-240, 80, 60), (-280, 250, 70), 4, 'black', 8, 2)
    if med:
        for s in (-1, 1):
            rot = P([(-46, 14, 0), (-14, 14, 0), (-14, 46, 0), (14, 46, 0), (14, 14, 0), (46, 14, 0), (46, -14, 0), (14, -14, 0), (14, -46, 0), (-14, -46, 0), (-14, -14, 0), (-46, -14, 0)], 10, 'red', 2, s * 172)
        plate(-120, 130, -90, 90, -190, -104, 'white', 10, 20)                                                       # a first-aid case under its belly
        plate(-124, 134, -94, 94, -142, -134, 'red', 2, 20)
        cross(130, -166, 52, 4, 'red')
    else:
        P([(-80, -100, 8), (-60, -160, 12), (100, -160, 12), (120, -100, 8)], 110, 'black', 7, seg=3)                # gun pod
        lathe([(420, 18), (412, 26), (370, 26), (364, 18), (120, 18)], -130, 'blued', n=24, bore=60, bevel=1.4)
        around(lathe([(330, 34), (322, 36), (150, 36), (140, 30)], -130, 'gsteel', n=26, bevel=1.4), 6, [(180, 220, 13), (250, 290, 13)], 22, 44, -130)
        pin(20, -170, 54, 90, 'gunblue', 0, 32)
        pin(20, -170, 34, 98, 'black', 0, 28)
    part('rotor')
    for k in range(3):
        a = math.tau * k / 3
        c, s = math.cos(a), math.sin(a)
        pts = [(14, -12), (60, -22), (170, -17), (204, -7), (204, 6), (170, 11), (60, 12), (14, 10)]
        flat([(c * r - s * t, s * r + c * t) for r, t in pts], -2 + 0, 3, 'black', 1)
    turned([(16, 9), (10, 17), (-8, 17)], 'nickel', 18)


def drone():
    _drone(False)


def meddrone():
    _drone(True)


def emitter():
    """The disc on the ground that throws up the hologram."""
    frame(0, 0, .001)
    part('body')
    turned([(70, 190), (60, 230), (24, 260), (0, 264)], 'gunblue', 48, bevel=3)
    turned([(80, 130), (74, 150), (60, 156)], 'black', 40, bevel=2)
    turned([(78, 172), (68, 178), (66, 160)], 'zlit', 44, bevel=1)
    turned([(96, 60), (90, 78), (70, 84)], 'nickel', 32, bevel=2)
    turned([(101, 48), (95, 52)], 'zglow', 28, bevel=1)
    for k in range(3):
        a = math.tau * k / 3 + pi / 2
        c, s = math.cos(a), math.sin(a)
        rod((c * 210, 40, s * 210), (c * 330, 12, s * 330), 22, 'gsteel', 16, 17)
        turned([(26, 26), (8, 38), (0, 38)], 'rubber', 18, c * 336, s * 336)
        b = a + math.tau / 6
        rod((math.cos(b) * 200, 56, math.sin(b) * 200), (math.cos(b) * 246, 34, math.sin(b) * 246), 14, 'black', 14)


# ------------------------------------------------------------------------------------------------ big ones
def supplies():
    """The supply drop: a strapped wooden case under its collapsed parachute."""
    frame(0, 0, .001)
    part('body')
    for u in (-440, 0, 440):
        plate(-600, 600, u - 60, u + 60, 0, 90, 'plank', 6)
    for x in (-520, -260, 0, 260, 520):
        plate(x - 62, x + 62, -600, 600, 90, 120, 'plank', 4)
    plate(-540, 540, -540, 540, 124, 860, 'plank', 6)
    for i in range(6):                                                                                               # boards on all sides
        y = 132 + i * 120
        for s in (-1, 1):
            box(-552, 552, y, y + 112, 16, 'plank', 4, s * 548)
            plate(s * 548 - 8, s * 548 + 8, -552, 552, y, y + 112, 'plank', 4)
    for i in range(7):
        plate(-556 + i * 160, -404 + i * 160 - 4, -560, 560, 858, 886, 'plank', 4)
    for a in (-1, 1):                                                                                                # steel corners and olive straps
        for b in (-1, 1):
            plate(a * 548 - 22, a * 548 + 22, b * 548 - 22, b * 548 + 22, 124, 892, 'army', 6)
        P([(a * 260 - 34, 116), (a * 260 - 34, 898), (a * 260 + 34, 898), (a * 260 + 34, 116)], 1136, 'strap', 5)
        for s in (-1, 1):
            box(a * 260 - 48, a * 260 + 48, 560, 660, 20, 'gsteel', 5, s * 572, 12)
        cross_ = None
    for s in (-1, 1):
        for i in range(5):                                                                                           # hazard bars
            P([(-150 + i * 60, 420), (-118 + i * 60, 420), (-88 + i * 60, 340), (-120 + i * 60, 340)], 4, 'yellow', 1, s * 557)
    rows = []
    import random
    rnd = random.Random(4)
    bm = bmesh.new()                                                                                                 # canopy lying over the top in folds
    n, rings = 48, []
    for r, y in ((40, 990), (180, 1010), (360, 985), (520, 940), (610, 885), (668, 760), (700, 640), (722, 560)):
        ring = []
        for i in range(n):
            t = math.tau * i / n
            fold = (18 + r * .045) * math.sin(t * 12 + r * .004) + rnd.uniform(-10, 10) * r / 600
            drop = max(0, r - 560) * (.5 + .5 * math.sin(t * 3 + .8)) * 1.6
            q = min(r + fold * .7, 640 / max(abs(math.cos(t)), abs(math.sin(t))) + fold * .6)
            ring.append(bm.verts.new(mm.B(math.sin(t) * q * mm.S, mm.yy(y + fold * .8 - (drop if r > 560 else 0) + 12), mm.zz(math.cos(t) * q))))
        rings.append(ring)
    for i, (a, b) in enumerate(zip(rings, rings[1:])):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(rings[0])
    o = add(_object(bm, 'chute', 0, 1))
    for k in range(4):
        a = math.tau * k / 4 + pi / 4
        wire([(math.cos(a) * 150, 1010, math.sin(a) * 150), (math.cos(a) * 520, 960, math.sin(a) * 500), (math.cos(a) * 780, 890, math.sin(a) * 780)], 8, 'strap', 6)


def ammostation():
    """A steel cabinet with open shelves of magazines, belts and boxes. Its front looks along +X."""
    frame(0, 0, .001)
    part('body')
    plate(-260, 260, -600, 600, 0, 80, 'black', 6)
    plate(-260, -236, -590, 590, 80, 1500, 'army', 4)
    for s in (-1, 1):
        box(-260, 250, 80, 1500, 26, 'army', 5, s * 588)
        for i in range(3):
            box(-200, 190, 300 + i * 400, 320 + i * 400, 6, 'gsteel', 1.6, s * 602)
    for y in (80, 480, 860, 1230):
        plate(-250, 250, -580, 580, y, y + 22, 'army', 4)
    plate(-280, 270, -610, 610, 1480, 1530, 'army', 8)
    P([(230, 1530, 8), (262, 1530, 8), (262, 1720, 16), (230, 1720, 16)], 900, 'black', 6)
    for i in range(7):
        slab([(-390 + i * 120, 1560), (-340 + i * 120, 1560), (-300 + i * 120, 1690), (-350 + i * 120, 1690)], 262, 266, 'yellow', 1)
    for i in range(3):                                                                                               # ammo tins
        u = -380 + i * 260
        plate(-150, 160, u - 100, u + 100, 104, 330, 'olive', 8, 10)
        plate(-156, 166, u - 106, u + 106, 316, 350, 'olive', 6, 12)
        box(160, 170, 220, 330, 50, 'gsteel', 3, u)
        box(161, 164, 150, 166, 130, 'yellow', .6, u)
        wire([(0, 350, u - 60), (0, 384, u - 46), (0, 384, u + 46), (0, 350, u + 60)], 7, 'gsteel', 10)
    plate(-150, 160, 390, 550, 104, 260, 'plank', 6)
    for i in range(11):                                                                                              # a row of magazines
        u = -500 + i * 66
        P([(-90, 504, 5), (-10, 504, 5), (26, 700, 5), (-52, 716, 5)], 40, 'maga', 4, u)
        P([(-20, 506, 4), (60, 506, 4), (96, 700, 4), (18, 716, 4)], 40, 'maga', 4, u)
    for j in range(2):
        for i in range(4):
            plate(-120, 120, 260 + i * 78, 332 + i * 78, 504 + j * 92, 592 + j * 92, 'redbox' if (i + j) % 2 else 'plank', 3)
    for i in range(16):                                                                                              # shells and grenades above
        u = -520 + i * 36
        turned([(960, 15), (958, 16), (904, 16), (902, 17), (884, 17)], 'red', 14, 90, u)
        turned([(904, 17.4), (884, 17.4)], 'brass', 14, 90, u)
    for i in range(5):
        turned([(1000, 14), (990, 30), (970, 42), (940, 46), (908, 40), (886, 24)], 'cast', 20, 0, 140 + i * 100)
        turned([(1030, 14), (1000, 14)], 'olivemetal', 14, 0, 140 + i * 100)
    plate(-170, 180, -520, -140, 1254, 1400, 'olive', 8)
    plate(-174, 184, -524, -136, 1386, 1420, 'olive', 6)
    for i in range(14):
        lathe([(150, 11), (80, 10), (60, 6)], 1266 + 11, 'brass', -80 + i * 24, 12, bevel=0)
        lathe([(60, 6), (30, 1.4)], 1266 + 11, 'copper', -80 + i * 24, 10, bevel=0)


def healthstation():
    """A white clinic cabinet: red cross on top, glass-front shelves, a monitor. Its front looks along +X."""
    frame(0, 0, .001)
    part('body')
    plate(-240, 240, -520, 520, 0, 80, 'gsteel', 6)
    plate(-240, -216, -510, 510, 80, 1480, 'white', 4)
    for s in (-1, 1):
        box(-240, 236, 80, 1480, 26, 'white', 6, s * 508)
    plate(-236, 220, -500, 500, 80, 620, 'white', 6)
    for u in (-250, 250):                                                                                            # drawers and handles
        for y in (110, 280, 450):
            plate(216, 232, u - 228, u + 228, y, y + 150, 'white', 6, 0)
            rod((246, y + 104, u - 70), (246, y + 104, u + 70), 8, 'nickel', 12)
            for d in (-60, 60):
                rod((230, y + 104, u + d), (246, y + 104, u + d), 6, 'nickel', 10)
    for y in (620, 1000):
        plate(-230, 232, -500, 500, y, y + 22, 'white', 4)
    plate(-260, 256, -534, 534, 1470, 1520, 'white', 9)
    plate(-60, 60, -190, 190, 1510, 1860, 'white', 16, 30)
    for s in (-1, 1):
        cross(s * 60 - (0 if s > 0 else 8), 1690, 230, 8, 'red')
    # bottles, boxes, a monitor
    for i, (r, h, m, cap) in enumerate(((44, 190, 'amber', 'white'), (36, 150, 'white', 'red'), (50, 220, 'blue', 'white'), (36, 160, 'white', 'blue'), (40, 180, 'amber', 'white'))):
        u = -430 + i * 100
        turned([(646 + h, r * .4), (646 + h * .84, r * .45), (646 + h * .72, r), (650, r), (643, r * .9)], m, 22, 60, u, bevel=1)
        turned([(646 + h + 26, r * .5), (646 + h - 6, r * .5)], cap, 18, 60, u, bevel=1)
    for i in range(3):
        plate(-90, 120, 110 + i * 126, 226 + i * 126, 643, 740, 'white', 5)
        cross(120, 692, 52, 3, 'red')
        slab([(118 + i * 126, 652), (218 + i * 126, 652), (218 + i * 126, 664), (118 + i * 126, 664)], 120, 123, 'red', .5)
    plate(-110, 150, -440, -90, 1040, 1300, 'gsteel', 12, 14)
    slab([(-410, 1090), (-170, 1090), (-170, 1276), (-410, 1276)], 150, 155, 'screen', 2)
    pts = [(-400, 1180), (-350, 1180), (-336, 1200), (-322, 1160), (-306, 1250), (-290, 1120), (-276, 1180), (-240, 1180), (-226, 1196), (-212, 1180), (-180, 1180)]
    for (a, b), (c, d) in zip(pts, pts[1:]):
        rod((156, b, a), (156, d, c), 3, 'zglow', 6)
    for i in range(3):
        rod((150, 1110 + i * 60, -130), (162, 1110 + i * 60, -130), 14, 'black', 16)
    for i in range(5):                                                                                               # rolled bandages
        rod((120, 1072, -10 + i * 104), (0, 1072, -10 + i * 104), 46, 'cloth', 22)
        rod((122, 1072, -10 + i * 104), (118, 1072, -10 + i * 104), 14, 'dark', 12)
    for i in range(3):
        rod((110, 1156, 42 + i * 104), (0, 1156, 42 + i * 104), 46, 'cloth', 22)
        rod((112, 1156, 42 + i * 104), (108, 1156, 42 + i * 104), 14, 'dark', 12)
    box(-216, 230, 1340, 1346, 960, 'zglow', 1)


ITEMS = {'medkit': (medkit, 1024), 'ammobox': (ammobox, 1024), 'coin': (coin, 512), 'c4': (c4, 1024), 'defusekit': (kitbag, 1024), 'pliers': (pliers, 512), 'turret': (turret, 1024),
         'drone': (drone, 1024), 'meddrone': (meddrone, 1024), 'emitter': (emitter, 512), 'supplies': (supplies, 1024), 'ammostation': (ammostation, 1024), 'healthstation': (healthstation, 1024)}
PARTS = ('body', 'base', 'head', 'barrel', 'rotor')

if __name__ == '__main__':
    names, folder = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 and not sys.argv[2].startswith('-') else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/assets/models/items')
    names = list(ITEMS) if names == 'all' else names.split(',')
    if '--look' in sys.argv:
        import look
        look.show({k: (ITEMS[k][0], None) for k in names})
    else:
        import bake
        import look
        os.makedirs(folder, exist_ok=True)
        for k in names:
            kit.reset()
            ITEMS[k][0]()
            look.finish()
            bake.bpy.context.view_layer.update()
            bake.SIZE[k] = ITEMS[k][1]
            bake.bake(k, bake.collect(PARTS), ITEMS[k][1], folder, {}, '')
