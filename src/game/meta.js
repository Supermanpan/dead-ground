import { hitBody } from "../combat/bodyHit.js";
import { difficulty } from "./difficulty";
import { gunDamageMul } from "./economy";
import * as THREE from "three";
import { addItem } from "../render/items.js";
import { S } from "../core/state.js";
import { $, REDUCED, choice, clamp, fmtTime, rand } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { glowSprite } from "../render/textures.js";
import { MAT, amb, box, camera, cyl, hemi, mesh, scene, sph } from "../render/renderer.js";
import { groundHeightAt, markerSprite } from "../world/zones.js";
import { addDecal, bloodPS, sparkPS, spawnParticles } from "../render/particles.js";
import { flashLight, viewmodel } from "../render/guns.js";
import { WEAPONS } from "./state.js";
import { refillMags } from "./upgrades.js";
import { isTouch } from "../input/input.js";
import { collideCircle, raySegment } from "./collision.js";
import { solidRay } from "../world/shotWorld.js";
import { shielded } from "../combat/shield.js";
import { _muzzleWorld, _origin, _shootDir, damageZombie } from "../combat/weapons.js";
import { aimLaser, makeLaser, spitProjectile } from "../entities/companions.js";
import { farGates, spawnCluster, spawnZombie } from "./spawning.js";
import { PLACE } from "../world/place.js";
import { spawnPickup } from "./pickups.js";
import { showHitmarker, showKillPop, updateBuffBar, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { gainXP, showLevelUp } from "./leveling.js";
import { NET, netAllPlayerPositions, netBroadcast, netFx, netHurtAllInRadius, netHurtPlayerById, netPlayerCount, netRewardGuests, netZombieTarget } from "../net/common.js";

export var meta, _m, CLASSES, META_SHOP, LEGENDARY, laserLine, flashlight, rainGeo, rainPos, ri, rain, baseFog, baseHemi, baseAmb, BOSS_KINDS, objectiveMarker, objectiveRing, OBJECTIVE_KINDS;

export function saveMeta(){ try{ localStorage.setItem("deadground-meta-v1",JSON.stringify(meta)); }catch(e){} }
export function metaCost(item){ return Math.round(item.cost*(1+(meta.owned[item.id]||0)*0.8)); }
export function buyMeta(id){
  var item=META_SHOP.filter(function(x){return x.id===id;})[0];
  if (!item) return false;
  var lv=meta.owned[id]||0;
  if (lv>=item.max||meta.cores<metaCost(item)) return false;
  meta.cores-=metaCost(item); meta.owned[id]=lv+1; saveMeta(); buildMetaUI();
  return true;
}
export function buildMetaUI(){
  var el=$("meta"); if (!el) return;
  var html='<h3>◆ Armory — Meta Progression</h3>'+
    '<div class="cores">Cores: ◆ '+meta.cores+' <span style="color:#9fb08c;font-weight:600">(earn from kills, waves, objectives &amp; bosses; banked on death)</span></div>'+
    '<div class="best">Best run: wave '+meta.best.wave+' · '+meta.best.kills+' kills · level '+meta.best.level+' · '+fmtTime(meta.best.time)+'</div>'+
    '<div class="classrow">';
  Object.keys(CLASSES).forEach(function(k){
    html+='<button type="button" class="classbtn'+(meta.cls===k?" on":"")+'" data-cls="'+k+'"><b>'+
      CLASSES[k].name+'</b>'+CLASSES[k].desc+'</button>';
  });
  html+='</div><div class="shopgrid">';
  META_SHOP.forEach(function(item){
    var lv=meta.owned[item.id]||0, maxed=lv>=item.max, cost=metaCost(item);
    html+='<div class="shopitem"><b>'+item.name+(item.max>1?" "+lv+"/"+item.max:(maxed?" ✓":""))+'</b>'+item.desc+
      '<button type="button" data-buy="'+item.id+'"'+(maxed||meta.cores<cost?" disabled":"")+
      ' class="'+(maxed?"owned":"")+'">'+(maxed?"Owned":"Buy — ◆ "+cost)+'</button></div>';
  });
  html+='</div>';
  el.innerHTML=html;
  el.querySelectorAll("[data-cls]").forEach(function(b){
    b.addEventListener("click",function(){ meta.cls=b.getAttribute("data-cls"); saveMeta(); buildMetaUI(); });
  });
  el.querySelectorAll("[data-buy]").forEach(function(b){
    b.addEventListener("click",function(){ buyMeta(b.getAttribute("data-buy")); });
  });
}
export function applyMetaToRun(){
  var o=meta.owned, st=S.G.stats;
  S.player.maxhp=100+(o.vitality||0)*20;
  S.player.armor=(o.armor||0)*25;
  st.dmgMul*=1+(o.damage||0)*0.06;
  st.speedMul*=1+(o.speed||0)*0.04;
  S.G.rerolls=o.reroll||0; S.G.banishes=o.banish||0;
  if (o.startturret) st.turretCount=Math.max(st.turretCount,1);
  if (o.startdrone) st.droneCount=Math.max(st.droneCount,1);
  if (meta.cls==="assault"){ st.dmgMul*=1.15; S.player.armor+=40; }
  if (meta.cls==="engineer"){ st.turretDmgMul*=1.45; st.droneDmgMul*=1.45;
    st.turretCount=Math.max(st.turretCount,1); }
  if (meta.cls==="elementalist"){ st.elemMul*=1.35; st.xpMul*=1.25; }
}
export function checkEvolutions(){
  if (!S.G) return;
  var st=S.G.stats, got=[];
  if (!st.evoPlasma&&st.fire>=2&&st.storm>=2){ st.evoPlasma=1; got.push("☀ PLASMA — chain lightning ignites, burns & arcs +55%"); }
  if (!st.evoBlackIce&&st.frost>=2&&st.voidLv>=1){ st.evoBlackIce=1; got.push("◆ BLACK ICE — void implosions freeze the pulled horde solid"); }
  if (!st.evoNapalmGas&&st.acid>=2&&st.fire>=2){ st.evoNapalmGas=1; got.push("☣ NAPALM GAS — acid burns 70% hotter"); }
  if (!st.evoNetwork&&st.turretCount>=1&&st.droneCount>=1){ st.evoNetwork=1; got.push("⬡ TECH NETWORK — turrets & drones +45% damage"); }
  got.forEach(function(t){
    announce("EVOLUTION",t); feedItem(t,"evo"); sfx.level();
  });
  if (got.length) updateBuffBar();
}
/* announcer + kill feed */
export function announce(title,sub){
  if (NET.mode==="host"&&!NET.applyingRemote)
    netBroadcast({t:"announce",title:title,sub:sub||""});
  var b=$("wavebanner");
  /* Title/sub can arrive from a peer: render as text, never HTML. */
  b.textContent=String(title==null?"":title);
  if (sub){
    var sm=document.createElement("small");
    sm.textContent=String(sub);
    b.appendChild(sm);
  }
  b.style.opacity=1;
  clearTimeout(b._t);
  b._t=setTimeout(function(){ b.style.opacity=0; },2400);
  sfx.announce();
}
export function feedItem(txt,cls){
  if (NET.mode==="host"&&!NET.applyingRemote)
    netBroadcast({t:"feed",txt:txt,cls:cls||""});
  var feed=$("killfeed"); if (!feed) return;
  var d=document.createElement("div");
  /* cls can arrive from a peer: whitelist, never raw class injection. */
  var safeCls=["boss","obj","evo"].indexOf(cls)>=0?cls:"";
  d.className="feeditem"+(safeCls?" "+safeCls:""); d.textContent=txt;
  feed.appendChild(d);
  while (feed.children.length>5) feed.removeChild(feed.firstChild);
  setTimeout(function(){ if (d.parentNode) d.parentNode.removeChild(d); },4200);
}
export function meleeSwing(w){
  S.G.meleeT=0.32;
  var fx=-Math.sin(S.player.yaw), fz=-Math.cos(S.player.yaw);
  var hitAny=false;
  S.G.zombies.slice().forEach(function(z){
    if (z.dead) return;
    var dx=z.pos.x-S.player.pos.x, dz=z.pos.z-S.player.pos.z;
    var d=Math.hypot(dx,dz);
    if (d<3.1+z.radius&&Math.abs(z.pos.y-S.player.pos.y)<2.6&&(dx*fx+dz*fz)/(d||1)>0.35){
      hitAny=true;
      var chest=new THREE.Vector3(z.pos.x,z.pos.y+1.3,z.pos.z);
      damageZombie(z,w.dmg*S.G.stats.dmgMul*gunDamageMul(S.G.stats["gun7"])*rand(0.95,1.15),
        {point:chest,shield:shielded(z,{x:S.player.pos.x,y:S.player.pos.y+1.4,z:S.player.pos.z},chest),
         dir:{x:fx,z:fz},knock:5,elemental:true,ownerId:NET.currentOwner||null});
      if (!NET.currentOwner) showHitmarker(z.dead?"kill":"");
    }
  });
  spawnParticles(sparkPS,S.player.pos.x+fx*1.6,S.player.pos.y+1.4,S.player.pos.z+fz*1.6,
    hitAny?14:5,0xd8e4ee,2.4,0.25,2);
}
export function launchGrenade(w){
  camera.getWorldDirection(_shootDir);
  var mesh=new THREE.Mesh(sph(0.11,10),
    new THREE.MeshStandardMaterial({color:0x4a5232,roughness:0.4,metalness:0.5,
      emissive:0xff7a2e,emissiveIntensity:0.7}));
  var sx=S.player.pos.x+_shootDir.x*0.6, sy=S.player.pos.y+S.player.eyeH+_shootDir.y*0.6,
      sz=S.player.pos.z+_shootDir.z*0.6;
  mesh.position.set(sx,sy,sz); scene.add(mesh);
  var glow=glowSprite("rgba(255,150,60,.9)",0.8,0.8); mesh.add(glow);
  S.grenades.push({mesh:mesh,x:sx,y:sy,z:sz,
    vx:_shootDir.x*26,vy:_shootDir.y*26+4.5,vz:_shootDir.z*26,t:0,dmg:w.dmg*gunDamageMul(S.G.stats["gun6"]),
    ownerId:NET.currentOwner||null,stats:S.G.stats});
}
export function explodeGrenade(gr){
  scene.remove(gr.mesh);
  var c=new THREE.Vector3(gr.x,gr.y,gr.z);
  sfx.boom();
  spawnParticles(sparkPS,gr.x,gr.y+0.3,gr.z,52,0xff9a3d,7,0.65,4,3);
  var glow=glowSprite("rgba(255,140,50,1)",5.6,0.95);
  glow.position.copy(c); scene.add(glow);
  S.tempGlows.push({sprite:glow,t:0,life:0.3});
  flashLight.position.set(gr.x,gr.y+1.2,gr.z); flashLight.intensity=100;
  addDecal(gr.x,gr.z,2.0,groundHeightAt(gr.x,gr.z,gr.y));
  if (NET.mode==="host") netFx({kind:"boom",x:gr.x,y:gr.y+0.3,z:gr.z,r:5.2});
  if (!gr.visualOnly){
    var gst=gr.stats||S.G.stats;
    S.G.zombies.slice().forEach(function(z){
      if (z.dead) return;
      var d=Math.hypot(z.pos.x-gr.x,z.pos.z-gr.z);
      if (d<5.2&&Math.abs(z.pos.y-gr.y)<4)
        damageZombie(z,gr.dmg*gst.dmgMul*(1-d/5.2*0.55),
          {point:c.clone(),knock:8*(1-d/5.2),elemental:true,
           stats:gst,ownerId:gr.ownerId||null});
    });
    netHurtAllInRadius(gr.x,gr.y,gr.z,3.2,18,1,gr.ownerId||NET.myId);
  }
  var pd=Math.hypot(S.player.pos.x-gr.x,S.player.pos.z-gr.z);
  if (!REDUCED) S.G.shake=Math.min(1,S.G.shake+clamp(1-pd/26,0.1,0.6));
}
export function updateLaserSight(gm){
  if (!S.G||!S.G.stats.laser||WEAPONS[S.G.weapon].melee||!viewmodel.visible||S.inMenu){
    laserLine.visible=false; return;
  }
  camera.getWorldPosition(_origin);
  camera.getWorldDirection(_shootDir);
  var wall=solidRay(_origin,_shootDir,60), endT=wall?wall.t:60;
  S.G.zombies.forEach(function(z){
    if (z.dead) return;
    var on=hitBody(z.type,z.mesh,_origin,_shootDir,{skip:z.mesh.shield?[z.mesh.shield]:[]});
    if (on&&on.t>0.5&&on.t<endT) endT=on.t;
  });
  _muzzleWorld.copy(gm.muzzle); gm.group.localToWorld(_muzzleWorld);
  aimLaser(laserLine,_muzzleWorld.x,_muzzleWorld.y,_muzzleWorld.z,
    _origin.x+_shootDir.x*endT,_origin.y+_shootDir.y*endT,_origin.z+_shootDir.z*endT);
}
/** How bright and how hazy it normally is on this map. */
export function setMood(fog,sky,all){ baseFog=fog; baseHemi=sky; baseAmb=all; }
export function setBlackout(on){
  if (S.G) S.G.blackout=on;
  flashlight.intensity=on?260:0;
  hemi.intensity=on?0.32:baseHemi;
  amb.intensity=on?0.16:baseAmb;
  scene.fog.density=on?0.016:(S.G&&S.G.weather==="fog"?0.0135:baseFog);
}
export function spawnBoss(){
  if (!S.G||S.G.boss&&!S.G.boss.dead) return S.G?S.G.boss:null;
  var idx=(Math.floor(S.G.wave/5)-1)%BOSS_KINDS.length;
  var def=BOSS_KINDS[idx];
  var z=spawnZombie("brute",choice(farGates(1)));
  var hp=(2600+S.G.wave*420)*(1+S.G.level*0.04);
  if (NET.mode==="host") hp*=1+0.6*(netPlayerCount()-1);
  z.boss=true; z.bossKind=def.kind; z.bossName=def.name;
  var diff=difficulty(S.difficulty);
  z.hp=z.maxhp=hp*diff.hp; z.speed=(2.15+S.G.wave*0.03)*diff.speed; z.dmg=38*diff.damage; z.xp=60; z.radius=1.05;
  z.abilityT=3.2; z.chargeState=""; z.chargeT=0; z.enraged=false;
  z.mesh.group.scale.setScalar(2.05);
  z.mesh.mats.skin.color.setHex(def.tint);
  z.mesh.mats.shirt.color.setHex(0x1a1210);
  var crown=new THREE.Group();
  for (var i=0;i<7;i++){
    var a=i/7*Math.PI*2;
    var spike=mesh(cyl(0.004,0.035,0.34,6),
      new THREE.MeshStandardMaterial({color:0xd8d0b0,roughness:0.4}),
      Math.cos(a)*0.13,0.24,Math.sin(a)*0.13,crown);
    spike.rotation.z=-Math.cos(a)*0.5; spike.rotation.x=Math.sin(a)*0.5;
  }
  crown.position.y=-0.05; z.mesh.headG.add(crown);
  var glow=glowSprite("rgba(255,60,40,.85)",3.4,0.55);
  glow.position.y=1.3; z.mesh.group.add(glow);
  S.G.boss=z;
  $("bossname").textContent="☠ "+def.name+" — WAVE "+S.G.wave;
  $("bossbar").style.display="block";
  $("bossfill").style.width="100%";
  announce("BOSS INCOMING",def.name+" — "+def.sub);
  feedItem("Boss: "+def.name,"boss");
  sfx.horn(); sfx.scream();
  return z;
}
export function onBossKilled(z){
  S.G.coresRun+=25+Math.floor(S.G.wave/5)*10;
  if (NET.mode==="host")
    netRewardGuests({cores:25+Math.floor(S.G.wave/5)*10,legendary:true});
  announce("BOSS SLAIN",z.bossName+" is down — legendary reward");
  feedItem("Boss slain: "+z.bossName,"boss");
  $("bossbar").style.display="none";
  S.G.boss=null;
  spawnPickup(z.pos.x,z.pos.z,"medkit",z.pos.y);
  spawnPickup(z.pos.x+1.2,z.pos.z+0.8,"ammo",z.pos.y);
  S.G.pendingLegendary=true;
  setTimeout(function(){
    if (!S.G||S.G.over||S.leveling) return;
    if (S.G.pendingLegendary){ S.G.pendingLegendary=false; S.G.legendaryDraft=true; showLevelUp(); }
  },900);
}
export function bossSlam(z){
  var R=7.5;
  if (S.slamRing) scene.remove(S.slamRing);
  S.slamRing=new THREE.Mesh(new THREE.TorusGeometry(R,0.14,8,44),
    new THREE.MeshBasicMaterial({color:0xff5147,transparent:true,opacity:0.9,
      blending:THREE.AdditiveBlending,depthWrite:false}));
  S.slamRing.rotation.x=Math.PI/2;
  S.slamRing.position.set(z.pos.x,z.pos.y+0.18,z.pos.z);
  scene.add(S.slamRing);
  showKillPop("GROUND SLAM — get clear!");
  setTimeout(function(){
    if (S.slamRing){ scene.remove(S.slamRing); S.slamRing=null; }
    if (!S.G||S.G.over||z.dead) return;
    sfx.boom();
    spawnParticles(bloodPS,z.pos.x,z.pos.y+0.4,z.pos.z,60,0x8a8d88,7,0.8,7,2.5);
    addDecal(z.pos.x,z.pos.z,3.4,z.pos.y);
    var pd=Math.hypot(S.player.pos.x-z.pos.x,S.player.pos.z-z.pos.z);
    netHurtAllInRadius(z.pos.x,z.pos.y,z.pos.z,R,34*difficulty(S.difficulty).damage,0.5);
    if (!REDUCED) S.G.shake=Math.min(1,S.G.shake+clamp(1.1-pd/30,0.15,0.8));
  },950);
}
export function updateBoss(dt){
  var z=S.G.boss;
  if (!z) return;
  if (z.dead){ $("bossbar").style.display="none"; S.G.boss=null; return; }
  $("bossfill").style.width=clamp(z.hp/z.maxhp*100,0,100)+"%";
  if (!z.enraged&&z.hp<z.maxhp*0.3){
    z.enraged=true; z.speed*=1.45; z.dmg*=1.35;
    z.mesh.mats.skin.emissive.setHex(0x5a0d04);
    announce("ENRAGED",z.bossName+" is faster and hits harder");
    sfx.scream();
  }
  var tp=netZombieTarget(z);
  var pd=Math.hypot(tp.x-z.pos.x,tp.z-z.pos.z);
  /* charge state machine (all bosses, charger does it most) */
  if (z.chargeState==="windup"){
    z.chargeT-=dt; z.currentSpeed=0;
    z.mesh.group.rotation.y=Math.atan2(tp.x-z.pos.x,tp.z-z.pos.z);
    if (Math.random()<dt*20)
      spawnParticles(bloodPS,z.pos.x,z.pos.y+0.2,z.pos.z,3,0x8a8d88,2,0.4,5);
    if (z.chargeT<=0){
      z.chargeState="charging"; z.chargeT=1.15;
      var dx=tp.x-z.pos.x, dz=tp.z-z.pos.z, dl=Math.hypot(dx,dz)||1;
      z.chargeVx=dx/dl*15; z.chargeVz=dz/dl*15;
      sfx.leap();
    }
    return;
  }
  if (z.chargeState==="charging"){
    z.chargeT-=dt;
    z.pos.x+=z.chargeVx*dt; z.pos.z+=z.chargeVz*dt;
    collideCircle(z.pos,z.radius,z.pos.y);
    z.pos.y=groundHeightAt(z.pos.x,z.pos.z,z.pos.y);
    z.mesh.group.position.copy(z.pos);
    z.currentSpeed=8;
    if (pd<2.3&&Math.abs(tp.y-z.pos.y)<3){
      netHurtPlayerById(tp.id,30*difficulty(S.difficulty).damage,z.pos.x,z.pos.z);
      z.chargeState=""; z.abilityT=2.6;
    } else if (z.chargeT<=0){ z.chargeState=""; bossSlam(z); }
    return;
  }
  z.abilityT-=dt;
  if (z.abilityT>0||z.frozenT>0||z.stunT>0) return;
  var fast=z.enraged?0.62:1;
  if (z.bossKind==="charger"){
    z.abilityT=rand(4.2,5.6)*fast;
    if (pd>7&&pd<34){ z.chargeState="windup"; z.chargeT=0.85; showKillPop("It is about to charge!"); sfx.groan(0.16); }
    else bossSlam(z);
  } else if (z.bossKind==="spitter"){
    z.abilityT=rand(3.6,4.8)*fast;
    if (pd>6){
      showKillPop("Acid barrage!");
      for (var i=0;i<5;i++)(function(n){
        setTimeout(function(){ if(S.G&&!S.G.over&&!z.dead)
          spitProjectile(z,netZombieTarget(z)); },n*260);
      })(i);
    } else bossSlam(z);
  } else {
    z.abilityT=rand(6,8)*fast;
    announce("THE HIVE KING CALLS","Adds incoming");
    sfx.scream();
    spawnCluster(Math.min(6+Math.floor(S.G.wave/2),14),farGates(2));
    if (pd<11) bossSlam(z);
  }
}
export function clearObjectiveFx(){
  if (objectiveMarker){ scene.remove(objectiveMarker); objectiveMarker=null; }
  if (objectiveRing){ scene.remove(objectiveRing); objectiveRing=null; }
  if (S.objectiveProp){ scene.remove(S.objectiveProp); S.objectiveProp=null; }
}
export function setObjectiveMarker(x,y,z,color,r){
  clearObjectiveFx();
  objectiveMarker=markerSprite(x,y+2.6,z,color||"rgba(255,215,94,.95)");
  objectiveMarker.scale.setScalar(2.6);
  if (r){
    objectiveRing=new THREE.Mesh(new THREE.TorusGeometry(r,0.09,8,44),
      new THREE.MeshBasicMaterial({color:0xffd75e,transparent:true,opacity:0.85,
        blending:THREE.AdditiveBlending,depthWrite:false}));
    objectiveRing.rotation.x=Math.PI/2;
    objectiveRing.position.set(x,y+0.16,z);
    scene.add(objectiveRing);
  }
}
/* Never inside a wall or a cupboard. */
function openSpot(o){
  var p=PLACE.nav&&PLACE.nav.put(o.x,0,o.z);
  if (p){ o.x=p[0]; o.z=p[1]; o.y=p[2]; }
}
export function startObjective(forceKind){
  if (!S.G||S.G.objective||S.G.over) return S.G?S.G.objective:null;
  var kind=forceKind||OBJECTIVE_KINDS[S.G.objIndex%OBJECTIVE_KINDS.length];
  S.G.objIndex++;
  var o={kind:kind,t:0,progress:0,done:false};
  if (kind==="hold"){
    var spots=PLACE.holds;
    var sp=choice(spots);
    o.x=sp[0]; o.z=sp[1]; o.y=groundHeightAt(sp[0],sp[1],0); o.r=9; o.dur=55; o.need=22;
    o.title="HOLD THE ZONE"; o.desc="Hold "+sp[2]+" — stay in the ring";
    setObjectiveMarker(o.x,o.y,o.z,null,o.r);
  } else if (kind==="supply"){
    var a=rand(0,Math.PI*2), d=rand(38,62);
    o.x=clamp(S.player.pos.x+Math.cos(a)*d,-PLACE.edge,PLACE.edge);
    o.z=clamp(S.player.pos.z+Math.sin(a)*d,-PLACE.edge,PLACE.edge);
    o.y=groundHeightAt(o.x,o.z,0); openSpot(o); o.r=3.2; o.dur=48;
    o.title="SUPPLY DROP"; o.desc="Race to the drop before the timer ends";
    setObjectiveMarker(o.x,o.y,o.z,null,o.r);
    S.objectiveProp=new THREE.Group(); S.objectiveProp.position.set(o.x,o.y,o.z); scene.add(S.objectiveProp);
    if (!addItem("supplies",S.objectiveProp,{shadow:true})){
    mesh(box(1.2,0.9,1.2),MAT.woodDark,0,0.45,0,S.objectiveProp);
    var trim=new THREE.MeshStandardMaterial({color:0xffd75e,emissive:0xaa7711,emissiveIntensity:1.8,roughness:0.4});
    mesh(box(1.3,0.16,1.3),trim,0,0.98,0,S.objectiveProp).castShadow=false;
    var chute=mesh(cyl(0.1,1.1,0.5,12),new THREE.MeshStandardMaterial({color:0xc92e22,roughness:0.8}),0,2.1,0,S.objectiveProp);
    chute.castShadow=false; }
  } else if (kind==="nest"){
    var na=rand(0,Math.PI*2), nd=rand(30,48);
    var rim=Math.min(72,PLACE.edge);
    o.x=clamp(S.player.pos.x+Math.cos(na)*nd,-rim,rim);
    o.z=clamp(S.player.pos.z+Math.sin(na)*nd,-rim,rim);
    o.y=groundHeightAt(o.x,o.z,0); openSpot(o); o.r=4; o.dur=75; o.remaining=3;
    o.title="SCREAMER NEST"; o.desc="Kill the 3 nest screamers";
    setObjectiveMarker(o.x,o.y,o.z,"rgba(255,90,80,.95)",o.r);
    S.objectiveProp=new THREE.Group(); S.objectiveProp.position.set(o.x,o.y,o.z); scene.add(S.objectiveProp);
    var nest=mesh(sph(1.15,14),new THREE.MeshStandardMaterial({color:0x5e1a2a,emissive:0x8a1030,emissiveIntensity:1.1,roughness:0.6}),0,0.8,0,S.objectiveProp);
    nest.scale.y=0.75;
    for (var ni=0;ni<3;ni++){
      var nz=spawnZombie("screamer",[o.x+rand(-3,3),o.z+rand(-3,3)]);
      nz.nestTarget=true; nz.hp=nz.maxhp*=1.8;
    }
  } else if (kind==="defend"){
    o.x=PLACE.generator.x; o.z=PLACE.generator.z; o.y=0; o.r=13; o.dur=50; o.genHp=600; o.genMax=600;
    o.title="DEFEND THE GENERATOR"; o.desc=PLACE.generator.name+" — keep zombies off it";
    if (!S.G.generatorOn){ S.G.generatorOn=true; }
    setObjectiveMarker(o.x,o.y,o.z,"rgba(55,224,200,.95)",o.r);
  } else {
    kind="blackout"; o.kind="blackout";
    o.x=S.player.pos.x; o.z=S.player.pos.z; o.y=S.player.pos.y; o.dur=42;
    o.title="BLACKOUT"; o.desc="Power's out — flashlight only. Survive";
    clearObjectiveFx();
    setBlackout(true);
  }
  S.G.objective=o;
  announce("OBJECTIVE: "+o.title,o.desc+" · fail and the next wave is harder");
  feedItem("Objective: "+o.title,"obj");
  updateObjectiveHUD();
  return o;
}
export function updateObjectiveHUD(){
  var el=$("objective"), o=S.G?S.G.objective:null;
  if (!o){ el.style.display="none"; return; }
  var left=Math.max(0,Math.ceil(o.dur-o.t));
  var extra="";
  if (o.kind==="hold") extra=" · "+Math.floor(o.progress)+"/"+o.need+"s held";
  if (o.kind==="nest") extra=" · "+o.remaining+" screamers left";
  if (o.kind==="defend") extra=" · generator "+Math.max(0,Math.ceil(o.genHp/o.genMax*100))+"%";
  if (o.kind==="supply"){
    var d=Math.hypot(S.player.pos.x-o.x,S.player.pos.z-o.z);
    extra=" · "+Math.round(d)+"m away";
  }
  el.innerHTML="<b>"+o.title+"</b> — "+o.desc+" · ⏱ "+left+"s"+extra;
  el.style.display="block";
}
export function endObjective(success,silent){
  var o=S.G?S.G.objective:null;
  if (!o) return;
  S.G.objective=null;
  clearObjectiveFx();
  if (o.kind==="blackout") setBlackout(false);
  $("objective").style.display="none";
  if (silent) return;
  if (success){
    var cores=12+S.G.wave*2;
    S.G.coresRun+=cores;
    if (NET.mode==="host") netRewardGuests({cores:cores,xp:18+S.G.wave*2,
      heal:35,ammoFrac:0.35});
    gainXP(18+S.G.wave*2);
    S.player.hp=Math.min(S.player.maxhp,S.player.hp+35);
    WEAPONS.forEach(function(w,i){
      if (S.G.unlocked[i]&&S.G.reserve[i]!==Infinity) S.G.reserve[i]+=Math.round(w.reserve*0.35);
    });
    announce("OBJECTIVE COMPLETE","+"+cores+" cores · +XP · +35 HP · ammo");
    feedItem("Objective complete +"+cores+" cores","obj");
    sfx.level();
  } else {
    S.G.hardWave=S.G.wave+1;
    announce("OBJECTIVE FAILED","Wave "+S.G.hardWave+" will be harder: more zombies, faster and tougher");
    feedItem("Objective failed: "+o.title+". Next wave is harder","boss");
    sfx.horn();
  }
  updateHUD(); updateWeaponUI();
}
export function onNestZombieKilled(z){
  var o=S.G.objective;
  if (!o||o.kind!=="nest") return;
  o.remaining--;
  feedItem("Nest screamer down — "+o.remaining+" left","obj");
  if (o.remaining<=0) endObjective(true);
}
export function updateObjective(dt){
  var o=S.G.objective;
  if (!o) return;
  o.t+=dt;
  if (objectiveMarker) objectiveMarker.material.opacity=0.65+Math.sin(S.perfNow*5)*0.3;
  if (objectiveRing) objectiveRing.rotation.z+=dt*0.7;
  var pd=Math.hypot(S.player.pos.x-o.x,S.player.pos.z-o.z);
  var anyIn=netAllPlayerPositions().some(function(pp){
    return !pp.downed&&!pp.dead&&
      Math.hypot(pp.x-o.x,pp.z-o.z)<o.r&&Math.abs(pp.y-o.y)<4;
  });
  if (o.kind==="hold"){
    if (anyIn) o.progress+=dt;
    if (o.progress>=o.need){ endObjective(true); return; }
  } else if (o.kind==="supply"){
    if (anyIn){ endObjective(true); return; }
  } else if (o.kind==="defend"){
    S.G.zombies.forEach(function(z){
      if (!z.dead&&Math.hypot(z.pos.x-o.x,z.pos.z-o.z)<6&&Math.abs(z.pos.y-o.y)<3)
        o.genHp-=dt*22;
    });
    if (o.genHp<=0){ S.G.generatorOn=false; endObjective(false); return; }
    if (o.t>=o.dur){ endObjective(true); return; }
  } else if (o.kind==="blackout"){
    if (o.t>=o.dur){ endObjective(true); return; }
  }
  if (o.t>=o.dur){ endObjective(false); return; }
  updateObjectiveHUD();
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initGameMeta() {

/* ============================== expansion: meta / boss / objectives / polish ============================== */
S.baseFov = 60;          /* the same for everyone; there is no setting */
meta = {cores:0,owned:{},cls:"assault",best:{wave:0,kills:0,time:0,level:0}};
try{
  _m = JSON.parse(localStorage.getItem("deadground-meta-v1")||"null");
  if (_m){ meta.cores=_m.cores||0; meta.owned=_m.owned||{}; meta.cls=_m.cls||"assault";
    if(_m.best) meta.best=_m.best;
    /* guns are bought from the dealer now: give back the cores spent on starting guns */
    var refund={w_smg:90,w_sniper:160,w_lmg:140,w_launcher:180,w_katana:160};
    Object.keys(refund).forEach(function(k){
      if (meta.owned[k]){ meta.cores+=refund[k]; delete meta.owned[k]; }
    });
  }
}catch(e){}
CLASSES = {
  assault:{name:"Assault",desc:"+15% bullet damage, +40 starting armor. Front-line gunner."},
  engineer:{name:"Engineer",desc:"Turrets & drones +45% damage, start with a sentry turret. Let the machines work."},
  elementalist:{name:"Elementalist",desc:"+35% elemental damage, +25% XP. Evolutions come online fast."}
};
META_SHOP = [
 {id:"vitality",name:"Vitality Plating",max:5,cost:40,desc:"+20 max health per level, every run."},
 {id:"damage",name:"Ballistics Lab",max:5,cost:50,desc:"+6% bullet damage per level, every run."},
 {id:"speed",name:"Servo Legs",max:3,cost:45,desc:"+4% move speed per level."},
 {id:"armor",name:"Issued Kevlar",max:3,cost:35,desc:"Start each run with +25 armor per level."},
 {id:"reroll",name:"Draft Reroll",max:3,cost:60,desc:"+1 reroll charge on every level-up draft."},
 {id:"banish",name:"Draft Banish",max:2,cost:80,desc:"+1 banish charge: remove a card from the pool for the run."},
 {id:"startturret",name:"Starting Turret",max:1,cost:150,desc:"Begin every run with a sentry turret deployed."},
 {id:"startdrone",name:"Starting Drone",max:1,cost:150,desc:"Begin every run with a combat drone."}
];
LEGENDARY = [
 {id:"leg_dmg",cat:"weapon",icon:"👑",name:"Kingslayer Rounds",max:3,rarity:"legendary",
  desc:"+45% bullet damage. Bosses feel this one.",apply:function(s){ s.dmgMul*=1.45; }},
 {id:"leg_elem",cat:"void",icon:"🌌",name:"Elemental Singularity",max:3,rarity:"legendary",
  desc:"+60% all elemental damage and +1 level to your strongest element.",
  apply:function(s){ s.elemMul*=1.6;
    var best=["fire","storm","frost","acid"].sort(function(a,b){return s[b]-s[a];})[0];
    if (s[best]>0) s[best]++; else s.storm++; }},
 {id:"leg_tech",cat:"tech",icon:"⬡",name:"War Machine Protocol",max:3,rarity:"legendary",
  desc:"+1 turret, +1 drone, both deal +40% damage.",
  apply:function(s){ s.turretCount++; s.droneCount++;
    s.turretDmgMul*=1.4; s.droneDmgMul*=1.4; }},
 {id:"leg_body",cat:"survival",icon:"🫀",name:"Undying Heart",max:3,rarity:"legendary",
  desc:"+60 max health, heal fully, +2 HP/s regen, +50 armor.",
  apply:function(s){ S.player.maxhp+=60; S.player.hp=S.player.maxhp; S.player.armor+=50; s.regen+=2; }},
 {id:"leg_speed",cat:"survival",icon:"🌪️",name:"Storm Runner",max:2,rarity:"legendary",
  desc:"+18% move speed, +25% fire rate. Kite the apocalypse.",
  apply:function(s){ s.speedMul*=1.18; s.rateMul*=1.25; }}
];
/* melee / grenades / laser */
S.grenades = [];
laserLine = makeLaser(0xff2a18);
laserLine.material.opacity=0.75;
/* flashlight + rain */
flashlight = new THREE.SpotLight(0xfff2d8,0,42,0.42,0.45,1.2);
scene.add(flashlight); scene.add(flashlight.target);
rainGeo = new THREE.BufferGeometry();
rainPos = new Float32Array((isTouch?500:1100)*3);
for (ri = 0;ri<rainPos.length;ri+=3){
  rainPos[ri]=rand(-34,34); rainPos[ri+1]=rand(0,26); rainPos[ri+2]=rand(-34,34);
}
rainGeo.setAttribute("position",new THREE.BufferAttribute(rainPos,3));
rain = new THREE.Points(rainGeo,new THREE.PointsMaterial({
  color:0x9fc4e8,size:0.14,transparent:true,opacity:0.55,depthWrite:false}));
rain.visible=false; rain.frustumCulled=false; scene.add(rain);
baseFog = 0.0068; baseHemi = 1.7; baseAmb = 0.78;
/* boss */
BOSS_KINDS = [
 {kind:"charger",name:"THE JUGGERNAUT",tint:0x8a2a1a,sub:"It charges. Sidestep the telegraph."},
 {kind:"spitter",name:"THE PLAGUE MOTHER",tint:0x3d6a1a,sub:"Acid barrage incoming — keep moving."},
 {kind:"summoner",name:"THE HIVE KING",tint:0x4a2a7a,sub:"It calls the horde to itself."}
];
S.slamRing = null;
/* objectives */
objectiveMarker = null; objectiveRing = null; S.objectiveProp = null;
OBJECTIVE_KINDS = ["hold","supply","nest","defend","blackout"];
}
