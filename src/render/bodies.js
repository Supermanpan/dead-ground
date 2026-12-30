/* Turns the detailed characters and guns into something cheap enough for ten players at once:
   every part of a joint is welded into a few meshes, built once and shared by all who use it.
   The soldier and the terrorist have bodies of their own kind: see fighters.js and motion.js. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { buildCharacter } from "./characters.js";
import { gunModels } from "./guns.js";
import { loadModels, partsOf } from "./models.js";
import { dressHands } from "./reloadRig.js";
import { dressFighter, FIGHTERS, makeFighter } from "./fighters.js";
import { forgetHit, warmHit } from "../combat/bodyHit.js";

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
export function bake(id){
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

/* ---- the Blender bodies ---- */
/* Which joint each piece of a model hangs on, and where those joints stood when it was made. */
var PIECE={hips:"hips",torso:"hips",neck:"hips",extra:"hips",head:"headG",eyes:"headG",upperL:"armLsh",foreL:"armLel",upperR:"armRsh",foreR:"armRel",
  thighL:"legLhip",shinL:"legLknee",thighR:"legRhip",shinR:"legRknee",
  handL:"armLel",handR:"armRel",footL:"legLknee",footR:"legRknee"};
var MADE_AT={hips:[0,0.98,0],headG:[0,1.705,0],armLsh:[-0.205,1.5,0],armLel:[-0.205,1.22,0],armRsh:[0.205,1.5,0],armRel:[0.205,1.22,0],
  legLhip:[-0.095,0.93,0],legLknee:[-0.095,0.48,0],legRhip:[0.095,0.93,0],legRknee:[0.095,0.48,0]};
var live=[];
/* The model for one character has arrived: everyone already wearing the old body changes into it. */
function dress(id){
  var parts=partsOf(id), old=bake(id), lists={}, plan={}, mat=null;
  Object.keys(parts).forEach(function(k){
    var n=PIECE[k], o=parts[k], at=MADE_AT[n]; if (!n) return;
    o.updateWorldMatrix(true,false); mat=o.material;
    var g=o.geometry.clone(), m=new THREE.Matrix4().makeTranslation(-at[0],-at[1],-at[2]).multiply(o.matrixWorld);
    g.applyMatrix4(m); if (old[n].scale!==1) g.scale(1/old[n].scale,1/old[n].scale,1/old[n].scale);
    (lists[n]=lists[n]||[]).push(g);
  });
  mat.emissive.setHex(0x34343a);                             /* friends and enemies must still read at night */
  if (!Object.keys(old).every(function(n){ return lists[n]; })) return;          /* a piece is missing: keep the old one */
  Object.keys(old).forEach(function(n){
    plan[n]={at:old[n].at,scale:old[n].scale,parent:old[n].parent,meshes:[{geo:lists[n].length>1?mergeGeometries(lists[n]):lists[n][0],mat:mat}]};
  });
  plan.palm=0.31; plan.band=armWidth(plan.armLsh.meshes[0].geo)/0.0635;
  baked[id]=plan; forgetHit("man:"+id);
  live=live.filter(function(r){ return r.deref(); });
  live.forEach(function(r){ var av=r.deref(); if (av.character===id){ fill(av,plan); warmHit("man:"+id,av,[av.gunG]); } });
}
/* How thick the arm is where the band goes. */
function armWidth(g){
  var p=g.attributes.position, r=0;
  for (var i=0;i<p.count;i++) if (Math.abs(p.getY(i)+0.15)<0.03) r=Math.max(r,Math.hypot(p.getX(i),p.getZ(i)));
  return r+0.002;
}
export function dressBodies(){ return loadModels("players",function(name){ if (name.indexOf("fp")===0) dressHands(); else if (FIGHTERS.indexOf(name)>=0) dressFighter(name); else dress(name); }); }

