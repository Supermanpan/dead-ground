import * as THREE from "three";
import { choice, rand } from "../core/utils";

export var texAsphalt, texConcrete, texRust;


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
export function facadeTex(base, brick, litChance){
  return canvasTex(512,512,function(g,w,h){
    g.fillStyle = base; g.fillRect(0,0,w,h);
    if (brick){
      g.strokeStyle = "rgba(0,0,0,.28)"; g.lineWidth = 2;
      for (var y=0;y<h;y+=16){ g.beginPath(); g.moveTo(0,y); g.lineTo(w,y); g.stroke();
        for (var x=((y/16)%2)*24;x<w;x+=48){ g.beginPath(); g.moveTo(x,y); g.lineTo(x,y+16); g.stroke(); } }
      speckle(g,w,h,1600,["rgba(0,0,0,.5)","rgba(255,220,190,.35)"],2,7);
    } else {
      speckle(g,w,h,2200,["rgba(0,0,0,.45)","rgba(255,255,255,.28)"],2,6);
      for (var s=0;s<12;s++){ g.fillStyle="rgba(18,18,16,"+rand(0.12,0.34)+")";
        g.fillRect(rand(0,w),0,rand(6,30),h); }
    }
    /* windows */
    var cols=6, rows=7, ww=w/cols, hh=h/rows;
    for (var cx=0;cx<cols;cx++) for (var ry=0;ry<rows;ry++){
      var x=cx*ww+ww*0.24, y2=ry*hh+hh*0.2, wid=ww*0.52, hei=hh*0.56;
      g.fillStyle="rgba(0,0,0,.6)"; g.fillRect(x-3,y2-3,wid+6,hei+6);
      var r=Math.random();
      if (r<litChance){ g.fillStyle=choice(["#ffb45e","#ffd28a","#ff9a3d"]);
        g.globalAlpha=rand(0.55,1); g.fillRect(x,y2,wid,hei); g.globalAlpha=1; }
      else if (r<litChance+0.18){ g.fillStyle="#0a0c0e"; g.fillRect(x,y2,wid,hei);
        g.strokeStyle="rgba(190,205,220,.5)"; g.lineWidth=1.4;
        g.beginPath(); g.moveTo(x,y2); g.lineTo(x+wid*rand(.3,.8),y2+hei);
        g.moveTo(x+wid,y2+hei*0.3); g.lineTo(x+wid*0.3,y2+hei); g.stroke(); }
      else { var gr=g.createLinearGradient(x,y2,x,y2+hei);
        gr.addColorStop(0,"#232d38"); gr.addColorStop(1,"#10151c");
        g.fillStyle=gr; g.fillRect(x,y2,wid,hei); }
      g.fillStyle="rgba(0,0,0,.55)"; g.fillRect(x+wid/2-1.5,y2,3,hei);
    }
    var gr2=g.createLinearGradient(0,h*0.72,0,h);
    gr2.addColorStop(0,"rgba(0,0,0,0)"); gr2.addColorStop(1,"rgba(0,0,0,.62)");
    g.fillStyle=gr2; g.fillRect(0,0,w,h);
  },1,1);
}
export function glowSprite(color, size, opacity){
  var c=document.createElement("canvas"); c.width=c.height=128;
  var g=c.getContext("2d");
  var gr=g.createRadialGradient(64,64,2,64,64,64);
  gr.addColorStop(0,"rgba(255,255,255,1)");
  gr.addColorStop(0.25,color);
  gr.addColorStop(1,"rgba(0,0,0,0)");
  g.fillStyle=gr; g.fillRect(0,0,128,128);
  var t=new THREE.CanvasTexture(c);
  var m=new THREE.SpriteMaterial({map:t,transparent:true,opacity:opacity||0.8,
    blending:THREE.AdditiveBlending,depthWrite:false});
  var s=new THREE.Sprite(m); s.scale.set(size,size,1); return s;
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initRenderTextures() {
texAsphalt = canvasTex(512,512,function(g,w,h){
  g.fillStyle = "#2b2c2e"; g.fillRect(0,0,w,h);
  speckle(g,w,h,5200,["#1e1f21","#36383b","#414347","#26272a","#4a4c4a"],1,4);
  for (var i=0;i<26;i++){ /* stains + cracks */
    g.strokeStyle = "rgba(12,12,13,"+rand(0.25,0.6)+")"; g.lineWidth = rand(1,2.4);
    g.beginPath(); var x=rand(0,w), y=rand(0,h); g.moveTo(x,y);
    for (var j=0;j<5;j++){ x+=rand(-46,46); y+=rand(-46,46); g.lineTo(x,y); } g.stroke();
  }
  for (var k=0;k<9;k++){
    var gr=g.createRadialGradient(rand(0,w),rand(0,h),4,rand(0,w),rand(0,h),rand(40,120));
    gr.addColorStop(0,"rgba(10,10,11,.5)"); gr.addColorStop(1,"rgba(10,10,11,0)");
    g.fillStyle=gr; g.fillRect(0,0,w,h);
  }
}, 16, 16);
texConcrete = canvasTex(256,256,function(g,w,h){
  g.fillStyle = "#7d7f7c"; g.fillRect(0,0,w,h);
  speckle(g,w,h,2400,["#6a6c69","#8d8f8a","#5c5e5b","#989a94"],1,4);
  g.strokeStyle="rgba(40,40,40,.55)"; g.lineWidth=3;
  g.strokeRect(1,1,w-2,h-2);
  for (var i=0;i<7;i++){ g.fillStyle="rgba(30,30,28,"+rand(0.1,0.3)+")";
    g.fillRect(rand(0,w),0,rand(3,14),h); }
},1,1);
texRust = canvasTex(256,256,function(g,w,h){
  g.fillStyle="#5d4632"; g.fillRect(0,0,w,h);
  speckle(g,w,h,3000,["#7a4a26","#8f5a2e","#3f2f22","#a06835","#2e2620"],2,9);
  for (var i=0;i<16;i++){ g.fillStyle="rgba(30,20,12,"+rand(0.15,0.4)+")";
    g.fillRect(rand(0,w),0,rand(2,9),h); }
},1,1);
}
