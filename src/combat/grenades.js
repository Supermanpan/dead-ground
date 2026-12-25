/* Thrown grenades. Every client simulates each throw for itself, so it sees the
   effects and takes its own flash or burn. Only the host (or a solo player)
   changes zombies. */
import { isPvp } from "../core/state.js";
import { afterThrow } from "../modes/slots.js";
import { ffaBlast } from "../modes/ffa.js";
import * as THREE from "three";
import { S } from "../core/state.js";
import { $, REDUCED, clamp, rand } from "../core/utils";
import { camera, obstacles, scene } from "../render/renderer.js";
import { groundHeightAt } from "../world/zones.js";
import { addDecal, sparkPS, spawnParticles } from "../render/particles.js";
import { flashLight } from "../render/guns.js";
import { canvasTex, glowSprite } from "../render/textures.js";
import { sfx } from "../audio/gunSounds.js";
import { nadeSfx } from "../audio/cs2Sounds.js";
import { damageZombie } from "./weapons.js";
import { NADE_KINDS, NADE_NAMES, nextNade } from "./nades";
import { overBox, rayBox } from "../game/collision.js";
import { hurtPlayer } from "../entities/player.js";
import { playActive } from "../input/input.js";
import { updateHUD, showKillPop } from "../ui/hud.js";
import { NET, netBroadcast, netSend } from "../net/common.js";

var live=[], areas=[], smokeTex=null;
var GRAVITY=8.1;                 /* CS2 grenades fall at 40% of player gravity */
var COLORS={he:0x3f4a2c,flash:0x8d949c,smoke:0x57606a,molotov:0x7a3b16,decoy:0x6b6f3a};

