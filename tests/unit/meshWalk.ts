/** Runs about on a map that is one big mesh, with the game's own collision. */
import fs from 'node:fs';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { meshBottom, meshCollide, meshGround, useWalkMesh } from '../../src/world/walkMesh.js';
import { readTriangles } from '../../tools/csmap/read.mjs';
import type { meshLayout } from '../../src/modes/meshLayout';

export type Point = readonly [number, number];
export interface Man { x: number; y: number; z: number }
export const RADIUS = 0.42;

export function walkOn(id: string, L: ReturnType<typeof meshLayout>): void {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(readTriangles(fs.readFileSync(`src/assets/models/${id}/${id}.glb`)), 3));
  useWalkMesh(new MeshBVH(geo), L.within);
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
