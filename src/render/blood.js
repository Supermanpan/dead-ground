/* Blood: how much of it there is (a setting), the burst when a player is hit, and where it lands. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { $, rand } from "../core/utils";
import { groundHeightAt } from "../world/zones.js";
import { addBloodMark, drawSplat } from "./bulletHoles.js";
import { addDecal, bloodPS, makeParticleSystem, spawnParticles, updateParticles } from "./particles.js";
import { scene } from "./renderer.js";
import { canvasTex } from "./textures.js";

export var BLOOD_LEVELS={off:0,low:0.45,normal:1,high:2.1};
var KEY="dg_blood", level="normal";
try{ var saved=localStorage.getItem(KEY); if (saved!==null&&BLOOD_LEVELS[saved]!==undefined) level=saved; }catch(e){ /* private mode */ }
export function bloodLevel(){ return level; }
export function setBloodLevel(name){
  if (BLOOD_LEVELS[name]===undefined) return;
  level=name; try{ localStorage.setItem(KEY,name); }catch(e){ /* private mode */ }
}
function amount(){ return BLOOD_LEVELS[level]; }
function some(n){ var k=n*amount(); return Math.floor(k)+(Math.random()<k%1?1:0); }

/* Zombies: the old burst and stain, as many as the setting asks for. */
export function bleed(x,y,z,n,color,speed,life,grav){ var k=some(n); if (k) spawnParticles(bloodPS,x,y,z,k,color,speed,life,grav); }
export function stain(x,z,scale,y){ if (amount()) addDecal(x,z,scale*(0.6+0.4*Math.min(1.6,amount())),y,true); }

/* ---- a player is hit ---- */
var glass=[], drops, puffs=[], nextPuff=0, lastAt=-1, inOne=0, side=new THREE.Vector3(), rise=new THREE.Vector3();
function fling(p,dir,n,from,to,wide,color){
  side.set(-dir.z,0,dir.x); if (side.lengthSq()<1e-4) side.set(1,0,0); side.normalize(); rise.crossVectors(side,dir);
  var c=new THREE.Color(color);
  for (var i=0;i<n;i++){
    var v=rand(from,to), a=rand(0,6.283), w=wide*Math.sqrt(Math.random())*Math.abs(v), s=Math.cos(a)*w, u=Math.sin(a)*w, dark=rand(0.7,1.2);
    drops.parts[drops.cursor]={x:p.x,y:p.y,z:p.z,vx:dir.x*v+side.x*s+rise.x*u,vy:dir.y*v+side.y*s+rise.y*u+0.9,vz:dir.z*v+side.z*s+rise.z*u,
      life:rand(0.45,0.85),t:0,grav:9.5,r:c.r*dark,g:c.g*dark,b:c.b*dark};
    drops.cursor=(drops.cursor+1)%drops.max;
  }
}
function puff(p,dir,size,life){
  var f=puffs[nextPuff]; nextPuff=(nextPuff+1)%puffs.length;
  f.t=0; f.life=life; f.size=size; f.vx=dir.x*1.6; f.vy=dir.y*1.6+0.25; f.vz=dir.z*1.6;
  f.s.position.set(p.x+dir.x*0.08,p.y,p.z+dir.z*0.08); f.s.material.rotation=rand(0,6.283); f.s.visible=true; paint(f);
}
function paint(f){
  var k=f.t/f.life; f.s.scale.setScalar(f.size*(0.45+0.95*(1-(1-k)*(1-k)))); f.s.material.opacity=0.95*(1-k*k);
}
/** `p` where the bullet went in, `dir` the way it flew, `wall` what solidRay found behind them (with its distance `gap` from `p`). */
export function bloodHit(p,dir,head,wall,gap){
  var k=amount(); if (!k) return;
  inOne=S.perfNow===lastAt?inOne+1:0; lastAt=S.perfNow;
  var less=inOne>2?0.35:1, big=head?1.5:1;                     /* a shell full of pellets is still one wound at a time */
  fling(p,dir,some(18*less*big),1.6,6.2,0.32,0xa8110a);
  fling(p,dir,some(14*less*big),-3.6,-0.7,0.75,0xc0140b);
  if (inOne<3){
    var back={x:-dir.x,y:0.1,z:-dir.z}, out={x:p.x+dir.x*0.34,y:p.y+dir.y*0.34,z:p.z+dir.z*0.34};
    puff(p,back,(head?0.6:0.5)*(0.7+0.3*k),0.36);              /* where it went in, which is what the shooter sees */
    puff(out,dir,(head?0.75:0.62)*(0.7+0.3*k),0.42);           /* and where it came out */
  }
  if (inOne) return;
  var away=rand(0.35,1.1), x=p.x+dir.x*away, z=p.z+dir.z*away, y=groundHeightAt(x,z,p.y);
  if (p.y-y<2.4) addDecal(x,z,rand(0.26,0.44)*big*(0.6+0.4*k),y,true);
  if (wall&&gap<3.2) addBloodMark(p.x+dir.x*gap,p.y+dir.y*gap,p.z+dir.z*gap,wall,(0.3-0.05*gap)*big*(0.65+0.35*k));
}
/* You are hit: spatters round the edge of the screen, never over the middle of it. */
export function bloodOnScreen(){
  var box=$("bloodvig"), n=some(3); if (!box) return;
  for (var i=0;i<n;i++){
    var el=document.createElement("i"); el.style.backgroundImage=glass[Math.floor(Math.random()*glass.length)];
    var a=rand(0,6.283), size=rand(16,30);
    var far=rand(49,54)/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)));      /* on the frame of the screen, corners included */
    el.style.left=50+Math.cos(a)*far+"%"; el.style.top=50+Math.sin(a)*far+"%";
    el.style.width=el.style.height=size+"vmin"; el.style.margin="-"+size/2+"vmin"; el.style.transform="rotate("+rand(0,360)+"deg)";
    el.addEventListener("animationend",function(){ this.remove(); });
    box.appendChild(el); while (box.children.length>14) box.firstChild.remove();
  }
}
export function clearBlood(){ $("bloodvig").textContent=""; puffs.forEach(function(f){ f.s.visible=false; }); }
export function updateBlood(dt){
  updateParticles(drops,dt);
  puffs.forEach(function(f){
    if (!f.s.visible) return;
    f.t+=dt; if (f.t>=f.life){ f.s.visible=false; return; }
    var slow=Math.exp(-5*f.t); f.s.position.x+=f.vx*slow*dt; f.s.position.y+=(f.vy*slow-0.5*f.t)*dt; f.s.position.z+=f.vz*slow*dt; paint(f);
  });
}
export function bloodCount(){ return {drops:drops.parts.filter(function(p){ return p&&p.t<p.life; }).length,puffs:puffs.filter(function(f){ return f.s.visible; }).length}; }

