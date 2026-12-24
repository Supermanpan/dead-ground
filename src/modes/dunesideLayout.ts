/**
 * "Duneside": the classic two-site desert bomb map, plan traced from a radar picture of the
 * one the owner asked for. Art, textures and names are our own. Plain data: column 0 is west,
 * row 0 is north. Plan measurements are in units of the 960 x 960 tracing sheet.
 */
import type { PropKind, Rect } from './infernoLayout';
import { PROP_SIZE } from './infernoLayout';

export { PROP_SIZE };
export const CELL = 1.5;
export const SIZE = 64;
/** metres per tracing-sheet unit */
export const UNIT = (SIZE * CELL) / 960;
export const at = (v: number): number => v * UNIT - (SIZE * CELL) / 2;

/** '.' is open ground, '#' is building. */
const ROWS: readonly string[] = [
  '################################################################',
  '#####....#######################################################',
  '#####....########################################.........######',
  '#####....########################################.........######',
  '#####....########################################.........######',
  '#####..........##################################.........######',
  '#####...........#######################...................######',
  '#####...............###################...................######',
  '#####...............###################...................######',
  '#####.........................######..#...................######',
  '#####..........................#####......................######',
  '####...........................#####......................######',
  '####...........................####.......................######',
  '####........................................................####',
  '####.........................................................###',
  '####.........................................................###',
  '####............#............................................###',
  '####............###########.........###...######.............###',
  '####............###########....########...###########........###',
  '####...........############....#######....###########........###',
  '####..........#############....#######....##########.......#####',
  '######..###...#############....########...##########.......#####',
  '######..###..##############....########...##########......######',
  '######..####################...##...###...##########......######',
  '######..##########........................###########.....######',
  '######..##########........................###########.....######',
  '####........######........................###########.....######',
  '####........#####....#######......###################.....######',
  '####.................#######.....###################......######',
  '####.................#######.....#########................######',
  '####................#######......#########................######',
  '####...#........#.#########......#########..................####',
  '##########...##############......#########...................###',
  '##########...##############......#########...................###',
  '##########...###############.....#########...................###',
  '##########...##############......##########...##.............###',
  '########.......###########.......#########....###............###',
  '######...........#########.......#########....##.............###',
  '######...........########.........########....##.............###',
  '######...........########.....................##.............###',
  '######...........########.....................##.............###',
  '######...........########.................#...##.............###',
  '######...........########.....#######.........##..........######',
  '######............##########..#######.........#######.....######',
  '######............##########..#######.........##################',
  '######...........###########..#######.........##################',
  '######.........#############..#######.........##################',
  '######.........#############..#######.........##################',
  '######.........####...######..#######.........##################',
  '######................######..#######.........##################',
  '######................######..######..........##################',
  '######................######..######.....#....##################',
  '######................######.............#######################',
  '#####.................######.............#######################',
  '####..................######.............#######################',
  '###.......................................######################',
  '###.......................................######################',
  '###.......................................######################',
  '###.......................................######################',
  '###.......................................######################',
  '###...................................##########################',
  '##############################........##########################',
  '###############################.......##########################',
  '################################################################',
];

/** Cover traced off the plan: [x, y, width, depth] on the sheet, then height in metres. */
export const COVER: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [99,22,26,27,1.1], [743,34,1,62,1.1], [865,34,1,62,1.1], [82,75,14,13,1.1], [809,80,7,8,1.1],
  [74,87,1,65,1.1], [793,90,6,38,1.1], [145,93,9,8,1.1], [181,95,18,17,1.1], [581,97,31,18,1.1],
  [650,97,14,15,1.1], [665,97,10,16,1.1], [675,97,8,16,1.1], [292,110,9,27,1.1], [137,118,7,8,1.1],
  [131,124,8,7,1.1], [634,131,9,9,1.1], [251,139,1,58,1.1], [173,140,15,15,1.1], [640,140,8,9,1.1],
  [740,141,17,31,1.1], [401,143,56,26,2.2], [779,147,12,15,1.1], [80,157,17,9,1.1], [74,166,32,6,1.1],
  [132,167,29,5,1.1], [800,170,3,14,1.1], [132,173,22,22,1.1], [645,180,15,9,1.1], [520,184,30,30,1.1],
  [644,193,16,8,1.1], [662,194,16,7,1.1], [480,198,23,22,1.1], [58,199,1,47,1.1], [277,230,26,23,1.1],
  [873,234,26,46,2.2], [496,252,15,15,1.1], [618,256,15,15,1.1], [169,275,40,32,2.2], [131,292,17,15,1.1],
  [177,316,20,19,1.1], [118,326,1,61,1.1], [91,347,1,41,1.1], [269,363,16,16,1.1], [286,363,16,16,1.1],
  [618,385,15,16,1.1], [62,389,30,27,1.1], [344,394,15,15,1.1], [135,408,16,17,1.1], [244,415,26,22,1.1],
  [236,416,8,16,1.1], [62,417,1,53,1.1], [679,429,54,28,2.2], [893,469,14,7,1.1], [186,484,1,54,1.1],
  [698,512,8,8,1.1], [391,535,21,16,1.1], [665,538,24,25,1.1], [132,564,8,10,1.1], [474,564,14,8,1.1],
  [201,574,50,5,1.1], [380,637,7,10,1.1], [91,663,1,47,1.1], [554,675,8,7,1.1], [654,677,27,45,2.2],
  [554,686,16,31,1.1], [419,697,15,34,1.1], [216,699,12,14,1.1], [283,722,11,10,1.1], [315,722,8,10,1.1],
  [154,739,16,16,1.1], [681,763,12,14,1.1], [304,775,16,42,1.1], [600,816,8,7,1.1], [323,824,13,13,1.1],
  [94,871,38,16,1.1], [462,938,49,1,1.1],
];

