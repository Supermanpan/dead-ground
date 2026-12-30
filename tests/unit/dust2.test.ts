import fs from 'node:fs';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript
import { meshBottom, meshCeiling, meshCollide, meshGround, useWalkMesh } from '../../src/world/walkMesh.js';
// @ts-expect-error plain JavaScript
import { readTriangles } from '../../tools/dust2/read.mjs';
import { CELL, FFA_SPAWNS, MAP_PAINT, SITES, SIZE, SPAWNS, cellX, floorAt, siteAt, useFloors, within } from '../../src/modes/dust2Layout';
import { defuseLayout, ffaSpawns, mapId, mapName, spawnHeight } from '../../src/modes/layouts';

type Point = readonly [number, number];
interface Man { x: number; y: number; z: number }
const RADIUS = 0.42;
beforeAll(() => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(readTriangles(fs.readFileSync('src/assets/models/dust2/dust2.glb')), 3));
  useWalkMesh(new MeshBVH(geo), within);
  useFloors(meshBottom);
});
/** Runs from point to point on the plan as a player does, 128 steps a second. Returns where he got stuck, or null. */
function run(man: Man, way: ReadonlyArray<Point>, speed = 6.35): string | null {
  for (const [c, r] of way) {
    const tx = cellX(c), tz = cellX(r);
    let left = 6 + (Math.hypot(tx - man.x, tz - man.z) / speed) * 2;
    while (Math.hypot(tx - man.x, tz - man.z) > 0.5) {
      const d = Math.hypot(tx - man.x, tz - man.z), h = 1 / 128;
      man.x += ((tx - man.x) / d) * speed * h; man.z += ((tz - man.z) / d) * speed * h;
      meshCollide(man, RADIUS, man.y);
      const y = meshGround(man.x, man.z, man.y, 0.36);
      if (y > man.y + 0.66) return `up a wall at ${c},${r}`;
      man.y = y;
      if ((left -= h) < 0) return `stuck before ${c},${r} at ${Math.round(man.x / CELL + SIZE / 2)},${Math.round(man.z / CELL + SIZE / 2)}`;
    }
  }
  return null;
}
const from = (p: Point): Man => ({ x: cellX(p[0]), y: floorAt(cellX(p[0]), cellX(p[1])), z: cellX(p[1]) });
const T = SPAWNS.t[0]!, CT = SPAWNS.ct[0]!;
const TOP_MID: Point = [820, 940], LONG_DOORS: ReadonlyArray<Point> = [[1010, 1060], [1013, 985], [1010, 920], [1013, 860], [1010, 820]];
const ROUTES: Record<string, [Point, ReadonlyArray<Point>]> = {
  'T to A by long': [T, [[720, 1290], [850, 1260], [920, 1100], ...LONG_DOORS, [1220, 800], [1230, 500], [1220, 330], [1209, 270], [1190, 285], [1172, 287], [1158, 310], [1122, 345]]],
  'T to A by short': [T, [[720, 1290], [850, 1260], [920, 1100], TOP_MID, [790, 900], [790, 660], [850, 645], [940, 650], [945, 620], [940, 500], [950, 380], [1080, 360]]],
  'T to B by the tunnels': [T, [[575, 1290], [400, 1290], [310, 1280], [305, 1100], [340, 1000], [380, 900], [380, 760], [300, 720], [292, 660], [294, 600], [300, 500], [400, 440], [410, 360]]],
  'mid to B by the lower tunnels': [TOP_MID, [[740, 900], [735, 750], [712, 672], [640, 655], [530, 675], [530, 740], [480, 745], [390, 735], [300, 720], [292, 660], [294, 600], [300, 500]]],
  'CT to B': [CT, [[850, 460], [720, 460], [572, 480], [529, 464], [486, 458], [442, 491], [400, 450], [410, 390]]],
  'CT to A under short': [CT, [[880, 455], [905, 470], [1050, 455], [1220, 440], [1220, 330], [1209, 270], [1190, 285], [1172, 287], [1158, 310], [1122, 345]]],
  'CT to mid through the doors': [CT, [[850, 460], [735, 480], [730, 590], [738, 612], [735, 680], [740, 900]]],
  'long to the pit': [[1230, 700], [[1225, 850], [1230, 960], [1230, 1025]]],
};

