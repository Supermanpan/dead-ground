"""Every gun that has been rebuilt from scratch, with the spot its magazine turns about in the game."""
from gear import ATTACH, GEAR, GRENADES
from heavies import HEAVIES
from pistols import PISTOLS
from rifles import RIFLES
from smgs import SMGS

PIVOT = {**{k: (0, -.078, .055) for k in PISTOLS}, 'r8': (0, .0344, -.0276),
         'm4a4': (0, -.125, -.092), 'm4a1s': (0, -.15, -.1), 'famas': (0, -.14, .16), 'aug': (0, -.175, .2), 'scar20': (0, -.145, -.17),
         'smg': (0, -.17, -.13), 'mp7': (0, -.19, 0), 'mp9': (0, -.18, .02), 'ump45': (0, -.17, -.175), 'p90': (0, .046, .09), 'bizon': (0, -.05, -.2),
         'shotgun': (0, .036, -.045), 'xm1014': (0, .032, -.045), 'mag7': (0, -.16, .175), 'sniper': (0, -.05, -.125), 'ssg08': (0, -.05, -.105), 'lmg': (0, -.115, -.2), 'negev': (0, -.115, -.16), 'launcher': (0, .034, -.13), 'zeus': (0, .025, -.12)}
NEW = {k: (f, PIVOT.get(k, (0, 0, 0))) for k, f in {**PISTOLS, **RIFLES, **SMGS, **HEAVIES, **{k: GEAR[k] for k in ('knife', 'katana', 'zeus', 'nade')}}.items()}
SIGHTS = {k: (GEAR[k], (0, 0, 0)) for k in ('reddot', 'optic', 'attach')}
KEEP = {'nade': GRENADES, 'attach': ATTACH}
