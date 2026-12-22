import * as THREE from "three";
import { S } from "../core/state.js";
import { scene } from "../render/renderer.js";
import { barrels } from "../world/props.js";
import { resetInteractables } from "../world/zones.js";
import { decals } from "../render/particles.js";
import { magSize } from "./upgrades.js";
import { clearCompanions, syncCompanions } from "../entities/companions.js";
import { clearCoins } from "./coins.js";
import { clearBarricades } from "../world/barricades.js";
import { nextWave } from "./spawning.js";
import { updateBuffBar, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { applyMetaToRun } from "./meta.js";
import { clearExpansionFx } from "../ui/minimap.js";
import { NET } from "../net/common.js";
import { netClearGuestWorld } from "../net/sync.js";

export var WEAPONS;

export function freshStats(){
  return {
    dmgMul:1, rateMul:1, magMul:1, reloadMul:1, speedMul:1, regen:0,
    crit:0.05, headMul:2.2, pierce:0, lifesteal:0, explosive:0,
    fire:0, storm:0, frost:0, acid:0, voidLv:0,
    adrenaline:0, thorns:0, magnet:7,
    turretCount:0, turretDmgMul:1, turretRateMul:1, turretRangeMul:1, turretElem:0,
    droneCount:0, droneDmgMul:1, droneRateMul:1, droneZap:0,
    decoyLv:0, orbitalLv:0, medCount:0,
    laser:0, akimbo:0, explosiveTips:0, elemMul:1, xpMul:1,
    evoPlasma:0, evoBlackIce:0, evoNapalmGas:0, evoNetwork:0,
    gun0:0, gun1:0, gun2:0, gun3:0, gun4:0, gun5:0, gun6:0, gun7:0
  };
}
export function newGame(){
  /* clear old zombies */
  if (S.G) S.G.zombies.forEach(function(z){ scene.remove(z.mesh.group); });
  clearCompanions();
  resetInteractables();
  S.G={
    t:0, wave:0, waveT:0, spawnT:1.2, kills:0, shots:0, hits:0,
    level:1, xp:0, xpNext:6, pendingLevels:0,
    stats:freshStats(), buffLv:{}, banished:{},
    zombies:[], orbs:[], pickups:[],
    weapon:0, prevWeapon:2,
    ammo:WEAPONS.map(function(w){ return w.mag; }),
    reserve:WEAPONS.map(function(w){ return w.reserve; }),
    unlocked:[true,true,true,false,false,false,false,false],
    fireT:0, reloadT:0, switchT:0, ads:0, adsHeld:false,
    recoil:0, recoilIdx:0, sinceShot:9, punchYaw:0, punchPitch:0, spreadBloom:0, shake:0, over:false, started:true,
    adrenalineT:0, groanT:2, decoyCd:0, orbitalCd:0, overdriveT:0,
    generatorOn:false, zone:"", staticT:0,
    coresRun:0, coresBanked:false, boss:null, objective:null,
    pendingLegendary:false, legendaryDraft:false,
    rerolls:0, banishes:0, sprinting:false, jumpHeld:false, meleeT:0,
    weather:"clear", weatherT:55, musicT:0, musicStep:0,
    blackout:false, objIndex:0, companionKills:0,
    coins:0, shopBought:{}, barricadeStock:0
  };
  clearCoins();
  clearBarricades();
  S.shopOpen=false;
  S.player.pos.set(0,0,16); S.player.vel.set(0,0,0); S.player.vy=0;
  S.player.yaw=0; S.player.pitch=0; S.player.hp=100; S.player.maxhp=100; S.player.armor=0;
  S.player.hurtT=0;
  applyMetaToRun();
  S.player.hp=S.player.maxhp;
  S.G.ammo=WEAPONS.map(function(w,i){ return magSize(i); });
  clearExpansionFx();
  barrels.forEach(function(b){ b.dead=false; b.hp=22; b.group.visible=true; });
  decals.forEach(function(d){ d.mesh.visible=false; });
  if (NET.mode==="guest"){
    S.G.wave=NET.joinWave||1;
    netClearGuestWorld();
  } else {
    nextWave(true);
  }
  syncCompanions();
  updateWeaponUI(); updateHUD(); updateBuffBar();
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initGameState() {

/* ============================== game state ============================== */
S.perfNow = 0;
S.player = {
  pos:new THREE.Vector3(0,0,16), vel:new THREE.Vector3(), vy:0,
  yaw:0, pitch:0, hp:100, maxhp:100, armor:0, grounded:true,
  eyeH:1.62, bobT:0, landDip:0, hurtT:0, stepT:0, radius:0.42
};
WEAPONS = [
  {id:"rifle", name:"AK-47", slot:"Rifle", dmg:23, rate:9, auto:true, pellets:1,
   mag:30, reserve:240, reload:1.9, spread:0.003, moveSpread:0.09, airSpread:0.13, kick:0.011,
   falloff:55, sfx:"rifle", scope:true, adsFov:34},
  {id:"shotgun", name:"M870", slot:"Shotgun", dmg:12, rate:1.05, auto:false, pellets:8,
   mag:6, reserve:54, reload:2.7, spread:0.052, moveSpread:0.03, airSpread:0.04, kick:0.05,
   falloff:17, sfx:"shotgun", scope:false, adsFov:58},
  {id:"pistol", name:"USP-S", slot:"Pistol", dmg:23, rate:5.2, auto:false, pellets:1,
   mag:15, reserve:Infinity, reload:1.25, spread:0.004, moveSpread:0.04, airSpread:0.09, kick:0.008,
   falloff:42, sfx:"pistol", scope:false, adsFov:60},
  {id:"smg", name:"MP5", slot:"SMG", dmg:13, rate:13, auto:true, pellets:1,
   mag:40, reserve:320, reload:1.6, spread:0.012, moveSpread:0.025, airSpread:0.05, kick:0.006,
   falloff:34, sfx:"smg", scope:false, adsFov:56},
  {id:"sniper", name:"AWP", slot:"Sniper", dmg:240, rate:0.62, auto:false, pellets:1,
   mag:5, reserve:40, reload:3.0, spread:0.001, moveSpread:0.12, airSpread:0.2, hipSpread:0.07, kick:0.075,
   falloff:140, sfx:"sniper", scope:true, adsFov:17, pierce:4},
  {id:"lmg", name:"M249", slot:"LMG", dmg:17, rate:10.5, auto:true, pellets:1,
   mag:100, reserve:400, reload:4.2, spread:0.008, moveSpread:0.1, airSpread:0.14, kick:0.013,
   falloff:48, sfx:"lmg", scope:false, adsFov:58},
  {id:"launcher", name:"M79", slot:"Launcher", dmg:150, rate:0.85, auto:false, pellets:1,
   mag:4, reserve:32, reload:2.6, spread:0.004, moveSpread:0.03, airSpread:0.05, kick:0.06,
   falloff:80, sfx:"launcher", scope:false, adsFov:58, grenade:true},
  {id:"katana", name:"KATANA", slot:"Katana", dmg:95, rate:2.4, auto:true, pellets:1,
   mag:Infinity, reserve:Infinity, reload:0, spread:0, moveSpread:0, airSpread:0, kick:0.02,
   falloff:3, sfx:"katana", scope:false, adsFov:70, melee:true}
];
S.G = null;
}