/* A torn cloud with drops round it, in white: tinted red wherever it is used. */
function cloud(g,n){
  g.clearRect(0,0,n,n); g.translate(n/2,n/2);
  for (var i=0;i<46;i++){
    var a=rand(0,6.283), d=Math.pow(Math.random(),0.7)*n*0.3, r=n*rand(0.03,0.13)*(1-d/n*1.6), x=Math.cos(a)*d, y=Math.sin(a)*d, gr=g.createRadialGradient(x,y,0,x,y,r);
    gr.addColorStop(0,"rgba(255,255,255,.75)"); gr.addColorStop(0.6,"rgba(235,235,235,.45)"); gr.addColorStop(1,"rgba(225,225,225,0)");
    g.fillStyle=gr; g.beginPath(); g.arc(x,y,r,0,6.283); g.fill();
  }
  g.fillStyle="rgba(255,255,255,.95)";
  for (i=0;i<34;i++){
    var b=rand(0,6.283), e=n*rand(0.2,0.47); g.save(); g.rotate(b); g.beginPath(); g.ellipse(e,0,n*rand(0.008,0.035),n*rand(0.004,0.012),0,0,6.283); g.fill(); g.restore();
  }
}
/** Runs this module's start-up statements. Called once, by main.js. */
export function initBlood(){
  drops=makeParticleSystem(800,0.15,false); drops.wet=true;
  for (var n=0;n<3;n++){                                      /* the same splats, red, for the screen */
    var cv=document.createElement("canvas"), g2=cv.getContext("2d"); cv.width=cv.height=256; g2.setTransform(2,0,0,2,128,128); drawSplat(g2);
    g2.setTransform(1,0,0,1,0,0); g2.globalCompositeOperation="source-in"; var gr=g2.createRadialGradient(128,128,10,128,128,120);
    gr.addColorStop(0,"#5a0704"); gr.addColorStop(0.45,"#860d08"); gr.addColorStop(1,"#6d0a06"); g2.fillStyle=gr; g2.fillRect(0,0,256,256);
    glass.push("url("+cv.toDataURL()+")");
  }
  var tex=canvasTex(128,128,function(g){ cloud(g,128); });
  for (var i=0;i<14;i++){
    var s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,color:0x9c0f09,transparent:true,opacity:0,depthWrite:false}));
    s.visible=false; s.renderOrder=3; scene.add(s); puffs.push({s:s,t:0,life:1,size:1,vx:0,vy:0,vz:0});
  }
}
