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
/* Counter-Strike 2's payouts, $500 lower per round: its players also buy about $1000 of armour, which is not sold here. */
export const WIN_MONEY = 2750;
/** A round won by the bomb going off or being defused. */
export const BOMB_WIN_MONEY = 3000;
/** What losing pays. A loss moves a team up a step, a win one step down; each half starts on the second. */
export const LOSS_STEPS: ReadonlyArray<number> = [900, 1400, 1900, 2400, 2900];
export const LOSS_START = 1;
/** For planting it, and for defusing it. */
export const PLANT_MONEY = 300;
/** Every terrorist gets this on top when their planted bomb is defused. */
export const DEFUSED_MONEY = 600;
/** Every counter-terrorist gets this for each terrorist their team kills. */
export const TEAM_KILL_MONEY = 50;
const KILL_MONEY = 300;
const KILL_MONEY_BY_GUN: Record<string, number> = {
  knife: 1500, shotgun: 900, mag7: 900, xm1014: 600, smg: 600, ump45: 600, mp9: 600, bizon: 600, mp7: 600, sniper: 100, zeus: 100,
};
/** What a kill pays: more for weapons that are hard to win with, little for the AWP. */
export const killMoney = (weapon: string): number => KILL_MONEY_BY_GUN[weapon] ?? KILL_MONEY;

export type Pay = [reason: string, amount: number];
export interface RoundEndMoney {
  won: boolean;
  how: 'elim' | 'bomb' | 'defuse' | 'time';
  side: Side;
  alive: boolean;
  /** The step this player's team is on before the round is counted. */
  step: number;
}
/** What one player gets for how the round ended. Hiding until the clock runs out pays a terrorist nothing. */
export function roundPay(r: RoundEndMoney): Pay[] {
  if (r.won) return [r.how === 'bomb' ? ['Bomb exploded', BOMB_WIN_MONEY] : r.how === 'defuse' ? ['Bomb defused', BOMB_WIN_MONEY] : ['Round won', WIN_MONEY]];
  if (r.how === 'time' && r.side === 't' && r.alive) return [['Out of time and alive', 0]];
  const pay: Pay[] = [['Round lost', LOSS_STEPS[r.step]!]];
  if (r.how === 'defuse' && r.side === 't') pay.push(['Bomb was planted', DEFUSED_MONEY]);
  return pay;
}
export const nextStep = (step: number, won: boolean): number =>
  Math.max(0, Math.min(LOSS_STEPS.length - 1, step + (won ? -1 : 1)));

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
  sight?: boolean;
  desc?: string;
}

/** One sight fits every gun you carry that has no scope of its own. */
export const RED_DOT_PRICE = 200;

const own = (id: string, cat: BuyCategory, price: number): BuyItem => ({ id, name: matchGun(id)!.name, cat, price, gun: gunIndex(id) });
export const BUY_ITEMS: ReadonlyArray<BuyItem> = [
  own('zeus', 'equipment', 200),
  { id: 'kit', name: 'Defuse Kit', cat: 'equipment', price: 400, ctOnly: true },
  { id: 'reddot', name: 'Red Dot Sight', cat: 'equipment', price: RED_DOT_PRICE, sight: true, desc: 'For every gun you carry without a scope.' },
  { id: 'pistol', name: 'USP-S', cat: 'equipment', price: 200, gun: 2 },
  own('p250', 'pistols', 300),
  own('dualies', 'pistols', 300),
  own('fiveseven', 'pistols', 500),
  own('cz75', 'pistols', 500),
  own('r8', 'pistols', 600),
  own('deagle', 'pistols', 700),
  own('ump45', 'smgs', 1200),
  own('mp9', 'smgs', 1250),
  own('bizon', 'smgs', 1300),
  own('mp7', 'smgs', 1400),
  { id: 'smg', name: 'MP5-SD', cat: 'smgs', price: 1400, gun: 3 },
  own('p90', 'smgs', 2350),
  { id: 'shotgun', name: 'Nova', cat: 'midtier', price: 1050, gun: 1 },
  own('mag7', 'midtier', 1300),
  own('xm1014', 'midtier', 2000),
  own('ssg08', 'midtier', 1700),
  own('negev', 'midtier', 1700),
  { id: 'lmg', name: 'M249', cat: 'midtier', price: 5200, gun: 5 },
  { id: 'rifle', name: 'AK-47', cat: 'rifles', price: 2700, gun: 0 },
  own('famas', 'rifles', 1950),
  own('m4a1s', 'rifles', 2900),
  own('m4a4', 'rifles', 2900),
  own('aug', 'rifles', 3300),
  { id: 'sniper', name: 'AWP', cat: 'rifles', price: 4750, gun: 4 },
  own('scar20', 'rifles', 5000),
  { id: 'flash', name: 'Flashbang', cat: 'grenades', price: 200, nade: 'flash' },
  { id: 'smoke', name: 'Smoke', cat: 'grenades', price: 300, nade: 'smoke' },
  { id: 'he', name: 'HE Grenade', cat: 'grenades', price: 300, nade: 'he' },
  { id: 'molotov', name: 'Molotov', cat: 'grenades', price: 400, nade: 'molotov' },
  { id: 'decoy', name: 'Decoy', cat: 'grenades', price: 50, nade: 'decoy' },
];

/** One sensible basket for the money: a gun, then a kit and grenades. */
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
    if (!take('rifle')) for (const id of ['smg', 'shotgun']) if (take(id)) break;
  }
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
