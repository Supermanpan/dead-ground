import { splash } from "../audio/jungle.js";
import { wading } from "../modes/arena.js";
import { attachmentMods } from "../game/attachments";
import { isPvp } from "../core/state.js";
import { adsSpeed } from "../combat/ballistics";
import * as THREE from "three";
import { updateNades, nadeHold } from "../combat/grenades.js";
import { gunReloadMul } from "../game/economy";
import { S } from "../core/state.js";
import { $, REDUCED, clamp, lerp, rand } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { camera } from "../render/renderer.js";
import { groundHeightAt } from "../world/zones.js";
import { fireArc } from "../render/particles.js";
import { viewmodel } from "../render/guns.js";
import { WEAPONS } from "../game/state.js";
import { magSize } from "../game/upgrades.js";
import { joyVec, keys, touchFire } from "../input/input.js";
import { HEAD, ceilingAt, collideCircle } from "../game/collision.js";
import { damageZombie, tryFire, updateRecoil } from "../combat/weapons.js";
import { updateHUD, updateWeaponUI } from "../ui/hud.js";
import { TAG_RECOVERY, tagged } from "../modes/ffaRules";
import { CROUCH_FACTOR, MOVE, SLIDE_BOOST, SLIDE_TIME, SPRINT_FACTOR, airMove, clipVelocity, gravity, groundMove, jumpSpeed, runSpeed, slideBoost } from "../game/movement";
import { NET } from "../net/common.js";
import { netGoDown } from "../net/players.js";
import { easeSprint, shape, SPRINT_CALM, SPRINT_FEEL } from "../render/sprintFeel";
import { showDamageFrom } from "../ui/damageDir.js";
import { sprintWanted } from "../input/input.js";
import { gameOver } from "../game/flow.js";


/* ============================== player ============================== */
export function hurtPlayer(dmg,fromX,fromZ){
  if (!S.G||S.G.over) return;
  if (isPvp()) return;   /* the match owns health there */
  S.G.hurtAt=S.perfNow;
  if (NET.mode!=="solo"&&(NET.downed||NET.dead)) return;
  var absorbed=Math.min(S.player.armor,dmg*0.5);
  S.player.armor-=absorbed;
  dmg-=absorbed;
  S.player.hp-=dmg;
  S.player.hurtT=0.55;
  if (!REDUCED) S.G.shake=Math.min(1,S.G.shake+0.34);
  sfx.hurt();
  if (fromX!==undefined){
    showDamageFrom(fromX,fromZ);
  }
  updateHUD();
  if (S.player.hp<=0){
    S.player.hp=0;
    if (NET.mode!=="solo") netGoDown();
    else gameOver();
  }
}
/* Tagged: a bullet that lands takes speed away at once, and it comes back bit by bit. */
export function tagPlayer(keep){
  var was=S.player.tag===undefined?1:S.player.tag, now=tagged(was,keep);
  S.player.tag=now;
  if (S.player.grounded&&S.G.slideT<=0){ S.player.vel.x*=now/was; S.player.vel.z*=now/was; }
}
export function untag(){ S.player.tag=1; }
/* Top running speed with the held weapon, before sprint or crouch. */
export function fullSpeed(){
  var w=WEAPONS[S.G.weapon], st=S.G.stats;
  var speed=runSpeed(w.id)*st.speedMul*(S.G.adrenalineT>0?1.22:1)*(S.G.overdriveT>0?1.18:1);
  if (S.G.ads>0.5) speed*=w.scope?0.55:0.75;
  return speed;
}
/* The field of view through a sight that magnifies `x` times. */
function zoomed(fov,x){ return Math.atan(Math.tan(fov*Math.PI/360)/x)*360/Math.PI; }
/* You land on anything part of you is over, not only what is under your exact middle.
   Without this a jump from a standstill drifts too little to get onto a log or a crate. */
