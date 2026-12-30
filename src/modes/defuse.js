import { untag } from "../entities/player.js";
import { clearBlood } from "../render/blood.js";
import { keyName } from "../input/keybinds";
/* Bomb defusal. The host owns teams, rounds, money and the bomb; ffa.js still owns
   health and hits. Everyone else is told the whole round state ten times a second. */
import * as THREE from "three";
import { addItem } from "../render/items.js";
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
import { BOMB_SECONDS, BUY_CATEGORIES, BUY_ITEMS, BUY_SECONDS, autoBuy, DEFUSE_SECONDS, FREEZE_SECONDS, HALF_ROUNDS, LOSS_START,
  KIT_DEFUSE_SECONDS, TEAM_KILL_MONEY, OVER_SECONDS, PLANT_MONEY, PLANT_SECONDS, ROUND_SECONDS, START_MONEY,
  canJoin, killMoney, matchResult, nextStep, pay, roundPay, pickTeam, roundWinner } from "./defuseRules";
import { defuseLayout, spawnHeight } from "./layouts";
import { PISTOL, KNIFE, NADE, bestGun, gunToReplace, hasRoom, noGuns, owns, takeGun, withoutGun } from "./loadout";
import { restGun } from "../combat/restGun.js";
import { canCarry, nadeCount, startNades } from "../combat/nades";
import { clearNades } from "../combat/grenades.js";
import { ZEUS } from "../game/arsenal";
import { buyClock, buyMenuNewMatch, buyMenuRound, closeBuyMenu, noteBought, registerShop, renderBuyMenu } from "./buyMenu.js";
import { chargeZeus } from "./ffaBuy.js";
import { mostValuable } from "./scoreRules";
import { drawDrops, fairSpot, tossSpot } from "./drops.js";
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
  ["df-prompt","df-bar","df-money","df-paid"].forEach(function(i){ $(i).classList.add("hidden"); });
}
export function dfSetup(){
  buyMenuNewMatch();
  dfReset();
  S.ffa.df={hist:[],loss:{ct:LOSS_START,t:LOSS_START},round:0,phase:"freeze",t:FREEZE_SECONDS,score:{ct:0,t:0},teams:{},money:{},kit:{},dot:{},use:{},guns:{},mags:{},drops:[],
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
/* ---- money (host) ---- */
var earned={}, paidT=0;
/* Pays someone, and remembers what for until the round is over. */
function earn(id,why,amount){
  var d=df(), list=earned[id]||(earned[id]=[]), had=list.filter(function(e){ return e[0]===why; })[0];
  d.money[id]=pay(d.money[id]||0,amount);
  if (had) had[1]+=amount; else list.push([why,amount]);
}
/* A line on what this round earned you and why. */
function showPaid(list){
  var box=$("df-paid"), sum=0;
  box.textContent="";
  list.forEach(function(e){ sum+=e[1]; });
  var b=document.createElement("b"); b.textContent="+$"+sum; box.appendChild(b);
  list.forEach(function(e){ var s=document.createElement("span"); s.textContent=e[0]+" $"+e[1]; box.appendChild(s); });
  box.classList.remove("hidden"); paidT=OVER_SECONDS;
}
function startRound(wipe){
  var d=df(); earned={};
  d.round++; d.phase="freeze"; d.t=FREEZE_SECONDS; d.use={}; d.prog=0; d.who=null; d.drops=[];
  var count={ct:0,t:0};
  ids().forEach(function(id){
    var s=stat(id), side=d.teams[id]||(d.teams[id]="t");
    var fresh=wipe||s.dead||!s.spawned;
    if (fresh){ d.kit[id]=false; d.dot[id]=false; d.guns[id]=noGuns(); d.mags[id]={}; }
    if (gunsOf(id).pistol===null) giveGun(id,PISTOL);          /* everyone starts a round with a pistol */
    if (d.money[id]===undefined) d.money[id]=START_MONEY;
    var map=defuseLayout(S.mapId);
    var cell=map.SPAWNS[side][count[side]++%map.SPAWNS[side].length];
    var x=map.cellX(cell[0]), z=map.cellZ(cell[1]);
    s.hp=100; s.dead=false; s.shield=0; s.spawned=true; s.by={}; s.roundKills=0; s.roundDmg=0;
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
  d.teams[id]=pl.team; d.money[id]=START_MONEY; d.guns[id]=noGuns();
  var s=stat(id); s.hp=0; s.dead=true; pl.dead=true;
  netSendTo(id,{t:"ffaKill",killer:id,victim:id,late:true});
  netBroadcastRoster();
}
/* Somebody went back to the lobby: they drop what they carry, and the round goes on without them. */
export function dfOnAway(id){
  if (!df()||!S.ffa.stats[id]) return;
  var s=stat(id), was=s.dead; s.dead=true; s.hp=0;
  if (!was) dfOnKill(id,id);
}
export function dfOnKill(killer,victim,weapon){
  var d=df();
  if (killer!==victim&&!sameTeam(killer,victim)){
    earn(killer,"Kills",killMoney(weapon));
    if (teamOf(victim)==="t") ids().forEach(function(id){ if (teamOf(id)==="ct") earn(id,"Team kills",TEAM_KILL_MONEY); });
  }
  d.kit[victim]=false; d.dot[victim]=false; d.use[victim]=false;
  if (d.bomb.carrier===victim) dropBomb(position(victim));
  var g=gunsOf(victim), at=position(victim);
  [g.primary,g.pistol].forEach(function(gun,i){ if (gun!==null&&gun!==PISTOL) dropGun(gun,at,i*0.45-0.4,victim); });
  d.guns[victim]=noGuns();
}
/* ---- guns on the ground (host) ---- */
function gunsOf(id){ var d=df(); return d.guns[id]||(d.guns[id]=noGuns()); }
/* mag: rounds left in it, when known. d.mags tells whoever picks a gun up what was in it. */
var rounds=function(n){ return typeof n==="number"&&isFinite(n)?Math.max(0,Math.floor(n)):null; };
function dropGun(gun,at,side,from,mag){
  if (!at) return;
  var d=df(), x=at.x+side, z=at.z+side*0.6;
  d.drops.push({id:++dropId,gun:gun,x:x,y:groundHeightAt(at.x,at.z,at.y||0),z:z,from:from,mag:rounds(mag),away:false,t:S.perfNow});
  if (d.drops.length>30) d.drops.shift();
}
/* mag is what is in it, oldMag what is in the one that makes room for it. */
function giveGun(id,gun,mag,oldMag){
  var d=df(), got=takeGun(gunsOf(id),gun);
  d.guns[id]=got.guns; d.mags[id]={}; d.mags[id][gun]=rounds(mag);
  if (got.dropped!==null&&got.dropped!==PISTOL) dropGun(got.dropped,position(id),0,id,oldMag);
}
/* Let go of on purpose: it lands a few steps ahead, for you or anyone else to take. */
function tossGun(id,m){
  var d=df(), g=gunsOf(id), gun=m.gun|0, at=position(id);
  if (!at||stat(id).dead||!owns(g,gun)) return;
  var spot=fairSpot(at,m.x,m.z);
  d.guns[id]=withoutGun(g,gun);
  dropGun(gun,{x:spot.x,y:at.y,z:spot.z},0,id,m.mag);
  d.drops[d.drops.length-1].o=[at.x,(at.y||0)+1.1,at.z];
}
export function dfDropHeld(){
  var i=S.G.weapon, spot=tossSpot(), msg={t:"dfDrop",gun:i,x:spot.x,z:spot.z,mag:S.G.ammo[i]};
  if (!owns(gunsOf(me()),i)) return;
  if (authority()) tossGun(me(),msg); else netSend(msg);
  sfx.swap();
}
/* Your own gun is not picked straight up again: only once you have stepped away from it. */
var tooSoon=function(o,id){ return o.from===id&&(o.gift||!o.away||S.perfNow-o.t<1); };
var close=function(p,o,r){ return !!p&&Math.hypot(p.x-o.x,p.z-o.z)<r&&Math.abs((p.y||0)-o.y)<1.8; };
/* Walk over a gun with room for it and it is yours. */
function pickups(){
  var d=df();
  d.drops=d.drops.filter(function(o){
    if (!o.away&&!close(position(o.from),o,1.8)) o.away=true;
    var id=ids().filter(function(p){
      var g=gunsOf(p);
      return !stat(p).dead&&hasRoom(g,o.gun)&&!owns(g,o.gun)&&close(position(p),o,1.3)&&!tooSoon(o,p);
    })[0];
    if (!id) return true;
    giveGun(id,o.gun,o.mag);
    return false;
  });
}
/* Hands full: E trades the gun you are holding for one on the ground. */
function swapGun(id,which,mag){
  var d=df(), o=d.drops.filter(function(x){ return x.id===which; })[0];
  if (!o||stat(id).dead||owns(gunsOf(id),o.gun)||!close(position(id),o,2.4)) return;
  d.drops=d.drops.filter(function(x){ return x!==o; });
  giveGun(id,o.gun,o.mag,mag);
}
function dropBomb(at){
  var b=df().bomb;
  b.carrier=null;
  if (at){ b.x=at.x; b.z=at.z; b.y=groundHeightAt(at.x,at.z,at.y||0); }
}
/* how: elim, bomb, defuse or time. hero planted or defused the bomb that won it. */
function endRound(side,why,how,hero){
  var d=df();
  d.hist.push(side+":"+how);
  var mvp=mostValuable(ids().filter(function(id){ return teamOf(id)===side; }).map(function(id){
    var s=stat(id); return {id:id,kills:s.roundKills,damage:s.roundDmg}; }),hero);
  if (mvp) stat(mvp).mvps++;
  d.phase="over"; d.t=OVER_SECONDS; d.use={}; d.prog=0; d.who=null;
  d.score[side]++;
  ids().forEach(function(id){
    var mine=teamOf(id);
    roundPay({won:mine===side,how:how,side:mine,alive:!stat(id).dead,step:d.loss[mine]}).forEach(function(e){ earn(id,e[0],e[1]); });
    if (id===me()) showPaid(earned[id]); else netSendTo(id,{t:"dfPaid",list:earned[id]});
  });
  ["ct","t"].forEach(function(s){ d.loss[s]=nextStep(d.loss[s],s===side); });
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
    d.score={ct:d.score.t,t:d.score.ct}; d.loss={ct:LOSS_START,t:LOSS_START};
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
        b.planted=true; b.by=c; b.site=site; b.x=p.x; b.y=p.y||0; b.z=p.z; b.carrier=null;
        d.phase="planted"; d.t=BOMB_SECONDS; d.prog=0; d.who=null;
        earn(c,"Planted the bomb",PLANT_MONEY);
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
      if (d.prog>=d.need&&d.t>0){ b.planted=false; earn(who,"Defused the bomb",PLANT_MONEY); endRound("ct","Bomb defused by "+nameOf(who),"defuse",who); return; }
    } else { d.who=null; d.prog=0; }
  }
  var win=roundWinner({phase:d.phase,t:d.t,aliveT:alive("t").length,aliveCt:alive("ct").length,
    hadT:d.had.t,hadCt:d.had.ct});
  if (!win) return;
  var why=win==="ct"?(d.t<=0?"Time ran out":"Terrorists eliminated")
    :(d.phase==="planted"&&d.t<=0?"The bomb exploded":"Counter-Terrorists eliminated");
  var blown=d.phase==="planted"&&d.t<=0;
  if (blown){ b.planted=false; explode(); }
  endRound(win,why,blown?"bomb":win==="ct"&&d.t<=0?"time":"elim",blown?b.by:null);
}

/* ---- messages ---- */
export function dfHostMessage(id,msg){
  var d=df();
  if (msg.t==="dfTeam"){ setTeam(id,msg.team); return; }
  if (!d) return;
  if (msg.t==="dfUse") d.use[id]=!!msg.on;
  else if (msg.t==="dfBuy") sell(id,msg.item,!!msg.gift,msg.mag);
  else if (msg.t==="dfSwap") swapGun(id,msg.id|0,msg.mag);
  else if (msg.t==="dfDrop") tossGun(id,msg);
}
export function dfGuestMessage(msg){
  if (msg.t==="dfBoom") boom(msg.x,msg.z,msg.y);
  else if (msg.t==="dfBought") bought(msg.item,msg.gift);
  else if (msg.t==="dfPaid") showPaid((Array.isArray(msg.list)?msg.list:[]).slice(0,9).map(function(e){ return [String(e[0]).slice(0,40),Number(e[1])||0]; }));
}
function itemById(id){ return BUY_ITEMS.filter(function(i){ return i.id===id; })[0]; }
function hasItem(id,item){
  if (item.gun!==undefined) return owns(gunsOf(id),item.gun);
  return item.sight?!!df().dot[id]:item.id==="kit"&&!!df().kit[id];
}
/* Host. A gift is a gun put on the ground for a team-mate instead of in your hands. */
function sell(id,itemId,gift,mag){
  var d=df(), item=itemById(itemId);
  if (!item||stat(id).dead) return;
  if (!(d.phase==="freeze"||(d.phase==="live"&&ROUND_SECONDS-d.t<BUY_SECONDS))) return;
  if (item.ctOnly&&teamOf(id)!=="ct") return;
  gift=gift&&item.gun!==undefined&&item.gun!==ZEUS;
  if (!gift&&hasItem(id,item)) return;
  if ((d.money[id]||0)<item.price) return;
  d.money[id]-=item.price;
  if (item.id==="kit") d.kit[id]=true;
  if (item.sight) d.dot[id]=true;
  if (gift){ dropGun(item.gun,position(id),0.6,id); d.drops[d.drops.length-1].gift=true; }
  else if (item.gun!==undefined) giveGun(id,item.gun,null,mag);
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
  var G=S.G; untag(); clearBlood();
  NET.dead=false; NET.downed=false; viewmodel.visible=true;
  S.player.pos.set(m.x,spawnHeight(S.mapId,m.x,m.z),m.z); S.player.vel.set(0,0,0); S.player.vy=0;
  S.player.yaw=m.yaw; S.player.pitch=0; S.player.grounded=true; S.player.eyeH=1.62;
  S.player.hp=S.player.maxhp=100; S.player.armor=0; S.player.hurtT=0;
  if (m.fresh){          /* died last round: back to the pistol */
    G.unlocked=WEAPONS.map(function(w,i){ return i===PISTOL||i===KNIFE; });
    G.weapon=G.prevWeapon=PISTOL; df().guns[me()]=noGuns(); equipNext=null; G.nades=startNades(); G.nades.he=0; G.nades.flash=0;
  }
  WEAPONS.forEach(function(w,i){ G.ammo[i]=magSize(i); G.reserve[i]=Infinity; });
  G.reloadT=0; restGun(); G.slideT=0; G.zoom=0;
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
function buy(item,opts){
  var d=df(), say=opts.quiet?function(){}:showKillPop;
  if (!item||!canBuy()) return;
  if (!(opts.gift&&item.gun!==undefined)&&hasItem(me(),item)) return;
  if (item.nade&&!canCarry(S.G.nades,item.nade)){ say("You cannot carry another"); return; }
  if ((d.money[me()]||0)<item.price){ say("Not enough money"); return; }
  var out=item.gun===undefined?null:gunToReplace(gunsOf(me()),item.gun), mag=out===null?null:S.G.ammo[out];
  if (authority()) sell(me(),item.id,!!opts.gift,mag); else netSend({t:"dfBuy",item:item.id,gift:!!opts.gift,mag:mag});
}
var myMoney=function(){ return df().money[me()]||0; };
export function initDefuse(){
  registerShop("defuse",{extras:true,buy:buy,
    categories:function(){ return BUY_CATEGORIES; },
    items:function(){ return BUY_ITEMS.filter(function(i){ return !i.ctOnly||teamOf(me())==="ct"; }); },
    card:function(item){
      var owned=hasItem(me(),item), price=item.price;
      return {label:owned?"Owned":"$"+price,owned:owned,off:owned||myMoney()<price};
    },
    auto:function(){
      autoBuy(myMoney(),teamOf(me()),function(id){ return hasItem(me(),itemById(id)); })
        .forEach(function(id){ buy(itemById(id),{quiet:true}); });
    },
    money:function(){ return "$"+myMoney(); },
    clock:function(){
      var t=Math.max(0,Math.ceil(buySeconds()));
      return ["Buy time left",Math.floor(t/60)+":"+("0"+t%60).slice(-2)];
    },
    hint:"Hold Ctrl (⌘ on Mac) and click a gun to buy it for a team-mate",
    color:function(){ return teamOf(me())==="ct"?"#2f6fe0":"#e08a2a"; },
    blocked:function(){ return canBuy()?false:"Buy time is over"; }});
}
/* The host's list of who carries what is the truth; bring our own gun rack in line with it. */
function syncGuns(){
  var d=df(), G=S.G, g=gunsOf(me()), changed=false;
  WEAPONS.forEach(function(w,i){
    var has=i===KNIFE||(i===NADE?nadeCount(G.nades)>0:owns(g,i));
    if (has===!!G.unlocked[i]) return;
    changed=true; G.unlocked[i]=has;
    if (!has){
      if (G.weapon===i){ G.weapon=bestGun(g); G.switchT=0.34; G.reloadT=0; G.ads=0; }
      return;
    }
    if (i===NADE) return;
    var left=(d.mags[me()]||{})[i];                 /* a gun off the ground has what was left in it */
    G.ammo[i]=typeof left==="number"?Math.min(left,magSize(i)):magSize(i); G.reserve[i]=Infinity;
    if (equipNext===i||(equipNext===null&&(g.primary===i||(g.pistol===i&&(G.weapon===PISTOL||G.weapon===KNIFE&&g.primary===null))))){
      G.prevWeapon=G.weapon; G.weapon=i; G.switchT=0.34; G.reloadT=0;
    } else showKillPop(WEAPONS[i].name+" — press "+(g.primary===i?keyName("1"):g.pistol===i?keyName("2"):keyName("3")+" twice"));
    if (equipNext===null) sfx.pickup();
    equipNext=null;
  });
  if (changed){ updateWeaponUI(); netSendStats(); renderBuyMenu(); }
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
    if (!addItem("c4",bombMesh,{at:[0,-0.065,0],shadow:true})) bombMesh.add(new THREE.Mesh(new THREE.BoxGeometry(0.5,0.2,0.34),
      new THREE.MeshStandardMaterial({color:0x3a4030,roughness:0.7})));
    var lamp=glowSprite("rgba(255,40,30,1)",0.5,0.9); lamp.position.set(-0.1,0.03,-0.14); bombMesh.add(lamp);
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
  if (paidT>0&&(paidT-=dt)<=0) $("df-paid").classList.add("hidden");
  if (d.round!==lastRound){ lastRound=d.round; clearNades(); }
  if (d.phase!==lastPhase){
    lastPhase=d.phase;
    if (d.phase==="freeze") showKillPop("Buy time — press "+keyName("b"));
  }
  if (!canBuy()) closeBuyMenu(!NET.dead);
  buyMenuRound(d.round); buyClock();

  var can="";
  if (!NET.dead&&d.phase==="live"&&b.carrier===id&&defuseLayout(S.mapId).siteAt(p.x,p.z)&&S.player.grounded) can="plant";
  if (!NET.dead&&d.phase==="planted"&&teamOf(id)==="ct"&&Math.hypot(p.x-b.x,p.z-b.z)<2.2&&Math.abs(p.y-b.y)<2) can="defuse";
  var near=null;
  if (!NET.dead){
    syncGuns();
    S.G.meleeT=Math.max(0,S.G.meleeT-dt);
    if (!can) near=d.drops.filter(function(o){
      var g=gunsOf(id); return !owns(g,o.gun)&&(!hasRoom(g,o.gun)||(tooSoon(o,id)&&!o.gift))&&close(p,o,1.9); })[0];
    chargeZeus(dt);
  }
  var old=near?gunToReplace(gunsOf(id),near.gun):null, oldMag=old===null?null:S.G.ammo[old];
  if (near&&keys["e"]&&!useHeld){
    if (authority()) swapGun(id,near.id,oldMag); else netSend({t:"dfSwap",id:near.id,mag:oldMag});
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
  if (can) text="Hold "+keyName("e")+" to "+can+(can==="plant"?" the bomb":(d.kit[id]?" (kit)":""));
  else if (near) text="Press "+keyName("e")+(old===null?" to pick up ":" to swap "+WEAPONS[old].name+" for ")+WEAPONS[near.gun].name;
  else if (b.carrier===id&&d.phase!=="over") text="You have the bomb — plant it at "+Object.keys(defuseLayout(S.mapId).SITES).join(" or ");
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
