/**
 * Dust 2: the map file supplied by the owner of the game, at full size.
 * What you see and walk on is in dust2.glb; this holds the plan that goes with it. Plan positions are points of a
 * picture 1500 across, seen from above. Heights and the minimap were surveyed by tools/dust2/walk.mjs.
 */
import DATA from './dust2.json';

export const SIZE = 1500;
/** Metres per point. */
export const CELL = 3.6475 * 0.0254;
export const cellX = (v: number): number => (v - SIZE / 2) * CELL;
export const cellZ = cellX;
const back = (m: number): number => m / CELL + SIZE / 2;

type Rect = readonly [number, number, number, number];
type Spot = readonly [number, number, number];
export const SITES = DATA.sites as unknown as Record<'A' | 'B', Rect>;
export function siteAt(x: number, z: number): 'A' | 'B' | null {
  const c = back(x);
  const r = back(z);
  for (const n of ['A', 'B'] as const) {
    const s = SITES[n];
    if (c >= s[0] && c <= s[2] && r >= s[1] && r <= s[3]) return n;
  }
  return null;
}

const spots = DATA.at as unknown as Record<'t' | 'ct' | 'ffa', ReadonlyArray<Spot>>;
const cells = (list: ReadonlyArray<Spot>) => list.map(([x, , z]) => [back(x), back(z)] as const);
export const SPAWNS = { t: cells(spots.t), ct: cells(spots.ct) };
export const YAW = { t: -Math.PI / 2, ct: Math.PI / 2 } as const;
export const FFA_SPAWNS: ReadonlyArray<{ x: number; z: number }> = spots.ffa.map(([x, , z]) => ({ x, z }));

let below: ((x: number, z: number) => number) | null = null;
/** Once the map is there, its own floors answer. */
export const useFloors = (f: typeof below): void => { below = f; };
/** Ground height under any bridge or roof. Before the map has loaded: that of the nearest spawn. */
export function floorAt(x: number, z: number): number {
  let best = Infinity;
  let y = 0;
  for (const list of Object.values(spots)) for (const s of list) {
    const d = Math.hypot(s[0] - x, s[2] - z);
    if (d < best) { best = d; y = s[1]; }
  }
  return best < 0.05 || !below ? y : below(x, z);
}

const open = (runs: number[]): Uint8Array => {
  const out = new Uint8Array(DATA.w * DATA.h);
  for (let i = 0, at = 0; i < runs.length; i += 2) { out.fill(runs[i]!, at, at + runs[i + 1]!); at += runs[i + 1]!; }
  return out;
};
const reach = open(DATA.reach);
/** Crates and ledges are yours to climb; rooftops and the rocks around the map are not. */
export function within(x: number, z: number, y: number): boolean {
  const c = Math.round(x / DATA.step) + DATA.w / 2;
  const r = Math.round(z / DATA.step) + DATA.h / 2;
  return c >= 0 && r >= 0 && c < DATA.w && r < DATA.h && y * 10 <= reach[r * DATA.w + c]!;
}

/** The minimap: every spot you can walk on, lighter the higher it is. */
export const MAP_PAINT: ReadonlyArray<{ rect: Rect; color: string }> = (() => {
  const plan = open(DATA.plan);
  const size = DATA.step / CELL;
  const out: { rect: Rect; color: string }[] = [];
  for (let r = 0; r < DATA.h; r++) {
    for (let c = 0; c < DATA.w; ) {
      const v = plan[r * DATA.w + c]!;
      const tone = Math.round(v / 6);
      let n = 1;
      while (c + n < DATA.w && Math.round(plan[r * DATA.w + c + n]! / 6) === tone && !v === !plan[r * DATA.w + c + n]!) n++;
      if (v) {
        const k = 0.62 + (Math.min(tone, 16) / 16) * 0.42;
        out.push({ rect: [back((c - DATA.w / 2 - 0.55) * DATA.step), back((r - DATA.h / 2 - 0.55) * DATA.step), size * (n + 0.1), size * 1.1], color: `rgb(${Math.round(196 * k)},${Math.round(168 * k)},${Math.round(114 * k)})` });
      }
      c += n;
    }
  }
  return out;
})();
/** The minimap starts out as solid wall. */
export const wallRects = (): ReadonlyArray<Rect> => [[0, 0, SIZE, SIZE]];
