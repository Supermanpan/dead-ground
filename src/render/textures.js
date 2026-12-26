import * as THREE from "three";
import { choice, rand } from "../core/utils";

export var texRust;


/* ============================== procedural textures ============================== */
export function canvasTex(w, h, draw, rx, ry){
  var c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  var t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx||1, ry||1);
  t.anisotropy = 4;
  if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function speckle(g,w,h,n,cols,smin,smax){
  for (var i=0;i<n;i++){
    g.fillStyle = choice(cols);
    g.globalAlpha = rand(0.12,0.5);
    var s = rand(smin,smax);
    g.fillRect(rand(0,w), rand(0,h), s, s*rand(0.4,1));
  }
  g.globalAlpha = 1;
}
/* soft round blotches: stains, grime, damp */
export function soft(g,w,h,n,cols,rmin,rmax){
  for (var i=0;i<n;i++){
    var x=rand(0,w), y=rand(0,h), r=rand(rmin,rmax);
    var gr=g.createRadialGradient(x,y,0,x,y,r);
    gr.addColorStop(0,choice(cols)); gr.addColorStop(1,"rgba(0,0,0,0)");
    g.fillStyle=gr; g.fillRect(x-r,y-r,r*2,r*2);
  }
}
export function crack(g,x,y,a,steps,width){
  g.strokeStyle="rgba(6,6,7,.8)";
  for (var j=0;j<steps;j++){
    a+=rand(-0.7,0.7);
    var nx=x+Math.cos(a)*rand(10,30), ny=y+Math.sin(a)*rand(10,30);
    g.lineWidth=width*(1-j/steps*0.7); g.beginPath(); g.moveTo(x,y); g.lineTo(nx,ny); g.stroke();
    if (width>1.2&&Math.random()<0.18) crack(g,nx,ny,a+choice([-1.2,1.2]),Math.ceil(steps/3),width*0.5);
    x=nx; y=ny;
  }
}
/* One texture per colour: a new one for every explosion piled up on the graphics card. */
var glowTex={};
function glowTexture(color){
  if (glowTex[color]) return glowTex[color];
  var c=document.createElement("canvas"); c.width=c.height=128;
  var g=c.getContext("2d");
  var gr=g.createRadialGradient(64,64,2,64,64,64);
  gr.addColorStop(0,"rgba(255,255,255,1)");
  gr.addColorStop(0.25,color);
  gr.addColorStop(1,"rgba(0,0,0,0)");
  g.fillStyle=gr; g.fillRect(0,0,128,128);
  return (glowTex[color]=new THREE.CanvasTexture(c));
}
export function glowSprite(color, size, opacity){
  var t=glowTexture(color);
  var m=new THREE.SpriteMaterial({map:t,transparent:true,opacity:opacity||0.8,
    blending:THREE.AdditiveBlending,depthWrite:false});
  var s=new THREE.Sprite(m); s.scale.set(size,size,1); return s;
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initRenderTextures() {
texRust = canvasTex(256,256,function(g,w,h){
  g.fillStyle="#5d4632"; g.fillRect(0,0,w,h);
  speckle(g,w,h,3000,["#7a4a26","#8f5a2e","#3f2f22","#a06835","#2e2620"],2,9);
  for (var i=0;i<16;i++){ g.fillStyle="rgba(30,20,12,"+rand(0.15,0.4)+")";
    g.fillRect(rand(0,w),0,rand(2,9),h); }
},1,1);
}
