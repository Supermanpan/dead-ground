import * as THREE from "three";
import { S } from "../core/state.js";
import { clamp, lerp, rand } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { glowSprite } from "../render/textures.js";
import { MAT, box, cyl, mesh, scene, sph } from "../render/renderer.js";
import { groundHeightAt } from "../world/zones.js";
import { WEAPONS } from "./state.js";
import { showKillPop, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { gainXP } from "./leveling.js";
import { NET } from "../net/common.js";
import { netUpdatePickupProxies } from "../net/sync.js";

export var orbPool;

export function spawnOrb(x,z,v,y){
  for (var i=0;i<orbPool.length;i++){
    var o=orbPool[i];
    if (!o.active){
      o.active=true; o.x=x; o.z=z; o.y=(y||0)+0.7; o.v=v; o.t=0;
      o.vx=rand(-1.4,1.4); o.vz=rand(-1.4,1.4);
      o.mesh.visible=true; o.glow.visible=true;
      return;
    }
  }
  gainXP(v);
}
export function updateOrbs(dt){
  orbPool.forEach(function(o){
    if (!o.active) return;
    o.t+=dt;
    var dx=S.player.pos.x-o.x, dz=S.player.pos.z-o.z;
    var d=Math.hypot(dx,dz);
    if (o.t>0.45||d<S.G.stats.magnet){
      var pull=clamp(16-d*0.8,5,16);
      o.x+=dx/(d||1)*pull*dt; o.z+=dz/(d||1)*pull*dt;
      o.y=lerp(o.y,S.player.pos.y+1.25,dt*6);
    } else {
      o.x+=o.vx*dt; o.z+=o.vz*dt; o.vx*=0.9; o.vz*=0.9;
      o.y=groundHeightAt(o.x,o.z,o.y)+0.6+Math.sin(S.perfNow*4+o.x)*0.1;
    }
    o.mesh.position.set(o.x,o.y,o.z);
    o.glow.position.set(o.x,o.y,o.z);
    if (d<1.05&&o.t>0.3){
      o.active=false; o.mesh.visible=false; o.glow.visible=false;
      gainXP(o.v); sfx.xp();
    }
  });
}
export function spawnPickup(x,z,kind,y){
  y=(y===undefined?groundHeightAt(x,z,S.player?S.player.pos.y:0):y);
  var g=new THREE.Group(); g.position.set(x,y+0.55,z); scene.add(g);
  if (kind==="medkit"){
    mesh(box(0.52,0.34,0.4),MAT.white,0,0,0,g);
    var red=new THREE.MeshStandardMaterial({color:0xc92e22,roughness:0.5});
    mesh(box(0.3,0.1,0.02),red,0,0,0.21,g).castShadow=false;
    mesh(box(0.1,0.26,0.02),red,0,0,0.21,g).castShadow=false;
    mesh(box(0.3,0.1,0.02),red,0,0,-0.21,g).castShadow=false;
    mesh(box(0.1,0.26,0.02),red,0,0,-0.21,g).castShadow=false;
  } else {
    mesh(box(0.56,0.3,0.38),new THREE.MeshStandardMaterial({color:0x4a5232,roughness:0.7,metalness:0.3}),0,0,0,g);
    mesh(box(0.58,0.08,0.4),MAT.woodDark,0,0.17,0,g);
    for (var i=0;i<3;i++){
      var sh=mesh(cyl(0.028,0.028,0.16,8),
        new THREE.MeshStandardMaterial({color:0xc9a83a,roughness:0.35,metalness:0.8}),
        -0.14+i*0.14,0.28,0,g);
    }
  }
  var glow=glowSprite(kind==="medkit"?"rgba(255,90,80,.85)":"rgba(255,200,90,.85)",1.7,0.6);
  glow.position.y=0.1; g.add(glow);
  S.G.pickups.push({group:g,kind:kind,x:x,z:z,y:y,t:0,netId:++NET.pickupSeq});
}
export function updatePickups(dt){
  if (NET.mode==="guest"){ netUpdatePickupProxies(dt); return; }
  S.G.pickups=S.G.pickups.filter(function(p){
    p.t+=dt;
    p.group.rotation.y+=dt*1.6;
    p.group.position.y=(p.y||0)+0.55+Math.sin(S.perfNow*3+p.x)*0.09;
    var d=Math.hypot(S.player.pos.x-p.x,S.player.pos.z-p.z);
    if (d<1.5&&Math.abs(S.player.pos.y-(p.y||0))<2.6){
      if (p.kind==="medkit"){
        if (S.player.hp>=S.player.maxhp&&p.t<20) return true;
        S.player.hp=Math.min(S.player.maxhp,S.player.hp+38);
        showKillPop("+38 health");
      } else {
        WEAPONS.forEach(function(w,i){
          if (S.G.unlocked[i]&&S.G.reserve[i]!==Infinity)
            S.G.reserve[i]+=Math.round(w.reserve*0.4);
        });
        showKillPop("Ammo picked up");
      }
      sfx.pickup(); updateHUD(); updateWeaponUI();
      scene.remove(p.group);
      return false;
    }
    if (p.t>45){ scene.remove(p.group); return false; }
    return true;
  });
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initGamePickups() {

/* ============================== orbs & pickups ============================== */
orbPool = [];
(function(){
  var geo=sph(0.11,10);
  var mat=new THREE.MeshStandardMaterial({color:0x9be33d,emissive:0x6ec81e,emissiveIntensity:2.4});
  for (var i=0;i<90;i++){
    var m=new THREE.Mesh(geo,mat); m.visible=false; scene.add(m);
    var glow=glowSprite("rgba(155,227,61,.9)",0.85,0.75);
    glow.visible=false; scene.add(glow);
    orbPool.push({mesh:m,glow:glow,active:false,x:0,z:0,y:0.6,vx:0,vz:0,v:1,t:0});
  }
})();
}
