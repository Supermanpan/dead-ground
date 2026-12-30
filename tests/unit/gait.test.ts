import { describe, expect, it } from 'vitest';
import { cadence, duty, flow, footPhase, hipTurn, spring, swing } from '../../src/render/gait';
import { LOOKS, drawLooks, lookOf } from '../../src/net/looks';

describe('walking and running', () => {
  it('takes quicker steps and spends less time on the ground the faster it goes', () => {
    for (let v = 0.5; v < 11; v += 0.5) {
      expect(cadence(v + 0.5)).toBeGreaterThan(cadence(v));
      expect(duty(v + 0.5)).toBeLessThanOrEqual(duty(v));
    }
    expect(duty(1.2)).toBeGreaterThan(0.5); // walking: always a foot on the ground
    expect(duty(6)).toBeLessThan(0.5); // running: both in the air for a moment
  });
  it('never asks a leg for more than it can reach', () => {
    for (let v = 0.5; v < 11; v += 0.25) expect((v * duty(v)) / cadence(v)).toBeLessThan(1.12);
  });
  it('moves a foot from where it left to where it lands', () => {
    for (const fast of [0, 0.5, 1]) {
      expect(swing(0, fast)).toBe(0);
      expect(swing(1, fast)).toBe(1);
      for (let k = 0; k < 1; k += 0.05) expect(swing(k + 0.05, fast)).toBeGreaterThanOrEqual(swing(k, fast) - 1e-9);
    }
    expect(footPhase(0.1, 0.4)).toEqual({ down: true, k: 0.25 });
    expect(footPhase(1.7, 0.4).k).toBeCloseTo(0.5);
  });
  it('turns the hips part of the way, and the short way round when backing up', () => {
    expect(hipTurn(0, false)).toBe(0);
    expect(hipTurn(Math.PI / 2, false)).toBeGreaterThan(0.5);
    expect(Math.abs(hipTurn(Math.PI, true))).toBeLessThan(1e-9);
    expect(hipTurn(Math.PI * 0.75, true)).toBeLessThan(0);
  });
  it('settles springs and draws lines without corners', () => {
    let x = 1, v = 0;
    for (let i = 0; i < 60; i++) { [x, v] = spring(x, v, 0, 12, 1 / 60); expect(x).toBeGreaterThan(-1e-6); }
    expect(x).toBeLessThan(0.01);
    const keys = [[0, 0], [0.5, 1], [1, 0.4]];
    expect(flow(keys, -1)).toEqual([0]);
    expect(flow(keys, 0.5)[0]).toBeCloseTo(1);
    expect(flow(keys, 2)).toEqual([0.4]);
  });
});

describe('who you are in Free For All', () => {
  it('is a fair toss that everybody sees the same way', () => {
    const ids = Array.from({ length: 10 }, (_, i) => (i ? `p${i}_x${i * 7}q` : 'p0'));
    const count = new Map<string, number>();
    let same = 0;
    for (let d = 0; d < 400; d++) {
      const draw = drawLooks(), cast = ids.map((id) => lookOf(id, draw));
      expect(ids.map((id) => lookOf(id, draw))).toEqual(cast);
      for (const c of cast) count.set(c, (count.get(c) ?? 0) + 1);
      if (cast[0] === cast[1]) same++;
    }
    for (const l of LOOKS) expect(count.get(l)! / 4000).toBeGreaterThan(0.44);
    expect(same).toBeGreaterThan(140);
    expect(same).toBeLessThan(260);
  });
});
