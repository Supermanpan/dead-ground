import { describe, expect, it } from 'vitest';
import { TAG_FLOOR, TAG_RECOVERY, tagKeep, tagged } from '../../src/modes/ffaRules';

describe('tagging', () => {
  it('holds you more the heavier the gun', () => {
    expect(tagKeep('sniper', 115)).toBeLessThan(tagKeep('rifle', 36));
    expect(tagKeep('rifle', 36)).toBeLessThan(tagKeep('smg', 28));
    expect(tagKeep('smg', 28)).toBeLessThan(tagKeep('pistol', 35));
    for (const id of ['m4a4', 'negev', 'deagle', 'mp7', 'xm1014', 'he', 'knife', 'something new']) {
      expect(tagKeep(id, 30)).toBeGreaterThanOrEqual(TAG_FLOOR);
      expect(tagKeep(id, 30)).toBeLessThan(0.8);
    }
  });
  it('a graze holds less, a spray holds down, and nobody is frozen', () => {
    expect(tagKeep('rifle', 8)).toBeGreaterThan(tagKeep('rifle', 36));
    let now = tagged(1, tagKeep('rifle', 36));
    expect(now).toBeCloseTo(0.45);
    const again = tagged(now, tagKeep('rifle', 36));
    expect(again).toBeLessThan(now);
    for (let i = 0; i < 20; i++) now = tagged(now, 0.35);
    expect(now).toBe(TAG_FLOOR);
  });
  it('a lighter hit never speeds you up, and it wears off in a second or two', () => {
    expect(tagged(0.4, 0.65)).toBeLessThanOrEqual(0.4);
    expect((1 - 0.45) / TAG_RECOVERY).toBeLessThan(1.6);
  });
});
