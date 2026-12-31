/* The shopkeeper of the gun stand. Usually they lean on the counter; when zombies come close they take a shotgun from
   under it and fire until it is quiet again. In co-op the host decides every shot, guests only draw it. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { clamp, rand } from "../core/utils";
import { gunshot } from "../audio/gunSounds.js";
import { placed } from "../audio/placed.js";
import { shielded } from "../combat/shield.js";
import { damageZombie } from "../combat/weapons.js";
import { aimHeight } from "../entities/companions.js";
import { NET, KEEPER, netFx } from "../net/common.js";
import { holdGun, reach } from "../render/bodies.js";
import { holdFor } from "../render/motion.js";
import { fireTracer, sparkPS, spawnParticles } from "../render/particles.js";
import { glowSprite } from "../render/textures.js";
import { STAND, keeper } from "./gunStand.js";

var V=THREE.Vector3;
export var KEEPER_RANGE=14;
var GUN=1, PAUSE=1.05, CALM=3, TURN=1.1, NO_PERKS={};         /* the shotgun; their shots carry none of your upgrades */
/* the stand itself is solid, so the line of fire starts just in front of the counter */
var FRONT=1.5, EYE=1.55;

var who=null, flash=null, foe=null, draw=0, wait=0, calm=0, look=0, kick=0, since=9, shots=0, aimYaw=0, aimPitch=0;
var REST_L=new V(-0.34,0.06,0.46), REST_R=new V(0.34,0.06,0.46), UNDER_L=new V(-0.16,-0.1,0.4), UNDER_R=new V(0.14,-0.1,0.48);
var OUT_L=new V(-0.7,-0.5,-0.4), OUT_R=new V(0.7,-0.5,-0.4), DOWN=new V(0,0.2,1);
var GRIP_OUT=new V(-0.6,-1,-0.4), GRIP_PALM=new V(0.6,0.2,0.6), FORE_OUT=new V(0.7,-1,0), FORE_PALM=new V(-0.3,1,0);
var a=new V(), b=new V(), palm=new V(), hint=new V(), m4=new THREE.Matrix4(), low=new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5,1.0,0.2)), aim=new THREE.Quaternion(), eu=new THREE.Euler();

