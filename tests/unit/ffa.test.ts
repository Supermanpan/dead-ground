import { describe, expect, it } from 'vitest';
import { blastDamage, pickSpawn, pvpDamage, standings } from '../../src/modes/ffaRules';

describe('free-for-all rules', () => {
  it('kills in three or four rifle hits and one sniper hit', () => {
    expect(pvpDamage('rifle', 5, 0, 3)).toBeGreaterThanOrEqual(100);
    expect(pvpDamage('rifle', 60, 0, 3)).toBeLessThan(100);
    expect(pvpDamage('sniper', 50, 0, 1)).toBeGreaterThanOrEqual(100);
    expect(pvpDamage('nothing', 5, 1, 1)).toBe(0);
    expect(blastDamage(0)).toBeGreaterThan(100);
    expect(blastDamage(9)).toBe(0);
  });
  it('spawns away from enemies and ranks by kills', () => {
    const spawns = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 20, z: 0 }, { x: 30, z: 0 }];
    expect(pickSpawn(spawns, [{ x: 0, z: 0 }], 0)).toEqual({ x: 30, z: 0 });
    expect(standings([{ id: 'a', kills: 1, deaths: 0 }, { id: 'b', kills: 3, deaths: 2 }])[0]!.id).toBe('b');
  });
});
