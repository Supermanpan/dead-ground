import * as THREE from "three";
import { S } from "../core/state.js";
import { lerp, rand } from "../core/utils";
import { canvasTex, glowSprite } from "./textures.js";
import { drawSplat } from "./bulletHoles.js";
import { scene } from "./renderer.js";
import { NET, netFx } from "../net/common.js";

export var bloodPS, sparkPS, _c, ashPS, ai, tracers, tracerCursor, _up, _dir, arcs, arcCursor, decals, decalCursor;


/* ============================== particles ============================== */
export function makeParticleSystem(max, size, additive){
  var geo=new THREE.BufferGeometry();
  var pos=new Float32Array(max*3), col=new Float32Array(max*3);
  for (var i=0;i<max;i++) pos[i*3+1]=-999;
  geo.setAttribute("position", new THREE.BufferAttribute(pos,3));
  geo.setAttribute("color", new THREE.BufferAttribute(col,3));
  var c=document.createElement("canvas"); c.width=c.height=64;
  var g=c.getContext("2d");
  var gr=g.createRadialGradient(32,32,2,32,32,30);
  gr.addColorStop(0,"rgba(255,255,255,1)"); gr.addColorStop(0.55,"rgba(255,255,255,.75)");
  gr.addColorStop(1,"rgba(255,255,255,0)");
  g.fillStyle=gr; g.fillRect(0,0,64,64);
  var mat=new THREE.PointsMaterial({size:size,map:new THREE.CanvasTexture(c),vertexColors:true,
    transparent:true,opacity:0.95,depthWrite:false,
    blending:additive?THREE.AdditiveBlending:THREE.NormalBlending});
  var points=new THREE.Points(geo,mat);
  points.frustumCulled=false; scene.add(points);
  return {max:max,pos:pos,col:col,geo:geo,points:points,parts:[],cursor:0};
}
export function spawnParticles(sys,x,y,z,n,color,speed,life,grav,up){
  _c.set(color);
  for (var i=0;i<n;i++){
    var idx=sys.cursor; sys.cursor=(sys.cursor+1)%sys.max;
    var a=rand(0,Math.PI*2), e=rand(-1,1), s=speed*rand(0.25,1);
    var horiz=Math.sqrt(1-e*e);
    sys.parts[idx]={x:x,y:y,z:z,
      vx:Math.cos(a)*horiz*s, vy:e*s+(up||0), vz:Math.sin(a)*horiz*s,
      life:life*rand(0.5,1.15), t:0, grav:grav,
      r:_c.r*rand(0.7,1.15), g:_c.g*rand(0.7,1.15), b:_c.b*rand(0.7,1.15)};
  }
}
export function updateParticles(sys,dt){
  for (var i=0;i<sys.max;i++){
    var p=sys.parts[i], o=i*3;
    if (!p || p.t>=p.life){ sys.pos[o+1]=-999; continue; }
    p.t+=dt;
    p.vy-=p.grav*dt;
    p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt;
    if (p.y<0.03){ p.y=0.03; p.vy*=-0.25; p.vx*=0.7; p.vz*=0.7; }
    var fade=sys.wet?(p.t<p.life?1-0.45*p.t/p.life:0):1-p.t/p.life;   /* wet drops stay red until they are gone */
    sys.pos[o]=p.x; sys.pos[o+1]=p.y; sys.pos[o+2]=p.z;
    sys.col[o]=p.r*fade; sys.col[o+1]=p.g*fade; sys.col[o+2]=p.b*fade;
  }
  sys.geo.attributes.position.needsUpdate=true;
  sys.geo.attributes.color.needsUpdate=true;
}
export function updateAsh(dt){
  for (var i=0;i<ashPS.max;i++){
    var p=ashPS.parts[i]; if(!p) continue;
    p.x+=p.vx*dt+Math.sin(S.perfNow*0.7+i)*0.12*dt;
    p.y+=p.vy*dt; p.z+=p.vz*dt;
    if (p.y<0.1){ p.y=rand(9,14); p.x=S.player.pos.x+rand(-45,45); p.z=S.player.pos.z+rand(-45,45); }
    if (p.x<S.player.pos.x-48) p.x+=96; if (p.x>S.player.pos.x+48) p.x-=96;
    if (p.z<S.player.pos.z-48) p.z+=96; if (p.z>S.player.pos.z+48) p.z-=96;
    var o=i*3;
    ashPS.pos[o]=p.x; ashPS.pos[o+1]=p.y; ashPS.pos[o+2]=p.z;
    ashPS.col[o]=p.r; ashPS.col[o+1]=p.g; ashPS.col[o+2]=p.b;
  }
  ashPS.geo.attributes.position.needsUpdate=true;
  ashPS.geo.attributes.color.needsUpdate=true;
}
export function fireTracer(from,to,color,opts){
  opts=opts||{};
  var tr=tracers[tracerCursor]; tracerCursor=(tracerCursor+1)%tracers.length;
  _dir.subVectors(to,from);
  var len=_dir.length(); if (len<0.1) return;
  tr.mesh.position.copy(from);
  tr.mesh.quaternion.setFromUnitVectors(_up,_dir.normalize());
  var w=opts.width||1;
  tr.mesh.scale.set(w,len,w);
  tr.mesh.material.color.set(color||0xffd98a);
  tr.baseOpacity=opts.opacity||0.85;
  tr.mesh.material.opacity=tr.baseOpacity;
  tr.life=opts.life||0.09;
  tr.mesh.visible=true; tr.t=0;
  /* a bullet is a short streak that flies from the barrel to exactly where it landed; beams stay whole */
  tr.fly=!opts.life; tr.len=len; tr.from.copy(from); tr.dir.copy(_dir); tr.w=w;
  tr.mesh.material.blending=tr.fly?THREE.NormalBlending:THREE.AdditiveBlending;     /* must show against bright sand too */
  if (tr.fly) streak(tr,Math.min(len,STREAK));
  return tr;
}
/** Moves the start of a tracer that was only just fired. */
export function aimTracer(tr,from,to){
  _dir.subVectors(to,from); var len=_dir.length(); if (len<0.1) return;
  tr.from.copy(from); tr.dir.copy(_dir.normalize()); tr.len=len;
  tr.mesh.quaternion.setFromUnitVectors(_up,_dir);
  streak(tr,Math.min(len,STREAK));
}
var STREAK=7, BULLET=230;                        /* metres, metres per second */
function streak(tr,head){
  var tail=Math.max(0,head-STREAK), tip=Math.min(tr.len,head);
  tr.mesh.position.copy(tr.from).addScaledVector(tr.dir,tail);
  tr.mesh.scale.set(tr.w,Math.max(0.01,tip-tail),tr.w);
  return tail<tr.len;
}
export function updateTracers(dt){
  tracers.forEach(function(tr){
    if (!tr.mesh.visible) return;
    tr.t+=dt;
    if (tr.fly){ if (!streak(tr,Math.min(tr.len,STREAK)+tr.t*BULLET)) tr.mesh.visible=false; return; }
    tr.mesh.material.opacity=(tr.baseOpacity||0.85)*Math.max(0,1-tr.t/tr.life);
    if (tr.t>=tr.life) tr.mesh.visible=false;
  });
}
export function fireArc(from,to){
  if (NET.mode==="host") netFx({kind:"arc",
    from:[from.x,from.y,from.z],to:[to.x,to.y,to.z]});
  var arc=arcs[arcCursor]; arcCursor=(arcCursor+1)%arcs.length;
  var pos=arc.line.geometry.attributes.position.array;
  for (var i=0;i<13;i++){
    var t=i/12, jitter=(i===0||i===12)?0:0.34;
    pos[i*3]  =lerp(from.x,to.x,t)+rand(-jitter,jitter);
    pos[i*3+1]=lerp(from.y,to.y,t)+rand(-jitter,jitter)+Math.sin(t*Math.PI)*0.25;
    pos[i*3+2]=lerp(from.z,to.z,t)+rand(-jitter,jitter);
  }
  arc.line.geometry.attributes.position.needsUpdate=true;
  arc.line.material.opacity=1; arc.line.visible=true;
  arc.glow.position.copy(to); arc.glow.material.opacity=0.95; arc.glow.visible=true;
  arc.t=0;
  spawnParticles(sparkPS,to.x,to.y,to.z,7,0x9fdcff,2.6,0.32,2);
}
export function updateArcs(dt){
  arcs.forEach(function(a){
    if (!a.line.visible) return;
    a.t+=dt;
    var f=Math.max(0,1-a.t/a.life);
    a.line.material.opacity=f; a.glow.material.opacity=f*0.95;
    if (a.t>=a.life){ a.line.visible=false; a.glow.visible=false; }
  });
}
var splats=[], smudge=null;
/* A dark stain on the floor. `blood`: with torn edges and drops round it; otherwise a round scorch. */
export function addDecal(x,z,scale,y,blood){
  var d=decals[decalCursor]; decalCursor=(decalCursor+1)%decals.length;
  d.mesh.material.map=blood?splats[Math.floor(Math.random()*splats.length)]:smudge;
  d.mesh.material.color.setHex(blood?0x5a0a06:0x3d0a07); if (blood) scale*=1.55;
  d.mesh.position.x=x; d.mesh.position.z=z; d.mesh.position.y=(y||0)+0.016;
  d.mesh.rotation.z=rand(0,6.3);
  d.mesh.scale.set(scale*rand(0.8,1.3),scale*rand(0.6,1),1);
  d.mesh.material.opacity=0.78; d.mesh.visible=true; d.t=0;
}
export function updateDecals(dt){
  decals.forEach(function(d){
    if (!d.mesh.visible) return;
    d.t+=dt;
    if (d.t>16) d.mesh.material.opacity=Math.max(0,0.78-(d.t-16)*0.1);
    if (d.t>24) d.mesh.visible=false;
  });
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initRenderParticles() {
bloodPS = makeParticleSystem(900, 0.085, false);
sparkPS = makeParticleSystem(900, 0.07, true);
_c = new THREE.Color();
/* drifting ash */
ashPS = makeParticleSystem(260, 0.05, true);
for (ai = 0;ai<260;ai++){
  ashPS.parts[ai]={x:rand(-45,45),y:rand(0.3,13),z:rand(-45,45),
    vx:rand(-0.35,-0.1),vy:rand(-0.32,-0.14),vz:rand(-0.12,0.12),
    life:1e9,t:0,grav:0,r:0.32,g:0.3,b:0.28};
}

/* tracers */
tracers = [];
(function(){
  var geo=new THREE.CylinderGeometry(0.02,0.007,1,6,1,true);
  geo.translate(0,0.5,0);
  for (var i=0;i<80;i++){
    var m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0xffd98a,transparent:true,
      opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));
    m.visible=false; m.frustumCulled=false; scene.add(m);
    tracers.push({mesh:m,from:new THREE.Vector3(),dir:new THREE.Vector3(),t:0,life:0.09,baseOpacity:0.85});
  }
})();
tracerCursor = 0;
_up = new THREE.Vector3(0,1,0); _dir = new THREE.Vector3();
/* lightning arcs */
arcs = [];
(function(){
  for (var i=0;i<26;i++){
    var geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.BufferAttribute(new Float32Array(13*3),3));
    var line=new THREE.Line(geo,new THREE.LineBasicMaterial({color:0xbfe6ff,transparent:true,
      opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));
    line.visible=false; line.frustumCulled=false; scene.add(line);
    var glow=glowSprite("rgba(140,210,255,.95)",1.5,0);
    glow.visible=false; scene.add(glow);
    arcs.push({line:line,glow:glow,t:0,life:0.16});
  }
})();
arcCursor = 0;
/* blood decals */
decals = []; decalCursor = 0;
(function(){
  var geo=new THREE.PlaneGeometry(2,2);
  for (var k=0;k<3;k++) splats.push(canvasTex(128,128,function(g){ g.clearRect(0,0,128,128); g.translate(64,64); drawSplat(g); }));
  smudge=canvasTex(64,64,function(g){ var r=g.createRadialGradient(32,32,18,32,32,32); r.addColorStop(0,"rgba(255,255,255,1)"); r.addColorStop(1,"rgba(255,255,255,0)"); g.clearRect(0,0,64,64); g.fillStyle=r; g.fillRect(0,0,64,64); });
  for (var i=0;i<70;i++){
    var m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0x3d0a07,map:smudge,transparent:true,
      opacity:0,depthWrite:false}));
    m.rotation.x=-Math.PI/2; m.position.y=0.016+i*0.0004; m.visible=false;
    m.renderOrder=1; scene.add(m);
    decals.push({mesh:m,t:0});
  }
})();
}
