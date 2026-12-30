/* The soldier and the terrorist: one skin over a skeleton of 21 joints, so elbows, knees, waist and ankles bend
   instead of sliding past each other. Both have the same joints, so motion.js moves either of them. Geometry and
   pictures are shared; each player only owns their joints. Files are made by tools/players/fighter.py. */
import * as THREE from "three";
import { bake } from "./bodies.js";
import { rawModel } from "./models.js";
import { forgetHit, warmHit } from "../combat/bodyHit.js";

export var SOLDIER="soldier", TERRORIST="terrorist";
/* light: how much to lift a dark picture. chest: how far the front of the vest is from the shoulders. until: who stands in while the file loads. */
var KINDS={soldier:{light:[2.15,1.9,1.55],chest:0.15,until:"soldier"},terrorist:{light:[1.65,1.58,1.52],chest:0.11,until:"enforcer"}};
export var FIGHTERS=Object.keys(KINDS);
var UP={pelvis:null,spine:"pelvis",chest:"spine",neck:"chest",head:"neck"};
["L","R"].forEach(function(s){ Object.assign(UP,{["clav"+s]:"chest",["arm"+s]:"clav"+s,["fore"+s]:"arm"+s,["hand"+s]:"fore"+s,
  ["thigh"+s]:"pelvis",["shin"+s]:"thigh"+s,["foot"+s]:"shin"+s,["toe"+s]:"foot"+s}); });
var NAMES=Object.keys(UP), kits={}, live=[], HIDDEN=30;

/* Joint places for the stand-in, who is made of loose pieces. */
var PLAIN={pelvis:[0,0.97,0],spine:[0,0.09,0],chest:[0,0.16,0],neck:[0,0.335,0],head:[0,0.075,0.02]};
[["L",1],["R",-1]].forEach(function(s){ Object.assign(PLAIN,{["clav"+s[0]]:[s[1]*0.05,0.27,0],["arm"+s[0]]:[s[1]*0.15,0.02,0],["fore"+s[0]]:[0,-0.28,0],["hand"+s[0]]:[0,-0.26,0],
  ["thigh"+s[0]]:[s[1]*0.1,-0.04,0],["shin"+s[0]]:[0,-0.42,0],["foot"+s[0]]:[0,-0.4,0],["toe"+s[0]]:[0,-0.1,0.12]}); });
/* which old joint each piece of the stand-in hung on (it called the +x side "R") and where that was */
var LOOSE={spine:["hips",[0,-0.08,0]],head:["headG",[0,0,0]],armL:["armRsh",[0,0,0]],foreL:["armRel",[0,0,0]],armR:["armLsh",[0,0,0]],foreR:["armLel",[0,0,0]],
  thighL:["legRhip",[0,0,0]],shinL:["legRknee",[0,0,0]],thighR:["legLhip",[0,0,0]],shinR:["legLknee",[0,0,0]]};

function lengths(k){
  k.arm=-k.at.foreL.y; k.fore=-k.at.handL.y; k.thigh=-k.at.shinL.y; k.shin=-k.at.footL.y;
  k.ankle=k.at.pelvis.y+k.at.thighL.y-k.thigh-k.shin; return k;
}
function standIn(id){
  var old=bake(KINDS[id].until), k={id:id,at:{},loose:{},chest:0.12,palm:0.085,band:{x:0,z:0,rx:0.07,rz:0.07}};
  NAMES.forEach(function(n){ k.at[n]=new THREE.Vector3().fromArray(PLAIN[n]); });
  Object.keys(LOOSE).forEach(function(n){ k.loose[n]={meshes:old[LOOSE[n][0]].meshes,at:LOOSE[n][1],scale:old[LOOSE[n][0]].scale}; });
  return lengths(k);
}
/* The flesh on each joint, for bullets: every triangle goes to the joints that carry a good part of it, so no gap opens at a bend. */
function flesh(geo,inverses){
  var p=geo.attributes.position, ji=geo.attributes.skinIndex, jw=geo.attributes.skinWeight, ix=geo.index, lists=NAMES.map(function(){ return []; }), out={}, v=new THREE.Vector3();
  for (var t=0;t<ix.count;t+=3){
    var sum={};
    for (var c=0;c<3;c++) for (var k=0;k<4;k++){ var w=jw.getComponent(ix.getX(t+c),k); if (w>0){ var j=ji.getComponent(ix.getX(t+c),k); sum[j]=(sum[j]||0)+w/3; } }
    var most=Math.max.apply(null,Object.values(sum));
    Object.keys(sum).forEach(function(j){ if (sum[j]===most||sum[j]>0.34) lists[j].push(t); });
  }
  lists.forEach(function(list,j){
    if (!list.length) return;
    var a=new Float32Array(list.length*9), n=0;
    list.forEach(function(t){ for (var c=0;c<3;c++){ v.fromBufferAttribute(p,ix.getX(t+c)).applyMatrix4(inverses[j]); a[n++]=v.x; a[n++]=v.y; a[n++]=v.z; } });
    out[NAMES[j]]=new THREE.BufferGeometry().setAttribute("position",new THREE.BufferAttribute(a,3));
  });
  return out;
}
/* The sleeve where the armband goes: its middle and how wide it is each way. */
function around(geo,y){
  var p=geo.attributes.position, xs=[], zs=[];
  for (var i=0;i<p.count;i++) if (Math.abs(p.getY(i)-y)<0.022){ xs.push(p.getX(i)); zs.push(p.getZ(i)); }
  function ends(v){ v.sort(function(a,b){ return a-b; }); return [v[Math.floor(v.length*0.02)],v[Math.floor(v.length*0.98)]]; }
  var x=ends(xs), z=ends(zs); return {x:(x[0]+x[1])/2,z:(z[0]+z[1])/2,rx:(x[1]-x[0])/2+0.003,rz:(z[1]-z[0])/2+0.003};
}
function fromFile(id){
  var root=rawModel(id), skin=null, own=KINDS[id]; if (!root) return null;
  root.traverse(function(o){ if (o.isSkinnedMesh) skin=o; });
  if (!skin) return null;
  var k={id:id,at:{},chest:own.chest,palm:0.085,geo:skin.geometry,mat:skin.material}, order=skin.skeleton.bones.map(function(b){ return b.name.split("_")[1]; });
  skin.skeleton.bones.forEach(function(b,i){ k.at[order[i]]=b.position.clone(); });
  if (order.join()!==NAMES.join()){ console.warn("Skeleton of",id,"does not match"); return null; }
  k.inverses=skin.skeleton.boneInverses; k.flesh=flesh(k.geo,k.inverses); k.band=around(k.flesh.armL,-0.15);
  k.mat.color.setRGB(own.light[0],own.light[1],own.light[2]); k.mat.emissive.setHex(0x5a5a60);      /* friends and enemies must still read at night */
  k.geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,0.9,0),1.5);
  return lengths(k);
}
function kit(id){ return kits[id]||(kits[id]=fromFile(id)||standIn(id)); }
export function warmFighters(){ FIGHTERS.forEach(kit); }

