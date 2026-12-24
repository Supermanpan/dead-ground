/**
 * Values that more than one module reassigns. ES module imports are read-only,
 * so these live on one shared object instead of on the old global scope.
 */
export const S = {
  muted: undefined,
  mouseSens: undefined,
  perfNow: undefined,
  player: undefined,
  G: undefined,
  mouseDown: undefined,
  mouseClicked: undefined,
  rmbHeld: undefined,
  paused: undefined,
  leveling: undefined,
  inMenu: undefined,
  touchAds: undefined,
  swayX: undefined,
  swayY: undefined,
  tempGlows: undefined,
  acidPools: undefined,
  turrets: undefined,
  drones: undefined,
  medDrones: undefined,
  lastCompanionPop: undefined,
  hitmarkT: undefined,
  killpopT: undefined,
  baseFov: undefined,
  grenades: undefined,
  slamRing: undefined,
  objectiveProp: undefined,
  shopOpen: false,
  buyOpen: false,
};

/** Player-versus-player modes share health and hit rules and have no zombies. */
export function isPvp(){ return S.gameMode==="ffa"||S.gameMode==="defuse"; }
