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

// MP5-SD: a short climb, then a tight left-right wobble.
const SMG_SPRAY: ReadonlyArray<readonly [number, number]> = [
  [0, 0], [0, 3], [0, 8], [1, 15], [1, 23], [0, 31], [-2, 38], [-4, 44], [-6, 48], [-4, 52],
  [1, 55], [6, 57], [10, 58], [9, 60], [4, 61], [-3, 62], [-9, 63], [-12, 64], [-9, 65], [-3, 65],
  [4, 66], [10, 66], [12, 67], [8, 67], [1, 68], [-6, 68], [-10, 68], [-7, 69], [-1, 69], [4, 69],
];
// M249: climbs hard for the first dozen rounds, then sways while it holds height.
const LMG_SPRAY: ReadonlyArray<readonly [number, number]> = [
  [0, 0], [0, 5], [-1, 13], [-1, 24], [1, 36], [3, 47], [2, 57], [-2, 66], [-6, 73], [-5, 79],
  [0, 83], [8, 86], [15, 88], [18, 89], [13, 91], [4, 92], [-8, 93], [-17, 93], [-21, 94], [-16, 95],
];
const PATTERNS: Record<string, ReadonlyArray<readonly [number, number]>> = {
  rifle: SPRAY, smg: SMG_SPRAY, lmg: LMG_SPRAY,
};
const SINGLE_KICK: Record<string, number> = { shotgun: 0.05, sniper: 0.075, launcher: 0.06 };

/** Where shot number `index` (0 = first) lands relative to the crosshair. */
export function sprayOffset(weaponId: string, index: number): Offset {
  const i = Math.max(0, Math.floor(index));
  const pattern = PATTERNS[weaponId];
  if (pattern !== undefined) {
    // Long bursts keep swaying at the height the pattern topped out at.
    const [right, up] = pattern[i] ?? [Math.sin(i * 0.45) * (weaponId === 'smg' ? 12 : 24), pattern[pattern.length - 1]![1]];
    return { yaw: -right / 1000 || 0, pitch: up / 1000 };
  }
  // USP-S: each quick follow-up climbs; waiting resets it.
  if (weaponId === 'pistol') return { yaw: 0, pitch: Math.min(i * 0.019, 0.085) };
  return { yaw: 0, pitch: i === 0 ? 0 : (SINGLE_KICK[weaponId] ?? 0) };
}

/**
 * CS2-style: accurate below 34% of run speed, full penalty at 95%. Sprinting is worse again.
 */
export function movementSpread(penalty: number, speed: number, maxSpeed: number, sprinting: boolean): number {
  const t = Math.max(0, Math.min(1, (speed / maxSpeed - 0.34) / 0.61));
  return penalty * Math.pow(t, 0.25) * (sprinting ? 1.6 : 1);
}