/** Free-standing walls: [x0, y0, x1, y1] on the sheet, then height. */
export const THIN: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [475, 363, 475, 524, 2.6], [792, 522, 792, 620, 1.1], [866, 522, 866, 620, 1.1],
  [147, 716, 228, 716, 2.6], [149, 716, 149, 822, 2.6], [90, 576, 146, 576, 2.6], [202, 576, 250, 576, 2.6],
  [796, 107, 796, 195, 2.4], [421, 821, 527, 821, 1.1],
  // half-open doors at mid and long
  [420, 345, 431, 345, 3], [453, 345, 465, 345, 3],
  [637, 528, 650, 528, 3], [678, 528, 690, 528, 3], [637, 628, 650, 628, 3], [678, 628, 690, 628, 3],
];

/* ---- heights ----
   Mid, CT and B are the low ground (0 m). The T side and long are one storey step up,
   A, short and catwalk two. Stairs are cut into steps small enough to walk up. */
const T = 1.2;
const A = 2.4;
export const STEP = 0.3;

/** Flat areas. The first one that holds a cell wins, so the pit comes before long. */
export const FLOORS: ReadonlyArray<readonly [Rect, number]> = [
  [[53, 37, 57, 43], 0], // pit
  [[39, 6, 52, 11], A], [[50, 2, 57, 6], A], // A site
  [[39, 12, 42, 16], A], [[39, 17, 41, 22], A], [[32, 23, 41, 26], A], // short and catwalk
  [[53, 13, 63, 37], T], [[50, 17, 52, 28], T], [[42, 29, 52, 37], T], // long
  [[0, 28, 16, 37], T], // upper tunnels
  [[0, 38, 24, 63], T], [[32, 38, 63, 63], T], [[25, 44, 31, 63], T], // T side
  [[4, 0, 10, 11], T], // back of B
  [[16, 7, 17, 8], T], // B window ledge
];

/** `from` is the height at the west or north edge, `to` at the east or south edge. */
export const STAIRS: ReadonlyArray<{ cells: Rect; axis: 'x' | 'z'; from: number; to: number }> = [
  { cells: [36, 12, 38, 16], axis: 'x', from: 0, to: A }, // CT up to A
  { cells: [43, 12, 52, 16], axis: 'x', from: A, to: T }, // A down to long
  { cells: [54, 7, 57, 12], axis: 'z', from: A, to: T }, // long up to A
  { cells: [32, 27, 33, 40], axis: 'z', from: A, to: T }, // up to catwalk
  { cells: [25, 38, 31, 43], axis: 'z', from: 0, to: T }, // mid
  { cells: [53, 33, 57, 36], axis: 'z', from: T, to: 0 }, // into the pit
  { cells: [6, 17, 10, 27], axis: 'z', from: 0, to: T }, // upper tunnels to B
  { cells: [17, 23, 21, 31], axis: 'x', from: T, to: 0 }, // lower tunnels
  { cells: [4, 12, 10, 14], axis: 'z', from: T, to: 0 }, // back of B
  { cells: [18, 7, 19, 8], axis: 'x', from: T, to: 0 }, // up to B window
];

