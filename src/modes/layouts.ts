/** Which floor plan the current match is played on. */
import * as inferno from './infernoLayout';
import * as duneside from './dunesideLayout';
import * as dust2 from './dust2Layout';
import * as mirage from './mirageLayout';
import * as temple from './templeLayout';

/** `classic` is a mode's first map: the ruined city for zombies, Cinder Village for Bomb Defusal. `ashgrove` is only for zombies. */
export type MapId = 'classic' | 'dust2' | 'mirage' | 'duneside' | 'temple' | 'ashgrove';

/** The maps both match modes offer. */
const SHARED = { dust2, mirage, duneside, temple } as const;
type SharedId = keyof typeof SHARED;
const NAMES = { classic: 'Cinder Village', dust2: 'Dust 2', mirage: 'Mirage', duneside: 'Duneside', temple: 'Jungle Temple', ashgrove: 'Ashgrove' } as const;

const isShared = (id: unknown): id is SharedId => typeof id === 'string' && Object.hasOwn(SHARED, id);
/** Turns anything (a saved choice, a message, a map that is gone) into a map this mode has. */
export const mapId = (id: unknown, mode?: string): MapId => {
  if (id === 'ashgrove' && (!mode || mode === 'zombies')) return id;
  if (isShared(id) && mode !== 'zombies') return id;
  return mode === 'ffa' ? 'duneside' : 'classic';
};
export const mapName = (mode: string, id: unknown): string => {
  const map = mapId(id, mode);
  return map === 'classic' && mode === 'zombies' ? 'Ruined City' : NAMES[map];
};

export function defuseLayout(id: unknown) {
  return isShared(id) ? SHARED[id] : { ...inferno, YAW: { t: -Math.PI / 2, ct: Math.PI / 2 } };
}
export const ffaSpawns = (id: unknown) => SHARED[isShared(id) ? id : 'duneside'].FFA_SPAWNS;

/** Ground height at a spawn point. Cinder Village is flat. */
export const spawnHeight = (id: unknown, x: number, z: number): number => (isShared(id) ? SHARED[id].floorAt(x, z) : 0);

export function layoutFor(mode: string, id: unknown) {
  const map = mapId(id, mode);
  return map === 'classic' || map === 'ashgrove' ? inferno : SHARED[map];
}
