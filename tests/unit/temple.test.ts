import { describe, expect, it } from 'vitest';
import { defuseLayout, mapId, mapName, spawnHeight } from '../../src/modes/layouts';
import type { Block, Platform } from '../../src/modes/dunesideLayout';
import * as T from '../../src/modes/templeLayout';

const { obstacles, platforms, ramps } = T.solids();
const over = (b: Block | Platform, x: number, z: number, r = 0) => {
  const c = Math.cos(b.yaw ?? 0);
  const s = Math.sin(b.yaw ?? 0);
  const lx = (x - b.x) * c - (z - b.z) * s;
  const lz = (x - b.x) * s + (z - b.z) * c;
  return Math.hypot(Math.max(0, Math.abs(lx) - b.hw), Math.max(0, Math.abs(lz) - b.hd)) <= r;
};
/* the same rules as groundHeightAt and collideCircle, in plan metres and heights above the banks */
function ground(px: number, pz: number, h: number): number {
  const x = T.wx(px);
  const z = T.wz(pz);
  const y = h + T.LIFT;
  let best = 0;
  for (const p of platforms) if (p.y <= y + 0.65 && p.y > best && over(p, x, z)) best = p.y;
  for (const r of ramps) {
    if (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1) continue;
    const t = r.axis === 'x' ? (x - r.x0) / (r.x1 - r.x0) : (z - r.z0) / (r.z1 - r.z0);
    const at = r.y0 + (r.y1 - r.y0) * t;
    if (at <= y + 0.65 && at > best) best = at;
  }
  return best - T.LIFT;
}
const blocked = (px: number, pz: number, h: number) =>
  obstacles.some((o) => o.h > h + T.LIFT + 0.55 && o.y0 <= h + T.LIFT + 1.7 && over(o, T.wx(px), T.wz(pz), 0.37));

const step = 0.3;
/* flood fill over (place, height); returns how many steps away each spot is */
function reach(from: readonly [number, number], jump = 0) {
  const seen = new Map<string, { h: number; d: number }[]>();
  let queue: [number, number, number][] = [[Math.round(from[0] / step), Math.round(from[1] / step), T.planFloor(...from)]];
  for (let d = 0; queue.length; d++) {
    const next: typeof queue = [];
    for (const [i, j, h] of queue) {
      const key = `${i},${j}`;
      const had = seen.get(key) ?? [];
      if (had.some((o) => Math.abs(o.h - h) < 0.12)) continue;
      seen.set(key, [...had, { h, d }]);
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) for (const up of jump ? [0, jump] : [0]) {
        if (blocked(a * step, b * step, h + up)) continue;
        next.push([a, b, ground(a * step, b * step, h + up)]);
        break;
      }
    }
    queue = next;
  }
  return (x: number, z: number, h?: number): number => {
    let best = Infinity;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++)
      for (const s of seen.get(`${Math.round(x / step) + a},${Math.round(z / step) + b}`) ?? []) if (h === undefined || Math.abs(s.h - h) < 0.35) best = Math.min(best, s.d);
    return best;
  };
}

describe('Jungle Temple', { timeout: 120_000 }, () => {
  const places: Record<string, readonly [number, number, number]> = {
    'T start': [37, 73, 0], 'CT start': [37, 5, 0], 'front door': [17, 58, 0], 'great hall': [13, 47, 0], 'side hall': [7.5, 33, 0], 'idol room': [7, 19, 0],
    arch: [23.5, 36, 0], 'river door': [34, 45, 0], plaza: [35.5, 29.5, 0], lookout: [19, 29, 1.8], 'north bank': [63, 24, 0], 'south bank': [60, 56, 0],
    'rope bridge': [44.5, 44, -0.3], 'under the rope bridge': [44.5, 42, -2.4], 'stone bridge': [63.9, 38, 0], 'under the stone bridge': [63, 35, -2.4], river: [50, 41, -2.4],
  };
  it.each([['T', [37, 73]], ['CT', [37, 5]]] as const)('can be walked everywhere from %s start without jumping', (_, from) => {
    const at = reach(from);
    expect(Object.entries(places).filter(([, [x, z, h]]) => at(x, z, h) === Infinity).map(([n]) => n)).toEqual([]);
  });
  it('lets you walk back out of the river', () => {
    expect(reach([50, 41])(37, 73, 0)).toBeLessThan(Infinity);
  });
  it('gives CTs a head start at the bomb, but a short one', () => {
    // steps are taken square, so only the ratio means something
    const ct = reach([37, 5])(33, 30, 0);
    const t = reach([37, 73])(33, 30, 0);
    expect(ct).toBeLessThan(t);
    expect(ct).toBeGreaterThan(t * 0.6);
  });
  it('keeps players in, off the roof and off the pyramid', () => {
    const hop = reach([37, 73], 0.85);
    for (const [x, z] of [[2, 45], [37, 40], [17, 36], [44, 17], [72, 30], [37, 78], [60, 74], [10, 5]] as const) expect(hop(x, z), `${x},${z}`).toBe(Infinity);
    expect(hop(17, 46, 5.6)).toBe(Infinity);
    expect(hop(19, 29, 1.8)).toBeLessThan(Infinity);
  });
  it('has a floor under every open spot and no trap you cannot leave', () => {
    const home = reach([37, 73], 0.85);
    const lost: string[] = [];
    for (let x = 4.5; x < 70; x += 1) for (let z = 2.5; z < 76; z += 1) {
      if (!T.isOpen(x, z) || blocked(x, z, T.planFloor(x, z))) continue;
      if (Math.abs(ground(x, z, T.planFloor(x, z)) - T.planFloor(x, z)) > 0.3 || home(x, z) === Infinity) lost.push(`${x},${z}`);
    }
    expect(lost).toEqual([]);
  });
  it('spawns everyone on clear ground', () => {
    const cells = [...T.SPAWNS.t, ...T.SPAWNS.ct].map(([c, r]) => ({ x: T.cellX(c), z: T.cellZ(r) }));
    for (const p of [...cells, ...T.FFA_SPAWNS]) {
      const [x, z] = [p.x + 36, p.z + 39];
      expect(T.isOpen(x, z), `open ${x},${z}`).toBe(true);
      expect(blocked(x, z, T.planFloor(x, z)), `clear ${x},${z}`).toBe(false);
      expect(spawnHeight('temple', p.x, p.z)).toBeCloseTo(T.planFloor(x, z) + 2.4);
    }
  });
  it('has one bomb site, in the plaza', () => {
    expect(Object.keys(defuseLayout('temple').SITES)).toEqual(['A']);
    expect(T.siteAt(T.wx(29), T.wz(28))).toBe('A');
    expect(T.siteAt(T.wx(45), T.wz(28))).toBe(null);
    expect(T.siteAt(T.wx(19), T.wz(29))).toBe(null);
  });
  it('is half temple and half river, and covers half the ground of Duneside', () => {
    let west = 0;
    let all = 0;
    for (let x = 0; x < 72; x++) for (let z = 0; z < 78; z++) if (T.isOpen(x + 0.5, z + 0.5)) { all++; if (x < 38) west++; }
    expect(west / all).toBeGreaterThan(0.42);
    expect(west / all).toBeLessThan(0.58);
    expect((72 * 78) / (103 * 110)).toBeCloseTo(0.5, 1);
  });
  it('has a name, and unknown maps fall back', () => {
    expect(mapName('defuse', 'temple')).toBe('Jungle Temple');
    expect(mapId('toString')).toBe('classic');
  });
});
