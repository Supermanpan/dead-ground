/** Which floor plan the current match is played on. */
import * as dust from './dustLayout';
import * as inferno from './infernoLayout';
import * as sandgate from './sandgateLayout';

export type MapId = 'classic' | 'sandgate';

export const mapId = (id: unknown): MapId => (id === 'sandgate' ? 'sandgate' : 'classic');

export function mapName(mode: string, id: unknown): string {
  if (mapId(id) === 'sandgate') return 'Sandgate';
  return mode === 'defuse' ? 'Cinder Village' : 'Dustbowl';
}

export const defuseLayout = (id: unknown) =>
  mapId(id) === 'sandgate' ? sandgate : { ...inferno, YAW: { t: -Math.PI / 2, ct: Math.PI / 2 } };

export const ffaSpawns = (id: unknown) => (mapId(id) === 'sandgate' ? sandgate.FFA_SPAWNS : dust.SPAWNS);

export const layoutFor = (mode: string, id: unknown) =>
  mapId(id) === 'sandgate' ? sandgate : mode === 'defuse' ? inferno : dust;
