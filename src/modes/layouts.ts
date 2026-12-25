/** Which floor plan the current match is played on. */
import * as inferno from './infernoLayout';
import * as duneside from './dunesideLayout';
import * as temple from './templeLayout';

/** `classic` is Cinder Village, which only Bomb Defusal has. */
export type MapId = 'classic' | 'duneside' | 'temple';

/** The maps both match modes offer. */
const SHARED = { duneside, temple } as const;
type SharedId = keyof typeof SHARED;
const NAMES = { classic: 'Cinder Village', duneside: 'Duneside', temple: 'Jungle Temple' } as const;

const isShared = (id: unknown): id is SharedId => typeof id === 'string' && Object.hasOwn(SHARED, id);
/** Turns anything (a saved choice, a message, a map that is gone) into a map this mode has. */
export const mapId = (id: unknown, mode?: string): MapId => (isShared(id) ? id : mode === 'ffa' ? 'duneside' : 'classic');
export const mapName = (mode: string, id: unknown): string => NAMES[mapId(id, mode)];

export function defuseLayout(id: unknown) {
  return isShared(id) ? SHARED[id] : { ...inferno, YAW: { t: -Math.PI / 2, ct: Math.PI / 2 } };
}
/** Where armour lies in Free-for-all: contested ground, away from the spawn points. Plan squares. */
const ARMOR = {
  duneside: [[813, 172], [214, 128], [480, 470], [905, 420], [250, 470]],
  temple: [[18, 40], [56, 30], [37, 24], [50, 58]],
} as const;
export const armorSpots = (id: unknown): ReadonlyArray<{ x: number; z: number }> => {
  const map = isShared(id) ? id : 'duneside';
  return map === 'temple' ? ARMOR.temple.map(([x, z]) => ({ x: temple.wx(x), z: temple.wz(z) }))
    : ARMOR.duneside.map(([c, r]) => ({ x: duneside.cellX(c), z: duneside.cellZ(r) }));
};
export const ffaSpawns = (id: unknown) => SHARED[isShared(id) ? id : 'duneside'].FFA_SPAWNS;

/** Ground height at a spawn point. Cinder Village is flat. */
export const spawnHeight = (id: unknown, x: number, z: number): number => (isShared(id) ? SHARED[id].floorAt(x, z) : 0);

export function layoutFor(mode: string, id: unknown) {
  const map = mapId(id, mode);
  return map === 'classic' ? inferno : SHARED[map];
}
