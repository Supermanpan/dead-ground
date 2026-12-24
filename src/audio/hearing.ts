/** How a sound at (x, z) reaches someone standing at `eye` and facing its yaw. */
export function heardFrom(x: number, z: number, eye: { x: number; z: number; yaw: number }) {
  const dx = x - eye.x;
  const dz = z - eye.z;
  const dist = Math.hypot(dx, dz);
  const right = dx * Math.cos(eye.yaw) - dz * Math.sin(eye.yaw);
  const ahead = -dx * Math.sin(eye.yaw) - dz * Math.cos(eye.yaw);
  const near = Math.min(1, dist / 2); // no hard left or right for something on top of you
  return {
    dist,
    pan: dist ? (right / dist) * 0.85 * near : 0,
    behind: dist ? Math.max(0, -ahead / dist) : 0,
    gain: 1 / (1 + (dist / 22) ** 1.4),
  };
}
