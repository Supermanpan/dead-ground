import { describe, expect, it } from 'vitest';
import { MATCH_GUNS, ZEUS, gunIndex } from '../../src/game/arsenal';
import { aimSpread } from '../../src/combat/ballistics';
import { BUY_ITEMS } from '../../src/modes/defuseRules';
import { pvpDamage } from '../../src/modes/ffaRules';
import { KNIFE, NADE, PISTOL, bestGun, hasRoom, nextSlot, noGuns, slotWeapon, takeGun, withoutGun } from '../../src/modes/loadout';
import { SPRINT_CALM, SPRINT_FEEL, easeSprint, shape } from '../../src/render/sprintFeel';

const [AK, NOVA, MP5, AWP] = [0, 1, 3, 4];

describe('defusal loadout', () => {
  it('carries one main gun, and a new one takes its place', () => {
    const g = takeGun(noGuns(), AK).guns;
    expect(g).toEqual({ ...noGuns(), primary: AK });
    expect(takeGun(g, AK)).toEqual({ guns: g, dropped: null });
    expect(takeGun(g, AWP)).toEqual({ guns: { ...noGuns(), primary: AWP }, dropped: AK });
    expect([hasRoom(g, MP5), hasRoom(noGuns(), NOVA)]).toEqual([false, true]);
  });
  it('can drop everything, the starting pistol too', () => {
    let g = takeGun(takeGun(takeGun(noGuns(), AK).guns, gunIndex('deagle')).guns, ZEUS).guns;
    for (const gun of [AK, gunIndex('deagle'), ZEUS]) g = withoutGun(g, gun);
    expect(g).toEqual({ ...noGuns(), pistol: null });
    g = withoutGun(noGuns(), PISTOL);
    expect([bestGun(g), slotWeapon(g, '2', 0), nextSlot(g, KNIFE, 1, 0)]).toEqual([KNIFE, null, KNIFE]);
    expect(takeGun(g, PISTOL)).toEqual({ guns: noGuns(), dropped: null });
  });
  it('puts everything on its number key', () => {
    const g = { ...noGuns(), primary: AK };
    expect(['1', '2', '3', '4', '5'].map((k) => slotWeapon(g, k, 2))).toEqual([AK, PISTOL, KNIFE, NADE, null]);
    expect(slotWeapon(g, '4', 0)).toBeNull();
    expect(nextSlot(g, AK, 1, 0)).toBe(PISTOL);
    expect(nextSlot(g, AK, -1, 0)).toBe(KNIFE); // wraps past the empty slots
    expect(bestGun(noGuns())).toBe(PISTOL);
  });
});

describe('the full arsenal', () => {
  const deagle = gunIndex('deagle');
  it('keeps pistols and the Zeus out of the main slots', () => {
    const g = takeGun(takeGun(noGuns(), deagle).guns, ZEUS).guns;
    expect(g).toEqual({ pistol: deagle, primary: null, zeus: true });
    expect(takeGun(g, gunIndex('p250')).dropped).toBe(deagle);
    expect(slotWeapon(g, '2', 0)).toBe(deagle);
    expect([slotWeapon(g, '3', 0), slotWeapon(g, '3', 0, KNIFE)]).toEqual([KNIFE, ZEUS]);
  });
  it('gives every gun on sale complete numbers', () => {
    for (const g of MATCH_GUNS) {
      expect(pvpDamage(g.id, 3, { body: 1 }), g.id).toBeGreaterThan(10);
      expect(pvpDamage(g.id, 60, { body: 1 }), g.id).toBeLessThanOrEqual(pvpDamage(g.id, 3, { body: 1 }));
      expect(BUY_ITEMS.find((i) => i.id === g.id)?.gun, g.id).toBe(gunIndex(g.id));
      expect(aimSpread(g.id, { ads: 1, speed: 0, air: false, crouch: false, bloom: 0 })).toBeLessThan(aimSpread(g.id, { ads: 0, speed: 1, air: false, crouch: false, bloom: 0 }));
    }
    expect(new Set(BUY_ITEMS.map((i) => i.id)).size).toBe(BUY_ITEMS.length);
    expect(pvpDamage('zeus', 8, { body: 1 })).toBe(0);
  });
});

describe('sprint view', () => {
  it('never changes the view by more than a sliver in one frame', () => {
    for (const f of [SPRINT_CALM, SPRINT_FEEL]) {
      let k = 0;
      let last = 0;
      for (let i = 0; i < 90; i++) {
        k = easeSprint(k, i < 60, 1 / 60, f);
        const fov = f.fov * shape(k);
        expect(Math.abs(fov - last)).toBeLessThan(0.6);
        last = fov;
        if (i === 59) expect(k).toBe(1);
      }
      expect(k).toBeCloseTo(0);
    }
  });
});
