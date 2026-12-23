import { describe, expect, it } from 'vitest';
import { aliveCap, spawnInterval, waveSize } from '../../src/game/waves';

describe('wave progression', () => {
  it('starts small and keeps growing', () => {
    expect(waveSize(1)).toBe(14);
    expect(aliveCap(1)).toBe(12);
    for (let w = 2; w <= 15; w++) {
      expect(waveSize(w)).toBeGreaterThan(waveSize(w - 1));
      expect(spawnInterval(w, 0)).toBeLessThanOrEqual(spawnInterval(w - 1, 0));
    }
  });
  it('speeds up within a wave', () => {
    expect(spawnInterval(3, 1)).toBeLessThan(spawnInterval(3, 0));
  });
});
