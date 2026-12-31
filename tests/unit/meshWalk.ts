/** Runs about on a map that is one big mesh, with the game's own collision. */
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { meshBottom, meshCeiling, meshCollide, meshGround, useWalkMesh } from '../../src/world/walkMesh.js';
import { readTriangles } from '../../tools/csmap/read.mjs';
import type { meshLayout } from '../../src/modes/meshLayout';

export type Point = readonly [number, number];
export interface Man { x: number; y: number; z: number }
export const RADIUS = 0.42;

let tree: MeshBVH;
export function walkOn(id: string, L: ReturnType<typeof meshLayout>): void {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(readTriangles(fs.readFileSync(`src/assets/models/${id}/${id}.glb`)), 3));
  tree = new MeshBVH(geo);
  useWalkMesh(tree, L.within);
  L.useFloors(meshBottom);
}
/** Runs from point to point on the plan as a player does, 128 steps a second. Returns where he got stuck, or null. */
export function run({ cellX, CELL, SIZE }: Pick<ReturnType<typeof meshLayout>, 'cellX' | 'CELL' | 'SIZE'>, man: Man, way: ReadonlyArray<Point>, speed = 6.35): string | null {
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

const ray = new THREE.Ray(), to = new THREE.Vector3();
/** Whether anything drawn lies between two points. */
function between(a: Man, b: Man, up: number): boolean {
  ray.origin.set(a.x, a.y + up, a.z); to.set(b.x, b.y + up, b.z).sub(ray.origin);
  const far = to.length();
  if (far < 1e-6) return false;
  ray.direction.copy(to.divideScalar(far));
  return !!tree.raycastFirst(ray, THREE.DoubleSide, 0, far);
}
/**
 * Runs and jumps about at random from every spot, at 144, 60 and 30 pictures a second, as player.js moves people.
 * Returns each place where a body went through something you can see.
 */
export function attack({ CELL, SIZE }: Pick<ReturnType<typeof meshLayout>, 'CELL' | 'SIZE'>, spots: ReadonlyArray<Man>, runs: number): string[] {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out: string[] = [];
  for (let t = 0; t < runs; t++) {
    const s = spots[t % spots.length]!, man: Man = { ...s }, fps = [144, 60, 30][t % 3]!, dt = 1 / fps, speed = [6.35, 8.5, 14][Math.floor(rnd() * 3)]!, hops = rnd() < 0.6;
    let a = rnd() * 6.283, vy = 0, grounded = true, through = false;
    meshCollide(man, RADIUS, man.y);
    for (let f = 0; f < fps * 2.5 && !through; f++) {
      if (rnd() < 1.2 / fps) a += (rnd() - 0.5) * 3;
      if (grounded && hops && meshCeiling(man, RADIUS, 1.71) - 1.71 - man.y > 0.35) { vy = 6; grounded = false; }
      const n = Math.ceil(dt * 128);
      for (let i = 0; i < n && !through; i++) {
        const was = { ...man };
        man.x += (Math.sin(a) * speed * dt) / n; man.z += (Math.cos(a) * speed * dt) / n;
        meshCollide(man, RADIUS, man.y);
        through = [0.6, 1.1, 1.6].some((up) => between(was, man, up));
      }
      const was = { ...man };
      let floor = meshGround(man.x, man.z, man.y, 0.36);
      if (grounded) { if (floor < man.y - 0.75) { grounded = false; vy = 0; } else man.y = floor; }
      if (!grounded) {
        vy -= 20.32 * dt;
        const top = vy > 0 ? meshCeiling(man, RADIUS, 1.71) - 1.71 : Infinity;
        man.y += vy * dt;
        if (man.y > top) { man.y = top; vy = 0; }
        floor = meshGround(man.x, man.z, man.y, 0.36);
        if (man.y <= floor) { man.y = floor; grounded = true; vy = 0; }
      }
      if (man.y < was.y - 0.05 && between({ ...was, y: was.y + 0.04 }, { ...man, y: man.y + 0.04 }, 0)) through = true;
    }
    if (through) out.push(`${Math.round(man.x / CELL + SIZE / 2)},${Math.round(man.z / CELL + SIZE / 2)} at ${man.y.toFixed(1)}`);
  }
  return out;
}
/** Can somebody stand in the middle of the very top of this, without being held back by something you cannot see? */
export function standsOn({ cellX }: Pick<ReturnType<typeof meshLayout>, 'cellX'>, [c, r]: Point): boolean {
  const x = cellX(c), z = cellX(r), y = meshGround(x, z, 60), man: Man = { x: x - 0.25, y, z };
  meshCollide(man, RADIUS, y);
  for (let i = 0; i < 10; i++) { man.x += 0.05; meshCollide(man, RADIUS, y); }
  return Math.abs(man.x - x - 0.25) < 0.02 && Math.abs(meshGround(man.x, man.z, y, 0.36) - y) < 0.1;
}
