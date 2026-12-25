/* The free-for-all match. The host (or a lone explorer) owns health, scores, spawns and
   the clock; everyone moves and aims for themselves and reports their own hits. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { $, clamp } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { obstacles } from "../render/renderer.js";
import { viewmodel } from "../render/guns.js";
import { isPvp } from "../core/state.js";
import { hitBody } from "../combat/bodyHit.js";
import { rayBox } from "../game/collision.js";
import { WEAPONS } from "../game/state.js";
import { magSize } from "../game/upgrades.js";
import { exitLock } from "../input/input.js";
import { showKillPop, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { feedItem } from "../game/meta.js";
import { lobbyCountdown } from "../game/flow.js";
import { netWarmCharacters } from "../net/players.js";
import { armorApply, armorDraw, armorHost, armorReady, armorStart, armorState, armorStop } from "./armorSpots.js";
import { arenaTick } from "./arena.js";
import { closeBuyMenu } from "./buyMenu.js";
import { chargeZeus, ffaEquip, ffaKitSpawned, ffaKitStart } from "./ffaBuy.js";
import { noArmor, throughArmor } from "./defuseRules";
import { cleanWear } from "./freeKit";
import { NET, netBroadcast, netSend, netSendTo } from "../net/common.js";
import { camera } from "../render/renderer.js";
import { clearDamageDir, showDamageFrom } from "../ui/damageDir.js";
import { ffaSpawns, layoutFor, spawnHeight } from "./layouts";
import { dfArmor, dfHud, dfLateJoin, dfOnKill, dfReset, dfSetup, dfSpawn, dfStartMatch, dfTick, dfGuestMessage, isDefuse, sameTeam, teamOf } from "./defuse.js";
import { BACKSTAB, BLAST_RADIUS, KNIFE_REACH, MATCH_SECONDS, MAX_HP, REGEN_DELAY, REGEN_PER_SECOND, RESPAWN_SECONDS, SCORE_LIMIT,
  SPAWN_SHIELD, blastDamage, pickSpawn, pvpDamage, standings } from "./ffaRules";

var pending={};          /* this trigger pull: target -> pellets landed */
var sendT=0, hudT=0, respawnT=0, mapImage=null, mapFor=null;

export var me=function(){ return NET.myId||"p0"; };
var authority=function(){ return NET.mode!=="guest"; };
var active=function(){ return isPvp()&&S.G&&S.ffa; };
export function ids(){
  return NET.mode==="solo"?[me()]:Object.keys(NET.players);
}
export function stat(id){
  return S.ffa.stats[id]||(S.ffa.stats[id]={hp:MAX_HP,kills:0,deaths:0,dead:false,respawnT:0,
    shield:0,armor:noArmor(),wear:"",wore:false,lastHurt:-99,lastShot:{},lastBlast:0});
}
export function nameOf(id){
  if (id===me()) return NET.myName||"You";
  return NET.players[id]?NET.players[id].name:"Player";
}
export function position(id){
  if (id===me()) return {x:S.player.pos.x,y:S.player.pos.y,z:S.player.pos.z};
  var pl=NET.players[id];
  return pl?{x:pl.x,y:pl.y,z:pl.z}:null;
}

/* Called right after newGame(), in place of the first wave. */
export function ffaStart(){
  S.ffa={stats:{},time:MATCH_SECONDS,over:false};
  pending={}; sendT=0; hudT=0; respawnT=0;
  var G=S.G;
  G.stats.headMul=2;
  G.scopes={};
  if (NET.mode!=="solo") netWarmCharacters();       /* now, not in the middle of a round */
  if (isDefuse()) armorStop(); else { armorStart(); ffaKitStart(); }
  loadout();
  if (isDefuse()) dfSetup(); else dfReset();
  $("ffaover").classList.add("hidden");
  $("respawn").classList.add("hidden");
}
export function ffaStop(){
  if (S.ffa) dfReset();
  armorStop();
  Object.keys(NET.avatars).forEach(function(id){ NET.avatars[id].group.visible=true; });
  S.ffa=null; S.spec=null; NET.dead=false; clearDamageDir();
  $("ffaover").classList.add("hidden");
  $("respawn").classList.add("hidden");
}
function loadout(){
  var G=S.G;
  WEAPONS.forEach(function(w,i){ G.ammo[i]=magSize(i); G.reserve[i]=Infinity; });
  if (!isDefuse()) ffaEquip();
  G.reloadT=0; G.punchYaw=0; G.punchPitch=0; G.recoilIdx=0; G.slideT=0;
}

