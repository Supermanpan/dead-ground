// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { clamp, fmtTime, lerp, randi } from '../../src/core/utils';

describe('utils', () => {
  it('formats run time as m:ss', () => {
    expect(fmtTime(0)).toBe('0:00');
    expect(fmtTime(65.9)).toBe('1:05');
  });
  it('clamps and interpolates', () => {
    expect(clamp(200, 0, 150)).toBe(150);
    expect(clamp(-1, 0, 150)).toBe(0);
    expect(lerp(10, 20, 0.5)).toBe(15);
  });
  it('randi stays inside its inclusive range', () => {
    for (let i = 0; i < 500; i++) {
      const n = randi(1, 3);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(3);
    }
  });
});
