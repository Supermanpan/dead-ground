/* The riot shield of the armored zombie, as drawn: it stops what hits it and nothing else. */
import * as THREE from "three";
import { rayBox } from "../game/boxes.js";

export var SHIELD={x:0,y:0.12,z:0.46,hw:0.35,hh:0.42,hd:0.04};    /* in the zombie's chest space */
var box={x:SHIELD.x,z:SHIELD.z,hw:SHIELD.hw,hd:SHIELD.hd,y0:SHIELD.y-SHIELD.hh,h:SHIELD.y+SHIELD.hh};
var inv=new THREE.Matrix4(), o=new THREE.Vector3(), d=new THREE.Vector3();

/* Distance along the ray to the shield, or -1 when it misses. dir must have length 1. */
export function shieldRay(z,origin,dir){
  if (z.type!=="armored") return -1;
  inv.copy(z.mesh.torsoG.matrixWorld).invert();
  o.set(origin.x,origin.y,origin.z).applyMatrix4(inv);
  d.set(origin.x+dir.x,origin.y+dir.y,origin.z+dir.z).applyMatrix4(inv).sub(o);
  return rayBox(o,d,box);
}
/* Does the shield cover this point from here? */
export function shielded(z,from,to){
  var dx=to.x-from.x, dy=to.y-from.y, dz=to.z-from.z, len=Math.hypot(dx,dy,dz)||1;
  var t=shieldRay(z,from,{x:dx/len,y:dy/len,z:dz/len});
  return t>0&&t<len+0.6;
}
