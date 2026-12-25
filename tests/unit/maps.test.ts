import { describe, expect, it } from 'vitest';
import { defuseLayout, ffaSpawns, layoutFor, mapId, mapName, spawnHeight } from '../../src/modes/layouts';

describe('maps', () => {
  it('offers Cinder Village only in Bomb Defusal', () => {
    expect(mapName('defuse', 'classic')).toBe('Cinder Village');
    expect(mapId('classic', 'ffa')).toBe('duneside');
    expect(mapName('ffa', 'classic')).toBe('Duneside');
  });
  it('moves anyone who had a deleted map saved to one that exists', () => {
    for (const gone of ['sandgate', 'dustbowl', null, undefined, 7]) {
      expect(mapId(gone, 'ffa')).toBe('duneside');
      expect(mapId(gone, 'defuse')).toBe('classic');
    }
    expect(ffaSpawns('sandgate').length).toBeGreaterThan(8);
    expect(defuseLayout('sandgate').SPAWNS.t.length).toBe(5);
    expect(layoutFor('ffa', 'sandgate')).toBe(layoutFor('ffa', 'duneside'));
    expect(spawnHeight('classic', 5, 5)).toBe(0);
  });
});
