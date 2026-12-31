import { beforeAll, describe, expect, it } from 'vitest';
import { meshCeiling, meshCollide, meshGround } from '../../src/world/walkMesh.js';
import { RADIUS, attack, run as runOn, standsOn, walkOn, type Man, type Point } from './meshWalk';
import * as L from '../../src/modes/mirageLayout';
import { FFA_SPAWNS, MAP_PAINT, SITES, SPAWNS, cellX, floorAt, siteAt, within } from '../../src/modes/mirageLayout';
import { defuseLayout, ffaSpawns, mapId, mapName, spawnHeight } from '../../src/modes/layouts';

beforeAll(() => walkOn('mirage', L));
const run = (man: Man, way: ReadonlyArray<Point>) => runOn(L, man, way);
const from = (p: Point): Man => ({ x: cellX(p[0]), y: floorAt(cellX(p[0]), cellX(p[1])), z: cellX(p[1]) });
const T = SPAWNS.t[0]!, CT = SPAWNS.ct[0]!;
const LANE: ReadonlyArray<Point> = [[1400, 470], [1400, 335], [1330, 305], [1123, 314], [1077, 360], [1077, 468], [1000, 553], [975, 600], [960, 650], [941, 677]];
const TO_B: ReadonlyArray<Point> = [[640, 514], [641, 486], [659, 459], [641, 432], [586, 423], [395, 421], [341, 477], [250, 450], [232, 390]];
const ROUTES: Record<string, [Point, ReadonlyArray<Point>]> = {
  'T to A by the ramp': [T, [[1368, 559], [1385, 650], [1350, 790], [1300, 835], [1204, 890], [1204, 945], [1123, 1015], [1041, 1008], [1003, 1006], [986, 1035], [958, 1065], [932, 1075], [850, 1150], [813, 1186], [790, 1240]]],
  'T to A by palace': [T, [[1414, 610], [1414, 890], [1395, 941], [1310, 975], [1292, 990], [1292, 1080], [1223, 1177], [1141, 1259], [1000, 1277], [965, 1255], [960, 1200], [930, 1130]]],
  'T to mid': [T, [...LANE, [868, 686], [800, 700]]],
  'the apartments to B': [[1150, 195], [[1130, 180], [840, 180], [840, 270], [690, 275], [565, 270], [565, 210], [480, 210], [425, 210], [350, 205]]],
  'mid to B by short': [[800, 690], [[886, 686], [941, 677], [960, 640], [900, 615], [780, 615], [700, 600], [662, 568], ...TO_B]],
  'mid to A by the connector': [[800, 690], [[732, 750], [732, 832], [741, 859], [720, 890], [720, 920], [700, 1000], [768, 1100], [813, 1186]]],
  'mid through the underpass': [[800, 690], [[723, 750], [613, 643], [586, 600], [586, 368], [620, 330], [700, 341], [790, 335]]],
  'CT to A': [CT, [[314, 1105], [400, 1170], [477, 1241], [590, 1290], [690, 1259], [790, 1250]]],
  'CT to B by the market': [CT, [[286, 1086], [352, 1006], [359, 895], [390, 780], [390, 705], [350, 704], [260, 677], [160, 632], [138, 600], [138, 550], [160, 520], [232, 440]]],
  'jungle to the window': [[677, 990], [[640, 986], [600, 986], [532, 905], [525, 870], [525, 820], [540, 740], [534, 690], [525, 660]]],
};

