"""The golden temple monkey of Jungle Temple, as one solid: python3 shape.py out.npz [cell]
Built from rounded shapes melted together, then hair carved along the limbs. Metres, Y up, facing +Z."""
import sys, numpy as np
from skimage.measure import marching_cubes
from scipy.ndimage import map_coordinates, gaussian_filter
OUT, H = sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else .0035
V = lambda *a: np.array(a, 'f4')
LIFT = .085
def cap(p, a, b, ra, rb):
    a, b = V(*a), V(*b); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(p - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def egg(p, c, r):
    r = V(*r); q = (p - V(*c)) / r; k = np.linalg.norm(q, axis=-1); return (k - 1) * r.min()
def melt(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def carve(a, b, k): return -melt(-a, b, k)
def chain(p, pts, rs):
    d = None
    for i in range(len(pts) - 1):
        c = cap(p, pts[i], pts[i + 1], rs[i], rs[i + 1]); d = c if d is None else np.minimum(d, c)
    return d
def plate(p, c, r, h, round_=.006):                  # a disc lying flat, or its edge
    q = p - V(*c); d = np.hypot(q[..., 0] / r[0], q[..., 2] / r[1]) - 1; return np.maximum(d * min(r), np.abs(q[..., 1]) - h) - round_

# limbs: a, b, radius at a, radius at b (x to the viewer's right)
R = {                                                 # the arm with the message, on the viewer's left
    'up1': ((-.165, .57, .0), (-.335, .43, .075), .072, .052), 'up2': ((-.335, .43, .075), (-.315, .655, .175), .054, .037)}
L = {'lo1': ((.165, .57, .0), (.315, .37, .02), .072, .052), 'lo2': ((.315, .37, .02), (.325, .195, .175), .053, .036)}
LEGS = {'th1': ((-.1, .13, .03), (-.335, .115, .12), .115, .078), 'th2': ((.1, .13, .03), (.335, .115, .12), .115, .078),
        'sh1': ((-.335, .1, .125), (.045, .055, .275), .068, .042), 'sh2': ((.335, .1, .125), (-.03, .06, .185), .068, .044)}
BODY = {'hips': ((0, .14, -.03), (.215, .15, .175)), 'belly': ((0, .31, .015), (.195, .19, .165)), 'chest': ((0, .49, -.005), (.185, .16, .14)),
        'skull': ((0, .8, -.012), (.122, .132, .13)), 'jowl': ((0, .735, .03), (.1, .07, .085))}

def body(p):                                         # what has hair
    d = egg(p, *BODY['hips'])
    for n, k in (('belly', .07), ('chest', .07)): d = melt(d, egg(p, *BODY[n]), k)
    d = melt(d, cap(p, (-.15, .575, -.005), (.15, .575, -.005), .073, .073), .05)
    d = melt(d, cap(p, (0, .6, -.01), (0, .7, .0), .07, .068), .04)
    d = melt(d, egg(p, *BODY['skull']), .035); d = melt(d, egg(p, *BODY['jowl']), .04)
    for s in (-1, 1): d = melt(d, cap(p, (s * .085, .5, .1), (s * .05, .52, .1), .05, .05), .05)
    for n in ('th1', 'th2'): d = melt(d, cap(p, *LEGS[n]), .05)
    for n in ('sh1', 'sh2'): d = melt(d, cap(p, *LEGS[n]), .025)
    for arm in (R, L):
        for i, n in enumerate(arm): d = melt(d, cap(p, *arm[n]), .035 if i == 0 else .02)
    t = np.linspace(0, 1, 15);          # the tail comes round and curls at the end
    pts = [(.05 + .33 * np.sin(1.2 * t[i] * np.pi * .62), .05 + .02 * np.sin(t[i] * 3), -.17 - .13 * np.sin(t[i] * np.pi) + .13 * t[i]) for i in range(15)]
    pts += [(pts[-1][0] + .045 * np.sin(u), .055 + .05 * (1 - np.cos(u)), pts[-1][2] + .055 * np.sin(u * .6)) for u in np.linspace(.5, 4.4, 9)]
    return melt(d, chain(p, pts, np.linspace(.036, .021, len(pts))), .025)

def mouth(x, y):                                     # how far out the muzzle is here
    z = np.linspace(.3, .02, 141); q = np.stack([np.full(141, x), np.full(141, y), z], -1); m = melt(egg(q, (0, .722, .108), (.08, .056, .088)), egg(q, (0, .682, .108), (.058, .034, .07)), .014)
    m = melt(m, egg(q, *BODY['jowl']), .022); return float(z[np.argmax(m < 0)])
def skin(p, d):                                      # the bare face, ears, hands and feet
    # brow, muzzle, nose, chin
    d = melt(d, cap(p, (-.066, .822, .092), (0, .814, .117), .026, .023), .016); d = melt(d, cap(p, (.066, .822, .092), (0, .814, .117), .026, .023), .016)
    d = melt(d, egg(p, (0, .722, .108), (.08, .056, .088)), .022)
    d = melt(d, egg(p, (0, .682, .108), (.058, .034, .07)), .014)
    d = melt(d, cap(p, (0, .8, .115), (0, .768, .172), .014, .023), .016)
    for s in (-1, 1):
        d = melt(d, egg(p, (s * .068, .755, .083), (.034, .028, .03)), .02)
        d = carve(d, egg(p, (s * .0125, .757, .196), (.0072, .0058, .016)), .004)
        d = carve(d, egg(p, (s * .046, .793, .124), (.026, .018, .022)), .012)
        ball = np.linalg.norm(p - V(s * .046, .791, .099), axis=-1) - .0225
        lid = np.maximum(np.linalg.norm(p - V(s * .046, .791, .0985), axis=-1) - .0262, -(p[..., 1] - .797 + (p[..., 2] - .115) * .25 + s * (p[..., 0] - s * .046) * .28))
        d = np.minimum(d, np.minimum(ball, lid))
        ear = np.maximum(np.hypot((p[..., 0] - s * .146) / .052, (p[..., 1] - .8) / .056) - 1, -9) * .05; ear = np.maximum(ear, np.abs(p[..., 2] + .012 + np.abs(p[..., 0] - s * .12) * .45) - .012) - .006; ear = carve(ear, egg(p, (s * .152, .8, .006), (.036, .04, .022)), .006); d = melt(d, ear, .014)
    # a crooked grin: the mouth climbs on one side
    xs = np.linspace(-.066, .07, 13); ys = .698 + 2.4 * xs ** 2 + .13 * xs
    zs = [mouth(x, y) for x, y in zip(xs, ys)]
    d = carve(d, chain(p, [(x, y, z + .001) for x, y, z in zip(xs, ys, zs)], np.linspace(.0058, .0075, 13)), .004)
    d = carve(d, cap(p, (.08, .722, mouth(.08, .722)), (.086, .742, mouth(.086, .742)), .005, .003), .006)
    # raised hand: its back to the viewer, three fingers folded away, one not
    X = lambda x, y, z: (-.31 + x, .745 + y, .195 + z)
    d = melt(d, cap(p, X(0, -.075, -.01), X(0, -.03, 0), .034, .036), .02)
    palm = np.minimum(cap(p, X(-.026, -.03, .0), X(-.03, .018, .006), .024, .021), cap(p, X(.026, -.03, .0), X(.028, .016, .006), .024, .02)); palm = melt(palm, cap(p, X(0, -.03, .004), X(0, .02, .008), .026, .022), .012)
    d = melt(d, palm, .012)
    for i, x in enumerate((-.042, -.0145, .0145, .041)):
        r, top = (.0145, .0155, .0152, .013)[i], (.026, .034, .031, .02)[i]
        if i == 2:
            f = chain(p, [X(x, .015, .008), X(x + .002, .085, .012), X(x + .003, .14, .006), X(x + .003, .184, .002)], [.021, .02, .0188, .0165])
            f = melt(f, np.linalg.norm(p - V(*X(x + .002, .085, .014)), axis=-1) - .0212, .006); f = melt(f, np.linalg.norm(p - V(*X(x + .003, .14, .008)), axis=-1) - .0197, .006)
            nail = egg(p, X(x + .003, .183, .0155), (.0115, .0155, .006)); f = np.minimum(f, nail)
        else:
            f = chain(p, [X(x, .004, .01), X(x, top, .008), X(x, top - .001, -.042), X(x, top - .045, -.046), X(x, top - .043, -.018)], [r, r * 1.08, r * 1.03, r, r * .9])
        d = np.minimum(melt(d, f, .005), f)
    th = chain(p, [X(.036, -.045, -.012), X(.062, -.012, -.034), X(.034, .004, -.062), X(-.004, .004, -.066)], [.02, .0175, .0165, .0145]); d = np.minimum(melt(d, th, .008), th)
    # the other hand hangs over its knee
    d = melt(d, cap(p, (.326, .2, .172), (.332, .197, .205), .034, .031), .015)
    for i, x in enumerate((-.036, -.012, .013, .037)):
        r = (.0145, .0155, .015, .013)[i]; f = chain(p, [(.332 + x * .8, .2, .2), (.334 + x, .186, .238), (.334 + x * 1.05, .145, .25), (.334 + x * 1.05, .112, .24)], [r * 1.05, r * 1.05, r, r * .85]); d = np.minimum(melt(d, f, .005), f)
    f = chain(p, [(.298, .2, .185), (.268, .178, .205), (.262, .145, .212)], [.019, .0165, .014]); d = np.minimum(melt(d, f, .008), f)
    # feet, soles half up, toes like fingers
    for s, at, z in ((1, .045, .275), (-1, -.03, .185)):
        d = melt(d, cap(p, (at, .055, z), (at + s * .085, .046, z + .02), .04, .034), .02)
        for i, k in enumerate((-.03, -.01, .01, .029)):
            a = at + s * .1; f = chain(p, [(a, .046 + k * .7, z + .02 + k * .45), (a + s * .035, .046 + k * .8, z + .027 + k * .6), (a + s * .052, .04 + k * .75, z + .036 + k * .6)], [.0135, .0128, .011]); d = np.minimum(melt(d, f, .005), f)
        f = chain(p, [(at + s * .03, .062, z + .03), (at + s * .065, .078, z + .058), (at + s * .088, .076, z + .064)], [.018, .0155, .0125]); d = np.minimum(melt(d, f, .008), f)
    return d

def gold(p):                                         # collar, headband, cuffs and the plinth
    q = p - V(0, .628, .012); tilt = q[..., 1] + q[..., 2] * .62; r = np.hypot(q[..., 0], q[..., 2] * 1.08); a = np.arctan2(q[..., 0], q[..., 2])
    ring = lambda r0, w, h, y=0: np.maximum(np.abs(r - r0) - w, np.abs(tilt - y) - h) - .004
    d = np.minimum(ring(.128, .01, .012, .008), np.maximum(ring(.158, .017, .008, -.012), .0035 - np.abs((a / (2 * np.pi / 30) + .5) % 1 - .5) * .035))
    drop = np.full(p.shape[:-1], 9., 'f4')
    for i in range(-3, 4):
        t = i * .3; c = V(np.sin(t) * .186, .628 - .035 - .62 * np.cos(t) * .172, .012 + np.cos(t) * .178); drop = np.minimum(drop, egg(p, c, (.016, .02, .01) if i else (.024, .03, .012)))
    d = np.minimum(d, drop)
    q = p - V(0, .868, -.014); r = np.hypot(q[..., 0], q[..., 2]); y = q[..., 1] + q[..., 2] * -.12
    d = np.minimum(d, np.maximum(np.abs(r - .115) - .009, np.abs(y) - .0165) - .003)
    c = V(0, .895, .116); q = p - c; n = np.hypot(q[..., 0], q[..., 1]); w = np.arctan2(q[..., 1], q[..., 0])
    sun = np.maximum(n - (.034 + .006 * np.clip(np.cos(w * 10) * 2, -1, 1)), np.abs(q[..., 2] + q[..., 1] * .12) - .006) - .002
    sun = np.minimum(sun, egg(p, c + V(0, 0, .007), (.018, .018, .008))); d = np.minimum(d, sun)
    for a, b, t, r in ((*R['up2'][:2], .78, .043), (*L['lo2'][:2], .74, .044), (*R['up1'][:2], .55, .066), (*L['lo1'][:2], .55, .066)):
        a, b = V(*a), V(*b); u = (b - a) / np.linalg.norm(b - a); q = p - (a + (b - a) * t); h = q @ u; r1 = np.linalg.norm(q - h[..., None] * u, axis=-1)
        d = np.minimum(d, np.maximum(np.abs(r1 - r) - .006, np.abs(h) - .014) - .003)
        for k in (-1, 1): d = np.minimum(d, np.hypot(r1 - r - .006, h - k * .013) - .0045)
    return d
def plinth(p):
    d = np.minimum(plate(p, (.0, -.02, .035), (.425, .345), .03), plate(p, (0, -.07, .035), (.46, .38), .01))
    q = p - V(0, -.026, .035); a = np.arctan2(q[..., 0] / .425, q[..., 2] / .345); k = np.abs((a / (2 * np.pi / 28) + .5) % 1 - .5)
    return melt(d, np.maximum(np.maximum(np.abs(np.hypot(q[..., 0] / .425, q[..., 2] / .345) - 1) * .345 - .006, np.abs(q[..., 1]) - .012), (k - .3) * .08), .004)          # a row of blocks round it

lo, hi = V(-.5, -.085, -.36), V(.5, .965, .44); n = np.ceil((hi - lo) / H).astype(int); print(n, n.prod() / 1e6)
f = np.empty(n, 'f4'); ys, zs = lo[1] + np.arange(n[1]) * H, lo[2] + np.arange(n[2]) * H
def full(p): return np.minimum(np.minimum(skin(p, body(p)), gold(p)), plinth(p))
for i in range(0, n[0], 8):
    xs = lo[0] + np.arange(i, min(n[0], i + 8)) * H; g = np.stack(np.meshgrid(xs, ys, zs, indexing='ij'), -1).astype('f4'); f[i:i + 8] = full(g)
v, t, nr, _ = marching_cubes(f, 0, spacing=(H,) * 3, allow_degenerate=False); v = v.astype('f4') + lo; print(len(v), len(t))
# which part each point belongs to, and hair along it
b = body(v); s = skin(v, b); g = np.minimum(gold(v), plinth(v)); bare = np.clip((np.abs(s - b)) / .004, 0, 1); metal = (g < s + 1e-4)
face = np.exp(-(((v[:, 0]) / .085) ** 2 + ((v[:, 1] - .755) / .085) ** 2) ** 3) * (v[:, 2] > .06); eyes = np.minimum(*[np.linalg.norm(v - V(k * .046, .791, .099), axis=1) for k in (-1, 1)]) < .0233
rng = np.random.default_rng(4); N = gaussian_filter(rng.standard_normal((96, 96, 96)), .75, mode='wrap'); N /= N.std()
hair, W = np.zeros(len(v)), np.zeros(len(v))
flow = [(cap(v, *x), V(*x[1]) - V(*x[0])) for x in [*R.values(), *L.values(), *LEGS.values()]] + [(egg(v, *BODY[k]), V(0, -1, 0)) for k in ('hips', 'belly', 'chest', 'jowl')] + [(egg(v, *BODY['skull']), V(0, .35, -1))]
for d, u in flow:
    u = u / np.linalg.norm(u); w = np.exp(-np.clip(d, 0, .2) / .008); a = v @ u; c = v - a[:, None] * u; k = np.cross(u, V(.3, .2, .9)); k /= np.linalg.norm(k); m = np.cross(u, k)
    wob = map_coordinates(N, (v * 14 % 96).T, order=1, mode='grid-wrap') * .006
    q = np.stack([a * 34, (c @ k + wob) * 175, (c @ m + wob) * 175]); hair += w * (map_coordinates(N, q % 96, order=1, mode='grid-wrap') + .6 * map_coordinates(N, (q * .45 + 31) % 96, order=1, mode='grid-wrap')); W += w
hair = np.clip(hair / np.maximum(W, 1e-6), -2.2, 2.2); amount = (1 - bare) * (1 - np.clip(face * 1.3, 0, 1)) * ~metal * ~eyes
grad = nr / np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9); probe = np.sign((full(v[:2000] + grad[:2000] * .003)).mean()); v2 = v + grad * probe * (hair * .0021 * amount)[:, None]
v2[:, 1] += LIFT
np.savez(OUT, v=v2, t=t if probe < 0 else t, hair=(hair * amount).astype('f4'), metal=metal, eyes=eyes, bare=np.maximum(bare, face).astype('f4'))
print(v2.min(0), v2.max(0))
