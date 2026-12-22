import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { AC, fxMix, gunMix, masterGain, mixer, resetMixer, setMixer, uiMix, zombieMix } from "../audio/engine.js";
import { AK_SAMPLE_IDX, GUN_PROFILES, akBuf, akVoices, gunSoundSel, previewGun } from "../audio/gunSounds.js";
import { camera, renderer, scene } from "../render/renderer.js";
import { tryInteract } from "../world/zones.js";
import { tracers } from "../render/particles.js";
import { WEAPONS } from "../game/state.js";
import { UPGRADES, unlockWeapon } from "../game/upgrades.js";
import { aimMode, aimNoteCount, edgeVel, fallbackLook, keys, lastLockError, lockAttempts, lockKnownDenied, locked, requestLock, setAimMode, steerVel, toggleMute, updateCursorState } from "../input/input.js";
import { currentSpread, switchWeapon } from "../combat/weapons.js";
import { callOrbital, companionShots, decoys, deployDecoy, redeployTurrets, syncCompanions } from "../entities/companions.js";
import { spawnZombie } from "../game/spawning.js";
import { hurtPlayer } from "../entities/player.js";
import { showKillPop, updateBuffBar } from "../ui/hud.js";
import { gainXP } from "../game/leveling.js";
import { buildMetaUI, buyMeta, checkEvolutions, meta, saveMeta, spawnBoss, startObjective } from "../game/meta.js";
import { NET, NET_VERSION, netSend } from "../net/common.js";
import { netCallout } from "../net/players.js";
import { netCopyToClipboard, netInviteLink } from "../net/lobby.js";
import { netPackCode, netUnpackCode } from "../net/signaling.js";
import { netBroadcastStart, netHostAcceptConn, netHostGame, netJoinGame, netLeaveSession, netManualAcceptAnswer, netManualGenerateInvite, netManualHost, netManualJoin, netStartCoop } from "../net/session.js";
import { netHostHandleMessage } from "../net/messages.js";
import { startGame } from "../game/flow.js";


