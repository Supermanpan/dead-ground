import { MATCH_GUNS } from '../game/arsenal';
import { VIEW_SHARE, hasSpray, hipCone, runCone, sprayStep } from './spray';

/** Gunfeel. Aimed: Call of Duty style, tight, with a kick you pull down. From the hip: Counter-Strike sprays (see spray). Radians. */
export interface Offset {
  /** Positive turns left, matching player yaw. */
  yaw: number;
  pitch: number;
}

interface Feel {
  hip: number;
  ads: number;
  /** View climb per shot. */
  up: number;
  /** Side-to-side per shot. */
  side: number;
  /** How fast the sights come up (1/s). */
  adsSpeed: number;
}

const FEEL: Record<string, Feel> = {
  rifle: { hip: 0.035, ads: 0.0015, up: 0.0125, side: 0.0055, adsSpeed: 5 },
  shotgun: { hip: 0.055, ads: 0.042, up: 0.045, side: 0.008, adsSpeed: 5.5 },
  pistol: { hip: 0.022, ads: 0.002, up: 0.018, side: 0.004, adsSpeed: 8 },
  smg: { hip: 0.022, ads: 0.004, up: 0.0085, side: 0.0045, adsSpeed: 7 },
  sniper: { hip: 0.09, ads: 0.0003, up: 0.07, side: 0.01, adsSpeed: 3.6 },
  lmg: { hip: 0.055, ads: 0.0025, up: 0.011, side: 0.007, adsSpeed: 3 },
  launcher: { hip: 0.02, ads: 0.006, up: 0.05, side: 0.006, adsSpeed: 4.5 },
  katana: { hip: 0, ads: 0, up: 0, side: 0, adsSpeed: 6 },
  knife: { hip: 0, ads: 0, up: 0, side: 0, adsSpeed: 6 },
  nade: { hip: 0, ads: 0, up: 0, side: 0, adsSpeed: 6 },
};
for (const g of MATCH_GUNS) {
  const [hip, ads, up, side, adsSpeed] = g.feel;
  FEEL[g.id] = { hip, ads, up, side, adsSpeed };
}
const feel = (id: string): Feel => FEEL[id] ?? FEEL.rifle!;

export const adsSpeed = (id: string): number => feel(id).adsSpeed;

/** How far shot number `index` (0 = first) pushes the view. Aiming steadies it. */
export function recoilKick(id: string, index: number, ads: number): Offset {
  const f = feel(id);
  const scale = 1 - 0.3 * Math.max(0, Math.min(1, ads));
  const first = index === 0 ? 1.3 : 1;
  // A fixed, learnable weave: the same burst always pulls the same way.
  return { yaw: Math.sin(index * 0.7 + 0.6) * f.side * scale || 0, pitch: f.up * first * scale };
}

/**
 * What a shot does to the next one: `view` turns the camera, `extra` bends the bullets further than the view shows.
 * Down the sights that is the kick above and nothing else; from the hip it is the gun's spray.
 */
export function shotKick(id: string, index: number, sprayIndex: number, ads: number): { view: Offset; extra: Offset } {
  const aimed = recoilKick(id, index, ads);
  if (ads >= 1 || !hasSpray(id)) return { view: aimed, extra: { yaw: 0, pitch: 0 } };
  const f = feel(id);
  const step = sprayStep(id, sprayIndex, f.up * 1.15, f.side * 0.6);
  const hip = 1 - Math.max(0, ads);
  const mix = (a: number, b: number) => a * (1 - hip) + b * VIEW_SHARE * hip;
  return {
    view: { yaw: mix(aimed.yaw, step.yaw), pitch: mix(aimed.pitch, step.pitch) },
    extra: { yaw: step.yaw * (1 - VIEW_SHARE) * hip, pitch: step.pitch * (1 - VIEW_SHARE) * hip },
  };
}

export interface Stance {
  ads: number;
  /** Speed as a share of run speed, 0 to about 1.5. */
  speed: number;
  air: boolean;
  crouch: boolean;
  bloom: number;
  /** 1 when the gun has come to rest since the last shot, 0 in the middle of a burst. */
  settled?: number;
}

/** The first shot from the hip loses this much of the cone. */
export const FIRST_SHOT = 0.95;
/** How far the gun has come to rest, given the seconds since it last fired. */
export const settled = (since: number): number => Math.max(0, Math.min(1, (since - 0.2) / 0.25));

/** Aiming steadies a run a little, but you still have to stop to shoot straight. */
const AIMED_RUN = 0.4;
/** Cone half-width. Every shot, the first one too, is only straight once you have (nearly) stopped: tap the opposite key. */
export function aimSpread(id: string, s: Stance): number {
  const f = feel(id);
  const ads = Math.max(0, Math.min(1, s.ads));
  const speed = Math.max(0, Math.min(1.5, s.speed));
  const hip = (f.hip + s.bloom) * (1 - FIRST_SHOT * (s.settled ?? 0));
  const aimed = Math.min(hip, f.ads); // aiming never makes it worse
  const loose = hipCone(id, hip, f.hip, s.bloom);
  let spread = loose + (aimed - loose) * ads;
  if (s.crouch) spread *= 0.75;
  spread += runCone(id, speed) * (1 - (1 - AIMED_RUN) * ads);
  if (s.air) spread += 0.1;
  return spread;
}
