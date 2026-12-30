import { beforeEach, describe, expect, it } from 'vitest';
import { actionFor, keyName, loadKeys, physicalKey, rebind, refusal, resetKeys, savedKeys, unbind, wheelTurn } from '../../src/input/keybinds';

describe('key bindings', () => {
  beforeEach(resetKeys);
  it('starts with the usual keys', () => {
    expect(actionFor('w')).toBe('w');
    expect(actionFor('escape')).toBe('escape');
    expect(savedKeys()).toBe('{}');
  });
  it('moves an action, and leaves its old key empty', () => {
    expect(rebind('c', 'alt')).toBeNull();
    expect(actionFor('alt')).toBe('c');
    expect(actionFor('c')).toBe('');
    expect(keyName('c')).toBe('Alt');
  });
  it('swaps when the key was taken, so nothing is ever without a key', () => {
    expect(rebind('c', 'x')).toBe('x');
    expect(actionFor('x')).toBe('c');
    expect(actionFor('c')).toBe('x');
  });
  it('has a second key for jumping, empty until you pick one', () => {
    expect(keyName('jump2')).toBe('None');
    rebind('jump2', 'wheeldown');
    expect(actionFor('wheeldown')).toBe(' ');
    expect(actionFor(' ')).toBe(' ');
    const text = savedKeys();
    resetKeys();
    loadKeys(text);
    expect(actionFor('wheeldown')).toBe(' ');
    expect(unbind('jump2')).toBe(true);
    expect(actionFor('wheeldown')).toBe('wheeldown');
    expect(unbind('w')).toBe(false);
  });
  it('remembers them, and ignores a damaged save', () => {
    rebind(' ', 'wheeldown');
    const text = savedKeys();
    resetKeys();
    loadKeys(text);
    expect(keyName(' ')).toBe('Wheel down');
    loadKeys('{"w":"s"}'); // two actions on one key
    expect(actionFor('w')).toBe('w');
    loadKeys('nonsense');
    expect(actionFor('w')).toBe('w');
  });
  it('gives an action that came later another key when its own is in use', () => {
    loadKeys('{"c":"g"}');
    expect(actionFor('g')).toBe('c');
    expect(actionFor('y')).toBe('g');
    resetKeys();
    expect(actionFor('g')).toBe('g');
  });
  it('knows a key with Shift held', () => {
    expect(physicalKey({ key: '!', code: 'Digit1' })).toBe('1');
    expect(physicalKey({ key: 'W', code: 'KeyW' })).toBe('w');
    expect(physicalKey({ key: '?', code: 'Slash' })).toBe('/');
  });
  it('reads the wheel while Shift is held', () => {
    expect(wheelTurn({ deltaX: 0, deltaY: -100 })).toBeLessThan(0);
    expect(wheelTurn({ deltaX: 100, deltaY: 0, shiftKey: true })).toBeGreaterThan(0);
    expect(wheelTurn({ deltaX: 100, deltaY: 0 })).toBe(0);
  });
  it('refuses keys the browser needs', () => {
    for (const key of ['meta', 'escape', 'f5']) expect(refusal(key)).not.toBeNull();
    expect(rebind('w', 'meta')).toBeNull();
    expect(actionFor('w')).toBe('w');
  });
});
