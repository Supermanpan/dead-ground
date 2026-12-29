import { keyName } from "../input/keybinds";
import { isPvp } from "../core/state.js";
import { closeShop } from "../ui/shop.js";
import * as THREE from "three";
import { S } from "../core/state.js";
import { Track } from "./motion";
import { $, clamp, lerp, rand } from "../core/utils";
import { warmHit } from "../combat/bodyHit.js";
import { sfx } from "../audio/gunSounds.js";
import { placedStep } from "../audio/placed.js";
import { wading } from "../modes/arena.js";
import { glowSprite } from "../render/textures.js";
import { scene } from "../render/renderer.js";
import { CHARACTERS, SOLDIER } from "../render/characters.js";
import { aimPose, holdGun, makeBody, warmBodies } from "../render/bodies.js";
import { groundHeightAt, markerSprite } from "../world/zones.js";
import { escapeHtml } from "../input/input.js";
import { showKillPop, updateHUD } from "../ui/hud.js";
import { feedItem } from "../game/meta.js";
import { NET, netMaxPlayers, netBroadcast, netPlayerName, netSend, netSyncLocalRecord } from "./common.js";
import { isDefuse, sameTeam, teamOf } from "../modes/defuse.js";
import { gameOver } from "../game/flow.js";

export var NET_CALLOUTS;