/* Only what is in front of the stand, in range, and not behind a wall. */
function height(z,range){
  if (!z||z.dead||Math.abs(z.pos.y)>3) return 0;
  var dx=z.pos.x-STAND.x, dz=z.pos.z-STAND.z;
  if (dx<FRONT||Math.hypot(dx,dz)>range||Math.abs(Math.atan2(-dz,dx))>TURN) return 0;
  return aimHeight(z,STAND.x+FRONT,EYE,STAND.z+dz*FRONT/dx);
}
function pick(){
  if (S.G.zombies.indexOf(foe)>=0&&height(foe,KEEPER_RANGE+2)) return foe;      /* some leave without dying */
  var best=null, near=1e9;
  S.G.zombies.forEach(function(z){
    var d=Math.hypot(z.pos.x-STAND.x,z.pos.z-STAND.z);
    if (d<near&&height(z,KEEPER_RANGE)){ near=d; best=z; }
  });
  return best;
}
function muzzle(){
  keeper.group.updateWorldMatrix(true,true);
  return flash.getWorldPosition(new V());
}
/* What everyone sees and hears of a shot at that point. */
export function keeperShot(x,y,z){
  if (!keeper||!flash) return;
  calm=CALM; draw=Math.max(draw,0.9); shots++; kick=1; since=0;
  aimYaw=clamp(Math.atan2(-(z-STAND.z),x-STAND.x),-TURN,TURN);
  var from=muzzle();
  for (var i=0;i<6;i++) fireTracer(from.clone(),new V(x+rand(-0.35,0.35),y+rand(-0.35,0.35),z+rand(-0.35,0.35)),0xffd98a,{width:1.2,life:0.12,opacity:0.8});
  spawnParticles(sparkPS,from.x,from.y,from.z,8,0xffb45e,2.4,0.16,-1);
  flash.material.opacity=1; flash.material.rotation=rand(0,6.283);
  placed(STAND.x+1,STAND.z,function(){ gunshot("shotgun"); });
}
function fire(high){
  var from=new V(STAND.x+0.4,EYE,STAND.z), pt=new V(foe.pos.x,foe.pos.y+high,foe.pos.z), dir=pt.clone().sub(from).normalize();
  keeperShot(pt.x,pt.y,pt.z);
  if (NET.mode==="host") netFx({kind:"keeper",x:pt.x,z:pt.z,to:[pt.x,pt.y,pt.z]});
  damageZombie(foe,40*(1+(S.G.wave-1)*0.22),{point:pt,companion:true,source:"Shopkeeper",stats:NO_PERKS,ownerId:KEEPER,
    shield:shielded(foe,from,pt),dir:{x:dir.x,z:dir.z}});
}
function ready(){                                             /* first time at this stand */
  who=keeper; foe=null; draw=0; wait=0; calm=0; kick=0; since=9; aimYaw=0; aimPitch=0;
  if (!keeper.flash){ keeper.flash=glowSprite("rgba(255,190,90,1)",0.9,0); keeper.gunG.add(keeper.flash); }
  flash=keeper.flash;
}
function hands(d){
  var g=keeper.gunG, t=clamp(d/0.35,0,1), up=clamp((d-0.35)/0.65,0,1); up=up*up*(3-2*up); t=t*t*(3-2*t);
  g.visible=d>0.3;
  if (d<=0.35){
    reach(keeper.armL,a.copy(REST_L).lerp(UNDER_L,t),OUT_L,DOWN);
    reach(keeper.armR,a.copy(REST_R).lerp(UNDER_R,t),OUT_R,DOWN);
  }
  if (!g.visible||!keeper.parts) return;
  var hold=holdFor(GUN,keeper.parts), pump=since<0.72?Math.max(0,Math.sin((since-0.28)/0.44*Math.PI))*(since>0.28?1:0):0;
  aim.setFromEuler(eu.set(-(aimPitch+kick*0.13),0.06,0));
  g.quaternion.copy(low).slerp(aim,up);
  a.set(-0.12,-0.02,0.24); b.set(-0.115,0.53+aimPitch*0.12,0.1-hold.butt-kick*0.07);
  g.position.copy(a).lerp(b,up);
  if (d>0.35){
    g.updateMatrix(); m4.copy(g.matrix);
    reach(keeper.armL,a.copy(hold.grip).applyMatrix4(m4),hint.copy(OUT_L).lerp(GRIP_OUT,up),palm.copy(DOWN).lerp(GRIP_PALM,up));
    a.copy(hold.fore); a.z-=pump*0.1;
    reach(keeper.armR,a.applyMatrix4(m4),hint.copy(OUT_R).lerp(FORE_OUT,up),palm.copy(DOWN).lerp(FORE_PALM,up));
  }
}
/** Once a frame against zombies. */
export function keeperTick(dt){
  if (!keeper) return;
  if (who!==keeper) ready();
  look-=dt; wait-=dt; calm-=dt; since+=dt; kick*=Math.exp(-9*dt);
  flash.material.opacity=Math.max(0,flash.material.opacity-dt*14);
  if (look<=0){ look=0.15; foe=pick(); }
  if (foe&&foe.dead) foe=null;
  if (foe) calm=CALM;
  var armed=calm>0;
  if (armed&&draw===0){                                        /* taken afresh: the model may have loaded since */
    holdGun(keeper,GUN);
    keeper.held.traverse(function(o){ o.castShadow=false; });
    flash.position.set(keeper.muzzle[0],keeper.muzzle[1],keeper.muzzle[2]+0.06); wait=0;
  }
  draw=clamp(draw+(armed?dt/0.55:-dt/0.8),0,1);
  var wantYaw=0, wantPitch=0;
  if (foe){
    var dx=foe.pos.x-STAND.x, dz=foe.pos.z-STAND.z;
    wantYaw=clamp(Math.atan2(-dz,dx),-TURN,TURN); wantPitch=Math.atan2(foe.pos.y+1.15*foe.mesh.group.scale.x-EYE,Math.hypot(dx,dz));
  } else if (armed){ wantYaw=aimYaw; wantPitch=aimPitch; }
  aimYaw+=(wantYaw-aimYaw)*Math.min(1,dt*9); aimPitch+=(wantPitch-aimPitch)*Math.min(1,dt*9);
  /* in co-op a guest's shots come from the host */
  if (foe&&NET.mode!=="guest"&&draw>=1&&wait<=0&&Math.abs(wantYaw-aimYaw)<0.12){
    var high=height(foe,KEEPER_RANGE+2);
    if (high){ wait=PAUSE; fire(high); if (foe&&foe.dead) foe=null; } else look=0;
  }
  var up=clamp((draw-0.2)/0.8,0,1);
  keeper.group.rotation.y=aimYaw*up;
  keeper.hips.rotation.x=0.1*(1-up)+0.04*up-kick*0.05*up;
  /* the head: down the barrel, or at whoever comes near */
  var px=S.player.pos.x-STAND.x, pz=S.player.pos.z-STAND.z, near=px>0&&Math.hypot(px,pz)<16;
  var idle=near?clamp(Math.atan2(-pz,px),-1,1):Math.sin(S.perfNow*0.4)*0.5;
  keeper.headG.rotation.y+=(idle*(1-up)-keeper.headG.rotation.y)*Math.min(1,dt*(armed?9:5));
  keeper.headG.rotation.z=0.12*up; keeper.headG.rotation.x=-aimPitch*0.6*up;
  keeper.hips.scale.y=1+Math.sin(S.perfNow*1.7)*0.005;
  hands(draw);
}
export function keeperState(){ return {x:STAND.x,z:STAND.z,armed:calm>0,draw:draw,gun:!!keeper&&keeper.gunG.visible,shots:shots,foe:foe?foe.type:null}; }