/* ---- spawning ---- */
export function ffaSpawnAll(){
  if (!active()||!authority()) return;
  if (isDefuse()){ dfStartMatch(); return; }
  ids().forEach(function(id){ ffaSpawn(id); });
}
export function ffaSpawn(id){
  if (!active()||!authority()) return;
  if (isDefuse()){ dfLateJoin(id); return; }
  var enemies=ids().filter(function(o){ return o!==id&&!stat(o).dead; }).map(position).filter(Boolean);
  var sp=pickSpawn(ffaSpawns(S.mapId),enemies,Math.random());
  var s=stat(id);
  s.hp=MAX_HP; s.dead=false; s.shield=SPAWN_SHIELD; s.respawnT=0;
  s.armor=s.wear?{points:100,helmet:s.wear==="helmet"}:noArmor(); s.wore=!!s.wear;
  var msg={t:"ffaSpawn",x:sp.x,z:sp.z,yaw:Math.atan2(sp.x,sp.z)};
  if (id===me()){ applySpawn(msg); return; }
  var pl=NET.players[id];
  if (pl){ pl.x=sp.x; pl.z=sp.z; pl.y=spawnHeight(S.mapId,sp.x,sp.z); pl.dead=false; pl.hp=MAX_HP; }
  netSendTo(id,msg);
}
function applySpawn(m){
  NET.dead=false; NET.downed=false;
  viewmodel.visible=true;
  S.player.pos.set(m.x,spawnHeight(S.mapId,m.x,m.z),m.z); S.player.vel.set(0,0,0); S.player.vy=0;
  S.player.yaw=m.yaw; S.player.pitch=0; S.player.grounded=true;
  S.player.hp=S.player.maxhp=MAX_HP; S.player.armor=0; S.player.hurtT=0;
  loadout();
  respawnT=0;
  $("respawn").classList.add("hidden");
  updateHUD(); updateWeaponUI();
  ffaKitSpawned();
}
/* Host: armour from the menu. One set per life, so it cannot be renewed in the middle of a fight. */
export function wearArmor(id,wear){
  if (!active()||isDefuse()||ids().indexOf(id)<0) return;
  var s=stat(id);
  s.wear=cleanWear(wear);
  if (!s.wear||s.dead||(s.wore&&s.armor.points<100)) return;
  s.wore=true; s.armor={points:100,helmet:s.wear==="helmet"};
}

/* Host: somebody walked over the armour on the ground. False when they already wear a full set. */
function takeArmor(id){
  var s=stat(id);
  if (s.dead||(s.armor.points>=100&&s.armor.helmet)) return false;
  s.armor={points:100,helmet:true};
  if (id===me()) gotArmor(); else netSendTo(id,{t:"ffaArmor"});
  return true;
}
function gotArmor(){ showKillPop("Armor and helmet"); sfx.shell(); sfx.swap(); }

