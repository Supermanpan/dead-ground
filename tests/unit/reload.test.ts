import { describe, expect, it } from 'vitest';
import { reloadPose } from '../../src/render/reloadAnim';

describe('reload animation', () => {
  it.each(['rifle', 'shotgun', 'pistol', 'smg', 'sniper', 'lmg', 'launcher'])('%s starts and ends at rest and moves in between', (id) => {
    for (const p of [0, 0.999999]) {
      const pose = reloadPose(id, p);
      expect(Math.abs(pose.mag) + Math.abs(pose.action) + Math.abs(pose.rot[2])).toBeLessThan(0.01);
    }
    const moved = [0.2, 0.35, 0.5].map((p) => reloadPose(id, p));
    expect(Math.max(...moved.map((m) => m.mag))).toBeGreaterThan(0.5);
  });
});
