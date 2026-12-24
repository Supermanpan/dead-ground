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

export interface BuyItem {
  id: string;
  name: string;
  price: number;
  /** Weapon slot for guns. */
  gun?: number;
  nade?: 'he' | 'flash' | 'smoke' | 'molotov' | 'decoy';
  ctOnly?: boolean;
}

export const BUY_ITEMS: ReadonlyArray<BuyItem> = [
  { id: 'shotgun', name: 'Nova', price: 1050, gun: 1 },
  { id: 'smg', name: 'MP5', price: 1500, gun: 3 },
  { id: 'rifle', name: 'AK-47', price: 2700, gun: 0 },
  { id: 'sniper', name: 'AWP', price: 4750, gun: 4 },
  { id: 'lmg', name: 'M249', price: 5200, gun: 5 },
  { id: 'he', name: 'HE grenade', price: 300, nade: 'he' },
  { id: 'flash', name: 'Flashbang', price: 200, nade: 'flash' },
  { id: 'smoke', name: 'Smoke', price: 300, nade: 'smoke' },
  { id: 'molotov', name: 'Molotov', price: 400, nade: 'molotov' },
  { id: 'decoy', name: 'Decoy', price: 50, nade: 'decoy' },
  { id: 'kit', name: 'Defuse kit', price: 400, ctOnly: true },
];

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
