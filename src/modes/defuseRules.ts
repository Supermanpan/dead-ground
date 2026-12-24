import { gunIndex, matchGun } from '../game/arsenal';

/** Bomb defusal rules. Pure data and numbers, run by whoever hosts the match. */
export type Side = 'ct' | 't';
export type Phase = 'freeze' | 'live' | 'planted' | 'over';

export const TEAM_SIZE = 5;
export const WIN_ROUNDS = 8;
export const HALF_ROUNDS = 7;
export const MAX_ROUNDS = 15;
export const FREEZE_SECONDS = 10;
export const ROUND_SECONDS = 105;
export const BOMB_SECONDS = 40;
export const PLANT_SECONDS = 3.2;
export const DEFUSE_SECONDS = 10;
export const KIT_DEFUSE_SECONDS = 5;
export const OVER_SECONDS = 6;
export const BUY_SECONDS = 15;

export const START_MONEY = 800;
export const MAX_MONEY = 16000;
export const KILL_MONEY = 300;
export const WIN_MONEY = 3250;
export const LOSS_MONEY = 1900;
export const PLANT_MONEY = 300;

export type BuyCategory = 'equipment' | 'pistols' | 'smgs' | 'midtier' | 'rifles' | 'grenades';
export const BUY_CATEGORIES: ReadonlyArray<{ id: BuyCategory; name: string }> = [
  { id: 'equipment', name: 'Equipment' },
  { id: 'pistols', name: 'Pistols' },
  { id: 'smgs', name: 'SMGs' },
  { id: 'midtier', name: 'Mid-Tier' },
  { id: 'rifles', name: 'Rifles' },
  { id: 'grenades', name: 'Grenades' },
];

export interface BuyItem {
  id: string;
  name: string;
  cat: BuyCategory;
  price: number;
  /** Weapon index for guns. */
  gun?: number;
  nade?: 'he' | 'flash' | 'smoke' | 'molotov' | 'decoy';
  ctOnly?: boolean;
}

const own = (id: string, cat: BuyCategory, price: number): BuyItem => ({ id, name: matchGun(id)!.name, cat, price, gun: gunIndex(id) });
export const BUY_ITEMS: ReadonlyArray<BuyItem> = [
  { id: 'vest', name: 'Kevlar Vest', cat: 'equipment', price: 650 },
  { id: 'helmet', name: 'Kevlar + Helmet', cat: 'equipment', price: 1000 },
  own('zeus', 'equipment', 200),
  { id: 'kit', name: 'Defuse Kit', cat: 'equipment', price: 400, ctOnly: true },
  { id: 'pistol', name: 'USP-S', cat: 'equipment', price: 200, gun: 2 },
  own('p250', 'pistols', 300),
  own('dualies', 'pistols', 300),
  own('fiveseven', 'pistols', 500),
  own('cz75', 'pistols', 500),
  own('r8', 'pistols', 600),
  own('deagle', 'pistols', 700),
  own('ump45', 'smgs', 1200),
  own('mp9', 'smgs', 1250),
  own('bizon', 'smgs', 1400),
  own('mp7', 'smgs', 1500),
  { id: 'smg', name: 'MP5-SD', cat: 'smgs', price: 1500, gun: 3 },
  own('p90', 'smgs', 2350),
  { id: 'shotgun', name: 'Nova', cat: 'midtier', price: 1050, gun: 1 },
  own('mag7', 'midtier', 1300),
  own('xm1014', 'midtier', 2000),
  own('ssg08', 'midtier', 1700),
  own('negev', 'midtier', 1700),
  { id: 'lmg', name: 'M249', cat: 'midtier', price: 5200, gun: 5 },
  { id: 'rifle', name: 'AK-47', cat: 'rifles', price: 2700, gun: 0 },
  own('famas', 'rifles', 2050),
  own('m4a1s', 'rifles', 2900),
  own('m4a4', 'rifles', 3100),
  own('aug', 'rifles', 3300),
  { id: 'sniper', name: 'AWP', cat: 'rifles', price: 4750, gun: 4 },
  own('scar20', 'rifles', 5000),
  { id: 'flash', name: 'Flashbang', cat: 'grenades', price: 200, nade: 'flash' },
  { id: 'smoke', name: 'Smoke', cat: 'grenades', price: 300, nade: 'smoke' },
  { id: 'he', name: 'HE Grenade', cat: 'grenades', price: 300, nade: 'he' },
  { id: 'molotov', name: 'Molotov', cat: 'grenades', price: 400, nade: 'molotov' },
  { id: 'decoy', name: 'Decoy', cat: 'grenades', price: 50, nade: 'decoy' },
];

