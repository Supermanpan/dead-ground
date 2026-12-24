/* Bomb defusal. The host owns teams, rounds, money and the bomb; ffa.js still owns
   health and hits. Everyone else is told the whole round state ten times a second. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { $, clamp } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { scene } from "../render/renderer.js";
import { viewmodel } from "../render/guns.js";
import { glowSprite } from "../render/textures.js";
import { WEAPONS } from "../game/state.js";
import { magSize } from "../game/upgrades.js";
import { keys } from "../input/input.js";
import { announce, feedItem } from "../game/meta.js";
import { showKillPop, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { NET, netBroadcast, netBroadcastRoster, netSend, netSendStats, netSendTo } from "../net/common.js";
import { netRenderLobby } from "../net/lobby.js";
import { applyDamage, ids, me, nameOf, position, showOver, standingsRows, stat } from "./ffa.js";
import { BOMB_SECONDS, BUY_ITEMS, BUY_SECONDS, DEFUSE_SECONDS, armorOwned, armorPrice, noArmor, throughArmor, FREEZE_SECONDS, HALF_ROUNDS, KILL_MONEY,
  KIT_DEFUSE_SECONDS, LOSS_MONEY, OVER_SECONDS, PLANT_MONEY, PLANT_SECONDS, ROUND_SECONDS, START_MONEY,
  WIN_MONEY, canJoin, matchResult, pay, pickTeam, roundWinner } from "./defuseRules";
import { defuseLayout, spawnHeight } from "./layouts";
import { PISTOL, KNIFE, NADE, bestGun, gunToReplace, hasRoom, nextSlot, noGuns, owns, slotWeapon, takeGun } from "./loadout";
import { NADE_KINDS, NADE_NAMES, canCarry, nadeCount, startNades } from "../combat/nades";
import { clearNades, cycleNade } from "../combat/grenades.js";
import { switchWeapon } from "../combat/weapons.js";
import { ZEUS } from "../game/arsenal";
import { buyClock, buyMenuKey, buyMenuOpen, buyMenuRound, closeBuyMenu, initBuyMenu, noteBought, openBuyMenu, renderBuyMenu, wireBuyMenu } from "./buyMenu.js";
import { drawDrops } from "./drops.js";
import { groundHeightAt } from "../world/zones.js";

var sentUse=false, bombMesh=null, beepT=0, lastPhase="", lastRound=0;
var equipNext=null, useHeld=false, dropId=0;

export var isDefuse=function(){ return S.gameMode==="defuse"; };
var df=function(){ return S.ffa&&S.ffa.df; };
var authority=function(){ return NET.mode!=="guest"; };

export function teamOf(id){
  var d=df();
  return (d&&d.teams[id])||(NET.players[id]&&NET.players[id].team)||"t";
}
export var sameTeam=function(a,b){ return teamOf(a)===teamOf(b); };

/* ---- lobby ---- */
export function assignTeams(){
  Object.keys(NET.players).forEach(function(id){
    var pl=NET.players[id];
    if (!pl.team) pl.team=pickTeam(Object.keys(NET.players).map(function(o){ return NET.players[o].team; }));
  });
}
function setTeam(id,side){
  var pl=NET.players[id];
  if (!pl||NET.started||(side!=="ct"&&side!=="t")||pl.team===side) return;
  if (!canJoin(Object.keys(NET.players).map(function(o){ return NET.players[o].team; }),side)) return;
  pl.team=side;
  netBroadcastRoster(); netRenderLobby();
}
export function chooseTeam(side){
  if (NET.mode==="guest") netSend({t:"dfTeam",team:side});
  else if (NET.mode==="host") setTeam(NET.myId,side);
}

