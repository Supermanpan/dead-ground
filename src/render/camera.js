import { updateOutlines } from "./outline.js";
import * as THREE from "three";
import { S } from "../core/state.js";
import { $, REDUCED, clamp, lerp, rand } from "../core/utils";
import { camera } from "./renderer.js";
import { akimboModel, dualModel, flashCore, flashLight, flashSprite, gunModels, handL, handR, viewmodel } from "./guns.js";
import { reloadPose, window4 } from "./reloadAnim";
import { shape, sprintFeel } from "./sprintFeel";
import { WEAPONS } from "../game/state.js";
import { currentSpread } from "../combat/weapons.js";
import { updateLaserSight } from "../game/meta.js";

export var HAND_POS;

var _hand=new THREE.Vector3(), _box=new THREE.Box3();
/* Where a moving part is right now, in viewmodel space, just below it. */
function handTarget(gm,p){
  gm.group.updateMatrixWorld(true);
  _box.setFromObject(p).getCenter(_hand);
  viewmodel.worldToLocal(_hand);
  _hand.x+=gm.anim.grab[0]; _hand.y+=gm.anim.grab[1]-0.025; _hand.z+=gm.anim.grab[2];
  return _hand;
}
function animateParts(gm,pose,cycle,rp){
  var a=gm.anim;
  if (!a) return;
  var m=a.mag, seat=m.userData.seat;
  m.position.set(seat.x+a.drop[0]*pose.mag,seat.y+a.drop[1]*pose.mag,seat.z+a.drop[2]*pose.mag);
  if (a.loose) m.visible=rp>0.05&&rp<0.82;           /* a shell only shows while being loaded */
  else m.rotation.x=-pose.mag*0.35;
  var k=Math.max(pose.action,cycle), home=a.action.userData.seat;
  a.action.position.set(home.x+a.travel[0]*k,home.y+a.travel[1]*k,home.z+a.travel[2]*k);
  if (a.swing) a.action.rotation.x=a.swing*k;
}