export interface Armor {
  points: number;
  helmet: boolean;
}
export const noArmor = (): Armor => ({ points: 0, helmet: false });
/** Whether there is nothing left to gain from buying this. */
export const armorOwned = (id: string, a: Armor): boolean => a.points >= 100 && (id === 'vest' || a.helmet);
/** Adding a helmet to a fresh vest costs only the difference. */
export const armorPrice = (item: BuyItem, a: Armor): number =>
  item.id === 'helmet' && a.points >= 100 && !a.helmet ? 350 : item.price;

/** Share of the damage that still reaches you through armour, by weapon. */
const PIERCE: Record<string, number> = {
  rifle: 0.775, shotgun: 0.5, pistol: 0.505, smg: 0.625, sniper: 0.975, lmg: 0.8, knife: 0.85, he: 0.6,
};
export function throughArmor(damage: number, weapon: string, head: boolean, a: Armor): { health: number; armor: Armor } {
  const pierce = PIERCE[weapon] ?? matchGun(weapon)?.pierce;
  if (pierce === undefined || a.points <= 0 || (head && !a.helmet)) return { health: damage, armor: a };
  const health = Math.round(damage * pierce);
  const points = Math.max(0, Math.round(a.points - (damage - health) / 2));
  return { health, armor: { points, helmet: a.helmet && points > 0 } };
}

/** One sensible basket for the money: a gun, then armour, then a kit and grenades. */
export function autoBuy(money: number, side: Side, owned: (id: string) => boolean): string[] {
  const out: string[] = [];
  const price = (id: string) => BUY_ITEMS.find((i) => i.id === id)!.price;
  const take = (id: string) => {
    if (owned(id) || price(id) > money) return false;
    money -= price(id);
    out.push(id);
    return true;
  };
  if (!BUY_ITEMS.some((i) => ['smgs', 'midtier', 'rifles'].includes(i.cat) && owned(i.id))) {
    if (!take('rifle')) for (const id of ['smg', 'shotgun']) if (money >= price(id) + 650 && take(id)) break;
  }
  if (!take('helmet') && !owned('helmet')) take('vest');
  if (side === 'ct') take('kit');
  for (const id of ['smoke', 'flash', 'he', 'molotov']) take(id);
  return out;
}

/** The side with fewer players; the first player in goes to T so they get the bomb. */
export function pickTeam(teams: ReadonlyArray<Side | undefined>): Side {
  const t = teams.filter((x) => x === 't').length;
  const ct = teams.filter((x) => x === 'ct').length;
  return ct < t ? 'ct' : 't';
}

export const canJoin = (teams: ReadonlyArray<Side | undefined>, side: Side): boolean =>
  teams.filter((x) => x === side).length < TEAM_SIZE;

export interface RoundState {
  phase: Phase;
  t: number;
  aliveT: number;
  aliveCt: number;
  /** Players each side started the round with, so an empty side cannot lose by it. */
  hadT: number;
  hadCt: number;
}

/** Who has won, ignoring the defuse itself. */
export function roundWinner(r: RoundState): Side | null {
  if (r.phase === 'planted') {
    if (r.hadCt > 0 && r.aliveCt === 0) return 't';
    return r.t <= 0 ? 't' : null;
  }
  if (r.phase !== 'live') return null;
  if (r.hadCt > 0 && r.aliveCt === 0) return 't';
  if (r.hadT > 0 && r.aliveT === 0) return 'ct';
  return r.t <= 0 ? 'ct' : null;
}

/** 'ct' or 't' once the match is decided, 'draw' when the rounds run out level. */
export function matchResult(score: Record<Side, number>, round: number): Side | 'draw' | null {
  if (score.ct >= WIN_ROUNDS) return 'ct';
  if (score.t >= WIN_ROUNDS) return 't';
  if (round < MAX_ROUNDS) return null;
  return score.ct === score.t ? 'draw' : score.ct > score.t ? 'ct' : 't';
}

export const pay = (money: number, amount: number): number => Math.min(MAX_MONEY, money + amount);
