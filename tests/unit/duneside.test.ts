import { describe, expect, it } from 'vitest';
import { defuseLayout, mapName, spawnHeight } from '../../src/modes/layouts';
import { CELL, COVER, FFA_CELLS, SPAWNS, floorAt, isOpen, px, siteAt, solids, up, type Block, type Platform } from '../../src/modes/dunesideLayout';

const { obstacles, platforms, ramps } = solids();
const R = 0.4;
type Box = Block | Platform;
const local = (b: Box, x: number, z: number): [number, number] => {
  const c = Math.cos(b.yaw ?? 0);
  const s = Math.sin(b.yaw ?? 0);
  return [(x - b.x) * c - (z - b.z) * s, (x - b.x) * s + (z - b.z) * c];
};
const over = (b: Box, x: number, z: number, r = 0) => {
  const [lx, lz] = local(b, x, z);
  return Math.hypot(Math.max(0, Math.abs(lx) - b.hw), Math.max(0, Math.abs(lz) - b.hd)) <= r;
};
/* boxes near a point, so the walk stays quick */
const BIN = 4;
const near = <T extends Box>(list: T[]) => {
  const bins = new Map<string, T[]>();
  for (const b of list) {
    const r = Math.hypot(b.hw, b.hd) + 1;
    const flat = b.yaw ? [r, r] : [b.hw + 1, b.hd + 1];
    for (let i = Math.floor((b.x - flat[0]!) / BIN); i <= Math.floor((b.x + flat[0]!) / BIN); i++)
      for (let j = Math.floor((b.z - flat[1]!) / BIN); j <= Math.floor((b.z + flat[1]!) / BIN); j++)
        bins.set(`${i},${j}`, [...(bins.get(`${i},${j}`) ?? []), b]);
  }
  return (x: number, z: number) => bins.get(`${Math.floor(x / BIN)},${Math.floor(z / BIN)}`) ?? [];
};
const solidsNear = near(obstacles);
const floorsNear = near(platforms);
/* the same rules as groundHeightAt and collideCircle */
function ground(x: number, z: number, y: number) {
  let best = 0;
  for (const p of floorsNear(x, z)) if (p.y <= y + 0.65 && p.y > best && over(p, x, z)) best = p.y;
  for (const r of ramps) {
    if (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1) continue;
    const t = r.axis === 'x' ? (x - r.x0) / (r.x1 - r.x0) : (z - r.z0) / (r.z1 - r.z0);
    const h = r.y0 + (r.y1 - r.y0) * t;
    if (h <= y + 0.65 && h > best) best = h;
  }
  return best;
}
const blocked = (x: number, z: number, y: number) =>
  solidsNear(x, z).some((o) => o.h > y + 0.55 && o.y0 <= y + 1.7 && over(o, x, z, R - 0.03));

/* Flood fill over (place, height). `jump` allows the height a jump adds. */
const step = 0.3;
function reach(from: readonly [number, number], jump = 0) {
  const seen = new Map<string, number[]>();
  const queue: [number, number, number][] = [[Math.round(px(from[0]) / step), Math.round(px(from[1]) / step), floorAt(px(from[0]), px(from[1]))]];
  while (queue.length) {
    const [i, j, y] = queue.pop()!;
    const key = `${i},${j}`;
    const ys = seen.get(key) ?? [];
    if (ys.some((o) => Math.abs(o - y) < 0.12)) continue;
    seen.set(key, [...ys, y]);
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) {
      for (const lift of jump ? [0, jump] : [0]) {
        if (blocked(a * step, b * step, y + lift)) continue;
        queue.push([a, b, ground(a * step, b * step, y + lift)]);
        break;
      }
    }
  }
  return (x: number, y: number, h?: number) => {
    const ci = Math.round(px(x) / step);
    const cj = Math.round(px(y) / step);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      if (seen.get(`${ci + a},${cj + b}`)?.some((s) => h === undefined || Math.abs(s - up(h)) < 0.35)) return true;
    }
    return false;
  };
}

