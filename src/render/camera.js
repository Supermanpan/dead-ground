import { showSpread } from "../ui/crosshairMenu.js";
import { placeDot, showRedDot } from "./redDot.js";
import * as THREE from "three";
import { S } from "../core/state.js";
import { $, REDUCED, clamp, lerp, rand } from "../core/utils";
import { camera } from "./renderer.js";
import { runBelt } from "./ammoBelt.js";
import { bombWork } from "./bombHands.js";
import { showAttachments } from "./attachView.js";
import { sharpenGun } from "./gunDress.js";
import { akimboModel, dualModel, flashCore, flashLight, flashSprite, gunModels, viewmodel } from "./guns.js";
import { gunKickTick, initCases, slideBack } from "./gunKick.js";
import { reloadMove } from "./reloadMoves.js";
import { bladePose, buildHands, cameraKnock, poseParts, reloadOffset, sparesNow } from "./reloadRig.js";
import { SPRINT_CALM, SPRINT_FEEL, shape } from "./sprintFeel";
import { WEAPONS } from "../game/state.js";
import { currentSpread, settleShots } from "../combat/weapons.js";
import { updateLaserSight } from "../game/meta.js";

function pumpStroke(p){       /* back, hold, forward */
  function ease(v){ v=clamp(v,0,1); return v*v*(3-2*v); }
  return ease((p-0.25)/0.25)*(1-ease((p-0.55)/0.3));
}