/* ---- match and rounds (host) ---- */
export function dfReset(){
  sentUse=false; lastPhase=""; lastRound=0; closeBuyMenu(false);
  S.holdStill=false; equipNext=null; useHeld=false; drawDrops([]);
  if (bombMesh) bombMesh.visible=false;
  ["df-prompt","df-bar","df-money"].forEach(function(i){ $(i).classList.add("hidden"); });
}
export function dfSetup(){
  dfReset();
  S.ffa.df={round:0,phase:"freeze",t:FREEZE_SECONDS,score:{ct:0,t:0},teams:{},money:{},kit:{},use:{},guns:{},armor:{},drops:[],
    had:{ct:0,t:0},bomb:{carrier:null,x:0,y:0,z:0,planted:false,site:null},prog:0,who:null,need:1};
}
export function dfStartMatch(){
  if (!authority()) return;
  if (NET.mode!=="solo") assignTeams();
  var d=df();
  ids().forEach(function(id){ d.teams[id]=NET.players[id]?NET.players[id].team:"t"; d.money[id]=START_MONEY; });
  startRound(true);
}
function alive(side){
  return ids().filter(function(id){ return teamOf(id)===side&&!stat(id).dead; });
}
function startRound(wipe){
  var d=df();
  d.round++; d.phase="freeze"; d.t=FREEZE_SECONDS; d.use={}; d.prog=0; d.who=null; d.drops=[];
  var count={ct:0,t:0};
  ids().forEach(function(id){
    var s=stat(id), side=d.teams[id]||(d.teams[id]="t");
    var fresh=wipe||s.dead||!s.spawned;
    if (fresh){ d.kit[id]=false; d.guns[id]=noGuns(); d.armor[id]=noArmor(); }
    if (d.money[id]===undefined) d.money[id]=START_MONEY;
    var map=defuseLayout(S.mapId);
    var cell=map.SPAWNS[side][count[side]++%map.SPAWNS[side].length];
    var x=map.cellX(cell[0]), z=map.cellZ(cell[1]);
    s.hp=100; s.dead=false; s.shield=0; s.spawned=true;
    var msg={t:"ffaSpawn",x:x,z:z,yaw:map.YAW[side],fresh:fresh};
    if (id===me()) dfSpawn(msg);
    else {
      var pl=NET.players[id];
      if (pl){ pl.x=x; pl.z=z; pl.y=spawnHeight(S.mapId,x,z); pl.dead=false; pl.hp=100; netSendTo(id,msg); }
    }
  });
  d.had={ct:count.ct,t:count.t};
  var carriers=alive("t");
  d.bomb={carrier:carriers.length?carriers[Math.floor(Math.random()*carriers.length)]:null,
    x:0,y:0,z:0,planted:false,site:null};
}
/* Someone who connects mid-round watches until the next one. */
export function dfLateJoin(id){
  var d=df(), pl=NET.players[id];
  if (!d||!pl) return;
  assignTeams();
  d.teams[id]=pl.team; d.money[id]=START_MONEY; d.guns[id]=noGuns(); d.armor[id]=noArmor();
  var s=stat(id); s.hp=0; s.dead=true; pl.dead=true;
  netSendTo(id,{t:"ffaKill",killer:id,victim:id,late:true});
  netBroadcastRoster();
}
export function dfOnKill(killer,victim){
  var d=df();
  if (killer!==victim&&!sameTeam(killer,victim)) d.money[killer]=pay(d.money[killer]||0,KILL_MONEY);
  d.kit[victim]=false; d.use[victim]=false; d.armor[victim]=noArmor();
  if (d.bomb.carrier===victim) dropBomb(position(victim));
  var g=gunsOf(victim), at=position(victim);
  [g.primary,g.extra,g.pistol].forEach(function(gun,i){ if (gun!==null&&gun!==PISTOL) dropGun(gun,at,i*0.45-0.4,victim); });
  d.guns[victim]=noGuns();
}
function armorOf(id){ var d=df(); return d.armor[id]||(d.armor[id]=noArmor()); }
/* Host: wears the target's armour down and returns the damage that gets through. */
export function dfArmor(id,dmg,weapon,head){
  var hit=throughArmor(dmg,weapon,!!head,armorOf(id));
  df().armor[id]=hit.armor;
  return hit.health;
}
/* ---- guns on the ground (host) ---- */
function gunsOf(id){ var d=df(); return d.guns[id]||(d.guns[id]=noGuns()); }
function heldBy(id){ return id===me()?S.G.weapon:(NET.players[id]||{}).weapon; }
function dropGun(gun,at,side,from){
  if (!at) return;
  var d=df(), x=at.x+side, z=at.z+side*0.6;
  d.drops.push({id:++dropId,gun:gun,x:x,y:groundHeightAt(at.x,at.z,at.y||0),z:z,from:from,t:S.perfNow});
  if (d.drops.length>30) d.drops.shift();
}
function giveGun(id,gun){
  var d=df(), got=takeGun(gunsOf(id),gun,heldBy(id));
  d.guns[id]=got.guns;
  if (got.dropped!==null&&got.dropped!==PISTOL) dropGun(got.dropped,position(id),0,id);
}
var close=function(p,o,r){ return !!p&&Math.hypot(p.x-o.x,p.z-o.z)<r&&Math.abs((p.y||0)-o.y)<1.8; };
/* Walk over a gun with room for it and it is yours. */
function pickups(){
  var d=df();
  d.drops=d.drops.filter(function(o){
    var id=ids().filter(function(p){
      var g=gunsOf(p);
      return !stat(p).dead&&hasRoom(g,o.gun)&&!owns(g,o.gun)&&close(position(p),o,1.3)&&!(o.from===p&&(o.gift||S.perfNow-o.t<1.5));
    })[0];
    if (!id) return true;
    giveGun(id,o.gun);
    return false;
  });
}
/* Hands full: E trades the gun you are holding for one on the ground. */
function swapGun(id,which){
  var d=df(), o=d.drops.filter(function(x){ return x.id===which; })[0];
  if (!o||stat(id).dead||owns(gunsOf(id),o.gun)||!close(position(id),o,2.4)) return;
  d.drops=d.drops.filter(function(x){ return x!==o; });
  giveGun(id,o.gun);
}
function dropBomb(at){
  var b=df().bomb;
  b.carrier=null;
  if (at){ b.x=at.x; b.z=at.z; b.y=groundHeightAt(at.x,at.z,at.y||0); }
}
function endRound(side,why){
  var d=df();
  d.phase="over"; d.t=OVER_SECONDS; d.use={}; d.prog=0; d.who=null;
  d.score[side]++;
  ids().forEach(function(id){
    d.money[id]=pay(d.money[id]||0,teamOf(id)===side?WIN_MONEY:LOSS_MONEY);
  });
  announce(side==="ct"?"CT win the round":"T win the round",why);
}
function explode(){
  var b=df().bomb;
  netBroadcast({t:"dfBoom",x:b.x,y:b.y,z:b.z});
  boom(b.x,b.z,b.y);
  ids().forEach(function(id){
    var p=position(id);
    if (!p||stat(id).dead) return;
    var dist=Math.hypot(p.x-b.x,p.z-b.z);
    if (dist<18) applyDamage(id,id,Math.round(220*(1-dist/18)),{x:b.x,z:b.z},"bomb",false);
  });
}
function nextRound(){
  var d=df();
  var result=matchResult(d.score,d.round);
  if (result){ finish(result); return; }
  var half=d.round===HALF_ROUNDS;
  if (half){
    ids().forEach(function(id){
      d.teams[id]=d.teams[id]==="ct"?"t":"ct"; d.money[id]=START_MONEY;
      if (NET.players[id]) NET.players[id].team=d.teams[id];
    });
    d.score={ct:d.score.t,t:d.score.ct};
    netBroadcastRoster();
    announce("Half time","Switching sides");
  }
  startRound(half);
}
function finish(result){
  var d=df();
  var rows=standingsRows().map(function(r){ r.name=r.name+" ("+teamOf(r.id).toUpperCase()+")"; return r; });
  var title=(result==="draw"?"Draw":(result==="ct"?"Counter-Terrorists win":"Terrorists win"))+
    " "+d.score.ct+" : "+d.score.t;
  netBroadcast({t:"ffaOver",rows:rows,title:title});
  showOver(rows,title);
}

