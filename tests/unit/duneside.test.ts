import { describe, expect, it } from 'vitest';
import { defuseLayout, mapName } from '../../src/modes/layouts';
import { CELL, COVER, FFA_SPAWNS, HEIGHT, RAISED, RAMPS, SITES, SPAWNS, THIN, UNIT, at, cellX, cellZ, isOpen, siteAt } from '../../src/modes/dunesideLayout';

const R = 0.4;
const edge = (v: number) => (v - 32) * CELL;
const inside = (x: number, z: number, [c0, r0, c1, r1]: readonly number[]) =>
  x >= edge(c0!) && x <= edge(c1! + 1) && z >= edge(r0!) && z <= edge(r1! + 1);
/** Height of the floor, matching what the game builds. */
function floor(x: number, z: number): number {
  if (RAISED.some((c) => inside(x, z, c))) return HEIGHT;
  for (const r of RAMPS) {
    if (!inside(x, z, r.cells)) continue;
    const [c0, r0, c1, r1] = r.cells;
    const t = r.axis === 'x' ? (x - edge(c0)) / (edge(c1 + 1) - edge(c0)) : (z - edge(r0)) / (edge(r1 + 1) - edge(r0));
    return r.from + (r.to - r.from) * t;
  }
  return 0;
}
const boxes = [
  ...THIN.map(([x0, y0, x1, y1, h]) => ({ x: at((x0 + x1) / 2), z: at((y0 + y1) / 2), w: Math.max(0.3, (x1 - x0) * UNIT), d: Math.max(0.3, (y1 - y0) * UNIT), h })),
  ...COVER.map(([x, y, w, d, h]) => ({ x: at(x + w / 2), z: at(y + d / 2), w: w * UNIT, d: d * UNIT, h })),
];
const free = (x: number, z: number) =>
  [-R, R].every((dx) => [-R, R].every((dz) => isOpen(Math.floor((x + dx) / CELL + 32), Math.floor((z + dz) / CELL + 32)))) &&
  !boxes.some((b) => Math.abs(x - b.x) < b.w / 2 + R && Math.abs(z - b.z) < b.d / 2 + R);

const step = CELL / 4;
function reach(sx: number, sz: number) {
  const seen = new Set<string>();
  const queue: [number, number][] = [[Math.round(sx / step), Math.round(sz / step)]];
  while (queue.length) {
    const [i, j] = queue.pop()!;
    const key = `${i},${j}`;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) {
      /* you can drop down any height but only walk up a small step */
      if (free(a * step, b * step) && floor(a * step, b * step) - floor(i * step, j * step) <= 0.55) queue.push([a, b]);
    }
  }
  return (x: number, z: number) => seen.has(`${Math.round(x / step)},${Math.round(z / step)}`);
}

describe('Duneside layout', () => {
  const from = reach(cellX(SPAWNS.t[0]![0]), cellZ(SPAWNS.t[0]![1]));

  it('lets you walk from every spawn to every other', () => {
    const bad = [...SPAWNS.t, ...SPAWNS.ct].filter(([c, r]) => !from(cellX(c), cellZ(r)));
    expect(bad).toEqual([]);
    expect(FFA_SPAWNS.filter((s) => !from(s.x, s.z)).map((s) => [s.x / CELL + 31.5, s.z / CELL + 31.5])).toEqual([]);
  });

  it('has both bomb sites reachable on foot, A up its ramps', () => {
    for (const name of ['A', 'B'] as const) {
      const [c0, r0, c1, r1] = SITES[name];
      expect(siteAt(cellX(c0), cellZ(r0))).toBe(name);
      let some = false;
      for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) some ||= from(cellX(c), cellZ(r));
      expect(some, `site ${name}`).toBe(true);
    }
  });

  it('can be picked like the other maps', () => {
    expect(mapName('defuse', 'duneside')).toBe('Duneside');
    expect(defuseLayout('duneside').SPAWNS.ct.length).toBe(5);
  });
});
