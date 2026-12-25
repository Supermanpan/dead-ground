/**
 * "Cinder Village": an original Italian-village map laid out in the spirit of Inferno (banana
 * to B, mid, second mid and apartments to A, arch and library from CT). Plain data on a grid,
 * so it can be checked without a renderer. Column 0 is west (T side), row 0 is north (B side).
 */
export const CELL = 2.5;
export const SIZE = 36;

export type Rect = [col0: number, row0: number, col1: number, row1: number];

export const OPEN: Rect[] = [
  [1, 18, 6, 26], // T spawn
  [7, 19, 10, 22], // T ramp
  [8, 13, 10, 18], // banana, lower
  [9, 9, 12, 14], // banana, bend
  [11, 6, 14, 10], // banana, top
  [12, 2, 21, 9], // B site
  [22, 4, 27, 6], // church lane (CT to B)
  [26, 6, 29, 9], // CT steps
  [27, 8, 33, 13], // CT spawn
  [11, 19, 22, 21], // mid
  [23, 17, 27, 21], // top of mid
  [21, 12, 23, 18], // arch passage
  [23, 12, 26, 13], // arch side of CT
  [30, 14, 32, 20], // library alley
  [27, 16, 29, 18], // library
  [26, 21, 33, 28], // A site
  [31, 29, 34, 32], // pit
  [8, 23, 10, 26], // second mid, west
  [11, 24, 23, 25], // second mid
  [23, 24, 25, 25], // short into A
  [4, 27, 6, 31], // apartments entrance
  [7, 29, 23, 31], // apartments corridor
  [13, 27, 17, 28], // apartments room
  [22, 27, 25, 29], // balcony into A
];

export const SITES: Record<'A' | 'B', Rect> = { A: [27, 22, 31, 26], B: [14, 3, 19, 7] };

export type PropKind =
  | 'crate' | 'bigcrate' | 'barrels' | 'sandbags' | 'logs' | 'hay' | 'cart' | 'car' | 'van' | 'truck'
  | 'fountain' | 'coffins' | 'scaffold' | 'stall' | 'bench' | 'planter' | 'table' | 'couch' | 'shelf'
  | 'graves' | 'statue' | 'well' | 'winecasks';

/** Footprint width, depth (metres) and height of each prop's collision box. */
export const PROP_SIZE: Record<PropKind, readonly [number, number, number]> = {
  crate: [1.5, 1.5, 1.1], bigcrate: [2, 2, 2.2], barrels: [1.6, 1.6, 1.2], sandbags: [2.4, 0.9, 1],
  logs: [2.4, 1.2, 1.1], hay: [1.8, 1.4, 1.2], cart: [1.5, 2.6, 1.3], car: [2, 4, 1.45], van: [2.2, 4.4, 2.3],
  truck: [2.3, 4.6, 2.4], fountain: [3, 3, 0.9], coffins: [2.2, 2.6, 1.15], scaffold: [3, 1.4, 2.4],
  stall: [2.6, 1.3, 1], bench: [2, 0.6, 0.5], planter: [0.9, 0.9, 0.9], table: [1.8, 1, 0.85],
  couch: [2.2, 0.9, 0.8], shelf: [2, 0.6, 2.1], graves: [2, 0.6, 1], statue: [1.2, 1.2, 2.6],
  well: [1.8, 1.8, 1], winecasks: [1.2, 2.4, 1.6],
};

/**
 * What you bump into, following the shape you see: boxes of [x, z, width, depth, top, bottom],
 * from the middle of the prop. PROP_SIZE above is the room each one needs on the map.
 */
