/**
 * How legs move at a given speed: how often a foot comes down, how long it stays, how it travels through the air.
 * A foot on the ground never slides. That one rule is what makes running, strafing and backing up look right.
 */
const table = (keys: ReadonlyArray<readonly [number, number]>) => (v: number): number => {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1]![0] <= v) i++;
  const a = keys[i]!;
  const b = keys[Math.min(i + 1, keys.length - 1)]!;
  return a === b || v <= a[0] ? a[1] : a[1] + ((b[1] - a[1]) * (v - a[0])) / (b[0] - a[0]);
};
export const smooth = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/** Full cycles (two steps) a second. */
export const cadence = table([[0.3, 0.75], [1.2, 0.98], [2.2, 1.24], [4, 1.46], [6.4, 1.74], [9.2, 2.02], [12, 2.25]]);
/** The part of a cycle that each foot spends on the ground. Under a half there is a moment with both feet in the air. */
export const duty = table([[0.3, 0.66], [1.4, 0.6], [2.4, 0.5], [4, 0.36], [6.4, 0.27], [9.2, 0.22], [12, 0.19]]);
/** How high the ankle comes up on its way forward. Low up to running speed, so that the knees never march;
 *  only a sprint picks its feet up. */
export const lift = table([[0.3, 0.045], [1.4, 0.075], [2.4, 0.11], [4, 0.15], [5.6, 0.19], [7.2, 0.3], [9.2, 0.42]]);
/** How far the heel has come up when the toes leave the ground, in radians. */
export const pushOff = table([[0.3, 0.2], [1.4, 0.5], [2.4, 0.7], [6.4, 0.95], [9.2, 1.05]]);

/** Where a foot is in its cycle: on the ground (0 to 1 through it) or in the air (0 to 1 through that). */
export function footPhase(cycle: number, share: number): { down: boolean; k: number } {
  const p = cycle - Math.floor(cycle);
  return p < share ? { down: true, k: p / share } : { down: false, k: (p - share) / (1 - share) };
}
/** Forward travel through the air: quickly away from behind, and down without overreaching. `fast` is 0 walking, 1 running. */
export const swing = (k: number, fast = 0): number => {
  const u = Math.min(1, Math.max(0, k));
  return smooth(u) + fast * u * (1 - u) * (0.75 * (1 - u) - 0.6 * u);
};
/** Height through the air: up quickly behind, then reaching down in front. */
export const arc = (k: number): number => Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, Math.max(0, k)), 0.8)), 1.25);

/** One spring that settles without swinging about. Returns the new value and speed. */
export function spring(x: number, v: number, to: number, rate: number, dt: number): [number, number] {
  const e = Math.exp(-rate * dt);
  const d = x - to;
  const c = v + rate * d;
  return [to + (d + c * dt) * e, (v - rate * c * dt) * e];
}
/** A line through keys [time, value...] with no corners in it. */
export function flow(keys: ReadonlyArray<readonly number[]>, t: number): number[] {
  const last = keys.length - 1;
  if (t <= keys[0]![0]!) return keys[0]!.slice(1);
  if (t >= keys[last]![0]!) return keys[last]!.slice(1);
  let i = 0;
  while (keys[i + 1]![0]! <= t) i++;
  const a = keys[i]!, b = keys[i + 1]!, p = keys[Math.max(0, i - 1)]!, n = keys[Math.min(last, i + 2)]!;
  const h = b[0]! - a[0]!, u = (t - a[0]!) / h, u2 = u * u, u3 = u2 * u;
  return a.slice(1).map((v, j) => {
    const w = b[j + 1]!;
    const m0 = i === 0 ? 0 : ((w - p[j + 1]!) / (b[0]! - p[0]!)) * h;
    const m1 = i + 1 === last ? 0 : ((n[j + 1]! - v) / (n[0]! - a[0]!)) * h;
    return (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * w + (u3 - u2) * m1;
  });
}
/** Hips turn part of the way towards where the legs are going, so that nobody runs sideways like a crab.
 *  `heading` is the direction of travel from straight ahead; `backing` says whether they are walking backwards. */
export function hipTurn(heading: number, backing: boolean, most = 0.86): number {
  const h = backing ? Math.atan2(Math.sin(heading + Math.PI), Math.cos(heading + Math.PI)) : heading;
  return Math.max(-most, Math.min(most, h * 0.62));
}