/* ---- shooting ---- */
/* Nearest enemy this ray reaches, using where you see them (the shooter is favoured). */
export function ffaTrace(origin,dir,maxT,pad){
  if (!active()||S.ffa.over) return null;
  var best=null;
  Object.keys(NET.avatars).forEach(function(id){
    var pl=NET.players[id];
    if (id===me()||!pl||pl.dead||(isDefuse()&&sameTeam(id,me()))) return;
    var av=NET.avatars[id], on=hitBody("man:"+av.character,av,origin,dir,{pad:pad,skip:[av.gunG]});
    if (on&&on.t<maxT&&(!best||on.t<best.t)) best={id:id,t:on.t,head:on.head};
  });
  if (!best) return null;
  var rec=pending[best.id]||(pending[best.id]={heads:0,bodies:0});
  if (best.head) rec.heads++; else rec.bodies++;
  return best;
}
export function ffaFlush(w){
  if (!active()) return;
  Object.keys(pending).forEach(function(id){
    report({t:"ffaHit",target:id,weapon:w.id,heads:pending[id].heads,bodies:pending[id].bodies});
  });
  pending={};
}
/* Your own frag grenade went off: claim whoever it could see, yourself included. */
export function ffaBlast(at){
  if (!active()||S.ffa.over) return;
  var from=new THREE.Vector3(at.x,at.y+0.4,at.z);
  ids().forEach(function(id){
    var p=position(id);
    if (!p) return;
    var to=new THREE.Vector3(p.x,p.y+1,p.z).sub(from), d=to.length();
    if (d>=BLAST_RADIUS) return;
    to.normalize();
    for (var i=0;i<obstacles.length;i++){
      var t=rayBox(from,to,obstacles[i]);
      if (t>0.2&&t<d-0.3) return;
    }
    report({t:"ffaHit",target:id,weapon:"he",at:[at.x,at.z]});
  });
}
function report(msg){
  if (authority()) applyHit(me(),msg); else netSend(msg);
}
export function ffaClaim(id,weapon,heads){ report({t:"ffaHit",target:id,weapon:weapon,heads:heads,bodies:0}); }
export function ffaHostMessage(fromId,msg){
  if (active()&&msg.t==="ffaHit") applyHit(fromId,msg);
}

function applyHit(attacker,m){
  if (S.ffa.over||ids().indexOf(m.target)<0) return;
  var a=stat(attacker), t=stat(m.target), now=S.perfNow;
  var from=position(attacker), to=position(m.target);
  if (!from||!to||t.dead||t.shield>0) return;
  if (isDefuse()){
    var phase=S.ffa.df.phase;
    if (phase==="freeze"||(attacker!==m.target&&sameTeam(attacker,m.target))) return;
  }
  var dmg=0, heads=Number(m.heads)|0, bodies=Number(m.bodies)|0;
  if (m.weapon==="he"){
    var at=Array.isArray(m.at)?m.at.map(Number):[];
    if (!at.every(isFinite)||at.length!==2||Math.hypot(at[0]-from.x,at[1]-from.z)>45) return;
    dmg=blastDamage(Math.hypot(at[0]-to.x,at[1]-to.z));
    from={x:at[0],z:at[1]};
  } else {
    var w=WEAPONS.filter(function(x){ return x.id===m.weapon; })[0];
    if (!w||a.dead||heads<0||bodies<0||heads+bodies<1||heads+bodies>w.pellets) return;
    if (w.id==="knife"&&Math.hypot(to.x-from.x,to.z-from.z,to.y-from.y)>KNIFE_REACH+1.5) return;
    /* one shot per target per cycle of the gun, with slack for network jitter */
    if (now-(a.lastShot[m.target]||-9)<0.5/w.rate) return;
    a.lastShot[m.target]=now;
    a.shield=0;
    var tyaw=m.target===me()?S.player.yaw:(NET.players[m.target]||{}).yaw||0, away=Math.hypot(to.x-from.x,to.z-from.z)||1;
    var behind=(-Math.sin(tyaw)*(to.x-from.x)-Math.cos(tyaw)*(to.z-from.z))/away>0.5;
    if (w.id==="knife"&&behind) dmg=BACKSTAB;
    else dmg=pvpDamage(w.id,Math.hypot(to.x-from.x,to.z-from.z),heads,bodies);
  }
  applyDamage(attacker,m.target,dmg,from,m.weapon,heads>0);
}
export function applyDamage(attacker,target,dmg,from,weapon,head){
  var t=stat(target);
  if (!(dmg>0)||t.dead) return;
  if (isDefuse()) dmg=dfArmor(target,dmg,weapon,head);
  else { var worn=throughArmor(dmg,weapon,!!head,t.armor); t.armor=worn.armor; dmg=worn.health; }
  t.hp-=dmg; t.lastHurt=S.perfNow;
  var hurt={t:"ffaHurt",x:from.x,z:from.z};
  if (target===me()) applyHurt(hurt); else netSendTo(target,hurt);
  if (t.hp<=0) kill(attacker,target,weapon,head);
  mirror();
}
function kill(killer,victim,weapon,head){
  var v=stat(victim);
  v.hp=0; v.dead=true; v.deaths++; v.respawnT=RESPAWN_SECONDS;
  if (killer!==victim) stat(killer).kills++;
  if (isDefuse()) dfOnKill(killer,victim);
  var gun=weapon==="he"?"Frag":weapon==="bomb"?"Bomb":(WEAPONS.filter(function(x){ return x.id===weapon; })[0]||{}).name;
  feedItem(killer===victim?nameOf(victim)+" blew themselves up"
    :nameOf(killer)+" ["+gun+(head?" · headshot":"")+"] "+nameOf(victim),"obj");
  var msg={t:"ffaKill",killer:killer,victim:victim};
  netBroadcast(msg);
  applyKill(msg);
  if (!isDefuse()&&stat(killer).kills>=SCORE_LIMIT) endMatch();
}
function applyKill(m){
  if (m.killer===me()&&m.victim!==me()){ showKillPop("Killed "+nameOf(m.victim)+"  +1"); sfx.kill(); }
  if (m.victim!==me()) return;
  NET.dead=true; S.mouseDown=false; S.mouseClicked=false; S.G.zoom=0; S.G.ads=0;
  camera.fov=S.baseFov; camera.updateProjectionMatrix(); S.player.vel.set(0,0,0); viewmodel.visible=false;
  S.player.hp=0; respawnT=isDefuse()?0:RESPAWN_SECONDS;
  $("respawn-by").textContent=m.late?"Round in progress":m.killer===me()?"You died":"Killed by "+nameOf(m.killer);
  $("respawn-in").textContent="";
  $("respawn").classList.remove("hidden");
  updateHUD();
}
function applyHurt(m){
  S.player.hurtT=0.55; sfx.hurt();
  showDamageFrom(m.x,m.z);
}

