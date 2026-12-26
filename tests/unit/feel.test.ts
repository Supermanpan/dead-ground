import { describe, expect, it } from 'vitest';
import { aimSpread, recoilKick, settled, shotKick } from '../../src/combat/ballistics';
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
  it('from the hip is steady standing still and loose on the move; aiming only helps a little on the move', () => {
    expect(aimSpread('rifle', stance)).toBeLessThan(0.01);
    expect(aimSpread('rifle', { ...stance, speed: 1 })).toBeGreaterThan(0.17);
    expect(aimSpread('sniper', stance)).toBeGreaterThan(0.08); // no scope, no chance
    expect(aimSpread('shotgun', stance)).toBe(0.055);
    expect(aimSpread('rifle', { ...stance, ads: 1 })).toBeLessThan(0.006);
  });
  it('spoils the first shot of a runner too, until he has almost stopped', () => {
    const first = (speed: number, ads = 0) => aimSpread('rifle', { ...stance, ads, speed, settled: 1 });
    expect(first(0.33)).toBe(first(0)); // a counter-strafe gets you here
    expect(first(0.5)).toBeGreaterThan(0.1); // and it goes wrong at once above it
    expect(first(1)).toBeGreaterThan(first(0) * 50);
    expect(first(1, 1)).toBeGreaterThan(0.05); // sights do not make a runner a marksman
    expect(aimSpread('mp9', { ...stance, speed: 1, settled: 1 })).toBeLessThan(first(1) / 4); // SMGs are for running
  });
  it('puts the first shot from the hip almost exactly on the crosshair, and loosens in a burst', () => {
    for (const id of ['rifle', 'pistol', 'smg', 'lmg']) {
      const loose = aimSpread(id, stance);
      expect(aimSpread(id, { ...stance, settled: 1 })).toBeLessThan(0.003);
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
  it('leaves aimed fire exactly as it was', () => {
    for (const id of ['rifle', 'm4a4', 'smg', 'pistol', 'shotgun', 'sniper', 'negev'])
      for (const i of [0, 1, 9, 25]) expect(shotKick(id, i, i, 1)).toEqual({ view: recoilKick(id, i, 1), extra: { yaw: 0, pitch: 0 } });
    expect(aimSpread('rifle', { ...stance, ads: 1 })).toBeCloseTo(0.0015);
  });
  it('sprays from the hip along a path: up first, then across, the same every time', () => {
    const path = (id: string, n: number) => {
      const at = { x: 0, y: 0, seen: 0 };
      const all = [{ ...at }];
      for (let i = 0; i < n; i++) {
        const k = shotKick(id, i, i, 0);
        at.x -= k.view.yaw + k.extra.yaw;
        at.y += k.view.pitch + k.extra.pitch;
        at.seen += k.view.pitch;
        all.push({ ...at });
      }
      return all;
    };
    const ak = path('rifle', 29);
    expect(ak[8]!.y).toBeGreaterThan(Math.abs(ak[8]!.x) * 5);
    expect(ak[29]!.y - ak[12]!.y).toBeLessThan(ak[8]!.y * 0.35); // it stops climbing
    const across = ak.slice(9).map((p) => p.x);
    expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan(0.08);
    expect(ak[8]!.seen).toBeLessThan(ak[8]!.y * 0.6); // the bullets go higher than the view
    expect(path('rifle', 29)).toEqual(ak);
    const negev = path('negev', 149); // a long belt must not wander off
    expect(Math.max(...negev.map((p) => Math.abs(p.x)))).toBeLessThan(0.25);
    expect(negev[149]!.y).toBeLessThan(0.3);
  });
});
