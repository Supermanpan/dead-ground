import { groundReset } from "../modes/groundGuns.js";
import { placeSettings } from "../ui/menu.js";
import { clearChat } from "../ui/chat.js";
import { removeZombie } from "../entities/zombies.js";
import { isPvp } from "../core/state.js";
import { setArena } from "../modes/arena.js";
import { ffaSpawnAll, ffaStart, ffaStop } from "../modes/ffa.js";
import { closeShop } from "../ui/shop.js";
import * as THREE from "three";
import { S } from "../core/state.js";
import { $, choice, fmtTime, rand } from "../core/utils";
import { audio } from "../audio/engine.js";
import { sfx } from "../audio/gunSounds.js";
import { scene } from "../render/renderer.js";
import { viewmodel } from "../render/guns.js";
import { newGame } from "./state.js";
import { exitLock, hideLockHint, requestLock, } from "../input/input.js";
import { spawnZombie } from "./spawning.js";
import { dmgNums, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { buildMetaUI, endObjective, meta, saveMeta, setBlackout } from "./meta.js";
import { NET, netBroadcast } from "../net/common.js";
import { showTab } from "../ui/menu.js";
import { netBackToLobby, netGuestToLobby, netLeaveSession, netOnRunStart } from "../net/session.js";
import { clearCompanions } from "../entities/companions.js";
import { clearNades } from "../combat/grenades.js";
import { clearCoins } from "./coins.js";
import { clearBarricades } from "../world/barricades.js";
import { clearExpansionFx } from "../ui/minimap.js";
import { resetInteractables } from "../world/zones.js";
import { barrels } from "../world/props.js";
import { decals } from "../render/particles.js";

export var menuZombies;

export function spawnMenuZombies(){
  for (var i=0;i<16;i++){
    var z=spawnZombie(["brute","spitter","armored","stalker","exploder","screamer","leaper","bloater","crawler","crawler"][i]||(i<12?"runner":"walker"));
    var a=rand(0,Math.PI*2), r=rand(9,24);
    z.pos.set(Math.cos(a)*r,0,Math.sin(a)*r);
    z.waypoint=new THREE.Vector3(rand(-22,22),0,rand(-22,22));
    z.mesh.group.position.copy(z.pos);
    menuZombies.push(z);
  }
}
export function clearMenuZombies(){
  menuZombies.forEach(function(z){ removeZombie(z.mesh); });
  menuZombies=[];
}
export function startGame(){
  audio();
  NET.downed=false; NET.dead=false; NET.bleedT=0; NET.pauseOverlay=false;
  $("downedbanner").style.display="none";
  clearMenuZombies();
  S.acidPools.forEach(function(p){ scene.remove(p.mesh); }); S.acidPools=[];
  if (S.G){
    S.G.zombies.forEach(function(z){ removeZombie(z.mesh); });
    S.G.pickups.forEach(function(p){ scene.remove(p.group); });
  }
  dmgNums.forEach(function(d){ d.el.style.display="none"; });
  if (S.G&&!S.G.coresBanked&&S.G.coresRun>0){ meta.cores+=S.G.coresRun; S.G.coresBanked=true; saveMeta(); }
  setArena(S.gameMode);
  groundReset(); S.G=null; newGame();
  if (isPvp()) ffaStart(); else ffaStop();
  document.body.classList.toggle("ffa",isPvp());
  document.body.classList.toggle("defuse",S.gameMode==="defuse");
  S.inMenu=false; S.paused=false; S.leveling=false;
  S.mouseDown=false; S.rmbHeld=false; S.touchAds=false;
  hideLockHint();
  $("start").classList.add("hidden");
  $("gameover").classList.add("hidden");
  $("paused").classList.add("hidden");
  $("levelup").classList.add("hidden");
  $("soundlab").classList.add("hidden");
  $("shop").classList.add("hidden");
  $("mixer").classList.add("hidden");
  $("hud").classList.remove("hidden");
  $("cross").classList.remove("hidden");
  viewmodel.visible=true;
  updateHUD(); updateWeaponUI();
  netOnRunStart();
  if (isPvp()&&NET.mode==="solo") ffaSpawnAll();
  requestLock();
}
/* Leave the run (or the death screen) and go back to the title screen. */
/* stay: keep the friends you are playing with and only leave the match (toLobby). */
export function exitToMenu(stay){
  closeShop(false);
  if (NET.mode!=="solo"&&stay!==true) netLeaveSession(true);
  if (S.G){
    if (!S.G.coresBanked&&S.G.coresRun>0){ meta.cores+=S.G.coresRun; saveMeta(); }
    S.G.zombies.forEach(function(z){ removeZombie(z.mesh); });
    S.G.pickups.forEach(function(p){ scene.remove(p.group); });
  }
  S.inMenu=true; S.paused=false; S.leveling=false; S.G=null;
  ffaStop(); setArena("menu"); document.body.classList.remove("ffa","defuse");
  S.mouseDown=false; S.rmbHeld=false; S.touchAds=false;
  S.acidPools.forEach(function(p){ scene.remove(p.mesh); }); S.acidPools=[];
  dmgNums.forEach(function(d){ d.el.style.display="none"; });
  decals.forEach(function(d){ d.mesh.visible=false; });
  clearCompanions(); clearCoins(); clearBarricades(); clearNades(); clearExpansionFx(); resetInteractables();
  barrels.forEach(function(b){ b.dead=false; b.hp=22; b.group.visible=true; });
  hideLockHint(); exitLock();
  ["gameover","paused","levelup","shop","soundlab","mixer","hud","cross"].forEach(function(id){ $(id).classList.add("hidden"); });
  ["scope","bossbar","objective","downedbanner"].forEach(function(id){ $(id).style.display="none"; });
  ["prompt","zonetoast","hitmark","killpop"].forEach(function(id){ $(id).style.opacity=0; });
  viewmodel.visible=false;
  placeSettings("tab-settings"); clearChat();
  $("start").classList.remove("hidden");
  buildMetaUI();
  if (!menuZombies.length) spawnMenuZombies();
}
/* Every "menu" button. Alone it ends the run; with friends it never breaks up the group: the host takes
   everybody back to the lobby, a guest goes there alone. */
export function toMenu(){
  if (NET.mode==="host"&&NET.started) toLobby();
  else if (NET.mode==="guest"&&NET.started) netGuestToLobby();
  else exitToMenu();
}
/* The match is over: everybody back to the lobby, still connected, where the host picks what comes next. */
export var LOBBY_SECONDS=15;
var lobbyClock=null;
export function toLobby(){
  clearInterval(lobbyClock); lobbyClock=null;
  if (NET.mode==="solo"||!NET.lobby||(S.inMenu&&!NET.started&&NET.mode==="host")) return;
  if (NET.mode==="host") netBroadcast({t:"toLobby"});
  if (!S.inMenu) exitToMenu(true);
  netBackToLobby();
  showTab("play");
  if (NET.mode==="host") document.querySelector(".mode").scrollIntoView({block:"center"});
  else $("coopbox").scrollIntoView({block:"nearest"});
}
/* Results are on screen: count down to the lobby. Everyone sees it, the host's clock decides. */
export function lobbyCountdown(){
  clearInterval(lobbyClock); lobbyClock=null;
  var together=NET.mode!=="solo", host=NET.mode==="host", left=LOBBY_SECONDS, G=S.G;
  document.querySelectorAll(".tolobby").forEach(function(b){ b.classList.toggle("hidden",!host); });
  document.querySelectorAll(".lobbynote").forEach(function(p){ p.classList.toggle("hidden",!together); });
  if (!together) return;
  function show(){
    document.querySelectorAll(".lobbynote").forEach(function(p){
      p.textContent="Everyone goes back to the lobby in "+Math.max(0,left)+(host?". Pick the next game there.":". The host picks the next game there."); });
  }
  show();
  lobbyClock=setInterval(function(){
    if (S.G!==G||!G.over||NET.mode==="solo"){ clearInterval(lobbyClock); lobbyClock=null; return; }
    left--; show();
    if (left<=0&&host) toLobby();
  },1000);
}
export function gameOver(){
  if (isPvp()) return;
  closeShop(false);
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
  lobbyCountdown();
  setTimeout(function(){
    if (S.inMenu) return;   /* already left for the menu */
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
