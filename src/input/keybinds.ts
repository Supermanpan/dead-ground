/**
 * Key bindings. Every action goes by the key it has out of the box ("w", "mouse0", " "): that name is what
 * the rest of the game asks for. Only this file knows which key, mouse button or wheel turn really stands behind it.
 */
export interface Action {
  id: string;
  name: string;
}
export const ACTION_GROUPS: ReadonlyArray<{ title: string; actions: readonly Action[] }> = [
  { title: 'Movement', actions: [
    { id: 'w', name: 'Forward' }, { id: 's', name: 'Back' }, { id: 'a', name: 'Left' }, { id: 'd', name: 'Right' },
    { id: ' ', name: 'Jump' }, { id: 'jump2', name: 'Jump (second key)' }, { id: 'c', name: 'Crouch and slide' }, { id: 'shift', name: 'Sprint' },
  ] },
  { title: 'Combat', actions: [
    { id: 'mouse0', name: 'Shoot' }, { id: 'mouse2', name: 'Aim' }, { id: 'r', name: 'Reload' },
    { id: 'q', name: 'Last weapon' }, { id: 'g', name: 'Drop gun · defusal, zombies' }, { id: 'z', name: 'Next grenade kind' }, { id: 'e', name: 'Use, revive, plant, defuse' },
  ] },
  { title: 'Weapon slots', actions: [
    { id: '1', name: 'Slot 1 · main gun' }, { id: '2', name: 'Slot 2 · pistol' }, { id: '3', name: 'Slot 3 · knife' },
    { id: '4', name: 'Slot 4 · grenades' }, { id: '5', name: 'Slot 5 · zombies' }, { id: '6', name: 'Slot 6 · zombies' },
    { id: '7', name: 'Slot 7 · zombies' }, { id: '8', name: 'Slot 8 · zombies' }, { id: '9', name: 'Slot 9 · zombies' },
  ] },
  { title: 'Zombie Survival', actions: [
    { id: 'v', name: 'Build barricade' }, { id: 't', name: 'Move turrets to you' }, { id: 'x', name: 'Decoy' }, { id: 'f', name: 'Orbital strike' },
    { id: 'h', name: 'Call: help' }, { id: 'j', name: 'Call: on me' }, { id: 'k', name: 'Call: ammo' }, { id: 'l', name: 'Call: boss' },
  ] },
  { title: 'Menus and chat', actions: [
    { id: 'b', name: 'Buy menu' }, { id: 'tab', name: 'Stats screen' }, { id: 'enter', name: 'Chat' }, { id: 'u', name: 'Team chat' },
    { id: 'p', name: 'Pause' }, { id: 'm', name: 'Mute' },
  ] },
];
const IDS = ACTION_GROUPS.flatMap((g) => g.actions.map((a) => a.id));
/** Actions that are a second way to do another one. They start without a key. */
const SECOND: Record<string, string> = { jump2: ' ' };
const STORE = 'dg_keys';
const LATER = ['g'];
const SPARE = ['y', 'i', 'o', 'n', ',', '.', ';'];

/* Keys whose character changes with Shift go by their place on the keyboard. */
const BY_CODE: Record<string, string> = {
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', IntlBackslash: 'iso', Semicolon: ';',
  Quote: "'", Backquote: '`', Comma: ',', Period: '.', Slash: '/', Space: ' ',
};
export function physicalKey(e: { key: string; code?: string }): string {
  const code = e.code ?? '', key = e.key.toLowerCase();
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (key.length === 1 && /\p{L}/u.test(key)) return key;
  return BY_CODE[code] ?? key;
}

/** Which way the wheel went. With Shift down, as in a sprint, browsers report the turn as sideways. */
export function wheelTurn(e: { deltaX: number; deltaY: number; shiftKey?: boolean }): number {
  return e.deltaY || (e.shiftKey ? e.deltaX : 0);
}

