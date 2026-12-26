import { describe, expect, it } from 'vitest';
import { MATCH_GUNS, ZEUS, gunIndex } from '../../src/game/arsenal';
import { aimSpread } from '../../src/combat/ballistics';
import { BUY_ITEMS } from '../../src/modes/defuseRules';
import { pvpDamage } from '../../src/modes/ffaRules';
import { KNIFE, NADE, PISTOL, bestGun, nextSlot, noGuns, slotWeapon, takeGun } from '../../src/modes/loadout';
import { SPRINT_FEELS, easeSprint, shape, sprintFeel } from '../../src/render/sprintFeel';

const [AK, NOVA, MP5, AWP] = [0, 1, 3, 4];

describe('defusal loadout', () => {
  it('fills the main slot, then the extra one, then replaces the gun in hand', () => {
    let g = takeGun(noGuns(), AK, PISTOL).guns;
    expect(takeGun(g, AK, PISTOL)).toEqual({ guns: g, dropped: null });
    g = takeGun(g, AWP, AK).guns;
    expect(g).toEqual({ ...noGuns(), primary: AK, extra: AWP });
    expect(takeGun(g, MP5, AWP)).toEqual({ guns: { ...noGuns(), primary: AK, extra: MP5 }, dropped: AWP });
    expect(takeGun(g, NOVA, PISTOL)).toEqual({ guns: { ...noGuns(), primary: NOVA, extra: AWP }, dropped: AK });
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
    const g = takeGun(takeGun(noGuns(), deagle, PISTOL).guns, ZEUS, PISTOL).guns;
    expect(g).toEqual({ pistol: deagle, primary: null, extra: null, zeus: true });
    expect(takeGun(g, gunIndex('p250'), deagle).dropped).toBe(deagle);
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
    for (const f of SPRINT_FEELS) {
      let k = 0;
      let last = 0;
      for (let i = 0; i < 90; i++) {
        k = easeSprint(k, i < 60, 1 / 60, f);
        const fov = f.fov * shape(k);
        expect(Math.abs(fov - last), f.id).toBeLessThan(0.6);
        last = fov;
        if (i === 59) expect(k).toBe(1);
      }
      expect(k).toBeCloseTo(0);
    }
    expect(sprintFeel('nonsense').id).toBe('subtle');
  });
});