export function clearNades(){
  live.forEach(function(n){ scene.remove(n.mesh); });
  areas.forEach(function(a){ a.sprites.forEach(function(s){ scene.remove(s); }); });
  live=[]; areas=[];
  var f=$("flashfx"); if (f){ f.style.transition="none"; f.style.opacity=0; }
}
export function cycleNade(){
  if (!playActive()) return;
  S.G.nadeSel=nextNade(S.G.nades,S.G.nadeSel);
  sfx.swap(); updateHUD();
}
export function throwNade(){
  if (!playActive()||S.G.switchT>0||S.holdStill||NET.downed||NET.dead) return false;
  var G=S.G;
  if (!G.nades[G.nadeSel]) G.nadeSel=nextNade(G.nades,G.nadeSel);
  var kind=G.nadeSel;
  if (!G.nades[kind]){ showKillPop("No grenades left"); return false; }
  G.nades[kind]--;
  if (!G.nades[kind]) G.nadeSel=nextNade(G.nades,kind);
  G.reloadT=0; G.zoom=0; G.switchT=0.55;      /* the gun is away while you throw */
  S.mouseDown=false; S.rmbHeld=false;          /* the same press must not fire the gun that comes back */
  afterThrow();
  var dir=camera.getWorldDirection(new THREE.Vector3());
  var lob=S.G.crouching?0.5:1;                 /* crouch for a short underhand toss */
  var pos=[S.player.pos.x+dir.x*0.5,S.player.pos.y+S.player.eyeH-0.1+dir.y*0.5,S.player.pos.z+dir.z*0.5];
  var vel=[dir.x*17*lob+S.player.vel.x*0.8,(dir.y*17+2.6)*lob,dir.z*17*lob+S.player.vel.z*0.8];
  nadeSfx.pin();
  addNade(kind,pos,vel,NET.myId||null);
  if (NET.mode==="guest") netSend({t:"nade",kind:kind,pos:pos,vel:vel});
  else if (NET.mode==="host") netBroadcast({t:"nadefx",kind:kind,pos:pos,vel:vel,id:NET.myId});
  updateHUD();
  return true;
}
/* Also used for other players' throws. */
export function addNade(kind,pos,vel,owner){
  if (NADE_KINDS.indexOf(kind)<0||!S.G) return;
  var vals=(pos||[]).concat(vel||[]);
  if (vals.length!==6||!vals.every(function(v){ return typeof v==="number"&&isFinite(v)&&Math.abs(v)<200; })) return;
  var mesh=new THREE.Group();
  var body=new THREE.Mesh(kind==="molotov"?new THREE.CylinderGeometry(0.045,0.06,0.22,10):
      (kind==="he"?new THREE.SphereGeometry(0.085,12,10):new THREE.CylinderGeometry(0.055,0.055,0.17,12)),
    new THREE.MeshStandardMaterial({color:COLORS[kind],roughness:0.45,metalness:0.5,emissive:COLORS[kind],emissiveIntensity:0.25}));
  mesh.add(body);
  if (kind==="molotov"){ var flame=glowSprite("rgba(255,160,60,.95)",0.5,0.9); flame.position.y=0.16; mesh.add(flame); }
  mesh.position.set(pos[0],pos[1],pos[2]); scene.add(mesh);
  live.push({kind:kind,mesh:mesh,p:new THREE.Vector3(pos[0],pos[1],pos[2]),
    v:new THREE.Vector3(vel[0],vel[1],vel[2]),t:0,owner:owner,bounces:0});
}
function inBox(p,b){
  return p.y>(b.y0||0)&&p.y<b.h&&overBox(b,p.x,p.z);
}
function blockedAt(p){
  for (var i=0;i<obstacles.length;i++) if (!obstacles[i].barrel&&inBox(p,obstacles[i])) return true;
  return false;
}
/* One physics step. Returns true when it struck something. */
function step(n,dt){
  var hit=false, probe=new THREE.Vector3();
  n.v.y-=GRAVITY*dt;
  ["x","z","y"].forEach(function(ax){
    probe.copy(n.p); probe[ax]+=n.v[ax]*dt;
    if (ax!=="y"&&blockedAt(probe)){ n.v[ax]*=-0.45; hit=true; return; }
    if (ax==="y"){
      var floor=groundHeightAt(probe.x,probe.z,n.p.y)+0.07;
      if (probe.y<floor||blockedAt(probe)){
        var fell=n.v.y<0;
        if (probe.y<floor) n.p.y=floor;
        n.v.y=Math.abs(n.v.y)>1.2?-n.v.y*0.42:0;
        n.v.x*=0.72; n.v.z*=0.72;
        if (fell) hit=true;
        return;
      }
    }
    n.p[ax]=probe[ax];
  });
  return hit;
}
var authority=function(){ return NET.mode!=="guest"; };
function eachZombie(at,radius,fn){
  S.G.zombies.slice().forEach(function(z){
    if (z.dead) return;
    var d=Math.hypot(z.pos.x-at.x,z.pos.z-at.z);
    if (d<radius&&Math.abs(z.pos.y+1-at.y)<3.6) fn(z,d);
  });
}
function hurtSelf(amount,at){ if (amount>0.5) hurtPlayer(amount,at.x,at.z); }
function selfDistance(at){ return Math.hypot(S.player.pos.x-at.x,S.player.pos.y+1-at.y,S.player.pos.z-at.z); }

