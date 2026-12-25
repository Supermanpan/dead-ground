import { matchGun } from '../game/arsenal';

/** Free-for-all rules. Pure numbers, run by whoever hosts the match. */
export const SCORE_LIMIT = 25;
export const MATCH_SECONDS = 600;
export const RESPAWN_SECONDS = 3;
export const SPAWN_SHIELD = 1.5;
export const REGEN_DELAY = 4;
export const REGEN_PER_SECOND = 45;
export const MAX_HP = 100;
/** Armour on the ground: how close you have to be, and how long until the next set. */
export const ARMOR_REACH = 1.3;
export const ARMOR_SECONDS = 25;

interface Damage {
  near: number;
  far: number;
  /** Full damage up to `from` metres, falling to `far` at `to`. */
  from: number;
  to: number;
  head: number;
}

/** Per pellet, by weapon id. */
const DAMAGE: Record<string, Damage> = {
  rifle: { near: 34, far: 25, from: 22, to: 45, head: 1.4 },
  shotgun: { near: 17, far: 4, from: 7, to: 18, head: 1.15 },
  pistol: { near: 34, far: 20, from: 12, to: 30, head: 1.5 },
  smg: { near: 28, far: 18, from: 10, to: 28, head: 1.4 },
  sniper: { near: 110, far: 100, from: 40, to: 80, head: 1.6 },
  knife: { near: 40, far: 40, from: 3, to: 4, head: 1 },
  lmg: { near: 30, far: 24, from: 28, to: 55, head: 1.35 },
};

export function pvpDamage(id: string, distance: number, heads: number, bodies: number): number {
  const d = DAMAGE[id] ?? matchGun(id)?.hurt;
  if (!d) return 0;
  const t = Math.max(0, Math.min(1, (distance - d.from) / (d.to - d.from)));
  const per = d.near + (d.far - d.near) * t;
  return Math.round(per * (bodies + heads * d.head));
}

export const KNIFE_REACH = 2.1;
export const BACKSTAB = 150;

export const BLAST_RADIUS = 7;
export const blastDamage = (distance: number): number =>
  distance >= BLAST_RADIUS ? 0 : Math.round(140 * (1 - (distance / BLAST_RADIUS) * 0.75));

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
