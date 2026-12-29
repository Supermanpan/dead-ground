/* Planting and defusing, as your own eyes see it: the charge in the left hand while a finger of the right types the code;
   and on the other side, pliers snipping the wires if you brought a kit, or bare fingers on the keys if not. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { NET } from "../net/common.js";
import { viewmodel } from "./guns.js";
import { addItem } from "./items.js";
import { hideHands, workHands } from "./reloadRig.js";

var bomb=null, tool=null, up=0, t=0, job="";
/* one spot per key of the pad, in the bomb's own space: columns go right, rows come towards you */
function key(n){ var i=n?Math.floor((n-1)/3):3, j=n?(n-1)%3:1; return [-0.033+j*0.034+i*0.0016,0.052,-0.004+i*0.031]; }
var POINT={f:[-0.18,-0.62,-0.76],n:[-0.1,-0.8,0.58],c:0.34,th:0.8}, TIP=[0.018,0.092,0.074];   /* from the fingertip back to the palm */
function press(at,n,lift){ var k=key(n); return Object.assign({t:at,p:[k[0]+TIP[0],k[1]+TIP[1]+lift,k[2]+TIP[2]]},POINT); }
function typing(code,from,step){
  var keys=[];
  code.forEach(function(n,i){ var a=from+i*step; keys.push(press(a-step*0.38,n,0.028),press(a,n,0),press(a+step*0.14,n,0.002)); });
  return keys;
}
var LEFT=[{t:0,p:[-0.155,-0.03,0.05],f:[0.55,-0.15,-0.82],n:[0.75,0.62,0.05],c:0.45,th:0.2}];
var CODE=[7,3,5,5,6,0,8], PLANT=typing(CODE,0.55,0.34);
var SEARCH=typing([1,4,7,0,9,6,3,2,5,8],0.6,0.48);
/* pliers: from wire to wire, a squeeze at each */
var WIRES=[[-0.02,0.05,-0.13],[0.095,0.062,-0.1],[0.12,0.05,-0.02],[0.06,0.045,0.03],[-0.1,0.05,-0.06]], SNIP=[];
WIRES.forEach(function(w,i){
  [[0,0.035],[0.45,0.004],[0.62,0],[0.8,0.012]].forEach(function(k){
    SNIP.push({t:0.3+i*0.95+k[0],p:[w[0]+0.075,w[1]+0.092+k[1],w[2]+0.125],f:[-0.36,-0.42,-0.83],n:[-0.82,-0.45,0.35],c:k[0]===0.62?0.95:0.74,th:0.85});
  });
});
function build(){
  if (bomb) return true;
  var g=new THREE.Group(); if (!addItem("c4",g)) return false;
  bomb=g; g.scale.setScalar(0.82); g.visible=false; viewmodel.add(g);
  tool=new THREE.Group(); addItem("pliers",tool,{turn:[0,Math.PI,0]}); tool.visible=false; viewmodel.add(tool);
  [bomb,tool].forEach(function(o){ o.traverse(function(m){ if (!m.isMesh) return; m.castShadow=m.receiveShadow=false;
    m.material=m.material.clone(); m.material.color.setScalar(0.5); m.material.emissive.set(0); }); });       /* the lamps by the camera are very close */
  return true;
}
/** Call once a frame after the gun has been posed. True while the hands are busy with the bomb. */
export function bombWork(shown,dt){
  var d=S.ffa&&S.ffa.df, id=NET.myId||"p0", mine=!!d&&d.who===id&&shown&&!NET.dead;
  if (mine){ var now=d.phase==="planted"?(d.kit[id]?"cut":"type"):"plant"; if (now!==job||up<=0) t=0; job=now; }
  up=Math.max(0,Math.min(1,up+(mine?dt/0.22:-dt/0.18)));
  if (!up||!build()){ if (bomb) bomb.visible=tool.visible=false; return false; }
  t+=dt;
  var k=up*up*(3-2*up), sway=Math.sin(S.perfNow*1.7)*0.003;
  bomb.visible=true;
  bomb.position.set(0.015,-0.165-(1-k)*0.35+sway,-0.47); bomb.rotation.set(0.86+Math.sin(S.perfNow*1.1)*0.01,0.06,0.02);
  bomb.updateMatrix();
  var right=job==="plant"?PLANT:job==="type"?SEARCH:SNIP, last=right[right.length-1].t, at=job==="plant"?Math.min(t,last):t%(last+0.4);
  var hand=workHands(bomb.matrix,LEFT,right,at);
  tool.visible=job==="cut";
  if (tool.visible){
    tool.quaternion.copy(hand.q); tool.position.set(-0.004,-0.034,-0.095).applyQuaternion(hand.q).add(hand.p);   /* handles in the fist, jaws beyond the fingers */
  }
  if (!mine&&up<0.5){ hideHands(); }
  return true;
}
