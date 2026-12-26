/* Turns the detailed characters and guns into something cheap enough for ten players at once:
   every part of a joint is welded into a few meshes, built once and shared by all who use it.
   Also poses them, with both hands reaching for the gun. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { WEAPONS } from "../game/state.js";
import { matchGun } from "../game/arsenal";
import { buildCharacter } from "./characters.js";
import { gunModels } from "./guns.js";

var V=THREE.Vector3;
var plain=null, shiny=null, baked={}, guns={};

/* Parts without a picture on them share two materials; their colour moves into the vertices. */
function shared(m){
  if (m.map) return m;
  if (!plain){
    plain=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.8});
    shiny=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.28,metalness:0.55});
  }
  return m.roughness<0.45?shiny:plain;
}
function weld(meshes,toLocal,pick){
  var groups=new Map();
  meshes.forEach(function(o){
    var m=pick(o.material), geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toLocal,o.matrixWorld));
    Object.keys(geo.attributes).forEach(function(a){ if (a!=="position"&&a!=="normal"&&!(a==="uv"&&m.map)) geo.deleteAttribute(a); });
    if (m.vertexColors){
      var n=geo.attributes.position.count, c=new Float32Array(n*3), k=o.material.color;
      for (var i=0;i<n;i++){ c[i*3]=k.r; c[i*3+1]=k.g; c[i*3+2]=k.b; }
      geo.setAttribute("color",new THREE.BufferAttribute(c,3));
    }
    if (!groups.has(m)) groups.set(m,[]);
    groups.get(m).push(geo);
  });
  var out=[];
  groups.forEach(function(list,m){ out.push({geo:mergeGeometries(list),mat:m}); });
  return out;
}

/* Welds everything solid already in a group that never moves. Glowing parts and lights stay as they are. */
export function weldStatic(g){
  var list=[];
  g.updateMatrixWorld(true);
  g.traverse(function(o){ if (o.isMesh&&!(o.material.emissiveIntensity>1)&&!o.material.transparent) list.push(o); });
  var parts=weld(list,new THREE.Matrix4().copy(g.matrixWorld).invert(),shared);
  list.forEach(function(o){ o.parent.remove(o); });
  parts.forEach(function(p){ var m=new THREE.Mesh(p.geo,p.mat); m.receiveShadow=true; m.castShadow=p.mat===plain; g.add(m); });
}

/* ---- characters ---- */
function joints(c){
  return {hips:c.hips,headG:c.headG,armLsh:c.armL.sh,armLel:c.armL.el,armRsh:c.armR.sh,armRel:c.armR.el,
    legLhip:c.legL.hip,legLknee:c.legL.knee,legRhip:c.legR.hip,legRknee:c.legR.knee};
}
function bake(id){
  if (baked[id]) return baked[id];
  var c=buildCharacter(id), js=joints(c), names=new Map(), parts={}, out={};
  Object.keys(js).forEach(function(n){ names.set(js[n],n); parts[n]=[]; });
  c.group.updateMatrixWorld(true);
  c.group.traverse(function(o){
    if (!o.isMesh) return;
    var p=o; while (p&&!names.has(p)) p=p.parent;
    parts[names.get(p)].push(o);
  });
  Object.keys(js).forEach(function(n){
    var j=js[n], up=j.parent;
    out[n]={at:j.position.clone(),scale:j.scale.x,parent:names.get(up)||null,
      meshes:weld(parts[n],new THREE.Matrix4().copy(j.matrixWorld).invert(),shared)};
  });
  var seen=new Set();
  c.group.traverse(function(o){ if (o.isMesh&&!seen.has(o.geometry)){ seen.add(o.geometry); o.geometry.dispose(); } });
  return baked[id]=out;
}
export function warmBodies(ids){ ids.forEach(bake); }
/* A body to animate. `accent` colours the armbands. */
export function makeBody(id,accent){
  var plan=bake(id), root=new THREE.Group(), g={};
  Object.keys(plan).forEach(function(n){
    var p=plan[n], j=g[n]=new THREE.Group();
    j.position.copy(p.at); j.scale.setScalar(p.scale);
    (p.parent?g[p.parent]:root).add(j);
    p.meshes.forEach(function(m){
      var o=new THREE.Mesh(m.geo,m.mat);
      o.receiveShadow=true; j.add(o);
      /* one piece per joint is enough for the shadow */
      o.castShadow=n.indexOf("arm")<0&&p.meshes.every(function(x){ return x.geo.attributes.position.count<=m.geo.attributes.position.count; });
    });
  });
  ["armLsh","armRsh"].forEach(function(n){
    var band=new THREE.Mesh(bandGeo(),accent); band.position.y=-0.15; g[n].add(band);
  });
  var gunG=new THREE.Group(); g.hips.add(gunG);
  return {character:id,group:root,hips:g.hips,headG:g.headG,armL:{sh:g.armLsh,el:g.armLel},armR:{sh:g.armRsh,el:g.armRel},
    legL:{hip:g.legLhip,knee:g.legLknee},legR:{hip:g.legRhip,knee:g.legRknee},gunG:gunG,held:null,hold:HOLDS.long};
}
var band=null;
function bandGeo(){ return band||(band=new THREE.CylinderGeometry(0.0665,0.0635,0.05,18)); }

