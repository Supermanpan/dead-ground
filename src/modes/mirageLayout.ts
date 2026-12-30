/** Mirage: the map file supplied by the owner of the game, at full size. */
import DATA from './mirage.json';
import { meshLayout } from './meshLayout';

export const { SIZE, CELL, cellX, cellZ, SITES, siteAt, SPAWNS, YAW, FFA_SPAWNS, useFloors, floorAt, within, MAP_PAINT, wallRects } = meshLayout(DATA, 0.055, { t: Math.PI / 2, ct: -Math.PI / 2 }, [188, 164, 132]);
