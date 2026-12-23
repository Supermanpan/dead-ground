import { describe, expect, it } from 'vitest';
import { CELL, CRATES, SIZE, isOpen, spawnCells, wallRects } from '../../src/modes/dustLayout';
import { blastDamage, pickSpawn, pvpDamage, standings } from '../../src/modes/ffaRules';

const crate = new Set(CRATES.map(([c, r]) => `${c},${r}`));
const walkable = (c: number, r: number) => isOpen(c, r) && !crate.has(`${c},${r}`);

describe('dustbowl map', () => {
  it('is closed off at the edges', () => {
    for (let i = 0; i < SIZE; i++) {
      expect(isOpen(0, i) || isOpen(i, 0) || isOpen(SIZE - 1, i) || isOpen(i, SIZE - 1)).toBe(false);
    }
    expect(CELL * SIZE).toBe(80);
  });
  it('lets every spawn walk to every other', () => {
    const [start] = spawnCells;
    const seen = new Set([`${start![0]},${start![1]}`]);
    const queue: Array<readonly [number, number]> = [start!];
    while (queue.length) {
      const [c, r] = queue.pop()!;
      for (const [x, y] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]] as const) {
        if (walkable(x, y) && !seen.has(`${x},${y}`)) {
          seen.add(`${x},${y}`);
          queue.push([x, y]);
        }
      }
    }
    for (const [c, r] of spawnCells) expect(seen.has(`${c},${r}`), `spawn ${c},${r}`).toBe(true);
  });
  it('covers exactly the solid cells with wall boxes', () => {
    let cells = 0;
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (!isOpen(c, r)) cells++;
    expect(wallRects().reduce((n, [, , w, d]) => n + w * d, 0)).toBe(cells);
  });
});

describe('free-for-all rules', () => {
  it('kills in three or four rifle hits and one sniper hit', () => {
    expect(pvpDamage('rifle', 5, 0, 3)).toBeGreaterThanOrEqual(100);
    expect(pvpDamage('rifle', 60, 0, 3)).toBeLessThan(100);
    expect(pvpDamage('sniper', 50, 0, 1)).toBeGreaterThanOrEqual(100);
    expect(pvpDamage('nothing', 5, 1, 1)).toBe(0);
    expect(blastDamage(0)).toBeGreaterThan(100);
    expect(blastDamage(9)).toBe(0);
  });
  it('spawns away from enemies and ranks by kills', () => {
    const spawns = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 20, z: 0 }, { x: 30, z: 0 }];
    expect(pickSpawn(spawns, [{ x: 0, z: 0 }], 0)).toEqual({ x: 30, z: 0 });
    expect(standings([{ id: 'a', kills: 1, deaths: 0 }, { id: 'b', kills: 3, deaths: 2 }])[0]!.id).toBe('b');
  });
});
