import { describe, expect, it } from 'vitest';
import { defuseLayout, mapName } from '../../src/modes/layouts';
import { CELL, COVER, FFA_SPAWNS, SITES, SPAWNS, STEP, THIN, UNIT, at, cellX, cellZ, floorAt, isOpen, siteAt, terrain } from '../../src/modes/dunesideLayout';

const R = 0.4;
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
      if (free(a * step, b * step) && floorAt(a * step, b * step) - floorAt(i * step, j * step) <= 0.55) queue.push([a, b]);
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

  it('has the heights of the original: low mid, raised A and catwalk, a sunken pit', () => {
    const h = (c: number, r: number) => floorAt(cellX(c), cellZ(r));
    expect([h(29, 25), h(55, 40), h(12, 8)]).toEqual([0, 0, 0]); // mid, pit, B
    expect([h(25, 57), h(55, 25)]).toEqual([1.2, 1.2]); // T spawn, long
    expect([h(50, 9), h(40, 19), h(36, 24)]).toEqual([2.4, 2.4, 2.4]); // A, short, catwalk
    for (const b of terrain()) expect(b.h).toBeGreaterThan(0);
    expect(STEP).toBeLessThan(0.55);
  });

  it('lets the T side walk back up from every low spot', () => {
    for (const [c, r] of [[29, 25], [55, 40], [12, 8], [30, 17]] as const) {
      const back = reach(cellX(c), cellZ(r));
      expect(back(cellX(SPAWNS.t[0]![0]), cellZ(SPAWNS.t[0]![1])), `from ${c},${r}`).toBe(true);
    }
  });

  it('can be picked like the other maps', () => {
    expect(mapName('defuse', 'duneside')).toBe('Duneside');
    expect(defuseLayout('duneside').SPAWNS.ct.length).toBe(5);
  });
});