var unseen=null;
function wear(av,k){
  av.pieces.forEach(function(o){ o.parent.remove(o); if (o.skeleton) o.skeleton.dispose(); });
  av.pieces=[]; av.kit=k; av.skin=null;
  NAMES.forEach(function(n){ av.joints[n].position.copy(k.at[n]); });
  function hang(o,on){ on.add(o); av.pieces.push(o); return o; }
  if (k.geo){
    var s=av.skin=hang(new THREE.SkinnedMesh(k.geo,av.cloth||k.mat),av.group);
    s.boundingSphere=k.geo.boundingSphere; s.castShadow=!av.cloth; s.receiveShadow=!av.cloth;
    s.bind(new THREE.Skeleton(NAMES.map(function(n){ return av.joints[n]; }),k.inverses),new THREE.Matrix4());
    /* the renderer skips this on some frames when shadows are not redrawn, and the body would trail behind the gun */
    s.onBeforeRender=s.onBeforeShadow=function(){ s.skeleton.update(); };
    if (!unseen) unseen=new THREE.MeshBasicMaterial();
    if (!av.cloth) Object.keys(k.flesh).forEach(function(n){ hang(new THREE.Mesh(k.flesh[n],unseen),av.joints[n]).layers.set(HIDDEN); });      /* only bullets see these */
  } else Object.keys(k.loose).forEach(function(n){
    var p=k.loose[n];
    p.meshes.forEach(function(m){ var o=hang(new THREE.Mesh(m.geo,av.cloth||m.mat),av.joints[n]); o.position.fromArray(p.at); o.scale.setScalar(p.scale); o.castShadow=!av.cloth; o.receiveShadow=!av.cloth; });
  });
  av.bands.forEach(function(b,i){ var w=k.band; b.scale.set(w.rx/0.0635,0.8,w.rz/0.0635); b.position.set(i?-w.x:w.x,-0.15,w.z); });
}
var band=null;
/** A fighter to move about. `accent` colours the armbands. `cloth`: one material for all of him, for a hologram. */
export function makeFighter(id,accent,cloth){
  var j={}, root=new THREE.Group();
  NAMES.forEach(function(n){ j[n]=new THREE.Bone(); (UP[n]?j[UP[n]]:root).add(j[n]); });
  if (!band) band=new THREE.CylinderGeometry(0.066,0.0635,0.036,20);
  var bands=accent?["armL","armR"].map(function(n){ var b=new THREE.Mesh(band,accent); b.position.y=-0.15; j[n].add(b); return b; }):[];
  var gunG=new THREE.Group(); root.add(gunG);
  function arm(s){ return {clav:j["clav"+s],sh:j["arm"+s],el:j["fore"+s],hand:j["hand"+s]}; }
  function leg(s){ return {hip:j["thigh"+s],knee:j["shin"+s],foot:j["foot"+s],toe:j["toe"+s]}; }
  var av={character:id,fighter:true,group:root,hips:j.pelvis,spineG:j.spine,torsoG:j.chest,neckG:j.neck,headG:j.head,armL:arm("L"),armR:arm("R"),legL:leg("L"),legR:leg("R"),
    gunG:gunG,held:null,joints:j,pieces:[],bands:bands,cloth:cloth||null};
  wear(av,kit(id)); live.push(new WeakRef(av));
  return av;
}
/** The real model has arrived: everyone who wore the stand-in changes. */
export function dressFighter(id){
  var k=fromFile(id); if (!k) return;
  kits[id]=k; forgetHit("man:"+id);
  live=live.filter(function(r){ return r.deref(); });
  live.forEach(function(r){ var av=r.deref(); if (av.character===id){ wear(av,k); if (!av.cloth) warmHit("man:"+id,av,[av.gunG]); } });
}
export function dropFighter(av){ if (av.skin) av.skin.skeleton.dispose(); }
