import { describe, expect, it } from 'vitest';
import { slideBoost } from '../../src/game/movement';

describe('slide', () => {
  it.each([[0, -6], [6, 0], [-4, 4], [0, 6]])('keeps the direction of (%d, %d) and speeds up', (x, z) => {
    const vel = { x, z };
    slideBoost(vel, 11);
    expect(Math.hypot(vel.x, vel.z)).toBeCloseTo(11);
    expect(Math.atan2(vel.x, vel.z)).toBeCloseTo(Math.atan2(x, z));
  });
  it('never slows you down, and does nothing from a standstill', () => {
    const fast = { x: 14, z: 0 };
    slideBoost(fast, 11);
    expect(fast.x).toBeCloseTo(14);
    const still = { x: 0, z: 0 };
    slideBoost(still, 11);
    expect(still).toEqual({ x: 0, z: 0 });
  });
});
