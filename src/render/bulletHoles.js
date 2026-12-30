/* Bullet holes, or paintball splats when that is switched on: small marks on walls, floors and props. Each stays 20 seconds, then fades away.
   They share one mesh, so hundreds cost a single draw call. */
import * as THREE from "three";
import { canvasTex } from "./textures.js";
import { scene } from "./renderer.js";
import { isPvp } from "../core/state.js";

export var HOLE_HOLD=20, HOLE_FADE=6;
var MAX=500, holes=[], next=0, mesh=null;
var n=new THREE.Vector3(), a=new THREE.Vector3(), b=new THREE.Vector3(), up=new THREE.Vector3();

/* ---- paintball ---- */
var PAINT=[0xff2d6f,0xff7a00,0xffd800,0x3ddc2f,0x00c2ff,0x2f6bff,0xa63dff];
var KEY="dg_marks", paintOn=false, lastPaint=-1, tint=new THREE.Color();
try{ paintOn=localStorage.getItem(KEY)==="paint"; }catch(e){ /* private mode */ }
export function paintball(){ return paintOn; }
export function setPaintball(on){
  paintOn=!!on;
  try{ localStorage.setItem(KEY,paintOn?"paint":"holes"); }catch(e){ /* private mode */ }
}
/* One splat in a 128 px cell, in white and greys; each mark is tinted its own colour. */
export function drawSplat(g){
  var blob=function(x,y,r){ g.beginPath(); g.arc(x,y,r,0,6.283); g.fill(); }, i, n=13;
  g.fillStyle="#fff";
  g.beginPath();
  for (i=0;i<=n;i++){
    var t=i/n*6.283, r=i%n===0?25:20+Math.random()*11, t2=(i-0.5)/n*6.283;
    if (!i) g.moveTo(r,0); else g.quadraticCurveTo(Math.cos(t2)*17,Math.sin(t2)*17,Math.cos(t)*r,Math.sin(t)*r);
  }
  g.fill(); blob(0,0,22);
  for (i=0;i<9;i++){                                         /* fingers with a drop at the end */
    var a1=i/9*6.283+Math.random()*0.5, l=32+Math.random()*24, w=2+Math.random()*2.5, dx=Math.cos(a1), dy=Math.sin(a1);
    g.beginPath(); g.moveTo(-dy*w*2.4+dx*16,dx*w*2.4+dy*16); g.lineTo(dx*l,dy*l); g.lineTo(dy*w*2.4+dx*16,-dx*w*2.4+dy*16); g.fill();
    blob(dx*l,dy*l,w);
  }
  for (i=0;i<12;i++){ var a2=Math.random()*6.283, d=36+Math.random()*22; blob(Math.cos(a2)*d,Math.sin(a2)*d,0.8+Math.random()*2); }
  g.globalCompositeOperation="source-atop";                  /* thick, wet paint: darker low, a shine up high */
  var sh=g.createLinearGradient(0,-28,0,30); sh.addColorStop(0,"rgba(0,0,0,0)"); sh.addColorStop(1,"rgba(0,0,0,.28)");
  g.fillStyle=sh; g.fillRect(-64,-64,128,128);
  g.fillStyle="rgba(255,255,255,.95)"; g.globalCompositeOperation="source-over";
}
var CELLS=4;                                                 /* the hole, then three splats */
export function initBulletHoles(){
  var tex=canvasTex(128*CELLS,128,function(g){
    g.clearRect(0,0,128*CELLS,128);
    for (var k=1;k<CELLS;k++){ g.save(); g.translate(128*k+64,64); drawSplat(g); g.restore(); }
    g.translate(64,64);
    for (var i=0;i<11;i++){                                  /* chipped rim */
      var r=22+Math.random()*13, w=0.3+Math.random()*0.25, at=i/11*6.283;
      g.fillStyle="rgba("+[118,110,100].map(function(c){ return Math.round(c*(0.75+Math.random()*0.4)); }).join(",")+",.85)";
      g.beginPath(); g.moveTo(0,0); g.arc(0,0,r,at-w,at+w); g.fill();
    }
    g.strokeStyle="rgba(15,13,12,.75)"; g.lineWidth=1.6;
    for (var c=0;c<7;c++){ var t=Math.random()*6.283, l=34+Math.random()*24;
      g.beginPath(); g.moveTo(0,0); g.lineTo(Math.cos(t)*l*0.6,Math.sin(t)*l*0.6); g.lineTo(Math.cos(t+0.2)*l,Math.sin(t+0.2)*l); g.stroke(); }
    var gr=g.createRadialGradient(0,0,8,0,0,24);
    gr.addColorStop(0,"rgba(4,4,4,1)"); gr.addColorStop(0.62,"rgba(8,7,7,.97)"); gr.addColorStop(1,"rgba(12,10,9,0)");
    g.fillStyle=gr; g.beginPath(); g.arc(0,0,24,0,6.283); g.fill();
  });
  var geo=new THREE.BufferGeometry(), uv=new Float32Array(MAX*8), col=new Float32Array(MAX*16).fill(1), idx=[];
  for (var i=0;i<MAX;i++){
    idx.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3);
  }
  geo.setAttribute("position",new THREE.BufferAttribute(new Float32Array(MAX*12),3));
  geo.setAttribute("uv",new THREE.BufferAttribute(uv,2));
  geo.setAttribute("color",new THREE.BufferAttribute(col,4));   /* the fourth number is how solid it is */
  geo.setIndex(idx);
  mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map:tex,vertexColors:true,transparent:true,depthWrite:false,
    side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}));
  mesh.frustumCulled=false; mesh.renderOrder=2; scene.add(mesh);
}
function alpha(i,v){
  var c=mesh.geometry.attributes.color;
  for (var k=0;k<4;k++) c.setW(i*4+k,v);
  c.needsUpdate=true;
}
function wipe(i){ alpha(i,0); holes[i]=null; }
/* hit: what solidRay gave back. size: half the width of the mark in metres.
   Returns the colour when it was paint. */
