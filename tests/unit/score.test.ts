import { describe, expect, it } from 'vitest';
import { assistsFor, headshotShare, mostValuable, roundMarks } from '../../src/modes/scoreRules';

describe('scoreboard', () => {
  it('gives an assist for real damage only, never to the killer or the victim', () => {
    expect(assistsFor({ a: 90, b: 55, c: 12, v: 60 }, 'a', 'v')).toEqual(['b']);
  });
  it('picks the bomb player first, then kills, then damage', () => {
    const won = [{ id: 'a', kills: 2, damage: 150 }, { id: 'b', kills: 2, damage: 230 }, { id: 'c', kills: 0, damage: 0 }];
    expect(mostValuable(won, 'c')).toBe('c');
    expect(mostValuable(won, 'enemy')).toBe('b');
    expect(mostValuable([{ id: 'c', kills: 0, damage: 0 }])).toBeNull();
  });
  it('keeps the first half with the team that won it after the sides change', () => {
    const past = ['ct:elim', 't:bomb', 'ct:defuse', 'ct:time', 't:elim', 't:elim', 'ct:elim', 'ct:elim'];
    expect(roundMarks(past.slice(0, 7), 7)[0]).toMatchObject({ row: 'ct', side: 'ct' });
    const now = roundMarks(past, 9);
    expect(now[0]).toMatchObject({ row: 't', side: 'ct', how: 'elim' });
    expect(now[1]).toMatchObject({ row: 'ct', side: 't', how: 'bomb' });
    expect(now[7]).toMatchObject({ row: 'ct', side: 'ct' });
  });
  it('works out the headshot share', () => {
    expect([headshotShare(0, 0), headshotShare(1, 3)]).toEqual([0, 33]);
  });
});