/* ---- teammate avatars ---- */
export function netNameplate(pl){
  var cv=document.createElement("canvas"); cv.width=256; cv.height=72;
  var tex=new THREE.CanvasTexture(cv);
  var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,
    depthWrite:false,depthTest:false}));
  sp.scale.set(1.45,0.41,1); sp.position.y=2.25; sp.renderOrder=30;
  return {sprite:sp,canvas:cv,tex:tex,lastKey:""};
}
export function netDrawNameplate(av,pl){
  var frac=clamp((pl.hp||0)/Math.max(1,pl.maxhp||100),0,1);
  var key=pl.name+"|"+Math.round(frac*20)+"|"+(pl.downed?1:0)+(pl.dead?2:0);
  if (av.plate.lastKey===key) return;
  av.plate.lastKey=key;
  var g=av.plate.canvas.getContext("2d");
  g.clearRect(0,0,256,72);
  g.font="900 30px sans-serif"; g.textAlign="center";
  g.shadowColor="#000"; g.shadowBlur=6;
  g.fillStyle=pl.downed?"#ff5147":pl.color;
  g.fillText((pl.downed?"✚ ":"")+pl.name,128,32);
  g.shadowBlur=0;
  g.fillStyle="rgba(0,0,0,.65)"; g.fillRect(38,44,180,13);
  g.fillStyle=pl.dead?"#555":(frac>0.3?"#9be33d":"#ff5147");
  g.fillRect(40,46,176*frac,9);
  av.plate.tex.needsUpdate=true;
}
/* Which character someone is: by team in Bomb Defusal, by seat in Free For All, the soldier against zombies. The same on every screen. */
export function netCharacter(id){
  if (!isPvp()) return SOLDIER;
  if (!isDefuse()||!S.ffa) return ALL[((NET.players[id]||{}).slot||0)%ALL.length];
  var team=teamOf(id), mates=Object.keys(NET.players).filter(function(x){ return teamOf(x)===team; }).sort();
  if (team==="ct") return SOLDIER;
  return CHARACTERS.t[Math.max(0,mates.indexOf(id))%3].id;
}
var ALL=[0,1,2].reduce(function(l,i){ return l.concat(CHARACTERS.ct[i].id,CHARACTERS.t[i].id); },[SOLDIER]);
export function netWarmCharacters(){ warmBodies(isDefuse()?CHARACTERS.t.map(function(c){ return c.id; }).concat(SOLDIER):ALL); }
export function netBuildAvatar(pl,character){
  var col=new THREE.Color(pl.color);
  var accent=new THREE.MeshStandardMaterial({color:col,roughness:0.9,
    emissive:col,emissiveIntensity:0.18});
  var av=makeBody(character,accent), g=av.group, gunG=av.gunG; scene.add(g);
  var flash=glowSprite("rgba(255,190,90,1)",0.85,0);
  flash.position.set(0,0.02,0.9); gunG.add(flash);
  var ring=new THREE.Mesh(new THREE.TorusGeometry(0.62,0.035,8,28),
    new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:0.85,
      blending:THREE.AdditiveBlending,depthWrite:false}));
  ring.rotation.x=Math.PI/2; ring.position.y=0.05; g.add(ring);
  warmHit("man:"+character,av,[gunG]);
  Object.assign(av,{accent:accent,team:null,flash:flash,ring:ring,
    plate:netNameplate(pl),animT:rand(0,9),weapon:-1});
  g.add(av.plate.sprite);
  g.position.set(pl.x||0,pl.y||0,pl.z||0);
  return av;
}
/* The bodies are shared between players, so only what belongs to this one is freed. */
export function netDropAvatar(av){
  scene.remove(av.group);
  av.plate.tex.dispose(); av.plate.sprite.material.dispose(); av.accent.dispose();
  av.ring.geometry.dispose(); av.ring.material.dispose();
}
export function netEnsureAvatars(){
  Object.keys(NET.players).forEach(function(id){
    if (id===NET.myId) return;
    var who=netCharacter(id), old=NET.avatars[id];
    if (old&&old.character===who) return;
    var av=NET.avatars[id]=netBuildAvatar(NET.players[id],who);
    if (old){                                  /* changed sides: new clothes, same place */
      av.track=old.track; av.pose=old.pose; av.group.position.copy(old.group.position); av.group.visible=old.group.visible;
      netDropAvatar(old);
    }
  });
  Object.keys(NET.avatars).forEach(function(id){
    if (!NET.players[id]||id===NET.myId){
      netDropAvatar(NET.avatars[id]);
      delete NET.avatars[id];
    }
  });
}
function bend(joint,x,z,dt){
  var k=Math.min(1,dt*8), r=joint.rotation;
  r.set(lerp(r.x,x,k),lerp(r.y,0,k),lerp(r.z,z,k));
}
/* What you hear of other players: running and sprinting, and landing from a jump. Crouching is silent. */
export var heardSteps=0;
function stepsOf(av,pl,spd,dt){
  var p=av.group.position, landed=pl.grounded&&av.wasUp;
  av.wasUp=!pl.grounded;
  if (pl.dead||pl.downed||spd>20){ av.stride=1; return; }      /* spawning is not running */
  var sprint=spd>7, moved=spd*dt, play=function(){ sfx.stepOther(sprint||landed); };
  if (landed){ if (placedStep(p.x,p.y,p.z,play)) heardSteps++; av.stride=2; return; }
  if (!pl.grounded||pl.crouch||spd<2.2) return;
  if (wading(p)) return;                                       /* the river has its own splashes */
  av.stride=(av.stride||0)-moved;
  if (av.stride>0) return;
  av.stride=sprint?2.9:2.3;
  if (placedStep(p.x,p.y,p.z,play)) heardSteps++;
}
export function netUpdateAvatars(dt){
  netEnsureAvatars();
  Object.keys(NET.avatars).forEach(function(id){
    var av=NET.avatars[id], pl=NET.players[id];
    if (!pl) return;
    var ox=av.group.position.x, oz=av.group.position.z;
    if (!av.track) av.track=new Track();
    av.track.push(S.perfNow,{x:pl.x,y:pl.y,z:pl.z,yaw:pl.yaw||0,pitch:pl.pitch||0});
    var pose=av.pose=av.track.at(S.perfNow);
    av.group.position.set(pose.x,pose.y,pose.z);
    av.group.rotation.y=pose.yaw+Math.PI;
    var spd=dt>0?Math.hypot(av.group.position.x-ox,av.group.position.z-oz)/dt:0;
    av.animT+=dt*(2+spd*2.1);
    stepsOf(av,pl,spd,dt);
    var gait=clamp(spd/2.4,0,2.2), t=av.animT;
    var down=!!(pl.downed||pl.dead);
    if (av.weapon!==pl.weapon){
      av.weapon=pl.weapon; holdGun(av,pl.weapon);
      if (av.muzzle) av.flash.position.set(av.muzzle[0],av.muzzle[1],av.muzzle[2]+0.03);
    }
    var low=pl.crouch&&pl.grounded&&!down;
    av.hips.rotation.x=lerp(av.hips.rotation.x,down?-1.45:0.05,Math.min(1,dt*8));
    av.hips.position.y=lerp(av.hips.position.y,
      down?0.24:(pl.crouch?0.62:0.98+Math.abs(Math.sin(t))*0.04*gait),Math.min(1,dt*10));
    if (pl.away){ av.group.visible=false; av.gone=true; return; }
    if (av.gone){ av.group.visible=true; } av.gone=false;
    av.gunG.visible=!down;
    if (down){
      bend(av.armL.sh,-0.5,-0.9,dt); bend(av.armL.el,-0.4,0,dt);
      bend(av.armR.sh,-0.1,0.7,dt); bend(av.armR.el,-0.9,0,dt);
      bend(av.legL.hip,0.12,-0.2,dt); bend(av.legR.hip,-0.35,0.16,dt);
      bend(av.legL.knee,0.1,0,dt); bend(av.legR.knee,0.7,0,dt);
    } else {
      var swing=Math.sin(t)*0.62*gait;
      if (!pl.grounded){ bend(av.legL.hip,-0.55,0,dt); bend(av.legR.hip,0.35,0,dt); bend(av.legL.knee,0.8,0,dt); bend(av.legR.knee,0.4,0,dt); }
      else if (low){                         /* one foot forward, the other knee low */
        bend(av.legL.hip,-1.25+swing*0.4,-0.1,dt); bend(av.legL.knee,1.74,0,dt);
        bend(av.legR.hip,-0.35-swing*0.4,0.1,dt); bend(av.legR.knee,1.6,0,dt);
      } else {
        av.legL.hip.rotation.set(swing-0.075,0,-0.03); av.legR.hip.rotation.set(-swing-0.075,0,0.03);
        av.legL.knee.rotation.x=Math.max(0,-Math.sin(t-0.6))*0.85*gait+0.05;
        av.legR.knee.rotation.x=Math.max(0,Math.sin(t-0.6))*0.85*gait+0.05;
      }
      if (pl.rl&&!av.rl) av.reloadT=0; av.rl=pl.rl||0;         /* their magazine change, as long as theirs takes */
      av.reloadT=av.reloadT===undefined||av.reloadT>1?2:av.reloadT+dt/Math.max(0.4,av.lastRl=pl.rl||av.lastRl||2);
      if (pl.rl&&av.reloadT>1) av.reloadT=0;                    /* the next shell */
      aimPose(av,pose.pitch,av.reloadT<=1?av.reloadT:-1);
      av.headG.rotation.x=-pose.pitch*0.6;
    }
    av.flash.material.opacity=Math.max(0,av.flash.material.opacity-dt*16);
    av.ring.material.opacity=pl.downed?(0.55+Math.sin(S.perfNow*7)*0.4):0.5;
    av.ring.scale.setScalar(pl.downed?1.35:1);
    av.plate.sprite.position.y=down?1.15:2.25;
    /* no names through walls when everyone is an enemy */
    var mate=isDefuse()&&sameTeam(id,NET.myId||"p0");
    av.plate.sprite.visible=!isPvp()||(mate&&!pl.dead);
    av.ring.visible=!isPvp();
    if (isDefuse()&&av.team!==teamOf(id)){     /* dressed in team colours */
      av.team=teamOf(id);
      var kit=av.team==="ct"?0x2f6fe0:0xe08a2a;
      av.accent.color.setHex(kit); av.accent.emissive.setHex(kit);
    }
    netDrawNameplate(av,pl);
  });
}
/* ---- downed / revive / callouts ---- */
export function netGoDown(){
  closeShop(false);
  if (NET.downed||NET.dead) return;
  NET.downed=true; NET.bleedT=45;
  S.player.hp=0; S.mouseDown=false; S.rmbHeld=false; S.G.slideT=0;
  $("downedtitle").textContent="You are down";
  $("downedsub").textContent="Crawl, keep shooting — a teammate holding "+keyName("e")+" next to you revives you";
  $("downedbanner").style.display="block";
  sfx.hurt(); feedItem(NET.myName+" is DOWN","boss");
  if (NET.mode==="guest") netSend({t:"downed"});
  else if (NET.mode==="host"){ netBroadcast({t:"playerDown",id:NET.myId});
    netCheckTeamWipe(); }
  netSyncLocalRecord(); netUpdateSquadHUD();
}
export function netDie(){
  NET.dead=true; NET.downed=false; NET.bleedT=0;
  $("downedtitle").textContent="You bled out";
  $("downedsub").textContent="You respawn at the start of the next wave — hold on, squad";
  feedItem(NET.myName+" bled out","boss");
  if (NET.mode==="guest") netSend({t:"dead"});
  else if (NET.mode==="host"){ netBroadcast({t:"playerDead",id:NET.myId});
    netCheckTeamWipe(); }
  netSyncLocalRecord(); netUpdateSquadHUD();
}
export function netReviveSelf(byName){
  NET.downed=false; NET.dead=false; NET.bleedT=0;
  S.player.hp=Math.max(1,Math.round(S.player.maxhp*0.5));
  $("downedbanner").style.display="none";
  showKillPop("Revived"+(byName?" by "+byName:"")+" — get back in it");
  sfx.pickup(); updateHUD();
  netSyncLocalRecord(); netUpdateSquadHUD();
}
export function netRespawnSelf(x,z){
  NET.downed=false; NET.dead=false; NET.bleedT=0;
  S.player.hp=S.player.maxhp;
  if (x!==undefined){ S.player.pos.set(x,groundHeightAt(x,z,99),z);
    S.player.vel.set(0,0,0); }
  $("downedbanner").style.display="none";
  showKillPop("Back in the fight");
  updateHUD(); netSyncLocalRecord(); netUpdateSquadHUD();
}
export function netCheckTeamWipe(){
  if (isPvp()) return;
  if (NET.mode!=="host"||!NET.started||!S.G||S.G.over) return;
  netSyncLocalRecord();
  var all=Object.keys(NET.players).map(function(id){ return NET.players[id]; });
  if (all.length&&all.every(function(pl){ return pl.downed||pl.dead; })){
    netBroadcast({t:"gameover"});
    gameOver();
  }
}
export function netCallout(kind){
  if (NET.mode==="solo"||!S.G||S.inMenu) return;
  if (S.perfNow<NET.calloutCd) return;
  NET.calloutCd=S.perfNow+1.1;
  var msg={t:"callout",id:NET.myId,kind:kind,
    x:S.player.pos.x,y:S.player.pos.y,z:S.player.pos.z};
  netShowCallout(msg);
  if (NET.mode==="guest") netSend(msg);
  else netBroadcast(msg);
}
export function netShowCallout(msg){
  var name=netPlayerName(msg.id);
  feedItem(name+": "+(NET_CALLOUTS[msg.kind]||msg.kind),"obj");
  var pl=NET.players[msg.id];
  var col=pl?pl.color:"#57d7ff";
  var sp=markerSprite(msg.x,(msg.y||0)+2.6,msg.z,
    "rgba(255,215,94,.95)");
  sp.scale.setScalar(2.4);
  var ring=new THREE.Mesh(new THREE.TorusGeometry(1.6,0.06,8,32),
    new THREE.MeshBasicMaterial({color:new THREE.Color(col),transparent:true,
      opacity:0.9,blending:THREE.AdditiveBlending,depthWrite:false}));
  ring.rotation.x=Math.PI/2; ring.position.set(msg.x,(msg.y||0)+0.15,msg.z);
  scene.add(ring);
  NET.markers.push({sprite:sp,ring:ring,t:0});
  sfx.announce();
}
/* ---- squad HUD ---- */
export function netUpdateSquadHUD(){
  var el=$("squad");
  if (NET.mode==="solo"||S.inMenu||isPvp()){ el.style.display="none";
    $("callouts").style.display="none"; return; }
  el.style.display="flex";
  $("callouts").style.display="flex";
  netSyncLocalRecord();
  var rows=Object.keys(NET.players).map(function(id){ return NET.players[id]; })
    .sort(function(a,b){ return a.slot-b.slot; });
  var html='<div id="netstatus">'+(NET.mode==="host"
    ? "⬡ Hosting · room "+NET.code+" · "+rows.length+"/"+netMaxPlayers()
    : "⬡ Room "+NET.code+" · ping "+Math.round(NET.ping)+"ms")+"</div>";
  rows.forEach(function(pl){
    var frac=clamp((pl.hp||0)/Math.max(1,pl.maxhp||100),0,1);
    var st=pl.dead?"DEAD · next wave":pl.downed?"✚ DOWN — revive!":
      "Lv "+(pl.level||1)+" · "+(pl.kills||0)+" kills";
    html+='<div class="squadrow'+(pl.downed?" downed":pl.dead?" dead":"")+'">'+
      '<div class="nm"><span class="dot" style="background:'+pl.color+'"></span>'+
      escapeHtml(pl.name)+(pl.id===NET.myId?" (you)":"")+
      (pl.slot===0?" ★":"")+'<span class="st">'+st+"</span></div>"+
      '<div class="bar"><div class="fill" style="width:'+(frac*100).toFixed(0)+
      "%;background:"+(pl.downed?"#ff5147":frac>0.3?"#9be33d":"#ffb04e")+
      '"></div></div></div>';
  });
  if (el._html!==html){ el.innerHTML=html; el._html=html; }
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initNetPlayers() {
NET_CALLOUTS = {help:"HELP! I'm getting swarmed",onme:"On me — rally here",
  ammo:"I need ammo",boss:"Boss over here!"};
}
