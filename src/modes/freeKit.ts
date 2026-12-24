/** What a Free-for-all player has picked from the menu. Everything is free, so it is simply theirs until changed. */
import { NADE_MAX, NADE_TOTAL_MAX, canCarry, nadeCount, startNades } from '../combat/nades';
import type { NadeBag, NadeKind } from '../combat/nades';
import { noGuns } from './loadout';
import type { Guns } from './loadout';

export type Wear = '' | 'vest' | 'helmet';
export interface FreeKit {
  guns: Guns;
  /** Grenades carried at every spawn. */
  nades: NadeBag;
  wear: Wear;
}
export const RIFLE = 0;
export const startKit = (): FreeKit => ({ guns: { ...noGuns(), primary: RIFLE }, nades: startNades(), wear: '' });

/** Each pick adds one; picking a kind you have the most of puts it back. Null when the bag is full of others. */
export function pickNade(bag: NadeBag, kind: NadeKind): NadeBag | null {
  if (canCarry(bag, kind)) return { ...bag, [kind]: bag[kind] + 1 };
  return bag[kind] > 0 ? { ...bag, [kind]: 0 } : null;
}
/** Whether a fresh pick can be handed over now. One bag per life, or the menu would be an endless supply. */
export const canHandOver = (given: NadeBag, kind: NadeKind): boolean =>
  given[kind] < NADE_MAX[kind] && nadeCount(given) < NADE_TOTAL_MAX;

export const cleanWear = (x: unknown): Wear => (x === 'vest' || x === 'helmet' ? x : '');