describe('Duneside', { timeout: 60_000 }, () => {
  const places: Record<string, readonly [number, number, number]> = {
    'T spawn': [400, 920, 117], 'outside tunnels': [185, 690, 10], 'upper tunnels': [120, 475, 35], 'lower tunnels': [390, 410, -110],
    'B site': [215, 140, 5], 'B platform': [120, 110, 34], 'CT mid': [440, 230, -118], 'CT spawn': [598, 245, -118], 'under the bridge': [650, 220, -118],
    'lower mid': [465, 420, -122], 'top mid': [470, 640, 0], catwalk: [560, 405, 0], bridge: [650, 210, 98], 'A site': [760, 150, 98],
    long: [885, 380, 0], pit: [885, 685, -174], side: [948, 630, 58], 'long doors': [700, 620, 0], 'outside long': [650, 740, 0], goose: [820, 60, 128],
  };
  const starts = [['T', SPAWNS.t[0]!], ['CT', SPAWNS.ct[0]!]] as const;

  it.each(starts)('can be walked end to end from %s without jumping', (_, start) => {
    const at = reach(start);
    expect(Object.entries(places).filter(([, [x, y, h]]) => !at(x, y, h)).map(([n]) => n)).toEqual([]);
  });

  it('can be walked back out of every low spot', () => {
    for (const n of ['pit', 'lower mid', 'lower tunnels', 'under the bridge']) {
      const [x, y] = places[n]!;
      expect(reach([x, y])(400, 920, 117), n).toBe(true);
    }
  });

  it('has the jumps: suicide, xbox to catwalk, the B window', () => {
    const hop = reach(SPAWNS.ct[0]!, 0.85);
    expect(hop(492, 411, -25), 'on xbox').toBe(true);
    expect(hop(507, 420, 27), 'over the catwalk wall').toBe(true);
    expect(hop(262, 128, 128), 'in the window').toBe(true);
    expect(reach(SPAWNS.t[0]!, 0.85)(462, 874, 148), 'on the suicide ledge').toBe(true);
  });

  it('keeps players inside', () => {
    const hop = reach(SPAWNS.t[0]!, 0.85);
    for (const [x, y] of [[530, 750], [370, 640], [750, 350], [560, 330], [350, 320], [20, 500], [1000, 500], [500, 1015], [880, 710]] as const) {
      expect(hop(x, y), `${x},${y}`).toBe(false);
    }
  });

  it('has a floor everywhere you can stand', () => {
    const holes = new Set<string>();
    for (let x = 56; x < 972; x += 2) for (let y = 16; y < 1002; y += 2) {
      if (isOpen(x, y) && ground(px(x), px(y), 99) < up(-176)) holes.add(`${Math.round(x / 10) * 10},${Math.round(y / 10) * 10}`);
    }
    expect([...holes].sort().join(" ")).toBe("");
  });

  it('closes the tunnels and the bridge to shots from above', () => {
    const covered = (x: number, y: number, from: number, to: number) => obstacles.some((o) => o.y0 > up(from) && o.h < up(to) + 0.1 && over(o, px(x), px(y)));
    expect(covered(390, 410, -110, 262)).toBe(true); // lower tunnels
    expect(covered(112, 370, 35, 262)).toBe(true); // exit to B
    expect(covered(650, 215, -118, 98)).toBe(true); // under the bridge
    expect(covered(560, 250, -118, 262)).toBe(true); // CT spawn
    expect(covered(470, 600, 0, 262)).toBe(false); // mid is open sky
  });

  it('spawns everyone on clear ground, CT under the bridge and not on it', () => {
    for (const [x, y] of [...SPAWNS.t, ...SPAWNS.ct, ...FFA_CELLS]) {
      const h = floorAt(px(x + 0.5), px(y + 0.5));
      expect(isOpen(x, y), `open ${x},${y}`).toBe(true);
      expect(blocked(px(x + 0.5), px(y + 0.5), h), `clear ${x},${y}`).toBe(false);
    }
    for (const [x, y] of SPAWNS.ct) expect(spawnHeight('duneside', px(x), px(y))).toBeLessThan(up(-100));
    expect(spawnHeight('sandgate', 0, 0)).toBe(0);
  });

  it('plants at A only up on the site', () => {
    expect(siteAt(px(820), px(150))).toBe('A');
    expect(siteAt(px(787), px(200))).toBe(null);
    expect(siteAt(px(230), px(110))).toBe('B');
  });

  it('is full size and rests every crate on something', () => {
    expect(CELL * 1024).toBeCloseTo(114.4, 0);
    const floating = COVER.filter(([, x, y, , , , bottom]) => {
      const under = Math.max(floorAt(px(x), px(y)), ...platforms.filter((p) => p.y <= up(bottom) + 0.05 && over(p, px(x), px(y))).map((p) => p.y));
      return up(bottom) - under > 0.3;
    });
    expect(floating).toEqual([]);
    expect(mapName('defuse', 'duneside')).toBe('Duneside');
    expect(defuseLayout('duneside').SPAWNS.ct.length).toBe(5);
  });
});
