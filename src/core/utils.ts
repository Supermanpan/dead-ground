export const rand = (a: number, b: number): number => a + Math.random() * (b - a);
export const randi = (a: number, b: number): number => Math.floor(rand(a, b + 1));
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const choice = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)]!;

export const REDUCED: boolean = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

export function $(id: string): HTMLElement {
  // Every id passed here is in index.html.
  return document.getElementById(id)!;
}

export function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  const ss = Math.floor(s % 60);
  return `${m}:${ss < 10 ? '0' : ''}${ss}`;
}
