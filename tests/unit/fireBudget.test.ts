import { describe, expect, it } from 'vitest';
import { mayFire, type Budget } from '../../src/net/fireBudget';

const count = (times: number[], rate: number) => {
  const b: Record<string, Budget> = {};
  return times.filter((t) => mayFire(b, 'ann', t, rate)).length;
};
describe('fire budget', () => {
  it('takes every shot of a steady burst', () => {
    expect(count(Array.from({ length: 60 }, (_, i) => i * 0.1), 10)).toBe(60);
  });
  it('takes shots that were held up and arrive all at once', () => {
    const late = Array.from({ length: 60 }, (_, i) => (i >= 20 && i < 30 ? 3 : i * 0.1)); // a second of nothing, then ten together
    expect(count(late, 10)).toBe(60);
  });
  it('stops a gun that fires far too fast', () => {
    expect(count(Array.from({ length: 1000 }, (_, i) => i * 0.01), 10)).toBeLessThan(145); // 10 seconds at ten times the rate
  });
  it('keeps players apart', () => {
    const b: Record<string, Budget> = {};
    for (let i = 0; i < 20; i++) mayFire(b, 'ann', 0, 1);
    expect(mayFire(b, 'ann', 0, 1)).toBe(false);
    expect(mayFire(b, 'bob', 0, 1)).toBe(true);
  });
});