/* ---- guest side ---- */
export function ffaGuestMessage(m){
  if (!active()) return;
  if (m.t==="ffaSpawn"){ if (isDefuse()) dfSpawn(m); else applySpawn(m); }
  else if (m.t==="dfBoom"||m.t==="dfBought") dfGuestMessage(m);
  else if (m.t==="ffaArmor") gotArmor();
  else if (m.t==="ffaHurt") applyHurt(m);
  else if (m.t==="ffaKill") applyKill(m);
  else if (m.t==="ffaOver") showOver(m.rows,m.title);
  else if (m.t==="ffaState"){
    S.ffa.time=m.time;
    if (m.df) S.ffa.df=m.df;
    armorApply(m.ar);
    Object.keys(m.stats||{}).forEach(function(id){
      var v=m.stats[id], s=stat(id);
      s.hp=v[0]; s.kills=v[1]; s.deaths=v[2]; s.dead=!!v[3]; s.armor.points=v[4]||0;
    });
    mirror();
  }
}
/* Copies the match's numbers onto the player records everything else reads. */
function mirror(){
  ids().forEach(function(id){
    var s=stat(id), pl=NET.players[id];
    if (id===me()){
      var hp=Math.max(0,Math.ceil(s.hp));
      if (hp!==S.player.hp){ S.player.hp=hp; updateHUD(); }
      var arm=isDefuse()?S.player.armor:s.dead?0:s.armor.points;
      if (arm!==S.player.armor){ S.player.armor=arm; updateHUD(); }
    }
    if (!pl) return;
    pl.kills=s.kills;
    if (id!==me()){ pl.hp=Math.max(0,Math.ceil(s.hp)); pl.maxhp=MAX_HP; pl.dead=s.dead; pl.downed=false; }
  });
}