var cocked=0;
/* Turns a gun held beside the eye in, so that its barrel points at the middle of the crosshair this far out. */
var AIM_AT=14;
function toeIn(gm,at){
  var x=at.x+gm.muzzle.x, y=at.y+gm.muzzle.y, d=AIM_AT+at.z;
  return {yaw:Math.atan2(x,d),pitch:Math.atan2(-y,Math.hypot(x,d))};
}
/* guns whose cocking handle does not travel with the shots */
var STILL={smg:true,mp7:true,mp9:true,ump45:true,p90:true,aug:true,famas:true};
export function updateCameraAndGun(dt){
  var feel=REDUCED?SPRINT_CALM:SPRINT_FEEL, run=shape(S.G.sprintK||0)*(1-S.G.ads);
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
  var dot=showRedDot(gm,WEAPONS[S.G.weapon]), base=new THREE.Vector3().lerpVectors(gm.hip,dot||gm.ads,adsT);
  var narrow=clamp(1-camera.aspect,0,0.62);
  base.x*=1-narrow*0.58;
  base.z-=narrow*0.34;
  base.y+=narrow*0.05;
  var switchDip=S.G.switchT>0?Math.sin((S.G.switchT/0.34)*Math.PI)*0.24:0;
  /* reload, and the bolt or pump working between shots */
  var w=WEAPONS[S.G.weapon];
  var rp=S.G.reloadT>0&&S.G.reloadDur?1-S.G.reloadT/S.G.reloadDur:0;
  var akimbo=w.id==="pistol"&&S.G.stats.akimbo>0, two=!!w.dual||akimbo, move=reloadMove(w.id,two);
  if (!move) rp=0;
  var cp=!rp&&S.G.cycleT>0?1-S.G.cycleT/S.G.cycleDur:0, cycle=cp&&!(move&&move.cycle)?pumpStroke(cp):0;
  var jolt=gunKickTick(dt,adsT), works=w.id==="shotgun"||w.pump||w.bolt||w.id==="sniper";
  var pose=reloadOffset(move,S.G.weapon,rp,cp,S.G.shellLead||0,dt), kick=REDUCED?[0,0,0,0,0,0]:pose.kick, nod=REDUCED?[0,0,0]:cameraKnock();
  var px0=pose.p[0]+kick[0], py0=pose.p[1]+kick[1], pz0=pose.p[2]+kick[2];
  if (!S.spec){ camera.rotation.x+=nod[0]; camera.rotation.y+=nod[1]; camera.rotation.z+=nod[2]; }
  if (gm.kinds) Object.keys(gm.kinds).forEach(function(k){ gm.kinds[k].visible=k===S.G.nadeSel; });
  /* sprinting carries the gun lower and turned aside */
  var low=shape(S.G.gunDown||0)*(1-S.G.ads);
  viewmodel.position.y=-feel.drop*low; viewmodel.rotation.y=feel.turn*low; viewmodel.position.x=-feel.turn*low*0.12;
  if (gm.optic) gm.optic.visible=!!S.G.scopes[w.id];
  if (w.scope) $("cross").style.visibility=S.G.ads>0.5?"hidden":"visible";
  S.swayX=lerp(S.swayX,0,dt*7); S.swayY=lerp(S.swayY,0,dt*7);
  cocked=lerp(cocked,S.nadeCocked?1:0,Math.min(1,dt*14));       /* drawn back, ready to throw */
  gm.group.position.set(
    base.x+S.swayX*(1-adsT)+bobX*0.55+px0,
    base.y+S.swayY*(1-adsT)+bobY*0.7-switchDip+py0+jolt.y+cocked*0.05,
    base.z+jolt.z+pz0+cocked*0.1);
  var held=w.dual?{x:0.13,y:-0.17,z:base.z}:base, toe=w.melee||w.nade?{yaw:0.13,pitch:0}:toeIn(gm,held);
  gm.group.rotation.set(jolt.pitch+toe.pitch*(1-adsT)+pose.r[0]+kick[3]+cycle*0.05,
    S.swayX*1.6+toe.yaw*(1-adsT)+pose.r[1]+kick[4]+jolt.yaw,pose.r[2]+kick[5]+jolt.roll);
  var cut=bladePose(w.id,dt);
  if (cut){                                                   /* blades have their own moves, drawing included */
    gm.group.position.set(base.x+cut.p[0]+S.swayX+bobX*0.55,base.y+cut.p[1]+S.swayY+bobY*0.7,base.z+cut.p[2]);
    gm.group.rotation.set(cut.r[0],cut.r[1]+S.swayX*1.6,cut.r[2]);
  }
  /* a second pistol mirrors the first; aiming only brings a pair closer */
  var second=w.dual?dualModel:akimbo?akimboModel:null, shown=viewmodel.visible;
  if (w.dual){ gm.group.position.x=0.13-0.05*adsT+px0; gm.group.position.y=-0.17+S.swayY+bobY*0.7-switchDip+py0+jolt.y; }
  akimboModel.group.visible=akimbo&&shown; dualModel.group.visible=!!w.dual&&shown;
  if (second){
    second.group.rotation.order="YXZ";
    second.group.position.set(-gm.group.position.x,gm.group.position.y,gm.group.position.z);
    second.group.rotation.set(gm.group.rotation.x,-gm.group.rotation.y,-gm.group.rotation.z);
  }
  sharpenGun(w.id,S.perfNow); showAttachments(w,S.G.weapon,second);
  settleShots(); updateLaserSight(gm); placeDot(gm,adsT);
  var slides=!!gm.anim&&!gm.anim.swing&&!STILL[w.id];          /* a belt cover, a cylinder or a cocking handle stays put */
  poseParts(gm,move,{id:w.nade?"nade":w.id,gun:S.G.weapon,t:pose.t,rp:rp,cp:cp,pump:works?cycle:slides?slideBack(false):0,pump2:slides?slideBack(!!w.dual):0,two:two,second:second,
    elbow:cut&&cut.e,
    show:shown&&adsT<0.6,left:!w.recharge});   /* arms stay out of the sight picture */
  runBelt(w.id,S.G.ammo[S.G.weapon],dt,rp>0&&pose.t>=move.magIn,rp>0?sparesNow(S.G.weapon):null);
  if (bombWork(shown,dt)){ gm.group.visible=false; if (second) second.group.visible=false; }
  /* muzzle flash decay */
  flashSprite.material.opacity=Math.max(0,flashSprite.material.opacity-dt*22);
  flashCore.material.opacity=Math.max(0,flashCore.material.opacity-dt*26);
  flashLight.intensity=Math.max(0,flashLight.intensity-dt*340);
  /* crosshair spread */
  showSpread(currentSpread());
  /* hurt vignette */
  var lowHp=S.player.hp/S.player.maxhp<0.3&&!S.G.over;
  $("hurtvig").style.opacity=clamp(S.player.hurtT*1.1+(lowHp?0.4+Math.sin(S.perfNow*5)*0.16:0),0,0.95);
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initRenderCamera() {

/* ============================== camera & viewmodel ============================== */
camera.rotation.order="YXZ";
buildHands();
initCases();
gunModels.forEach(function(m){ m.group.rotation.order="YXZ"; });
}