var FOOTING=0.36, CRAWL=1.7;
export function updatePlayer(dt){
  var st=S.G.stats;
  var crouch=keys["c"];
  var fwd=0,str=0;
  if (keys["w"]) fwd+=1;
  if (keys["s"]) fwd-=1;
  if (keys["a"]) str-=1;
  if (keys["d"]) str+=1; /* arrows turn the camera (updateKeyLook) */
  if (joyVec.active){ str=joyVec.x; fwd=-joyVec.y; }
  if (S.holdStill){ fwd=0; str=0; }            /* buy time, planting, defusing */
  /* Shift = sprint (forward only). Aiming or firing drops you out of it, and
     crouching out of a sprint slides. */
  var busy=S.mouseDown||touchFire||S.mouseClicked||S.rmbHeld||S.touchAds;
  var wasSprinting=S.G.sprinting;
  /* Press crouch while running or sprinting. A press in the air slides on landing. */
  if (crouch&&!S.G.crouchHeld) S.G.slideBufferT=0.35;
  S.G.slideBufferT=Math.max(0,S.G.slideBufferT-dt);
  S.G.slideCd=Math.max(0,S.G.slideCd-dt);
  var pace=Math.hypot(S.player.vel.x,S.player.vel.z), moving=pace>(wasSprinting?1:fullSpeed()*0.75);
  if (crouch&&S.G.slideBufferT>0&&moving&&S.player.grounded&&
      S.G.slideT<=0&&S.G.slideCd<=0&&!NET.downed){
    S.G.slideT=SLIDE_TIME; S.G.slideBufferT=0; S.G.slideCd=SLIDE_TIME+0.35;
    slideBoost(S.player.vel,fullSpeed()*SLIDE_BOOST);
    sfx.land();
  }
  S.G.crouchHeld=!!crouch;
  S.G.slideT=Math.max(0,S.G.slideT-dt);
  if (!crouch||NET.downed) S.G.slideT=0;
  var sliding=S.G.slideT>0;
  S.G.sprinting=!!(sprintWanted(fwd>0.1&&!busy&&!crouch)&&!crouch&&!busy&&fwd>0.1&&!NET.downed);
  if (sliding) S.G.sprintOut=0;                 /* the gun is up all through a slide */
  else if (S.G.sprinting) S.G.sprintOut=0.18;
  else S.G.sprintOut=Math.max(0,S.G.sprintOut-dt);
  var full=fullSpeed();
  if (S.player.tag<1) S.player.tag=Math.min(1,S.player.tag+TAG_RECOVERY*dt);
  var maxSpeed=full*(crouch?CROUCH_FACTOR:(S.G.sprinting?SPRINT_FACTOR:1))*(S.player.tag||1);
  /* Jump is decided before friction, so a buffered press on the landing frame keeps all
     the speed (bunny hop). */
  if (keys[" "]&&!S.G.jumpHeld) S.G.jumpBufferT=MOVE.jumpBuffer;
  S.G.jumpHeld=!!keys[" "];
  var wantJump=S.G.jumpBufferT>0||(MOVE.autoHop&&keys[" "]);
  if (wantJump&&!S.holdStill&&S.player.grounded&&(!crouch||sliding)&&!NET.downed&&
      ceilingAt(S.player.pos,S.player.radius)-HEAD-S.player.pos.y>0.35){            /* no jumping into what is right above you */
    S.G.slideT=0; sliding=false; S.G.jumpBufferT=0;
    S.player.vy=jumpSpeed(); S.player.grounded=false;
  }
  S.G.jumpBufferT=Math.max(0,S.G.jumpBufferT-dt);
  /* Short fixed steps, turning the view gradually, so air strafing does not depend on
     the frame rate. */
  var steps=Math.max(1,Math.ceil(dt*128)), h=dt/steps;
  var fromYaw=S.player.moveYaw===undefined?S.player.yaw:S.player.moveYaw;
  var turn=Math.atan2(Math.sin(S.player.yaw-fromYaw),Math.cos(S.player.yaw-fromYaw));
  S.player.moveYaw=S.player.yaw;
  for (var n=1;n<=steps;n++){
    var yaw=fromYaw+turn*n/steps, sy=Math.sin(yaw), cy=Math.cos(yaw);
    var wishX=(-sy*fwd+cy*str), wishZ=(-cy*fwd-sy*str);
    var wl=Math.hypot(wishX,wishZ);
    if (wl>1){ wishX/=wl; wishZ/=wl; }
    if (sliding){ var drag=Math.exp(-h*1.7); S.player.vel.x*=drag; S.player.vel.z*=drag; }
    else if (NET.downed&&S.player.grounded){          /* dragging yourself along: too slow for the normal friction to let you move at all */
      S.player.vel.x+=(wishX*CRAWL-S.player.vel.x)*Math.min(1,h*8); S.player.vel.z+=(wishZ*CRAWL-S.player.vel.z)*Math.min(1,h*8);
    }
    else (S.player.grounded?groundMove:airMove)(S.player.vel,wishX,wishZ,maxSpeed,h);
    var toX=S.player.pos.x+S.player.vel.x*h, toZ=S.player.pos.z+S.player.vel.z*h;
    S.player.pos.x=toX; S.player.pos.z=toZ;
    collideCircle(S.player.pos,S.player.radius,S.player.pos.y);
    clipVelocity(S.player.vel,S.player.pos.x-toX,S.player.pos.z-toZ);
  }
  var spd=Math.hypot(S.player.vel.x,S.player.vel.z);
  /* jump / gravity / ramps & decks */
  var floorY=groundHeightAt(S.player.pos.x,S.player.pos.z,S.player.pos.y,FOOTING);
  if (S.player.grounded){
    if (floorY<S.player.pos.y-0.75){ S.player.grounded=false; S.player.vy=0; }
    else S.player.pos.y=floorY;
  }
  if (!S.player.grounded){
    S.player.vy-=gravity()*dt;
    var top=S.player.vy>0?ceilingAt(S.player.pos,S.player.radius)-HEAD:Infinity;
    S.player.pos.y+=S.player.vy*dt;
    if (S.player.pos.y>top){ S.player.pos.y=top; S.player.vy=0; }      /* bumped your head */
    floorY=groundHeightAt(S.player.pos.x,S.player.pos.z,S.player.pos.y,FOOTING);
    if (S.player.pos.y<=floorY){
      S.player.pos.y=floorY; S.player.grounded=true;
      S.player.landDip=REDUCED?0:clamp(-S.player.vy*0.016,0.05,0.16);
      S.player.vy=0;
      if (wading(S.player.pos)) splash(true); else sfx.land();
    }
  }
  /* eye height, bob, footsteps */
  var targetEye=NET.dead?0.45:(NET.downed?0.62:(sliding?0.78:(crouch?1.08:1.62)));
  S.player.eyeH=lerp(S.player.eyeH,targetEye,dt*11);
  if (spd>0.6&&S.player.grounded){
    S.player.bobT+=dt*spd*1.55;
    S.player.stepT-=dt*spd;
    if (S.player.stepT<=0){ S.player.stepT=S.G.sprinting?3.4:2.5; if (wading(S.player.pos)&&spd>3) splash(false); else sfx.step(spd>4); }
  }
  S.player.landDip=lerp(S.player.landDip,0,dt*9);
  S.player.hurtT=Math.max(0,S.player.hurtT-dt);
  /* health comes back once you have been left alone for a while */
  if (!isPvp()&&!NET.downed&&!NET.dead&&S.perfNow-S.G.hurtAt>5&&S.player.hp<S.player.maxhp){
    S.player.hp=Math.min(S.player.maxhp,S.player.hp+25*dt); updateHUD();
  }
  /* regen + adrenaline */
  if (st.regen>0&&!NET.downed&&!NET.dead) S.player.hp=Math.min(S.player.maxhp,S.player.hp+st.regen*dt);
  S.G.adrenalineT=Math.max(0,S.G.adrenalineT-dt);
  /* scope */
  S.G.crouching=!!crouch;
  S.G.boltT=Math.max(0,S.G.boltT-dt);
  S.G.cycleT=Math.max(0,S.G.cycleT-dt);
  /* hold right click to aim down sights, with any gun */
  var w=WEAPONS[S.G.weapon];
  var wantAds=(S.rmbHeld||S.touchAds)&&!w.melee&&!w.dual&&!(w.id==="pistol"&&st.akimbo)&&S.G.reloadT<=0&&S.G.switchT<=0&&
    !S.G.sprinting&&!NET.dead;
  S.G.zoom=wantAds?1:0;
  var rateIn=adsSpeed(w.id)*attachmentMods(S.G.stats["att"+S.G.weapon]).adsSpeed;
  S.G.ads=clamp(S.G.ads+(wantAds&&S.G.boltT<=0?dt*rateIn:-dt*rateIn*1.3),0,1);
  var feel=REDUCED?SPRINT_CALM:SPRINT_FEEL;
  S.G.sprintK=easeSprint(S.G.sprintK||0,S.G.sprinting||sliding,dt,feel);
  S.G.gunDown=easeSprint(S.G.gunDown||0,S.G.sprinting,dt*(sliding?2.5:1),feel);
  var zoomFov=w.zoom?zoomed(S.baseFov,w.zoom):w.scope?w.adsFov:(S.G.scopes[w.id]?40:S.baseFov*0.78);
  var targetFov=lerp(S.baseFov+feel.fov*shape(S.G.sprintK),zoomFov,S.G.ads*S.G.ads*(3-2*S.G.ads));
  if (Math.abs(camera.fov-targetFov)>0.05){
    camera.fov=targetFov; camera.updateProjectionMatrix();
  }
  var scoped=(w.scope||S.G.scopes[w.id])&&S.G.ads>0.82;
  $("scope").classList.toggle("optic",!w.scope||!!w.zoom); $("scope").classList.toggle("low",!!w.zoom);
  $("scope").style.display=scoped?"block":"none";
  $("cross").style.visibility=(scoped||S.G.ads>0.5)?"hidden":"visible";
  viewmodel.visible=!scoped;
  /* reload / switch timers */
  if (S.G.reloadT>0){
    S.G.reloadT-=dt;
    if (S.G.reloadT<=0){
      var i=S.G.weapon, gun=WEAPONS[i], need=magSize(i)-S.G.ammo[i];
      var take=Math.min(gun.shellReload?1:need,S.G.reserve[i]);
      S.G.ammo[i]+=take;
      if (S.G.reserve[i]!==Infinity) S.G.reserve[i]-=take;
      if (gun.shellReload){
        sfx.shell();
        if (need>1&&S.G.reserve[i]>0)
          S.G.shellLead=0, S.G.reloadT=S.G.reloadDur=gun.reload*st.reloadMul*gunReloadMul(st["gun"+i]);
      }
      updateWeaponUI();
    }
  }
  if (S.G.switchT>0) S.G.switchT-=dt;
  S.G.spreadBloom=Math.max(0,S.G.spreadBloom-dt*0.07);
  S.G.recoil=lerp(S.G.recoil,0,dt*9);
  updateRecoil(dt);
  nadeHold();
  tryFire(dt);
  updateNades(dt);
  /* static field strikes (guest static fields run on the host) */
  if (st.staticField&&NET.mode!=="guest"){
    S.G.staticT=(S.G.staticT||0)-dt;
    if (S.G.staticT<=0){
      S.G.staticT=4;
      var near=S.G.zombies.filter(function(z){ return !z.dead; })
        .sort(function(a,b){
          return Math.hypot(a.pos.x-S.player.pos.x,a.pos.z-S.player.pos.z)-
                 Math.hypot(b.pos.x-S.player.pos.x,b.pos.z-S.player.pos.z);
        }).slice(0,2+st.staticField);
      near.forEach(function(z){
        if (Math.hypot(z.pos.x-S.player.pos.x,z.pos.z-S.player.pos.z)<17){
          fireArc(new THREE.Vector3(z.pos.x+rand(-1,1),z.pos.y+13,z.pos.z+rand(-1,1)),
                  new THREE.Vector3(z.pos.x,z.pos.y+1.5,z.pos.z));
          z.stunT=Math.max(z.stunT,0.5);
          damageZombie(z,(22+st.staticField*14)*st.dmgMul,
            {point:new THREE.Vector3(z.pos.x,1.5,z.pos.z)});
        }
      });
      if (near.length) sfx.zap();
    }
  }
}