function hostTick(dt){
  var d=df(), b=d.bomb;
  if (b.carrier&&ids().indexOf(b.carrier)<0) dropBomb(null);    /* carrier left */
  var cp=b.carrier&&position(b.carrier);
  if (cp){ b.x=cp.x; b.y=cp.y||0; b.z=cp.z; }
  pickups();
  if (d.phase==="freeze"){
    d.t-=dt;
    if (d.t<=0){ d.phase="live"; d.t=ROUND_SECONDS; }
    return;
  }
  if (d.phase==="over"){
    d.t-=dt;
    if (d.t<=0) nextRound();
    return;
  }
  d.t-=dt;
  if (d.phase==="live"){
    if (!b.carrier&&!b.planted){
      var taker=alive("t").filter(function(id){
        var p=position(id); return p&&Math.hypot(p.x-b.x,p.z-b.z)<1.5&&Math.abs((p.y||0)-b.y)<2; })[0];
      if (taker){ b.carrier=taker; }
    }
    var c=b.carrier, p=c&&position(c), site=p&&defuseLayout(S.mapId).siteAt(p.x,p.z);
    if (c&&site&&d.use[c]&&!stat(c).dead){
      if (d.who!==c){ d.who=c; d.prog=0; }
      d.need=PLANT_SECONDS; d.prog+=dt;
      if (d.prog>=PLANT_SECONDS){
        b.planted=true; b.site=site; b.x=p.x; b.y=p.y||0; b.z=p.z; b.carrier=null;
        d.phase="planted"; d.t=BOMB_SECONDS; d.prog=0; d.who=null;
        d.money[c]=pay(d.money[c]||0,PLANT_MONEY);
        announce("Bomb planted","Site "+site+" — "+BOMB_SECONDS+" seconds");
      }
    } else { d.who=null; d.prog=0; }
  } else {
    var defuser=alive("ct").filter(function(id){
      var q=position(id); return d.use[id]&&q&&Math.hypot(q.x-b.x,q.z-b.z)<2.3&&Math.abs((q.y||0)-b.y)<2; });
    var who=defuser.indexOf(d.who)>=0?d.who:defuser[0];
    if (who){
      if (d.who!==who){ d.who=who; d.prog=0; }
      d.need=d.kit[who]?KIT_DEFUSE_SECONDS:DEFUSE_SECONDS; d.prog+=dt;
      if (d.prog>=d.need&&d.t>0){ b.planted=false; endRound("ct","Bomb defused by "+nameOf(who)); return; }
    } else { d.who=null; d.prog=0; }
  }
  var win=roundWinner({phase:d.phase,t:d.t,aliveT:alive("t").length,aliveCt:alive("ct").length,
    hadT:d.had.t,hadCt:d.had.ct});
  if (!win) return;
  var why=win==="ct"?(d.t<=0?"Time ran out":"Terrorists eliminated")
    :(d.phase==="planted"&&d.t<=0?"The bomb exploded":"Counter-Terrorists eliminated");
  if (d.phase==="planted"&&d.t<=0){ b.planted=false; explode(); }
  endRound(win,why);
}

