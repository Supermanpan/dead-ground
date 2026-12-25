import { matchGun } from './arsenal';

/** Ground and air movement, in metres and seconds. */
const UNIT = 0.0254; // one game unit is one inch

/**
 * Feel tuning, in game units (inches) and seconds, like Source. Read on every step, so
 * edits apply at once (in the browser console: __deadGround.move).
 */
export const MOVE = {
  maxGroundSpeed: 250, // run speed with a knife; heavier guns are slower in proportion
  groundAcceleration: 5.5, // sv_accelerate
  friction: 5.2, // sv_friction
  stopSpeed: 80, // below this, friction bites as if moving this fast
  maxAirSpeed: 30, // cap on speed along the wish direction while airborne
  airAcceleration: 12, // sv_airaccelerate
  jumpForce: 236.2, // upward speed: a 0.9 m jump, matching the map's ledges
  gravity: 800,
  jumpBuffer: 0.1, // seconds a jump press is remembered before landing
  autoHop: false, // true: holding Space jumps on every landing
};

export const SPRINT_FACTOR = 1.45;
export const SLIDE_TIME = 0.7;
/** Speed at the start of a slide, as a multiple of run speed. */
export const SLIDE_BOOST = 1.8;
export const CROUCH_FACTOR = 0.34;
export const gravity = (): number => MOVE.gravity * UNIT;
export const jumpSpeed = (): number => MOVE.jumpForce * UNIT;

/** How fast each weapon lets you run, out of 250. */
const RUN_SPEED: Record<string, number> = {
  rifle: 215, shotgun: 220, pistol: 240, smg: 235, sniper: 200, lmg: 195, launcher: 220, katana: 250, knife: 250, nade: 245,
};

export const runSpeed = (weaponId: string): number =>
  MOVE.maxGroundSpeed * UNIT * ((RUN_SPEED[weaponId] ?? matchGun(weaponId)?.speed ?? 250) / 250);

export interface Velocity {
  x: number;
  z: number;
}

/**
 * Source's accelerate: speed is only added while the velocity measured along the wish
 * direction is under `cap`, but the size of the push comes from `wishSpeed`.
 */
function accelerate(
  vel: Velocity, dirX: number, dirZ: number, wishSpeed: number, cap: number, accel: number, dt: number,
) {
  const room = cap - (vel.x * dirX + vel.z * dirZ);
  if (room <= 0) return;
  const gain = Math.min(accel * wishSpeed * dt, room);
  vel.x += dirX * gain;
  vel.z += dirZ * gain;
}

/** Friction, then acceleration. Pressing against your motion adds to friction: a counter-strafe. */
export function groundMove(vel: Velocity, wishX: number, wishZ: number, maxSpeed: number, dt: number) {
  const speed = Math.hypot(vel.x, vel.z);
  if (speed > 0) {
    const drop = Math.max(speed, MOVE.stopSpeed * UNIT) * MOVE.friction * dt;
    const scale = Math.max(0, speed - drop) / speed;
    vel.x *= scale;
    vel.z *= scale;
  }
  const len = Math.hypot(wishX, wishZ);
  if (len === 0) return;
  const wishSpeed = maxSpeed * Math.min(1, len);
  accelerate(vel, wishX / len, wishZ / len, wishSpeed, wishSpeed, MOVE.groundAcceleration, dt);
}

/** Metres per second you can reach in the air after jumping on the spot. */
export const STANDING_JUMP = 2.4;

/**
 * No friction. The low cap means holding forward does nothing at speed, while a sideways
 * direction that turns with the mouse keeps finding room to add speed: air strafing.
 */
export function airMove(vel: Velocity, wishX: number, wishZ: number, maxSpeed: number, dt: number) {
  const len = Math.hypot(wishX, wishZ);
  if (len === 0) return;
  const wishSpeed = maxSpeed * Math.min(1, len);
  /* From a standstill you can steer up to a walk, enough to land on what is in front of you.
     Above that speed only the low cap counts, so air strafing is unchanged. */
  const slow = Math.hypot(vel.x, vel.z) < STANDING_JUMP;
  const cap = Math.min(wishSpeed, slow ? STANDING_JUMP : MOVE.maxAirSpeed * UNIT);
  accelerate(vel, wishX / len, wishZ / len, wishSpeed, cap, MOVE.airAcceleration, dt);
}

/** Removes the part of the velocity that points into a wall, given how far the wall pushed back. */
export function clipVelocity(vel: Velocity, pushX: number, pushZ: number) {
  const len = Math.hypot(pushX, pushZ);
  if (len < 1e-6) return;
  const nx = pushX / len, nz = pushZ / len;
  const into = vel.x * nx + vel.z * nz;
  if (into >= 0) return;
  vel.x -= nx * into;
  vel.z -= nz * into;
}

/** Starts a slide: at least `speed`, the way you are already moving, wherever you are looking. */
export function slideBoost(vel: Velocity, speed: number) {
  const now = Math.hypot(vel.x, vel.z);
  if (now < 0.001) return;
  const k = Math.max(now, speed) / now;
  vel.x *= k;
  vel.z *= k;
}
