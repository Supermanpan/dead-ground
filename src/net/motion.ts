/**
 * Smooths another player's movement. Positions arrive in uneven steps, so they are played
 * back a moment late, always sliding between two known ones.
 */
export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}
const TELEPORT = 6; // metres in one step: a respawn, not a run
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const same = (a: Pose, b: Pose) => a.x === b.x && a.y === b.y && a.z === b.z && a.yaw === b.yaw && a.pitch === b.pitch;

export class Track {
  private samples: Array<{ t: number; pose: Pose }> = [];
  /** Usual time between updates, learned as they come. */
  private gap = 0.07;

  push(now: number, pose: Pose): void {
    const last = this.samples[this.samples.length - 1];
    if (last && same(last.pose, pose)) return;
    if (last && Math.hypot(pose.x - last.pose.x, pose.y - last.pose.y, pose.z - last.pose.z) > TELEPORT) this.samples = [];
    else if (last) {
      const since = now - last.t;
      // they stood still until just now, so do not stretch the first step over the wait
      if (since > Math.max(0.2, this.gap * 2.5)) this.samples.push({ t: now - this.gap, pose: last.pose });
      else this.gap = Math.min(0.15, Math.max(0.03, this.gap + (since - this.gap) * 0.1));
    }
    this.samples.push({ t: now, pose: { ...pose } });
    if (this.samples.length > 12) this.samples.shift();
  }

  at(now: number): Pose | null {
    const n = this.samples.length;
    if (!n) return null;
    const t = now - this.gap * 1.6 - 0.02;
    for (let i = n - 1; i >= 0; i--) {
      const a = this.samples[i]!;
      if (a.t > t && i > 0) continue;
      const b = this.samples[i + 1];
      if (!b || a.t > t) return a.pose;
      const k = (t - a.t) / (b.t - a.t);
      const mix = (from: number, to: number) => from + (to - from) * k;
      return {
        x: mix(a.pose.x, b.pose.x), y: mix(a.pose.y, b.pose.y), z: mix(a.pose.z, b.pose.z),
        yaw: a.pose.yaw + wrap(b.pose.yaw - a.pose.yaw) * k, pitch: mix(a.pose.pitch, b.pose.pitch),
      };
    }
    return null;
  }
}
