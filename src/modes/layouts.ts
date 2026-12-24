/** Which floor plan the current match is played on. */
import * as dust from './dustLayout';
import * as inferno from './infernoLayout';
import * as sandgate from './sandgateLayout';
import * as duneside from './dunesideLayout';

export type MapId = 'classic' | 'sandgate' | 'duneside';

/** The maps that both match modes offer besides their original one. */
const EXTRA = { sandgate, duneside } as const;
const NAMES = { sandgate: 'Sandgate', duneside: 'Duneside' } as const;

export const mapId = (id: unknown): MapId => (id === 'sandgate' || id === 'duneside' ? id : 'classic');

export function mapName(mode: string, id: unknown): string {
  const map = mapId(id);
  if (map !== 'classic') return NAMES[map];
  return mode === 'defuse' ? 'Cinder Village' : 'Dustbowl';
}

export function defuseLayout(id: unknown) {
  const map = mapId(id);
  return map === 'classic' ? { ...inferno, YAW: { t: -Math.PI / 2, ct: Math.PI / 2 } } : EXTRA[map];
}

export function ffaSpawns(id: unknown) {
  const map = mapId(id);
  return map === 'classic' ? dust.SPAWNS : EXTRA[map].FFA_SPAWNS;
}

/** Ground height at a spawn point. Only Duneside has hills. */
export const spawnHeight = (id: unknown, x: number, z: number): number =>
  mapId(id) === 'duneside' ? duneside.floorAt(x, z) : 0;

export function layoutFor(mode: string, id: unknown) {
  const map = mapId(id);
  return map !== 'classic' ? EXTRA[map] : mode === 'defuse' ? inferno : dust;
}
