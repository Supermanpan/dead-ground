/**
 * "Sandgate": a walled desert town with two sites in the north corners and three ways up
 * from the south. Laid out from the reference plan the game's owner supplied; the art and
 * names are our own. Plain data on a grid: column 0 is west, row 0 is north (CT side).
 */
import type { PropKind, Rect } from './infernoLayout';
import { PROP_SIZE } from './infernoLayout';

export { PROP_SIZE };
export const CELL = 2.5;
export const SIZE = 40;

export const OPEN: Rect[] = [
  // north-west: back lane and B site
  [3, 1, 4, 6], [4, 3, 9, 6], [3, 7, 9, 10], [3, 11, 8, 12], [7, 13, 7, 13],
  // B to the north street
  [10, 9, 10, 9], [11, 5, 12, 9], [13, 6, 16, 9], [17, 7, 18, 9], [19, 8, 19, 9],
  // north spawn
  [20, 8, 22, 10], [23, 6, 26, 10],
  // A site and the street under it
  [24, 4, 33, 6], [31, 1, 35, 3], [33, 4, 36, 7], [27, 7, 33, 10],
  // east side
  [33, 8, 37, 12], [33, 13, 35, 17], [27, 18, 35, 19], [27, 20, 31, 21], [31, 20, 35, 26],
  [32, 18, 37, 25], [27, 22, 28, 25],
  // middle
  [17, 10, 19, 13], [18, 14, 19, 19], [11, 15, 17, 16], [18, 20, 19, 23], [16, 24, 19, 26],
  [18, 27, 18, 33], [18, 34, 19, 38],
  // middle to the north spawn side
  [24, 11, 26, 14], [21, 15, 26, 16], [20, 15, 21, 19],
  // lower middle
  [20, 20, 20, 23], [19, 24, 23, 25], [23, 26, 25, 30], [24, 26, 28, 31], [23, 31, 25, 33],
  [20, 33, 24, 33], [20, 34, 25, 37], [20, 38, 22, 38],
  // west: the thin lane and the courtyards below it
  [4, 13, 4, 15], [3, 16, 6, 19], [7, 17, 12, 18], [3, 18, 11, 19], [7, 20, 7, 21], [5, 22, 9, 22],
  [4, 23, 9, 27], [4, 28, 8, 28], [4, 29, 9, 30], [12, 30, 12, 34], [11, 30, 12, 33], [4, 31, 11, 34],
  [3, 33, 12, 33],
  // south spawn
  [3, 34, 11, 37], [12, 35, 19, 37],
];

export const SITES: Record<'A' | 'B', Rect> = { A: [29, 4, 32, 7], B: [6, 3, 9, 7] };

/** [kind, col, row] */
export const PROPS: ReadonlyArray<readonly [PropKind, number, number]> = [
  // B
  ['bigcrate', 8.6, 3.5], ['barrels', 6.3, 4.6], ['crate', 9, 6.6], ['car', 7.6, 11.2], ['sandbags', 4.5, 8.8],
  ['planter', 3.2, 1.3],
  // north street and spawn
  ['stall', 14.5, 6.2], ['sandbags', 12.4, 8], ['crate', 16.8, 9], ['barrels', 23.3, 6.3], ['cart', 25.8, 9.5],
  // A
  ['van', 30.8, 5.2], ['barrels', 32.2, 6.4], ['bench', 26.5, 4], ['crate', 28.5, 4.1], ['bigcrate', 34.6, 1.6],
  ['sandbags', 29.5, 9.2],
  // east
  ['car', 36.7, 10.5], ['crate', 33.2, 15], ['hay', 34.8, 24.3], ['scaffold', 36, 19], ['well', 29, 19],
  // middle
  ['planter', 17, 10.3], ['crate', 19.2, 18.5], ['shelf', 12, 15], ['table', 14.5, 15.2], ['barrels', 16.3, 25.8],
  ['crate', 25.6, 11.3], ['planter', 21.2, 18.8],
  // lower middle
  ['truck', 26.8, 28.6], ['sandbags', 23.8, 30.8], ['crate', 21, 34.2], ['barrels', 24.6, 36.4],
  // west and south
  ['crate', 3.3, 16.3], ['hay', 9.5, 17], ['fountain', 6.5, 25.2], ['cart', 4.4, 29.5], ['logs', 8, 31.5],
  ['car', 4.6, 35.8], ['bigcrate', 11.3, 30.5], ['stall', 14.5, 35.2], ['barrels', 18.6, 36.8],
];

export const SPAWNS: Record<'t' | 'ct', ReadonlyArray<readonly [number, number]>> = {
  t: [[13, 36], [14, 36], [15, 36], [16, 36], [17, 36]],
  ct: [[23, 7], [24, 8], [25, 7], [23, 9], [25, 9]],
};
/** Which way each side faces when a round starts: T look west along their street, CT south. */
export const YAW = { t: Math.PI / 2, ct: Math.PI };

const FFA_CELLS: ReadonlyArray<readonly [number, number]> = [
  [3, 3], [6, 9], [13, 7], [23, 8], [34, 2], [30, 8], [36, 12], [34, 22],
  [25, 15], [18, 17], [12, 18], [5, 24], [6, 33], [15, 36], [23, 36], [27, 27],
];

export const cellX = (col: number): number => (col - SIZE / 2) * CELL + CELL / 2;
export const cellZ = (row: number): number => (row - SIZE / 2) * CELL + CELL / 2;
export const FFA_SPAWNS = FFA_CELLS.map(([c, r]) => ({ x: cellX(c), z: cellZ(r) }));
export const spawnCells = FFA_CELLS;

export function isOpen(col: number, row: number): boolean {
  return OPEN.some(([c0, r0, c1, r1]) => col >= c0 && col <= c1 && row >= r0 && row <= r1);
}

/** Buildings merged into as few boxes as possible: [col, row, width, depth] in cells. */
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

export function siteAt(x: number, z: number): 'A' | 'B' | null {
  for (const name of ['A', 'B'] as const) {
    const [c0, r0, c1, r1] = SITES[name];
    if (x >= cellX(c0) - CELL / 2 && x <= cellX(c1) + CELL / 2 && z >= cellZ(r0) - CELL / 2 && z <= cellZ(r1) + CELL / 2) {
      return name;
    }
  }
  return null;
}
