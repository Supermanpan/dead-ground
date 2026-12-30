/** Dust 2: the map file supplied by the owner of the game, at full size. */
import DATA from './dust2.json';
import { meshLayout } from './meshLayout';

export const { SIZE, CELL, cellX, cellZ, SITES, siteAt, SPAWNS, YAW, FFA_SPAWNS, useFloors, floorAt, within, MAP_PAINT, wallRects } = meshLayout(DATA, 3.6475 * 0.0254, { t: -Math.PI / 2, ct: Math.PI / 2 }, [196, 168, 114]);
