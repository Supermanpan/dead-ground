import { describe, expect, it } from 'vitest';
import { autoBuy, canJoin, matchResult, pay, pickTeam, roundWinner, BUY_ITEMS, killMoney, LOSS_START, nextStep, roundPay, type RoundState } from '../../src/modes/defuseRules';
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
  it('pays like Counter-Strike 2, less the price of armour', () => {
    const paid = (r: Partial<Parameters<typeof roundPay>[0]>) =>
      roundPay({ won: false, how: 'elim', side: 't', alive: false, step: LOSS_START, ...r }).reduce((sum, p) => sum + p[1], 0);
    expect([paid({ won: true }), paid({ won: true, how: 'time', side: 'ct' })]).toEqual([2750, 2750]);
    expect([paid({ won: true, how: 'bomb' }), paid({ won: true, how: 'defuse', side: 'ct' })]).toEqual([3000, 3000]);
    let step = LOSS_START;
    expect([1, 2, 3, 4, 5].map(() => { const p = paid({ step }); step = nextStep(step, false); return p; })).toEqual([1400, 1900, 2400, 2900, 2900]);
    step = nextStep(step, true);
    expect(paid({ step })).toBe(2400); // a win takes one step back, not all of them
    expect(paid({ step: nextStep(LOSS_START, true) })).toBe(900);
    expect(paid({ how: 'defuse' })).toBe(2000); // planted, then defused
    expect([paid({ how: 'time', alive: true }), paid({ how: 'time' })]).toEqual([0, 1400]);
  });
  it('pays kills by weapon', () => {
    expect(['knife', 'shotgun', 'mag7', 'xm1014', 'mp9', 'smg', 'p90', 'rifle', 'pistol', 'he', 'sniper', 'zeus'].map(killMoney))
      .toEqual([1500, 900, 900, 600, 600, 600, 300, 300, 300, 300, 100, 100]);
  });
});

describe('auto-buy', () => {
  it('sells no armour', () => {
    expect(BUY_ITEMS.filter((x) => /vest|helmet|armou?r/i.test(x.id + x.name))).toEqual([]);
  });
  it('never spends more than you have', () => {
    expect(autoBuy(800, 't', () => false)).toEqual(['smoke', 'flash', 'he']);
    expect(autoBuy(4100, 'ct', () => false)).toEqual(['rifle', 'kit', 'smoke', 'flash', 'he']);
    expect(autoBuy(2200, 't', () => false)).toEqual(['smg', 'smoke', 'flash', 'he']);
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
