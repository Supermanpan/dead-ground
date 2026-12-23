import { describe, expect, it } from 'vitest';
import { aimSpread, recoilKick } from '../../src/combat/ballistics';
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
  const stance = { ads: 0, speed: 0, air: false, crouch: false, bloom: 0 };
  it('is loose from the hip and tight down the sights, even on the move', () => {
    expect(aimSpread('rifle', stance)).toBeGreaterThan(0.02);
    expect(aimSpread('rifle', { ...stance, ads: 1, speed: 1 })).toBeLessThan(0.006);
  });
  it('recoil climbs, is steadier aimed, and repeats exactly', () => {
    expect(recoilKick('rifle', 3, 0).pitch).toBeGreaterThan(0);
    expect(recoilKick('rifle', 3, 1).pitch).toBeLessThan(recoilKick('rifle', 3, 0).pitch);
    expect(recoilKick('rifle', 3, 0)).toEqual(recoilKick('rifle', 3, 0));
  });
});
