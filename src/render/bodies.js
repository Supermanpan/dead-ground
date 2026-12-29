/* Turns the detailed characters and guns into something cheap enough for ten players at once:
   every part of a joint is welded into a few meshes, built once and shared by all who use it.
   Also poses them, with both hands reaching for the gun. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { WEAPONS } from "../game/state.js";
import { matchGun } from "../game/arsenal";
import { buildCharacter } from "./characters.js";
import { gunModels } from "./guns.js";
import { loadModels, partsOf } from "./models.js";
import { dressHands } from "./reloadRig.js";
import { holdOf } from "./reloadMoves.js";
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

/* ---- the Blender bodies ---- */
/* Which joint each piece of a model hangs on, and where those joints stood when it was made. */
var PIECE={hips:"hips",torso:"hips",neck:"hips",extra:"hips",head:"headG",eyes:"headG",upperL:"armLsh",foreL:"armLel",upperR:"armRsh",foreR:"armRel",
  thighL:"legLhip",shinL:"legLknee",thighR:"legRhip",shinR:"legRknee",
  handL:"armLel",handR:"armRel",footL:"legLknee",footR:"legRknee"};
var MADE_AT={hips:[0,0.98,0],headG:[0,1.705,0],armLsh:[-0.205,1.5,0],armLel:[-0.205,1.22,0],armRsh:[0.205,1.5,0],armRel:[0.205,1.22,0],
  legLhip:[-0.095,0.93,0],legLknee:[-0.095,0.48,0],legRhip:[0.095,0.93,0],legRknee:[0.095,0.48,0]};
/* A model with joints of its own: where each sits from the joint above it, how far the grip is from the elbow, where the
   armband goes and how wide it is, and how much to lighten a dark picture. */
var BUILD={soldier:{palm:0.34,band:[-0.235,0.09],light:[2.15,1.9,1.55],headG:[0,0.622,0.005],armLsh:[-0.185,0.547,-0.026],armLel:[0,-0.278,0],armRsh:[0.185,0.547,-0.026],armRel:[0,-0.278,0],
  legLhip:[-0.112,-0.048,0],legLknee:[0,-0.402,0],legRhip:[0.112,-0.048,0],legRknee:[0,-0.402,0]}};
var live=[];
/* The model for one character has arrived: everyone already wearing the old body changes into it. */
function dress(id){
  var parts=partsOf(id), old=bake(id), lists={}, plan={}, mat=null, own=BUILD[id]||{};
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
    plan[n]={at:own[n]?new V().fromArray(own[n]):old[n].at,scale:old[n].scale,parent:old[n].parent,meshes:[{geo:lists[n].length>1?mergeGeometries(lists[n]):lists[n][0],mat:mat}]};
  });
  plan.palm=own.palm||0.31;
  plan.band=(own.band?own.band[1]:armWidth(plan.armLsh.meshes[0].geo))/0.0635; plan.bandAt=own.band?own.band[0]:-0.15;
  if (own.light) mat.color.setRGB(own.light[0],own.light[1],own.light[2]);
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
export function dressBodies(){ return loadModels("players",function(name){ if (name.indexOf("fp")!==0) dress(name); else dressHands(); }); }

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
  av.bands.forEach(function(b){ b.scale.set(plan.band||1,1,plan.band||1); b.position.y=plan.bandAt||-0.15; });
}
/* A body to animate. `accent` colours the armbands. */
export function makeBody(id,accent){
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
    legL:{hip:g.legLhip,knee:g.legLknee},legR:{hip:g.legRhip,knee:g.legRknee},gunG:gunG,held:null,hold:HOLDS.long,joints:g,pieces:[],bands:bands};
  fill(av,plan); live.push(new WeakRef(av));
  return av;
}
var band=null;
function bandGeo(){ return band||(band=new THREE.CylinderGeometry(0.0665,0.0635,0.036,18)); }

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
  src.traverse(function(o){ if (o.userData.mag) o.visible=true; if (o.userData.extra) o.visible=false; });
  if (model.far) list=[new THREE.Mesh(model.far.geometry,model.far.material)], list[0].rotation.y=Math.PI, list[0].updateMatrixWorld(true);
  else src.traverseVisible(function(o){ if (o.isMesh) list.push(o); });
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
  if (av.hold!==HOLDS.blade) av.hold=measuredHold(i,w.id,av.hold);
  if (av.mag){ av.gunG.remove(av.mag); av.mag=null; }
  var mag=gunModels[i].anim&&gunModels[i].anim.mag, own1=mag&&mag.children.filter(function(c){ return c.isMesh; })[0];
  if (own1&&own1.geometry.userData.shared){                 /* the fresh magazine they put in */
    av.mag=new THREE.Mesh(own1.geometry,own1.material); av.mag.rotation.y=Math.PI; av.mag.visible=false; av.gunG.add(av.mag);
    av.mag.userData.seat=new V(-mag.userData.seat.x,mag.userData.seat.y,-mag.userData.seat.z);
  }
  var m=gunModels[i].muzzle; av.muzzle=[-m.x,m.y,-m.z];      /* turned about, like the gun */
}

