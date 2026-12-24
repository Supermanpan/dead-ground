/** What a player carries in Bomb Defusal, and which number key brings it out. */
export const PISTOL = 2;
export const KNIFE = 8;
export const NADE = 9;

/** Main guns, by weapon index. */
export interface Guns {
  primary: number | null;
  extra: number | null;
}
export const noGuns = (): Guns => ({ primary: null, extra: null });
export const owns = (g: Guns, gun: number): boolean => g.primary === gun || g.extra === gun;
export const full = (g: Guns): boolean => g.primary !== null && g.extra !== null;

/** Weapon under a number key, or null when that slot is empty. */
export function slotWeapon(g: Guns, key: string, nades: number): number | null {
  switch (key) {
    case '1': return g.primary;
    case '2': return PISTOL;
    case '3': return KNIFE;
    case '4': return nades > 0 ? NADE : null;
    case '5': return g.extra;
    default: return null;
  }
}

/** Puts a gun in the first free slot. With both taken it replaces the one in hand, or else the first. */
export function takeGun(g: Guns, gun: number, held: number): { guns: Guns; dropped: number | null } {
  if (owns(g, gun)) return { guns: g, dropped: null };
  if (g.primary === null) return { guns: { ...g, primary: gun }, dropped: null };
  if (g.extra === null) return { guns: { ...g, extra: gun }, dropped: null };
  if (g.extra === held) return { guns: { ...g, extra: gun }, dropped: g.extra };
  return { guns: { ...g, primary: gun }, dropped: g.primary };
}

/** The scroll wheel goes through the slots in key order, skipping empty ones. */
export function nextSlot(g: Guns, held: number, dir: number, nades: number): number {
  const list = ['1', '2', '3', '4', '5'].map((k) => slotWeapon(g, k, nades)).filter((w): w is number => w !== null);
  const at = list.indexOf(held);
  return at < 0 ? PISTOL : list[(at + dir + list.length) % list.length]!;
}

/** What to hold when the thing in hand is gone. */
export const bestGun = (g: Guns): number => g.primary ?? g.extra ?? PISTOL;
