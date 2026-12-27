"""The red dot sight, and magazines for the guns that keep their first bodies."""
import math

import bmesh
from kit import *
from kit import _object, _ring
from guns import pistolmag, sniper_mag, ssg_mag


def ringed(steps, y, mat, n=32):
    """An open tube: (z, outer radius, inner radius) from back to front."""
    bm = bmesh.new()
    rings = [_ring(bm, r, y, z, 0, n) for z, r, _ in steps] + [_ring(bm, q, y, z, 0, n) for z, _, q in steps[::-1]]
    for a, b in zip(rings, rings[1:] + rings[:1]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    return add(_object(bm, mat, .0006, 1))


def reddot():
    # y = 0 is where it stands on the gun, the middle of the glass is at .036
    P([(.026, .0), (.026, .008, .002), (.02, .012, .003), (-.02, .012, .003), (-.026, .008, .002), (-.026, .0)], .024, 'metal', .0015)
    P([(.02, .001), (.02, .0075, .002), (-.02, .0075, .002), (-.02, .001)], .031, 'metal', .002)
    for z in (-.012, .012):
        pin(z, .0045, .0036, .035, 'steel')
    P([(.014, .01), (.011, .02, .003), (-.011, .02, .003), (-.014, .01)], .016, 'metal', .0015)
    ringed([(.021, .0196, .0178), (.019, .0206, .0176), (.012, .0206, .0176), (.0105, .0198, .0176), (-.0105, .0198, .0176), (-.012, .0206, .0176), (-.022, .0206, .0176), (-.0235, .0198, .0178)], .036, 'metal')
    up(0, .002, .054, .0625, .0085, 'grey', 18)
    pin(.002, .036, .0095, .012, 'grey', .0225, 18)
    pin(.002, .036, .007, .006, 'metal', .0295, 14)


MAGAZINES = {'pistol': (lambda: pistolmag(.032), (0, -.11, .055)), 'cz75': (lambda: pistolmag(.029), (0, -.11, .055)), 'deagle': (lambda: pistolmag(.039), (0, -.11, .055)),
             'sniper': (sniper_mag, (0, -.08, -.055)), 'ssg08': (ssg_mag, (0, -.07, -.05))}


def magazines():
    for name, (draw, _) in MAGAZINES.items():
        part(name)
        draw()


SIGHTS = {'reddot': (reddot, (0, 0, 0)), 'mags': (magazines, (0, 0, 0))}