function fill(av,plan){
  av.pieces.forEach(function(o){ o.parent.remove(o); });
  av.pieces=[];
  Object.keys(av.joints).forEach(function(n){
    var p=plan[n], arm=n.indexOf("arm")>=0;
    if (n!=="hips") av.joints[n].position.copy(p.at);          /* the hips bob, the rest keep their place */
    p.meshes.forEach(function(m){
      var o=new THREE.Mesh(m.geo,m.mat);
      o.receiveShadow=true; av.joints[n].add(o); av.pieces.push(o);
      /* one piece per joint is enough for the shadow */
      o.castShadow=!av.noShadow&&!arm&&p.meshes.every(function(x){ return x.geo.attributes.position.count<=m.geo.attributes.position.count; });
    });
  });
  av.armL.palm=av.armR.palm=plan.palm;
  av.bands.forEach(function(b){ b.scale.set(plan.band||1,1,plan.band||1); b.position.y=-0.15; });
}
/* A body to animate. `accent` colours the armbands. */
export function makeBody(id,accent){
  if (FIGHTERS.indexOf(id)>=0) return makeFighter(id,accent);
  var plan=bake(id), root=new THREE.Group(), g={};
  Object.keys(plan).forEach(function(n){
    var p=plan[n]; if (!p.at) return;
    var j=g[n]=new THREE.Group();
    j.position.copy(p.at); j.scale.setScalar(p.scale);
    (p.parent?g[p.parent]:root).add(j);
  });
  var bands=["armLsh","armRsh"].map(function(n){
    var b=new THREE.Mesh(bandGeo(),accent); b.position.y=-0.15; g[n].add(b); return b;
  });
  var gunG=new THREE.Group(); g.hips.add(gunG);
  var av={character:id,group:root,hips:g.hips,headG:g.headG,armL:{sh:g.armLsh,el:g.armLel},armR:{sh:g.armRsh,el:g.armRel},
    legL:{hip:g.legLhip,knee:g.legLknee},legR:{hip:g.legRhip,knee:g.legRknee},gunG:gunG,held:null,joints:g,pieces:[],bands:bands};
  fill(av,plan); live.push(new WeakRef(av));
  return av;
}
var band=null;
function bandGeo(){ return band||(band=new THREE.CylinderGeometry(0.0665,0.0635,0.036,18)); }

/* ---- the gun in their hands ---- */
/* A gun as a few merged meshes, muzzle towards +z. */
export function gunParts(i){
  if (guns[i]) return guns[i];
  var model=gunModels[i], src=(model.kinds?model.kinds.he:model.group).clone(true), list=[];
  src.visible=true; src.position.set(0,0,0); src.rotation.set(0,Math.PI,0); src.updateMatrixWorld(true);
  src.traverse(function(o){ if (o.userData.mag) o.visible=true; if (o.userData.extra) o.visible=false; });
  if (model.far) list=[new THREE.Mesh(model.far.geometry,model.far.material)], list[0].rotation.y=Math.PI, list[0].updateMatrixWorld(true);
  else src.traverseVisible(function(o){ if (o.isMesh) list.push(o); });
  var box=new THREE.Box3(); list.forEach(function(o){ box.expandByObject(o); });
  return guns[i]={meshes:weld(list,new THREE.Matrix4(),function(m){ return m; }),tip:box.max.z,butt:box.min.z};
}
/* The gun has a new look: build it afresh for the next hand that takes it. */
export function forgetGun(i){ delete guns[i]; }
export function holdGun(av,i){
  if (!gunModels[i]) return;
  if (av.held) av.gunG.remove(av.held);
  var p=gunParts(i);
  av.held=new THREE.Group();
  p.meshes.forEach(function(m){ av.held.add(new THREE.Mesh(m.geo,m.mat)); });
  av.gunG.add(av.held);
  av.parts=p;
  if (av.mag){ av.gunG.remove(av.mag); av.mag=null; }
  var mag=gunModels[i].anim&&gunModels[i].anim.mag, own1=mag&&mag.children.filter(function(c){ return c.isMesh; })[0];
  if (own1&&own1.geometry.userData.shared){                 /* the fresh magazine they put in */
    av.mag=new THREE.Mesh(own1.geometry,own1.material); av.mag.rotation.y=Math.PI; av.mag.visible=false; av.gunG.add(av.mag);
    av.mag.userData.seat=new V(-mag.userData.seat.x,mag.userData.seat.y,-mag.userData.seat.z);
  }
  var m=gunModels[i].muzzle; av.muzzle=[-m.x,m.y,-m.z];      /* turned about, like the gun */
}

/* ---- posing ---- */
var FORWARD=new V(0,0,1);
var basis=new THREE.Matrix4(), ax=new V(), ay=new V(), az=new V(), q=new THREE.Quaternion(), q2=new THREE.Quaternion();
var u=new V(), side=new V(), elbow=new V(), hand=new V();
function aim(out,dir,ref){
  ay.copy(dir).negate().normalize(); ax.crossVectors(ay,ref).normalize(); az.crossVectors(ax,ay);
  return out.setFromRotationMatrix(basis.makeBasis(ax,ay,az));
}
/* Bends an arm so its palm lands on a point given from the hips. */
export function reach(arm,to,hint,palm){
  var s=arm.sh.position, a=-arm.el.position.y, b=arm.palm||0.31;
  u.copy(to).sub(s); var l=Math.min(Math.max(u.length(),0.12),a+b-0.002); u.normalize();
  var c=(a*a+l*l-b*b)/(2*a*l);
  side.copy(hint).addScaledVector(u,-hint.dot(u)).normalize();
  elbow.copy(u).multiplyScalar(a*c).addScaledVector(side,a*Math.sqrt(Math.max(0,1-c*c)));
  hand.copy(u).multiplyScalar(l).sub(elbow);
  arm.sh.quaternion.copy(aim(q,elbow,FORWARD));
  arm.el.quaternion.copy(q.invert().multiply(aim(q2,hand,palm)));
}
