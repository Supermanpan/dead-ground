import * as THREE from "three";
import { addItem } from "../render/items.js";
import { rawModel } from "../render/models.js";
import { S } from "../core/state.js";
import { holdGun } from "../render/bodies.js";
import { makeFighter } from "../render/fighters.js";
import { settleFighter } from "../render/motion.js";
import { REDUCED, clamp, lerp, rand } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { glowSprite } from "../render/textures.js";
import { MAT, box, camera, cyl, mesh, scene, sph } from "../render/renderer.js";
import { ARENA } from "../world/environment.js";
import { barrels } from "../world/props.js";
import { groundHeightAt } from "../world/zones.js";
import { wallBetween } from "../world/shotWorld.js";
import { shielded } from "../combat/shield.js";
import { addDecal, bloodPS, fireArc, fireTracer, sparkPS, spawnParticles } from "../render/particles.js";
import { flashLight } from "../render/guns.js";
import { playActive } from "../input/input.js";
import { _origin, _shootDir, applyElementals, damageZombie, explodeBarrel, explodeZombie, makeAcidPoolMesh } from "../combat/weapons.js";
import { showKillPop, updateHUD } from "../ui/hud.js";
import { NET, netFx, netHurtAllInRadius, netHurtPlayerById, netNearestPlayerDist, netSend, netSendStats, netWithGuestCtx } from "../net/common.js";
import { netUpdateCompanionProxies } from "../net/sync.js";

export var decoys, projectiles, pendingStrikes, pendingBooms, companionShots;

export function makeLaser(color){
  var geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.BufferAttribute(new Float32Array(6),3));
  var line=new THREE.Line(geo,new THREE.LineBasicMaterial({color:color,transparent:true,
    opacity:0.34,blending:THREE.AdditiveBlending,depthWrite:false}));
  line.visible=false; line.frustumCulled=false; scene.add(line);
  return line;
}
export function aimLaser(line,fx,fy,fz,tx,ty,tz){
  if (!line) return;
  var a=line.geometry.attributes.position.array;
  a[0]=fx; a[1]=fy; a[2]=fz; a[3]=tx; a[4]=ty; a[5]=tz;
  line.geometry.attributes.position.needsUpdate=true;
  line.visible=true;
}
export function impactGlow(pt,css,size){
  var g=glowSprite(css,size||1.15,0.92);
  g.position.copy(pt); scene.add(g);
  S.tempGlows.push({sprite:g,t:0,life:0.22});
}
export function turretTracerColor(st){
  if (!st.turretElem) return [0x37e0c8,"rgba(55,224,200,.95)"];
  if (st.voidLv>0) return [0xb46bff,"rgba(180,107,255,.95)"];
  if (st.storm>0) return [0xffe14d,"rgba(255,225,77,.95)"];
  if (st.fire>0) return [0xff7a2e,"rgba(255,122,46,.95)"];
  if (st.frost>0) return [0x57d7ff,"rgba(87,215,255,.95)"];
  if (st.acid>0) return [0x8ee63a,"rgba(142,230,58,.95)"];
  return [0x37e0c8,"rgba(55,224,200,.95)"];
}
/* sticky nearest-target pick: finish the current zombie if it is still
   alive, in range and visible; otherwise nearest visible of the closest 10 */
