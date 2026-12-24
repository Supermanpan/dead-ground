import { isPvp } from "../core/state.js";
import { closeShop } from "../ui/shop.js";
import * as THREE from "three";
import { S } from "../core/state.js";
import { $, clamp, lerp, rand } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { glowSprite } from "../render/textures.js";
import { MAT, box, cyl, mesh, scene, sph } from "../render/renderer.js";
import { groundHeightAt, markerSprite } from "../world/zones.js";
import { limb } from "../entities/zombies.js";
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
export function netBuildAvatar(pl){
  var col=new THREE.Color(pl.color);
  var suit=new THREE.MeshStandardMaterial({color:0x2c332a,roughness:0.85});
  var accent=new THREE.MeshStandardMaterial({color:col,roughness:0.5,
    emissive:col,emissiveIntensity:0.35});
  var skinM=new THREE.MeshStandardMaterial({color:0xc9a17a,roughness:0.7});
  var g=new THREE.Group(); scene.add(g);
  var hips=new THREE.Group(); hips.position.y=0.98; g.add(hips);
  var torso=mesh(cyl(0.24,0.18,0.56,12),suit,0,0.3,0,hips); torso.scale.z=0.72;
  var vest=mesh(box(0.44,0.42,0.3),accent,0,0.32,0,hips);
  mesh(box(0.34,0.44,0.16),suit,0,0.32,-0.24,hips); /* backpack */
  var headG=new THREE.Group(); headG.position.y=0.72; hips.add(headG);
  mesh(sph(0.14,14),skinM,0,0.08,0,headG);
  var helm=mesh(sph(0.165,14),accent,0,0.14,-0.01,headG);
  helm.scale.set(1,0.78,1);
  mesh(box(0.3,0.05,0.1),suit,0,0.1,0.15,headG);
  function mkArm(side){
    var sh=new THREE.Group(); sh.position.set(side*0.3,0.52,0); hips.add(sh);
    var upper=limb(0.065,0.052,0.32,suit); sh.add(upper);
    var el=new THREE.Group(); el.position.y=-0.32; upper.add(el);
    var fore=limb(0.05,0.042,0.3,skinM); el.add(fore);
    return {sh:sh,el:el};
  }
  function mkLeg(side){
    var hip=new THREE.Group(); hip.position.set(side*0.13,-0.04,0); hips.add(hip);
    var thigh=limb(0.09,0.065,0.46,suit); hip.add(thigh);
    var knee=new THREE.Group(); knee.position.y=-0.46; thigh.add(knee);
    var shin=limb(0.06,0.045,0.44,suit); knee.add(shin);
    mesh(box(0.1,0.07,0.26),MAT.blackMetal,0,-0.47,0.06,shin);
    return {hip:hip,knee:knee};
  }
  var armL=mkArm(-1), armR=mkArm(1), legL=mkLeg(-1), legR=mkLeg(1);
  /* gun held forward, length varies by weapon */
  var gunG=new THREE.Group(); gunG.position.set(0.16,0.42,0.18); hips.add(gunG);
  var gunBody=mesh(box(0.07,0.11,0.62),MAT.blackMetal,0,0,0.24,gunG);
  var gunBarrel=mesh(cyl(0.02,0.02,0.34,8),MAT.steel,0,0.02,0.68,gunG);
  gunBarrel.rotation.x=Math.PI/2;
  mesh(box(0.05,0.16,0.07),MAT.blackMetal,0,-0.12,0.3,gunG);
  var flash=glowSprite("rgba(255,190,90,1)",0.85,0);
  flash.position.set(0,0.02,0.9); gunG.add(flash);
  var ring=new THREE.Mesh(new THREE.TorusGeometry(0.62,0.035,8,28),
    new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:0.85,
      blending:THREE.AdditiveBlending,depthWrite:false}));
  ring.rotation.x=Math.PI/2; ring.position.y=0.05; g.add(ring);
  g.traverse(function(o){ if (o.isMesh) o.castShadow=false; });
  torso.castShadow=true; vest.castShadow=true;
  var av={accent:accent,team:null,group:g,hips:hips,headG:headG,armL:armL,armR:armR,legL:legL,
    legR:legR,gunG:gunG,gunBody:gunBody,flash:flash,ring:ring,
    plate:netNameplate(pl),animT:rand(0,9),tx:pl.x||0,ty:pl.y||0,tz:pl.z||0,
    tyaw:pl.yaw||0,weapon:-1};
  g.add(av.plate.sprite);
  g.position.set(pl.x||0,pl.y||0,pl.z||0);
  return av;
}
export function netEnsureAvatars(){
  Object.keys(NET.players).forEach(function(id){
    if (id===NET.myId) return;
    if (!NET.avatars[id]) NET.avatars[id]=netBuildAvatar(NET.players[id]);
  });
  Object.keys(NET.avatars).forEach(function(id){
    if (!NET.players[id]||id===NET.myId){
      scene.remove(NET.avatars[id].group);
      delete NET.avatars[id];
    }
  });
}
export function netUpdateAvatars(dt){
  netEnsureAvatars();
  Object.keys(NET.avatars).forEach(function(id){
    var av=NET.avatars[id], pl=NET.players[id];
    if (!pl) return;
    var k=Math.min(1,dt*11);
    var ox=av.group.position.x, oz=av.group.position.z;
    av.group.position.x+=(pl.x-av.group.position.x)*k;
    av.group.position.y+=(pl.y-av.group.position.y)*Math.min(1,dt*14);
    av.group.position.z+=(pl.z-av.group.position.z)*k;
    var wantYaw=(pl.yaw||0)+Math.PI;
    var dy=((wantYaw-av.group.rotation.y+Math.PI*3)%(Math.PI*2))-Math.PI;
    av.group.rotation.y+=dy*k;
    var spd=dt>0?Math.hypot(av.group.position.x-ox,av.group.position.z-oz)/dt:0;
    av.animT+=dt*(2+spd*2.1);
    var gait=clamp(spd/2.4,0,2.2), t=av.animT;
    var down=pl.downed||pl.dead;
    av.hips.rotation.x=lerp(av.hips.rotation.x,down?-1.35:0.05,dt*8);
    av.hips.position.y=lerp(av.hips.position.y,
      down?0.32:(pl.crouch?0.62:0.98+Math.abs(Math.sin(t))*0.04*gait),dt*10);
    if (down){
      av.armL.sh.rotation.x=lerp(av.armL.sh.rotation.x,-2.6,dt*6);
      av.armR.sh.rotation.x=lerp(av.armR.sh.rotation.x,-0.4,dt*6);
      av.legL.hip.rotation.x=lerp(av.legL.hip.rotation.x,0.15,dt*6);
      av.legR.hip.rotation.x=lerp(av.legR.hip.rotation.x,-0.1,dt*6);
    } else if (!pl.grounded){
      av.legL.hip.rotation.x=lerp(av.legL.hip.rotation.x,-0.55,dt*8);
      av.legR.hip.rotation.x=lerp(av.legR.hip.rotation.x,0.35,dt*8);
      av.legL.knee.rotation.x=0.8; av.legR.knee.rotation.x=0.4;
      av.armL.sh.rotation.x=-1.15; av.armR.sh.rotation.x=-1.3;
    } else {
      var swing=Math.sin(t)*0.62*gait;
      av.legL.hip.rotation.x=swing; av.legR.hip.rotation.x=-swing;
      av.legL.knee.rotation.x=Math.max(0,-Math.sin(t-0.6))*0.85*gait+0.05;
      av.legR.knee.rotation.x=Math.max(0,Math.sin(t-0.6))*0.85*gait+0.05;
      /* arms up holding the gun, aim pitch on the gun group */
      av.armR.sh.rotation.x=-1.32+(pl.pitch||0)*0.7;
      av.armL.sh.rotation.x=-1.18+(pl.pitch||0)*0.7;
      av.armR.el.rotation.x=-0.25; av.armL.el.rotation.x=-0.55;
    }
    av.gunG.rotation.x=-(pl.pitch||0);
    av.gunG.visible=!down;
    if (av.weapon!==pl.weapon){
      av.weapon=pl.weapon;
      var lens=[1,0.92,0.45,0.8,1.35,1.15,0.85,0.7];
      av.gunBody.scale.z=lens[pl.weapon]||1;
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
  S.player.hp=0; S.mouseDown=false; S.rmbHeld=false;
  $("downedtitle").textContent="You are down";
  $("downedsub").textContent="Crawl with WASD — a teammate holding E next to you revives you";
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