describe('Mirage', () => {
  it('is on offer in both match modes and only there', () => {
    expect(mapId('mirage', 'ffa')).toBe('mirage');
    expect(mapId('mirage', 'defuse')).toBe('mirage');
    expect(mapId('mirage', 'zombies')).toBe('classic');
    expect(mapName('defuse', 'mirage')).toBe('Mirage');
    expect(defuseLayout('mirage').SPAWNS.ct.length).toBe(5);
    expect(ffaSpawns('mirage').length).toBeGreaterThanOrEqual(25);
  });
  for (const [name, [start, way]] of Object.entries(ROUTES)) {
    it(`lets you run ${name}, and back`, () => {
      const man = from(start);
      expect(run(man, way)).toBeNull();
      expect(run(man, [...way].reverse())).toBeNull();
    });
  }
  it('reaches both bomb sites, and each site knows its letter', () => {
    for (const n of ['A', 'B'] as const) {
      const s = SITES[n], x = cellX((s[0] + s[2]) / 2), z = cellX((s[1] + s[3]) / 2);
      expect(siteAt(x, z)).toBe(n);
    }
    for (const list of [SPAWNS.t, SPAWNS.ct]) for (const [c, r] of list) expect(siteAt(cellX(c), cellX(r))).toBeNull();
    const last = (n: string) => ROUTES[n]![1].at(-1)!;
    for (const n of ['T to A by the ramp', 'CT to A']) expect(siteAt(cellX(last(n)[0]), cellX(last(n)[1]))).toBe('A');
    for (const n of ['mid to B by short', 'CT to B by the market']) expect(siteAt(cellX(last(n)[0]), cellX(last(n)[1]))).toBe('B');
  });
  it('starts everybody on the floor, clear of walls and of each other', () => {
    const all = [...SPAWNS.t, ...SPAWNS.ct].map(([c, r]) => ({ x: cellX(c), z: cellX(r) }));
    for (const p of [...all, ...FFA_SPAWNS]) {
      const y = spawnHeight('mirage', p.x, p.z), q = { x: p.x, y, z: p.z };
      expect(Math.abs(meshGround(p.x, p.z, y, 0.36) - y), `${p.x / 0.055 + 750},${p.z / 0.055 + 750}`).toBeLessThan(0.2); // some stand on a slope
      expect(meshCeiling(q, RADIUS, 1.71)).toBeGreaterThan(y + 1.8);
      meshCollide(q, 0.6, y);
      expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(0.02);
    }
    for (const list of [all, FFA_SPAWNS]) list.forEach((p, i) => list.slice(i + 1).forEach((q) => expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(1.5)));
  });
  it('lets you climb the crates and the container into the apartments', () => {
    const man = from([1275, 262]);
    for (const [c, r, floor] of [[1247, 254, 2.9], [1229, 252, 3.2], [1226, 230, 4.11], [1200, 240, 4.42], [1150, 240, 4.42], [1150, 190, 4.4]] as const) {
      const x = cellX(c), z = cellX(r), y = man.y + 0.85; // a jump is 0.9 m high
      for (let i = 0; i < 90 && Math.hypot(x - man.x, z - man.z) > 0.15; i++) {
        const d = Math.hypot(x - man.x, z - man.z);
        man.x += ((x - man.x) / d) * 0.05; man.z += ((z - man.z) / d) * 0.05; man.y = y;
        meshCollide(man, RADIUS, y);
      }
      man.y = meshGround(man.x, man.z, y, 0.36);
      expect(Math.abs(man.y - floor), `${c},${r}`).toBeLessThan(0.35);
    }
  });
  it('never lets anybody through a wall or out of the map, however fast', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const s of FFA_SPAWNS) for (const speed of [6, 14, 60]) {
      const man: Man = { x: s.x, y: spawnHeight('mirage', s.x, s.z), z: s.z };
      let a = rnd() * 6.28;
      for (let i = 0; i < 400; i++) {
        if (i % 60 === 0) a = rnd() * 6.28;
        man.x += (Math.sin(a) * speed) / 128; man.z += (Math.cos(a) * speed) / 128;
        meshCollide(man, RADIUS, man.y);
        man.y = meshGround(man.x, man.z, man.y, 0.36);
        expect(within(man.x, man.z, meshGround(man.x, man.z, man.y))).toBe(true);
        expect(man.y).toBeGreaterThan(-0.01);
      }
      const again = { ...man };
      meshCollide(again, RADIUS - 0.03, man.y);
      expect(Math.hypot(again.x - man.x, again.z - man.z)).toBeLessThan(0.12); // not stuck in one either
    }
  });
  it('keeps people off the rooftops but not off the crates', () => {
    expect(within(cellX(852), cellX(1203), 6.2)).toBe(true); // up on the crates of A
    expect(within(cellX(1010), cellX(990), 8.3)).toBe(false); // the roof between palace and the ramp
    expect(within(cellX(800), cellX(1310), 9)).toBe(false); // the roof behind A
    expect(within(cellX(550), cellX(1100), 4)).toBe(false); // inside the block of houses by CT
  });
  it('has nothing you can walk, jump or fall through', () => {
    expect(attack(L, FFA_SPAWNS.map((p) => ({ x: p.x, y: spawnHeight('mirage', p.x, p.z), z: p.z })), 700)).toEqual([]);
  }, 60000);
  it('has no invisible boxes on top of the crates and containers', () => {
    const held = ([[1200, 240], [1160, 240], [1226, 230], [1265, 500], [1048, 693], [784, 1005], [81, 1088], [97, 1300], [150, 210]] as const).filter((p) => !standsOn(L, p));
    expect(held).toEqual([]);
  });
  it('is quick to walk on', () => {
    const man = from(T), t0 = performance.now();
    for (let i = 0; i < 2000; i++) { man.x += 0.04 * Math.sin(i / 90); meshCollide(man, RADIUS, man.y); }
    expect((performance.now() - t0) / 2000).toBeLessThan(0.5); // milliseconds for each small step
  });
  it('has a minimap', () => { expect(MAP_PAINT.length).toBeGreaterThan(300); });
});
