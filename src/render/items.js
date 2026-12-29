/* Things that lie, stand or fly in the world, made in Blender (tools/blender/items.py). Whoever needs one asks for it here
   and builds its own simple shape when the file has not arrived. */
import * as THREE from "three";
import { gunShine } from "./guns.js";
import { loadModels, partsOf } from "./models.js";

var waiting=[];
function shine(m){ if (m.envMap) return; m.envMap=gunShine; m.envMapIntensity=0.55; m.needsUpdate=true; }
export function loadItems(){
  return loadModels("items",function(name){
    var parts=partsOf(name);
    Object.keys(parts).forEach(function(k){ shine(parts[k].material); });
    waiting=waiting.filter(function(w){ if (w.name!==name) return true; w.then(); return false; });
  });
}
/** Runs once the model is there: at once if it already is. */
export function whenItem(name,then){ if (partsOf(name).body) then(); else waiting.push({name:name,then:then}); }
/** One part of an item added to a group, or null when there is no such model. Geometry and paint are shared. */
export function addItem(name,parent,o){
  o=o||{};
  var src=partsOf(name)[o.part||"body"]; if (!src) return null;
  var m=new THREE.Mesh(src.geometry,src.material);
  m.castShadow=!!o.shadow; m.receiveShadow=true;
  if (o.at) m.position.fromArray(o.at);
  if (o.turn) m.rotation.fromArray(o.turn);
  m.scale.setScalar(o.scale||1);
  parent.add(m); return m;
}
/* The grenades have the same bodies in the air as in the hand; only the paint reacts to the light of the world. */
var paint=null;
export function addGrenade(kind,parent,scale){
  var src=partsOf("gnade")[kind]; if (!src) return null;
  if (!paint){ var m=src.material; paint=new THREE.MeshStandardMaterial({map:m.map,normalMap:m.normalMap,roughnessMap:m.roughnessMap,metalnessMap:m.metalnessMap,metalness:m.metalness,roughness:m.roughness,
    envMap:gunShine,envMapIntensity:0.55,emissive:0x2a2828,emissiveMap:m.map}); paint.userData.shared=true; }
  var o=new THREE.Mesh(src.geometry,paint); o.scale.setScalar(scale||1); parent.add(o); return o;
}
