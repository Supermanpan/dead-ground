/* Models made in Blender. Every zombie file holds the same 12 joints as the hand-built bodies, so the
   animation, the hitboxes and the headshots work on them unchanged. If a file cannot be loaded, whoever
   asked for it falls back to the shape built in code. */
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

var files=import.meta.glob("../assets/models/**/*.glb",{eager:true,query:"?url",import:"default"});
var models={}, loader=new GLTFLoader();

function nameOf(path){ return path.split("/").pop().replace(".glb",""); }
function prepare(root){
  root.traverse(function(o){
    if (!o.isMesh) return;
    o.geometry.userData.shared=true;
    o.material.userData.shared=true;
    if (!o.material.map) return;
    o.material.map.anisotropy=4;
    /* a touch of self-light, like the rest of the city, so the shadowed side still reads */
    o.material.emissive.set(0x1c1a1a); o.material.emissiveMap=o.material.map;
  });
  return root;
}
/** Loads everything in one folder ("zombies" or "props"). `done` is told about each model as it arrives. */
export function loadModels(folder,done){
  return Promise.all(Object.keys(files).filter(function(p){ return p.indexOf("/"+folder+"/")>=0; }).map(function(p){
    return loader.loadAsync(files[p]).then(function(g){
      models[nameOf(p)]=prepare(g.scene);
      if (done) done(nameOf(p));
    }).catch(function(e){ console.warn("Model not loaded:",nameOf(p),e); });
  }));
}
export function modelNames(){ return Object.keys(models); }
/** Adds a prop's model to a group. Returns false when there is none, so the caller can build its own. */
export function addModel(name,parent,scale,y){
  var src=models[name]; if (!src) return false;
  var c=src.clone(true);
  c.traverse(function(o){ if (o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });
  c.position.y=y||0; c.scale.setScalar(scale||1);
  parent.add(c);
  return true;
}
/** The meshes of a gun by part: body, mag, action (or the kinds of grenade). */
export function partsOf(name){
  var out={};
  models[name].traverse(function(o){ if (o.isMesh) out[o.name.split("_")[1]]=o; });
  return out;
}
/** One body: its joints by name, sharing geometry and pictures with every other body of its kind. */
export function cloneBody(type){
  var src=models[type]; if (!src) return null;
  var root=src.clone(true), joints={};
  root.traverse(function(o){ var n=o.name.split("_"); if (n[0]===type&&n[1]) joints[n[1]]=o; });
  return joints.hips&&joints.head?{root:root,joints:joints}:null;
}
