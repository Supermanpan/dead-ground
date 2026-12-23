/** Ground and air movement, in metres and seconds. */
const UNIT = 0.0254; // one game unit is one inch

const ACCELERATE = 10; // snappy starts and stops
const FRICTION = 8;
const STOP_SPEED = 80 * UNIT; // sv_stopspeed
const AIR_ACCELERATE = 12; // sv_airaccelerate
const AIR_WISH_CAP = 30 * UNIT;

export const SPRINT_FACTOR = 1.45;
export const SLIDE_TIME = 0.7;
/** Speed at the start of a slide, as a multiple of run speed. */
export const SLIDE_BOOST = 1.8;
export const CROUCH_FACTOR = 0.34;
export const GRAVITY = 800 * UNIT;
export const JUMP_SPEED = Math.sqrt(2 * GRAVITY * 0.9); // 0.9 m jump, matching the map's ledges

/** Run speed in units per second while holding each weapon. */
const RUN_SPEED: Record<string, number> = {
  rifle: 215, shotgun: 220, pistol: 240, smg: 235, sniper: 200, lmg: 195, launcher: 220, katana: 250,
};

export const runSpeed = (weaponId: string): number => (RUN_SPEED[weaponId] ?? 250) * UNIT;

export interface Velocity {
  x: number;
  z: number;
}

/** Adds speed toward the wish direction, up to wishSpeed measured along that direction. */
function accelerate(vel: Velocity, dirX: number, dirZ: number, wishSpeed: number, accel: number, dt: number) {
  const room = wishSpeed - (vel.x * dirX + vel.z * dirZ);
  if (room <= 0) return;
  const gain = Math.min(accel * wishSpeed * dt, room);
  vel.x += dirX * gain;
  vel.z += dirZ * gain;
}

export function groundMove(vel: Velocity, wishX: number, wishZ: number, maxSpeed: number, dt: number) {
  const speed = Math.hypot(vel.x, vel.z);
  if (speed > 0) {
    const drop = Math.max(speed, STOP_SPEED) * FRICTION * dt;
    const scale = Math.max(0, speed - drop) / speed;
    vel.x *= scale;
    vel.z *= scale;
  }
  const len = Math.hypot(wishX, wishZ);
  if (len > 0) accelerate(vel, wishX / len, wishZ / len, maxSpeed * Math.min(1, len), ACCELERATE, dt);
}

/** No friction in the air, and very little control: this is what allows air strafing. */
export function airMove(vel: Velocity, wishX: number, wishZ: number, maxSpeed: number, dt: number) {
  const len = Math.hypot(wishX, wishZ);
  if (len === 0) return;
  accelerate(vel, wishX / len, wishZ / len, Math.min(maxSpeed, AIR_WISH_CAP), AIR_ACCELERATE, dt);
}
