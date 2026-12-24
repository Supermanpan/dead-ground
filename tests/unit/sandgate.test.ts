import { describe, expect, it } from 'vitest';
import { defuseLayout, mapName } from '../../src/modes/layouts';
import { CELL, FFA_SPAWNS, PROPS, PROP_SIZE, SITES, SIZE, SPAWNS, cellX, cellZ, isOpen, siteAt } from '../../src/modes/sandgateLayout';

const blocked = (x: number, z: number) =>
  PROPS.some(([kind, c, r]) => {
    const [w, d] = PROP_SIZE[kind];
    return Math.abs(x - cellX(c)) < w / 2 + 0.4 && Math.abs(z - cellZ(r)) < d / 2 + 0.4;
  });
const step = CELL / 4;
const free = (x: number, z: number) =>
  [-0.4, 0.4].every((dx) =>
    [-0.4, 0.4].every((dz) => isOpen(Math.floor((x + dx) / CELL + SIZE / 2), Math.floor((z + dz) / CELL + SIZE / 2))),
  ) && !blocked(x, z);
const reach = (sx: number, sz: number) => {
  const seen = new Set<string>();
  const queue: [number, number][] = [[Math.round(sx / step), Math.round(sz / step)]];
  while (queue.length) {
    const [i, j] = queue.pop()!;
    const key = `${i},${j}`;
    if (seen.has(key) || !free(i * step, j * step)) continue;
    seen.add(key);
    queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  return (x: number, z: number) => seen.has(`${Math.round(x / step)},${Math.round(z / step)}`);
};

describe('Sandgate layout', () => {
  const from = reach(cellX(SPAWNS.t[0]![0]), cellZ(SPAWNS.t[0]![1]));

  it('lets you walk from every spawn to every other', () => {
    for (const [c, r] of [...SPAWNS.t, ...SPAWNS.ct]) expect(from(cellX(c), cellZ(r)), `spawn ${c},${r}`).toBe(true);
    for (const s of FFA_SPAWNS) expect(from(s.x, s.z), `ffa ${s.x},${s.z}`).toBe(true);
  });

  it('has both bomb sites reachable and recognised', () => {
    for (const name of ['A', 'B'] as const) {
      const [c0, r0, c1, r1] = SITES[name];
      const x = cellX((c0 + c1) / 2);
      const z = cellZ((r0 + r1) / 2);
      expect(siteAt(x, z)).toBe(name);
      const some = [c0, c0 + 1, c1].some((c) => [r0, r0 + 2, r1].some((r) => from(cellX(c), cellZ(r))));
      expect(some, `site ${name}`).toBe(true);
    }
  });

  it('is picked by id, and anything else falls back to the classic maps', () => {
    expect(mapName('ffa', 'sandgate')).toBe('Sandgate');
    expect(mapName('ffa', 'nonsense')).toBe('Dustbowl');
    expect(defuseLayout(undefined).SPAWNS.t.length).toBe(5);
  });
});
