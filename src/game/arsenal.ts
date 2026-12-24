/**
 * The guns added for the buy menu. One row holds everything about a gun, and the
 * other tables (recoil, speed, damage, sound, reload pose) read it from here.
 */
export interface MatchGun {
  id: string;
  name: string;
  kind: 'pistol' | 'main' | 'zeus';
  /** The original gun whose hands, reload motion and reload sounds it shares. */
  like: 'pistol' | 'smg' | 'shotgun' | 'sniper' | 'lmg' | 'rifle';
  dmg: number;
  /** Rounds per minute. */
  rpm: number;
  auto: boolean;
  mag: number;
  reload: number;
  /** Top speed out of 250. */
  speed: number;
  /** [hip cone, aimed cone, climb per shot, sideways per shot, how fast the sights come up] */
  feel: readonly [number, number, number, number, number];
  /** Full damage to `from` metres, `far` damage beyond `to`; `head` multiplies. */
  hurt: { near: number; far: number; from: number; to: number; head: number };
  /** Share of damage that gets through armour. */
  pierce: number;
  sound: { base: 'rifle' | 'pistol' | 'pop' | 'chatter' | 'smg' | 'heavy' | 'shotgun' | 'boom' | 'sniper' | 'lmg' | 'zap'; pitch: number; vol: number };
  pellets?: number;
  shellReload?: boolean;
  pump?: boolean;
  /** Seconds to work the bolt between shots. */
  bolt?: number;
  /** Field of view through its scope. */
  scope?: number;
  dual?: boolean;
  /** Seconds until a spent charge is back. */
  recharge?: number;
}
const hurt = (near: number, far: number, from: number, to: number, head: number) => ({ near, far, from, to, head });

