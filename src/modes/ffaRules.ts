import { matchGun } from '../game/arsenal';

/** Free-for-all rules. Pure numbers, run by whoever hosts the match. */
export const SCORE_LIMIT = 25;
export const MATCH_SECONDS = 600;
export const RESPAWN_SECONDS = 3;
export const SPAWN_SHIELD = 1.5;
export const REGEN_DELAY = 4;
export const REGEN_PER_SECOND = 45;
export const MAX_HP = 100;

/** [damage, range modifier] of the first guns; the rest are in the arsenal. Counter-Strike 2 values, per pellet. */
const DAMAGE: Record<string, readonly [number, number]> = {
  rifle: [36, 0.98],
  shotgun: [26, 0.7],
  pistol: [35, 0.91],
  smg: [28, 0.87],
  sniper: [115, 0.99],
  lmg: [32, 0.97],
};
/** Where pellets landed. Chest and arms count the same. */
export interface Landed {
  head?: number;
  body?: number;
  stomach?: number;
  leg?: number;
}
const METRES_PER_500 = 12.7;

/** Nobody wears armour in matches, so this is Counter-Strike's damage to an unarmoured player. */
export function pvpDamage(id: string, distance: number, hit: Landed): number {
  const own = matchGun(id);
  const [base, range] = DAMAGE[id] ?? (own ? [own.dmg, own.range] : [0, 1]);
  if (!base || (own?.reach !== undefined && distance > own.reach)) return 0;
  const per = base * range ** (distance / METRES_PER_500);
  const at = (n: number | undefined, times: number) => (n ?? 0) * Math.floor(per * times);
  return at(hit.head, own?.head ?? 4) + at(hit.body, 1) + at(hit.stomach, 1.25) + at(hit.leg, 0.75);
}

export const KNIFE_REACH = 2.1;
/** Left button slashes, right button stabs. */
export const knifeDamage = (stab: boolean, behind: boolean): number => (stab ? (behind ? 180 : 65) : behind ? 90 : 40);

/** Tagging: the share of your speed that is left when a bullet lands, by what hit you. Heavier rounds hold you more,
 *  and landing several in a row holds you down. It wears off by TAG_RECOVERY a second, so a rifle hit lasts a bit over a second. */
const TAG: Record<string, number> = {
  rifle: 0.45, shotgun: 0.45, pistol: 0.65, smg: 0.6, sniper: 0.35, lmg: 0.45, knife: 0.6, katana: 0.6, he: 0.6, bomb: 0.6,
};
export const TAG_RECOVERY = 0.45;
export const TAG_FLOOR = 0.3;
export function tagKeep(id: string, damage: number): number {
  const own = matchGun(id);
  const keep = TAG[id] ?? (own ? TAG[own.like] ?? 0.55 : 0.55);
  return Math.min(0.85, keep + Math.max(0, 20 - damage) * 0.012); // a graze from far away holds you less
}
/** What is left after a hit that keeps `keep`, when `now` was left before it. */
export const tagged = (now: number, keep: number): number => Math.max(TAG_FLOOR, Math.min(now, keep) - (now < 0.95 ? 0.06 : 0));

/** Metres. Counter-Strike's blast reaches 9.75 m; this one is stronger on purpose. */
export const BLAST_RADIUS = 12;
/** This close, nobody walks away. */
export const BLAST_KILLS = 2.6;
export function blastDamage(distance: number): number {
  if (distance >= BLAST_RADIUS) return 0;
  if (distance <= BLAST_KILLS) return 200;
  return Math.round(98 * (1 - (distance - BLAST_KILLS) / (BLAST_RADIUS - BLAST_KILLS)) ** 1.25);
}

export interface Point {
  x: number;
  z: number;
}

/** One of the three spawns farthest from every living enemy. `roll` is 0 to 1. */
export function pickSpawn(spawns: ReadonlyArray<Point>, enemies: ReadonlyArray<Point>, roll: number): Point {
  const scored = spawns
    .map((s) => ({ s, d: Math.min(1e9, ...enemies.map((e) => Math.hypot(e.x - s.x, e.z - s.z))) }))
    .sort((a, b) => b.d - a.d);
  const pool = enemies.length ? scored.slice(0, 3) : scored;
  return pool[Math.min(pool.length - 1, Math.floor(roll * pool.length))]!.s;
}

export interface Score {
  id: string;
  kills: number;
  deaths: number;
}

/** Most kills first; fewer deaths breaks a tie. */
export const standings = <T extends Score>(rows: T[]): T[] =>
  [...rows].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
