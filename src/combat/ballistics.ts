/** Spray patterns and movement inaccuracy, modelled on CS2. Angles are radians. */
export interface Offset {
  /** Positive turns left, matching player yaw. */
  yaw: number;
  pitch: number;
}

// Cumulative AK spray in milliradians as [right, up]: climbs, then swings left, right, left.
const SPRAY: ReadonlyArray<readonly [number, number]> = [
  [0, 0], [0, 4], [1, 12], [1, 24], [0, 38], [-2, 52], [-3, 66], [-1, 78], [3, 86], [8, 92],
  [2, 97], [-10, 100], [-22, 101], [-32, 103], [-36, 106], [-30, 108], [-16, 109], [2, 110], [18, 111], [30, 113],
  [36, 115], [38, 116], [32, 117], [18, 118], [2, 119], [-14, 120], [-24, 121], [-28, 122], [-20, 123], [-8, 124],
];

const SPRAY_SCALE: Record<string, number> = { rifle: 1, smg: 0.6, lmg: 0.9 };
const SINGLE_KICK: Record<string, number> = { shotgun: 0.05, sniper: 0.075, launcher: 0.06 };

/** Where shot number `index` (0 = first) lands relative to the crosshair. */
export function sprayOffset(weaponId: string, index: number): Offset {
  const i = Math.max(0, Math.floor(index));
  const scale = SPRAY_SCALE[weaponId];
  if (scale !== undefined) {
    const [right, up] = SPRAY[i] ?? [Math.sin(i * 0.45) * 30, 124]; // long belts keep swaying
    return { yaw: -(right * scale) / 1000 || 0, pitch: (up * scale) / 1000 };
  }
  if (weaponId === 'pistol') return { yaw: 0, pitch: Math.min(i * 0.016, 0.07) };
  return { yaw: 0, pitch: i === 0 ? 0 : (SINGLE_KICK[weaponId] ?? 0) };
}

/**
 * Extra spread from moving. Accurate below 34% of run speed (so counter-strafing
 * works), fully inaccurate by 95%. Walking ramps gently, running ramps sharply.
 */
export function movementSpread(penalty: number, speed: number, maxSpeed: number, walking: boolean): number {
  const t = Math.min(1, Math.max(0, (speed / maxSpeed - 0.34) / 0.61));
  return penalty * (walking ? t : Math.pow(t, 0.25));
}