export function updateCameraAndGun(dt){
  updateOutlines();
  var feel=REDUCED?sprintFeel("off"):sprintFeel(S.sprintFeel), run=shape(S.G.sprintK||0)*(1-S.G.ads);
  var bobY=0,bobX=0;
  var spd=Math.hypot(S.player.vel.x,S.player.vel.z);
  if (!REDUCED&&S.player.grounded&&spd>0.6){
    bobY=Math.sin(S.player.bobT*2)*0.021*clamp(spd/5,0,1)*(1-S.G.ads*0.8);
    bobX=Math.cos(S.player.bobT)*0.014*clamp(spd/5,0,1)*(1-S.G.ads*0.8);
    bobY*=1+feel.bob*run; bobX*=1+feel.bob*run;
  }
  var shakeX=0,shakeY=0;
  if (S.G&&S.G.shake>0&&!REDUCED){
    shakeX=rand(-1,1)*S.G.shake*0.012;
    shakeY=rand(-1,1)*S.G.shake*0.012;
    S.G.shake=Math.max(0,S.G.shake-dt*2.4);
  }
  if (S.G&&S.G.screamT>0){            /* a screamer: hard shake that dies away */
    var sk=S.G.screamT/1.6*S.G.screamPower;
    shakeX+=rand(-1,1)*sk*0.035; shakeY+=rand(-1,1)*sk*0.035;
    S.G.screamT=Math.max(0,S.G.screamT-dt);
  }
  $("screamvig").style.opacity=S.G&&S.G.screamT>0?S.G.screamT/1.6*S.G.screamPower:0;
  var deathFall=0;
  if (S.G&&S.G.over) deathFall=clamp((S.perfNow-(S.G.deathAt||S.perfNow))*0.9,0,1);
  camera.position.set(S.player.pos.x,
    S.player.pos.y+S.player.eyeH+bobY-S.player.landDip-deathFall*1.15,
    S.player.pos.z);
  camera.rotation.y=S.player.yaw+shakeX+S.G.punchYaw;
  camera.rotation.x=S.player.pitch+shakeY+S.G.punchPitch;
  camera.rotation.z=clamp(-S.player.vel.x*Math.cos(S.player.yaw)*0.0035,-0.02,0.02)
    +deathFall*0.7;
  /* lean into a slide */
  S.player.slideRoll=lerp(S.player.slideRoll||0,S.G&&S.G.slideT>0&&!REDUCED?0.07:0,0.18);
  camera.rotation.z+=S.player.slideRoll+(S.player.grounded?Math.cos(S.player.bobT)*feel.lean*run:0);
  /* watching a team-mate: their eyes, not yours */
  if (S.spec){
    camera.position.set(S.spec.x,S.spec.y,S.spec.z);
    camera.rotation.set(S.spec.pitch,S.spec.yaw,0);
  }
  /* viewmodel */
  var gm=gunModels[S.G.weapon];
  gunModels.forEach(function(m,i){ m.group.visible=i===S.G.weapon; });
  var adsT=S.G.ads*S.G.ads*(3-2*S.G.ads);
  var base=new THREE.Vector3().lerpVectors(gm.hip,gm.ads,adsT);
  var narrow=clamp(1-camera.aspect,0,0.62);
  base.x*=1-narrow*0.58;
  base.z-=narrow*0.34;
  base.y+=narrow*0.05;
  var switchDip=S.G.switchT>0?Math.sin((S.G.switchT/0.34)*Math.PI)*0.24:0;
  /* reload, and the bolt or pump working between shots */
  var w=WEAPONS[S.G.weapon];
  var rp=S.G.reloadT>0&&S.G.reloadDur?1-S.G.reloadT/S.G.reloadDur:0;
  var pose=reloadPose(w.like==="shotgun"&&!w.shellReload?"rifle":w.like||w.id,rp);
  var cycle=0;
  if (!rp&&S.G.cycleT>0){
    var cp=1-S.G.cycleT/S.G.cycleDur;
    cycle=window4(cp,0.25,0.5,0.55,0.85);
  }
  animateParts(gm,pose,cycle,rp);
  if (gm.kinds) Object.keys(gm.kinds).forEach(function(k){ gm.kinds[k].visible=k===S.G.nadeSel; });
  /* sprinting carries the gun lower and turned aside */
  var low=shape(S.G.gunDown||0)*(1-S.G.ads);
  viewmodel.position.y=-feel.drop*low; viewmodel.rotation.y=feel.turn*low; viewmodel.position.x=-feel.turn*low*0.12;
  if (gm.optic) gm.optic.visible=!!S.G.scopes[w.id];
  if (w.scope) $("cross").style.visibility=S.G.ads>0.5?"hidden":"visible";
  S.swayX=lerp(S.swayX,0,dt*7); S.swayY=lerp(S.swayY,0,dt*7);
  gm.group.position.set(
    base.x+S.swayX*(1-adsT)+bobX*0.55+pose.pos[0],
    base.y+S.swayY*(1-adsT)+bobY*0.7-switchDip+pose.pos[1],
    base.z+S.G.recoil*0.045+pose.pos[2]);
  var meleeSwingRot=S.G.meleeT>0?Math.sin((1-S.G.meleeT/0.32)*Math.PI):0;
  gm.group.rotation.set(S.G.recoil*0.09*(1-adsT*0.85)+pose.rot[0]+cycle*0.05-meleeSwingRot*0.9,
    S.swayX*1.6-meleeSwingRot*0.7+0.13*(1-adsT)+pose.rot[1],pose.rot[2]-meleeSwingRot*1.1);
  if (WEAPONS[S.G.weapon].id==="katana") gm.group.rotation.z+=0.5;
  /* akimbo left pistol */
  var showAkimbo=WEAPONS[S.G.weapon].id==="pistol"&&S.G.stats.akimbo>0&&viewmodel.visible;
  akimboModel.group.visible=!!showAkimbo;
  if (showAkimbo){
    akimboModel.group.position.set(-base.x+S.swayX,base.y+bobY*0.7-switchDip,base.z+S.G.recoil*0.045);
    akimboModel.group.rotation.set(S.G.recoil*0.09,-S.swayX*1.6,0);
  }
  updateLaserSight(gm);
  dualModel.group.visible=!!w.dual&&viewmodel.visible;
  if (w.dual){      /* the other pistol mirrors the first; aiming only brings them closer */
    gm.group.position.x=0.13-0.05*adsT; gm.group.position.y=-0.17+S.swayY+bobY*0.7-switchDip+pose.pos[1];
    dualModel.group.position.set(-gm.group.position.x,gm.group.position.y,gm.group.position.z);
    dualModel.group.rotation.set(gm.group.rotation.x,-gm.group.rotation.y,-gm.group.rotation.z);
  }
  var hp=HAND_POS[S.G.weapon]||HAND_POS[["rifle","shotgun","pistol","smg","sniper","lmg"].indexOf(w.like)];
  handR.position.lerpVectors(hp.r,
    new THREE.Vector3(hp.r.x-gm.hip.x+gm.ads.x,hp.r.y-gm.hip.y+gm.ads.y,hp.r.z),adsT);
  handL.position.lerpVectors(hp.l,
    new THREE.Vector3(hp.l.x-gm.hip.x+gm.ads.x,hp.l.y-gm.hip.y+gm.ads.y,hp.l.z),adsT);
  handR.position.y+=bobY*0.7-switchDip+pose.pos[1]+narrow*0.05;
  handL.position.y+=bobY*0.7-switchDip+pose.pos[1]+narrow*0.05;
  handR.position.x*=1-narrow*0.58; handL.position.x*=1-narrow*0.58;
  handR.position.z-=narrow*0.34; handL.position.z-=narrow*0.34;
  /* the left hand leaves the fore-end to work the magazine or action */
  if (gm.anim){
    if (pose.toMag>0) handL.position.lerp(handTarget(gm,gm.anim.mag),pose.toMag);
    var toAct=w.id==="shotgun"||w.pump?Math.max(cycle,pose.toAction):pose.toAction;
    if (toAct>0) handL.position.lerp(handTarget(gm,gm.anim.action),toAct);
  }
  handR.visible=handL.visible=viewmodel.visible&&adsT<0.6;   /* arms stay out of the sight picture */
  if (w.gear||w.recharge) handL.visible=false;
  if (w.dual){ handR.position.copy(gm.group.position); handL.position.copy(dualModel.group.position);
    [handR,handL].forEach(function(h){ h.position.y-=0.08; h.position.z+=0.05; }); }
  /* muzzle flash decay */
  flashSprite.material.opacity=Math.max(0,flashSprite.material.opacity-dt*22);
  flashCore.material.opacity=Math.max(0,flashCore.material.opacity-dt*26);
  flashLight.intensity=Math.max(0,flashLight.intensity-dt*340);
  /* crosshair spread */
  var px=clamp(5+currentSpread()*1050,5,64);
  $("tick-t").style.transform="translateY("+(-px-9)+"px)";
  $("tick-b").style.transform="translateY("+px+"px)";
  $("tick-l").style.transform="translateX("+(-px-9)+"px)";
  $("tick-r").style.transform="translateX("+px+"px)";
  /* hurt vignette */
  var lowHp=S.player.hp/S.player.maxhp<0.3&&!S.G.over;
  $("hurtvig").style.opacity=clamp(S.player.hurtT*1.1+(lowHp?0.4+Math.sin(S.perfNow*5)*0.16:0),0,0.95);
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initRenderCamera() {

/* ============================== camera & viewmodel ============================== */
camera.rotation.order="YXZ";
HAND_POS = [
  {r:new THREE.Vector3(0.215,-0.3,-0.3),l:new THREE.Vector3(0.205,-0.245,-0.84)},
  {r:new THREE.Vector3(0.215,-0.3,-0.26),l:new THREE.Vector3(0.205,-0.24,-0.8)},
  {r:new THREE.Vector3(0.2,-0.285,-0.32),l:new THREE.Vector3(0.17,-0.27,-0.36)},
  {r:new THREE.Vector3(0.205,-0.29,-0.3),l:new THREE.Vector3(0.2,-0.24,-0.62)},
  {r:new THREE.Vector3(0.215,-0.3,-0.3),l:new THREE.Vector3(0.205,-0.245,-0.8)},
  {r:new THREE.Vector3(0.22,-0.31,-0.28),l:new THREE.Vector3(0.21,-0.25,-0.74)},
  {r:new THREE.Vector3(0.215,-0.3,-0.26),l:new THREE.Vector3(0.205,-0.25,-0.66)},
  {r:new THREE.Vector3(0.24,-0.32,-0.3),l:new THREE.Vector3(0.05,-0.34,-0.3)},
  {r:new THREE.Vector3(0.21,-0.21,-0.31),l:new THREE.Vector3(0,-0.6,0)},
  {r:new THREE.Vector3(0.21,-0.23,-0.33),l:new THREE.Vector3(0,-0.6,0)}
];
}