/* ---- the gun in their hands ---- */
/* Where the grip sits from the hips, and where the other hand goes on the gun. */
var HOLDS={
  long:{at:[0.09,0.42,0.3],fore:[0,-0.05,0.3]},
  pistol:{at:[0.05,0.47,0.42],fore:[-0.03,-0.08,-0.02]},
  blade:{at:[0.2,0.36,0.36],free:[-0.14,0.36,0.3]}
};
/* A gun as a few merged meshes, muzzle towards +z. */
export function gunParts(i){
  if (guns[i]) return guns[i];
  var model=gunModels[i], src=(model.kinds?model.kinds.he:model.group).clone(true), list=[];
  src.visible=true; src.position.set(0,0,0); src.rotation.set(0,Math.PI,0); src.updateMatrixWorld(true);
  src.traverseVisible(function(o){ if (o.isMesh) list.push(o); });
  var box=new THREE.Box3(); list.forEach(function(o){ box.expandByObject(o); });
  return guns[i]={meshes:weld(list,new THREE.Matrix4(),function(m){ return m; }),tip:box.max.z};
}
/* The gun has a new look: build it afresh for the next hand that takes it. */
export function forgetGun(i){ delete guns[i]; }
export function holdGun(av,i){
  if (!gunModels[i]) return;
  if (av.held) av.gunG.remove(av.held);
  var p=gunParts(i), w=WEAPONS[i], own=matchGun(w.id), one=w.gear||w.melee;
  av.held=new THREE.Group();
  p.meshes.forEach(function(m){ av.held.add(new THREE.Mesh(m.geo,m.mat)); });
  av.gunG.add(av.held);
  av.hold=one?HOLDS.blade:w.id==="pistol"||(own&&(own.kind==="pistol"||own.kind==="zeus"))?HOLDS.pistol:HOLDS.long;
  av.tip=p.tip;
}

/* ---- posing ---- */
var GRIP=new V(0,-0.06,-0.04), FORWARD=new V(0,0,1), OUT_R=new V(0.6,-1,-0.4), OUT_L=new V(-0.7,-1,0), PALM_R=new V(-0.6,0.2,0.6), PALM_L=new V(0.3,1,0);
var basis=new THREE.Matrix4(), ax=new V(), ay=new V(), az=new V(), q=new THREE.Quaternion(), q2=new THREE.Quaternion();
var u=new V(), side=new V(), elbow=new V(), hand=new V(), t=new V();
function aim(out,dir,ref){
  ay.copy(dir).negate().normalize(); ax.crossVectors(ay,ref).normalize(); az.crossVectors(ax,ay);
  return out.setFromRotationMatrix(basis.makeBasis(ax,ay,az));
}
/* Bends an arm so its palm lands on a point given from the hips. */
export function reach(arm,to,hint,palm){
  var s=arm.sh.position, a=0.28, b=0.31;
  u.copy(to).sub(s); var l=Math.min(Math.max(u.length(),0.12),0.588); u.normalize();
  var c=(a*a+l*l-b*b)/(2*a*l);
  side.copy(hint).addScaledVector(u,-hint.dot(u)).normalize();
  elbow.copy(u).multiplyScalar(a*c).addScaledVector(side,a*Math.sqrt(Math.max(0,1-c*c)));
  hand.copy(u).multiplyScalar(l).sub(elbow);
  arm.sh.quaternion.copy(aim(q,elbow,FORWARD));
  arm.el.quaternion.copy(q.invert().multiply(aim(q2,hand,palm)));
}
function hands(av){
  var h=av.hold;
  av.gunG.updateMatrix();
  reach(av.armR,t.copy(GRIP).applyMatrix4(av.gunG.matrix),OUT_R,PALM_R);
  if (h.free) t.fromArray(h.free); else t.fromArray(h.fore).applyMatrix4(av.gunG.matrix);
  reach(av.armL,t,OUT_L,PALM_L);
}
/* Shouldered and pointing where they look. */
export function aimPose(av,pitch){
  var h=av.hold.at;
  av.gunG.position.set(h[0],h[1]+Math.sin(pitch)*0.2,h[2]-Math.abs(Math.sin(pitch))*0.08);
  av.gunG.rotation.set(-pitch,0,0);
  hands(av);
}
/* Held low across the body, for pictures. */
export function restPose(av){
  av.gunG.position.set(0.12,0.27,0.3); av.gunG.rotation.set(0.3,-0.7,0);
  hands(av);
  av.legL.hip.rotation.set(-0.12,0.12,-0.07); av.legR.hip.rotation.set(0.1,-0.1,0.09);
  av.legL.knee.rotation.x=0.1; av.legR.knee.rotation.x=0.06;
}