/* ---- match end ---- */
export function standingsRows(){
  return standings(ids().map(function(id){
    var s=stat(id); return {id:id,name:nameOf(id),kills:s.kills,deaths:s.deaths}; }));
}
function endMatch(){
  var table=standingsRows();
  netBroadcast({t:"ffaOver",rows:table});
  showOver(table);
}
function cell(tag,text){ var el=document.createElement(tag); el.textContent=text; return el; }
export function showOver(table,title){
  if (S.ffa.over) return;
  closeBuyMenu(false);
  S.ffa.over=true; S.G.over=true; S.mouseDown=false;
  exitLock(true);
  var winner=table[0];
  $("ffa-winner").textContent=title?title:winner?(winner.id===me()?"You win":winner.name+" wins"):"Match over";
  var body=$("ffa-rows"); body.textContent="";
  table.forEach(function(r){
    var tr=document.createElement("tr");
    if (r.id===me()) tr.className="you";
    tr.appendChild(cell("td",r.name)); tr.appendChild(cell("td",r.kills)); tr.appendChild(cell("td",r.deaths));
    body.appendChild(tr);
  });
  lobbyCountdown();
  $("ffa-again").classList.toggle("hidden",NET.mode==="guest");
  $("ffa-wait").classList.toggle("hidden",NET.mode!=="guest");
  setTimeout(function(){
    if (!S.ffa||!S.ffa.over) return;
    $("respawn").classList.add("hidden");
    $("ffaover").classList.remove("hidden");
  },600);
}

