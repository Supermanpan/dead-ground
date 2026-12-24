import { matchGun } from './arsenal';

/** Gun attachments sold by the dealer. Which ones a gun has is stored as a bit mask. */
export interface Attachment {
  id: string;
  name: string;
  desc: string;
  price: number;
  /** Weapon ids that cannot take it. The katana takes none. */
  not?: string[];
}

export const ATTACHMENTS: Attachment[] = [
  { id: 'comp', name: 'Compensator', desc: 'Recoil: 30% less upward kick.', price: 200, not: ['launcher'] },
  { id: 'grip', name: 'Foregrip', desc: 'Recoil: 55% less side-to-side.', price: 180, not: ['pistol', 'launcher'] },
  { id: 'laser', name: 'Laser module', desc: 'Accuracy: 35% tighter from the hip.', price: 150 },
  { id: 'extmag', name: 'Extended magazine', desc: 'Capacity: 50% more rounds per magazine.', price: 220 },
  { id: 'quick', name: 'Quickdraw stock', desc: 'Handling: aim down sights 45% faster.', price: 160 },
  { id: 'barrel', name: 'Long barrel', desc: 'Power: 12% more damage, 40% more range.', price: 280, not: ['launcher'] },
];

export const fits = (weaponId: string, a: Attachment): boolean =>
  weaponId !== 'zeus' && !(a.id === 'grip' && matchGun(weaponId)?.kind === 'pistol') &&
  !['katana', 'knife', 'nade'].includes(weaponId) && !a.not?.includes(weaponId);

const bit = (id: string): number => 1 << ATTACHMENTS.findIndex((a) => a.id === id);
export const has = (mask: number, id: string): boolean => (mask & bit(id)) !== 0;
export const add = (mask: number, id: string): number => mask | bit(id);

/** What a gun's attachments multiply. */
export function attachmentMods(mask = 0) {
  return {
    kickUp: has(mask, 'comp') ? 0.7 : 1,
    kickSide: has(mask, 'grip') ? 0.45 : 1,
    hipSpread: has(mask, 'laser') ? 0.65 : 1,
    mag: has(mask, 'extmag') ? 1.5 : 1,
    adsSpeed: has(mask, 'quick') ? 1.45 : 1,
    damage: has(mask, 'barrel') ? 1.12 : 1,
    range: has(mask, 'barrel') ? 1.4 : 1,
  };
}
