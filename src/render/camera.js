import * as THREE from "three";
import { S } from "../core/state.js";
import { $, REDUCED, clamp, lerp, rand } from "../core/utils";
import { camera } from "./renderer.js";
import { akimboModel, flashCore, flashLight, flashSprite, gunModels, handL, handR, viewmodel } from "./guns.js";
import { WEAPONS } from "../game/state.js";
import { currentSpread } from "../combat/weapons.js";
import { updateLaserSight } from "../game/meta.js";

export var HAND_POS;

export function updateCameraAndGun(dt){
  var bobY=0,bobX=0;
  var spd=Math.hypot(S.player.vel.x,S.player.vel.z);
  if (!REDUCED&&S.player.grounded&&spd>0.6){
    bobY=Math.sin(S.player.bobT*2)*0.021*clamp(spd/5,0,1)*(1-S.G.ads*0.8);
    bobX=Math.cos(S.player.bobT)*0.014*clamp(spd/5,0,1)*(1-S.G.ads*0.8);
  }
  var shakeX=0,shakeY=0;
  if (S.G&&S.G.shake>0&&!REDUCED){
    shakeX=rand(-1,1)*S.G.shake*0.012;
    shakeY=rand(-1,1)*S.G.shake*0.012;
    S.G.shake=Math.max(0,S.G.shake-dt*2.4);
  }
  var deathFall=0;
  if (S.G&&S.G.over) deathFall=clamp((S.perfNow-(S.G.deathAt||S.perfNow))*0.9,0,1);
  camera.position.set(S.player.pos.x,
    S.player.pos.y+S.player.eyeH+bobY-S.player.landDip-deathFall*1.15,
    S.player.pos.z);
  camera.rotation.y=S.player.yaw+shakeX;
  camera.rotation.x=S.player.pitch+shakeY+S.G.recoil*0.012;
  camera.rotation.z=clamp(-S.player.vel.x*Math.cos(S.player.yaw)*0.0035,-0.02,0.02)
    +deathFall*0.7;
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
  var reloadDip=0,reloadRot=0;
  if (S.G.reloadT>0&&S.G.reloadDur){
    var rp=1-S.G.reloadT/S.G.reloadDur;
    reloadDip=Math.sin(rp*Math.PI)*0.13;
    reloadRot=Math.sin(rp*Math.PI)*0.65;
  }
  S.swayX=lerp(S.swayX,0,dt*7); S.swayY=lerp(S.swayY,0,dt*7);
  gm.group.position.set(
    base.x+S.swayX*(1-adsT)+bobX*0.55,
    base.y+S.swayY*(1-adsT)+bobY*0.7-switchDip-reloadDip,
    base.z+S.G.recoil*0.045);
  var sprintSway=S.G.sprinting?Math.sin(S.player.bobT*2)*0.06:0;
  var meleeSwingRot=S.G.meleeT>0?Math.sin((1-S.G.meleeT/0.32)*Math.PI):0;
  gm.group.rotation.set(S.G.recoil*0.09+reloadRot-meleeSwingRot*0.9,
    S.swayX*1.6-meleeSwingRot*0.7,reloadRot*0.35+sprintSway-meleeSwingRot*1.1);
  if (WEAPONS[S.G.weapon].id==="katana") gm.group.rotation.z+=0.5;
  /* akimbo left pistol */
  var showAkimbo=WEAPONS[S.G.weapon].id==="pistol"&&S.G.stats.akimbo>0&&viewmodel.visible;
  akimboModel.group.visible=!!showAkimbo;
  if (showAkimbo){
    akimboModel.group.position.set(-base.x+S.swayX,base.y+bobY*0.7-switchDip,base.z+S.G.recoil*0.045);
    akimboModel.group.rotation.set(S.G.recoil*0.09,-S.swayX*1.6,0);
  }
  updateLaserSight(gm);
  var hp=HAND_POS[S.G.weapon];
  handR.position.lerpVectors(hp.r,
    new THREE.Vector3(hp.r.x-gm.hip.x+gm.ads.x,hp.r.y-gm.hip.y+gm.ads.y,hp.r.z),adsT);
  handL.position.lerpVectors(hp.l,
    new THREE.Vector3(hp.l.x-gm.hip.x+gm.ads.x,hp.l.y-gm.hip.y+gm.ads.y,hp.l.z),adsT);
  handR.position.y+=bobY*0.7-switchDip-reloadDip+narrow*0.05;
  handL.position.y+=bobY*0.7-switchDip-reloadDip+narrow*0.05;
  handR.position.x*=1-narrow*0.58; handL.position.x*=1-narrow*0.58;
  handR.position.z-=narrow*0.34; handL.position.z-=narrow*0.34;
  handR.visible=handL.visible=viewmodel.visible;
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
  {r:new THREE.Vector3(0.24,-0.32,-0.3),l:new THREE.Vector3(0.05,-0.34,-0.3)}
];
}