/* ---- messages ---- */
export function dfHostMessage(id,msg){
  var d=df();
  if (msg.t==="dfTeam"){ setTeam(id,msg.team); return; }
  if (!d) return;
  if (msg.t==="dfUse") d.use[id]=!!msg.on;
  else if (msg.t==="dfBuy") sell(id,msg.item,!!msg.gift);
  else if (msg.t==="dfSwap") swapGun(id,msg.id|0);
}
export function dfGuestMessage(msg){
  if (msg.t==="dfBoom") boom(msg.x,msg.z,msg.y);
  else if (msg.t==="dfBought") bought(msg.item,msg.gift);
}
function itemById(id){ return BUY_ITEMS.filter(function(i){ return i.id===id; })[0]; }
function priceFor(id,item){ return armorPrice(item,armorOf(id)); }
function hasItem(id,item){
  if (item.gun!==undefined) return owns(gunsOf(id),item.gun);
  if (item.id==="kit") return !!df().kit[id];
  return !item.nade&&armorOwned(item.id,armorOf(id));
}
/* Host. A gift is a gun put on the ground for a team-mate instead of in your hands. */
function sell(id,itemId,gift){
  var d=df(), item=itemById(itemId);
  if (!item||stat(id).dead) return;
  if (!(d.phase==="freeze"||(d.phase==="live"&&ROUND_SECONDS-d.t<BUY_SECONDS))) return;
  if (item.ctOnly&&teamOf(id)!=="ct") return;
  gift=gift&&item.gun!==undefined&&item.gun!==ZEUS;
  if (!gift&&hasItem(id,item)) return;
  var price=priceFor(id,item);
  if ((d.money[id]||0)<price) return;
  d.money[id]-=price;
  if (item.id==="kit") d.kit[id]=true;
  if (item.id==="vest") d.armor[id]={points:100,helmet:armorOf(id).helmet};
  if (item.id==="helmet") d.armor[id]={points:100,helmet:true};
  if (gift){ dropGun(item.gun,position(id),0.6,id); d.drops[d.drops.length-1].gift=true; }
  else if (item.gun!==undefined) giveGun(id,item.gun);
  if (id===me()) bought(item.id,gift); else netSendTo(id,{t:"dfBought",item:item.id,gift:gift});
}
function bought(itemId,gift){
  var item=itemById(itemId), G=S.G;
  if (!item||!G) return;
  if (!gift) noteBought(item.id);
  if (gift) showKillPop(item.name+" dropped for a team-mate");
  else if (item.gun!==undefined){
    equipNext=item.gun;
  } else if (item.nade){ G.nades[item.nade]++; G.nadeSel=item.nade; }
  sfx.pickup(); updateHUD(); updateWeaponUI(); renderBuyMenu();
}

