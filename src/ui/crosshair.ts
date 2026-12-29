/** How the crosshair looks. Lengths are in pixels. */
export interface Crosshair {
  color: string;
  length: number;
  width: number;
  gap: number;
  opacity: number;
  dot: number;
  outline: number;
  circle: number;
  top: boolean;
  moves: boolean;
}
export const CLASSIC: Crosshair = { color: '#7dff5e', length: 9, width: 2, gap: 5, opacity: 100, dot: 2, outline: 1, circle: 0, top: true, moves: true };
export const PRESETS: ReadonlyArray<{ name: string; look: Partial<Crosshair> }> = [
  { name: 'Classic', look: {} },
  { name: 'Small', look: { length: 4, gap: 2, dot: 0, moves: false } },
  { name: 'Dot', look: { length: 0, dot: 5, moves: false } },
  { name: 'T-shape', look: { length: 7, gap: 3, dot: 0, top: false, moves: false } },
  { name: 'Circle', look: { length: 0, dot: 3, circle: 12, moves: false } },
];
export const SLIDERS: ReadonlyArray<{ key: 'length' | 'width' | 'gap' | 'dot' | 'circle' | 'outline' | 'opacity'; name: string; min: number; max: number; unit: string }> = [
  { key: 'length', name: 'Line length', min: 0, max: 30, unit: '' },
  { key: 'width', name: 'Line thickness', min: 1, max: 8, unit: '' },
  { key: 'gap', name: 'Gap in the middle', min: 0, max: 25, unit: '' },
  { key: 'dot', name: 'Center dot', min: 0, max: 10, unit: '' },
  { key: 'circle', name: 'Circle', min: 0, max: 40, unit: '' },
  { key: 'outline', name: 'Black outline', min: 0, max: 3, unit: '' },
  { key: 'opacity', name: 'Opacity', min: 20, max: 100, unit: '%' },
];
export const COLORS = ['#7dff5e', '#ffffff', '#00ffff', '#ff3b30', '#ffe600', '#ff4dff'];

/** Makes a usable crosshair of anything that was saved. */
export function clean(saved: unknown): Crosshair {
  const from = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
  const out: Crosshair = { ...CLASSIC };
  if (typeof from.color === 'string' && /^#[0-9a-f]{6}$/i.test(from.color)) out.color = from.color.toLowerCase();
  for (const s of SLIDERS) {
    const v = from[s.key];
    if (typeof v === 'number' && Number.isFinite(v)) out[s.key] = Math.min(s.max, Math.max(s.min, Math.round(v)));
  }
  if (typeof from.top === 'boolean') out.top = from.top;
  if (typeof from.moves === 'boolean') out.moves = from.moves;
  if (!out.length && !out.dot && !out.circle) out.dot = CLASSIC.dot; // never nothing at all
  return out;
}

/** A short text to give to a friend, such as DG-7dff5e-9-2-5-2-0-1-100-1-1. */
export function toCode(c: Crosshair): string {
  return ['DG', c.color.slice(1), ...SLIDERS.map((s) => c[s.key]), +c.top, +c.moves].join('-');
}
export function fromCode(text: string): Crosshair | null {
  const p = text.trim().split('-');
  if (p.length !== SLIDERS.length + 4 || p[0]!.toUpperCase() !== 'DG' || !/^[0-9a-f]{6}$/i.test(p[1]!) || !p.slice(2).every((n) => /^\d{1,3}$/.test(n))) return null;
  const c: Record<string, unknown> = { color: '#' + p[1], top: p[SLIDERS.length + 2] === '1', moves: p[SLIDERS.length + 3] === '1' };
  SLIDERS.forEach((s, i) => { c[s.key] = Number(p[i + 2]); });
  return clean(c);
}

/** How far the lines stand from the middle, for a shot that may stray by `spread` radians. */
export function reach(c: Crosshair, spread: number): number {
  return c.gap + (c.moves ? Math.min(59, Math.max(0, spread * 1050)) : 0);
}
