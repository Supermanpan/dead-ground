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
import { clearNades } from "../combat/grenades.js";
import { keys } from "../input/input.js";
import { announce, feedItem } from "../game/meta.js";
import { showKillPop, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { NET, netBroadcast, netBroadcastRoster, netSend, netSendTo } from "../net/common.js";
import { netRenderLobby } from "../net/lobby.js";
import { canCarry, startNades } from "../combat/nades";
import { applyDamage, ids, me, nameOf, position, showOver, standingsRows, stat } from "./ffa.js";
import { BOMB_SECONDS, BUY_ITEMS, BUY_SECONDS, DEFUSE_SECONDS, FREEZE_SECONDS, HALF_ROUNDS, KILL_MONEY,
  KIT_DEFUSE_SECONDS, LOSS_MONEY, OVER_SECONDS, PLANT_MONEY, PLANT_SECONDS, ROUND_SECONDS, START_MONEY,
  WIN_MONEY, canJoin, matchResult, pay, pickTeam, roundWinner } from "./defuseRules";
import { defuseLayout, spawnHeight } from "./layouts";
import { groundHeightAt } from "../world/zones.js";

var sentUse=false, buyOpen=false, bombMesh=null, beepT=0, lastPhase="", lastRound=0;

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
  sentUse=false; lastPhase=""; lastRound=0; closeBuy();
  S.holdStill=false;
  if (bombMesh) bombMesh.visible=false;
  ["df-prompt","df-bar","df-money"].forEach(function(i){ $(i).classList.add("hidden"); });
}
export function dfSetup(){
  dfReset();
  S.ffa.df={round:0,phase:"freeze",t:FREEZE_SECONDS,score:{ct:0,t:0},teams:{},money:{},kit:{},use:{},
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
  d.round++; d.phase="freeze"; d.t=FREEZE_SECONDS; d.use={}; d.prog=0; d.who=null;
  var count={ct:0,t:0};
  ids().forEach(function(id){
    var s=stat(id), side=d.teams[id]||(d.teams[id]="t");
    var fresh=wipe||s.dead||!s.spawned;
    if (fresh) d.kit[id]=false;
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
  d.teams[id]=pl.team; d.money[id]=START_MONEY;
  var s=stat(id); s.hp=0; s.dead=true; pl.dead=true;
  netSendTo(id,{t:"ffaKill",killer:id,victim:id,late:true});
  netBroadcastRoster();
}
export function dfOnKill(killer,victim){
  var d=df();
  if (killer!==victim&&!sameTeam(killer,victim)) d.money[killer]=pay(d.money[killer]||0,KILL_MONEY);
  d.kit[victim]=false; d.use[victim]=false;
  if (d.bomb.carrier===victim) dropBomb(position(victim));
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
  else if (msg.t==="dfBuy") sell(id,msg.item);
}
export function dfGuestMessage(msg){
  if (msg.t==="dfBoom") boom(msg.x,msg.z,msg.y);
  else if (msg.t==="dfBought") bought(msg.item);
}
function sell(id,itemId){
  var d=df(), item=BUY_ITEMS.filter(function(i){ return i.id===itemId; })[0];
  if (!item||stat(id).dead) return;
  if (!(d.phase==="freeze"||(d.phase==="live"&&ROUND_SECONDS-d.t<BUY_SECONDS))) return;
  if (item.ctOnly&&(teamOf(id)!=="ct"||d.kit[id])) return;
  if ((d.money[id]||0)<item.price) return;
  d.money[id]-=item.price;
  if (item.id==="kit") d.kit[id]=true;
  if (id===me()) bought(item.id); else netSendTo(id,{t:"dfBought",item:item.id});
}
function bought(itemId){
  var item=BUY_ITEMS.filter(function(i){ return i.id===itemId; })[0], G=S.G;
  if (!item||!G) return;
  if (item.gun!==undefined){
    G.unlocked[item.gun]=true; G.prevWeapon=G.weapon; G.weapon=item.gun;
    G.ammo[item.gun]=magSize(item.gun); G.reserve[item.gun]=Infinity;
    G.switchT=0.34; G.reloadT=0;
  } else if (item.nade){ G.nades[item.nade]++; G.nadeSel=item.nade; }
  sfx.pickup(); updateHUD(); updateWeaponUI(); renderBuy();
}

/* ---- local player ---- */
export function dfSpawn(m){
  var G=S.G;
  NET.dead=false; NET.downed=false; viewmodel.visible=true;
  S.player.pos.set(m.x,spawnHeight(S.mapId,m.x,m.z),m.z); S.player.vel.set(0,0,0); S.player.vy=0;
  S.player.yaw=m.yaw; S.player.pitch=0; S.player.grounded=true; S.player.eyeH=1.62;
  S.player.hp=S.player.maxhp=100; S.player.armor=0; S.player.hurtT=0;
  if (m.fresh){          /* died last round: back to the pistol */
    G.unlocked=WEAPONS.map(function(w,i){ return i===2; });
    G.weapon=G.prevWeapon=2; G.nades=startNades(); G.nades.he=0; G.nades.flash=0;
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
function buy(item){
  if (!canBuy()) return;
  var d=df();
  if (item.gun!==undefined&&S.G.unlocked[item.gun]) return;
  if (item.nade&&!canCarry(S.G.nades,item.nade)){ showKillPop("You cannot carry another"); return; }
  if ((d.money[me()]||0)<item.price){ showKillPop("Not enough money"); return; }
  if (authority()) sell(me(),item.id); else netSend({t:"dfBuy",item:item.id});
}
function items(){
  return BUY_ITEMS.filter(function(i){ return !i.ctOnly||teamOf(me())==="ct"; });
}
function renderBuy(){
  if (!buyOpen) return;
  var box=$("buylist"), d=df(), money=d.money[me()]||0;
  box.textContent="";
  items().forEach(function(item,i){
    var owned=item.gun!==undefined?S.G.unlocked[item.gun]:(item.id==="kit"&&d.kit[me()]);
    var b=document.createElement("button");
    b.type="button"; b.dataset.id=item.id; b.disabled=owned||money<item.price;
    b.textContent=(i+1)+"  "+item.name+"  —  "+(owned?"owned":"$"+item.price);
    b.addEventListener("click",function(){ buy(item); });
    box.appendChild(b);
  });
}
function openBuy(){
  if (!canBuy()){ showKillPop("Buy time is over"); return; }
  buyOpen=true; $("buymenu").classList.remove("hidden"); renderBuy();
}
function closeBuy(){ buyOpen=false; $("buymenu").classList.add("hidden"); }
/* Returns true when the key was for the buy menu. */
export function dfKey(k){
  if (k==="b"){ if (buyOpen) closeBuy(); else openBuy(); return true; }
  if (!buyOpen) return false;
  if (k>="1"&&k<="9"){ var item=items()[Number(k)-1]; if (item) buy(item); return true; }
  return false;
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
  if (!canBuy()&&buyOpen) closeBuy();

  var can="";
  if (!NET.dead&&d.phase==="live"&&b.carrier===id&&defuseLayout(S.mapId).siteAt(p.x,p.z)&&S.player.grounded) can="plant";
  if (!NET.dead&&d.phase==="planted"&&teamOf(id)==="ct"&&Math.hypot(p.x-b.x,p.z-b.z)<2.2&&Math.abs(p.y-b.y)<2) can="defuse";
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
  else if (b.carrier===id&&d.phase!=="over") text="You have the bomb — plant it at A or B";
  prompt.textContent=text; prompt.classList.toggle("hidden",!text);
  var bar=$("df-bar"), mine=d.who===id;
  bar.classList.toggle("hidden",!mine);
  if (mine) bar.firstElementChild.style.width=clamp(d.prog/d.need*100,0,100)+"%";
  var money=$("df-money");
  money.classList.remove("hidden");
  money.textContent="$"+(d.money[id]||0);
  if (buyOpen&&money._v!==money.textContent){ money._v=money.textContent; renderBuy(); }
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
