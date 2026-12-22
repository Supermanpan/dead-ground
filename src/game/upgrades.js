import { S } from "../core/state.js";
import { WEAPONS } from "./state.js";
import { gunMagMul } from "./economy";
import { showKillPop, updateWeaponUI } from "../ui/hud.js";
import { feedItem } from "./meta.js";

export var UPGRADES;

export function magSize(i){
  if (WEAPONS[i].melee) return Infinity;
  return Math.round(WEAPONS[i].mag*S.G.stats.magMul*gunMagMul(S.G.stats["gun"+i]));
}
export function refillMags(){ for (var i=0;i<WEAPONS.length;i++) S.G.ammo[i]=magSize(i); }
export function unlockWeapon(i){
  if (!S.G||S.G.unlocked[i]) return;
  S.G.unlocked[i]=true;
  S.G.ammo[i]=magSize(i);
  if (S.G.reserve[i]!==Infinity) S.G.reserve[i]=Math.max(S.G.reserve[i],WEAPONS[i].reserve);
  showKillPop("New weapon: "+WEAPONS[i].name+" — press "+(i+1));
  feedItem("Weapon unlocked: "+WEAPONS[i].name,"obj");
  updateWeaponUI();
}
export function nextUnlockedWeapon(dir){
  if (!S.G) return 0;
  var i=S.G.weapon;
  for (var n=0;n<WEAPONS.length;n++){
    i=(i+dir+WEAPONS.length)%WEAPONS.length;
    if (S.G.unlocked[i]) return i;
  }
  return S.G.weapon;
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initGameUpgrades() {

/* ============================== upgrades ============================== */
UPGRADES = [
  /* fire */
  {id:"fire", cat:"fire", icon:"🔥", name:"Incendiary Rounds", max:6, elemental:true,
   desc:"Hits ignite zombies: burn damage over 3s, stacking up to 3×. More levels = hotter fire.",
   apply:function(s){ s.fire++; }},
  {id:"wildfire", cat:"fire", icon:"🌋", name:"Wildfire", max:3, elemental:true, req:"fire",
   desc:"Burning zombies spread their fire to nearby zombies. Burning deaths explode in flame.",
   apply:function(s){ s.wildfire=(s.wildfire||0)+1; }},
  {id:"napalm", cat:"fire", icon:"☄️", name:"Napalm Core", max:3, elemental:true, req:"fire",
   desc:"Burns last 2s longer and burning zombies take +12% damage from everything.",
   apply:function(s){ s.napalm=(s.napalm||0)+1; }},
  /* storm */
  {id:"storm", cat:"storm", icon:"⚡", name:"Chain Lightning", max:6, elemental:true,
   desc:"Hits arc lightning to nearby zombies, briefly stunning them. More levels = more chains, more damage.",
   apply:function(s){ s.storm++; }},
  {id:"overcharge", cat:"storm", icon:"🌩️", name:"Overcharge", max:3, elemental:true, req:"storm",
   desc:"Chain lightning jumps 40% farther and stuns twice as long.",
   apply:function(s){ s.overcharge=(s.overcharge||0)+1; }},
  {id:"static", cat:"storm", icon:"🧲", name:"Static Field", max:3, elemental:true, req:"storm",
   desc:"Every 4 seconds, lightning strikes the 3 closest zombies around you.",
   apply:function(s){ s.staticField=(s.staticField||0)+1; }},
  /* frost */
  {id:"frost", cat:"frost", icon:"❄️", name:"Cryo Rounds", max:6, elemental:true,
   desc:"Hits chill zombies, slowing them. 5 chill stacks freeze a zombie solid.",
   apply:function(s){ s.frost++; }},
  {id:"shatter", cat:"frost", icon:"🧊", name:"Shatterpoint", max:3, elemental:true, req:"frost",
   desc:"Frozen zombies take +60% damage and shatter into damaging ice shards on death.",
   apply:function(s){ s.shatter=(s.shatter||0)+1; }},
  {id:"blizzard", cat:"frost", icon:"🌨️", name:"Blizzard Aura", max:3, elemental:true, req:"frost",
   desc:"A freezing aura slows every zombie near you, stronger each level.",
   apply:function(s){ s.blizzard=(s.blizzard||0)+1; }},
  /* acid */
  {id:"acid", cat:"acid", icon:"🧪", name:"Corrosive Rounds", max:6, elemental:true,
   desc:"Hits coat zombies in acid: damage over time and +8% damage taken per stack.",
   apply:function(s){ s.acid++; }},
  {id:"plague", cat:"acid", icon:"☣️", name:"Plague Vector", max:3, elemental:true, req:"acid",
   desc:"Corroded zombies melt into an acid pool on death that burns the horde.",
   apply:function(s){ s.plague=(s.plague||0)+1; }},
  /* void */
  {id:"void", cat:"void", icon:"🕳️", name:"Void Rounds", max:4, elemental:true,
   desc:"Hits have a chance to implode, dragging nearby zombies together and crushing them.",
   apply:function(s){ s.voidLv++; }},
  {id:"explosive", cat:"void", icon:"💥", name:"Explosive Rounds", max:4, elemental:true,
   desc:"Every hit detonates for splash damage around the target.",
   apply:function(s){ s.explosive++; }},
  /* tech: companions & deployables */
  {id:"turret", cat:"tech", icon:"🤖", name:"Sentry Turret", max:4,
   desc:"Deploy an auto-turret that tracks and shoots zombies (long range, bright tracers). Each level adds another turret. Press T to redeploy them at your feet — one left far behind redeploys to you on its own.",
   apply:function(s){ s.turretCount++; }},
  {id:"turretdmg", cat:"tech", icon:"🎯", name:"Turret Caliber", max:5, req:"turret",
   desc:"Turrets deal +50% damage.", apply:function(s){ s.turretDmgMul*=1.5; }},
  {id:"turretrate", cat:"tech", icon:"⚙️", name:"Turret Servos", max:5, req:"turret",
   desc:"Turrets fire 35% faster and track 18% farther.",
   apply:function(s){ s.turretRateMul*=1.35; s.turretRangeMul*=1.18; }},
  {id:"turretelem", cat:"tech", icon:"🌈", name:"Elemental Turret Rounds", max:1, req:"turret",
   desc:"Turret hits apply ALL your elemental upgrades — burns, chains, freeze, acid, void.",
   apply:function(s){ s.turretElem=1; }},
  {id:"drone", cat:"tech", icon:"🛸", name:"Combat Drone", max:3,
   desc:"A hovering drone follows you and auto-fires at nearby zombies. Each level adds another drone.",
   apply:function(s){ s.droneCount++; }},
  {id:"dronedmg", cat:"tech", icon:"🔫", name:"Drone Guns", max:5, req:"drone",
   desc:"Drones deal +55% damage and fire 25% faster.",
   apply:function(s){ s.droneDmgMul*=1.55; s.droneRateMul*=1.25; }},
  {id:"dronezap", cat:"tech", icon:"⚡", name:"Drone Tesla Coil", max:3, req:"drone",
   desc:"Drones periodically zap the horde with chain lightning. More levels = harder, faster zaps.",
   apply:function(s){ s.droneZap++; }},
  {id:"meddrone", cat:"tech", icon:"✚", name:"Med Drone", max:3,
   desc:"A medic drone hovers with you, patching you up over time. Stacks for faster healing.",
   apply:function(s){ s.medCount++; }},
  {id:"decoy", cat:"tech", icon:"👤", name:"Hologram Decoy", max:4,
   desc:"Press G to throw a hologram that draws the horde's aggro. More levels = tougher, longer-lasting, faster recharge.",
   apply:function(s){ s.decoyLv++; }},
  {id:"orbital", cat:"tech", icon:"🛰️", name:"Orbital Strike", max:4,
   desc:"Press F to call an orbital strike where you aim — massive area damage. More levels = bigger blast, faster recharge.",
   apply:function(s){ s.orbitalLv++; }},
  /* weapon */
  {id:"dmg", cat:"weapon", icon:"🎯", name:"Heavy Caliber", max:99,
   desc:"+22% bullet damage.", apply:function(s){ s.dmgMul*=1.22; }},
  {id:"rate", cat:"weapon", icon:"🔫", name:"Hair Trigger", max:8,
   desc:"+14% fire rate on all weapons.", apply:function(s){ s.rateMul*=1.14; }},
  {id:"mag", cat:"weapon", icon:"🗃️", name:"Extended Mags", max:5,
   desc:"+40% magazine size, refilled instantly.", apply:function(s){ s.magMul*=1.4; refillMags(); }},
  {id:"reload", cat:"weapon", icon:"⏱️", name:"Fast Hands", max:5,
   desc:"Reload 25% faster.", apply:function(s){ s.reloadMul*=0.75; }},
  {id:"pierce", cat:"weapon", icon:"🏹", name:"AP Rounds", max:4,
   desc:"Bullets pierce through +1 zombie.", apply:function(s){ s.pierce++; }},
  {id:"crit", cat:"weapon", icon:"☠️", name:"Deadeye", max:6,
   desc:"+10% crit chance (2.5× damage) and headshots hit harder.",
   apply:function(s){ s.crit+=0.10; s.headMul+=0.25; }},
  /* weapon unlocks */
  {id:"unlock_smg", cat:"weapon", icon:"🔫", name:"Unlock: MP5 SMG", max:1, weaponIdx:3, rarity:"rare",
   desc:"New weapon [4]: blistering fire rate, huge mag, laser-accurate on the move. Shreds close-range swarms.",
   apply:function(s){ unlockWeapon(3); }},
  {id:"unlock_sniper", cat:"weapon", icon:"🎯", name:"Unlock: AWP Sniper", max:1, weaponIdx:4, rarity:"epic",
   desc:"New weapon [5]: one shot, one kill — 240 damage, pierces through the whole line, 17° scope on ADS.",
   apply:function(s){ unlockWeapon(4); }},
  {id:"unlock_lmg", cat:"weapon", icon:"🧱", name:"Unlock: M249 LMG", max:1, weaponIdx:5, rarity:"rare",
   desc:"New weapon [6]: 100-round belt of sustained fire. You are the wall now.",
   apply:function(s){ unlockWeapon(5); }},
  {id:"unlock_launcher", cat:"weapon", icon:"💣", name:"Unlock: M79 Launcher", max:1, weaponIdx:6, rarity:"epic",
   desc:"New weapon [7]: lobbed grenades that delete clusters. Mind the blast radius.",
   apply:function(s){ unlockWeapon(6); }},
  {id:"unlock_katana", cat:"weapon", icon:"🗡️", name:"Unlock: Katana", max:1, weaponIdx:7, rarity:"epic",
   desc:"New weapon [8]: silent, infinite, 95-damage arcs that cleave everything in front of you. Sprint in, carve out.",
   apply:function(s){ unlockWeapon(7); }},
  /* weapon mods */
  {id:"laser", cat:"weapon", icon:"🔴", name:"Laser Sight", max:1, rarity:"rare",
   desc:"Visible laser beam from your muzzle and 45% tighter spread on every gun.",
   apply:function(s){ s.laser=1; }},
  {id:"akimbo", cat:"weapon", icon:"🔫", name:"Akimbo Pistols", max:1, rarity:"epic",
   desc:"Second USP in your off-hand: pistol fires both barrels at once, +40% pistol fire rate.",
   apply:function(s){ s.akimbo=1; }},
  {id:"exptips", cat:"weapon", icon:"🧨", name:"Explosive Tips", max:3, rarity:"rare",
   desc:"Every bullet detonates on impact for splash damage. Stacks for bigger booms.",
   apply:function(s){ s.explosiveTips++; }},
  /* survival */
  {id:"hp", cat:"survival", icon:"❤️", name:"Combat Stim", max:99,
   desc:"+30 max health and heal 50 now.",
   apply:function(s){ S.player.maxhp+=30; S.player.hp=Math.min(S.player.maxhp,S.player.hp+50); }},
  {id:"armor", cat:"survival", icon:"🛡️", name:"Kevlar Vest", max:6,
   desc:"+35 armor. Armor absorbs half of all damage until it breaks.",
   apply:function(s){ S.player.armor+=35; }},
  {id:"regen", cat:"survival", icon:"🌿", name:"Field Medic", max:6,
   desc:"Regenerate +0.9 health per second.", apply:function(s){ s.regen+=0.9; }},
  {id:"speed", cat:"survival", icon:"👟", name:"Lightweight Boots", max:5,
   desc:"+10% move speed.", apply:function(s){ s.speedMul*=1.10; }},
  {id:"vamp", cat:"survival", icon:"🩸", name:"Bloodlust", max:5,
   desc:"Kills restore health. More levels, more blood.",
   apply:function(s){ s.lifesteal+=1.6; }},
  {id:"adrenaline", cat:"survival", icon:"💉", name:"Adrenaline", max:4,
   desc:"Kills grant a burst of move speed and fire rate.",
   apply:function(s){ s.adrenaline++; }},
  {id:"thorns", cat:"survival", icon:"🌵", name:"Spiked Armor", max:4,
   desc:"Zombies that hit you take heavy damage back.",
   apply:function(s){ s.thorns+=14; }}
];
}