/** Why a key cannot be used, or null. */
export function refusal(key: string): string | null {
  if (key === 'meta' || key === 'os') return 'That key makes browser shortcuts: with W it would close the tab.';
  if (['escape', 'f5', 'f11', 'f12', 'capslock', 'contextmenu', 'altgraph', 'dead', 'process', 'unidentified', ''].includes(key))
    return 'That key is taken by the browser. Pick another one.';
  return null;
}

let bound: Record<string, string> = {}; // action -> key
let action: Record<string, string> = {}; // key -> action
function index(): void {
  action = {};
  for (const id of IDS) if (bound[id]) action[bound[id]!] = id;
}
function defaults(): void {
  bound = Object.fromEntries(IDS.map((id) => [id, id in SECOND ? '' : id]));
  index();
}
export function loadKeys(text: string | null): void {
  defaults();
  let saved: unknown;
  try { saved = JSON.parse(text ?? '{}'); } catch { return; }
  if (!saved || typeof saved !== 'object') return;
  const next = { ...bound };
  for (const [id, key] of Object.entries(saved)) if (IDS.includes(id) && typeof key === 'string' && (key === '' || !refusal(key))) next[id] = key;
  for (const id of LATER) { // came after people had saved their keys: never at the cost of one of those
    if (!(id in saved) && Object.entries(saved).some(([other, key]) => other !== id && key === next[id])) next[id] = SPARE.find((k) => !Object.values(next).includes(k)) ?? '';
  }
  const used = Object.values(next).filter(Boolean);
  if (new Set(used).size !== used.length) return; // two actions on one key: not something we saved
  bound = next;
  index();
}
/** Only what differs from the defaults. */
export function savedKeys(): string {
  return JSON.stringify(Object.fromEntries(IDS.filter((id) => bound[id] !== (id in SECOND ? '' : id)).map((id) => [id, bound[id]])));
}
function save(): void {
  try { localStorage.setItem(STORE, savedKeys()); } catch { /* private mode */ }
}
export function initKeys(): void {
  let text: string | null = null;
  try { text = localStorage.getItem(STORE); } catch { /* private mode */ }
  loadKeys(text);
}
defaults();

/** What a pressed key does: an action, '' for a key that has lost its own, or the key itself (arrows, Esc). */
export function actionFor(key: string): string {
  const id = action[key];
  if (id) return SECOND[id] ?? id;
  return IDS.includes(key) ? '' : key;
}
export const isBound = (key: string): boolean => key in action;
/** Gives an action a new key. Whatever had that key gets the old one in return, if there was one; its id is the answer. */
export function rebind(id: string, key: string): string | null {
  if (refusal(key) || bound[id] === undefined) return null;
  const other = action[key] ?? null, old = bound[id]!;
  if (other === id) return null;
  bound[id] = key;
  if (other) bound[other] = old;
  index();
  save();
  return other;
}
/** Takes the key off an action that can do without one. */
export function unbind(id: string): boolean {
  if (!(id in SECOND)) return false;
  bound[id] = '';
  index();
  save();
  return true;
}
export function resetKeys(): void {
  defaults();
  save();
}

const NAMES: Record<string, string> = {
  ' ': 'Space', mouse0: 'Left click', mouse1: 'Middle click', mouse2: 'Right click', mouse3: 'Mouse 4', mouse4: 'Mouse 5',
  wheelup: 'Wheel up', wheeldown: 'Wheel down', arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→',
  pageup: 'Page up', pagedown: 'Page down', iso: 'ISO key', control: 'Ctrl',
};
/** What to call the key an action is on. Safe to put in HTML. */
export function keyName(id: string): string {
  const key = bound[id] ?? id;
  if (!key) return 'None';
  return (NAMES[key] ?? key.charAt(0).toUpperCase() + key.slice(1)).replace(/[<>&"]/g, '?');
}
export const actionName = (id: string): string =>
  ACTION_GROUPS.flatMap((g) => g.actions).find((a) => a.id === id)?.name ?? id;
