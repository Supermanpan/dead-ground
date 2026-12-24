import { describe, expect, it } from 'vitest';
import { canHandOver, cleanWear, pickNade, startKit } from '../../src/modes/freeKit';
import { MATCH_GUNS } from '../../src/game/arsenal';
import { GUN_PRICES } from '../../src/game/economy';
import { fits, ATTACHMENTS } from '../../src/game/attachments';

const bag = { he: 0, flash: 0, smoke: 0, molotov: 0, decoy: 0 };

describe('free-for-all kit', () => {
  it('starts with a rifle and a pistol', () => {
    expect(startKit().guns).toMatchObject({ primary: 0, pistol: 2, extra: null });
  });
  it('adds a grenade, and puts it back when you have the most of that kind', () => {
    const one = pickNade(bag, 'flash')!;
    const two = pickNade(one, 'flash')!;
    expect([one.flash, two.flash, pickNade(two, 'flash')!.flash]).toEqual([1, 2, 0]);
  });
  it('holds four at most', () => {
    expect(pickNade({ he: 1, flash: 2, smoke: 1, molotov: 0, decoy: 0 }, 'molotov')).toBeNull();
  });
  it('hands over one bag per life', () => {
    expect(canHandOver({ ...bag, he: 1 }, 'he')).toBe(false);
    expect(canHandOver({ ...bag, he: 1 }, 'smoke')).toBe(true);
    expect(canHandOver({ he: 1, flash: 2, smoke: 1, molotov: 0, decoy: 0 }, 'molotov')).toBe(false);
  });
  it('ignores nonsense armour from the network', () => {
    expect([cleanWear('helmet'), cleanWear('tank'), cleanWear(undefined)]).toEqual(['helmet', '', '']);
  });
});

describe('zombie prices', () => {
  it('prices every gun and gives it spare rounds', () => {
    MATCH_GUNS.forEach((g) => expect(GUN_PRICES[g.id], g.id).toBeGreaterThan(0));
  });
  it('keeps grips off pistols and everything off the Zeus', () => {
    const grip = ATTACHMENTS.find((a) => a.id === 'grip')!;
    expect([fits('deagle', grip), fits('m4a4', grip)]).toEqual([false, true]);
    expect(ATTACHMENTS.some((a) => fits('zeus', a))).toBe(false);
  });
});
