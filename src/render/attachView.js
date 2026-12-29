/* The attachments you bought, seen on the gun in your hands. Where each one goes was measured from the gun's own shape
   (tools/blender/spots.py); what they do is in game/attachments.ts. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { has } from "../game/attachments";
import { dualModel, gunModels, akimboModel } from "./guns.js";
import { partsOf } from "./models.js";
import { forgetMagazine } from "./reloadRig.js";
import SPOTS from "./gunSpots.json";

var masks={}, worn=new Map(), KINDS=["comp","barrel","laser","grip","extmag","quick"], REACH=0.096;
function build(gm,id,second){
  var P=partsOf("gattach"), s=SPOTS[id]; if (!P.comp||!s) return null;
  var o={}, m=gm.muzzle, group=second?second.group:gm.group, mag=second?second.mag:gm.anim&&gm.anim.mag;
  function put(k,parent,x,y,z){ var a=new THREE.Mesh(P[k].geometry,P[k].material); a.position.set(x,y,z); a.userData.extra=true; a.visible=false; parent.add(a); o[k]=a; return a; }
  var k=Math.min(1.5,Math.max(0.75,s.end/0.0128));
  put("comp",group,0,m.y,m.z).scale.set(k,k,1); put("barrel",group,0,m.y,m.z).scale.set(k,k,1);
  put("laser",group,s.side[0]-0.002,s.side[1],s.side[2]);
  if (s.under) put("grip",group,0,s.under[0],s.under[1]);
  if (s.back) put("quick",group,s.back[0]-0.001,s.back[1],s.back[2]);
  if (s.mag&&mag){ var e=put("extmag",mag,0,s.mag[0],s.mag[1]); e.scale.set((s.mag[2]+0.004)/0.066,0.8,(s.mag[3]+0.003)/0.07); e.rotation.x=s.mag[4]; }
  return o;
}
function show(key,gm,id,mask,second){
  var o=worn.get(key);
  if (!o){ if (!mask) return; o=build(gm,id,second); if (!o) return; worn.set(key,o); }
  KINDS.forEach(function(k){ if (o[k]) o[k].visible=has(mask,k); });
  if (o.comp) o.comp.position.z=gm.muzzle.z-(has(mask,"barrel")?REACH:0);      /* at the end of the long barrel */
}
/** Once a frame, for the gun in hand and its twin. */
export function showAttachments(w,i,twin){
  var gm=gunModels[i], mask=S.G.stats["att"+i]||0;
  if (!SPOTS[w.id]) return;
  show(gm,gm,w.id,mask,null);
  if (masks[i]!==mask){ masks[i]=mask; forgetMagazine(i); }      /* the spare magazines get the longer foot too */
  if (twin) show(twin,gm,w.id,mask,twin===akimboModel?akimboModel:dualModel);
}
/** The gun got a new shape: what hung on it is hung on again. */
export function forgetAttachments(){ worn.forEach(function(o){ Object.keys(o).forEach(function(k){ if (o[k].parent) o[k].parent.remove(o[k]); }); }); worn.clear(); }
