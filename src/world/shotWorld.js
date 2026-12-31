/* What a bullet really hits: every solid surface you can see, in one tree that answers in
   microseconds. Turrets, zombie eyesight and the laser sight ask the same question. */
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { S } from "../core/state.js";
import { obstacles } from "../render/renderer.js";
import { boxNormal, rayBox } from "../game/boxes.js";

var trees=new Map(), active=null;
var ray=new THREE.Ray(), inst=new THREE.Matrix4(), v=new THREE.Vector3();

function seeThrough(m){ return m.transparent||m.depthWrite===false||m.blending===THREE.AdditiveBlending; }
/* visit(geometry, matrix) for each solid mesh; copies of an instanced mesh come one by one */
function eachSolid(o,visit){
  if (o.userData.noShot||o.isSprite||o.isLight) return;
  if (o.isMesh&&!seeThrough(Array.isArray(o.material)?o.material[0]:o.material)){
    if (o.isInstancedMesh) for (var i=0;i<o.count;i++){ o.getMatrixAt(i,inst); visit(o.geometry,inst.premultiply(o.matrixWorld)); }
    else visit(o.geometry,o.matrixWorld);
  }
  o.children.forEach(function(c){ eachSolid(c,visit); });
}
function buildTree(roots){
  var size=0, n=0;
  roots.forEach(function(r){ r.updateMatrixWorld(true); eachSolid(r,function(g){ size+=g.index?g.index.count:g.attributes.position.count; }); });
  var pos=new Float32Array(size*3);
  roots.forEach(function(r){ eachSolid(r,function(g,m){
    var p=g.attributes.position, idx=g.index, c=idx?idx.count:p.count;
    for (var i=0;i<c;i++){ v.fromBufferAttribute(p,idx?idx.getX(i):i).applyMatrix4(m); pos[n++]=v.x; pos[n++]=v.y; pos[n++]=v.z; }
  }); });
  var geo=new THREE.BufferGeometry(); geo.setAttribute("position",new THREE.BufferAttribute(pos,3));
  return new MeshBVH(geo);
}
/* A match map's group, or nothing for the city. Built once each. */
export function useShotWorld(group){
  var key=group||"city";
  if (!trees.has(key)) trees.set(key,buildTree(group?[group]:S.cityObjects));
  return active=trees.get(key);
}
/* Something was added to a map after it was built. */
export function rebuildShotWorld(group){
  var old=trees.get(group); if (!old) return;
  trees.delete(group); var on=active, now=useShotWorld(group); if (on!==old) active=on; else active=now;
}
/* First solid surface along a ray: {t, nx, ny, nz, mover} or null. Doors and barricades move, so they stay boxes. */
export function solidRay(o,d,far,overSandbags){
  var best=null, reach=far===undefined?140:far;
  ray.origin.set(o.x,o.y,o.z); ray.direction.set(d.x,d.y,d.z);
  var hit=active&&active.raycastFirst(ray,THREE.DoubleSide,0.02,reach);
  if (hit){
    var n=hit.face.normal, s=n.x*d.x+n.y*d.y+n.z*d.z>0?-1:1;
    best={t:hit.distance,nx:n.x*s,ny:n.y*s,nz:n.z*s,mover:null}; reach=hit.distance;
  }
  for (var i=0;i<obstacles.length;i++){
    var b=obstacles[i];
    if (!b.mover||(overSandbags&&b.barricade)) continue;
    var t=rayBox(o,d,b);
    if (t>0.02&&t<reach){
      var bn=boxNormal(b,o.x+d.x*t,o.y+d.y*t,o.z+d.z*t);
      best={t:t,nx:bn[0],ny:bn[1],nz:bn[2],mover:b}; reach=t;
    }
  }
  return best;
}
/* Is there anything solid on the straight line between two points? Your own turrets fire over barricades. */
export function wallBetween(x0,y0,z0,x1,y1,z1,overSandbags){
  var dx=x1-x0, dy=y1-y0, dz=z1-z0, len=Math.hypot(dx,dy,dz);
  return len>1e-4&&!!solidRay({x:x0,y:y0,z:z0},{x:dx/len,y:dy/len,z:dz/len},len,overSandbags);
}