/* ---- local player ---- */
export function dfSpawn(m){
  var G=S.G;
  NET.dead=false; NET.downed=false; viewmodel.visible=true;
  S.player.pos.set(m.x,spawnHeight(S.mapId,m.x,m.z),m.z); S.player.vel.set(0,0,0); S.player.vy=0;
  S.player.yaw=m.yaw; S.player.pitch=0; S.player.grounded=true; S.player.eyeH=1.62;
  S.player.hp=S.player.maxhp=100; S.player.armor=0; S.player.hurtT=0;
  if (m.fresh){          /* died last round: back to the pistol */
    G.unlocked=WEAPONS.map(function(w,i){ return i===PISTOL||i===KNIFE; });
    G.weapon=G.prevWeapon=PISTOL; df().guns[me()]=noGuns(); equipNext=null; G.nades=startNades(); G.nades.he=0; G.nades.flash=0;
  }
  WEAPONS.forEach(function(w,i){ G.ammo[i]=magSize(i); G.reserve[i]=Infinity; });
  G.reloadT=0; G.punchYaw=0; G.punchPitch=0; G.recoilIdx=0; G.slideT=0; G.zoom=0;
  clearNades();
  $("respawn").classList.add("hidden");
  updateHUD(); updateWeaponUI();
}
function canBuy(){
  var d=df();
  return !!d&&!NET.dead&&(d.phase==="freeze"||(d.phase==="live"&&ROUND_SECONDS-d.t<BUY_SECONDS));
}
function buySeconds(){
  var d=df();
  return d.phase==="freeze"?d.t+BUY_SECONDS:d.phase==="live"?BUY_SECONDS-(ROUND_SECONDS-d.t):0;
}
/* opts.gift buys a gun for a team-mate; opts.quiet leaves out the reasons for a no. */
function buy(itemId,opts){
  var item=itemById(itemId), d=df(), say=opts.quiet?function(){}:showKillPop;
  if (!item||!canBuy()) return;
  if (!(opts.gift&&item.gun!==undefined)&&hasItem(me(),item)) return;
  if (item.nade&&!canCarry(S.G.nades,item.nade)){ say("You cannot carry another"); return; }
  if ((d.money[me()]||0)<priceFor(me(),item)){ say("Not enough money"); return; }
  if (authority()) sell(me(),item.id,!!opts.gift); else netSend({t:"dfBuy",item:item.id,gift:!!opts.gift});
}
export function initDefuse(){
  initBuyMenu({seconds:buySeconds,buy:buy,side:function(){ return teamOf(me()); },
    money:function(){ return df().money[me()]||0; },
    owned:function(id){ return hasItem(me(),itemById(id)); },
    price:function(item){ return priceFor(me(),item); }});
  wireBuyMenu();
}
/* Returns true when the key was for the buy menu or a weapon slot. */
export function dfKey(k){
  if (k==="b"){
    if (buyMenuOpen()) closeBuyMenu(true);
    else if (canBuy()) openBuyMenu();
    else showKillPop("Buy time is over");
    return true;
  }
  if (buyMenuKey(k)) return true;
  if (k<"0"||k>"9"||k.length>1) return false;
  if (NET.dead) return true;
  var nades=nadeCount(S.G.nades), to=slotWeapon(gunsOf(me()),k,nades,S.G.weapon);
  if (k==="4"&&S.G.weapon===NADE&&nades){ cycleNade(); updateWeaponUI(); }     /* again: the next kind */
  else if (to!==null){
    if (to===NADE&&!S.G.nades[S.G.nadeSel]) cycleNade();
    switchWeapon(to);
  } else if (k==="4") showKillPop("No grenades");
  return true;
}
export function dfWheel(dir){ return nextSlot(gunsOf(me()),S.G.weapon,dir,nadeCount(S.G.nades)); }
/* After a throw: keep the next grenade ready, or go back to a gun when the last one is gone. */
export function afterThrow(){
  var G=S.G;
  if (G.weapon!==NADE) return;
  if (nadeCount(G.nades)) return;
  G.weapon=G.unlocked[G.prevWeapon]&&G.prevWeapon!==NADE?G.prevWeapon:bestGun(gunsOf(me()));
  G.unlocked[NADE]=false; updateWeaponUI();
}
/* The host's list of who carries what is the truth; bring our own gun rack in line with it. */
function syncGuns(){
  var G=S.G, g=gunsOf(me()), changed=false;
  WEAPONS.forEach(function(w,i){
    var has=i===KNIFE||(i===NADE?nadeCount(G.nades)>0:owns(g,i));
    if (has===!!G.unlocked[i]) return;
    changed=true; G.unlocked[i]=has;
    if (!has){
      if (G.weapon===i){ G.weapon=bestGun(g); G.switchT=0.34; G.reloadT=0; G.ads=0; }
      return;
    }
    if (i===NADE) return;
    G.ammo[i]=magSize(i); G.reserve[i]=Infinity;
    if (equipNext===i||(equipNext===null&&(g.primary===i||(g.pistol===i&&G.weapon===PISTOL)))){
      G.prevWeapon=G.weapon; G.weapon=i; G.switchT=0.34; G.reloadT=0;
    } else showKillPop(WEAPONS[i].name+" — press "+(g.primary===i?1:g.pistol===i?2:i===ZEUS?"3 twice":5));
    if (equipNext===null) sfx.pickup();
    equipNext=null;
  });
  if (changed){ updateWeaponUI(); netSendStats(); renderBuyMenu(); }
}
/* The weapon list on the right of the screen: [key, text, in hand]. */
export function dfSlots(){
  var G=S.G, g=gunsOf(me()), name=function(i){ return i===null?"—":WEAPONS[i].name; };
  var nades=NADE_KINDS.filter(function(k){ return G.nades[k]>0; }).map(function(k){
    var t=NADE_NAMES[k]+(G.nades[k]>1?" ×"+G.nades[k]:"");
    return k===G.nadeSel?"<u>"+t+"</u>":t; }).join(" ");
  return [[1,name(g.primary),g.primary!==null&&G.weapon===g.primary],[2,name(g.pistol),G.weapon===g.pistol],
    [3,g.zeus?(G.weapon===ZEUS?"Knife <u>Zeus</u>":"Knife Zeus"):"Knife",G.weapon===KNIFE||G.weapon===ZEUS],[4,nades||"—",G.weapon===NADE],[5,name(g.extra),g.extra!==null&&G.weapon===g.extra]];
}

