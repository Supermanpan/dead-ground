/* Coins dropped by zombies. Each player collects their own copy, so co-op
   players never race each other for them. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { clamp, lerp, rand } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { scene } from "../render/renderer.js";
import { addItem, whenItem } from "../render/items.js";
import { groundHeightAt } from "../world/zones.js";
import { updateHUD } from "../ui/hud.js";

var pool=[];

export function addCoins(n){
  if (!S.G) return;
  S.G.coins+=n;
  updateHUD();
}
export function dropCoins(x,z,value,y){
  var c=pool.find(function(o){ return !o.active; });
  if (!c){ addCoins(value); return; }
  c.active=true; c.value=value; c.t=0;
  c.x=x; c.z=z; c.y=(y||0)+1;
  c.vx=rand(-1.6,1.6); c.vz=rand(-1.6,1.6); c.vy=rand(2.5,4);
  c.mesh.scale.setScalar(clamp(0.85+value/80,0.85,1.8));
  c.mesh.visible=true;
}
function collect(c){
  c.active=false; c.mesh.visible=false;
  addCoins(c.value);
}
/* At the end of a wave, whatever is still on the ground is banked. */
export function bankCoins(){
  pool.forEach(function(c){ if (c.active) collect(c); });
}
export function clearCoins(){
  pool.forEach(function(c){ c.active=false; c.mesh.visible=false; });
}
export function updateCoins(dt){
  var got=false;
  pool.forEach(function(c){
    if (!c.active) return;
    c.t+=dt;
    var dx=S.player.pos.x-c.x, dz=S.player.pos.z-c.z, d=Math.hypot(dx,dz);
    if (c.t>0.4&&d<S.G.stats.magnet){
      var pull=clamp(18-d,8,18);
      c.x+=dx/(d||1)*pull*dt; c.z+=dz/(d||1)*pull*dt;
      c.y=lerp(c.y,S.player.pos.y+1.1,dt*8);
    } else {
      c.x+=c.vx*dt; c.z+=c.vz*dt;
      c.vy-=12*dt; c.y+=c.vy*dt;
      var floor=groundHeightAt(c.x,c.z,c.y)+0.22;
      if (c.y<floor){ c.y=floor; c.vy=Math.abs(c.vy)*0.35; c.vx*=0.6; c.vz*=0.6; }
    }
    c.mesh.position.set(c.x,c.y,c.z);
    c.mesh.rotation.y+=dt*4;
    if (d<0.9&&c.t>0.3){ collect(c); got=true; }
  });
  if (got) sfx.coin();
}

export function initGameCoins(){
  var geo=new THREE.CylinderGeometry(0.16,0.16,0.035,18);
  geo.rotateX(Math.PI/2);
  var mat=new THREE.MeshStandardMaterial({color:0xffc83d,metalness:0.9,roughness:0.28,
    emissive:0x6a4a00,emissiveIntensity:0.9});
  for (var i=0;i<160;i++){
    var m=new THREE.Mesh(geo,mat); m.visible=false; scene.add(m);
    pool.push({mesh:m,active:false,value:0,t:0,x:0,y:0,z:0,vx:0,vy:0,vz:0});
  }
  whenItem("coin",function(){                      /* the minted coin takes the place of the plain disc */
    var made=addItem("coin",new THREE.Group()), gold=made.material;
    gold.emissive.setHex(0x8a6a28);
    pool.forEach(function(c){ c.mesh.geometry=made.geometry; c.mesh.material=gold; });
    geo.dispose(); mat.dispose();
  });
}
