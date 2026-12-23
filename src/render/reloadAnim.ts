/** Reload poses for the viewmodel, as a pure function of progress. */

export interface ReloadPose {
  /** Gun offset [x, y, z] and rotation [pitch, yaw, roll]. */
  pos: [number, number, number];
  rot: [number, number, number];
  /** Magazine (or shell) travel away from its seat, 0 to 1. */
  mag: number;
  /** Bolt, slide, pump, feed cover or breech travel, 0 to 1. */
  action: number;
  /** Left hand: how far it has moved to the magazine, or to the action. */
  toMag: number;
  toAction: number;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (v: number): number => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
/** Eases 0 to 1 over [a, b], holds, then eases back to 0 over [c, d]. */
export const window4 = (p: number, a: number, b: number, c: number, d: number): number =>
  smooth((p - a) / (b - a)) * (1 - smooth((p - c) / (d - c)));

interface Timing {
  tilt: [number, number, number];
  drop: number;
  magOut: [number, number, number, number];
  action: [number, number, number, number];
}

// Timed to match the reload sounds in audio/cs2Sounds.js.
const TIMING: Record<string, Timing> = {
  rifle: { tilt: [0.2, 0.22, 0.75], drop: 0.05, magOut: [0.1, 0.3, 0.38, 0.55], action: [0.7, 0.79, 0.81, 0.86] },
  pistol: { tilt: [0.3, -0.1, 0.6], drop: 0.06, magOut: [0.12, 0.3, 0.4, 0.6], action: [0.66, 0.72, 0.82, 0.86] },
  smg: { tilt: [0.18, 0.2, 0.7], drop: 0.05, magOut: [0.14, 0.32, 0.4, 0.62], action: [0.04, 0.1, 0.8, 0.86] },
  sniper: { tilt: [0.16, 0.24, 0.7], drop: 0.04, magOut: [0.1, 0.3, 0.42, 0.64], action: [0.78, 0.84, 0.88, 0.95] },
  lmg: { tilt: [0.14, 0.12, 0.3], drop: 0.04, magOut: [0.18, 0.34, 0.44, 0.6], action: [0.04, 0.15, 0.72, 0.84] },
  launcher: { tilt: [0.22, 0.1, 0.2], drop: 0.03, magOut: [0.14, 0.3, 0.38, 0.6], action: [0.06, 0.2, 0.78, 0.9] },
};

export function reloadPose(weaponId: string, p: number): ReloadPose {
  const rest: ReloadPose = { pos: [0, 0, 0], rot: [0, 0, 0], mag: 0, action: 0, toMag: 0, toAction: 0 };
  if (p <= 0 || p >= 1) return rest;
  if (weaponId === 'shotgun') {
    // One shell: roll the port up, bring the shell in, thumb it home.
    const roll = window4(p, 0, 0.12, 0.88, 1);
    return {
      ...rest,
      pos: [-0.07 * roll, 0.03 * roll, -0.02 * roll],
      rot: [0.16 * roll, 0.1 * roll, -0.7 * roll],
      mag: 1 - smooth((p - 0.25) / 0.5),
      toMag: window4(p, 0.05, 0.25, 0.8, 0.95),
    };
  }
  const t = TIMING[weaponId];
  if (!t) return rest;
  const hold = window4(p, 0, 0.14, 0.82, 1);
  const mag = window4(p, t.magOut[0], t.magOut[1], t.magOut[2], t.magOut[3]);
  const action = window4(p, t.action[0], t.action[1], t.action[2], t.action[3]);
  const toMag = window4(p, t.magOut[0] - 0.1, t.magOut[0], t.magOut[3], t.magOut[3] + 0.08);
  const toAction = window4(p, t.action[0] - 0.08, t.action[0], t.action[3], t.action[3] + 0.08);
  // A sharp knock as the magazine seats.
  const seat = window4(p, t.magOut[3] - 0.03, t.magOut[3], t.magOut[3], t.magOut[3] + 0.06);
  return {
    pos: [-0.07 * hold, t.drop * hold + 0.018 * seat, -0.03 * hold],
    rot: [t.tilt[0] * hold - 0.07 * seat, t.tilt[1] * hold, -t.tilt[2] * hold],
    mag,
    action,
    toMag,
    toAction: toAction * (1 - toMag),
  };
}
