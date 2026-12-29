/* Models made in Blender. Every zombie file holds the same 12 joints as the hand-built bodies, so the
   animation, the hitboxes and the headshots work on them unchanged. If a file cannot be loaded, whoever
   asked for it falls back to the shape built in code. */
import * as THREE from "three";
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
var asked={};
export function loadModels(folder,done){
  if (asked[folder]&&!done) return asked[folder];
  var list=Object.keys(files).filter(function(p){ return p.indexOf("/"+folder+"/")>=0; });
  function load(p){
    return loader.loadAsync(files[p]).then(function(g){ return folder==="guns"?lighten(g.scene):g.scene; }).then(function(scene){
      models[nameOf(p)]=prepare(scene);
      if (done) done(nameOf(p));
    }).catch(function(e){ asked[folder]=null; console.warn("Model not loaded:",nameOf(p),e); });
  }
  if (folder!=="guns") return asked[folder]=Promise.all(list.map(load));
  /* the guns have very large pictures: a few at a time, so that they are never all unpacked at once */
  var first=["gpistol","gknife","gnade","grifle"]; list.sort(function(a,b){ var i=first.indexOf(nameOf(a)), j=first.indexOf(nameOf(b)); return (i<0?9:i)-(j<0?9:j); });   /* what everybody starts with */
  function next(){ var p=list.shift(); return p?load(p).then(next):null; }
  return asked[folder]=Promise.all([next(),next(),next(),next()]);
}
/* Every gun waits in memory with pictures of ordinary size; the one in your hands gets its full ones back (see gunDress.js). */
var MAPS=["map","normalMap","roughnessMap"], WAIT=1024;
function lighten(scene){
  var m=null, jobs=[]; scene.traverse(function(o){ if (o.isMesh) m=o.material; });
  if (!m||typeof createImageBitmap!=="function") return scene;
  MAPS.forEach(function(k){
    var t=m[k], big=t&&t.image; if (!big||big.width<=WAIT) return;
    jobs.push(createImageBitmap(big,{resizeWidth:WAIT,resizeHeight:WAIT,resizeQuality:"high",premultiplyAlpha:"none",colorSpaceConversion:"none"})
      .then(function(small){ t.image=small; t.userData.large=true; if (big.close) big.close(); }).catch(function(){}));
  });
  return Promise.all(jobs).then(function(){ return scene; });
}
/** The full-size pictures of a gun, read again from the file (which the browser has kept). */
export function fullPictures(name){
  var p=Object.keys(files).filter(function(f){ return nameOf(f)===name; })[0];
  return loader.loadAsync(files[p]).then(function(g){
    var m=null, out={}; g.scene.traverse(function(o){ if (o.isMesh){ m=o.material; o.geometry.dispose(); } });
    MAPS.forEach(function(k){ out[k]=m[k]; }); return out;
  });
}
/** A model as it was loaded, not a copy. */
export function rawModel(name){ return models[name]||null; }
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
var box=null;
/** Adds a prop stretched to exactly `w` by `h` by `d`, standing on `y`. `tint` recolours it. */
export function fitModel(name,parent,w,h,d,y,tint){
  if (!addModel(name,parent)) return false;
  var c=parent.children[parent.children.length-1], size=new THREE.Vector3(), mid=new THREE.Vector3();
  box=(box||new THREE.Box3()).setFromObject(models[name]); box.getSize(size); box.getCenter(mid);
  c.scale.set(w/size.x,h/size.y,d/size.z);
  c.position.set(-mid.x*c.scale.x,(y||0)-box.min.y*c.scale.y,-mid.z*c.scale.z);
  if (tint!==undefined) c.traverse(function(o){ if (o.isMesh) o.material=recolour(o.material,tint); });
  return true;
}
var coats=new Map();
function recolour(m,tint){
  var k=m.uuid+tint; if (coats.has(k)) return coats.get(k);
  var c=m.clone(); c.color.setHex(tint); c.userData.shared=true; coats.set(k,c); return c;
}
/** The meshes of a gun by part: body, mag, action (or the kinds of grenade). */
export function partsOf(name){
  var out={};
  if (!models[name]) return out;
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
