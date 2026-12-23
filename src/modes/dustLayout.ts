/**
 * "Dustbowl": an original desert map in the spirit of Dust 2 (two sites, long, mid,
 * catwalk, tunnels). Plain data on a grid, so it can be checked without a renderer.
 */
export const CELL = 2.5;
export const SIZE = 32;

type Rect = [col0: number, row0: number, col1: number, row1: number];

/** Open ground carved out of solid rock. Row 0 is north (CT side). */
const OPEN: Rect[] = [
  [9, 26, 22, 30], // T spawn
  [12, 2, 19, 6], // CT spawn
  [1, 1, 8, 10], // B site
  [23, 1, 30, 10], // A site
  [9, 4, 11, 6], // B doors
  [20, 4, 22, 6], // CT ramp to A
  [23, 27, 25, 29], // long doors
  [26, 11, 30, 30], // long A
  [14, 10, 17, 25], // mid
  [15, 9, 16, 9], // mid doors
  [14, 7, 17, 8], // top of mid
  [18, 13, 23, 15], // catwalk
  [22, 11, 23, 12], // short stairs into A
  [3, 26, 8, 28], // outside tunnels
  [2, 18, 6, 25], // tunnel hall
  [7, 19, 13, 20], // lower tunnel to mid
  [2, 11, 4, 17], // upper tunnel to B
];

/** [col, row, height]. 1.1 can be jumped onto; 2.2 is full cover. */
export const CRATES: ReadonlyArray<readonly [number, number, number]> = [
  [3, 3, 2.2], [4, 3, 1.1], [6, 7, 2.2], [2, 8, 1.1], [7, 2, 1.1], // B
  [30, 8, 2.2], [29, 9, 1.1], [24, 2, 1.1], // A
  [16, 17, 1.1], [17, 14, 2.2], [14, 23, 1.1], // mid
  [28, 20, 2.2], [27, 13, 1.1], [30, 27, 1.1], // long
  [12, 28, 1.1], [19, 27, 2.2], [15, 4, 1.1], // spawns
  [4, 21, 1.1], [6, 25, 2.2], // tunnels
];

export const PLATFORM = { col0: 26, row0: 3, col1: 29, row1: 6, height: 1.2 };
/** Climbs west to east onto the platform. */
export const RAMP = { col0: 24, row0: 4, col1: 25, row1: 5, height: 1.2 };

const SPAWN_CELLS: ReadonlyArray<readonly [number, number]> = [
  [10, 29], [21, 29], [13, 3], [18, 3], [2, 2], [7, 9], [30, 3], [24, 9],
  [28, 24], [29, 14], [15, 22], [15, 12], [3, 14], [3, 24], [19, 14], [10, 19],
];

export const cellX = (col: number): number => (col - SIZE / 2) * CELL + CELL / 2;
export const cellZ = (row: number): number => (row - SIZE / 2) * CELL + CELL / 2;

export function isOpen(col: number, row: number): boolean {
  return OPEN.some(([c0, r0, c1, r1]) => col >= c0 && col <= c1 && row >= r0 && row <= r1);
}

/** Rock merged into as few boxes as possible: [col, row, width, depth] in cells. */
export function wallRects(): Array<[number, number, number, number]> {
  const used = new Set<number>();
  const solid = (c: number, r: number) => c < SIZE && r < SIZE && !isOpen(c, r) && !used.has(r * SIZE + c);
  const rects: Array<[number, number, number, number]> = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (!solid(c, r)) continue;
      let w = 1;
      while (solid(c + w, r)) w++;
      let d = 1;
      while (Array.from({ length: w }, (_, i) => solid(c + i, r + d)).every(Boolean)) d++;
      for (let y = r; y < r + d; y++) for (let x = c; x < c + w; x++) used.add(y * SIZE + x);
      rects.push([c, r, w, d]);
    }
  }
  return rects;
}

export const SPAWNS: ReadonlyArray<{ x: number; z: number }> = SPAWN_CELLS.map(([c, r]) => ({ x: cellX(c), z: cellZ(r) }));
export const spawnCells = SPAWN_CELLS;
