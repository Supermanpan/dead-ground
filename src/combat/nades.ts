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
