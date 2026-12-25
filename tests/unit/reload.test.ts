import { describe, expect, it } from 'vitest';
import { MATCH_GUNS } from '../../src/game/arsenal';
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
