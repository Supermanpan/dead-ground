/**
 * "Jungle Temple": half temple, half river, one bomb site where they meet.
 *
 * The plan is in metres, x to the east and z to the south, 72 by 78. Heights are metres
 * above the banks; the river bed is the bottom of the world, so everything is lifted by it.
 */
import type { Block, Platform, Ramp } from './dunesideLayout';

type Rect = readonly [number, number, number, number];
type Point = readonly [number, number];

/** The square the minimap covers: 156 cells of half a metre. */
export const SIZE = 156;
export const CELL = 0.5;
export const cellX = (c: number): number => (c + 0.5 - SIZE / 2) * CELL;
export const cellZ = cellX;

/** Banks above the river bed. */
export const LIFT = 2.4;
export const WATER = 0.38;
export const wx = (x: number): number => x - 36;
export const wz = (z: number): number => z - 39;
const colOf = (x: number): number => 2 * x + 5.5;
const rowOf = (z: number): number => 2 * z - 0.5;

export const CEILING = 4.6;
export const LINTEL = 3.1;
export const OUTER_WALL = 4;
export const LOOKOUT = 1.8;

/** Open ground, all level with the banks. */
export const GRASS: ReadonlyArray<Rect> = [
  [26, 2, 48, 10], [8, 9, 66, 14], // CT start and the north path
  [49, 14, 57, 20], [40, 20, 70, 31], [40, 30, 52, 37], // north bank
  [40, 51, 70, 61], [56, 45, 70, 52], // south bank
  [6, 60, 68, 68], [26, 67, 48, 76], // south plaza and T start
];
/** Rooms with a ceiling. */
export const ROOMS: ReadonlyArray<Rect> = [[5, 17, 22, 26], [5, 26, 10, 39], [5, 39, 30, 54]];
/** Doorways with a lower one. */
export const DOORS: ReadonlyArray<Rect> = [[12, 14, 16, 17], [22, 20, 26, 24], [21, 34, 26, 39], [13, 54, 21, 61], [30, 43, 38, 47]];
export const PLAZA: Rect = [26, 20, 40, 34];
export const TERRACE: Rect = [17, 26, 23, 33];
export const RIVER: ReadonlyArray<Rect> = [[38, 37, 56, 51], [52, 31, 70, 45]];

export interface Stair { area: Rect; axis: 'x' | 'z'; from: number; to: number }
/** `from` is the height at the low x or z end. */
export const STAIRS: ReadonlyArray<Stair> = [
  { area: [49, 45, 53, 51], axis: 'z', from: -LIFT, to: 0 },
  { area: [54, 31, 58, 37], axis: 'z', from: 0, to: -LIFT },
  { area: [38, 43, 42, 47], axis: 'x', from: 0, to: -LIFT },
  { area: [23, 26, 26, 33], axis: 'x', from: LOOKOUT, to: 0 }, // the temple steps
];
export const ROPE_BRIDGE: Rect = [43, 36, 46, 52];
export const STONE_BRIDGE: Rect = [61, 30, 65, 46];
/** How far the rope bridge hangs below the banks, along its length. */
export const sag = (z: number): number => -0.32 * Math.sin(Math.max(0, Math.min(1, (z - 36) / 16)) * Math.PI);

