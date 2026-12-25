import { describe, expect, it } from 'vitest';
import { aimSpread, recoilKick, settled } from '../../src/combat/ballistics';
import { MOVE, airMove, clipVelocity, groundMove, runSpeed, type Velocity } from '../../src/game/movement';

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
  it('gains speed by strafing with the turn, without forward', () => {
    const top = runSpeed('katana');
    const vel = { x: 0, z: -top };
    for (let i = 0; i < 90; i++) {
      // the wish direction stays at right angles to travel, as when A/D follows the mouse
      const s = Math.hypot(vel.x, vel.z);
      airMove(vel, -vel.z / s, vel.x / s, top, 1 / 128);
    }
    expect(Math.hypot(vel.x, vel.z)).toBeGreaterThan(top * 1.15);
    expect(Math.abs(vel.x)).toBeGreaterThan(1); // and the path curved
  });
  it('gains nothing from holding forward in the air at speed', () => {
    const vel = { x: 0, z: -5 };
    airMove(vel, 0, -1, 5, 0.1);
    expect(vel.z).toBe(-5);
  });
  it('can be retuned while running', () => {
    const before = runSpeed('rifle');
    MOVE.maxGroundSpeed = 500;
    expect(runSpeed('rifle')).toBeCloseTo(before * 2);
    MOVE.maxGroundSpeed = 250;
  });
  it('loses only the speed that points into a wall', () => {
    const vel = { x: 3, z: -4 };
    clipVelocity(vel, 0, 0.1);
    expect(vel).toEqual({ x: 3, z: 0 });
  });
});

describe('ballistics', () => {
  const stance = { ads: 0, speed: 0, air: false, crouch: false, bloom: 0 };
  it('is loose from the hip and tight down the sights, even on the move', () => {
    expect(aimSpread('rifle', stance)).toBeGreaterThan(0.02);
    expect(aimSpread('rifle', { ...stance, ads: 1, speed: 1 })).toBeLessThan(0.006);
  });
  it('puts the first shot from the hip within 5% of the full cone, and loosens in a burst', () => {
    for (const id of ['rifle', 'pistol', 'smg', 'lmg']) {
      const loose = aimSpread(id, stance);
      expect(aimSpread(id, { ...stance, settled: 1 })).toBeCloseTo(loose * 0.05);
      expect(aimSpread(id, { ...stance, settled: settled(0.1) })).toBe(loose); // still firing
    }
    expect(settled(0.5)).toBe(1);
    expect(aimSpread('pistol', { ...stance, ads: 1, settled: 1 })).toBeLessThanOrEqual(aimSpread('pistol', { ...stance, settled: 1 }));
  });
  it('recoil climbs, is steadier aimed, and repeats exactly', () => {
    expect(recoilKick('rifle', 3, 0).pitch).toBeGreaterThan(0);
    expect(recoilKick('rifle', 3, 1).pitch).toBeLessThan(recoilKick('rifle', 3, 0).pitch);
    expect(recoilKick('rifle', 3, 0)).toEqual(recoilKick('rifle', 3, 0));
  });
});
