import { describe, expect, it } from 'vitest';
import { ATTACHMENTS, add, attachmentMods, fits, has } from '../../src/game/attachments';
import { difficulty } from '../../src/game/difficulty';

describe('attachments', () => {
  it('each changes a different stat', () => {
    const plain = attachmentMods(0);
    const changed = ATTACHMENTS.map((a) => {
      const m = attachmentMods(add(0, a.id));
      return Object.keys(m).filter((k) => m[k as keyof typeof m] !== plain[k as keyof typeof m]).join();
    });
    expect(new Set(changed).size).toBe(ATTACHMENTS.length);
  });
  it('stack and are remembered', () => {
    const mask = add(add(0, 'comp'), 'extmag');
    expect(has(mask, 'comp') && has(mask, 'extmag')).toBe(true);
    expect(has(mask, 'grip')).toBe(false);
  });
  it('do not go on the katana', () => {
    expect(ATTACHMENTS.some((a) => fits('katana', a))).toBe(false);
  });
});

describe('difficulty', () => {
  it('gets harder from easy to hard, and falls back to normal', () => {
    expect(difficulty('easy').hp).toBeLessThan(difficulty('normal').hp);
    expect(difficulty('hard').damage).toBeGreaterThan(difficulty('normal').damage);
    expect(difficulty('nonsense').id).toBe('normal');
  });
});
