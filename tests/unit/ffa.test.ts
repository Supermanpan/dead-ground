import { describe, expect, it } from 'vitest';
import { flashBlind } from '../../src/combat/nades';
import { blastDamage, pickSpawn, knifeDamage, pvpDamage, standings } from '../../src/modes/ffaRules';

describe('free-for-all rules', () => {
  it('kills in three or four rifle hits and one sniper hit', () => {
    expect(pvpDamage('rifle', 5, { body: 3 })).toBeGreaterThanOrEqual(100);
    expect(pvpDamage('rifle', 60, { body: 3 })).toBeLessThan(100);
    expect(pvpDamage('sniper', 50, { body: 1 })).toBeGreaterThanOrEqual(100);
    expect(pvpDamage('nothing', 5, { head: 1, body: 1 })).toBe(0);
    expect(blastDamage(0)).toBeGreaterThan(100);
    expect(blastDamage(12)).toBe(0);
    expect(blastDamage(2)).toBeGreaterThan(100); // close by: dead
    expect(blastDamage(3.5)).toBeLessThan(100);
    expect(blastDamage(9)).toBeLessThan(blastDamage(6));
  });
  it('spawns away from enemies and ranks by kills', () => {
    const spawns = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 20, z: 0 }, { x: 30, z: 0 }];
    expect(pickSpawn(spawns, [{ x: 0, z: 0 }], 0)).toEqual({ x: 30, z: 0 });
    expect(standings([{ id: 'a', kills: 1, deaths: 0 }, { id: 'b', kills: 3, deaths: 2 }])[0]!.id).toBe('b');
  });
});

describe('Counter-Strike 2 damage to somebody without armour', () => {
  it('matches the game: weapon, distance and where it lands', () => {
    expect(pvpDamage('rifle', 0, { body: 1 })).toBe(36);
    expect(pvpDamage('rifle', 0, { head: 1 })).toBe(144);
    expect(pvpDamage('rifle', 0, { stomach: 1 })).toBe(45);
    expect(pvpDamage('rifle', 0, { leg: 1 })).toBe(27);
    expect(pvpDamage('rifle', 12.7, { body: 1 })).toBe(35); // 0.98 for every 500 units
    expect(pvpDamage('sniper', 30, { body: 1 })).toBeGreaterThan(100);
    expect(pvpDamage('sniper', 0, { leg: 1 })).toBe(86); // the AWP does not kill through the leg
    expect(pvpDamage('pistol', 0, { head: 1 })).toBe(140);
    expect(pvpDamage('m4a1s', 0, { head: 1 })).toBe(132);
    expect(pvpDamage('shotgun', 25.4, { body: 1 })).toBe(12);
    expect([knifeDamage(false, false), knifeDamage(true, false), knifeDamage(false, true), knifeDamage(true, true)]).toEqual([40, 65, 90, 180]);
  });
});

describe('flashbang', () => {
  it('blinds from far away and for a long time, less from the side and hardly with your back to it', () => {
    const near = flashBlind(8, 1), far = flashBlind(40, 1);
    expect(near.hold + near.fade).toBeCloseTo(4.34, 1);
    expect(far.hold + far.fade).toBeGreaterThan(2.1);
    expect(flashBlind(8, 0).hold).toBeLessThan(near.hold / 2);
    expect(flashBlind(8, -1).hold).toBeLessThan(0.2);
    expect(flashBlind(70, 1).fade).toBe(0);
  });
});
