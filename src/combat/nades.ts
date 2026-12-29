/** CS2 grenade types and carry limits. Pure data, no game state. */
export type NadeKind = 'he' | 'flash' | 'smoke' | 'molotov' | 'decoy';

export const NADE_KINDS: NadeKind[] = ['he', 'flash', 'smoke', 'molotov', 'decoy'];
export const NADE_NAMES: Record<NadeKind, string> = {
  he: 'HE', flash: 'Flashbang', smoke: 'Smoke', molotov: 'Molotov', decoy: 'Decoy',
};
export const NADE_MAX: Record<NadeKind, number> = { he: 1, flash: 2, smoke: 1, molotov: 1, decoy: 1 };
export const NADE_TOTAL_MAX = 4;

export type NadeBag = Record<NadeKind, number>;
export const startNades = (): NadeBag => ({ he: 1, flash: 1, smoke: 0, molotov: 0, decoy: 0 });

export const nadeCount = (bag: NadeBag): number => NADE_KINDS.reduce((n, k) => n + bag[k], 0);
export const canCarry = (bag: NadeBag, kind: NadeKind): boolean =>
  bag[kind] < NADE_MAX[kind] && nadeCount(bag) < NADE_TOTAL_MAX;

/** The next kind held after `from`, or `from` itself when the bag is empty. */
export function nextNade(bag: NadeBag, from: NadeKind): NadeKind {
  const start = NADE_KINDS.indexOf(from);
  for (let i = 1; i <= NADE_KINDS.length; i++) {
    const kind = NADE_KINDS[(start + i) % NADE_KINDS.length]!;
    if (bag[kind] > 0) return kind;
  }
  return from;
}

/** Scales how long every flash lasts. 1 is a full flash of about 6 seconds. */
const FLASH_TIME = 0.7;
/** Metres a flashbang still reaches your eyes. */
export const FLASH_REACH = 60;
/**
 * How a flash blinds: fully white for `hold` seconds, then fading for `fade`.
 * `facing` is 1 when you look straight at it and -1 with your back to it. Distance matters little until far away.
 */
export function flashBlind(distance: number, facing: number): { white: number; hold: number; fade: number } {
  if (distance > FLASH_REACH) return { white: 0, hold: 0, fade: 0 };
  const near = Math.min(1, 1.25 - distance / 75);
  const seen = facing > 0.45 ? 1 : facing > -0.2 ? 0.5 : 0.18;
  const power = near * seen;
  return { white: Math.min(1, 0.25 + power * 1.1), hold: FLASH_TIME * 2.6 * power * power, fade: FLASH_TIME * (0.7 + 2.9 * power) };
}
