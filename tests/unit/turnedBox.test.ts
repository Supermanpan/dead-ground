import { describe, expect, it } from 'vitest';
import { rayBox } from '../../src/game/boxes.js';
import { ROOF, floorAt, px, solids, up } from '../../src/modes/dunesideLayout';

const boxes = solids().obstacles;
const hit = (o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }) =>
  Math.min(...boxes.map((b) => rayBox(o, d, b)).filter((t: number) => t > 0.05));
const eye = (x: number, y: number) => ({ x: px(x), y: floorAt(px(x), px(y)) + 1.6, z: px(y) });

describe('shots on Duneside', () => {
  it('stop at every wall, whatever its angle', () => {
    for (const [x, y] of [[470, 640], [185, 690], [215, 140], [440, 230], [885, 380], [700, 620], [390, 410], [120, 475], [560, 405]] as const) {
      for (let a = 0; a < 360; a += 3) {
        const d = { x: Math.cos((a * Math.PI) / 180), y: 0, z: Math.sin((a * Math.PI) / 180) };
        expect(hit(eye(x, y), d), `from ${x},${y} at ${a}`).toBeLessThan(110);
      }
    }
  });
  it('cannot pass a tunnel roof or the bridge', () => {
    const top = up(ROOF) + 1;
    for (const [x, y] of [[390, 410], [340, 410], [112, 370], [185, 540], [560, 250], [650, 215]] as const) {
      expect(hit(eye(x, y), { x: 0, y: 1, z: 0 }), `up from ${x},${y}`).toBeLessThan(8);
      expect(hit({ x: px(x), y: top, z: px(y) }, { x: 0, y: -1, z: 0 }), `down on ${x},${y}`).toBeLessThan(top - eye(x, y).y);
    }
  });
});
