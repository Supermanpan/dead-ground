/* Guns lying on the ground, in every mode. The host decides who gets one; everybody draws them. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { scene } from "../render/renderer.js";
import { gunModels } from "../render/guns.js";
import { glowSprite } from "../render/textures.js";
import { solidRay } from "../world/shotWorld.js";

var shown={}, FLY=0.4, THROW=2.3;

/* Where a gun you let go of comes down: a short toss ahead, or against the wall in the way. */
export function tossSpot(){
  var p=S.player, eye=new THREE.Vector3(p.pos.x,p.pos.y+1.1,p.pos.z), dir=new THREE.Vector3(-Math.sin(p.yaw),0,-Math.cos(p.yaw));
  var wall=solidRay(eye,dir,THROW+0.3), far=wall?Math.max(0,wall.t-0.35):THROW;
  return {x:p.pos.x+dir.x*far,z:p.pos.z+dir.z*far};
}
/* A spot somebody asked for, if it is within a toss of them. */
export function fairSpot(at,x,z){
  x=Number(x); z=Number(z);
  return isFinite(x)&&isFinite(z)&&Math.hypot(x-at.x,z-at.z)<=THROW+1.5?{x:x,z:z}:{x:at.x,z:at.z};
}
export function drawDrops(list){
  var keep={};
  (list||[]).forEach(function(d){
    keep[d.id]=1;
    if (!shown[d.id]) shown[d.id]=lay(d);
    var s=shown[d.id], k=Math.min(1,(S.perfNow-s.t)/FLY);
    if (s.done) return;
    s.done=k>=1;
    if (d.o){                                    /* thrown: a short arc with half a turn in it */
      s.g.position.set(d.o[0]+(d.x-d.o[0])*k,d.o[1]+(d.y-d.o[1])*k*k+Math.sin(k*Math.PI)*0.25,d.o[2]+(d.z-d.o[2])*k);
      s.g.rotation.y=s.turn+(1-k)*3;
    }
  });
  Object.keys(shown).forEach(function(id){ if (!keep[id]){ scene.remove(shown[id].g); delete shown[id]; } });
}
function lay(d){
  var g=new THREE.Group(), gun=gunModels[d.gun].group.clone(true);
  gun.traverse(function(c){ if (c.isMesh){ c.visible=!c.userData.extra; c.frustumCulled=true; c.castShadow=true; } });
  gun.visible=true; gun.position.set(0,0.05,0); gun.rotation.set(0,0,Math.PI/2); gun.scale.setScalar(1.25);
  g.add(gun);
  var glow=glowSprite("rgba(255,215,120,.9)",0.9,0.3); glow.position.y=0.15; g.add(glow);
  g.position.set(d.x,d.y,d.z); g.rotation.y=d.id*2.4;
  scene.add(g);
  return {g:g,t:S.perfNow,turn:d.id*2.4,done:false};
}
