/* What a shot does to the gun in your hands: it jumps back and up on a spring, the slide or bolt
   runs back and forward, and the empty case flies out to the right and rings on the floor. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { REDUCED, rand } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { groundHeightAt } from "../world/zones.js";
import { scene } from "./renderer.js";
import { dualModel, gunModels } from "./guns.js";

/* ---- the spring ---- */
/* back, up, pitch, yaw, roll: each has a place and a speed */
var STIFF=[520,420,380,300,260], DAMP=[30,27,24,21,18];
var at=[0,0,0,0,0], speed=[0,0,0,0,0], side=1, slideT=9, secondFired=false, handGun=-1;
export function kickGun(w,left){
  var k=Math.min(1.5,0.5+w.kick*15), small=REDUCED?0.35:1;      /* 0.6 for a pistol, 1.5 for an AWP */
  side=Math.random()<0.5?-1:1;
  speed[0]+=1.9*k*small; speed[1]+=0.4*k*small; speed[2]+=3*k*small;
  speed[3]+=side*0.8*k*small; speed[4]-=side*2.2*k*small;
  slideT=0; secondFired=left;
  if (NO_CASE[w.id]||w.grenade||w.recharge) return;
  if (w.bolt||w.pump||w.id==="sniper"||w.id==="shotgun") waiting={gun:S.G.weapon,w:w}; /* comes out when the action is worked */
  else eject(S.G.weapon,w,left);
}
/* Once a frame. ads: 0 at the hip, 1 on the sights, where the gun must stay in line with the view. */
export function gunKickTick(dt,ads){
  if (handGun!==S.G.weapon){ handGun=S.G.weapon; at.fill(0); speed.fill(0); slideT=9; waiting=null; }
  var n=Math.max(1,Math.ceil(dt/0.004)), h=dt/n;
  for (var s=0;s<n;s++) for (var i=0;i<5;i++){
    speed[i]+=(-STIFF[i]*at[i]-DAMP[i]*speed[i])*h; at[i]+=speed[i]*h;
  }
  slideT+=dt;
  if (waiting&&S.G.cycleT>0&&1-S.G.cycleT/S.G.cycleDur>0.42){ eject(waiting.gun,waiting.w,false); waiting=null; }
  moveCases(dt);
  var hip=1-ads*0.72;
  return {z:at[0]*(1-ads*0.35),y:at[1]*hip*0.8,pitch:at[2]*hip,yaw:at[3]*hip,roll:at[4]*hip};
}
/* How far back the slide is, 0 to 1, for the gun in the right or the left hand. */
export function slideBack(left){
  if (left!==secondFired) return 0;
  return slideT<0.03?slideT/0.03*0.6+0.4:slideT<0.1?1-(slideT-0.03)/0.07:0;
}

/* ---- cases ---- */
var NO_CASE={r8:true,launcher:true,zeus:true}, MAX=70, cases=[], next=0, brass=null, waiting=null;
var LIFE=7, one=new THREE.Matrix4(), q=new THREE.Quaternion(), size=new THREE.Vector3(), p=new THREE.Vector3(), v=new THREE.Vector3(),
  axis=new THREE.Vector3(), color=new THREE.Color(), hidden=new THREE.Matrix4().makeScale(0,0,0);
export function initCases(){
  var geo=new THREE.LatheGeometry([[0,-0.5],[0.52,-0.5],[0.52,-0.44],[0.42,-0.42],[0.42,-0.39],[0.5,-0.36],[0.46,0.28],[0.34,0.4],[0.34,0.5],[0.25,0.5],[0.25,0.1]]
    .map(function(r){ return new THREE.Vector2(r[0],r[1]); }),10);
  brass=new THREE.InstancedMesh(geo,new THREE.MeshStandardMaterial({metalness:0.55,roughness:0.3,side:THREE.DoubleSide,emissive:0x2a1c06}),MAX);
  brass.frustumCulled=false; brass.castShadow=false;
  for (var i=0;i<MAX;i++){ brass.setMatrixAt(i,hidden); brass.setColorAt(i,color.setHex(0xffffff)); }
  brass.visible=false; scene.add(brass);
}
export function flyingCases(){ return cases.filter(Boolean); }
function eject(gun,w,left){
  if (!brass) return;
  var gm=gunModels[gun], from=left?dualModel.group:gm.group, act=gm.anim&&gm.anim.action, seat=act&&act.userData.seat;
  /* the port: right side, above the grip */
  p.set(0.03,Math.max(0.012,seat?seat.y:0.02),seat?Math.max(-0.3,Math.min(0.02,seat.z)):-0.05);
  from.updateWorldMatrix(true,false); from.localToWorld(p);
  var yaw=S.player.yaw, rx=Math.cos(yaw), rz=-Math.sin(yaw), fx=-Math.sin(yaw), fz=-Math.cos(yaw);
  var out=rand(1.7,2.5), on=rand(-0.5,0.15), shell=w.pellets>1, big=w.id==="sniper"||w.bolt||w.kick>=0.01;
  var i=next; next=(next+1)%MAX;
  cases[i]={t:0,x:p.x,y:p.y,z:p.z,vx:rx*out+fx*on+S.player.vel.x,vy:rand(1.3,2),vz:rz*out+fz*on+S.player.vel.z,
    rot:new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI/2,yaw,rand(-0.3,0.3),"YXZ")),
    ax:rand(-1,1),ay:rand(-1,1),az:rand(-1,1),spin:rand(14,26),rung:0,still:false,shell:shell,
    r:shell?0.021:big?0.0125:0.0105,l:shell?0.062:big?0.043:0.023};
  brass.setColorAt(i,color.setHex(shell?0xc22a1c:0xe0a83c)); brass.instanceColor.needsUpdate=true;
  brass.visible=true;
}
function moveCases(dt){
  var any=false;
  for (var i=0;i<cases.length;i++){
    var c=cases[i];
    if (!c) continue;
    any=true; c.t+=dt;
    if (c.t>LIFE){ cases[i]=null; brass.setMatrixAt(i,hidden); continue; }
    if (!c.still){
      c.vy-=9.8*dt; c.x+=c.vx*dt; c.y+=c.vy*dt; c.z+=c.vz*dt;
      c.rot.premultiply(q.setFromAxisAngle(axis.set(c.ax,c.ay,c.az).normalize(),c.spin*dt));
      var floor=groundHeightAt(c.x,c.z,c.y)+c.r*0.5;
      if (c.y<floor&&c.vy<0){
        c.y=floor; c.rung++;
        if (c.rung<3) sfx.casing(c.shell,c.rung);
        c.vx*=0.45; c.vz*=0.45; c.vy*=-0.34; c.spin*=0.5; c.ax=rand(-1,1); c.az=rand(-1,1);
        if (c.vy<0.35){                                      /* lies down */
          c.still=true; c.rot.setFromEuler(new THREE.Euler(Math.PI/2,0,rand(0,6.3),"XYZ"));
        }
      }
    }
    var k=Math.min(1,(LIFE-c.t)/0.6);
    brass.setMatrixAt(i,one.compose(v.set(c.x,c.y,c.z),c.rot,size.set(c.r*k,c.l*k,c.r*k)));
  }
  brass.instanceMatrix.needsUpdate=any;
  brass.visible=any;
}
export function clearCases(){ cases.forEach(function(c,i){ if (c) brass.setMatrixAt(i,hidden); }); cases=[]; waiting=null; if (brass) brass.instanceMatrix.needsUpdate=true; }