/* Chest if it can be seen, else the head. 0 when a wall is in the way of both. */
export function aimHeight(z,ox,oy,oz){
  var s=z.mesh.group.scale.x, low=z.type==="crawler"?0.4:1;
  if (!wallBetween(ox,oy,oz,z.pos.x,z.pos.y+1.25*s*low,z.pos.z,true)) return 1.25*s*low;
  if (!wallBetween(ox,oy,oz,z.pos.x,z.pos.y+1.65*s*low,z.pos.z,true)) return 1.65*s*low;
  return 0;
}
export function pickCompanionTarget(ox,oy,oz,range,groundY,current){
  function visible(z){
    return z&&!z.dead&&Math.abs(z.pos.y-groundY)<8&&
      Math.hypot(z.pos.x-ox,z.pos.z-oz)<=range+3&&
      aimHeight(z,ox,oy,oz)>0;
  }
  if (visible(current)) return current;
  var sorted=S.G.zombies.filter(function(z){
    return !z.dead&&Math.abs(z.pos.y-groundY)<8&&
      Math.hypot(z.pos.x-ox,z.pos.z-oz)<=range;
  }).sort(function(a,b){
    return Math.hypot(a.pos.x-ox,a.pos.z-oz)-Math.hypot(b.pos.x-ox,b.pos.z-oz);
  });
  for (var i=0;i<Math.min(10,sorted.length);i++)
    if (visible(sorted[i])) return sorted[i];
  return null;
}
export function clearCompanions(){
  companionShots=0;
  S.turrets.concat(S.drones,S.medDrones,decoys).forEach(function(c){
    scene.remove(c.group);
    if (c.laser) scene.remove(c.laser);
    if (c.lock) scene.remove(c.lock);
  });
  S.turrets=[]; S.drones=[]; S.medDrones=[]; decoys=[];
  projectiles.forEach(function(pr){ scene.remove(pr.mesh); });
  projectiles=[];
  pendingStrikes.forEach(function(st){ scene.remove(st.ring); });
  pendingStrikes=[]; pendingBooms=[];
}
export function nearestZombie(x,z,range,y){
  var best=null,bd=range*range;
  S.G.zombies.forEach(function(z){
    if (z.dead) return;
    if (y!==undefined&&Math.abs(z.pos.y-y)>7) return;
    var d2=(z.pos.x-x)*(z.pos.x-x)+(z.pos.z-z)*(z.pos.z-z);
    if (d2<bd){ bd=d2; best=z; }
  });
  return best;
}
export function buildTurretMesh(){
  var g=new THREE.Group(); scene.add(g);
  var baseMat=new THREE.MeshStandardMaterial({color:0x39424e,roughness:0.45,metalness:0.8});
  var accent=new THREE.MeshStandardMaterial({color:0x37e0c8,emissive:0x1a8a7a,emissiveIntensity:1.8,roughness:0.4});
  var made=addItem("turret",g,{part:"base"});
  if (!made) mesh(cyl(0.42,0.52,0.22,14),baseMat,0,0.11,0,g);
  for (var i=0;i<3&&!made;i++){
    var a=i/3*Math.PI*2;
    var leg=mesh(cyl(0.045,0.045,0.85,8),baseMat,Math.cos(a)*0.34,0.3,Math.sin(a)*0.34,g);
    leg.rotation.z=Math.cos(a)*0.55; leg.rotation.x=-Math.sin(a)*0.55;
  }
  if (!made) mesh(cyl(0.13,0.17,0.55,12),baseMat,0,0.5,0,g);
  var head=new THREE.Group(); head.position.y=0.92; g.add(head);
  var barrels=[], bore=made?0.117:0.15;
  if (made){
    addItem("turret",head,{part:"head",scale:1.3});
    [-bore,bore].forEach(function(xo){
      var b=new THREE.Group(); b.position.set(xo,0.039,0.58); head.add(b); barrels.push(b);
      addItem("turret",b,{part:"barrel",scale:1.35,at:[0,0,-0.17]});
    });
  } else {
    mesh(box(0.52,0.34,0.62),baseMat,0,0,0,head);
    mesh(box(0.54,0.1,0.3),accent,0,0.2,-0.08,head).castShadow=false;
  }
  if (!made) [-0.15,0.15].forEach(function(xo){
    var b=mesh(cyl(0.035,0.035,0.72,10),MAT.blackMetal,xo,0.03,0.58,head);
    b.rotation.x=Math.PI/2;
    barrels.push(b);
    mesh(cyl(0.05,0.05,0.1,10),MAT.steel,xo,0.03,0.9,head).rotation.x=Math.PI/2;
  });
  var eye=mesh(sph(made?0.055:0.07,10),new THREE.MeshStandardMaterial({color:0xff5147,emissive:0xcc1408,emissiveIntensity:2.4}),
    0,0.052,made?0.4:0.33,head);
  eye.castShadow=false;
  var glow=glowSprite("rgba(55,224,200,.9)",1.7,0.5);
  glow.position.y=1.05; g.add(glow);
  var flash=glowSprite("rgba(255,190,90,1)",1.35,0);
  flash.position.set(0,0.05,1.02); head.add(flash);
  g.traverse(function(o){ if (o.isMesh) o.castShadow=false; });
  var lock=glowSprite("rgba(255,81,71,.95)",0.85,0.6);
  lock.visible=false; scene.add(lock);
  return {group:g,head:head,flash:flash,glow:glow,barrels:barrels,bore:bore,
    laser:makeLaser(0x37e0c8),lock:lock};
}
export function deployTurretAt(t,x,z,y){
  t.x=x; t.z=z; t.y=y;
  t.group.position.set(x,y,z);
  spawnParticles(sparkPS,x,y+0.7,z,20,0x37e0c8,2.6,0.5,-1);
}
export function syncCompanions(silent){
  if (!S.G) return;
  if (NET.mode==="guest"){ netSendStats(); return; }
  var st=S.G.stats;
  while (S.turrets.length<st.turretCount){
    var m=buildTurretMesh();
    var t={group:m.group,head:m.head,flash:m.flash,barrels:m.barrels,
      laser:m.laser,lock:m.lock,x:0,z:0,y:0,
      fireT:0.15,scanT:0,target:null,barrelSide:1,yaw:S.player.yaw+Math.PI,
      firingT:0,farT:0};
    var side=(S.turrets.length%2===0?-1.75:1.75)+Math.floor(S.turrets.length/2)*0.8*(S.turrets.length%2===0?-1:1);
    var dx2=S.player.pos.x-Math.sin(S.player.yaw)*2.3+Math.cos(S.player.yaw)*side;
    var dz2=S.player.pos.z-Math.cos(S.player.yaw)*2.3-Math.sin(S.player.yaw)*side;
    deployTurretAt(t,dx2,dz2,groundHeightAt(dx2,dz2,S.player.pos.y));
    S.turrets.push(t);
    if (!silent) showKillPop("Sentry turret deployed — T to redeploy");
  }
  while (S.drones.length<st.droneCount){
    S.drones.push(buildDrone(false));
    if (!silent) showKillPop("Combat drone online");
  }
  while (S.medDrones.length<st.medCount){
    S.medDrones.push(buildDrone(true));
    if (!silent) showKillPop("Med drone online");
  }
}
export function redeployTurrets(){
  if (!playActive()) return;
  if (NET.mode==="guest"){
    if (S.G.stats.turretCount>0){ netSend({t:"redeploy"}); showKillPop("Turrets redeployed"); sfx.decoy(); }
    else showKillPop("No turret yet — pick Sentry Turret on level up");
    return;
  }
  if (!S.turrets.length){
    if (S.G.stats.turretCount>0) syncCompanions();
    else showKillPop("No turret yet — pick Sentry Turret on level up");
    return;
  }
  S.turrets.forEach(function(t,i){
    var side=(i-(S.turrets.length-1)/2)*1.7;
    var x=S.player.pos.x-Math.sin(S.player.yaw)*2.1+Math.cos(S.player.yaw)*side;
    var z=S.player.pos.z-Math.cos(S.player.yaw)*2.1-Math.sin(S.player.yaw)*side;
    deployTurretAt(t,x,z,groundHeightAt(x,z,S.player.pos.y));
    t.yaw=S.player.yaw+Math.PI; t.scanT=0; t.fireT=Math.min(t.fireT,0.15);
  });
  sfx.decoy();
  showKillPop("Turrets redeployed");
}
export function buildDrone(med){
  var g=new THREE.Group(); scene.add(g);
  var bodyMat=new THREE.MeshStandardMaterial({
    color:med?0xd8d8d2:0x39424e,roughness:0.4,metalness:0.75});
  var accent=new THREE.MeshStandardMaterial({
    color:med?0x7ee63a:0x37e0c8,emissive:med?0x2a9a1e:0x1a8a7a,emissiveIntensity:1.9,roughness:0.4});
  var file=med?"meddrone":"drone", made=addItem(file,g);
  if (!made){
    var body=mesh(sph(0.24,14),bodyMat,0,0,0,g);
    body.scale.set(1.15,0.72,1.35);
    mesh(box(0.3,0.1,0.42),accent,0,0.13,0,g).castShadow=false;
  }
  if (made){ /* cross, gun and eye are part of the model */ }
  else if (med){
    mesh(box(0.3,0.09,0.05),new THREE.MeshStandardMaterial({color:0xc92e22,roughness:0.5}),0,0,0.3,g).castShadow=false;
    mesh(box(0.09,0.3,0.05),new THREE.MeshStandardMaterial({color:0xc92e22,roughness:0.5}),0,0,0.3,g).castShadow=false;
  } else {
    var gun=mesh(cyl(0.03,0.03,0.42,8),MAT.blackMetal,0,-0.1,0.36,g);
    gun.rotation.x=Math.PI/2;
    mesh(sph(0.055,10),new THREE.MeshStandardMaterial({color:0xff5147,emissive:0xcc1408,emissiveIntensity:2.4}),
      0,0.02,0.3,g).castShadow=false;
  }
  var rotors=[];
  [[-0.34,-0.3],[0.34,-0.3],[-0.34,0.3],[0.34,0.3]].forEach(function(p){
    if (made){                               /* three blades, and a faint blur where they pass */
      var hub=new THREE.Group(); hub.position.set(p[0],0.146,p[1]); hub.rotation.x=-Math.PI/2; g.add(hub); rotors.push(hub);
      addItem(file,hub,{part:"rotor",turn:[Math.PI/2,0,0]});
      hub.add(new THREE.Mesh(new THREE.CircleGeometry(0.2,24),new THREE.MeshBasicMaterial({color:0xaac4d8,transparent:true,opacity:0.12,side:THREE.DoubleSide,depthWrite:false})));
      return;
    }
    var arm=mesh(box(Math.abs(p[0])*1.7,0.045,0.07),bodyMat,p[0]/2,0.08,p[1],g);
    arm.rotation.y=Math.atan2(p[1],p[0])*0.35;
    mesh(cyl(0.05,0.05,0.09,8),MAT.blackMetal,p[0],0.1,p[1],g);
    var disc=new THREE.Mesh(new THREE.CircleGeometry(0.21,18),
      new THREE.MeshBasicMaterial({color:0xaac4d8,transparent:true,opacity:0.32,
        side:THREE.DoubleSide,depthWrite:false}));
    disc.rotation.x=-Math.PI/2; disc.position.set(p[0],0.16,p[1]);
    g.add(disc); rotors.push(disc);
  });
  var glow=glowSprite(med?"rgba(126,230,58,.9)":"rgba(55,224,200,.9)",1.5,0.5);
  glow.position.y=-0.15; g.add(glow);
  var flash=null, laser=null, lock=null;
  if (!med){
    flash=glowSprite("rgba(160,230,255,1)",1.05,0);
    flash.position.set(0,-0.13,made?0.46:0.62); g.add(flash);
    laser=makeLaser(0x57d7ff);
    lock=glowSprite("rgba(255,81,71,.95)",0.8,0.6);
    lock.visible=false; scene.add(lock);
  }
  g.traverse(function(o){ if (o.isMesh) o.castShadow=false; });
  g.position.set(S.player.pos.x,S.player.pos.y+2.6,S.player.pos.z);
  return {group:g,rotors:rotors,med:med,flash:flash,laser:laser,lock:lock,
    fireT:0.2,zapT:rand(1.5,3),
    healT:0,seed:rand(0,9),target:null,scanT:0,firingT:0,recoilT:0};
}
export function deployDecoy(){
  if (!playActive()) return;
  var lv=S.G.stats.decoyLv;
  if (!lv){ showKillPop("No decoy yet — pick Hologram Decoy on level up"); return; }
  if (S.G.decoyCd>0){ showKillPop("Decoy recharging ("+Math.ceil(S.G.decoyCd)+"s)"); return; }
  S.G.decoyCd=Math.max(12,26-lv*3);
  if (NET.mode==="guest"){ netSend({t:"decoy"}); sfx.decoy();
    showKillPop("Decoy out — they're looking at it"); return; }
  var fx=-Math.sin(S.player.yaw), fz=-Math.cos(S.player.yaw);
  var x=S.player.pos.x+fx*2.4, z=S.player.pos.z+fz*2.4;
  var y=groundHeightAt(x,z,S.player.pos.y);
  deployDecoyAt(x,z,y,lv,NET.myId);
  sfx.decoy();
  showKillPop("Decoy out — they're looking at it");
}
export function deployDecoyAt(x,z,y,lv,ownerId){
  decoys=decoys.filter(function(d){
    if (d.ownerId===ownerId){ scene.remove(d.group); return false; }
    return true;
  });
  var g=new THREE.Group(); g.position.set(x,y,z); scene.add(g);
  var holo=new THREE.MeshStandardMaterial({color:0x37e0c8,transparent:true,opacity:0.5,
    emissive:0x1a8a7a,emissiveIntensity:1.4,roughness:0.3,depthWrite:false});
  addItem("emitter",g);
  var man=rawModel("soldier"), twin=man&&makeFighter("soldier",null,holo);      /* a soldier of light, or a simple figure while his file is missing */
  if (twin){ settleFighter(twin,{weapon:0,take:holdGun,pitch:0}); twin.held.traverse(function(o){ if (o.isMesh) o.material=holo; }); g.add(twin.group); }
  else {
  var torso=mesh(cyl(0.24,0.17,0.62,12),holo,0,1.18,0,g); torso.scale.z=0.7;
  mesh(sph(0.15,12),holo,0,1.72,0,g); }
  if (!twin) [-0.34,0.34].forEach(function(xo){
    var arm=mesh(cyl(0.055,0.045,0.68,8),holo,xo,1.18,0.14,g);
    arm.rotation.x=-0.9;
  });
  if (!twin) [-0.13,0.13].forEach(function(xo){ mesh(cyl(0.075,0.055,0.85,8),holo,xo,0.45,0,g); });
  var ring=new THREE.Mesh(new THREE.TorusGeometry(0.85,0.035,8,28),
    new THREE.MeshBasicMaterial({color:0x37e0c8,transparent:true,opacity:0.8,
      blending:THREE.AdditiveBlending,depthWrite:false}));
  ring.rotation.x=Math.PI/2; ring.position.y=0.06; g.add(ring);
  var glow=glowSprite("rgba(55,224,200,.9)",3.2,0.55);
  glow.position.y=1.2; g.add(glow);
  g.traverse(function(o){ if (o.isMesh) o.castShadow=false; });
  decoys.push({group:g,x:x,z:z,y:y,hp:130+lv*70,life:8+lv*2,ring:ring,holo:holo,
    ownerId:ownerId||null});
  spawnParticles(sparkPS,x,y+1.1,z,34,0x37e0c8,3,0.6,-1);
}
export function callOrbital(){
  if (!playActive()) return;
  var lv=S.G.stats.orbitalLv;
  if (!lv){ showKillPop("No orbital yet — pick Orbital Strike on level up"); return; }
  if (S.G.orbitalCd>0){ showKillPop("Orbital recharging ("+Math.ceil(S.G.orbitalCd)+"s)"); return; }
  S.G.orbitalCd=Math.max(16,36-lv*4);
  camera.getWorldPosition(_origin);
  camera.getWorldDirection(_shootDir);
  if (NET.mode==="guest"){
    netSend({t:"orbital",origin:[_origin.x,_origin.y,_origin.z],
      dir:[_shootDir.x,_shootDir.y,_shootDir.z]});
    sfx.orbitalWarn(); showKillPop("Orbital strike inbound"); return;
  }
  var tx,tz;
  if (_shootDir.y<-0.06){
    var t=(S.player.pos.y-_origin.y)/_shootDir.y;
    t=clamp(t,4,75);
    tx=_origin.x+_shootDir.x*t; tz=_origin.z+_shootDir.z*t;
  } else {
    tx=S.player.pos.x+_shootDir.x*20; tz=S.player.pos.z+_shootDir.z*20;
  }
  tx=clamp(tx,-ARENA+2,ARENA-2); tz=clamp(tz,-ARENA+2,ARENA-2);
  orbitalAt(tx,tz,lv,NET.myId);
  sfx.orbitalWarn();
  showKillPop("Orbital strike inbound");
}
export function orbitalAt(tx,tz,lv,ownerId){
  var ty=groundHeightAt(tx,tz,S.player.pos.y+6);
  var ring=new THREE.Mesh(new THREE.TorusGeometry(3.4+lv*0.7,0.09,8,40),
    new THREE.MeshBasicMaterial({color:0xff5147,transparent:true,opacity:0.9,
      blending:THREE.AdditiveBlending,depthWrite:false}));
  ring.rotation.x=Math.PI/2; ring.position.set(tx,ty+0.15,tz);
  scene.add(ring);
  var beam=glowSprite("rgba(255,90,80,.95)",5,0.7);
  beam.position.set(tx,ty+2.2,tz); scene.add(beam);
  pendingStrikes.push({x:tx,z:tz,y:ty,t:0.95,lv:lv,ring:ring,beam:beam,beepT:0,
    ownerId:ownerId||null});
  if (NET.mode==="host") netFx({kind:"strike",x:tx,y:ty,z:tz,lv:lv});
}
export function updateCompanions(dt){
  S.G.decoyCd=Math.max(0,S.G.decoyCd-dt);
  S.G.orbitalCd=Math.max(0,S.G.orbitalCd-dt);
  S.G.overdriveT=Math.max(0,S.G.overdriveT-dt);
  if (NET.mode==="guest"){ netUpdateCompanionProxies(dt); return; }
  updateCompanionSet(dt);
  if (NET.mode==="host"){
    Object.keys(NET.players).forEach(function(id){
      var pl=NET.players[id];
      if (id===NET.myId||!pl.comp) return;
      netWithGuestCtx(pl,function(){ updateCompanionSet(dt); });
    });
  }
  updateWorldFx(dt);
}
export function updateCompanionSet(dt){
  var st=S.G.stats;
  var genBoost=S.G.generatorOn?1.5:1, genRate=S.G.generatorOn?1.35:1;
  /* turrets */
  S.turrets.forEach(function(t){
    t.scanT-=dt; t.fireT-=dt;
    t.firingT=Math.max(0,(t.firingT||0)-dt);
    t.flash.material.opacity=Math.max(0,t.flash.material.opacity-dt*9);
    if (t.barrels) t.barrels.forEach(function(b){
      b.position.z+=(0.58-b.position.z)*Math.min(1,dt*16);
    });
    t.head.position.z+=(0-t.head.position.z)*Math.min(1,dt*13);
    var range=34*st.turretRangeMul;
    if (t.scanT<=0){
      t.scanT=0.12;
      t.target=pickCompanionTarget(t.x,t.y+1.05,t.z,range,t.y,t.target);
    }
    if (t.target&&(t.target.dead||
        Math.hypot(t.target.pos.x-t.x,t.target.pos.z-t.z)>range+5)) t.target=null;
    /* a turret left far behind with nothing to shoot redeploys to you
       instead of sitting inert across the map */
    var pd=Math.hypot(S.player.pos.x-t.x,S.player.pos.z-t.z);
    if (!t.target&&pd>42){
      t.farT=(t.farT||0)+dt;
      if (t.farT>2.2){
        t.farT=0;
        var rside=rand(-1.6,1.6);
        var nx=S.player.pos.x-Math.sin(S.player.yaw)*2.0+Math.cos(S.player.yaw)*rside;
        var nz=S.player.pos.z-Math.cos(S.player.yaw)*2.0-Math.sin(S.player.yaw)*rside;
        deployTurretAt(t,nx,nz,groundHeightAt(nx,nz,S.player.pos.y));
        t.yaw=S.player.yaw+Math.PI;
        t.scanT=0; t.fireT=Math.min(t.fireT,0.2);
        sfx.decoy();
        if (!NET.currentOwner) showKillPop("Turret redeployed to you");
        pd=2;
      }
    } else t.farT=0;
    if (t.target){
      var dx=t.target.pos.x-t.x, dz=t.target.pos.z-t.z;
      var wantYaw=Math.atan2(dx,dz);
      var dy=((wantYaw-t.yaw+Math.PI*3)%(Math.PI*2))-Math.PI;
      t.yaw+=clamp(dy,-dt*11,dt*11);
      t.head.rotation.y=t.yaw;
      t.head.rotation.x=clamp(-Math.atan2((t.target.pos.y+1.25)-(t.y+0.98),
        Math.hypot(dx,dz)||1),-0.5,0.5);
      var mx0=t.x+Math.sin(t.yaw)*1.0, mz0=t.z+Math.cos(t.yaw)*1.0;
      aimLaser(t.laser,mx0,t.y+0.98,mz0,
        t.target.pos.x,t.target.pos.y+1.3,t.target.pos.z);
      if (t.lock){
        t.lock.position.set(t.target.pos.x,t.target.pos.y+1.85,t.target.pos.z);
        t.lock.visible=true;
      }
      var high=t.fireT<=0&&Math.abs(dy)<0.5?aimHeight(t.target,t.x,t.y+1.05,t.z):0;
      if (t.fireT<=0&&Math.abs(dy)<0.5&&!high) t.target=null;      /* it went behind a wall */
      if (high){
        t.fireT=1/(4.2*st.turretRateMul*genRate);
        t.firingT=0.4; companionShots++;
        t.barrelSide*=-1;
        var mx=t.x+Math.sin(t.yaw)*1.02+Math.cos(t.yaw)*(t.bore||0.15)*t.barrelSide;
        var mz=t.z+Math.cos(t.yaw)*1.02-Math.sin(t.yaw)*(t.bore||0.15)*t.barrelSide;
        var my=t.y+0.98;
        var pt=new THREE.Vector3(t.target.pos.x+rand(-0.14,0.14),
          t.target.pos.y+high+rand(-0.15,0.15),t.target.pos.z+rand(-0.14,0.14));
        var tc=turretTracerColor(st);
        fireTracer(new THREE.Vector3(mx,my,mz),pt.clone(),tc[0],
          {width:2.2,life:0.19,opacity:0.95});
        fireTracer(new THREE.Vector3(mx,my,mz),pt.clone(),0xffffff,
          {width:0.95,life:0.13,opacity:0.9});
        impactGlow(pt,tc[1],1.25);
        t.flash.material.opacity=1;
        t.flash.scale.setScalar(1.55);
        t.flash.position.x=(t.bore||0.15)*t.barrelSide;
        if (t.barrels) t.barrels[t.barrelSide>0?1:0].position.z=0.45;
        t.head.position.z=-0.055;
        spawnParticles(sparkPS,mx,my,mz,5,0xffb45e,2.2,0.16,-1);
        spawnParticles(sparkPS,mx,my-0.1,mz,2,0xffd75e,1.5,0.42,9);
        spawnParticles(sparkPS,pt.x,pt.y,pt.z,6,tc[0],2.6,0.28,4);
        sfx.turret(clamp(1.2-pd/60,0.3,1));
        var dmg=17*st.turretDmgMul*genBoost*(0.75+0.5*st.dmgMul)*(st.evoNetwork?1.45:1);
        if (NET.mode==="host") netFx({kind:"tracer",
          from:[mx,my,mz],to:[pt.x,pt.y,pt.z],color:tc[0],width:2.2});
        damageZombie(t.target,dmg,{point:pt,companion:true,source:"Turret",shield:shielded(t.target,{x:mx,y:my,z:mz},pt),
          dir:{x:Math.sin(t.yaw),z:Math.cos(t.yaw)},
          ownerId:NET.currentOwner||null});
        if (st.turretElem&&!t.target.dead)
          applyElementals(t.target,pt,dmg,{ownerId:NET.currentOwner||null});
      }
    } else {
      t.yaw+=dt*0.85; /* scanning sweep */
      t.head.rotation.y=t.yaw;
      t.head.rotation.x=lerp(t.head.rotation.x,0,dt*4);
      if (t.laser) t.laser.visible=false;
      if (t.lock) t.lock.visible=false;
    }
  });
  /* drones */
  S.drones.concat(S.medDrones).forEach(function(d,i){
    d.rotors.forEach(function(r){ r.rotation.z+=dt*42; });
    var slot=i*2.15+(d.med?1.05:0);
    var ang=S.perfNow*0.55+slot;
    var tx=S.player.pos.x+Math.cos(ang)*2.3;
    var tz=S.player.pos.z+Math.sin(ang)*2.3;
    var ty=S.player.pos.y+2.65+Math.sin(S.perfNow*2.3+d.seed)*0.16;
    var k=Math.min(1,dt*3.4);
    d.group.position.x+=(tx-d.group.position.x)*k;
    d.group.position.y+=(ty-d.group.position.y)*k;
    d.group.position.z+=(tz-d.group.position.z)*k;
    if (d.med){
      d.group.rotation.y=S.player.yaw+Math.PI;
      d.healT-=dt;
      if (d.healT<=0){
        d.healT=1;
        if (S.player.hp<S.player.maxhp&&!S.G.over&&!NET.downed){
          S.player.hp=Math.min(S.player.maxhp,S.player.hp+1.7*st.medCount);
          if (!NET.currentOwner) sfx.med();
          spawnParticles(sparkPS,S.player.pos.x,S.player.pos.y+1.3,S.player.pos.z,
            5,0x7ee63a,1.1,0.5,-1.6);
          if (!NET.currentOwner) updateHUD();
        }
      }
      return;
    }
    d.scanT-=dt; d.fireT-=dt; d.zapT-=dt;
    d.firingT=Math.max(0,(d.firingT||0)-dt);
    d.recoilT=Math.max(0,(d.recoilT||0)-dt*9);
    if (d.flash) d.flash.material.opacity=Math.max(0,d.flash.material.opacity-dt*10);
    var p=d.group.position;
    if (d.scanT<=0){
      d.scanT=0.12;
      d.target=pickCompanionTarget(p.x,p.y,p.z,30,S.player.pos.y,d.target);
    }
    if (d.target&&(d.target.dead||
        Math.hypot(d.target.pos.x-p.x,d.target.pos.z-p.z)>35)) d.target=null;
    if (d.target){
      var yaw=Math.atan2(d.target.pos.x-p.x,d.target.pos.z-p.z);
      d.group.rotation.y=yaw;
      d.group.rotation.x=-0.14-d.recoilT*0.16;
      p.x-=Math.sin(yaw)*d.recoilT*0.1;
      p.z-=Math.cos(yaw)*d.recoilT*0.1;
      var gx=p.x+Math.sin(yaw)*0.6, gz=p.z+Math.cos(yaw)*0.6, gy=p.y-0.12;
      aimLaser(d.laser,gx,gy,gz,d.target.pos.x,d.target.pos.y+1.3,d.target.pos.z);
      if (d.lock){
        d.lock.position.set(d.target.pos.x,d.target.pos.y+1.85,d.target.pos.z);
        d.lock.visible=true;
      }
      var dh=d.fireT<=0?aimHeight(d.target,p.x,p.y,p.z):0;
      if (d.fireT<=0&&!dh) d.target=null;
      if (dh){
        d.fireT=1/(3.4*st.droneRateMul);
        d.firingT=0.4; d.recoilT=1; companionShots++;
        var pt2=new THREE.Vector3(d.target.pos.x+rand(-0.15,0.15),
          d.target.pos.y+dh+rand(-0.15,0.15),d.target.pos.z+rand(-0.15,0.15));
        var dc=st.droneZap>0?0xbfe6ff:0x57d7ff;
        fireTracer(new THREE.Vector3(gx,gy,gz),pt2.clone(),dc,
          {width:1.9,life:0.18,opacity:0.95});
        fireTracer(new THREE.Vector3(gx,gy,gz),pt2.clone(),0xffffff,
          {width:0.85,life:0.12,opacity:0.9});
        impactGlow(pt2,st.droneZap>0?"rgba(191,230,255,.95)":"rgba(87,215,255,.95)",1.1);
        if (d.flash){ d.flash.material.opacity=1; d.flash.scale.setScalar(1.2); }
        spawnParticles(sparkPS,gx,gy,gz,4,0x9feaff,1.9,0.14,-1);
        spawnParticles(sparkPS,gx,gy-0.08,gz,2,0xffd75e,1.3,0.4,9);
        spawnParticles(sparkPS,pt2.x,pt2.y,pt2.z,5,dc,2.4,0.26,4);
        sfx.droneShot(1);
        if (NET.mode==="host") netFx({kind:"tracer",
          from:[gx,gy,gz],to:[pt2.x,pt2.y,pt2.z],color:dc,width:1.9});
        damageZombie(d.target,13*st.droneDmgMul*(0.75+0.5*st.dmgMul)*(st.evoNetwork?1.45:1),
          {point:pt2,companion:true,source:"Drone",shield:shielded(d.target,{x:gx,y:gy,z:gz},pt2),
           dir:{x:Math.sin(yaw),z:Math.cos(yaw)},
           ownerId:NET.currentOwner||null});
      }
      if (st.droneZap>0&&d.zapT<=0&&d.target&&!d.target.dead){
        d.zapT=Math.max(1.6,3.6-st.droneZap*0.6);
        var from=new THREE.Vector3(p.x,p.y,p.z);
        var cur=d.target, hitSet=[];
        sfx.zap();
        for (var zi=0;zi<2+st.droneZap&&cur;zi++){
          var to=new THREE.Vector3(cur.pos.x,cur.pos.y+1.4,cur.pos.z);
          fireArc(from.clone(),to.clone());
          cur.stunT=Math.max(cur.stunT,0.4);
          hitSet.push(cur);
          damageZombie(cur,(16+st.droneZap*13)*st.dmgMul,
            {point:to.clone(),storm:true,companion:true,source:"Drone",
             ownerId:NET.currentOwner||null});
          from=to;
          var nxt=null,nbd=100;
          S.G.zombies.forEach(function(o){
            if (o.dead||hitSet.indexOf(o)>=0) return;
            var d2=(o.pos.x-cur.pos.x)*(o.pos.x-cur.pos.x)+
                   (o.pos.z-cur.pos.z)*(o.pos.z-cur.pos.z);
            if (d2<nbd){ nbd=d2; nxt=o; }
          });
          cur=nxt;
        }
      }
    } else {
      d.group.rotation.y=S.player.yaw+Math.PI+Math.sin(S.perfNow*1.4+d.seed)*0.4;
      d.group.rotation.x=lerp(d.group.rotation.x,0,dt*5);
      if (d.laser) d.laser.visible=false;
      if (d.lock) d.lock.visible=false;
    }
  });
}
export function updateWorldFx(dt){
  /* decoys */
  decoys=decoys.filter(function(d){
    d.life-=dt;
    d.ring.rotation.z+=dt*2.4;
    d.ring.scale.setScalar(1+Math.sin(S.perfNow*5)*0.08);
    d.holo.opacity=0.42+Math.sin(S.perfNow*17)*0.1+(Math.random()<0.06?-0.22:0);
    if (Math.random()<dt*8)
      spawnParticles(sparkPS,d.x+rand(-0.4,0.4),d.y+rand(0.3,1.8),d.z+rand(-0.4,0.4),
        2,0x37e0c8,0.8,0.4,-1);
    if (d.life<=0||d.hp<=0){
      spawnParticles(sparkPS,d.x,d.y+1.1,d.z,30,0x37e0c8,3.2,0.55,2);
      scene.remove(d.group);
      return false;
    }
    return true;
  });
  /* orbital strikes */
  pendingStrikes=pendingStrikes.filter(function(stk){
    stk.t-=dt; stk.beepT-=dt;
    stk.ring.scale.setScalar(1+Math.sin(S.perfNow*16)*0.05);
    stk.beam.material.opacity=0.35+0.4*(1-stk.t/0.95);
    if (stk.beepT<=0){ stk.beepT=0.24; sfx.beep(stk.t<0.4); }
    if (stk.t>0) return true;
    scene.remove(stk.ring); scene.remove(stk.beam);
    var R=6.2+stk.lv*0.9;
    sfx.boom();
    if (NET.mode==="host") netFx({kind:"boom",x:stk.x,y:stk.y+1,z:stk.z,r:R});
    spawnParticles(sparkPS,stk.x,stk.y+1,stk.z,90,0xff9a3d,9,0.8,4,4);
    spawnParticles(sparkPS,stk.x,stk.y+1.4,stk.z,40,0xffd98a,6,0.5,2,3);
    spawnParticles(bloodPS,stk.x,stk.y+1.2,stk.z,36,0x2c2c2c,4,1.2,-1.2,2.5);
    var glow=glowSprite("rgba(255,140,50,1)",R*1.7,0.95);
    glow.position.set(stk.x,stk.y+1.4,stk.z); scene.add(glow);
    S.tempGlows.push({sprite:glow,t:0,life:0.4});
    flashLight.position.set(stk.x,stk.y+3,stk.z); flashLight.intensity=150;
    addDecal(stk.x,stk.z,R*0.62,stk.y);
    var c=new THREE.Vector3(stk.x,stk.y+0.9,stk.z);
    S.G.zombies.slice().forEach(function(z){
      if (z.dead) return;
      var d=Math.hypot(z.pos.x-stk.x,z.pos.z-stk.z);
      if (d<R&&Math.abs(z.pos.y-stk.y)<6)
        damageZombie(z,(300+stk.lv*70)*(1-d/R*0.55),
          {point:c.clone(),knock:9*(1-d/R),ownerId:stk.ownerId||null});
    });
    barrels.forEach(function(b){
      if (!b.dead&&Math.hypot(b.x-stk.x,b.z-stk.z)<R) explodeBarrel(b);
    });
    var pd=Math.hypot(S.player.pos.x-stk.x,S.player.pos.z-stk.z);
    netHurtAllInRadius(stk.x,stk.y,stk.z,R*0.55,26,1,stk.ownerId||NET.myId);
    if (!REDUCED) S.G.shake=Math.min(1,S.G.shake+clamp(1.15-pd/30,0.12,0.85));
    return false;
  });
  /* chained exploder detonations */
  pendingBooms=pendingBooms.filter(function(pb){
    pb.t-=dt;
    if (pb.t>0) return true;
    explodeZombie(pb.z,pb.ownerId);
    return false;
  });
  /* spitter projectiles */
  projectiles=projectiles.filter(function(pr){
    pr.t+=dt;
    pr.vy-=11*dt;
    var lx=pr.x, ly=pr.y, lz=pr.z;
    pr.x+=pr.vx*dt; pr.y+=pr.vy*dt; pr.z+=pr.vz*dt;
    /* acid splashes on the near side of a wall and goes no further */
    var walled=wallBetween(lx,ly,lz,pr.x,pr.y,pr.z);
    if (walled){ pr.x=lx; pr.y=ly; pr.z=lz; }
    pr.mesh.position.set(pr.x,pr.y,pr.z);
    if (Math.random()<dt*40)
      spawnParticles(bloodPS,pr.x,pr.y,pr.z,2,0x7ee63a,0.7,0.35,3);
    var pd=Math.hypot(S.player.pos.x-pr.x,S.player.pos.z-pr.z);
    var gy=groundHeightAt(pr.x,pr.z,pr.y);
    var hitP=netNearestPlayerDist(pr.x,pr.z,pr.y);
    if ((hitP.d<0.95&&Math.abs(pr.y-(hitP.y+1.1))<1.5)||walled||pr.y<=gy+0.08||pr.t>4){
      scene.remove(pr.mesh);
      spawnParticles(bloodPS,pr.x,Math.max(pr.y,gy+0.15),pr.z,22,0x7ee63a,3,0.55,6);
      sfx.acid();
      if (hitP.d<2.1&&Math.abs(hitP.y-gy)<2.5&&!(walled&&hitP.d>=0.95))
        netHurtPlayerById(hitP.id,hitP.d<0.95?16:9,pr.x,pr.z);
      S.acidPools.push({x:pr.x,z:pr.z,y:gy,r:1.9,t:0,life:3.6,dps:0,
        playerDps:11,tickT:0,mesh:makeAcidPoolMesh(pr.x,pr.z,gy)});
      return false;
    }
    return true;
  });
}
export function spitProjectile(z,target){
  var sx=z.pos.x, sy=z.pos.y+1.45, sz=z.pos.z;
  var tp=target||{x:S.player.pos.x,y:S.player.pos.y,z:S.player.pos.z,
    vx:S.player.vel.x,vz:S.player.vel.z};
  var tx=tp.x+(tp.vx||0)*0.55, tz=tp.z+(tp.vz||0)*0.55;
  var dx=tx-sx, dz=tz-sz, dist=Math.hypot(dx,dz)||1;
  var flight=clamp(dist/15,0.45,1.25);
  var mesh=new THREE.Mesh(sph(0.17,10),
    new THREE.MeshStandardMaterial({color:0x7ee63a,emissive:0x3d8a12,emissiveIntensity:2.2,roughness:0.3}));
  mesh.position.set(sx,sy,sz); scene.add(mesh);
  var glow=glowSprite("rgba(126,230,58,.9)",1.15,0.75);
  mesh.add(glow);
  projectiles.push({mesh:mesh,x:sx,y:sy,z:sz,
    vx:dx/flight,vz:dz/flight,
    vy:(((tp.y||0)+1.05)-sy)/flight+0.5*11*flight,t:0});
  sfx.spit();
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initEntitiesCompanions() {


/* ============================== companions ==============================
   Turrets (T redeploy), combat + med drones, hologram decoy (G),
   orbital strike (F). Their kills drop XP like player kills; their
   sounds ride the Guns/Elemental mixer channels, voice-capped. */
S.turrets = []; S.drones = []; S.medDrones = []; decoys = []; projectiles = [];
pendingStrikes = []; pendingBooms = [];
companionShots = 0; S.lastCompanionPop = 0;
}
