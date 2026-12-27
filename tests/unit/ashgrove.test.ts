import { describe, expect, it } from 'vitest';
import DATA from '../../src/modes/ashgrove.json';
import { makeLayers } from '../../src/entities/layers.js';
import { mapId, mapName } from '../../src/modes/layouts';

type Box = { x: number; z: number; hw: number; hd: number; h: number; y0: number; yaw?: number };
type Seven = [number, number, number, number, number, number, number];
type Three = [number, number, number];
const boxes: Box[] = (DATA.obstacles as unknown as Seven[]).map((o) => ({ x: o[0], z: o[1], hw: o[2], hd: o[3], h: o[4], y0: o[5], yaw: o[6] || undefined }));
const plan = {
  obstacles: boxes,
  platforms: (DATA.floors as unknown as Seven[]).map((f) => ({ x: f[0], z: f[1], hw: f[2], hd: f[3], y: f[4], floor: true })),
  ramps: DATA.ramps,
  x0: -78, z0: -74, x1: 78, z1: 74,
};
const nav = makeLayers(plan, 0.42);
nav.anchor(0, 0, 14);

describe('Ashgrove', () => {
  it('is a zombies map and nothing else', () => {
    expect(mapId('ashgrove', 'zombies')).toBe('ashgrove');
    expect(mapId('ashgrove', 'ffa')).toBe('duneside');
    expect(mapId('ashgrove', 'defuse')).toBe('classic');
    expect(mapId('duneside', 'zombies')).toBe('classic');
    expect(mapName('zombies', 'classic')).toBe('Ruined City');
  });
  it('lets the dead walk to the player from every spawn point', () => {
    for (const [x, z, y] of DATA.spawns as unknown as Three[]) expect(nav.reaches(x, y || 0, z), `${x}, ${z}`).toBe(true);
  });
  it('has a way up to every upper floor', () => {
    for (const [name, x, y, z] of [['bedroom', -51, 3.1, -30], ['balcony', -46.7, 3.1, -30], ['church gallery', 0, 3.5, -47], ['motel upstairs', 50, 3.1, 22], ['motel walkway', 53, 3.1, 19], ['hayloft west', -7, 3.3, 62], ['hayloft east', 7, 3.3, 62], ['train car', 73.6, 1.08, -34]] as const)
      expect(nav.reaches(x, y, z), name).toBe(true);
  });
  it('can be entered and left in at least two ways, everywhere', () => {
    const rooms: Record<string, [number, number]> = { cinema: [-28, -14], diner: [-50, -11.3], house: [-51, -33], police: [33, -22], mart: [54, -13], church: [0, -57], clinic: [-29, 20], school: [-53.5, 15], gym: [-53.5, 30], garage: [27, 30], motel: [51, 25], barn: [0, 58] };
    for (const [name, [x, z]] of Object.entries(rooms)) {
      // close the first door found from inside: there has to be another way out
      const door = nearestDoor(x, z);
      const shut = makeLayers({ ...plan, obstacles: [...boxes, { x: door[0], z: door[1], hw: 1.4, hd: 1.4, h: 9, y0: 0 }] }, 0.42);
      shut.anchor(0, 0, 14);
      expect(shut.reaches(x, 0, z), `${name} with the door at ${door} shut`).toBe(true);
    }
  });
  it('has no holes where two floors meet', () => {
    const tops = (x: number, z: number) => [
      ...plan.platforms.filter((p) => Math.abs(x - p.x) <= p.hw && Math.abs(z - p.z) <= p.hd).map((p) => p.y),
      ...plan.ramps.filter((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1).map((r) => (r.axis === 'x' ? r.y0 + ((r.y1 - r.y0) * (x - r.x0)) / (r.x1 - r.x0) : r.y0 + ((r.y1 - r.y0) * (z - r.z0)) / (r.z1 - r.z0))),
    ];
    // through the upstairs doors, step by step
    for (const [x0, z0, x1, z1, y] of [[-46.7, -33.4, -49.5, -33.4, 3.1], [44.3, 19, 44.3, 22, 3.1], [49.3, 19, 49.3, 22, 3.1], [54.3, 19, 54.3, 22, 3.1], [59.3, 19, 59.3, 22, 3.1], [-46.75, -23, -46.75, -29, 3.1], [70.2, -34, 73.6, -34, 1.08]] as [number, number, number, number, number][])
      for (let k = 0; k <= 200; k++) {
        const x = x0 + ((x1 - x0) * k) / 200, z = z0 + ((z1 - z0) * k) / 200;
        expect(tops(x, z).some((h) => h > 0.001 || y < 2), `${x.toFixed(2)}, ${z.toFixed(2)}`).toBe(true);
      }
  });
});

function nearestDoor(x: number, z: number): [number, number] {
  const doors = (DATA.mouths as unknown as Three[]).filter((m) => m[2] > 1.1 && m[2] < 1.3);
  const [near] = doors.map((m) => ({ at: [m[0], m[1]] as [number, number], far: Math.hypot(m[0] - x, m[1] - z) })).sort((a, b) => a.far - b.far);
  if (!near) throw new Error('no doors');
  return near.at;
}
