/* Wears out the walls of the buildings you can enter: blown-out windows, shell holes, fallen
   plaster, bent pipes and broken tops. Looks only; the walls still stop you and your bullets. */
import * as THREE from "three";
import { choice, rand } from "../core/utils";
import { boxG, flushRuins, put, rubbleHeap } from "./ruins.js";

function blob(r,depth,points){
  var shape=new THREE.Shape(), n=points||13;
  for (var i=0;i<n;i++){
    var a=i/n*Math.PI*2, d=r*rand(0.6,1.1);
    shape[i?"lineTo":"moveTo"](Math.cos(a)*d*1.15,Math.sin(a)*d);
  }
  return new THREE.ExtrudeGeometry(shape,{depth:depth,bevelEnabled:false});
}
function brokenWindow(at,x,y){
  var w=rand(1.2,1.6), h=rand(1.4,1.9);
  put("dark",boxG(w,h,0.03),x,y,0.005,0,0,0,at);
  put("slab",boxG(w+0.4,0.18,0.24),x,y-h/2-0.08,0.06,0,0,0,at);
  if (Math.random()<0.8) put("slab",boxG(w+0.3,0.22,0.16),x,y+h/2+0.1,0.05,0,0,rand(-0.04,0.04),at);
  [-1,1].forEach(function(s){ put("rust",boxG(0.07,h,0.1),x+s*(w/2-0.03),y,0.04,0,0,0,at); });
  var boards=Math.random();
  if (boards<0.55) for (var i=0;i<3;i++){                                     /* boarded up, badly */
    if (Math.random()<0.8) put("wood",boxG(w+rand(0.1,0.5),0.2,0.045),x+rand(-0.1,0.1),y-h*0.32+i*h*0.32,0.11+i*0.012,0,0,rand(-0.2,0.2),at);
  } else if (boards<0.8) put("rust",boxG(0.05,h*0.95,0.05),x+rand(-0.25,0.25),y,0.05,0,0,rand(-0.35,0.35),at);
}
function shellHole(at,x,y,base){
  var r=rand(0.65,1.15);
  put("dark",blob(r,0.02),x,y,0.004,0,0,0,at);
  for (var i=0;i<15;i++){                                                     /* torn brick round the edge */
    var a=i/15*6.283+rand(-0.15,0.15), d=r*rand(0.92,1.2);
    put(i%4?"brick":"slab",boxG(rand(0.18,0.42),rand(0.12,0.24),rand(0.06,0.16)),x+Math.cos(a)*d*1.15,y+Math.sin(a)*d,0.03,rand(-0.3,0.3),rand(-0.3,0.3),a+rand(-0.5,0.5),at);
  }
  for (var k=0;k<4;k++) put("rebar",new THREE.CylinderGeometry(0.018,0.018,rand(0.5,1.1),4),x+rand(-r,r)*0.8,y+rand(-0.4,0.6),0.12,rand(0.5,1.2),0,rand(-0.7,0.7),at);
  if (base){ var p=new THREE.Vector3(x,0,0.75).applyMatrix4(at); rubbleHeap(p.x,p.z,rand(0.9,1.4),rand(0.2,0.4),14); }
}
function face(at,len,h,ground,high){
  for (var level=0;level*3.6+3<=h+0.2;level++){
    var y=level*3.6+1.95;
    for (var x=-len/2+rand(1.4,2.4);x<len/2-1.3;x+=rand(2.9,4.6)){
      var k=Math.random();
      if (k<0.42) brokenWindow(at,x,y);
      else if (k<0.68&&len>5) shellHole(at,x,y+rand(-0.5,0.3),ground&&!level);
      else {
        put(choice(["brick","plaster","ochre"]),blob(rand(0.6,1.35),0.025),x,y+rand(-0.7,0.7),0.002,0,0,0,at);
        if (Math.random()<0.5) put("slab",blob(rand(0.3,0.6),0.04),x+rand(-1,1),y+rand(-0.8,0.8),0.002,0,0,0,at);
      }
    }
  }
  if (len>6&&Math.random()<0.75){                                             /* a drainpipe that has come away */
    var px=rand(-len/2+0.6,len/2-0.6), pl=h*rand(0.4,0.8);
    put("rust",new THREE.CylinderGeometry(0.07,0.07,pl,8),px,h-pl/2-0.1,0.13,rand(0,0.03),0,rand(-0.05,0.05),at);
  }
  if (high) for (var t=-len/2;t<len/2;t+=rand(0.5,1.3))                       /* what is left of the top edge */
    if (Math.random()<0.72) put("brick",boxG(rand(0.4,1.1),rand(0.15,0.75),0.6),t,h+0.12,-0.3,0,rand(-0.08,0.08),rand(-0.07,0.07),at);
}
/* Low concrete walls up high: bites out of the face, lumps on top, bare rods. */
function chipped(w,alongX){
  var len=alongX?w.w:w.d, at=new THREE.Matrix4().makeRotationY(alongX?0:Math.PI/2);
  at.setPosition(w.x,w.y0,w.z);
  for (var x=-len/2+0.5;x<len/2-0.4;x+=rand(0.9,2.4)){
    var k=Math.random(), side=Math.random()<0.5?1:-1, z=side*(alongX?w.d:w.w)/2;
    if (k<0.45) put(k<0.15?"dark":"brick",blob(rand(0.25,0.5),0.03),x,rand(0.3,w.h-0.35),z-(side<0?0.032:0),0,0,0,at);
    else if (k<0.75) put("slab",boxG(rand(0.3,0.9),rand(0.1,0.35),0.4),x,w.h+0.05,0,0,rand(-0.2,0.2),rand(-0.12,0.12),at);
    else put("rebar",new THREE.CylinderGeometry(0.018,0.018,rand(0.4,0.9),4),x,w.h+0.2,0,rand(-0.6,0.6),0,rand(-0.6,0.6),at);
    if (Math.random()<0.3) put("slab",blob(rand(0.25,0.55),0.12),x,-0.3-rand(0,0.5),z,0,0,0,at);
  }
}
/* walls: {x,z,w,d,h,y0,open} from wallBox. Both long faces get worn. */
export function wearWalls(walls){
  walls.forEach(function(w){
    var alongX=w.w>=w.d;
    if (w.h<3){ if (w.y0>3) chipped(w,alongX); return; }
    var thick=alongX?w.d:w.w, sides=thick>3?[0,1,2,3]:alongX?[0,2]:[1,3];
    sides.forEach(function(q){
      var turned=q%2, off=(turned?w.w:w.d)/2, ry=q*Math.PI/2;
      var at=new THREE.Matrix4().makeRotationY(ry);
      at.setPosition(w.x+Math.sin(ry)*off,w.y0,w.z+Math.cos(ry)*off);
      face(at,turned?w.d:w.w,w.h,!w.y0,thick>3&&w.h>8);
    });
  });
  flushRuins();
}