/** Stone cover: [x, z, width, depth, height] standing on the banks. */
export const STONES: ReadonlyArray<readonly [number, number, number, number, number]> = [
  // the altar and broken walls of the plaza
  [33, 26, 3.4, 3.4, 1.2], [30.5, 31, 2.4, 0.8, 1.4], [38.5, 28.5, 0.8, 4, 1.6], [38.5, 21.8, 0.8, 3, 2.4], [30, 21.6, 1.6, 1.6, 1.4], [37, 32.8, 1.6, 1.6, 1.3],
  // great hall, idol, the two starts
  [17, 46.5, 3, 1.6, 1.1], [13.5, 19.3, 1.8, 1.8, 1.55], [37, 64, 3, 1, 1.3], [43.2, 12, 1.4, 1.4, 1.2],
  // the broken wall halfway over the stone bridge, with a way past it
  [62, 38, 1.3, 0.7, 1.9], [62.95, 38, 0.6, 0.7, 1.1],
];
/** Low walls along the stone bridge, with gaps where they fell. */
export const PARAPETS: ReadonlyArray<Rect> = [[61, 30, 61.35, 36.4], [61, 41, 61.35, 46], [64.65, 30, 65, 35], [64.65, 39.5, 65, 46]];
export const PARAPET = 0.75;
/** Posts at both ends of both bridges: [x, z, half width, height]. */
export const POSTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [42.8, 35.6, 0.45, 2.1], [46.2, 35.6, 0.45, 2.1], [42.8, 52.4, 0.45, 2.1], [46.2, 52.4, 0.45, 2.1],
  [60.8, 29.6, 0.5, 2.2], [65.2, 29.6, 0.5, 2.2], [60.8, 46.4, 0.5, 2.2], [65.2, 46.4, 0.5, 2.2],
];
export const PIERS: ReadonlyArray<number> = [31.5, 38, 44.5];
export const PILLARS: ReadonlyArray<Point> = [[10, 43], [10, 50], [16.5, 43], [22, 43], [22, 49.5], [27, 49.5], [9, 21.5], [18, 21.5]];
export const TREES: ReadonlyArray<Point> = [
  [45, 24], [55, 28], [67, 28], [43, 33], [54.6, 48.8], [41, 40], [57, 40], [68, 38], [59.3, 34.2], [59, 50], [67, 49],
  [45, 56], [54, 58], [66, 64], [52, 65], [11, 65], [52, 11], [62, 11.5], [27, 41.5],
];
/** [x, z, radius] */
export const ROCKS: ReadonlyArray<readonly [number, number, number]> = [
  [53, 38.5, 1.3], [47.6, 39, 1], [58.4, 43, 1.1], [68, 33.5, 1.2], [40, 49.5, 1.1],
  [50, 23, 1.2], [63, 58, 1.3], [48, 61.5, 1], [24, 64, 1.1], [24, 11.5, 1],
];
/** [x, z, length, turn] */
export const LOGS: ReadonlyArray<readonly [number, number, number, number]> = [
  [51, 43.2, 5, 0.3], [67.6, 41.8, 3.8, 0.35], [50, 55, 4.5, 0.2], [56, 24.5, 4.5, -0.2],
];
export const LOG_RADIUS = 0.52;

const holds = ([x0, z0, x1, z1]: Rect, x: number, z: number): boolean => x >= x0 && x < x1 && z >= z0 && z < z1;
const anyHolds = (list: ReadonlyArray<Rect>, x: number, z: number): boolean => list.some((r) => holds(r, x, z));

export const inRiver = (x: number, z: number): boolean => anyHolds(RIVER, x, z);
export const roofed = (x: number, z: number): boolean => anyHolds(ROOMS, x, z) || anyHolds(DOORS, x, z);
export const isOpen = (x: number, z: number): boolean =>
  anyHolds(GRASS, x, z) || roofed(x, z) || holds(PLAZA, x, z) || holds(TERRACE, x, z) || inRiver(x, z) || STAIRS.some((s) => holds(s.area, x, z));

function stairHeight(s: Stair, x: number, z: number): number {
  const [x0, z0, x1, z1] = s.area;
  const t = s.axis === 'x' ? (x - x0) / (x1 - x0) : (z - z0) / (z1 - z0);
  return s.from + (s.to - s.from) * t;
}
/** Ground in plan metres and heights above the banks, below any bridge. */
export function planFloor(x: number, z: number): number {
  const s = STAIRS.find((q) => holds(q.area, x, z));
  if (s) return stairHeight(s, x, z);
  if (holds(TERRACE, x, z)) return LOOKOUT;
  return inRiver(x, z) ? -LIFT : 0;
}
/** Ground height in the world. */
export const floorAt = (x: number, z: number): number => planFloor(x + 36, z + 39) + LIFT;

const cells = ([x0, z0, x1, z1]: Rect): Rect => [2 * (x0 + 3), 2 * z0, 2 * (x1 + 3) - 1, 2 * z1 - 1];
export const SITES: { A: Rect } = { A: cells(PLAZA) };
export const siteAt = (x: number, z: number): 'A' | null => (holds(PLAZA, x + 36, z + 39) ? 'A' : null);

