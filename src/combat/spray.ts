/**
 * Hip fire in the manner of Counter-Strike: every gun throws its bullets along a fixed path that you can learn
 * and pull against. The first bullet goes to the crosshair, the next ones climb, then swing from side to side.
 * The view follows only part of the way, so in a long burst the bullets land above the crosshair.
 */
import { matchGun } from '../game/arsenal';
import type { Offset } from './ballistics';

/** Steps from each bullet to the next as [left, up], in units of STEP. */
type Path = ReadonlyArray<readonly [number, number]>;
const STEP = 0.00096;

const AK: Path = [[4, 7], [-4, 19], [3, 29], [1, 31], [-13, 31], [-8, 28], [-13, 21], [17, 12], [42, -3], [21, 2], [-12, 11], [15, 7], [26, -8], [3, 4], [-40, 1],
  [-19, 7], [-14, 10], [-27, 0], [-33, -10], [21, -2], [-7, 3], [7, 9], [8, 4], [-19, -3], [-5, 6], [20, -1], [33, -4], [45, -21], [14, 1]];
const M4A4: Path = [[-2, 7], [0, 9], [6, 16], [-7, 21], [9, 23], [5, 27], [-16, 15], [-11, 13], [-22, 5], [4, 11], [18, 6], [30, -4], [24, 0], [25, -6], [0, 4],
  [-8, 4], [11, 1], [13, -2], [-2, 2], [-33, -1], [-10, 6], [-27, 3], [-10, 2], [-11, 0], [12, 0], [-6, 5], [-4, 5], [-3, 1], [-4, -1]];
const M4A1S: Path = [[-1, 6], [0, 4], [4, 14], [-4, 18], [6, 21], [4, 24], [-14, 14], [-8, 12], [-18, 5], [4, 10], [14, 5], [25, -3], [19, 0], [22, -3], [-1, 3],
  [-8, 3], [9, 1], [13, -2], [-3, 2]];
const FAMAS: Path = [[4, 5], [-1, 4], [6, 10], [1, 17], [0, 20], [-14, 18], [-16, 12], [6, 12], [20, 8], [16, 5], [13, 2], [-4, 5], [-23, 4], [-12, 6], [-20, -3],
  [-5, 0], [-15, 0], [-3, 5], [4, 3], [25, -1], [3, 2], [-11, 0], [-15, -7], [-15, -10]];
const AUG: Path = [[-5, 6], [0, 13], [5, 22], [7, 26], [-5, 29], [-9, 30], [-14, 21], [-6, 15], [-14, 13], [16, 11], [5, 6], [-13, 0], [-1, 6], [22, 5], [38, -11],
  [31, -13], [3, 6], [5, 5], [9, 0], [-24, 1], [-32, 3], [-15, 6], [5, 1], [17, -3], [29, -11], [19, 0], [-16, 6], [-16, 3], [-4, 1]];
const UMP: Path = [[1, 6], [4, 8], [2, 18], [4, 23], [9, 23], [3, 26], [-11, 17], [4, 12], [-9, 13], [-18, 8], [-15, 5], [1, 3], [-5, 6], [0, 6], [-9, -3],
  [-5, -1], [12, 4], [19, 1], [1, -2], [-15, -5], [-17, -2], [6, 3], [20, -2], [3, -1]];

/** Which path a gun follows, how strongly, and whether it is mirrored so that sister guns do not feel the same. */
interface Spray {
  path: Path;
  size: number;
  flip?: boolean;
}
const SPRAYS: Record<string, Spray> = {
  rifle: { path: AK, size: 1 },
  m4a4: { path: M4A4, size: 1 },
  m4a1s: { path: M4A1S, size: 1 },
  famas: { path: FAMAS, size: 1 },
  aug: { path: AUG, size: 0.9 },
  smg: { path: UMP, size: 0.75, flip: true },
  ump45: { path: UMP, size: 1 },
  mp9: { path: UMP, size: 0.95, flip: true },
  bizon: { path: UMP, size: 0.7 },
  mp7: { path: UMP, size: 0.8 },
  p90: { path: UMP, size: 0.85, flip: true },
  lmg: { path: M4A4, size: 1.1, flip: true },
  negev: { path: AK, size: 1.15, flip: true },
  cz75: { path: UMP, size: 1.35 },
};
/** Not guns that kick in Counter-Strike's way: these keep the old behaviour. */
const PLAIN = new Set(['launcher', 'katana', 'knife', 'nade', 'zeus']);
/** Guns that are hopeless from the hip in Counter-Strike too: they keep their wide cone, still or not. */
const NEEDS_SCOPE = new Set(['sniper', 'ssg08', 'scar20']);

export const hasSpray = (id: string): boolean => !PLAIN.has(id);

/** How far bullet `index` + 1 lands from bullet `index` (0 = first). `up` and `side` are for guns fired one shot at a time. */
export function sprayStep(id: string, index: number, up: number, side: number): Offset {
  const s = SPRAYS[id];
  if (!s) return { yaw: side * (index % 2 ? -1 : 1), pitch: up * (index < 6 ? 1 : 0.35) };
  const turn = (s.flip ? -1 : 1) * s.size * STEP;
  const step = s.path[index];
  if (step) return { yaw: step[0] * turn, pitch: step[1] * s.size * STEP };
  // Past the end of the path it only sways, and comes back to where it was.
  return { yaw: Math.cos((index - s.path.length) * (Math.PI / 8)) * 14 * turn, pitch: 0 };
}

/** Share of the kick the view shows. The bullets take all of it. */
export const VIEW_SHARE = 0.45;

/** Below this share of run speed a gun is as steady as when standing. */
export const STEADY = 0.34;
/** What running adds, in radians at full speed: the "inaccuracy move" of each gun in Counter-Strike's own files. */
const MOVING: Record<string, number> = {
  rifle: 0.175, m4a4: 0.138, m4a1s: 0.093, famas: 0.114, aug: 0.135, scar20: 0.19,
  sniper: 0.176, ssg08: 0.123,
  smg: 0.03, ump45: 0.04, mp9: 0.028, bizon: 0.03, mp7: 0.028, p90: 0.044,
  pistol: 0.022, p250: 0.024, dualies: 0.026, fiveseven: 0.02, cz75: 0.026, deagle: 0.048, r8: 0.05,
  shotgun: 0.044, mag7: 0.045, xm1014: 0.05, lmg: 0.161, negev: 0.125,
};
/** Speed is a share of the gun's own top speed. Nothing up to 34%, then it jumps: a fourth root, as in Counter-Strike. */
export function runCone(id: string, speed: number): number {
  const over = (speed - STEADY) / (0.95 - STEADY);
  return over <= 0 ? 0 : (MOVING[id] ?? 0) * Math.min(1, over) ** 0.25;
}
/** Random scatter from the hip: small. Shotguns and scoped guns keep their wide cone. Running comes on top (runCone). */
export function hipCone(id: string, cone: number, base: number, bloom: number): number {
  if (!hasSpray(id) || NEEDS_SCOPE.has(id) || id === 'shotgun' || matchGun(id)?.pellets) return cone;
  return Math.min(cone, base * 0.16 + bloom * 0.3);
}
