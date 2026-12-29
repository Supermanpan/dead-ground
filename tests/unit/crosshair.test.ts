import { describe, expect, it } from 'vitest';
import { CLASSIC, PRESETS, clean, fromCode, reach, toCode } from '../../src/ui/crosshair';

describe('crosshair', () => {
  it('starts as the classic one and repairs a damaged save', () => {
    expect(clean(null)).toEqual(CLASSIC);
    expect(clean({ color: 'red;}', length: 900, gap: -4, width: 'x', opacity: 0 })).toEqual({ ...CLASSIC, length: 30, gap: 0, opacity: 20 });
  });
  it('can never be left with nothing to see', () => {
    expect(clean({ length: 0, dot: 0, circle: 0 }).dot).toBeGreaterThan(0);
  });
  it('goes through a share code unchanged', () => {
    for (const p of PRESETS) {
      const c = clean({ ...CLASSIC, ...p.look, color: '#12ab9f' });
      expect(fromCode(' ' + toCode(c) + ' ')).toEqual(c);
    }
  });
  it('refuses text that is not a code', () => {
    for (const t of ['', 'hello', 'DG-zzzzzz-9-2-5-2-0-1-100-1-1', 'DG-7dff5e-9-2-5']) expect(fromCode(t)).toBeNull();
  });
  it('opens with the spread only when it is set to', () => {
    expect(reach(CLASSIC, 0)).toBe(5);
    expect(reach(CLASSIC, 0.02)).toBeCloseTo(26);
    expect(reach({ ...CLASSIC, moves: false }, 0.02)).toBe(5);
  });
});