export function netRestart(){
  if (NET.mode==="guest"){
    showKillPop("Waiting for the host to restart the run");
    netSend({t:"restartRequest"});
    return;
  }
  startGame();
  if (NET.mode==="host") netBroadcastStart();
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initDebugTestHooks() {
window.__deadGround={gunSoundSel:gunSoundSel, GUN_PROFILES:GUN_PROFILES,
  previewGun:previewGun, requestLock:requestLock,
  akSampleIdx:AK_SAMPLE_IDX,
  akSampleReady:function(){ return !!akBuf; },
  akVoices:function(){ return akVoices.length; },
  aimMode:function(){ return aimMode; }, setAimMode:setAimMode,
  isLocked:function(){ return locked; },
  mixer:function(){
    return {master:mixer.master, guns:mixer.guns, fx:mixer.fx,
      zombies:mixer.zombies, ui:mixer.ui};
  },
  setMixer:setMixer, resetMixer:resetMixer,
  mixerGains:function(){
    if (!AC) return null;
    return {master:masterGain.gain.value, guns:gunMix.gain.value,
      fx:fxMix.gain.value, zombies:zombieMix.gain.value, ui:uiMix.gain.value,
      muted:S.muted};
  },
  lastLockError:function(){ return lastLockError; }};
window.__deadGround.state=function(){
  return {wave:S.G?S.G.wave:0,kills:S.G?S.G.kills:0,level:S.G?S.G.level:0,
    zombies:S.G?S.G.zombies.filter(function(z){return !z.dead;}).length:0,
    types:S.G?S.G.zombies.filter(function(z){return !z.dead;}).map(function(z){return z.type;}):[],
    turrets:S.turrets.length,drones:S.drones.length,medDrones:S.medDrones.length,
    companionShots:companionShots,companionKills:S.G?S.G.companionKills||0:0,
    turretTargets:S.turrets.filter(function(t){return t.target&&!t.target.dead;}).length,
    droneTargets:S.drones.filter(function(d){return d.target&&!d.target.dead;}).length,
    tracersVisible:tracers.filter(function(t){return t.mesh.visible;}).length,
    decoys:decoys.length,zone:S.G?S.G.zone:"",generator:!!(S.G&&S.G.generatorOn),
    locked:locked, fallbackLook:fallbackLook, lastLockError:lastLockError,
    lockKnownDenied:lockKnownDenied, lockAttempts:lockAttempts,
    aimNoteCount:aimNoteCount, aimMode:aimMode, mouseSens:S.mouseSens,
    aiming:document.body.classList.contains("aiming"),
    edgeVel:{x:edgeVel.x,y:edgeVel.y}, steerVel:{x:steerVel.x,y:steerVel.y},
    toastVisible:!$("lockhint").classList.contains("hidden"),
    paused:S.paused, leveling:S.leveling, inMenu:S.inMenu, over:!!(S.G&&S.G.over),
    xp:S.G?S.G.xp:0, xpNext:S.G?S.G.xpNext:0, pendingLevels:S.G?S.G.pendingLevels:0,
    shots:S.G?S.G.shots:0, hits:S.G?S.G.hits:0,
    ammo:S.G?S.G.ammo.slice():[], reserve:S.G?S.G.reserve.slice():[],
    weaponIdx:S.G?S.G.weapon:-1, ads:S.G?S.G.ads:0, fov:camera.fov,
    spread:S.G?currentSpread():0, reloadT:S.G?S.G.reloadT:0, switchT:S.G?S.G.switchT:0,
    zombieHp:S.G?S.G.zombies.filter(function(z){return !z.dead;})
      .map(function(z){return Math.round(z.hp); }):[],
    yaw:S.player.yaw, pitch:S.player.pitch,
    player:{x:S.player.pos.x,y:S.player.pos.y,z:S.player.pos.z,hp:S.player.hp,
      eyeH:S.player.eyeH, grounded:S.player.grounded, vy:S.player.vy,
      speed:Math.hypot(S.player.vel.x,S.player.vel.z)},
    sprinting:!!(S.G&&S.G.sprinting), weapon:S.G?WEAPONS[S.G.weapon].id:null,
    unlocked:S.G?S.G.unlocked.slice():[], coresRun:S.G?S.G.coresRun:0,
    metaCores:meta.cores, metaClass:meta.cls, best:meta.best,
    boss:S.G&&S.G.boss?{name:S.G.boss.bossName,hp:S.G.boss.hp,maxhp:S.G.boss.maxhp}:null,
    objective:S.G&&S.G.objective?{kind:S.G.objective.kind,t:S.G.objective.t}:null,
    evolutions:S.G?{plasma:S.G.stats.evoPlasma,blackIce:S.G.stats.evoBlackIce,
      napalmGas:S.G.stats.evoNapalmGas,network:S.G.stats.evoNetwork}:null,
    baseFov:S.baseFov, weather:S.G?S.G.weather:null,
    upgrades:UPGRADES.map(function(u){return u.id;})};
};
window.__deadGround.test={
  give:function(id){ var u=UPGRADES.filter(function(x){return x.id===id;})[0];
    if(u&&S.G){ S.G.buffLv[id]=(S.G.buffLv[id]||0)+1; u.apply(S.G.stats); syncCompanions(); updateBuffBar(); } },
  spawn:function(type,x,z){ return spawnZombie(type,[x===undefined?S.player.pos.x+8:x,
    z===undefined?S.player.pos.z:z]); },
  teleport:function(x,z,y){ S.player.pos.set(x,y||0,z); S.player.vel.set(0,0,0); },
  interact:tryInteract, decoy:deployDecoy, orbital:callOrbital,
  redeploy:redeployTurrets, start:startGame,
  boss:function(){ return spawnBoss(); },
  objective:function(kind){ return startObjective(kind); },
  unlock:function(i){ unlockWeapon(i); },
  switchTo:function(i){ S.G.switchT=0; switchWeapon(i); },
  fire:function(){ S.mouseClicked=true; S.mouseDown=true;
    setTimeout(function(){ S.mouseDown=false; },60); },
  giveCores:function(n){ meta.cores+=n; saveMeta(); buildMetaUI(); },
  buy:function(id){ buyMeta(id); },
  setClass:function(c){ meta.cls=c; saveMeta(); buildMetaUI(); },
  evolutions:checkEvolutions,
  gainXP:gainXP, hurt:function(n){ hurtPlayer(n); },
  renderer:renderer, scene:scene,
  keys:keys
};

/* test hooks */
window.__deadGround.net={
  state:function(){
    return {mode:NET.mode,code:NET.code,myId:NET.myId,slot:NET.mySlot,
      started:NET.started,lobby:NET.lobby,downed:NET.downed,dead:NET.dead,
      ping:Math.round(NET.ping),
      players:Object.keys(NET.players).map(function(id){
        var pl=NET.players[id];
        return {id:id,name:pl.name,slot:pl.slot,x:pl.x,y:pl.y,z:pl.z,
          hp:pl.hp,maxhp:pl.maxhp,downed:!!pl.downed,dead:!!pl.dead,
          level:pl.level,kills:pl.kills||0,weapon:pl.weapon};
      }),
      puppets:Object.keys(NET.puppets).length,
      avatars:Object.keys(NET.avatars).length,
      via:NET.via, welcomed:NET.welcomed,
      transports:JSON.parse(JSON.stringify(NET.transports)),
      invites:NET.invites.map(function(i){
        return {id:i.id,state:i.state,codeLength:i.codeText.length}; })};
  },
  host:netHostGame, join:netJoinGame, startCoop:netStartCoop,
  inviteLink:netInviteLink, copyText:netCopyToClipboard,
  leave:function(){ netLeaveSession(false); },
  callout:netCallout,
  manualHost:netManualHost,
  manualInvite:netManualGenerateInvite,
  manualJoin:netManualJoin,
  manualAccept:netManualAcceptAnswer,
  packCode:netPackCode, unpackCode:netUnpackCode,
  /* force transports to fail, to test fallback sequencing */
  blockTransports:function(map){ NET.transportBlock=map||{}; },
  /* loopback/mock transport for protocol tests without a broker */
  mockGuest:function(name){
    var sent=[];
    var conn={open:true,_sent:sent,
      on:function(){},
      send:function(m){ sent.push(m); },
      close:function(){}};
    netHostAcceptConn(conn);
    netHostHandleMessage(conn,{t:"hello",name:name||"Mock",
      version:NET_VERSION});
    return {conn:conn,sent:sent,
      send:function(m){ netHostHandleMessage(conn,m); }};
  }
};


$("startbtn").addEventListener("click",function(){
  if (NET.mode!=="solo") netLeaveSession(true);
  NET.mode="solo";
  startGame();
});
$("restartbtn").addEventListener("click",netRestart);
$("restartbtn2").addEventListener("click",netRestart);
$("resumebtn").addEventListener("click",function(e){
  S.paused=false; S.pendingLockResume=false; NET.pauseOverlay=false;
  $("paused").classList.add("hidden");
  if (e.currentTarget) e.currentTarget.blur();
  /* Known-denied views skip the ask entirely; delta aim just plays. */
  requestLock(true);
  updateCursorState();
});
$("lockbtn").addEventListener("click",function(e){
  /* The one explicit retry, for views that allow lock. Resumes either
     way: locked if it engages, delta aim if it is denied again. */
  S.pendingLockResume=true;
  if (e.currentTarget) e.currentTarget.blur();
  requestLock(true, true);
});
$("mutebtn").addEventListener("click",toggleMute);
}
