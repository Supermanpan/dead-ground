/* Red arcs round the crosshair that point at whoever is hurting you. They keep pointing
   there while you turn. */
import { S } from "../core/state.js";
import { $, clamp } from "../core/utils";

var LIFE=1.8, hits=[];

export function showDamageFrom(x,z){
  var hit=hits.filter(function(h){ return Math.hypot(h.x-x,h.z-z)<2.5; })[0];
  if (!hit){
    if (hits.length>=4) hits.shift().el.remove();
    hit={el:document.createElement("i")};
    $("dmgdir").appendChild(hit.el); hits.push(hit);
  }
  hit.x=x; hit.z=z; hit.t=LIFE;
  updateDamageDir(0);
}
export function clearDamageDir(){ hits.forEach(function(h){ h.el.remove(); }); hits=[]; }
export function updateDamageDir(dt){
  hits=hits.filter(function(h){
    h.t-=dt;
    if (h.t<=0){ h.el.remove(); return false; }
    var dx=h.x-S.player.pos.x, dz=h.z-S.player.pos.z;
    var turn=S.player.yaw+Math.PI-Math.atan2(dx,dz);     /* 0 = straight ahead, clockwise */
    h.el.style.transform="rotate("+turn+"rad)";
    h.el.style.opacity=clamp(h.t/0.7,0,1);
    return true;
  });
}
