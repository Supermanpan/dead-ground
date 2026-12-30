/** What a player carries in the match modes, and which number key brings it out. */
import { ZEUS, isPistol } from '../game/arsenal';

/** The pistol everyone starts with. */
export const PISTOL = 2;
export const KNIFE = 8;
export const NADE = 9;

/** Guns by weapon index: one main gun and one pistol, which every life starts with. */
export interface Guns {
  pistol: number | null;
  primary: number | null;
  zeus: boolean;
}
export const noGuns = (): Guns => ({ pistol: PISTOL, primary: null, zeus: false });
export const owns = (g: Guns, gun: number): boolean =>
  gun === ZEUS ? g.zeus : g.pistol === gun || g.primary === gun;
/** Whether a gun can be taken without giving one up. The starting pistol does not count. */
export const hasRoom = (g: Guns, gun: number): boolean =>
  gun === ZEUS ? !g.zeus : isPistol(gun) ? g.pistol === null || g.pistol === PISTOL : g.primary === null;

/** Weapon under a number key, or null when that slot is empty. */
export function slotWeapon(g: Guns, key: string, nades: number, held = -1): number | null {
  switch (key) {
    case '1': return g.primary;
    case '2': return g.pistol;
    case '3': return g.zeus && held === KNIFE ? ZEUS : KNIFE;
    case '4': return nades > 0 ? NADE : null;
    default: return null;
  }
}

/** Which carried gun has to go to make room for this one: null when there is room. */
export function gunToReplace(g: Guns, gun: number): number | null {
  if (hasRoom(g, gun)) return null;
  return isPistol(gun) ? g.pistol : g.primary;
}
/** What is left after dropping a gun. */
export const withoutGun = (g: Guns, gun: number): Guns => ({
  pistol: g.pistol === gun ? null : g.pistol, primary: g.primary === gun ? null : g.primary, zeus: g.zeus && gun !== ZEUS,
});

/** Puts a gun in its slot, or in place of the one `gunToReplace` names. */
export function takeGun(g: Guns, gun: number): { guns: Guns; dropped: number | null } {
  if (owns(g, gun)) return { guns: g, dropped: null };
  const dropped = gunToReplace(g, gun);
  if (gun === ZEUS) return { guns: { ...g, zeus: true }, dropped };
  if (isPistol(gun)) return { guns: { ...g, pistol: gun }, dropped };
  return { guns: { ...g, primary: gun }, dropped };
}

/** The scroll wheel goes through the slots in key order, skipping empty ones. */
export function nextSlot(g: Guns, held: number, dir: number, nades: number): number {
  const list = [g.primary, g.pistol, KNIFE, g.zeus ? ZEUS : null, nades > 0 ? NADE : null].filter((w): w is number => w !== null);
  const at = list.indexOf(held);
  return at < 0 ? bestGun(g) : list[(at + dir + list.length) % list.length]!;
}

/** What to hold when the thing in hand is gone. */
export const bestGun = (g: Guns): number => g.primary ?? g.pistol ?? KNIFE;
