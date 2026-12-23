import { describe, expect, it } from 'vitest';
import { canCarry, nextNade, startNades } from '../../src/combat/nades';

describe('grenade bag', () => {
  it('enforces CS2 carry limits', () => {
    const bag = startNades();
    expect(canCarry(bag, 'he')).toBe(false);
    expect(canCarry(bag, 'flash')).toBe(true);
    bag.flash = 2;
    bag.smoke = 1;
    expect(canCarry(bag, 'molotov')).toBe(false); // four carried
  });
  it('cycles only through what is held', () => {
    const bag = startNades();
    expect(nextNade(bag, 'he')).toBe('flash');
    expect(nextNade(bag, 'flash')).toBe('he');
  });
});
