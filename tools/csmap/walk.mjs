// Walks the finished map with the game's own collision and writes down where people can be: node tools/csmap/walk.mjs dust2
// src/modes/<map>.json: `reach` the highest floor you may be over at each half metre (crates yes, rooftops no), `plan` the minimap, `at` the exact floor of every spawn.
import fs from 'node:fs';
import process from 'node:process';
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { meshBottom, meshCeiling, meshCollide, meshGround, useWalkMesh } from '../../src/world/walkMesh.js';
import { readSurfaces, readTriangles } from './read.mjs';

const MAP = process.argv[2];
const POINTS = JSON.parse(fs.readFileSync(new URL(`./places/${MAP}.json`, import.meta.url)));
const file = new URL(`../../src/assets/models/${MAP}/${MAP}.glb`, import.meta.url), notes = new URL(`../../src/modes/${MAP}.json`, import.meta.url);
const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(readTriangles(fs.readFileSync(file)), 3));
const tree = new MeshBVH(geo, { indirect: true }), surface = readSurfaces(fs.readFileSync(file)), down = new THREE.Vector3(0, -1, 0);
useWalkMesh(tree);
const S = 0.5, [W, H] = POINTS.grid, R = 0.42, CELL = POINTS.cell;          // the grid, and metres per point of the plan
const plan = (c, r) => [(c - 750) * CELL, (r - 750) * CELL];
// parts of the picture that are scenery: the slopes and rocks around the map
const SCENERY = POINTS.scenery;
const inside = (poly, x, z) => { let hit = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [ax, az] = plan(...poly[i]), [bx, bz] = plan(...poly[j]); if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit; } return hit; };
const scenery = (x, z) => SCENERY.some((p) => inside(p, x, z));
const ROOFS = new Set(POINTS.roofs ?? []);                               // nor on these: roofs and lamps
const roof = (x, z, y) => { const h = tree.raycastFirst(new THREE.Ray(new THREE.Vector3(x, y + 0.3, z), down), THREE.DoubleSide); return !h || ROOFS.has(surface[h.faceIndex]); };
const TOP = POINTS.top ?? Infinity;                                       // nobody stands higher: above it are only roofs

export function flood(from, up, allowed) {
  const seen = new Map(), key = (p) => `${Math.round(p.x / S)},${Math.round(p.z / S)},${Math.round(p.y / 0.6)}`, todo = [...from];
  from.forEach((p) => seen.set(key(p), p));
  while (todo.length) {
    const p = todo.pop();
    for (let a = 0; a < 8; a++) for (const rise of up ? [0, up] : [0]) {
      if (rise && meshCeiling(p, R, 1.71) < p.y + rise + 1.71) continue;
      const gx = (Math.round(p.x / S) + [1, 1, 0, -1, -1, -1, 0, 1][a]) * S, gz = (Math.round(p.z / S) + [0, 1, 1, 1, 0, -1, -1, -1][a]) * S;
      const q = { x: p.x, y: p.y + rise, z: p.z }; meshCollide(q, R, q.y);
      for (let i = 0; i < 6; i++) { q.x += (gx - p.x) / 6; q.z += (gz - p.z) / 6; meshCollide(q, R, q.y); }
      if (Math.hypot(q.x - gx, q.z - gz) > 0.2) continue;
      const y = meshGround(q.x, q.z, q.y, 0.36), c = { x: q.x, y, z: q.z };
      if (y > p.y + rise + 0.65 || (allowed && !allowed(c.x, c.z, y))) continue;
      const k = key(c); if (!seen.has(k)) { seen.set(k, c); todo.push(c); }
    }
  }
  return [...seen.values()];
}
const [sx, sz] = plan(...POINTS.t[0]);
const walk = flood([{ x: sx, y: meshBottom(sx, sz), z: sz }], 0, (x, z, y) => y <= TOP && !scenery(x, z) && !roof(x, z, y));
const cell = (x, z) => [Math.round(x / S) + W / 2, Math.round(z / S) + H / 2];
const reach = new Uint8Array(W * H), floor = new Uint8Array(W * H);
for (const p of walk) { const [c, r] = cell(p.x, p.z); floor[r * W + c] = Math.max(floor[r * W + c], 1 + Math.round(p.y * 10)); }
// on top of things too: whatever a jump of 0.9 m gets you onto, and tops you only reach with a friend's help
const tops = (POINTS.tops ?? []).map((p) => { const [x, z] = plan(...p); return { x, y: tree.raycastFirst(new THREE.Ray(new THREE.Vector3(x, 60, z), down), THREE.DoubleSide).point.y, z }; });
const good = (x, z, y) => y <= TOP && !scenery(x, z) && !roof(x, z, y) && meshCeiling({ x, y, z }, 0.22, 1.71) > y + 1.6;
const stand = flood([...walk, ...tops], 0.9, POINTS.climb ? (x, z, y) => good(x, z, y) && near(x, z, y) : good);
function near(x, z, y) { const [c, r] = cell(x, z), n = POINTS.climb; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const f = floor[(r + j) * W + c + i]; if (f && y <= (f - 1) / 10 + 3) return true; } return false; }
for (const p of stand) {
  const [c, r] = cell(p.x, p.z), top = Math.ceil((p.y + 0.35) * 10);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const n = (r + j) * W + c + i; reach[n] = Math.max(reach[n], top); }
}
const pack = (a) => { const out = []; for (let i = 0; i < a.length;) { let n = 1; while (a[i + n] === a[i] && i + n < a.length) n++; out.push(a[i], n); i += n; } return out; };
const at = {}, bad = [];
for (const list of ['t', 'ct', 'ffa']) at[list] = POINTS[list].map((p) => {
  const [x, z] = plan(...p), y = meshBottom(x, z), known = walk.some((q) => Math.hypot(q.x - x, q.z - z) < 0.5 && Math.abs(q.y - y) < 0.4), q = { x, y, z }; meshCollide(q, 0.7, y);
  if (!known || Math.hypot(q.x - x, q.z - z) > 0.01) bad.push([list, ...p, +y.toFixed(2), known, +Math.hypot(q.x - x, q.z - z).toFixed(2)]);
  return [+x.toFixed(3), +y.toFixed(3), +z.toFixed(3)];
});
fs.writeFileSync(notes, JSON.stringify({ step: S, w: W, h: H, reach: pack(reach), plan: pack(floor), at, sites: POINTS.sites }));
console.log('walk', walk.length, 'with jumps', stand.length, 'highest', stand.reduce((m, p) => Math.max(m, p.y), 0).toFixed(1), 'bad spawns', JSON.stringify(bad), 'json', fs.statSync(notes).size);
if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify({ walk: walk.map((p) => [p.x, p.y, p.z]), jump: stand.map((p) => [p.x, p.y, p.z]) }));