/* Each gun is held where your own hands hold it: the grip by the right, the fore-end or front grip by the left. */
var measured={};
function measuredHold(i,id,base){
  if (measured[i]) return measured[i];
  var h=holdOf(id,false), L=h[0], R=h[1];
  if (!L||!R||matchGun(id)&&matchGun(id).kind==="zeus") return base;
  var back=R.p[2]-0.075, long=base===HOLDS.long;
  return measured[i]={at:[base.at[0],base.at[1],base.at[2]+(long?Math.max(-0.02,back*0.8):0)],
    grip:[0,R.p[1]+0.015,-R.p[2]+0.035],fore:[long?-L.p[0]*0.5:-0.03,L.p[1]+(long?0.004:0),-L.p[2]-(long?0.02:0)]};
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
  var s=arm.sh.position, a=-arm.el.position.y, b=arm.palm||0.31;
  u.copy(to).sub(s); var l=Math.min(Math.max(u.length(),0.12),a+b-0.002); u.normalize();
  var c=(a*a+l*l-b*b)/(2*a*l);
  side.copy(hint).addScaledVector(u,-hint.dot(u)).normalize();
  elbow.copy(u).multiplyScalar(a*c).addScaledVector(side,a*Math.sqrt(Math.max(0,1-c*c)));
  hand.copy(u).multiplyScalar(l).sub(elbow);
  arm.sh.quaternion.copy(aim(q,elbow,FORWARD));
  arm.el.quaternion.copy(q.invert().multiply(aim(q2,hand,palm)));
}
/* The left hand of someone reloading: off the gun, to the magazine, down to the pouch, back with a full one, home. */
var POUCH=new V(-0.2,0.02,0.16), MAGZ=new V(), DOWN=new V(0,-0.075,0);
function ease(v){ v=Math.min(1,Math.max(0,v)); return v*v*(3-2*v); }
function loadingHand(av,h,k){
  var seat=av.mag?av.mag.userData.seat:u.set(0,-0.08,0.1);
  MAGZ.copy(seat).add(DOWN).applyMatrix4(av.gunG.matrix);
  if (k<0.18) t.lerp(MAGZ,ease(k/0.18));
  else if (k<0.42) t.copy(MAGZ).lerp(POUCH,ease((k-0.18)/0.24));
  else if (k<0.7) t.copy(POUCH).lerp(MAGZ,ease((k-0.42)/0.28));
  else if (k<0.8) t.copy(MAGZ);
  else { side.copy(t); t.copy(MAGZ).lerp(side,ease((k-0.8)/0.2)); }
  if (av.mag&&k>0.42&&k<0.72){                              /* carried in the hand until it is home */
    av.mag.visible=true; basis.copy(av.gunG.matrix).invert();
    av.mag.position.copy(t).applyMatrix4(basis).sub(DOWN);
  }
}
function hands(av,k){
  var h=av.hold;
  av.gunG.updateMatrix();
  reach(av.armR,(h.grip?t.fromArray(h.grip):t.copy(GRIP)).applyMatrix4(av.gunG.matrix),OUT_R,PALM_R);
  if (h.free) t.fromArray(h.free); else t.fromArray(h.fore).applyMatrix4(av.gunG.matrix);
  if (av.mag) av.mag.visible=false;
  if (k>=0&&!h.free) loadingHand(av,h,k);
  reach(av.armL,t,OUT_L,PALM_L);
}
/* Shouldered and pointing where they look. */
export function aimPose(av,pitch,k){
  var h=av.hold.at, r=k>=0?Math.sin(Math.min(1,k*1.05)*Math.PI):0; r=Math.min(1,r*1.8);
  av.gunG.position.set(h[0],h[1]+Math.sin(pitch)*0.2,h[2]-Math.abs(Math.sin(pitch))*0.08);
  if (r&&!av.hold.free){ av.gunG.position.y-=0.06*r; av.gunG.rotation.set(-pitch*(1-r*0.6)-0.22*r,0.12*r,0.42*r); }   /* tipped over to get at the magazine */
  else av.gunG.rotation.set(-pitch,0,0);
  hands(av,k===undefined?-1:k);
}
/* Held low across the body, for pictures. */
export function restPose(av){
  av.gunG.position.set(0.12,0.27,0.3); av.gunG.rotation.set(0.3,-0.7,0);
  hands(av,-1);
  av.legL.hip.rotation.set(-0.12,0.12,-0.07); av.legR.hip.rotation.set(0.1,-0.1,0.09);
  av.legL.knee.rotation.x=0.1; av.legR.knee.rotation.x=0.06;
}