function boom(x,z,y){
  sfx.boom();
  var glow=glowSprite("rgba(255,170,70,1)",26,1); glow.position.set(x,(y||0)+2,z); scene.add(glow);
  S.tempGlows.push({sprite:glow,t:0,life:1.2});
}
function drawBomb(dt){
  var d=df(), b=d.bomb;
  if (!bombMesh){
    bombMesh=new THREE.Group();
    bombMesh.add(new THREE.Mesh(new THREE.BoxGeometry(0.5,0.2,0.34),
      new THREE.MeshStandardMaterial({color:0x3a4030,roughness:0.7})));
    var lamp=glowSprite("rgba(255,40,30,1)",0.7,0.9); lamp.position.y=0.22; bombMesh.add(lamp);
    bombMesh.userData.lamp=lamp; scene.add(bombMesh);
  }
  bombMesh.visible=b.planted||(!b.carrier&&d.phase!=="over"&&d.had.t>0);
  bombMesh.position.set(b.x,groundHeightAt(b.x,b.z,b.y||0)+0.12,b.z);
  if (!b.planted){ bombMesh.userData.lamp.visible=true; return; }
  beepT-=dt;
  if (beepT<=0){ beepT=clamp(d.t/30,0.14,1); sfx.hit(); }
  bombMesh.userData.lamp.visible=beepT>0.07;
}
var specEye=1.62;
/* Dead players ride along with a living team-mate. */
function spectate(){
  var mine=teamOf(me());
  var who=ids().filter(function(id){ return id!==me()&&teamOf(id)===mine&&!stat(id).dead&&NET.avatars[id]; })[0];
  Object.keys(NET.avatars).forEach(function(id){ NET.avatars[id].group.visible=!(NET.dead&&id===who); });
  S.spec=null;
  if (!NET.dead) return;
  $("respawn-in").textContent=who?"Watching "+nameOf(who):"Waiting for the next round";
  if (!who) return;
  var pose=NET.avatars[who].pose;
  if (!pose) return;
  /* only the camera moves: your own body stays where it fell */
  specEye+=((NET.players[who].crouch?1.08:1.62)-specEye)*0.2;
  S.spec={x:pose.x,y:pose.y+specEye,z:pose.z,yaw:pose.yaw,pitch:pose.pitch};
}
export function dfTick(dt){
  var d=df();
  if (!d) return;
  if (authority()&&!S.ffa.over) hostTick(dt);
  else if (!authority()) d.t=Math.max(0,d.t-dt);
  var id=me(), b=d.bomb, p=S.player.pos;
  if (d.round!==lastRound){ lastRound=d.round; clearNades(); }
  if (d.phase!==lastPhase){
    lastPhase=d.phase;
    if (d.phase==="freeze") showKillPop("Buy time — press B");
  }
  if (!canBuy()) closeBuyMenu(!NET.dead);
  buyMenuRound(d.round); buyClock();
  var arm=NET.dead?0:armorOf(id).points;
  if (arm!==S.player.armor){ S.player.armor=arm; updateHUD(); renderBuyMenu(); }

  var can="";
  if (!NET.dead&&d.phase==="live"&&b.carrier===id&&defuseLayout(S.mapId).siteAt(p.x,p.z)&&S.player.grounded) can="plant";
  if (!NET.dead&&d.phase==="planted"&&teamOf(id)==="ct"&&Math.hypot(p.x-b.x,p.z-b.z)<2.2&&Math.abs(p.y-b.y)<2) can="defuse";
  var near=null;
  if (!NET.dead){
    syncGuns();
    S.G.meleeT=Math.max(0,S.G.meleeT-dt);
    if (!can) near=d.drops.filter(function(o){
      var g=gunsOf(id); return !owns(g,o.gun)&&!hasRoom(g,o.gun)&&close(p,o,1.9); })[0];
    if (S.G.ammo[ZEUS]===0){          /* the taser charges itself, in hand or not */
      S.G.zeusT=(S.G.zeusT||WEAPONS[ZEUS].recharge)-dt;
      if (S.G.zeusT<=0){ S.G.zeusT=0; S.G.ammo[ZEUS]=1; updateWeaponUI(); }
    } else S.G.zeusT=0;
  }
  if (near&&keys["e"]&&!useHeld){
    if (authority()) swapGun(id,near.id); else netSend({t:"dfSwap",id:near.id});
    equipNext=near.gun;
  }
  useHeld=!!keys["e"];
  drawDrops(d.drops);
  var want=!!(can&&keys["e"]);
  if (want!==sentUse){
    sentUse=want;
    if (authority()) d.use[id]=want; else netSend({t:"dfUse",on:want});
  }
  S.holdStill=want||d.phase==="freeze";
  drawBomb(dt);
  spectate();

  var prompt=$("df-prompt"), text="";
  if (can) text="Hold E to "+can+(can==="plant"?" the bomb":(d.kit[id]?" (kit)":""));
  else if (near) text="Press E to swap "+WEAPONS[gunToReplace(gunsOf(id),near.gun,S.G.weapon)].name+" for "+WEAPONS[near.gun].name;
  else if (b.carrier===id&&d.phase!=="over") text="You have the bomb — plant it at A or B";
  prompt.textContent=text; prompt.classList.toggle("hidden",!text);
  var bar=$("df-bar"), mine=d.who===id;
  bar.classList.toggle("hidden",!mine);
  if (mine) bar.firstElementChild.style.width=clamp(d.prog/d.need*100,0,100)+"%";
  var money=$("df-money");
  money.classList.remove("hidden");
  money.textContent="$"+(d.money[id]||0);
  if (money._v!==money.textContent){ money._v=money.textContent; renderBuyMenu(); }
}
export function dfHud(){
  var d=df(), t=Math.max(0,Math.ceil(d.t));
  var clock=d.phase==="planted"?"BOMB "+t:Math.floor(t/60)+":"+("0"+t%60).slice(-2);
  $("ffa-time").textContent=clock;
  $("ffa-goal").textContent="CT "+d.score.ct+"  ·  "+d.score.t+" T  ·  "+
    (d.phase==="freeze"?"Buy time":"Round "+d.round)+"  ·  you are "+teamOf(me()).toUpperCase();
  var board=$("ffa-board"); board.textContent="";
  ["ct","t"].forEach(function(side){
    ids().filter(function(id){ return teamOf(id)===side; }).forEach(function(id){
      var s=stat(id), row=document.createElement("div");
      row.className="side-"+side+(id===me()?" you":"")+(s.dead?" out":"");
      var n=document.createElement("span"), k=document.createElement("b");
      n.textContent=side.toUpperCase()+" · "+nameOf(id)+(d.bomb.carrier===id&&teamOf(me())==="t"?" 💣":"");
      k.textContent=s.kills;
      row.appendChild(n); row.appendChild(k); board.appendChild(row);
    });
  });
}