export const FIRST_MATCH_GUN = 10;
export const MATCH_GUNS: ReadonlyArray<MatchGun> = [
  // pistols
  { id: 'p250', name: 'P250', kind: 'pistol', like: 'pistol', dmg: 38, rpm: 400, auto: false, mag: 13, reload: 2.2, speed: 240, feel: [0.024, 0.0025, 0.021, 0.005, 8], hurt: hurt(37, 20, 10, 28, 1.5), pierce: 0.64, sound: { base: 'pop', pitch: 1, vol: 1 } },
  { id: 'dualies', name: 'Dual Berettas', kind: 'pistol', like: 'pistol', dmg: 38, rpm: 500, auto: false, mag: 30, reload: 3.77, speed: 240, feel: [0.03, 0.011, 0.014, 0.007, 6], hurt: hurt(36, 18, 9, 26, 1.4), pierce: 0.575, sound: { base: 'pop', pitch: 1.08, vol: 0.92 }, dual: true },
  { id: 'fiveseven', name: 'Five-SeveN', kind: 'pistol', like: 'pistol', dmg: 32, rpm: 400, auto: false, mag: 20, reload: 2.2, speed: 240, feel: [0.022, 0.002, 0.015, 0.004, 8], hurt: hurt(32, 21, 13, 32, 1.6), pierce: 0.91, sound: { base: 'pop', pitch: 1.2, vol: 0.92 } },
  { id: 'cz75', name: 'CZ75-Auto', kind: 'pistol', like: 'pistol', dmg: 31, rpm: 600, auto: true, mag: 12, reload: 2.83, speed: 240, feel: [0.026, 0.006, 0.018, 0.008, 7.5], hurt: hurt(31, 16, 8, 24, 1.5), pierce: 0.776, sound: { base: 'pop', pitch: 1.12, vol: 0.95 } },
  { id: 'r8', name: 'R8 Revolver', kind: 'pistol', like: 'pistol', dmg: 86, rpm: 100, auto: false, mag: 8, reload: 2.27, speed: 220, feel: [0.03, 0.001, 0.055, 0.006, 6], hurt: hurt(80, 60, 18, 45, 1.6), pierce: 0.932, sound: { base: 'heavy', pitch: 0.86, vol: 1 } },
  { id: 'deagle', name: 'Desert Eagle', kind: 'pistol', like: 'pistol', dmg: 53, rpm: 267, auto: false, mag: 7, reload: 2.2, speed: 230, feel: [0.034, 0.0015, 0.05, 0.007, 6.5], hurt: hurt(53, 38, 18, 42, 2), pierce: 0.932, sound: { base: 'heavy', pitch: 1, vol: 1 } },
  // submachine guns
  { id: 'ump45', name: 'UMP-45', kind: 'main', like: 'smg', dmg: 35, rpm: 666, auto: true, mag: 25, reload: 3.5, speed: 230, feel: [0.024, 0.0045, 0.0095, 0.0045, 6.6], hurt: hurt(33, 18, 9, 27, 1.4), pierce: 0.65, sound: { base: 'chatter', pitch: 0.82, vol: 1 } },
  { id: 'mp9', name: 'MP9', kind: 'main', like: 'smg', dmg: 26, rpm: 857, auto: true, mag: 30, reload: 2.13, speed: 240, feel: [0.021, 0.0055, 0.0085, 0.0055, 7.6], hurt: hurt(26, 15, 9, 26, 1.4), pierce: 0.6, sound: { base: 'chatter', pitch: 1.18, vol: 0.9 } },
  { id: 'bizon', name: 'PP-Bizon', kind: 'main', like: 'smg', dmg: 27, rpm: 750, auto: true, mag: 64, reload: 2.43, speed: 240, feel: [0.024, 0.0055, 0.0075, 0.0045, 6.6], hurt: hurt(26, 14, 9, 25, 1.35), pierce: 0.575, sound: { base: 'chatter', pitch: 0.96, vol: 0.92 } },
  { id: 'mp7', name: 'MP7', kind: 'main', like: 'smg', dmg: 29, rpm: 750, auto: true, mag: 30, reload: 3.13, speed: 220, feel: [0.022, 0.0035, 0.008, 0.0035, 7.2], hurt: hurt(29, 19, 11, 30, 1.4), pierce: 0.625, sound: { base: 'chatter', pitch: 1.05, vol: 0.92 } },
  { id: 'p90', name: 'P90', kind: 'main', like: 'smg', dmg: 26, rpm: 857, auto: true, mag: 50, reload: 3.37, speed: 230, feel: [0.024, 0.004, 0.0075, 0.005, 7], hurt: hurt(27, 18, 11, 30, 1.35), pierce: 0.69, sound: { base: 'chatter', pitch: 1.28, vol: 0.95 } },
  // mid-tier
  { id: 'mag7', name: 'MAG-7', kind: 'main', like: 'shotgun', dmg: 30, rpm: 71, auto: false, mag: 5, reload: 2.5, speed: 225, feel: [0.058, 0.046, 0.055, 0.009, 5.8], hurt: hurt(22, 4, 6, 16, 1.15), pierce: 0.75, sound: { base: 'shotgun', pitch: 1.1, vol: 1 }, pellets: 8, pump: true },
  { id: 'xm1014', name: 'XM1014', kind: 'main', like: 'shotgun', dmg: 20, rpm: 171, auto: true, mag: 7, reload: 0.45, speed: 215, feel: [0.056, 0.044, 0.038, 0.009, 5.4], hurt: hurt(16, 4, 7, 18, 1.15), pierce: 0.8, sound: { base: 'boom', pitch: 1, vol: 0.95 }, pellets: 6, shellReload: true },
  { id: 'ssg08', name: 'SSG 08', kind: 'main', like: 'sniper', dmg: 88, rpm: 48, auto: false, mag: 10, reload: 3.7, speed: 230, feel: [0.07, 0.0004, 0.05, 0.007, 4.6], hurt: hurt(84, 74, 40, 80, 1.7), pierce: 0.85, sound: { base: 'sniper', pitch: 1.35, vol: 0.8 }, bolt: 0.95, scope: 30.6 },
  { id: 'negev', name: 'Negev', kind: 'main', like: 'lmg', dmg: 35, rpm: 800, auto: true, mag: 150, reload: 5.7, speed: 185, feel: [0.062, 0.006, 0.0115, 0.008, 2.8], hurt: hurt(29, 22, 24, 50, 1.35), pierce: 0.75, sound: { base: 'lmg', pitch: 1.1, vol: 0.95 } },
  // rifles
  { id: 'famas', name: 'FAMAS', kind: 'main', like: 'rifle', dmg: 30, rpm: 666, auto: true, mag: 25, reload: 3.3, speed: 220, feel: [0.034, 0.0022, 0.0105, 0.005, 5.2], hurt: hurt(29, 22, 20, 42, 1.4), pierce: 0.7, sound: { base: 'rifle', pitch: 1.16, vol: 0.92 } },
  { id: 'm4a1s', name: 'M4A1-S', kind: 'main', like: 'rifle', dmg: 38, rpm: 600, auto: true, mag: 20, reload: 3.07, speed: 225, feel: [0.031, 0.0012, 0.009, 0.0035, 5.2], hurt: hurt(33, 25, 22, 46, 1.4), pierce: 0.7, sound: { base: 'smg', pitch: 0.92, vol: 1.3 } },
  { id: 'm4a4', name: 'M4A4', kind: 'main', like: 'rifle', dmg: 33, rpm: 666, auto: true, mag: 30, reload: 3.07, speed: 225, feel: [0.033, 0.0016, 0.0108, 0.005, 5.2], hurt: hurt(31, 24, 22, 45, 1.4), pierce: 0.7, sound: { base: 'rifle', pitch: 1.08, vol: 0.96 } },
  { id: 'aug', name: 'AUG', kind: 'main', like: 'rifle', dmg: 28, rpm: 600, auto: true, mag: 30, reload: 3.77, speed: 220, feel: [0.036, 0.0008, 0.0095, 0.004, 4.4], hurt: hurt(30, 26, 28, 55, 1.4), pierce: 0.9, sound: { base: 'rifle', pitch: 1.02, vol: 0.92 }, scope: 45 },
  { id: 'scar20', name: 'SCAR-20', kind: 'main', like: 'rifle', dmg: 80, rpm: 240, auto: true, mag: 20, reload: 3.07, speed: 200, feel: [0.08, 0.0008, 0.03, 0.007, 3.8], hurt: hurt(74, 66, 40, 80, 1.6), pierce: 0.825, sound: { base: 'heavy', pitch: 0.8, vol: 1 }, scope: 30.6 },
  // equipment
  { id: 'zeus', name: 'Zeus x27', kind: 'zeus', like: 'pistol', dmg: 500, rpm: 60, auto: false, mag: 1, reload: 1, speed: 240, feel: [0.004, 0.002, 0.004, 0, 7], hurt: hurt(500, 0, 4.4, 5, 1), pierce: 1, sound: { base: 'zap', pitch: 1, vol: 1 }, recharge: 30 },
];
const byId = new Map(MATCH_GUNS.map((g) => [g.id, g]));
export const matchGun = (id: string): MatchGun | undefined => byId.get(id);
export const gunIndex = (id: string): number => FIRST_MATCH_GUN + MATCH_GUNS.findIndex((g) => g.id === id);
export const ZEUS = gunIndex('zeus');
/** Is this weapon index a sidearm? The USP-S is number 2. */
export const isPistol = (i: number): boolean => i === 2 || MATCH_GUNS[i - FIRST_MATCH_GUN]?.kind === 'pistol';

/** Spare magazines a gun comes with in Zombie Survival. Matches never run out. */
const SPARE = { pistol: 6, smg: 4, shotgun: 6, sniper: 4, lmg: 2, rifle: 4 };
/** The same guns in the shape the main weapon list uses. */
export const matchWeapons = () =>
  MATCH_GUNS.map((g) => ({
    id: g.id, name: g.name, slot: g.kind === 'pistol' ? 'Pistol' : g.kind === 'zeus' ? 'Zeus' : 'Main', like: g.like,
    dmg: g.dmg, rate: g.rpm / 60, auto: g.auto, pellets: g.pellets ?? 1, mag: g.mag, reserve: g.recharge ? Infinity : g.mag * SPARE[g.like], reload: g.reload,
    shellReload: g.shellReload, pump: g.pump, bolt: g.bolt, dual: g.dual, recharge: g.recharge, reach: g.kind === 'zeus' ? g.hurt.to : undefined, rangeMod: 0.95,
    spread: g.feel[1], moveSpread: 0.05, airSpread: 0.1, kick: Math.min(0.05, g.feel[2]), falloff: g.hurt.to, sfx: g.id,
    scope: g.scope !== undefined, adsFov: g.scope ?? 74, match: true,
  }));
