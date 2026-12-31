import { throwNade } from "./grenades.js";
import { KNIFE_REACH, pvpDamage } from "../modes/ffaRules";
import { restGun } from "./restGun.js";
import { showArmorMark } from "../ui/armorMark.js";
import { solidRay } from "../world/shotWorld.js";
import { addBulletHole } from "../render/bulletHoles.js";
import { shieldRay } from "./shield.js";
import { reloadClicks } from "../render/reloadMoves.js";
import { attachmentMods } from "../game/attachments";
import { difficulty } from "../game/difficulty";
import { isPvp } from "../core/state.js";
import { runSpeed } from "../game/movement";
import { hitBody } from "./bodyHit.js";
import { aimSpread, settled, shotKick } from "./ballistics";
import { netAvatarHit } from "../net/players.js";
import { ffaFlush, ffaTrace } from "../modes/ffa.js";
import { spawnZombie } from "../game/spawning.js";
import { kickGun } from "../render/gunKick.js";
import * as THREE from "three";
import { S } from "../core/state.js";
import { $, REDUCED, clamp, lerp, rand } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { glowSprite } from "../render/textures.js";
import { camera, scene } from "../render/renderer.js";
import { barrels } from "../world/props.js";
import { bleed, bloodHit, stain } from "../render/blood.js";
import { addDecal, aimTracer, bloodPS, fireArc, fireTracer, sparkPS, spawnParticles } from "../render/particles.js";
import { flashCore, flashLight, flashSprite, dualModel, gunModels, muzzleFlash } from "../render/guns.js";
import { WEAPONS } from "../game/state.js";
import { gunRack, magSize } from "../game/upgrades.js";
import { coinValue, gunDamageMul, gunReloadMul } from "../game/economy";
import { dropCoins } from "../game/coins.js";
import { fullSpeed } from "../entities/player.js";
import { keys, touchFire } from "../input/input.js";
import { raySegment } from "../game/collision.js";
import { pendingBooms } from "../entities/companions.js";
import { spawnPickup } from "../game/pickups.js";
import { showHitmarker, showKillPop, spawnDmgNumber, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { gainXP } from "../game/leveling.js";
import { feedItem, launchGrenade, meleeSwing, onBossKilled, onNestZombieKilled } from "../game/meta.js";
import { KEEPER, NET, netBroadcastShotFx, netCreditKill, netFx, netHurtAllInRadius, netPlayerName, netRewardGuests, netSend, netSendTo } from "../net/common.js";

var _right=new THREE.Vector3(), _upward=new THREE.Vector3();
export var _origin, _shootDir, _hitPoint, _muzzleWorld;


/* ============================== weapons ============================== */
export function switchWeapon(i){
  if (!S.G||i===S.G.weapon||S.G.switchT>0||S.G.over||!S.G.unlocked[i]) return;
  S.G.prevWeapon=S.G.weapon; S.G.weapon=i;
  S.G.switchT=0.34; S.G.reloadT=0; S.G.ads=0; S.G.zoom=0; S.G.boltT=0; S.G.cycleT=0;
  restGun();
  sfx.swap(); updateWeaponUI();
}
export function startReload(){
  if (!S.G||S.G.reloadT>0||S.G.switchT>0||S.G.over||WEAPONS[S.G.weapon].melee||WEAPONS[S.G.weapon].recharge) return;
  var i=S.G.weapon;
  if (S.G.ammo[i]>=magSize(i)) return;
  if (S.G.reserve[i]<=0){ sfx.dry(); showReloadMsg("NO AMMO"); return; }
  S.G.zoom=0;
  var w=WEAPONS[i], mul=S.G.stats.reloadMul*gunReloadMul(S.G.stats["gun"+i]);
  /* the shotgun takes a moment to start, then loads one shell at a time */
  S.G.reloadT=(w.shellReload?w.reload+0.35:w.reload)*mul;
  S.G.reloadDur=S.G.reloadT; S.G.shellLead=w.shellReload?0.35*mul/S.G.reloadT:0;
  if (!w.shellReload) sfx.reload(reloadClicks(w.id,w.dual||(w.id==="pistol"&&S.G.stats.akimbo>0)),S.G.reloadT);
  updateWeaponUI();
}
export function showReloadMsg(txt){
  $("reloadmsg").textContent=txt;
}
export function gunMods(w){ return attachmentMods(S.G.stats["att"+WEAPONS.indexOf(w)]); }
export function currentSpread(){
  var w=WEAPONS[S.G.weapon], st=S.G.stats;
  if (w.melee) return 0;
  var spread=aimSpread(w.id,{ads:S.G.ads,speed:Math.hypot(S.player.vel.x,S.player.vel.z)/runSpeed(w.id),
    air:!S.player.grounded,crouch:!!keys["c"],bloom:S.G.spreadBloom,settled:w.pellets>1?0:settled(S.G.sinceShot)});
  if (st.laser) spread*=0.55;
  spread*=1-(1-gunMods(w).hipSpread)*(1-S.G.ads);   /* the laser helps the hip, not the sights */
  return spread;
}
/* Recoil really moves your aim; once you stop firing it settles back. Down the sights, pulling the
   mouse down eats into it first (see input), so the view never sinks afterwards. */
export function updateRecoil(dt){
  var w=WEAPONS[S.G.weapon];
  S.G.sinceShot+=dt;
  if (S.G.sinceShot<Math.min(0.3,1.15/w.rate)) return;
  S.G.recoilIdx=Math.max(0,S.G.recoilIdx-dt*22);
  var k=Math.min(1,dt*7);
  S.G.punchYaw=lerp(S.G.punchYaw,0,k);
  S.G.punchPitch=lerp(S.G.punchPitch,0,k);
  /* the spray winds back at the same pace, so a short rest picks it up part of the way along */
  S.G.sprayYaw=lerp(S.G.sprayYaw,0,k); S.G.sprayPitch=lerp(S.G.sprayPitch,0,k); S.G.sprayIdx=lerp(S.G.sprayIdx,0,k);
}
export function tryFire(dt){
  /* keep the leftover frame time so automatic fire holds its real RPM */
  S.G.fireT=Math.max(S.G.fireT-dt,-dt);
  var w=WEAPONS[S.G.weapon];
  var want=(S.mouseDown||touchFire);
  /* right click with the knife: a stab instead of a slash */
  var stab=w.id==="knife"&&S.rmbHeld&&!want&&!S.mouseClicked;
  if (stab) want=true;
  var rate=w.rate*S.G.stats.rateMul*(S.G.adrenalineT>0?1.25:1)*(S.G.overdriveT>0?1.35:1);
  if (w.id==="pistol"&&S.G.stats.akimbo) rate*=1.4;
  /* a shotgun reload can be cut short by firing */
  if (w.shellReload&&S.G.reloadT>0&&S.mouseClicked&&S.G.ammo[S.G.weapon]>0) S.G.reloadT=0;
  /* coming out of a sprint or slide takes a beat; the click is kept */
  if (S.G.sprintOut>0) return;
  if (S.G.reloadT>0||S.G.switchT>0||S.paused||S.leveling||S.G.over||
      (NET.mode!=="solo"&&NET.dead)||S.holdStill){ S.mouseClicked=false; return; }
  /* A click that starts and ends between frames still fires once:
     mouseClicked alone is enough, holding only repeats auto weapons. */
  if (((want&&w.auto)||S.mouseClicked)&&S.G.fireT<=0){
    if (S.G.ammo[S.G.weapon]<=0){
      sfx.dry(); S.G.fireT=0.3; S.mouseClicked=false;
      if (S.G.reserve[S.G.weapon]>0) startReload();
      else {                       /* the starting pistol, or whatever else still has rounds */
        var next=[2].concat(gunRack()).filter(function(i){ return S.G.unlocked[i]&&i!==S.G.weapon&&S.G.ammo[i]+S.G.reserve[i]>0; })[0];
        if (next!==undefined) switchWeapon(next);
      }
      return;
    }
    S.G.fireT+=1/rate;
    if (S.G.fireT<=0) S.G.fireT=1/rate;
    if (!w.melee) S.G.ammo[S.G.weapon]--;
    S.G.shots++;
    S.G.meleeStab=stab;
    fireWeapon(w);
    /* work the pump or the bolt */
    var bolt=w.id==="sniper"?1.15:w.bolt;
    if (w.id==="shotgun"||w.pump||bolt) S.G.cycleT=S.G.cycleDur=bolt||Math.min(0.45,1/rate);
    if (bolt) S.G.boltT=bolt;   /* unscope to work the bolt, then scope back */
    if (S.G.ammo[S.G.weapon]===0&&S.G.reserve[S.G.weapon]>0) setTimeout(startReload,180);
    updateWeaponUI();
  }
  S.mouseClicked=false;
}
/* The barrel that fired last. The view and the gun still move this frame, after the shot and before the picture,
   so whatever leaves the barrel is put at its end once both have settled. */
var barrel=null, fresh=[], _end=new THREE.Vector3();
function barrelEnd(out){
  if (barrel.scoped){                            /* the gun is hidden, so it comes from just under the lens */
    camera.updateWorldMatrix(true,false);
    return out.set(0,-0.05,-0.5).applyMatrix4(camera.matrixWorld);
  }
  barrel.group.updateWorldMatrix(true,false);
  return out.copy(barrel.muzzle).applyMatrix4(barrel.group.matrixWorld);
}
export function settleShots(){
  if (!barrel) return;
  barrel.group.updateMatrix();
  muzzleFlash.position.set(barrel.muzzle.x,barrel.muzzle.y,barrel.muzzle.z-0.04).applyMatrix4(barrel.group.matrix);
  if (!fresh.length) return;
  barrelEnd(_end); flashLight.position.copy(_end);
  fresh.forEach(function(f){ aimTracer(f.tr,_end,f.to); });
  fresh=[];
}
export function fireWeapon(w){
  if (w.nade){ throwNade(); return; }
  sfx[w.sfx]();
  var st=S.G.stats;
  camera.getWorldPosition(_origin);
  /* This shot leaves along the current aim, then kicks the view for the next. */
  var hip=1-S.G.ads, off={yaw:S.G.punchYaw+S.G.sprayYaw*hip,pitch:S.G.punchPitch+S.G.sprayPitch*hip};   /* down the sights they go where you look */
  var spread=currentSpread();                    /* before this shot unsettles the gun */
  var kick=shotKick(w.id,Math.floor(S.G.recoilIdx),Math.round(S.G.sprayIdx),S.G.ads), mods=gunMods(w);
  S.G.punchYaw+=kick.view.yaw*mods.kickSide; S.G.punchPitch=Math.min(0.3,S.G.punchPitch+kick.view.pitch*mods.kickUp);
  S.G.sprayYaw+=kick.extra.yaw*mods.kickSide; S.G.sprayPitch+=kick.extra.pitch*mods.kickUp;
  S.G.recoilIdx+=1; S.G.sprayIdx+=1; S.G.sinceShot=0;
  S.G.recoil=Math.min(1,S.G.recoil+w.kick*9);
  if (!w.melee) kickGun(w,!!w.dual&&!S.G.leftShot);
  /* muzzle flash */
  var gm=gunModels[S.G.weapon];
  S.G.leftShot=!!w.dual&&!S.G.leftShot;          /* a pair fires in turn */
  var from=S.G.leftShot?dualModel.group:gm.group;
  barrel={group:from,muzzle:gm.muzzle,scoped:S.G.ads>0.8&&!!w.scope};
  barrelEnd(_muzzleWorld);
  flashSprite.material.opacity=w.melee?0:0.95;
  flashSprite.material.rotation=rand(0,6.3);
  flashSprite.scale.setScalar(rand(0.34,0.5)*(w.pellets>1?1.6:1));
  flashCore.material.opacity=w.melee?0:1;
  flashLight.position.copy(_muzzleWorld);
  flashLight.intensity=w.melee?0:(w.pellets>1?46:30);
  spawnParticles(sparkPS,_muzzleWorld.x,_muzzleWorld.y,_muzzleWorld.z,
    w.pellets>1?10:5,0xffb45e,2.2,0.16,-1);

  if (w.melee&&isPvp()){ S.G.meleeT=0.32; knifeStab(w); return; }
  if (w.melee){
    if (NET.mode==="guest"){ S.G.meleeT=0.32; netSend({t:"melee"}); }
    else { meleeSwing(w); netBroadcastShotFx(w,_muzzleWorld,null); }
    return;
  }
  if (w.grenade){
    if (NET.mode==="guest"){
      camera.getWorldDirection(_shootDir);
      netSend({t:"grenade",dir:[_shootDir.x,_shootDir.y,_shootDir.z]});
      launchGrenade(w); /* local visual only; host simulates the real one */
      S.grenades[S.grenades.length-1].visualOnly=true;
    } else { launchGrenade(w); netBroadcastShotFx(w,_muzzleWorld,null); }
    return;
  }
  S.G.spreadBloom=Math.min(0.02,S.G.spreadBloom+w.kick*0.2);
  var pellets=w.pellets+((w.id==="pistol"&&st.akimbo)?1:0);
  var dirs=[], on=[], landed=false;
  var yaw=S.player.yaw+off.yaw, pitch=S.player.pitch+off.pitch;
  for (var p=0;p<pellets;p++){
    _shootDir.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
    /* scatter in a round cone about the aim, thicker towards the middle, as Counter-Strike does */
    var turnBy=rand(0,6.2832), off2=Math.random()*spread;
    _right.set(Math.cos(yaw),0,-Math.sin(yaw)); _upward.crossVectors(_right,_shootDir);
    _shootDir.addScaledVector(_right,Math.cos(turnBy)*off2).addScaledVector(_upward,Math.sin(turnBy)*off2).normalize();
    dirs.push([_shootDir.x,_shootDir.y,_shootDir.z]);
    var shot=shootRay(_origin,_shootDir,w);
    on.push(shot.on);
    if (shot.hits){ landed=true; if (shot.head) S.G.headHits++; }
  }
  if (landed) S.G.shotsHit++;
  ffaFlush(w);
  if (NET.mode==="guest")
    netSend({t:"shot",weapon:S.G.weapon,origin:[_origin.x,_origin.y,_origin.z],dirs:dirs,on:on});
  else if (NET.mode==="host")
    netBroadcastShotFx(w,_muzzleWorld,null);
}
/* A knife reaches a little to each side, but not through walls. */
function knifeStab(w){
  for (var i=0;i<5;i++){
    var yaw=S.player.yaw+[0,-0.16,0.16,-0.32,0.32][i];
    _shootDir.set(-Math.sin(yaw)*Math.cos(S.player.pitch),Math.sin(S.player.pitch),-Math.cos(yaw)*Math.cos(S.player.pitch));
    var reach=KNIFE_REACH;
    var wall=solidRay(_origin,_shootDir,reach);
    if (wall) reach=wall.t;
    var on=ffaTrace(_origin,_shootDir,reach,0.14);
    if (!on) continue;
    _hitPoint.copy(_origin).addScaledVector(_shootDir,on.t);
    if (!on.safe){ bloodHit(_hitPoint,_shootDir,on.head); netAvatarHit(on.id,_shootDir,on.head,40); }
    if (on.safe){ showArmorMark(); sfx.clank(); break; }
    showHitmarker(on.head?"head":""); sfx.hit(); S.G.shotsHit++; S.G.hits++;
    break;
  }
  ffaFlush(w);
}
/* A riot shield has its own test; the rest of an armored zombie is body. */
function notFlesh(z){ return z.mesh.shield?[z.mesh.shield]:[]; }
/* How far a zombie can have run on between a friend's screen and ours. */
var CLAIM_REACH=4.5;
function holeSize(w){ return w.pellets>1?0.05:w.bolt||w.id==="sniper"||w.id==="deagle"?0.1:0.07; }
/* claims: what a friend's own screen says this bullet hit, as [zombie, distance, head, shield]. Their zombies stand where
   ours were a moment ago, so testing the shot against ours would throw most of their hits away. */
export function shootRay(origin,dir,w,claims){
  var st=S.G.stats;
  var predict=(NET.mode==="guest");
  var summary={on:[],hits:0,head:false,kill:false,dmg:0,point:null};
  /* world blockers */
  var wall=solidRay(origin,dir,w.reach||140), blockT=wall?wall.t:w.reach||140;
  /* barrels */
  var hitBarrel=null, barrelT=Infinity;
  barrels.forEach(function(b){
    if (b.dead) return;
    var bt=raySegment(origin,dir,b.x,b.z,b.y-0.45,b.y+0.45,0.37);
    if (bt>0&&bt<barrelT){ barrelT=bt; hitBarrel=b; }
  });
  /* other players: only your own shots count, replays of others are just for show */
  var enemy=null;
  if (isPvp()&&!NET.currentOwner) enemy=ffaTrace(origin,dir,Math.min(blockT,barrelT));
  /* zombies sorted by distance */
  var hits=[];
  if (claims) claims.forEach(function(c){
    var z=S.G.zombies.filter(function(q){ return q.netId===c[0]&&!q.dead; })[0];
    if (!z||!(c[1]>0)||Math.hypot(origin.x+dir.x*c[1]-z.pos.x,origin.z+dir.z*c[1]-z.pos.z)>CLAIM_REACH+z.radius*2) return;
    hits.push({z:z,t:c[1],head:!!c[2],shield:!!c[3]});
  });
  else S.G.zombies.forEach(function(z){
    if (z.dead) return;
    var on=hitBody(z.type,z.mesh,origin,dir,{skip:notFlesh(z)}), guard=shieldRay(z,origin,dir);
    if (guard>0&&guard<(on?on.head?on.t:on.t+0.5:1e9)) hits.push({z:z,t:guard,head:false,shield:true});
    else if (on) hits.push({z:z,t:on.t,head:on.head});
  });
  hits.sort(function(a,b){ return a.t-b.t; });
  var maxHits=1+st.pierce+(w.pierce||0), dealt=0, endT=Math.min(blockT,barrelT);
  for (var h=0;h<hits.length&&dealt<maxHits;h++){
    var hit=hits[h];
    if (!claims&&(hit.t>blockT||hit.t>barrelT)) break;
    dealt++;
    endT=hit.t;
    _hitPoint.copy(origin).addScaledVector(dir,hit.t);
    if (predict){
      bleed(_hitPoint.x,_hitPoint.y,_hitPoint.z,7,0x6e120c,2.4,0.5,7);
      if (hit.shield&&!NET.currentOwner) showArmorMark();
      summary.on.push([hit.z.netId,Math.round(hit.t*100)/100,hit.head?1:0,hit.shield?1:0]);
      summary.hits++; summary.head=summary.head||hit.head;
      summary.point=[_hitPoint.x,_hitPoint.y,_hitPoint.z];
      continue;
    }
    /* CS2 falloff: damage x rangeMod for every 500 units (12.7 m) travelled */
    var mods=gunMods(w), far=hit.t/mods.range;
    var fall=w.rangeMod?Math.pow(w.rangeMod,far/12.7):clamp(1-Math.max(0,far-w.falloff*0.45)/w.falloff,0.25,1);
    var dmg=w.dmg*st.dmgMul*gunDamageMul(st["gun"+WEAPONS.indexOf(w)])*mods.damage*fall;
    var crit=Math.random()<st.crit;
    if (hit.head) dmg*=st.headMul;
    if (crit) dmg*=2.5;
    S.G.hits++;
    damageZombie(hit.z,dmg,{head:hit.head,shield:hit.shield,crit:crit,point:_hitPoint.clone(),
      dir:dir.clone(),elemental:true,ownerId:NET.currentOwner||null});
    summary.hits++; summary.head=summary.head||hit.head;
    summary.kill=summary.kill||hit.z.dead; summary.dmg+=dmg;
    summary.point=[_hitPoint.x,_hitPoint.y,_hitPoint.z];
    if (!NET.currentOwner) showHitmarker(hit.head?"head":(hit.z.dead?"kill":""));
    if (st.explosive>0) splashDamage(_hitPoint,1.5+st.explosive*0.35,
      13*st.explosive*st.dmgMul,hit.z,0xff8a3d);
    if (st.explosiveTips>0) splashDamage(_hitPoint,1.1+st.explosiveTips*0.4,
      11*st.explosiveTips*st.dmgMul,hit.z,0xffb45e);
  }
  if (enemy){
    endT=enemy.t; dealt++;
    _hitPoint.copy(origin).addScaledVector(dir,enemy.t);
    if (!enemy.safe){ bloodHit(_hitPoint,dir,enemy.head,wall,blockT-enemy.t); netAvatarHit(enemy.id,dir,enemy.head,pvpDamage(w.id,enemy.t,{body:1})); }
    if (enemy.safe){ showArmorMark(); sfx.clank(); }
    else {
      S.G.hits++; summary.hits++; summary.head=summary.head||enemy.head;
      showHitmarker(enemy.head?"head":"");
      if (enemy.head) sfx.headshot(); else sfx.hit();
    }
  }
  if (hitBarrel&&barrelT<=blockT&&(dealt===0||barrelT<endT)){
    endT=barrelT;
    _hitPoint.copy(origin).addScaledVector(dir,barrelT);
    spawnParticles(sparkPS,_hitPoint.x,_hitPoint.y,_hitPoint.z,6,0xffc98a,2.4,0.3,5);
    if (!predict){
      hitBarrel.hp-=w.dmg*st.dmgMul*gunDamageMul(st["gun"+WEAPONS.indexOf(w)]);
      if (hitBarrel.hp<=0) explodeBarrel(hitBarrel);
    }
  } else if (dealt===0&&wall){
    _hitPoint.copy(origin).addScaledVector(dir,blockT);
    var paint=addBulletHole(_hitPoint.x,_hitPoint.y,_hitPoint.z,wall,holeSize(w));
    spawnParticles(bloodPS,_hitPoint.x,_hitPoint.y,_hitPoint.z,paint?9:5,paint||0x8a8d88,1.6,0.4,6);
    if (!paint) spawnParticles(sparkPS,_hitPoint.x,_hitPoint.y,_hitPoint.z,3,0xffd98a,2.2,0.22,5);
    endT=blockT;
  }
  _hitPoint.copy(origin).addScaledVector(dir,Math.min(endT,120));
  var streak=fireTracer(_muzzleWorld.clone(),_hitPoint.clone(),
    S.G.stats.storm>0&&Math.random()<0.3?0xbfe6ff:0xffd98a);
  if (streak&&!NET.currentOwner) fresh.push({tr:streak,to:_hitPoint.clone()});
  if (NET.mode==="host")
    netFx({kind:"tracer",from:[_muzzleWorld.x,_muzzleWorld.y,_muzzleWorld.z],
      to:[_hitPoint.x,_hitPoint.y,_hitPoint.z],color:0xffd98a,by:NET.currentOwner||NET.myId},
      NET.currentOwner||null);
  return summary;
}
export function splashDamage(center,radius,dmg,exclude,color){
  sfx.splash();
  if (NET.mode==="host") netFx({kind:"splash",x:center.x,y:center.y,z:center.z,
    r:radius,color:color||0xff8a3d});
  spawnParticles(sparkPS,center.x,center.y,center.z,16,color||0xff8a3d,4.5,0.4,3);
  var glow=glowSprite("rgba(255,150,60,.9)",radius*1.5,0.8);
  glow.position.copy(center); scene.add(glow);
  S.tempGlows.push({sprite:glow,t:0,life:0.22});
  S.G.zombies.forEach(function(z){
    if (z.dead||z===exclude) return;
    var d=Math.hypot(z.pos.x-center.x,z.pos.z-center.z);
    if (d<radius&&Math.abs(z.pos.y+1-center.y)<3.6)
      damageZombie(z,dmg*(1-d/radius*0.6),
        {point:center.clone(),ownerId:NET.currentOwner||null});
  });
}
export function explodeZombie(z,ownerId){
  ownerId=ownerId||NET.currentOwner||null;
  var R=4.5, cy=z.pos.y+0.9;
  sfx.boom();
  if (NET.mode==="host") netFx({kind:"boom",x:z.pos.x,y:cy,z:z.pos.z,r:R});
  spawnParticles(sparkPS,z.pos.x,cy,z.pos.z,64,0xff9a3d,8,0.7,4,3);
  spawnParticles(sparkPS,z.pos.x,cy,z.pos.z,30,0xffd98a,5.5,0.45,2,2.5);
  bleed(z.pos.x,cy,z.pos.z,34,0x6e120c,4,0.8,8);
  var glow=glowSprite("rgba(255,140,50,1)",6.5,0.95);
  glow.position.set(z.pos.x,cy,z.pos.z); scene.add(glow);
  S.tempGlows.push({sprite:glow,t:0,life:0.32});
  flashLight.position.set(z.pos.x,cy+0.8,z.pos.z); flashLight.intensity=110;
  addDecal(z.pos.x,z.pos.z,2.2,z.pos.y);
  var c=new THREE.Vector3(z.pos.x,cy,z.pos.z);
  S.G.zombies.slice().forEach(function(o){
    if (o.dead||o===z) return;
    var d=Math.hypot(o.pos.x-z.pos.x,o.pos.z-z.pos.z);
    if (d<R&&Math.abs(o.pos.y-z.pos.y)<3.4){
      if (o.type==="exploder") o.fuseT=o.fuseT>0?Math.min(o.fuseT,0.2):0.2;
      damageZombie(o,135*(1-d/R*0.6),{point:c.clone(),knock:7*(1-d/R),chain:true,
        ownerId:ownerId});
    }
  });
  var pd=Math.hypot(S.player.pos.x-z.pos.x,S.player.pos.z-z.pos.z);
  netHurtAllInRadius(z.pos.x,z.pos.y,z.pos.z,R,32*difficulty(S.difficulty).damage,0.65);
  if (!REDUCED) S.G.shake=Math.min(1,S.G.shake+clamp(1-pd/24,0.08,0.7));
}
export function explodeBarrel(b){
  if (NET.mode==="guest"){ b.group.visible=false; return; }
  if (b.dead) return;
  b.dead=true; b.group.visible=false; b.respawnT=26;
  sfx.boom();
  if (NET.mode==="host") netFx({kind:"boom",x:b.x,y:b.y+0.3,z:b.z,r:5.6});
  var by=b.y-0.5;
  var c=new THREE.Vector3(b.x,b.y+0.2,b.z);
  spawnParticles(sparkPS,b.x,by+0.8,b.z,70,0xff9a3d,8,0.7,4,3);
  spawnParticles(sparkPS,b.x,by+0.8,b.z,34,0xffd98a,5.5,0.45,2,2.5);
  spawnParticles(bloodPS,b.x,by+1,b.z,30,0x2c2c2c,3.6,1.1,-1.2,2);
  var glow=glowSprite("rgba(255,140,50,1)",7.5,0.95);
  glow.position.copy(c); scene.add(glow);
  S.tempGlows.push({sprite:glow,t:0,life:0.34});
  flashLight.position.set(b.x,by+1.6,b.z); flashLight.intensity=120;
  addDecal(b.x,b.z,2.6,by);
  var R=5.6;
  S.G.zombies.slice().forEach(function(z){
    if (z.dead) return;
    var d=Math.hypot(z.pos.x-b.x,z.pos.z-b.z);
    if (d<R&&Math.abs(z.pos.y-by)<3.6)
      damageZombie(z,190*(1-d/R*0.65),{point:c.clone(),knock:7*(1-d/R),chain:true,
        ownerId:NET.currentOwner||null});
  });
  var pd=Math.hypot(S.player.pos.x-b.x,S.player.pos.z-b.z);
  netHurtAllInRadius(b.x,by,b.z,R*0.8,34,1,NET.currentOwner||NET.myId);
  if (!REDUCED) S.G.shake=Math.min(1,S.G.shake+clamp(1.1-pd/26,0.1,0.75));
  barrels.forEach(function(o){
    if (!o.dead&&o!==b&&Math.hypot(o.x-b.x,o.z-b.z)<R*0.85){
      setTimeout(function(){ explodeBarrel(o); },rand(90,240));
    }
  });
}


export function damageZombie(z,dmg,opts){
  if (!z||z.dead) return;
  opts=opts||{};
  var st=opts.stats||S.G.stats;
  if (z.type==="armored"&&opts.dir){
    var fx=Math.sin(z.mesh.group.rotation.y), fz=Math.cos(z.mesh.group.rotation.y);
    var frontal=-(opts.dir.x*fx+opts.dir.z*fz);
    if (opts.shield){
      dmg*=0.22;
      var apt=opts.point||new THREE.Vector3(z.pos.x,z.pos.y+1.3,z.pos.z);
      spawnParticles(sparkPS,apt.x,apt.y,apt.z,7,0xffd98a,3,0.3,5);
      sfx.clank();
      if (!opts.ownerId&&!opts.companion) showArmorMark();
    } else if (frontal<-0.35) dmg*=1.35; /* weak from behind */
  }
  if (z.acidStacks>0) dmg*=1+z.acidStacks*0.08;
  if (z.burnStacks>0&&st.napalm) dmg*=1+st.napalm*0.12;
  if (z.frozenT>0&&st.shatter) dmg*=1+st.shatter*0.6;
  if (!opts.ownerId&&!opts.companion) S.G.damageDone+=Math.min(dmg,Math.max(0,z.hp));
  z.hp-=dmg;
  z.flashT=0.09;
  var pt=opts.point||new THREE.Vector3(z.pos.x,z.pos.y+1.3,z.pos.z);
  bleed(pt.x,pt.y,pt.z,opts.head?16:10,0x6e120c,2.6,0.55,7);
  bleed(pt.x,pt.y,pt.z,5,0x9c1f14,1.8,0.45,7);
  if (Math.random()<0.4) stain(z.pos.x+rand(-0.4,0.4),z.pos.z+rand(-0.4,0.4),rand(0.5,1),z.pos.y);
  if (opts.dir){
    var kb=(opts.knock||(z.type==="brute"?0.25:0.85));
    z.pos.x+=opts.dir.x*kb*0.14; z.pos.z+=opts.dir.z*kb*0.14;
  }
  if (opts.knock){
    var dx=z.pos.x-pt.x, dz=z.pos.z-pt.z, dl=Math.hypot(dx,dz)||1;
    z.pos.x+=dx/dl*opts.knock*0.22; z.pos.z+=dz/dl*opts.knock*0.22;
  }
  if (dmg>=8) spawnDmgNumber(pt,Math.round(dmg),opts);
  if (opts.elemental) applyElementals(z,pt,dmg,opts);
  if (opts.head) sfx.headshot(); else sfx.hit();
  if (z.hp<=0){
    killZombie(z,opts);
    if (opts.companion){
      if (opts.ownerId!==KEEPER) S.G.companionKills=(S.G.companionKills||0)+1;
      if (S.perfNow-S.lastCompanionPop>3){
        S.lastCompanionPop=S.perfNow;
        showKillPop((opts.source||"Companion")+" kill — XP dropped");
      }
    }
  }
  else updateZombieHpBar(z);
}
export function applyElementals(z,pt,baseDmg,opts){
  var st=(opts&&opts.stats)||S.G.stats;
  var ownerId=(opts&&opts.ownerId)||NET.currentOwner||null;
  /* FIRE: ignite, stacking burn */
  if (st.fire>0&&!z.dead){
    var wasBurning=z.burnStacks>0;
    z.burnStacks=Math.min(3+st.fire,z.burnStacks+1);
    z.burnT=3+(st.napalm||0)*2;
    z.burnDps=(5+st.fire*3.4)*st.dmgMul*st.elemMul*(st.evoPlasma?1.6:1);
    z.burnOwner=ownerId; z.burnStats=st;
    if (!wasBurning) sfx.ignite();
    spawnParticles(sparkPS,pt.x,pt.y,pt.z,8,0xff7a2e,2.2,0.4,-2.5);
  }
  /* FROST: chill stacks -> freeze */
  if (st.frost>0&&!z.dead){
    z.chillStacks=Math.min(5,z.chillStacks+1);
    z.chillT=2.6;
    spawnParticles(sparkPS,pt.x,pt.y,pt.z,7,0x9feaff,1.8,0.45,1.5);
    if (z.chillStacks>=5&&z.frozenT<=0){
      z.frozenT=1.1+st.frost*0.22;
      z.chillStacks=0;
      sfx.freeze();
      spawnParticles(sparkPS,z.pos.x,1.2,z.pos.z,26,0xcdf4ff,3,0.6,3);
      spawnDmgNumber(new THREE.Vector3(z.pos.x,2.1,z.pos.z),"FROZEN",{frost:true});
    }
  }
  /* ACID: corrosion stacks */
  if (st.acid>0&&!z.dead){
    z.acidStacks=Math.min(6,z.acidStacks+1);
    z.acidT=4;
    sfx.acid();
    z.acidDps=(3.5+st.acid*2.6)*st.dmgMul*st.elemMul*(st.evoNapalmGas?1.7:1);
    z.acidOwner=ownerId; z.acidStats=st;
    spawnParticles(bloodPS,pt.x,pt.y,pt.z,7,0x7ee63a,1.9,0.5,6);
  }
  /* STORM: chain lightning */
  if (st.storm>0&&!z.dead){
    chainLightning(z,baseDmg,st,ownerId);
  }
  /* VOID: implosion chance */
  if (st.voidLv>0&&!z.dead&&Math.random()<0.1+st.voidLv*0.045){
    voidImplode(z,st,ownerId);
  }
}
export function chainLightning(source,baseDmg,st,ownerId){
  st=st||S.G.stats;
  var chains=2+st.storm;
  var range=9.5*(1+(st.overcharge||0)*0.4);
  var dmg=((10+st.storm*7)*st.dmgMul+baseDmg*0.22)*st.elemMul*(st.evoPlasma?1.55:1);
  var from=new THREE.Vector3(source.pos.x,source.pos.y+1.45,source.pos.z);
  var hitSet=[source], current=source;
  sfx.zap();
  for (var i=0;i<chains;i++){
    var best=null,bd=range*range;
    S.G.zombies.forEach(function(o){
      if (o.dead||hitSet.indexOf(o)>=0) return;
      var d2=(o.pos.x-current.pos.x)*(o.pos.x-current.pos.x)+
             (o.pos.z-current.pos.z)*(o.pos.z-current.pos.z);
      if (d2<bd){ bd=d2; best=o; }
    });
    if (!best) break;
    var to=new THREE.Vector3(best.pos.x,best.pos.y+1.45,best.pos.z);
    fireArc(from.clone(),to.clone());
    best.stunT=Math.max(best.stunT,0.32+(st.overcharge||0)*0.3);
    if (st.evoPlasma&&!best.dead){ best.burnStacks=Math.min(4,best.burnStacks+2);
      best.burnT=3; best.burnDps=(8+st.fire*4)*st.dmgMul*st.elemMul; }
    hitSet.push(best);
    damageZombie(best,dmg,{point:to.clone(),storm:true,stats:st,
      ownerId:ownerId||NET.currentOwner||null});
    dmg*=0.72;
    from=to; current=best;
  }
  /* arc back into the source for the visual */
  if (hitSet.length>1){
    source.stunT=Math.max(source.stunT,0.22);
    spawnParticles(sparkPS,source.pos.x,1.5,source.pos.z,10,0x9fdcff,2.8,0.3,2);
  }
}
export function voidImplode(z,st,ownerId){
  st=st||S.G.stats;
  var R=5.5+st.voidLv;
  if (NET.mode==="host") netFx({kind:"void",x:z.pos.x,y:z.pos.y+1.2,z:z.pos.z});
  var c=new THREE.Vector3(z.pos.x,z.pos.y+1.2,z.pos.z);
  var glow=glowSprite("rgba(170,100,255,.95)",4.6,0.9);
  glow.position.copy(c); scene.add(glow);
  S.tempGlows.push({sprite:glow,t:0,life:0.3});
  spawnParticles(sparkPS,c.x,c.y,c.z,34,0xb46bff,4.6,0.5,0);
  sfx.voidProc();
  S.G.zombies.forEach(function(o){
    if (o.dead) return;
    var dx=z.pos.x-o.pos.x, dz=z.pos.z-o.pos.z, d=Math.hypot(dx,dz);
    if (d<R&&d>0.4){
      var pull=clamp(d-0.7,0,2.6)*(o.type==="brute"?0.35:1);
      o.pos.x+=dx/d*pull; o.pos.z+=dz/d*pull;
      o.stunT=Math.max(o.stunT,0.45);
      if (st.evoBlackIce) o.frozenT=Math.max(o.frozenT,1.6);
      damageZombie(o,(16+st.voidLv*11)*st.dmgMul*st.elemMul*(st.evoBlackIce?1.5:1),
        {point:c.clone(),stats:st,ownerId:ownerId||NET.currentOwner||null});
    }
  });
  spawnDmgNumber(new THREE.Vector3(z.pos.x,2.2,z.pos.z),"VOID",{voidDmg:true});
}
export function killZombie(z,opts){
  if (z.dead) return;
  z.dead=true; z.deathT=0;
  z.deathDir=opts&&opts.dir?1:(Math.random()<0.5?1:-1);
  S.G.kills++;
  var st=(opts&&opts.stats)||S.G.stats;
  var ownerId=(opts&&opts.ownerId)||NET.currentOwner||null;
  var ownerName=netPlayerName(ownerId);
  if (NET.mode==="host") netCreditKill(ownerId);
  sfx.kill();
  var coins=coinValue(z.type,!!z.boss);
  dropCoins(z.pos.x,z.pos.z,coins,z.pos.y);
  if (NET.mode==="host") netRewardGuests({coins:coins,at:[z.pos.x,z.pos.y,z.pos.z]});
  if (Math.random()<0.10||z.type==="brute"||z.type==="armored"){
    S.G.coresRun+=1;
    if (NET.mode==="host") netRewardGuests({cores:1});
  }
  if (z.boss) onBossKilled(z);
  else if (["brute","screamer","armored","stalker","spitter","leaper","exploder","bloater"].indexOf(z.type)>=0)
    feedItem((NET.mode!=="solo"?ownerName+" ▸ ":"")+z.type+" down");
  if (S.G.objective&&S.G.objective.kind==="nest"&&z.nestTarget) onNestZombieKilled(z);
  showKillPop({brute:"Brute down",screamer:"Screamer silenced",armored:"Armored down",
    stalker:"Stalker down",spitter:"Spitter down",leaper:"Leaper down",bloater:"Bloater burst"}[z.type]||"");
  bleed(z.pos.x,z.pos.y+1.1,z.pos.z,z.type==="brute"?44:24,0x6e120c,3.4,0.8,8);
  stain(z.pos.x,z.pos.z,z.type==="brute"?1.9:1.25,z.pos.y);
  z.mesh.hpBg.visible=false; z.mesh.hpFg.visible=false;
  /* elemental death effects */
  if (z.burnStacks>0&&st.wildfire){
    splashDamage(new THREE.Vector3(z.pos.x,0.9,z.pos.z),2.6+st.wildfire*0.5,
      26*st.wildfire*st.dmgMul,z,0xff7a2e);
    S.G.zombies.forEach(function(o){
      if (!o.dead&&Math.hypot(o.pos.x-z.pos.x,o.pos.z-z.pos.z)<4.2){
        o.burnStacks=Math.max(o.burnStacks,2); o.burnT=3;
        o.burnDps=z.burnDps;
      }
    });
  }
  if (z.frozenT>0&&st.shatter){
    spawnParticles(sparkPS,z.pos.x,1.1,z.pos.z,36,0xcdf4ff,4.4,0.6,6);
    splashDamage(new THREE.Vector3(z.pos.x,1,z.pos.z),2.8,20*st.shatter*st.dmgMul,z,0x9feaff);
  }
  if (z.acidStacks>0&&st.plague){
    S.acidPools.push({x:z.pos.x,z:z.pos.z,y:z.pos.y,r:2.3,t:0,life:4+st.plague,
      dps:16*st.plague*st.dmgMul,mesh:makeAcidPoolMesh(z.pos.x,z.pos.z,z.pos.y)});
  }
  if (st.lifesteal>0){
    if (ownerId&&NET.mode==="host"&&ownerId!==NET.myId)
      netSendTo(ownerId,{t:"heal",amt:st.lifesteal});
    else S.player.hp=Math.min(S.player.maxhp,S.player.hp+st.lifesteal);
  }
  if (z.type==="screamer") sfx.scream();
  if (z.type==="bloater"){                     /* the belly splits and babies crawl out */
    spawnParticles(bloodPS,z.pos.x,z.pos.y+0.9,z.pos.z,60,0x7a8a1e,4.5,0.9,8);
    for (var bi=0;bi<3;bi++){
      var baby=spawnZombie("crawler",[z.pos.x,z.pos.z,z.pos.y]);
      baby.pos.set(z.pos.x+Math.cos(bi*2.09)*0.7,z.pos.y,z.pos.z+Math.sin(bi*2.09)*0.7);
    }
  }
  if (z.type==="exploder"&&(z.fuseT>0||(opts&&opts.chain)))
    pendingBooms.push({z:z,t:0.14,ownerId:ownerId});
  if (st.adrenaline>0){
    if (ownerId&&NET.mode==="host"&&ownerId!==NET.myId)
      netSendTo(ownerId,{t:"adrenaline",dur:1.6+st.adrenaline*0.5});
    else S.G.adrenalineT=1.6+st.adrenaline*0.5;
  }
  /* XP lands the moment it dies, shared with the whole squad in co-op */
  gainXP(z.xp); sfx.xp();
  if (NET.mode==="host") netRewardGuests({xp:z.xp});
  /* drops */
  var roll=Math.random();
  if (roll<0.055||(z.type==="brute"&&roll<0.5)) spawnPickup(z.pos.x,z.pos.z,"medkit");
  else if (roll<0.14) spawnPickup(z.pos.x,z.pos.z,"ammo");
  updateHUD();
}
export function makeAcidPoolMesh(x,z,y){
  var m=new THREE.Mesh(new THREE.CircleGeometry(2.3,22),
    new THREE.MeshBasicMaterial({color:0x4da31e,transparent:true,opacity:0.5,depthWrite:false}));
  m.rotation.x=-Math.PI/2; m.position.set(x,(y||0)+0.03,z); m.renderOrder=2;
  scene.add(m); return m;
}
export function updateZombieHpBar(z){
  var f=clamp(z.hp/z.maxhp,0,1);
  var show=f<1&&!z.dead;
  z.mesh.hpBg.visible=show; z.mesh.hpFg.visible=show;
  if (show){
    z.mesh.hpFg.scale.x=0.9*f;
    z.mesh.hpFg.material.color.set(f>0.5?0x9be33d:(f>0.25?0xffb04e:0xff5147));
  }
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initCombatWeapons() {
_origin = new THREE.Vector3(); _shootDir = new THREE.Vector3(); _hitPoint = new THREE.Vector3();
_muzzleWorld = new THREE.Vector3();
S.tempGlows = [];
S.acidPools = [];
}
