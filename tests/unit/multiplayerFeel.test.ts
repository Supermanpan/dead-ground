import { describe, expect, it } from 'vitest';
import { heardFrom } from '../../src/audio/hearing';
import { Track } from '../../src/net/motion';

describe('watching other players', () => {
  const pose = (x: number, yaw = 0) => ({ x, y: 0, z: 0, yaw, pitch: 0 });

  it('turns uneven updates into even movement', () => {
    const track = new Track();
    const seen: number[] = [];
    let next = 0;
    let n = 0;
    for (let f = 0; f < 240; f++) {
      const now = f / 60;
      // 5 m/s, sent about 20 times a second with jitter
      if (now >= next) { track.push(now, pose(now * 5)); next = now + 0.05 + (n++ % 3 - 1) * 0.012; }
      if (now > 1) seen.push(track.at(now)!.x);
    }
    const steps = seen.slice(1).map((x, i) => x - seen[i]!);
    expect(Math.min(...steps)).toBeGreaterThan(0.03);
    expect(Math.max(...steps)).toBeLessThan(0.17); // an even step is 0.083
  });

  it('takes the short way round and jumps on a respawn', () => {
    const track = new Track();
    for (let i = 0; i <= 10; i++) track.push(i * 0.05, pose(i * 0.1, i < 6 ? 3.1 : -3.1));
    for (let t = 0.2; t < 0.6; t += 0.01) expect(Math.abs(Math.sin(track.at(t)!.yaw))).toBeLessThan(0.05);
    track.push(0.6, pose(80));
    expect(track.at(0.6)!.x).toBe(80);
  });

  it('starts walking at walking pace after standing still', () => {
    const track = new Track();
    track.push(0, pose(0));
    track.push(5, pose(0.3));
    expect(track.at(5)!.x).toBeLessThan(0.05);
    expect(track.at(5.3)!.x).toBeCloseTo(0.3);
  });
});

describe('where a shot is heard', () => {
  const me = { x: 0, z: 0, yaw: 0 }; // facing -z, so +x is on the right
  it('is on the correct side, duller behind and quieter far away', () => {
    expect(heardFrom(20, 0, me).pan).toBeGreaterThan(0.8);
    expect(heardFrom(-20, 0, me).pan).toBeLessThan(-0.8);
    expect(heardFrom(0, -20, me).behind).toBe(0);
    expect(heardFrom(0, 20, me).behind).toBeCloseTo(1);
    expect(heardFrom(0, -20, { ...me, yaw: Math.PI / 2 }).pan).toBeGreaterThan(0.8); // turned left
    expect(heardFrom(0, -60, me).gain).toBeLessThan(heardFrom(0, -10, me).gain / 2);
  });
});