describe('Dust 2', () => {
  it('is on offer in both match modes and only there', () => {
    expect(mapId('dust2', 'ffa')).toBe('dust2');
    expect(mapId('dust2', 'defuse')).toBe('dust2');
    expect(mapId('dust2', 'zombies')).toBe('classic');
    expect(mapName('defuse', 'dust2')).toBe('Dust 2');
    expect(defuseLayout('dust2').SPAWNS.ct.length).toBe(5);
    expect(ffaSpawns('dust2').length).toBeGreaterThanOrEqual(25);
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
    const [A] = ROUTES['T to A by long']![1].slice(-1), [B] = ROUTES['T to B by the tunnels']![1].slice(-1);
    expect(siteAt(cellX(A![0]), cellX(A![1]))).toBe('A');
    expect(siteAt(cellX(B![0]), cellX(B![1]))).toBe('B');
  });
  it('starts everybody on the floor, clear of walls and of each other', () => {
    const all = [...SPAWNS.t, ...SPAWNS.ct].map(([c, r]) => ({ x: cellX(c), z: cellX(r) }));
    for (const p of [...all, ...FFA_SPAWNS]) {
      const y = spawnHeight('dust2', p.x, p.z), q = { x: p.x, y, z: p.z };
      expect(Math.abs(meshGround(p.x, p.z, y, 0.36) - y)).toBeLessThan(0.2); // some stand on a slope
      expect(meshCeiling(q, RADIUS, 1.71)).toBeGreaterThan(y + 1.8);
      meshCollide(q, 0.6, y);
      expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(0.02);
    }
    for (const list of [all, FFA_SPAWNS]) list.forEach((p, i) => list.slice(i + 1).forEach((q) => expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(1.5)));
  });
  it('walks CT spawn under short, and short over CT spawn', () => {
    const under = from(CT);
    expect(under.y).toBeLessThan(3);
    const over: Man = { x: cellX(945), y: 8, z: cellX(460) };
    expect(meshGround(over.x, over.z, over.y, 0.36) - floorAt(over.x, over.z)).toBeGreaterThanOrEqual(0);
    expect(meshCeiling(under, RADIUS, 1.71)).toBeLessThan(9);
  });
  it('never lets anybody through a wall or out of the map, however fast', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const s of FFA_SPAWNS) for (const speed of [6, 14, 60]) {
      const man: Man = { x: s.x, y: spawnHeight('dust2', s.x, s.z), z: s.z };
      let a = rnd() * 6.28;
      for (let i = 0; i < 400; i++) {
        if (i % 60 === 0) a = rnd() * 6.28;
        man.x += (Math.sin(a) * speed) / 128; man.z += (Math.cos(a) * speed) / 128;
        meshCollide(man, RADIUS, man.y);
        man.y = meshGround(man.x, man.z, man.y, 0.36);
        expect(within(man.x, man.z, man.y)).toBe(true);
        expect(man.y).toBeGreaterThan(-0.01);
      }
      const again = { ...man };
      meshCollide(again, RADIUS - 0.03, man.y);
      expect(Math.hypot(again.x - man.x, again.z - man.z)).toBeLessThan(0.12); // not stuck in one either
    }
  });
  it('keeps people off the rooftops but not off the crates', () => {
    const y = floorAt(cellX(380), cellX(740));
    expect(within(cellX(380), cellX(740), y)).toBe(true);
    expect(within(cellX(380), cellX(740), 9.8)).toBe(false); // the roof of the tunnels
    expect(within(cellX(200), cellX(200), 9)).toBe(false); // behind B
    expect(within(cellX(1133), cellX(400), floorAt(cellX(1080), cellX(370)) + 3.2)).toBe(true); // two crates up on A
  });
  it('is quick to walk on', () => {
    const man = from(T), t0 = performance.now();
    for (let i = 0; i < 2000; i++) { man.x += 0.04 * Math.sin(i / 90); meshCollide(man, RADIUS, man.y); }
    expect((performance.now() - t0) / 2000).toBeLessThan(0.5); // milliseconds for each small step
  });
  it('has a minimap', () => { expect(MAP_PAINT.length).toBeGreaterThan(300); });
});
