import { describe, expect, it } from 'vitest';
import { MATCH_GUNS } from '../../src/game/arsenal';
import { MELEE } from '../../src/render/meleeMoves.js';
import { holdOf, reloadClicks, reloadMove } from '../../src/render/reloadMoves.js';

const ids = ['rifle', 'shotgun', 'pistol', 'smg', 'sniper', 'lmg', 'launcher', ...MATCH_GUNS.filter((g) => g.id !== 'zeus').map((g) => g.id)];
type Key = { t: number; c?: number };

describe('reload animation', () => {
  it.each(ids)('%s has its own moves, in order, that begin and end with the normal grip', (id) => {
    const m = reloadMove(id, false)!;
    expect(m).toBeTruthy();
    for (const track of [m.path ?? [], m.action, m.old, m.new, m.left, m.right] as Key[][]) {
      track.forEach((k, i) => {
        if (i) expect(k.t).toBeGreaterThanOrEqual(track[i - 1]!.t);
        expect(k.t).toBeLessThanOrEqual(m.dur);
      });
    }
    for (const hand of [...m.left, ...m.right]) expect(hand.f && hand.n && hand.c !== undefined).toBeTruthy();
    if (m.shells) return;
    expect(m.magOut).toBeLessThan(m.magIn);
    expect(m.magIn).toBeLessThan(m.dur * 0.8);
    expect(m.path.at(-1).p).toEqual([0, 0, 0]);
    if (!m.two) expect(m.left.at(-1).p).toEqual(holdOf(id, false)[0].p);
    expect(m.action.at(-1).k).toBe(0);
    for (const [at] of reloadClicks(id, false)) expect(at).toBeLessThan(1);
  });
});

describe('blades', () => {
  it('move in order and always come back to the way they are carried', () => {
    type Move = { dur: number; keys: { t: number; r: number[] }[] };
    for (const set of Object.values(MELEE) as unknown as (Record<string, Move> & { idle: { r: number[] } })[]) {
      for (const name of Object.keys(set).filter((k) => k !== 'idle')) {
        const m = set[name]!;
        m.keys.forEach((k, i) => { if (i) expect(k.t).toBeGreaterThan(m.keys[i - 1]!.t); });
        expect(m.keys.at(-1)!.t).toBe(m.dur);
        expect(m.keys.at(-1)!.r).toEqual(set.idle.r);
      }
    }
  });
});
