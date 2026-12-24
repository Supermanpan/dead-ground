import { describe, expect, it } from 'vitest';
import { autoBuy, canJoin, matchResult, pay, pickTeam, roundWinner, throughArmor, type RoundState } from '../../src/modes/defuseRules';
import { CELL, PROPS, PROP_SIZE, SITES, SIZE, SPAWNS, cellX, cellZ, isOpen, siteAt } from '../../src/modes/infernoLayout';

const live: RoundState = { phase: 'live', t: 60, aliveT: 2, aliveCt: 2, hadT: 2, hadCt: 2 };

describe('defusal rules', () => {
  it('balances teams and caps them at five', () => {
    expect(pickTeam([])).toBe('t');
    expect(pickTeam(['t'])).toBe('ct');
    expect(canJoin(['ct', 'ct', 'ct', 'ct', 'ct'], 'ct')).toBe(false);
  });
  it('decides rounds by time, elimination and the bomb', () => {
    expect(roundWinner(live)).toBeNull();
    expect(roundWinner({ ...live, t: 0 })).toBe('ct');
    expect(roundWinner({ ...live, aliveCt: 0 })).toBe('t');
    expect(roundWinner({ ...live, aliveT: 0 })).toBe('ct');
    expect(roundWinner({ ...live, phase: 'planted', aliveT: 0 })).toBeNull();
    expect(roundWinner({ ...live, phase: 'planted', t: 0 })).toBe('t');
    expect(roundWinner({ ...live, aliveCt: 0, hadCt: 0 })).toBeNull();
  });
  it('ends the match and caps money', () => {
    expect(matchResult({ ct: 8, t: 2 }, 10)).toBe('ct');
    expect(matchResult({ ct: 7, t: 7 }, 14)).toBeNull();
    expect(pay(15000, 3250)).toBe(16000);
  });
});

describe('armour and auto-buy', () => {
  it('softens hits, wears down, and leaves an uncovered head alone', () => {
    const vest = { points: 100, helmet: false };
    expect(throughArmor(34, 'rifle', false, vest)).toEqual({ health: 26, armor: { points: 96, helmet: false } });
    expect(throughArmor(48, 'rifle', true, vest).health).toBe(48);
    expect(throughArmor(48, 'rifle', true, { points: 100, helmet: true }).health).toBe(37);
    expect(throughArmor(34, 'rifle', false, { points: 0, helmet: false }).health).toBe(34);
  });
  it('never spends more than you have', () => {
    expect(autoBuy(800, 't', () => false)).toEqual(['vest']);
    expect(autoBuy(4100, 'ct', () => false)).toEqual(['rifle', 'helmet', 'kit']);
    expect(autoBuy(2200, 't', () => false)).toEqual(['smg', 'vest']);
  });
});

describe('Cinder Village layout', () => {
  const blocked = (x: number, z: number) =>
    PROPS.some(([kind, c, r]) => {
      const [w, d] = PROP_SIZE[kind];
      return Math.abs(x - cellX(c)) < w / 2 + 0.4 && Math.abs(z - cellZ(r)) < d / 2 + 0.4;
    });
  /* walk the open ground on a half-cell grid, keeping a player's width from walls and props */
  const step = CELL / 4;
  const free = (x: number, z: number) =>
    [-0.4, 0.4].every((dx) =>
      [-0.4, 0.4].every((dz) => isOpen(Math.floor((x + dx) / CELL + SIZE / 2), Math.floor((z + dz) / CELL + SIZE / 2))),
    ) && !blocked(x, z);
  const reach = (sx: number, sz: number) => {
    const seen = new Set<string>();
    const queue: [number, number][] = [[Math.round(sx / step), Math.round(sz / step)]];
    while (queue.length) {
      const [i, j] = queue.pop()!;
      const key = `${i},${j}`;
      if (seen.has(key) || !free(i * step, j * step)) continue;
      seen.add(key);
      queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
    return (x: number, z: number) => seen.has(`${Math.round(x / step)},${Math.round(z / step)}`);
  };

  it('joins every spawn to both bomb sites, and no spawn is inside a prop', () => {
    const from = reach(cellX(SPAWNS.t[0]![0]), cellZ(SPAWNS.t[0]![1]));
    for (const [c, r] of [...SPAWNS.t, ...SPAWNS.ct]) expect(from(cellX(c), cellZ(r)), `spawn ${c},${r}`).toBe(true);
    for (const name of ['A', 'B'] as const) {
      const [c0, r0, c1] = SITES[name];
      const open = [c0, (c0 + c1) / 2, c1].some((c) => [r0, r0 + 1, r0 + 3].some((r) => from(cellX(c), cellZ(r))));
      expect(open, `site ${name}`).toBe(true);
    }
  });
  it('knows where the sites are', () => {
    expect(siteAt(cellX(29), cellZ(25))).toBe('A');
    expect(siteAt(cellX(15), cellZ(4))).toBe('B');
    expect(siteAt(cellX(3), cellZ(22))).toBeNull();
  });
});
