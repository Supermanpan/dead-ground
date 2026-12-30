/** The two characters of Free For All, and who gets which. */
export const LOOKS = ['soldier', 'terrorist'] as const;

/** A fresh draw for a match; never 0, which stands for "not told yet". */
export const drawLooks = (): number => 1 + Math.floor(Math.random() * 0x7ffffffe);

/** The character of one player under one draw: a coin toss that falls the same way on every screen. */
export function lookOf(id: string, draw: number): (typeof LOOKS)[number] {
  let h = 0x811c9dc5 ^ draw;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return LOOKS[((h ^ (h >>> 15)) >>> 0) % LOOKS.length]!;
}
