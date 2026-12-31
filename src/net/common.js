import * as THREE from "three";
import { S } from "../core/state.js";
import { clamp } from "../core/utils";
import { scene } from "../render/renderer.js";
import { WEAPONS, freshStats } from "../game/state.js";
import { keys } from "../input/input.js";
import { syncCompanions } from "../entities/companions.js";
import { hurtPlayer } from "../entities/player.js";
import { updateHUD } from "../ui/hud.js";

export var NET_COLORS, NET_SPAWNS, NET_ZTYPES, NET_VERSION, NET;

/* A match takes eight, a zombie run four. */
export function netMaxPlayers(){ return S.gameMode==="defuse"?10:S.gameMode==="ffa"?8:4; }
export function netIsCoop(){ return NET.mode!=="solo"; }
export function netPlayerCount(){
  return Math.max(1,Object.keys(NET.players).length);
}
/* Kills by the shopkeeper count for nobody. */
export var KEEPER="keeper";
export function netPlayerName(id){
  if (!id||id===NET.myId) return NET.myName||"You";
  if (id===KEEPER) return "Shopkeeper";
  var pl=NET.players[id];
  return pl?pl.name:"Teammate";
}
export function netLocalRecord(){
  var pl=NET.players[NET.myId];
  if (!pl){
    pl={id:NET.myId,name:NET.myName||"Player 1",slot:NET.mySlot,
      color:NET_COLORS[NET.mySlot]||NET_COLORS[0],
      x:S.player.pos.x,y:S.player.pos.y,z:S.player.pos.z,yaw:S.player.yaw,pitch:0,
      vx:0,vz:0,weapon:0,hp:S.player.hp,maxhp:S.player.maxhp,armor:S.player.armor,
      downed:false,dead:false,level:1,kills:0,crouch:false,
      grounded:true,reviveFrac:0,bleedFrac:0};
    NET.players[NET.myId]=pl;
  }
  return pl;
}
export function netSyncLocalRecord(){
  var pl=netLocalRecord();
  pl.name=NET.myName||pl.name; pl.slot=NET.mySlot;
  pl.color=NET_COLORS[NET.mySlot]||NET_COLORS[0];
  pl.x=S.player.pos.x; pl.y=S.player.pos.y; pl.z=S.player.pos.z;
  pl.yaw=S.player.yaw; pl.pitch=S.player.pitch;
  pl.vx=S.player.vel.x; pl.vz=S.player.vel.z;
  pl.weapon=S.G?S.G.weapon:0;
  pl.hp=S.player.hp; pl.maxhp=S.player.maxhp; pl.armor=S.player.armor;
  pl.downed=NET.downed; pl.dead=NET.dead;
  pl.level=S.G?S.G.level:1;
  pl.crouch=!!keys["c"]; pl.rl=reloading(); pl.mv=moving();
  pl.grounded=S.player.grounded;
  pl.bleedFrac=NET.downed?clamp(NET.bleedT/45,0,1):0;
  return pl;
}
export function netAllPlayerPositions(){
  if (NET.mode==="solo")
    return [{id:NET.myId,x:S.player.pos.x,y:S.player.pos.y,z:S.player.pos.z,
      vx:S.player.vel.x,vz:S.player.vel.z,downed:false,dead:false,
      stats:S.G?S.G.stats:null,isLocal:true}];
  netSyncLocalRecord();
  return Object.keys(NET.players).map(function(id){
    var pl=NET.players[id];
    return {id:id,x:pl.x,y:pl.y,z:pl.z,vx:pl.vx||0,vz:pl.vz||0,
      downed:!!pl.downed,dead:!!pl.dead,
      stats:id===NET.myId?(S.G?S.G.stats:null):(pl.stats||null),
      isLocal:id===NET.myId};
  });
}
export function netZombieTarget(z){
  var ppl=netAllPlayerPositions();
  var alive=ppl.filter(function(pp){ return !pp.downed&&!pp.dead; });
  var pool=alive.length?alive:ppl;
  var best=pool[0], bd=1e18;
  pool.forEach(function(pp){
    var d=(pp.x-z.pos.x)*(pp.x-z.pos.x)+(pp.z-z.pos.z)*(pp.z-z.pos.z)+
      Math.abs(pp.y-z.pos.y)*Math.abs(pp.y-z.pos.y)*2.2;
    if (d<bd){ bd=d; best=pp; }
  });
  return best;
}
export function netBlizzardSlow(z){
  var slow=1;
  netAllPlayerPositions().forEach(function(pp){
    var st=pp.stats;
    if (st&&st.blizzard){
      var d=Math.hypot(pp.x-z.pos.x,pp.z-z.pos.z);
      if (d<7+st.blizzard*1.6) slow*=1-st.blizzard*0.13;
    }
  });
  return slow;
}
export function netNearestPlayerDist(x,z,y){
  var best={id:NET.myId,d:1e9,y:S.player.pos.y};
  netAllPlayerPositions().forEach(function(pp){
    if (pp.downed||pp.dead) return;
    var d=Math.hypot(pp.x-x,pp.z-z);
    if (d<best.d) best={id:pp.id,d:d,y:pp.y};
  });
  return best;
}
export function netHurtPlayerById(id,dmg,fromX,fromZ){
  if (!id||id===NET.myId){ hurtPlayer(dmg,fromX,fromZ); return; }
  if (NET.mode!=="host") return;
  var pl=NET.players[id];
  if (!pl||pl.downed||pl.dead) return;
  pl.hp=Math.max(0,pl.hp-dmg);
  netSendTo(id,{t:"hurt",dmg:dmg,fromX:fromX,fromZ:fromZ});
}
export function netHurtAllInRadius(x,y,z,R,dmg,falloff,causerId){
  netAllPlayerPositions().forEach(function(pp){
    if (pp.downed||pp.dead) return;
    if (causerId&&NET.mode!=="solo"&&pp.id!==causerId) return;
    var pd=Math.hypot(pp.x-x,pp.z-z);
    if (pd<R&&Math.abs(pp.y-y)<3.6)
      netHurtPlayerById(pp.id,dmg*(1-pd/R*(falloff||0.65)),x,z);
  });
}
export function netCreditKill(ownerId){
  if (ownerId===KEEPER) return;
  var pl=ownerId?NET.players[ownerId]:null;
  if (pl) pl.kills=(pl.kills||0)+1;
  else if (NET.players[NET.myId]) NET.players[NET.myId].kills++;
}
/* ---- transport ---- */
export function netSend(msg){
  if (NET.mode==="guest"&&NET.hostConn&&NET.hostConn.open){
    try{ NET.hostConn.send(msg); }catch(e){}
  }
}
export function netSendTo(id,msg){
  var c=NET.conns[id];
  if (c&&c.open){ try{ c.send(msg); }catch(e){} }
}
export function netBroadcast(msg,exceptId){
  if (NET.mode!=="host") return;
  Object.keys(NET.conns).forEach(function(id){
    if (id!==exceptId) netSendTo(id,msg);
  });
}
export function netRewardGuests(reward){
  if (NET.mode!=="host") return;
  var msg={t:"reward"};
  Object.keys(reward).forEach(function(k){ msg[k]=reward[k]; });
  netBroadcast(msg);
}
export function netFx(fx,exceptId){
  if (NET.mode!=="host") return;
  fx.t="fx";
  netBroadcast(fx,exceptId||null);
}
export function netBroadcastShotFx(w,muzzle,end){
  if (NET.mode!=="host") return;
  netBroadcast({t:"shotfx",id:NET.myId,weapon:S.G?S.G.weapon:0,
    x:muzzle?muzzle.x:S.player.pos.x,y:muzzle?muzzle.y:S.player.pos.y+1.5,
    z:muzzle?muzzle.z:S.player.pos.z});
}
export function netRosterMsg(){
  netSyncLocalRecord();
  return {t:"roster",started:NET.started,wave:S.G?S.G.wave:1,
    players:Object.keys(NET.players).map(function(id){
      var pl=NET.players[id];
      return {id:id,name:pl.name,slot:pl.slot,color:pl.color,
        team:pl.team,level:pl.level||1,kills:pl.kills||0,downed:!!pl.downed,dead:!!pl.dead};
    })};
}
export function netBroadcastRoster(){ netBroadcast(netRosterMsg()); }
/* ---- stats sync (guest build -> host validation) ---- */
export function netClampStats(raw){
  var st=freshStats();
  if (!raw||typeof raw!=="object") return st;
  var caps={dmgMul:9,rateMul:3.2,magMul:4,reloadMul:1.2,speedMul:2.2,
    regen:12,crit:0.85,headMul:8,pierce:8,lifesteal:12,explosive:8,
    fire:10,storm:10,frost:10,acid:10,voidLv:8,adrenaline:8,thorns:90,
    magnet:30,turretCount:6,turretDmgMul:14,turretRateMul:6,
    turretRangeMul:3,turretElem:1,droneCount:5,droneDmgMul:14,
    droneRateMul:6,droneZap:6,decoyLv:6,orbitalLv:6,medCount:5,
    laser:1,akimbo:1,explosiveTips:6,elemMul:6,xpMul:3,
    evoPlasma:1,evoBlackIce:1,evoNapalmGas:1,evoNetwork:1,
    wildfire:5,napalm:5,overcharge:5,staticField:5,shatter:5,
    blizzard:5,plague:5};
  WEAPONS.forEach(function(w,i){ if (!w.gear){ caps["gun"+i]=3; caps["att"+i]=63; } });
  Object.keys(caps).forEach(function(k){
    var v=parseFloat(raw[k]);
    if (isFinite(v)) st[k]=clamp(v,0,caps[k]);
  });
  st.turretCount=Math.round(st.turretCount);
  st.droneCount=Math.round(st.droneCount);
  st.medCount=Math.round(st.medCount);
  return st;
}
export function netSendStats(){
  if (NET.mode!=="guest"||!S.G) return;
  netSend({t:"stats",stats:S.G.stats,unlocked:S.G.unlocked.slice(),
    maxhp:S.player.maxhp,level:S.G.level});
}
/* run fn as if guest pl were the local player (host only) */
export function netWithGuestCtx(pl,fn){
  var savedPlayer=S.player, savedStats=S.G.stats, savedOwner=NET.currentOwner;
  var savedTurrets=S.turrets, savedDrones=S.drones, savedMed=S.medDrones;
  var hpBefore=pl.proxy.hp;
  S.player=pl.proxy; S.G.stats=pl.stats; NET.currentOwner=pl.id;
  if (pl.comp){ S.turrets=pl.comp.turrets; S.drones=pl.comp.drones;
    S.medDrones=pl.comp.medDrones; }
  var result;
  try{ result=fn(); }
  finally{
    S.player=savedPlayer; S.G.stats=savedStats; NET.currentOwner=savedOwner;
    S.turrets=savedTurrets; S.drones=savedDrones; S.medDrones=savedMed;
  }
  if (pl.proxy.hp>hpBefore+0.01&&!pl.downed&&!pl.dead)
    netSendTo(pl.id,{t:"heal",amt:pl.proxy.hp-hpBefore});
  updateHUD();
  return result;
}
export function netMakeProxy(pl){
  return {pos:new THREE.Vector3(pl.x||0,pl.y||0,pl.z||0),
    vel:new THREE.Vector3(),vy:0,yaw:pl.yaw||0,pitch:0,
    hp:pl.hp||100,maxhp:pl.maxhp||100,armor:pl.armor||0,grounded:true,
    eyeH:1.62,bobT:0,landDip:0,hurtT:0,stepT:0,radius:0.42};
}
export function netSyncGuestCompanions(pl){
  if (!pl.comp) pl.comp={turrets:[],drones:[],medDrones:[]};
  netWithGuestCtx(pl,function(){ syncCompanions(true); });
  /* trim extras if counts shrank */
  [["turrets","turretCount"],["drones","droneCount"],["medDrones","medCount"]]
  .forEach(function(pair){
    var arr=pl.comp[pair[0]], want=pl.stats[pair[1]]||0;
    while (arr.length>want){
      var c=arr.pop();
      scene.remove(c.group);
      if (c.laser) scene.remove(c.laser);
      if (c.lock) scene.remove(c.lock);
    }
  });
}
export function netClearGuestCompanions(pl){
  if (!pl.comp) return;
  pl.comp.turrets.concat(pl.comp.drones,pl.comp.medDrones).forEach(function(c){
    scene.remove(c.group);
    if (c.laser) scene.remove(c.laser);
    if (c.lock) scene.remove(c.lock);
  });
  pl.comp={turrets:[],drones:[],medDrones:[]};
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initNetCommon() {


/* ============================== co-op multiplayer ==============================
   Peer-to-peer WebRTC data channels. Signaling (introducing the browsers)
   is redundant on purpose: the host registers the room code on PeerJS cloud
   AND several public MQTT-over-WebSocket brokers at once (443 endpoints
   first), guests try them all with one automatic retry, TURN relays over
   TCP/TLS on 80/443 carry the data when direct paths are firewalled, and
   backup copy-paste codes need no service at all. The UI hides all of
   this behind plain steps; details live in a collapsed toggle. The host player's browser is authoritative: it simulates zombies,
   boss, waves, objectives, companions and interactables, and broadcasts
   compact snapshots ~12Hz. Guests send movement + fire/action events; the
   host validates and applies damage. No game server, no accounts, room
   codes are random. Solo mode never touches any of this. */
NET_COLORS = ["#ffb04e","#57d7ff","#9be33d","#ff7ad9","#c08bff","#ff6a5c","#ffe45e","#4fe0c0","#7d9bff","#d9d9d9"];
NET_SPAWNS = [[0,16],[-3.5,18.5],[3.5,18.5],[0,21],[-6,16],[6,16],[-3.5,23],[3.5,23],[-6,21],[6,21]];
NET_ZTYPES = ["walker","runner","brute","spitter","exploder","leaper",
  "screamer","armored","stalker","crawler","bloater"];
NET_VERSION = "16-tagging";
NET = {
  mode:"solo", peer:null, code:"", myId:"p0", myName:"", mySlot:0,
  players:{}, conns:{}, hostConn:null, started:false, lobby:false,
  downed:false, dead:false, bleedT:0, pauseOverlay:false, touchUse:false,
  currentOwner:null, applyingRemote:false, zombieSeq:0, pickupSeq:0,
  shotBudget:{}, reg:{got:0,ok:0,why:{}}, joinWave:1, ping:0, pingT:0, snapT:0, inputT:0, seq:0, lastSnapSeq:-1,
  reviveIntent:null, reviveProgress:{}, avatars:{}, puppets:{},
  compProxies:{}, pickupProxies:{}, poolProxies:[], projProxies:[],
  grenadeProxies:[], decoyProxies:{}, strikeProxies:[], markers:[],
  connecting:false, connectTimer:null, helloSent:false, peerPending:false, lastShotAt:{}, staticT:{},
  decoyCd:{}, orbitalCd:{}, calloutCd:0, groanT:2, teamKills:0,
  snapObjectiveKey:"", welcomed:false,
  /* signaling transports */
  transports:{}, mqtt:[], invites:[], attempt:0, mqttSeen:{},
  pendingPcs:[], timers:[], peerOpened:false, manualFocus:false,
  transportBlock:{}, codeRestarts:0, via:"",
  /* simple-UI state */
  inviteRoom:"", inviteHost:"", detailsOpen:false, manualMode:null,
  joinRetries:0, statusAction:null, hostReady:false
};
}

/** How long the reload you are in takes, 0 when you are not reloading; and the same number from someone else, checked. */
export function reloading(){ return S.G&&S.G.reloadT>0?Math.round(S.G.reloadDur*100)/100:0; }
/* What the others cannot see from your position alone: 1 sprinting, 2 sliding, 4 aiming. */
export function moving(){ return S.G?(S.G.sprinting?1:0)|(S.G.slideT>0?2:0)|(S.G.ads>0.5?4:0):0; }
export function clampReload(v){ return typeof v==="number"&&v>0&&v<20?v:0; }