const inCells = (list: ReadonlyArray<Point>): ReadonlyArray<Point> => list.map(([x, z]) => [colOf(x), rowOf(z)]);
export const SPAWNS: Record<'t' | 'ct', ReadonlyArray<Point>> = {
  t: inCells([[37, 73], [33, 72], [41, 72], [30, 74], [44, 74]]),
  ct: inCells([[37, 5], [33, 6], [41, 6], [30, 4], [44, 4]]),
};
export const YAW = { t: 0, ct: Math.PI } as const;
export const FFA_PLACES: ReadonlyArray<Point> = [
  [37, 5], [11, 11], [63, 10], [7, 19], [20, 24.5], [7.5, 33], [7, 52], [28, 52], [18.5, 29], [28, 28],
  [52, 21.5], [68, 22], [44, 28], [66.5, 36], [40, 38.2], [55, 50], [68, 54], [42, 59], [9, 62], [66, 67], [37, 73],
];
export const FFA_SPAWNS: ReadonlyArray<{ x: number; z: number }> = FFA_PLACES.map(([x, z]) => ({ x: wx(x), z: wz(z) }));

/** Joins half-metre squares that pass `test` into as few rectangles as it can. In plan metres. */
export function joinSquares(test: (x: number, z: number) => boolean, from: Point, to: Point): Rect[] {
  const w = Math.round((to[0] - from[0]) * 2);
  const h = Math.round((to[1] - from[1]) * 2);
  const left = Array.from({ length: h }, (_, j) => Array.from({ length: w }, (_, i) => test(from[0] + i / 2 + 0.25, from[1] + j / 2 + 0.25)));
  const out: Rect[] = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (!left[j]![i]) continue;
    let a = i;
    while (a < w && left[j]![a]) a++;
    let b = j + 1;
    while (b < h && left[b]!.slice(i, a).every(Boolean)) b++;
    for (let y = j; y < b; y++) left[y]!.fill(false, i, a);
    out.push([from[0] + i / 2, from[1] + j / 2, from[0] + a / 2, from[1] + b / 2]);
  }
  return out;
}
/** The minimap: everything you cannot walk on, as [column, row, width, height]. */
export const wallRects = (): Rect[] =>
  joinSquares((x, z) => !isOpen(x, z), [-3, 0], [75, 78]).map(([x0, z0, x1, z1]) => [2 * (x0 + 3), 2 * z0, 2 * (x1 - x0), 2 * (z1 - z0)]);
/** Extra colours on the minimap, in the same cells. */
export const MAP_PAINT: ReadonlyArray<{ color: string; rect: Rect }> = [
  ...RIVER.map((r) => ({ color: 'rgba(63,132,150,0.95)', rect: r })),
  ...STAIRS.slice(0, 3).map((s) => ({ color: 'rgba(150,128,88,0.95)', rect: s.area })),
  ...[ROPE_BRIDGE, STONE_BRIDGE].map((r) => ({ color: 'rgba(196,168,114,0.95)', rect: r })),
  ...ROOMS.map((r) => ({ color: 'rgba(140,132,112,0.92)', rect: r })),
].map(({ color, rect: [x0, z0, x1, z1] }) => ({ color, rect: [2 * (x0 + 3), 2 * z0, 2 * (x1 - x0), 2 * (z1 - z0)] }));

/** Walls stand on the temple side or are part of the ring round the outside. */
export const isTemple = (x: number, z: number): boolean => x < 40 && z > 13.5 && z < 61 && !(x >= 38 && z > 20 && z < 34);
export const nearOpen = (x: number, z: number, d: number): boolean => {
  for (let a = -d; a <= d; a += 0.5) for (let b = -d; b <= d; b += 0.5) if (isOpen(x + a, z + b)) return true;
  return false;
};
/** Solid stone of the temple, and the wall round the rest. */
export const templeWalls = (): Rect[] => joinSquares((x, z) => !isOpen(x, z) && isTemple(x, z), [0, 13.5], [40, 61]);
export const outerWalls = (): Rect[] => joinSquares((x, z) => !isOpen(x, z) && !isTemple(x, z) && nearOpen(x, z, 1.5), [-4, -2], [76, 80]);
/** Steps of the pyramids over the roof: [x0, z0, x1, z1, bottom, top]. */
export const PYRAMID: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
  [4, 16, 24, 26, CEILING, 5.6], [4, 26, 11.5, 38, CEILING, 5.6],
  ...[0, 1, 2, 3, 4, 5].map((n) => [3.5 + n * 2.1, 37.5 + n * 1.35, 32 - n * 2.1, 55.5 - n * 1.35, CEILING + n * 1.35, CEILING + (n + 1) * 1.35] as const),
  [13.8, 43.5, 21.2, 49, 12.7, 16],
  ...[0, 1, 2].map((n) => [6 + n * 2, 17.5 + n * 1.2, 20 - n * 2, 25.6 - n * 1.2, 5.6 + n * 1.1, 6.7 + n * 1.1] as const),
];