function burst(at,color,count,size,life){
  spawnParticles(sparkPS,at.x,at.y+0.2,at.z,count,color,7,0.6,4,3);
  var glow=glowSprite("rgba(255,190,110,1)",size,0.95); glow.position.copy(at); scene.add(glow);
  S.tempGlows.push({sprite:glow,t:0,life:life});
  flashLight.position.set(at.x,at.y+1,at.z); flashLight.intensity=110;
}
function makeSmoke(at){
  if (!smokeTex) smokeTex=canvasTex(128,128,function(g){
    var gr=g.createRadialGradient(64,64,6,64,64,63);
    gr.addColorStop(0,"rgba(132,134,136,1)"); gr.addColorStop(0.6,"rgba(112,114,118,.85)"); gr.addColorStop(1,"rgba(100,104,108,0)");
    g.fillStyle=gr; g.fillRect(0,0,128,128); });
  var sprites=[];
  for (var i=0;i<34;i++){
    var s=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,transparent:true,opacity:0,depthWrite:false}));
    var a=rand(0,6.283), r=Math.sqrt(Math.random())*3.6;
    s.userData={x:Math.cos(a)*r,y:rand(0.2,2.7),z:Math.sin(a)*r,size:rand(2.4,3.8),spin:rand(-0.2,0.2)};
    scene.add(s); sprites.push(s);
  }
  return sprites;
}
function makeFire(at){
  var sprites=[];
  for (var i=0;i<30;i++){
    var s=glowSprite(Math.random()<0.6?"rgba(255,115,30,.95)":"rgba(255,200,90,.95)",1,0.85);
    var a=rand(0,6.283), r=Math.sqrt(Math.random())*3.1;
    s.userData={x:Math.cos(a)*r,y:rand(0.1,0.5),z:Math.sin(a)*r,size:rand(0.5,1.3),seed:rand(0,9)};
    scene.add(s); sprites.push(s);
  }
  return sprites;
}
function smokeAt(x,z){
  return areas.some(function(a){ return a.kind==="smoke"&&Math.hypot(a.at.x-x,a.at.z-z)<4.4; });
}
function detonate(n){
  var at=n.p.clone(), owner=n.owner;
  scene.remove(n.mesh);
  if (n.kind==="he"){
    nadeSfx.he(); burst(at,0xff9a3d,60,6.5,0.3); addDecal(at.x,at.z,2.2,groundHeightAt(at.x,at.z,at.y));
    if (authority()) eachZombie(at,9,function(z,d){
      damageZombie(z,98*(1-d/9*0.7),{point:at.clone(),knock:7*(1-d/9),ownerId:owner}); });
    var pd=selfDistance(at);
    if (isPvp()&&(!owner||owner===NET.myId)) ffaBlast(at);
    if (pd<9) hurtSelf(57*(1-pd/9),at);   /* CS2: your own HE hurts you */
    if (!REDUCED) S.G.shake=Math.min(1,S.G.shake+clamp(1-pd/22,0,0.7));
  } else if (n.kind==="flash"){
    nadeSfx.flash(); burst(at,0xffffff,24,9,0.14);
    if (authority()) eachZombie(at,15,function(z,d){ z.stunT=Math.max(z.stunT,z.boss?1:3.8-d*0.12); });
    flashPlayer(at);
  } else if (n.kind==="smoke"){
    nadeSfx.smoke();
    areas=areas.filter(function(a){                  /* smoke puts out fire */
      if (a.kind!=="fire"||Math.hypot(a.at.x-at.x,a.at.z-at.z)>5) return true;
      a.sprites.forEach(function(s){ scene.remove(s); }); return false;
    });
    areas.push({kind:"smoke",at:at,t:0,life:18,sprites:makeSmoke(at),owner:owner});
  } else if (n.kind==="molotov"){
    at.y=groundHeightAt(at.x,at.z,at.y);
    nadeSfx.glass();
    if (smokeAt(at.x,at.z)) return;
    addDecal(at.x,at.z,3.2,at.y);
    areas.push({kind:"fire",at:at,t:0,life:7,tick:0,sprites:makeFire(at),owner:owner});
  } else {
    areas.push({kind:"decoy",at:at,t:0,life:12,tick:0,sprites:[],owner:owner,mesh:n.mesh});
    scene.add(n.mesh);
  }
}
function flashPlayer(at){
  var eye=new THREE.Vector3(S.player.pos.x,S.player.pos.y+S.player.eyeH,S.player.pos.z);
  var to=at.clone().sub(eye), d=to.length();
  if (d>26||NET.dead) return;
  to.normalize();
  for (var i=0;i<obstacles.length;i++){
    var t=rayBox(eye,to,obstacles[i]);
    if (t>0.3&&t<d-0.4) return;              /* something is in the way */
  }
  var facing=camera.getWorldDirection(new THREE.Vector3()).dot(to);
  var power=clamp(1-d/30,0.25,1)*(facing>0.35?1:(facing>-0.3?0.55:0.2));
  var f=$("flashfx");
  f.style.transition="none"; f.style.opacity=(REDUCED?0.6:1)*Math.min(1,power*1.2);
  void f.offsetWidth;
  f.style.transition="opacity "+(1+power).toFixed(2)+"s ease-in "+(power*1.4).toFixed(2)+"s";
  f.style.opacity=0;
}
export function updateNades(dt){
  live=live.filter(function(n){
    n.t+=dt;
    var struck=step(n,dt);
    n.mesh.position.copy(n.p);
    if (n.v.lengthSq()>0.5){ n.mesh.rotation.x+=dt*11; n.mesh.rotation.z+=dt*5; }
    if (struck&&n.bounces++<6&&n.kind!=="molotov") nadeSfx.bounce(selfDistance(n.p));
    var done;
    if (n.kind==="he"||n.kind==="flash") done=n.t>1.6;
    else if (n.kind==="molotov") done=struck||n.t>3;
    else done=(n.t>1.5&&n.v.lengthSq()<1)||n.t>5;
    if (!done) return true;
    detonate(n);
    return false;
  });
  areas=areas.filter(function(a){
    a.t+=dt;
    var fade=Math.min(1,(a.life-a.t)/1.5), grow=Math.min(1,a.t/1.1);
    if (a.kind==="smoke"){
      a.sprites.forEach(function(s){
        var u=s.userData;
        s.position.set(a.at.x+u.x*grow,a.at.y+u.y*grow+Math.sin(a.t*0.7+u.x)*0.12,a.at.z+u.z*grow);
        s.scale.setScalar(u.size*(0.3+0.7*grow)); s.material.rotation+=u.spin*dt;
        s.material.opacity=Math.max(0,0.92*fade);
      });
    } else if (a.kind==="fire"){
      a.sprites.forEach(function(s){
        var u=s.userData, fl=0.75+Math.sin(a.t*13+u.seed)*0.25;
        s.position.set(a.at.x+u.x*grow,a.at.y+u.y+fl*0.2,a.at.z+u.z*grow);
        s.scale.set(u.size*fl,u.size*fl*1.7,1); s.material.opacity=Math.max(0,0.85*fade);
      });
      a.tick-=dt;
      if (Math.random()<dt*9) spawnParticles(sparkPS,a.at.x+rand(-2.5,2.5),a.at.y+0.3,a.at.z+rand(-2.5,2.5),3,0xff8a2e,0.8,0.7,-3);
      if (a.tick<=0){
        a.tick=0.25; nadeSfx.crackle(selfDistance(a.at));
        if (authority()) eachZombie(a.at,3.5,function(z){ damageZombie(z,10,{ownerId:a.owner}); });
        if (Math.hypot(S.player.pos.x-a.at.x,S.player.pos.z-a.at.z)<3.2&&Math.abs(S.player.pos.y-a.at.y)<1.5)
          hurtSelf(6,a.at);
      }
    } else {
      a.tick-=dt;
      if (a.tick<=0){
        a.tick=rand(0.18,0.9);
        if (selfDistance(a.at)<45) nadeSfx.decoyShot();
      }
    }
    if (a.t<a.life) return true;
    a.sprites.forEach(function(s){ scene.remove(s); });
    if (a.mesh) scene.remove(a.mesh);
    return false;
  });
}
/* Zombie AI hooks: decoys pull them in, smoke makes them grope about. */
export function nadeLure(pos){
  for (var i=0;i<areas.length;i++){
    var a=areas[i];
    if (a.kind==="decoy"&&Math.hypot(a.at.x-pos.x,a.at.z-pos.z)<34)
      return {x:a.at.x,y:a.at.y,z:a.at.z,hp:1e9};
  }
  return null;
}
export function nadeSlow(pos){ return smokeAt(pos.x,pos.z)?0.45:1; }
export function nadeLabel(){
  return NADE_KINDS.filter(function(k){ return S.G.nades[k]>0; }).map(function(k){
    var txt=NADE_NAMES[k]+(S.G.nades[k]>1?" \u00d7"+S.G.nades[k]:"");
    return k===S.G.nadeSel?"<b>"+txt+"</b>":txt;
  }).join(" \u00b7 ");
}