/* ---- per frame ---- */
export function ffaTick(dt){
  if (!active()) return;
  /* nobody should ever be under the map, but if it happens, put them back on it */
  if (!NET.dead&&S.player.pos.y<spawnHeight(S.mapId,S.player.pos.x,S.player.pos.z)-1)
    S.player.pos.y=spawnHeight(S.mapId,S.player.pos.x,S.player.pos.z);
  if (respawnT>0){
    respawnT=Math.max(0,respawnT-dt);
    $("respawn-in").textContent="Back in "+Math.ceil(respawnT)+"…  ·  B changes guns";
  }
  Object.keys(NET.avatars).forEach(function(id){
    var pl=NET.players[id];
    if (!pl) return;
    /* a shot shows you on everyone's minimap for a moment */
    if (NET.avatars[id].flash.material.opacity>0.5) pl.seenT=1.2;
    else pl.seenT=Math.max(0,(pl.seenT||0)-dt);
  });
  if (authority()&&!S.ffa.over){
    if (!isDefuse()) S.ffa.time=Math.max(0,S.ffa.time-dt);
    if (!isDefuse()) ids().forEach(function(id){
      var s=stat(id);
      s.shield=Math.max(0,s.shield-dt);
      if (s.dead){
        s.respawnT-=dt;
        if (s.respawnT<=0) ffaSpawn(id);
      } else if (S.perfNow-s.lastHurt>REGEN_DELAY&&s.hp<MAX_HP){
        s.hp=Math.min(MAX_HP,s.hp+REGEN_PER_SECOND*dt);
      }
    });
    if (!isDefuse()) armorHost(dt,ids().filter(function(id){ return !stat(id).dead; })
      .map(function(id){ return Object.assign({id:id},position(id)); }),takeArmor);
    mirror();
    sendT-=dt;
    if (sendT<=0&&NET.mode==="host"){
      sendT=0.1;
      var stats={};
      ids().forEach(function(id){ var s=stat(id); stats[id]=[Math.ceil(s.hp),s.kills,s.deaths,s.dead?1:0,s.armor.points]; });
      netBroadcast({t:"ffaState",time:Math.ceil(S.ffa.time),stats:stats,df:S.ffa.df,ar:isDefuse()?undefined:armorState()});
    }
    if (!isDefuse()&&S.ffa.time<=0) endMatch();
  }
  arenaTick(dt); armorDraw();
  if (isDefuse()) dfTick(dt);
  else if (!NET.dead){ S.G.meleeT=Math.max(0,S.G.meleeT-dt); chargeZeus(dt); }
  hudT-=dt;
  if (hudT<=0&&S.ffa){ hudT=0.15; if (isDefuse()) dfHud(); else drawHud(); drawMap(); }
}
function drawHud(){
  var t=Math.ceil(S.ffa.time), table=standingsRows();
  $("ffa-time").textContent=Math.floor(t/60)+":"+("0"+t%60).slice(-2);
  $("ffa-goal").textContent=NET.mode==="solo"?"Exploring · host a match to fight":"First to "+SCORE_LIMIT;
  var board=$("ffa-board"); board.textContent="";
  table.forEach(function(r){
    var row=cell("div","");
    if (r.id===me()) row.className="you";
    row.appendChild(cell("span",r.name)); row.appendChild(cell("b",r.kills));
    board.appendChild(row);
  });
}
function drawMap(){
  var cv=$("minimap"); if (!cv) return;
  var map=layoutFor(S.gameMode,S.mapId), SIZE=map.SIZE, CELL=map.CELL;
  var g=cv.getContext("2d"), W=cv.width, k=W/(SIZE*CELL);
  var at=function(v){ return clamp((v+SIZE*CELL/2)*k,0,W); };
  if (!mapImage||mapFor!==map){
    mapFor=map;
    mapImage=document.createElement("canvas"); mapImage.width=mapImage.height=W;
    var m=mapImage.getContext("2d");
    var open="rgba(196,168,114,0.92)", solid="rgba(46,36,22,0.95)";
    m.fillStyle=map.OUTER?solid:open; m.fillRect(0,0,W,W);
    if (map.OUTER) [map.OUTER].concat(map.BLOCKS).forEach(function(loop,i){
      m.fillStyle=i?solid:open; m.beginPath();
      loop.forEach(function(p){ m.lineTo(p[0]*CELL*k,p[1]*CELL*k); });
      m.fill();
    });
    else {
      m.fillStyle=solid;
      map.wallRects().forEach(function(r){ m.fillRect(r[0]*CELL*k,r[1]*CELL*k,r[2]*CELL*k+0.5,r[3]*CELL*k+0.5); });
    }
    (map.MAP_PAINT||[]).forEach(function(p){ m.fillStyle=p.color; m.fillRect(p.rect[0]*CELL*k,p.rect[1]*CELL*k,p.rect[2]*CELL*k,p.rect[3]*CELL*k); });
    if (isDefuse()){
      m.fillStyle="#b3261a"; m.font="900 15px Arial, sans-serif"; m.textAlign="center"; m.textBaseline="middle";
      Object.keys(map.SITES).forEach(function(n){ var s=map.SITES[n];
        m.fillText(n,at((map.cellX(s[0])+map.cellX(s[2]))/2),at((map.cellZ(s[1])+map.cellZ(s[3]))/2)); });
    }
  }
  g.clearRect(0,0,W,W); g.drawImage(mapImage,0,0);
  var dot=function(x,z,color,r){ g.fillStyle=color; g.beginPath(); g.arc(at(x),at(z),r,0,7); g.fill(); };
  Object.keys(NET.players).forEach(function(id){
    var pl=NET.players[id];
    if (id===me()||pl.dead) return;
    if (isDefuse()&&sameTeam(id,me())) dot(pl.x,pl.z,teamOf(id)==="ct"?"#3d8bff":"#ff9d2e",3.5);
    else if (pl.seenT>0) dot(pl.x,pl.z,"#ff3b30",3.5);
  });
  armorReady().forEach(function(s){                          /* a little blue shield */
    var x=at(s.x), y=at(s.z);
    g.fillStyle="#4fb4ff"; g.strokeStyle="#06283f"; g.beginPath(); g.moveTo(x-4,y-4); g.lineTo(x+4,y-4); g.lineTo(x+4,y+1); g.lineTo(x,y+5); g.lineTo(x-4,y+1); g.closePath(); g.fill(); g.stroke();
  });
  var d=isDefuse()&&S.ffa.df;
  if (d&&(d.bomb.planted||(teamOf(me())==="t"&&!d.bomb.carrier))) dot(d.bomb.x,d.bomb.z,"#ff1f10",4.5);
  var eye=S.spec||{x:S.player.pos.x,z:S.player.pos.z,yaw:S.player.yaw};
  g.save(); g.translate(at(eye.x),at(eye.z)); g.rotate(-eye.yaw);
  g.fillStyle="#ffffff"; g.strokeStyle="#000";
  g.beginPath(); g.moveTo(0,-6); g.lineTo(4,5); g.lineTo(-4,5); g.closePath(); g.stroke(); g.fill();
  g.restore();
}
