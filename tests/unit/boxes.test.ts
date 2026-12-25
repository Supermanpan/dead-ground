import { describe, expect, it } from 'vitest';
import { boxNormal, rayBox } from '../../src/game/boxes.js';
import { PROP_BOXES, PROP_SIZE } from '../../src/modes/infernoLayout';

describe('collision boxes', () => {
  it('know which way a turned face looks', () => {
    const b = { x: 2, z: 3, hw: 1, hd: 0.5, h: 1, y0: 0, yaw: Math.PI / 2 };
    const o = { x: 9, y: 0.5, z: 3 }, d = { x: -1, y: 0, z: 0 };
    const t = rayBox(o, d, b);
    expect(t).toBeCloseTo(6.5);
    const n = boxNormal(b, o.x - t, 0.5, 3);
    expect(n[0]).toBeCloseTo(1);
    expect(n[2]).toBeCloseTo(0);
    expect(boxNormal(b, 2, 1, 3)).toEqual([0, 1, 0]);
  });
  it('of every Cinder Village prop stay within the room it was given', () => {
    for (const [kind, boxes] of Object.entries(PROP_BOXES)) {
      const size = PROP_SIZE[kind as keyof typeof PROP_SIZE];
      for (const [x, z, w, d, top, bottom = 0] of boxes) {
        expect(Math.abs(x) + w / 2, kind).toBeLessThanOrEqual(size[0] / 2 + 0.15);
        expect(Math.abs(z) + d / 2, kind).toBeLessThanOrEqual(size[1] / 2 + 0.75);
        expect(top).toBeGreaterThan(bottom);
      }
    }
  });
});
