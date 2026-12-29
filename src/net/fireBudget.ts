/**
 * Keeps anyone from firing faster than their gun, without punishing a bad connection. Lost packets hold up the ones
 * behind them, so shots fired evenly can all arrive in one go. Each gun saves up the shots it could have fired.
 */
export interface Budget {
  shots: number;
  at: number;
}
const SAVED_SECONDS = 1.5;
/** Takes one shot out of the budget. False: more shots than this gun can fire. */
export function mayFire(budgets: Record<string, Budget>, key: string, now: number, rate: number): boolean {
  const most = Math.max(3, rate * SAVED_SECONDS);
  const b = (budgets[key] ??= { shots: most, at: now });
  b.shots = Math.min(most, b.shots + Math.max(0, now - b.at) * rate * 1.25);
  b.at = now;
  if (b.shots < 1) return false;
  b.shots -= 1;
  return true;
}
