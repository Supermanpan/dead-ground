/** How a run ramps up. Pure numbers: `scale` grows them for bigger squads. */

/** Zombies a wave sends in total. */
export const waveSize = (wave: number, scale = 1): number =>
  Math.round(Math.min(180, 14 + 6 * (wave - 1) + 0.5 * (wave - 1) ** 2) * scale);

/** Most that may be alive at once. */
export const aliveCap = (wave: number, scale = 1, max = 100): number =>
  Math.round(Math.min(max, 9 + 3 * wave) * scale);

/** Seconds between arrivals. `progress` (0 to 1) makes a wave speed up as it goes. */
export const spawnInterval = (wave: number, progress: number, scale = 1): number =>
  (Math.max(0.4, 1.7 - 0.13 * (wave - 1)) * (1.3 - 0.6 * Math.min(1, Math.max(0, progress)))) / scale;

/** Zombies arriving together. */
export const batchSize = (wave: number): number => Math.min(4, 1 + Math.floor((wave - 1) / 3));

/** A wave that drags on is followed by the next one anyway. */
export const waveTimeLimit = (wave: number): number => 60 + wave * 5;
export const BREATHER = 5;
