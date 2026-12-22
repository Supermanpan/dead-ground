import { describe, expect, it } from 'vitest';
import { movementSpread, sprayOffset } from '../../src/combat/ballistics';
import { airMove, groundMove, runSpeed, type Velocity } from '../../src/game/movement';

const run = (vel: Velocity, wishX: number, seconds: number, max = runSpeed('rifle')) => {
  for (let t = 0; t < seconds; t += 1 / 128) groundMove(vel, wishX, 0, max, 1 / 128);
};

describe('movement', () => {
  it('reaches but never passes the weapon run speed', () => {
    const vel = { x: 0, z: 0 };
    run(vel, 1, 2);
    expect(vel.x).toBeCloseTo(runSpeed('rifle'), 1);
    expect(vel.x).toBeLessThanOrEqual(runSpeed('rifle') + 1e-9);
  });
  it('counter-strafing gets accurate sooner than letting go', () => {
    const timeToAccurate = (wish: number) => {
      const vel = { x: runSpeed('rifle'), z: 0 };
      let t = 0;
      while (vel.x > runSpeed('rifle') * 0.34) {
        groundMove(vel, wish, 0, runSpeed('rifle'), 1 / 128);
        t += 1 / 128;
      }
      return t;
    };
    expect(timeToAccurate(-1)).toBeLessThan(timeToAccurate(0) * 0.7);
  });
  it('keeps momentum in the air', () => {
    const vel = { x: 5, z: 0 };
    airMove(vel, 0, 0, 5, 0.1);
    expect(vel.x).toBe(5);
  });
});

describe('ballistics', () => {
  it('first shot goes to the crosshair and the spray climbs', () => {
    expect(sprayOffset('rifle', 0)).toEqual({ yaw: 0, pitch: 0 });
    expect(sprayOffset('rifle', 9).pitch).toBeGreaterThan(0.08);
  });
  it('is accurate when slow and inaccurate when running', () => {
    expect(movementSpread(0.09, 1.5, 5.46, false)).toBe(0);
    expect(movementSpread(0.09, 5.46, 5.46, false)).toBeCloseTo(0.09);
    expect(movementSpread(0.09, 2.84, 5.46, true)).toBeLessThan(movementSpread(0.09, 2.84, 5.46, false));
  });
});
