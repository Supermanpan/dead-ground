import * as THREE from "three";
import { S } from "../core/state.js";
import { $, choice, fmtTime, rand } from "../core/utils";
import { audio } from "../audio/engine.js";
import { sfx } from "../audio/gunSounds.js";
import { scene } from "../render/renderer.js";
import { viewmodel } from "../render/guns.js";
import { newGame } from "./state.js";
import { clearLockTimers, exitLock, hideLockHint, requestLock, resetLockUI } from "../input/input.js";
import { spawnZombie } from "./spawning.js";
import { orbPool } from "./pickups.js";
import { dmgNums, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { buildMetaUI, endObjective, meta, saveMeta, setBlackout } from "./meta.js";
import { NET } from "../net/common.js";
import { netOnRunStart } from "../net/session.js";

export var menuZombies;

export function spawnMenuZombies(){
  for (var i=0;i<16;i++){
    var z=spawnZombie(["brute","spitter","armored","stalker","exploder","screamer","leaper"][i]||(i<11?"runner":"walker"));
    var a=rand(0,Math.PI*2), r=rand(9,24);
    z.pos.set(Math.cos(a)*r,0,Math.sin(a)*r);
    z.waypoint=new THREE.Vector3(rand(-22,22),0,rand(-22,22));
    z.mesh.group.position.copy(z.pos);
    menuZombies.push(z);
  }
}
export function clearMenuZombies(){
  menuZombies.forEach(function(z){ scene.remove(z.mesh.group); });
  menuZombies=[];
}
export function startGame(){
  audio();
  NET.downed=false; NET.dead=false; NET.bleedT=0; NET.pauseOverlay=false;
  $("downedbanner").style.display="none";
  clearMenuZombies();
  S.acidPools.forEach(function(p){ scene.remove(p.mesh); }); S.acidPools=[];
  if (S.G){
    S.G.zombies.forEach(function(z){ scene.remove(z.mesh.group); });
    S.G.pickups.forEach(function(p){ scene.remove(p.group); });
  }
  orbPool.forEach(function(o){ o.active=false; o.mesh.visible=false; o.glow.visible=false; });
  dmgNums.forEach(function(d){ d.el.style.display="none"; });
  if (S.G&&!S.G.coresBanked&&S.G.coresRun>0){ meta.cores+=S.G.coresRun; S.G.coresBanked=true; saveMeta(); }
  S.G=null; newGame();
  S.inMenu=false; S.paused=false; S.leveling=false;
  S.mouseDown=false; S.rmbHeld=false; S.touchAds=false;
  clearLockTimers(); S.lockPending=false; S.pendingLockResume=false;
  hideLockHint(); resetLockUI();
  $("start").classList.add("hidden");
  $("gameover").classList.add("hidden");
  $("paused").classList.add("hidden");
  $("levelup").classList.add("hidden");
  $("soundlab").classList.add("hidden");
  $("mixer").classList.add("hidden");
  $("hud").classList.remove("hidden");
  $("cross").classList.remove("hidden");
  viewmodel.visible=true;
  updateHUD(); updateWeaponUI();
  netOnRunStart();
  requestLock(true);
}
export function gameOver(){
  S.G.over=true;
  sfx.boom();
  endObjective(false,true);
  setBlackout(false);
  if (!S.G.coresBanked){ meta.cores+=S.G.coresRun; S.G.coresBanked=true; }
  var newBest=false;
  if (S.G.wave>meta.best.wave||(S.G.wave===meta.best.wave&&S.G.kills>meta.best.kills)) newBest=true;
  meta.best.wave=Math.max(meta.best.wave,S.G.wave);
  meta.best.kills=Math.max(meta.best.kills,S.G.kills);
  meta.best.time=Math.max(meta.best.time,Math.floor(S.G.t));
  meta.best.level=Math.max(meta.best.level,S.G.level);
  saveMeta(); buildMetaUI();
  $("coresearned").textContent="◆ +"+S.G.coresRun+" cores banked — "+meta.cores+" total"+(newBest?" · NEW BEST RUN":"");
  $("bestrun").textContent="Best run: wave "+meta.best.wave+" · "+meta.best.kills+" kills · level "+
    meta.best.level+" · "+fmtTime(meta.best.time);
  hideLockHint();
  exitLock(true);
  $("s-wave").textContent=S.G.wave;
  $("s-kills").textContent=S.G.kills;
  $("s-lvl").textContent=S.G.level;
  $("s-time").textContent=fmtTime(S.G.t);
  $("deathmsg").textContent=NET.mode!=="solo"
    ? "Team wipe — the whole squad is down. Wave "+S.G.wave+" claims you all."
    : choice([
    "The horde claims another.","You held the block as long as anyone could.",
    "Somewhere out there, a zombie is wearing your vest now.",
    "Dead Ground keeps its name.","Wave "+S.G.wave+" was one wave too many."]);
  setTimeout(function(){
    $("gameover").classList.remove("hidden");
    $("hud").classList.add("hidden");
    $("cross").classList.add("hidden");
    $("scope").style.display="none";
    $("bossbar").style.display="none";
    $("objective").style.display="none";
  },1100);
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initGameFlow() {
/* ============================== flow ============================== */
menuZombies = [];
}
