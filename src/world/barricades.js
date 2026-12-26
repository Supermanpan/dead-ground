import { keyName } from "../input/keybinds";
/* Barricades built from the shop. The host (or solo player) owns their health;
   co-op guests mirror them from snapshots. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { rand } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { MAT, addObstacle, obstacles, scene } from "../render/renderer.js";
import { bloodPS, spawnParticles } from "../render/particles.js";
import { groundHeightAt } from "./zones.js";
import { showKillPop } from "../ui/hud.js";
import { NET, netSend } from "../net/common.js";
import { addModel } from "../render/models.js";

export var barricades=[];
export var BARRICADE_MAX=14;
export var BARRICADE_HP=700;
var nextId=1, sandMat, geos=null;

function makeMesh(){
  var made=new THREE.Group();
  if (addModel("sandbags",made)) return made;
  if (!geos){
    sandMat=new THREE.MeshStandardMaterial({color:0x8d7c58,roughness:1});
    var bag=new THREE.CapsuleGeometry(0.17,0.34,3,10);
    bag.rotateZ(Math.PI/2); bag.scale(1,0.78,1.25);
    geos={bag:bag,plank:new THREE.BoxGeometry(2.2,0.14,0.07),post:new THREE.BoxGeometry(0.12,1.3,0.12)};
  }
  var g=new THREE.Group();
  function add(geo,mat,x,y,z){
    var m=new THREE.Mesh(geo,mat); m.position.set(x,y,z);
    m.castShadow=true; m.receiveShadow=true; g.add(m); return m;
  }
  for (var row=0;row<3;row++){
    var n=row%2?3:4;
    for (var i=0;i<n;i++){
      var b=add(geos.bag,sandMat,(i-(n-1)/2)*0.55,0.13+row*0.25,rand(-0.03,0.03));
      b.rotation.y=rand(-0.08,0.08);
    }
  }
  [-1,1].forEach(function(s){ add(geos.post,MAT.woodDark,s*1.02,0.65,0); });
  add(geos.plank,MAT.wood,0,0.92,0.08).rotation.z=rand(-0.05,0.05);
  add(geos.plank,MAT.wood,0,1.18,-0.08).rotation.z=rand(-0.06,0.06);
  return g;
}
/* rot 0: the wall runs along x. rot 1: along z. */
export function addBarricade(x,z,y,rot,id){
  var mesh=makeMesh();
  mesh.position.set(x,y,z);
  if (rot) mesh.rotation.y=Math.PI/2;
  scene.add(mesh);
  var o=addObstacle(x,z,rot?0.27:1.12,rot?1.12:0.27,y+1.28,y);
  o.barricade=o.mover=true;
  var b={id:id||nextId++,x:x,y:y,z:z,rot:rot,hp:BARRICADE_HP,mesh:mesh,obstacle:o};
  barricades.push(b);
  return b;
}
export function removeBarricade(b,broken){
  scene.remove(b.mesh);
  var i=obstacles.indexOf(b.obstacle); if (i>=0) obstacles.splice(i,1);
  i=barricades.indexOf(b); if (i>=0) barricades.splice(i,1);
  if (broken){
    spawnParticles(bloodPS,b.x,b.y+0.7,b.z,40,0x8d7c58,3.2,0.8,7);
    sfx.clank();
  }
}
export function clearBarricades(){
  barricades.slice().forEach(function(b){ removeBarricade(b,false); });
}
export function damageBarricade(b,dmg){
  b.hp-=dmg;
  b.mesh.rotation.x=rand(-0.04,0.04);
  spawnParticles(bloodPS,b.x+rand(-0.6,0.6),b.y+rand(0.4,1.1),b.z,4,0x8d7c58,1.6,0.4,6);
  if (b.hp<=0) removeBarricade(b,true);
}
/* The barricade within r of a point, if any. */
export function barricadeNear(x,z,y,r){
  for (var i=0;i<barricades.length;i++){
    var b=barricades[i], o=b.obstacle;
    if (Math.abs(b.y-y)<1.5&&Math.abs(x-o.x)<o.hw+r&&Math.abs(z-o.z)<o.hd+r) return b;
  }
  return null;
}
export function canPlace(x,z){
  if (barricades.length>=BARRICADE_MAX) return false;
  return !barricades.some(function(b){ return Math.hypot(b.x-x,b.z-z)<1.1; });
}
/* Place one from the local player's stock, two metres ahead. */
export function placeBarricade(){
  if (!S.G||S.G.over||NET.downed||NET.dead) return;
  if (S.G.barricadeStock<=0){ showKillPop("No barricades. Buy one with "+keyName("b")); return; }
  var sin=Math.sin(S.player.yaw), cos=Math.cos(S.player.yaw);
  var x=S.player.pos.x-sin*1.9, z=S.player.pos.z-cos*1.9;
  var rot=Math.abs(cos)>=Math.abs(sin)?0:1;
  if (!canPlace(x,z)){ showKillPop("Can't build there"); return; }
  S.G.barricadeStock--;
  if (NET.mode==="guest") netSend({t:"build",x:x,z:z,rot:rot});
  else addBarricade(x,z,groundHeightAt(x,z,S.player.pos.y),rot);
  sfx.clank();
}
/* Guest: make the local set match the host's [id,x,y,z,rot] list. */
export function syncBarricades(list){
  var seen={};
  list.forEach(function(a){
    seen[a[0]]=1;
    if (!barricades.some(function(b){ return b.id===a[0]; })) addBarricade(a[1],a[3],a[2],a[4],a[0]);
  });
  barricades.slice().forEach(function(b){ if (!seen[b.id]) removeBarricade(b,true); });
}