export function addBulletHole(x,y,z,hit,size){ return mark(x,y,z,hit,size,false); }
/* Blood on the wall behind someone. */
export function addBloodMark(x,y,z,hit,size){ mark(x,y,z,hit,size,true); }
function mark(x,y,z,hit,size,blood){
  if (hit.mover&&!hit.mover.door) return null;               /* sandbags swallow them */
  var cell=0, paint=null, m=mesh.geometry.attributes;
  tint.setRGB(1,1,1);
  if (blood){ tint.setHex(0x5c0a06); if (!isPvp()) tint.multiplyScalar(0.7); cell=1+Math.floor(Math.random()*(CELLS-1)); }
  else if (paintOn){
    lastPaint=(lastPaint+1+Math.floor(Math.random()*(PAINT.length-1)))%PAINT.length;     /* never the same twice running */
    paint=PAINT[lastPaint]; tint.setHex(paint); if (!isPvp()) tint.multiplyScalar(0.7);  /* the city is at night */
    cell=1+Math.floor(Math.random()*(CELLS-1)); size*=2.8+Math.random()*1.3;
  }
  var i=next; next=(next+1)%MAX;
  n.set(hit.nx,hit.ny,hit.nz);
  up.set(Math.abs(n.y)>0.9?1:0,Math.abs(n.y)>0.9?0:1,0);
  a.crossVectors(up,n).normalize(); b.crossVectors(n,a);
  var turn=Math.random()*6.283, c=Math.cos(turn)*size, s=Math.sin(turn)*size, p=mesh.geometry.attributes.position;
  [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(function(q,k){
    var u=q[0]*c-q[1]*s, w=q[0]*s+q[1]*c;
    p.setXYZ(i*4+k,x+n.x*0.006+a.x*u+b.x*w,y+n.y*0.006+a.y*u+b.y*w,z+n.z*0.006+a.z*u+b.z*w);
  });
  [[0,0],[1,0],[1,1],[0,1]].forEach(function(q,k){
    m.uv.setXY(i*4+k,(cell+q[0])/CELLS,q[1]); m.color.setXYZ(i*4+k,tint.r,tint.g,tint.b);
  });
  p.needsUpdate=true; m.uv.needsUpdate=true; alpha(i,1);
  holes[i]={paint:paint,blood:blood,t:0,x:x,y:y,z:z,door:hit.mover,dx:hit.mover?hit.mover.x:0,dz:hit.mover?hit.mover.z:0};
  return paint;
}
export function updateBulletHoles(dt){
  for (var i=0;i<holes.length;i++){
    var h=holes[i];
    if (!h) continue;
    h.t+=dt;
    if (h.t>=HOLE_HOLD+HOLE_FADE||(h.door&&(h.door.x!==h.dx||h.door.z!==h.dz))) wipe(i);
    else if (h.t>HOLE_HOLD) alpha(i,1-(h.t-HOLE_HOLD)/HOLE_FADE);
  }
}
export function clearBulletHoles(){ for (var i=0;i<holes.length;i++) if (holes[i]) wipe(i); }
export function bulletHoles(){ return holes.filter(Boolean); }