const block = ([x0, z0, x1, z1]: Rect, top: number, bottom = -LIFT): Block => ({
  x: wx((x0 + x1) / 2), z: wz((z0 + z1) / 2), hw: (x1 - x0) / 2, hd: (z1 - z0) / 2, h: top + LIFT, y0: Math.max(0, bottom + LIFT),
});
const about = (x: number, z: number, w: number, d: number): Rect => [x - w / 2, z - d / 2, x + w / 2, z + d / 2];

/** Everything that stops players, bullets and grenades, and everything you can stand on. */
export function solids(): { obstacles: Block[]; platforms: Platform[]; ramps: Ramp[] } {
  const obstacles: Block[] = [];
  const platforms: Platform[] = [];
  const ramps: Ramp[] = [];
  const stand = (b: Block) => {
    obstacles.push(b);
    platforms.push({ x: b.x, z: b.z, hw: b.hw, hd: b.hd, yaw: b.yaw, y: b.h });
  };
  for (const r of [...GRASS, ...ROOMS, ...DOORS, PLAZA]) stand(block(r, 0));
  stand(block(TERRACE, LOOKOUT));
  for (const { area, axis, from, to } of STAIRS) {
    const [x0, z0, x1, z1] = area;
    const b = block(area, 0);
    ramps.push({ axis, x: b.x, z: b.z, hw: b.hw, hd: b.hd, x0: wx(x0), x1: wx(x1), z0: wz(z0), z1: wz(z1), y0: from + LIFT, y1: to + LIFT });
    // slices kept just under the surface, so shots and grenades hit the steps
    const n = 12;
    for (let i = 0; i < n; i++) {
      const top = Math.min(from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n);
      const cut = (lo: number, hi: number, k: number) => lo + ((hi - lo) * k) / n;
      if (top > -LIFT) obstacles.push(block(axis === 'x' ? [cut(x0, x1, i), z0, cut(x0, x1, i + 1), z1] : [x0, cut(z0, z1, i), x1, cut(z0, z1, i + 1)], top));
    }
  }
  // the rope bridge in short lengths that follow its sag
  for (let z = ROPE_BRIDGE[1]; z < ROPE_BRIDGE[3]; z++) {
    const top = sag(z + 0.5);
    stand(block([ROPE_BRIDGE[0], z, ROPE_BRIDGE[2], z + 1], top, top - 0.12));
  }
  stand(block(STONE_BRIDGE, 0, -0.5));
  for (const z of PIERS) obstacles.push(block([61.2, z - 0.7, 64.8, z + 0.7], -0.5));
  for (const r of PARAPETS) stand(block(r, PARAPET, 0));
  for (const [x, z, w, d, h] of STONES) stand(block(about(x, z, w, d), h, 0));
  for (const [x, z, half, h] of POSTS) stand(block(about(x, z, half * 2, half * 2), h));
  for (const [x, z] of PILLARS) obstacles.push(block(about(x, z, 1.15, 1.15), CEILING, 0));
  for (const [x, z] of TREES) obstacles.push(block(about(x, z, 1, 1), 9, planFloor(x, z)));
  for (const [x, z, r] of ROCKS) stand(block(about(x, z, r * 1.75, r * 1.45), planFloor(x, z) + r * 1.3, planFloor(x, z)));
  for (const [x, z, length, turn] of LOGS) {
    const y = planFloor(x, z);
    stand({ ...block(about(x, z, length, LOG_RADIUS * 1.8), y + 1, y), yaw: -turn });
  }
  for (const r of templeWalls()) obstacles.push(block(r, CEILING));
  for (const r of outerWalls()) obstacles.push(block(r, OUTER_WALL + 1));
  for (const r of ROOMS) obstacles.push(block(r, CEILING + 1, CEILING));
  for (const r of DOORS) obstacles.push(block(r, CEILING, LINTEL));
  for (const [x0, z0, x1, z1, bottom, top] of PYRAMID) obstacles.push(block([x0, z0, x1, z1], top, bottom));
  return { obstacles, platforms, ramps };
}
