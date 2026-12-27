/** How sprinting looks from the inside. Everything grows from nothing over `ease` seconds. */
export interface SprintFeel {
  /** Extra field of view, degrees. */
  fov: number;
  ease: number;
  /** Extra head bob, as a multiple of the walking bob. */
  bob: number;
  /** Side-to-side lean with each step, radians. */
  lean: number;
  /** How far the gun lowers (metres) and turns aside (radians). */
  drop: number;
  turn: number;
}
export const SPRINT_FEEL: SprintFeel = { fov: 10, ease: 0.36, bob: 1.8, lean: 0.016, drop: 0.075, turn: 0.38 };
/** For people whose system asks for less motion. */
export const SPRINT_CALM: SprintFeel = { fov: 0, ease: 0.2, bob: 0, lean: 0, drop: 0, turn: 0 };

/** Moves `k` (0 walking, 1 sprinting) towards its goal in a straight line; `shape` rounds both ends. */
export function easeSprint(k: number, sprinting: boolean, dt: number, feel: SprintFeel): number {
  return sprinting ? Math.min(1, k + dt / (feel.ease * 1.6)) : Math.max(0, k - dt / (feel.ease * 1.2));
}
export const shape = (k: number): number => k * k * (3 - 2 * k);