export const PROP_BOXES: Record<PropKind, ReadonlyArray<readonly [number, number, number, number, number, number?]>> = {
  crate: [[0, 0, 1.56, 1.56, 1.1]],
  bigcrate: [[0, 0, 2.04, 2.04, 2.2]],
  barrels: [[-0.4, -0.35, 0.7, 0.7, 1.2], [0.42, -0.25, 0.7, 0.7, 1.2], [0, 0.42, 0.7, 0.7, 1.2]],
  sandbags: [[0, 0, 2.44, 0.8, 0.97]],
  logs: [[0, 0, 2.4, 1.25, 0.6], [0, 0, 2.4, 0.56, 1.1]],
  hay: [[0, 0, 1.8, 1.4, 0.6], [0.1, 0, 1.4, 1.1, 1.2]],
  cart: [[0, 0, 1.4, 2.2, 1.38], [0, 0.2, 1.62, 1.04, 1.05], [0, 1.5, 0.9, 1, 0.75]],
  car: [[0, 0, 2, 4, 1.05], [0, -0.2, 1.8, 2, 1.6]],
  van: [[0, -0.5, 2.2, 3.4, 2.2], [0, 1.7, 2.2, 1, 1.65]],
  truck: [[0, -0.9, 2.3, 2.8, 2.3], [0, 1.5, 2.2, 1.4, 2.2], [0, 0, 2.3, 4.6, 0.8]],
  fountain: [[0, 0, 3.1, 1.35, 0.7], [0, 0, 1.35, 3.1, 0.7], [0, 0, 2.35, 2.35, 0.7], [0, 0, 0.5, 0.5, 2.2]],
  coffins: [[-0.56, 0, 1.1, 2.6, 0.95], [0.56, 0, 1.1, 2.6, 0.95]],
  scaffold: [
    [-1.4, -0.6, 0.12, 0.12, 3.6], [0, -0.6, 0.12, 0.12, 3.6], [1.4, -0.6, 0.12, 0.12, 3.6],
    [-1.4, 0.6, 0.12, 0.12, 3.6], [0, 0.6, 0.12, 0.12, 3.6], [1.4, 0.6, 0.12, 0.12, 3.6],
    [-0.7, 0, 1, 0.8, 0.5], [0.7, 0, 1.2, 0.9, 1], [0, 0, 3, 1.4, 2.41, 2.29], [0, 0, 3, 1.4, 3.56, 3.44],
  ],
  stall: [[0, 0, 2.6, 1.3, 1.18], [-1.2, -0.55, 0.1, 0.1, 2.5], [1.2, -0.55, 0.1, 0.1, 2.5]],
  bench: [[0, 0, 2, 0.6, 0.5], [0, -0.28, 2, 0.12, 1]],
  planter: [[0, 0, 0.84, 0.84, 1.45]],
  table: [[0, 0, 1.8, 1, 0.87]],
  couch: [[0, 0, 2.2, 0.9, 0.48], [0, -0.32, 2.2, 0.26, 0.98], [-1, 0, 0.22, 0.9, 0.8], [1, 0, 0.22, 0.9, 0.8]],
  shelf: [[0, 0.02, 2, 0.56, 2.1]],
  graves: [[-0.65, 0, 0.44, 0.18, 1], [0, 0, 0.44, 0.18, 1], [0.65, 0, 0.44, 0.18, 1]],
  statue: [[0, 0, 1.2, 1.2, 0.9], [0, 0, 0.56, 0.56, 2.5]],
  well: [[0, 0, 1.86, 0.8, 1], [0, 0, 0.8, 1.86, 1], [0, 0, 1.4, 1.4, 1], [-0.8, 0, 0.12, 0.12, 2.4], [0.8, 0, 0.12, 0.12, 2.4]],
  winecasks: [[0, 0, 1.15, 2.2, 1], [0, 0, 1.1, 0.86, 1.65]],
};

/** [kind, col, row]; fractions place a prop against a wall without leaving the grid. */
export const PROPS: ReadonlyArray<readonly [PropKind, number, number]> = [
  // B site
  ['fountain', 17.5, 5.5], ['coffins', 13, 8], ['scaffold', 20.5, 2.2], ['sandbags', 13, 4.5],
  ['bigcrate', 20.8, 8.2], ['crate', 20, 8.6], ['barrels', 12.3, 2.3], ['statue', 16, 2.1], ['bench', 19, 8.9],
  // banana
  ['logs', 9.4, 11.5], ['sandbags', 12, 9.3], ['car', 8.1, 15.5], ['barrels', 13.9, 7.2], ['planter', 10.2, 17.8],
  // T spawn and ramp
  ['van', 1.6, 19.4], ['bigcrate', 1.3, 25.5], ['crate', 2.1, 25.8], ['cart', 5.8, 18.5], ['barrels', 9.8, 22],
  // mid and top of mid
  ['stall', 14, 18.9], ['bench', 17.5, 21.2], ['planter', 20, 19], ['winecasks', 18.3, 19.2],
  ['crate', 24.6, 19], ['well', 26, 17.6], ['planter', 23.2, 21],
  // arch, library, CT
  ['planter', 21, 15], ['shelf', 27.5, 16], ['shelf', 29, 16], ['table', 28, 17.6], ['bench', 31.9, 17],
  ['car', 32.3, 9], ['sandbags', 28, 13], ['crate', 33, 12.6], ['planter', 27.2, 8.2],
  // second mid and short
  ['hay', 8.2, 25.6], ['crate', 15, 24], ['barrels', 19.5, 25.1],
  // apartments
  ['table', 9.5, 31], ['shelf', 12, 29], ['couch', 14.5, 27], ['shelf', 16.8, 27], ['couch', 19, 31.1],
  ['table', 21, 29.2], ['planter', 4.2, 30.8],
  // A site and pit
  ['bigcrate', 29, 24], ['crate', 28.1, 24.3], ['crate', 29, 22.9], ['hay', 32.6, 21.4], ['cart', 26.4, 22.4],
  ['graves', 32.5, 27.8], ['graves', 30.5, 28.2], ['truck', 33.6, 31], ['barrels', 26.3, 28], ['statue', 33, 24.5],
];

/** Five spawn cells a side. */
export const SPAWNS: Record<'t' | 'ct', ReadonlyArray<readonly [number, number]>> = {
  t: [[3, 20], [3, 22], [3, 24], [5, 21], [5, 23]],
  ct: [[29, 10], [30, 11], [31, 10], [28, 11], [31, 12]],
};

export const cellX = (col: number): number => (col - SIZE / 2) * CELL + CELL / 2;
export const cellZ = (row: number): number => (row - SIZE / 2) * CELL + CELL / 2;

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

/** Which bomb site a point is in, if any. */
export function siteAt(x: number, z: number): 'A' | 'B' | null {
  for (const name of ['A', 'B'] as const) {
    const [c0, r0, c1, r1] = SITES[name];
    if (x >= cellX(c0) - CELL / 2 && x <= cellX(c1) + CELL / 2 && z >= cellZ(r0) - CELL / 2 && z <= cellZ(r1) + CELL / 2) {
      return name;
    }
  }
  return null;
}
