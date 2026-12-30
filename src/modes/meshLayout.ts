/**
 * The plan that goes with a map made of one big mesh: Dust 2 and Mirage, from the files supplied by the owner of the game.
 * What you see and walk on is in the map's .glb. Plan positions are points of a picture 1500 across, seen from above.
 * Heights and the minimap were surveyed by tools/csmap/walk.mjs.
 */
export const SIZE = 1500;

export type Rect = readonly [number, number, number, number];
export type Spot = readonly [number, number, number];
interface Survey { step: number; w: number; h: number; reach: number[]; plan: number[]; at: unknown; sites: unknown }

const open = (runs: number[], size: number): Uint8Array => {
  const out = new Uint8Array(size);
  for (let i = 0, at = 0; i < runs.length; i += 2) { out.fill(runs[i]!, at, at + runs[i + 1]!); at += runs[i + 1]!; }
  return out;
};

/** `CELL` is metres per point, `YAW` which way each side looks at the start, `ink` the colour of the minimap. */
export function meshLayout<Yaw extends { t: number; ct: number }>(DATA: Survey, CELL: number, YAW: Yaw, ink: readonly [number, number, number]) {
  const cellX = (v: number): number => (v - SIZE / 2) * CELL;
  const cellZ = cellX;
  const back = (m: number): number => m / CELL + SIZE / 2;
  const SITES = DATA.sites as unknown as Record<'A' | 'B', Rect>;
  function siteAt(x: number, z: number): 'A' | 'B' | null {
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
  const SPAWNS = { t: cells(spots.t), ct: cells(spots.ct) };
  const FFA_SPAWNS: ReadonlyArray<{ x: number; z: number }> = spots.ffa.map(([x, , z]) => ({ x, z }));

  let below: ((x: number, z: number) => number) | null = null;
  // Once the map is there, its own floors answer.
  const useFloors = (f: typeof below): void => { below = f; };
  // Ground height under any bridge or roof. Before the map has loaded: that of the nearest spawn.
  function floorAt(x: number, z: number): number {
    let best = Infinity;
    let y = 0;
    for (const list of Object.values(spots)) for (const s of list) {
      const d = Math.hypot(s[0] - x, s[2] - z);
      if (d < best) { best = d; y = s[1]; }
    }
    return best < 0.05 || !below ? y : below(x, z);
  }

  const reach = open(DATA.reach, DATA.w * DATA.h);
  // Crates and ledges are yours to climb; rooftops and the rocks around the map are not.
  function within(x: number, z: number, y: number): boolean {
    const c = Math.round(x / DATA.step) + DATA.w / 2;
    const r = Math.round(z / DATA.step) + DATA.h / 2;
    return c >= 0 && r >= 0 && c < DATA.w && r < DATA.h && y * 10 <= reach[r * DATA.w + c]!;
  }

  // The minimap: every spot you can walk on, lighter the higher it is.
  const MAP_PAINT: ReadonlyArray<{ rect: Rect; color: string }> = (() => {
    const plan = open(DATA.plan, DATA.w * DATA.h);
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
          out.push({ rect: [back((c - DATA.w / 2 - 0.55) * DATA.step), back((r - DATA.h / 2 - 0.55) * DATA.step), size * (n + 0.1), size * 1.1], color: `rgb(${ink.map((v) => Math.round(v * k)).join()})` });
        }
        c += n;
      }
    }
    return out;
  })();
  // The minimap starts out as solid wall.
  const wallRects = (): ReadonlyArray<Rect> => [[0, 0, SIZE, SIZE]];
  return { SIZE, CELL, cellX, cellZ, SITES, siteAt, SPAWNS, YAW, FFA_SPAWNS, useFloors, floorAt, within, MAP_PAINT, wallRects };
}