const holds = ([c0, r0, c1, r1]: Rect, col: number, row: number) => col >= c0 && col <= c1 && row >= r0 && row <= r1;
const edge = (i: number) => (i - SIZE / 2) * CELL;
const stepsIn = (s: { from: number; to: number }) => Math.ceil(Math.abs(s.to - s.from) / STEP - 1e-9);

/** Height of the floor under a point. */
export function floorAt(x: number, z: number): number {
  const col = Math.floor(x / CELL + SIZE / 2);
  const row = Math.floor(z / CELL + SIZE / 2);
  const stair = STAIRS.find((s) => holds(s.cells, col, row));
  if (stair) {
    const [c0, r0, c1, r1] = stair.cells;
    const t = stair.axis === 'x' ? (x - edge(c0)) / (edge(c1 + 1) - edge(c0)) : (z - edge(r0)) / (edge(r1 + 1) - edge(r0));
    const n = stepsIn(stair);
    const i = Math.min(n - 1, Math.floor(t * n));
    return stair.from + ((stair.to - stair.from) * (i + 0.5)) / n;
  }
  return FLOORS.find(([cells]) => holds(cells, col, row))?.[1] ?? 0;
}

/** Every raised block to build: flat floors merged into big slabs, then the single steps. */
export function terrain(): Array<{ x0: number; x1: number; z0: number; z1: number; h: number }> {
  const out: Array<{ x0: number; x1: number; z0: number; z1: number; h: number }> = [];
  const flat = (c: number, r: number) =>
    c < SIZE && r < SIZE && isOpen(c, r) && !STAIRS.some((s) => holds(s.cells, c, r))
      ? (FLOORS.find(([cells]) => holds(cells, c, r))?.[1] ?? 0)
      : 0;
  const used = new Set<number>();
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const h = flat(c, r);
      const free = (x: number, y: number) => flat(x, y) === h && !used.has(y * SIZE + x);
      if (!h || !free(c, r)) continue;
      let w = 1;
      while (free(c + w, r)) w++;
      let d = 1;
      while (Array.from({ length: w }, (_, i) => free(c + i, r + d)).every(Boolean)) d++;
      for (let y = r; y < r + d; y++) for (let x = c; x < c + w; x++) used.add(y * SIZE + x);
      out.push({ x0: edge(c), x1: edge(c + w), z0: edge(r), z1: edge(r + d), h });
    }
  }
  for (const s of STAIRS) {
    const [c0, r0, c1, r1] = s.cells;
    const n = stepsIn(s);
    for (let i = 0; i < n; i++) {
      const h = s.from + ((s.to - s.from) * (i + 0.5)) / n;
      const box = { x0: edge(c0), x1: edge(c1 + 1), z0: edge(r0), z1: edge(r1 + 1), h };
      const from = s.axis === 'x' ? box.x0 : box.z0;
      const len = ((s.axis === 'x' ? box.x1 : box.z1) - from) / n;
      if (s.axis === 'x') Object.assign(box, { x0: from + i * len, x1: from + (i + 1) * len });
      else Object.assign(box, { z0: from + i * len, z1: from + (i + 1) * len });
      out.push(box);
    }
  }
  return out;
}

export const PROPS: ReadonlyArray<readonly [PropKind, number, number]> = [];
export const SITES: Record<'A' | 'B', Rect> = { A: [49, 7, 52, 11], B: [11, 5, 15, 10] };

export const SPAWNS: Record<'t' | 'ct', ReadonlyArray<readonly [number, number]>> = {
  t: [[21, 57], [23, 57], [25, 57], [27, 57], [29, 57]],
  ct: [[36, 11], [37, 12], [38, 13], [37, 14], [36, 15]],
};
export const YAW = { t: 0, ct: Math.PI / 2 };

const FFA_CELLS: ReadonlyArray<readonly [number, number]> = [
  [8, 4], [7, 19], [22, 13], [32, 15], [42, 15], [55, 4], [57, 23], [51, 35],
  [53, 43], [44, 50], [37, 59], [18, 60], [10, 46], [10, 34], [26, 26], [29, 44],
];

export const cellX = (col: number): number => (col - SIZE / 2) * CELL + CELL / 2;
export const cellZ = (row: number): number => (row - SIZE / 2) * CELL + CELL / 2;
export const FFA_SPAWNS = FFA_CELLS.map(([c, r]) => ({ x: cellX(c), z: cellZ(r) }));
export const spawnCells = FFA_CELLS;

export const isOpen = (col: number, row: number): boolean => ROWS[row]?.[col] === '.';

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
