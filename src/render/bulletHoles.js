/* Bullet holes: small marks on walls, floors and props. Each stays 20 seconds, then fades away.
   They share one mesh, so hundreds cost a single draw call. */
import * as THREE from "three";
import { canvasTex } from "./textures.js";
import { scene } from "./renderer.js";

export var HOLE_HOLD=20, HOLE_FADE=6;
var MAX=500, holes=[], next=0, mesh=null;
var n=new THREE.Vector3(), a=new THREE.Vector3(), b=new THREE.Vector3(), up=new THREE.Vector3();

export function initBulletHoles(){
  var tex=canvasTex(128,128,function(g){
    g.clearRect(0,0,128,128); g.translate(64,64);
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
    uv.set([0,0,1,0,1,1,0,1],i*8); idx.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3);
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
/* hit: what solidRay gave back. size: half the width of the mark in metres. */
export function addBulletHole(x,y,z,hit,size){
  if (hit.mover&&!hit.mover.door) return;                    /* sandbags swallow them */
  var i=next; next=(next+1)%MAX;
  n.set(hit.nx,hit.ny,hit.nz);
  up.set(Math.abs(n.y)>0.9?1:0,Math.abs(n.y)>0.9?0:1,0);
  a.crossVectors(up,n).normalize(); b.crossVectors(n,a);
  var turn=Math.random()*6.283, c=Math.cos(turn)*size, s=Math.sin(turn)*size, p=mesh.geometry.attributes.position;
  [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(function(q,k){
    var u=q[0]*c-q[1]*s, w=q[0]*s+q[1]*c;
    p.setXYZ(i*4+k,x+n.x*0.006+a.x*u+b.x*w,y+n.y*0.006+a.y*u+b.y*w,z+n.z*0.006+a.z*u+b.z*w);
  });
  p.needsUpdate=true; alpha(i,1);
  holes[i]={t:0,x:x,y:y,z:z,door:hit.mover,dx:hit.mover?hit.mover.x:0,dz:hit.mover?hit.mover.z:0};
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
