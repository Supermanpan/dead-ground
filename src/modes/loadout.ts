/** What a player carries in Bomb Defusal, and which number key brings it out. */
import { ZEUS, isPistol } from '../game/arsenal';

/** The pistol everyone starts with. */
export const PISTOL = 2;
export const KNIFE = 8;
export const NADE = 9;

/** Guns by weapon index. There is always a pistol. */
export interface Guns {
  pistol: number;
  primary: number | null;
  extra: number | null;
  zeus: boolean;
}
export const noGuns = (): Guns => ({ pistol: PISTOL, primary: null, extra: null, zeus: false });
export const owns = (g: Guns, gun: number): boolean =>
  gun === ZEUS ? g.zeus : g.pistol === gun || g.primary === gun || g.extra === gun;
/** Whether a gun can be taken without giving one up. The starting pistol does not count. */
export const hasRoom = (g: Guns, gun: number): boolean =>
  gun === ZEUS ? !g.zeus : isPistol(gun) ? g.pistol === PISTOL : g.primary === null || g.extra === null;

/** Weapon under a number key, or null when that slot is empty. */
export function slotWeapon(g: Guns, key: string, nades: number, held = -1): number | null {
  switch (key) {
    case '1': return g.primary;
    case '2': return g.pistol;
    case '3': return g.zeus && held === KNIFE ? ZEUS : KNIFE;
    case '4': return nades > 0 ? NADE : null;
    case '5': return g.extra;
    default: return null;
  }
}

/** Which carried gun has to go to make room for this one: null when there is room. */
export function gunToReplace(g: Guns, gun: number, held: number): number | null {
  if (hasRoom(g, gun)) return null;
  if (isPistol(gun)) return g.pistol;
  return g.extra === held ? g.extra : g.primary;
}

/** Puts a gun in its slot, or in place of the one `gunToReplace` names. */
export function takeGun(g: Guns, gun: number, held: number): { guns: Guns; dropped: number | null } {
  if (owns(g, gun)) return { guns: g, dropped: null };
  const dropped = gunToReplace(g, gun, held);
  if (gun === ZEUS) return { guns: { ...g, zeus: true }, dropped };
  if (isPistol(gun)) return { guns: { ...g, pistol: gun }, dropped };
  const toExtra = dropped === null ? g.primary !== null : dropped === g.extra;
  return { guns: toExtra ? { ...g, extra: gun } : { ...g, primary: gun }, dropped };
}

/** The scroll wheel goes through the slots in key order, skipping empty ones. */
export function nextSlot(g: Guns, held: number, dir: number, nades: number): number {
  const list = [g.primary, g.pistol, KNIFE, g.zeus ? ZEUS : null, nades > 0 ? NADE : null, g.extra].filter((w): w is number => w !== null);
  const at = list.indexOf(held);
  return at < 0 ? g.pistol : list[(at + dir + list.length) % list.length]!;
}

/** What to hold when the thing in hand is gone. */
export const bestGun = (g: Guns): number => g.primary ?? g.extra ?? g.pistol;
