/** What the scoreboard counts beyond kills and deaths. Pure, run by whoever hosts the match. */
import { HALF_ROUNDS, MAX_ROUNDS, type Side } from './defuseRules';

export type RoundEnd = 'elim' | 'bomb' | 'defuse' | 'time';
/** Damage somebody else must have done to the victim for the kill to count as an assist. */
export const ASSIST_DAMAGE = 40;

/** Who helped: everyone but the killer and the victim who had hurt the victim enough. */
export const assistsFor = (by: Record<string, number>, killer: string, victim: string): string[] =>
  Object.keys(by).filter((id) => id !== killer && id !== victim && (by[id] ?? 0) >= ASSIST_DAMAGE);

export interface RoundPlay { id: string; kills: number; damage: number }
/** Most valuable of the winners: whoever's bomb work won it, else most kills, then most damage. */
export function mostValuable(winners: RoundPlay[], hero?: string | null): string | null {
  if (hero && winners.some((w) => w.id === hero)) return hero;
  const best = [...winners].sort((a, b) => b.kills - a.kills || b.damage - a.damage)[0];
  return best && best.kills + best.damage > 0 ? best.id : null;
}

export interface RoundMark { round: number; row: Side; side: Side; how: RoundEnd }
/** Past rounds, each in the row of the team that won it: teams keep their row's rounds when they change sides. */
export function roundMarks(history: string[], round: number): RoundMark[] {
  return history.slice(0, MAX_ROUNDS).map((entry, i) => {
    const [won, how] = entry.split(':');
    const side: Side = won === 'ct' ? 'ct' : 't';
    const swapped = i < HALF_ROUNDS && round > HALF_ROUNDS;
    const row: Side = swapped ? (side === 'ct' ? 't' : 'ct') : side;
    return { round: i + 1, row, side, how: how as RoundEnd };
  });
}
export const headshotShare = (heads: number, kills: number): number => (kills > 0 ? Math.round((100 * heads) / kills) : 0);
