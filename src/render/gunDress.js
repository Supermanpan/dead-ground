/* Swaps the guns built in code for their Blender models as the files arrive. Only what is drawn changes:
   the groups, the hinge points of the magazine and the slide, the sights and the muzzle stay where they are,
   so aiming, recoil and reloads do not notice. A gun whose file is missing keeps its old look. */
import * as THREE from "three";
import { MATCH_GUNS } from "../game/arsenal";
import { forgetGun } from "./bodies.js";
import { akimboModel, dualModel, gunModels, gunShine, opticAt } from "./guns.js";
import { loadModels, partsOf } from "./models.js";
import { forgetMagazine } from "./reloadRig.js";
import { renderer } from "./renderer.js";
import ANCHORS from "./gunAnchors.json";
import { forgetPictures } from "./snapshots.js";

var IDS=["rifle","shotgun","pistol","smg","sniper","lmg","launcher","katana","knife","nade"], CORE=IDS.length;
IDS=IDS.concat(MATCH_GUNS.map(function(g){ return g.id; }));

/* Puts one new mesh in a group instead of the meshes that sit directly in it. */
function fill(group,mesh,y,z){
  if (!group||!mesh) return;
  group.children.filter(function(c){ return c.isMesh; }).forEach(function(c){ group.remove(c); });
  var m=new THREE.Mesh(mesh.geometry,mesh.material); m.position.set(0,y||0,z||0); group.add(m);
}
/* Looking down the sights runs the eye flat along the stock, where the lighting turns any surface into a mirror.
   Metal may do that; rubber, plastic and wood would only wash out to grey. The lamps by the camera are also very close to a held gun, so its paint is toned down. */
function dull(shader){
  shader.fragmentShader=shader.fragmentShader.replace("#include <lights_physical_fragment>","#include <lights_physical_fragment>\n material.specularF90=mix(0.12,1.0,metalnessFactor); material.roughness=max(material.roughness,0.5); material.diffuseColor*=0.5; material.diffuseContribution*=0.5;");
}
function dress(name){
  var parts=partsOf(name), id=name.slice(1), i=IDS.indexOf(id), early=i<CORE;       /* match guns go to the graphics card when first drawn */
  Object.keys(parts).forEach(function(k){
    var m=parts[k].material; m.envMap=gunShine; m.envMapIntensity=1.15; m.emissive.set(0); m.emissiveMap=null; m.onBeforeCompile=dull; m.customProgramCacheKey=function(){ return "gun"; }; m.needsUpdate=true;
    ["map","normalMap","roughnessMap"].forEach(function(t){ if (m[t]){ m[t].anisotropy=8; if (early) renderer.initTexture(m[t]); } });
  });
  if (id==="optic"){
    optic=parts; gunModels.forEach(function(g,n){ seatOptic(n); });
    return;
  }
  if (i<0) return;
  var gm=gunModels[i];
  if (gm.kinds) Object.keys(gm.kinds).forEach(function(k){ fill(gm.kinds[k],parts[k]); });
  else {
    if (parts.body&&ANCHORS[id]) refit(i,ANCHORS[id]);
    wear(gm.group,gm.anim,parts,id); gm.far=parts.far;            /* a light copy for other players' hands */
    if (id==="pistol") wear(akimboModel.group,akimboModel,parts,id);
    if (id==="dualies") wear(dualModel.group,dualModel,parts,id);
  }
  redo(i);
}
function redo(i){ forgetGun(i); forgetMagazine(i); forgetPictures(); }
/* The models were built from real measurements, so each brings its own muzzle, line of sight and hinge points.
   Written by tools/blender/bake.py into gunAnchors.json. */
var optic=null;
function seatOptic(i){ var g=gunModels[i]; if (optic&&g&&g.optic) fill(g.optic,optic.body,opticAt[i][0],opticAt[i][1]); }
function hinge(part,at){ part.position.fromArray(at); part.userData.seat=new THREE.Vector3().fromArray(at); }
function refit(i,a){
  var gm=gunModels[i], pairs=[gm.anim,gm===gunModels[IDS.indexOf("pistol")]?akimboModel:gm===gunModels[IDS.indexOf("dualies")]?dualModel:null];
  gm.muzzle.fromArray(a.muzzle); gm.ads.y=-a.sight;
  pairs.forEach(function(p){
    if (!p) return;
    if (p.mag) hinge(p.mag,a.seat||a.mag);
    if (p.action&&p.action!==p.mag) hinge(p.action,a.act||[0,0,0]);
  });
  if (opticAt[i]){ opticAt[i]=[a.top,a.dot]; seatOptic(i); }
}
function wear(group,anim,parts,id){
  fill(group,parts.body);
  if (anim){ fill(anim.mag,parts.mag); if (anim.action!==anim.mag) fill(anim.action,parts.action); }
}
export function dressGuns(){ return loadModels("guns",dress); }
