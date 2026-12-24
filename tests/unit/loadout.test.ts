import { describe, expect, it } from 'vitest';
import { KNIFE, NADE, PISTOL, bestGun, nextSlot, noGuns, slotWeapon, takeGun } from '../../src/modes/loadout';
import { SPRINT_FEELS, easeSprint, shape, sprintFeel } from '../../src/render/sprintFeel';

const [AK, NOVA, MP5, AWP] = [0, 1, 3, 4];

describe('defusal loadout', () => {
  it('fills the main slot, then the extra one, then replaces the gun in hand', () => {
    let g = takeGun(noGuns(), AK, PISTOL).guns;
    expect(takeGun(g, AK, PISTOL)).toEqual({ guns: g, dropped: null });
    g = takeGun(g, AWP, AK).guns;
    expect(g).toEqual({ primary: AK, extra: AWP });
    expect(takeGun(g, MP5, AWP)).toEqual({ guns: { primary: AK, extra: MP5 }, dropped: AWP });
    expect(takeGun(g, NOVA, PISTOL)).toEqual({ guns: { primary: NOVA, extra: AWP }, dropped: AK });
  });
  it('puts everything on its number key', () => {
    const g = { primary: AK, extra: null };
    expect(['1', '2', '3', '4', '5'].map((k) => slotWeapon(g, k, 2))).toEqual([AK, PISTOL, KNIFE, NADE, null]);
    expect(slotWeapon(g, '4', 0)).toBeNull();
    expect(nextSlot(g, AK, 1, 0)).toBe(PISTOL);
    expect(nextSlot(g, AK, -1, 0)).toBe(KNIFE); // wraps past the empty slots
    expect(bestGun(noGuns())).toBe(PISTOL);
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
