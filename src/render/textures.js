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
  return canvasTex(1024,1024,function(g,w,h){
    g.fillStyle = base; g.fillRect(0,0,w,h);
    if (brick){
      for (var y=0;y<h;y+=20) for (var x=((y/20)%2)*-24;x<w;x+=48){
        g.fillStyle=choice(["rgba(0,0,0,.22)","rgba(0,0,0,.08)","rgba(255,200,160,.10)","rgba(120,40,20,.18)"]);
        g.fillRect(x+1,y+1,46,18);
        g.fillStyle="rgba(190,180,165,.22)"; g.fillRect(x,y,48,1.5); g.fillRect(x,y,1.5,20);
      }
    }
    speckle(g,w,h,9000,["rgba(0,0,0,.45)","rgba(255,235,215,.22)"],1,4);
    soft(g,w,h,60,["rgba(0,0,0,.35)","rgba(60,50,35,.25)"],20,110);
    for (var s=0;s<30;s++){                                  /* rain streaks */
      var sx=rand(0,w), sy=rand(0,h*0.7), sh=rand(60,320);
      var st=g.createLinearGradient(0,sy,0,sy+sh);
      st.addColorStop(0,"rgba(8,8,6,.45)"); st.addColorStop(1,"rgba(8,8,6,0)");
      g.fillStyle=st; g.fillRect(sx,sy,rand(4,22),sh);
    }
    var cols=6, rows=7, ww=w/cols, hh=h/rows;
    for (var f=0;f<rows;f++){ g.fillStyle="rgba(0,0,0,.35)"; g.fillRect(0,f*hh,w,5);
      g.fillStyle="rgba(210,200,185,.18)"; g.fillRect(0,f*hh+5,w,4); }
    for (var cx=0;cx<cols;cx++) for (var ry=0;ry<rows;ry++){
      var x=cx*ww+ww*0.24, y2=ry*hh+hh*0.2, wid=ww*0.52, hei=hh*0.58;
      g.fillStyle="rgba(0,0,0,.75)"; g.fillRect(x-8,y2-10,wid+16,hei+18);
      g.fillStyle="#6d675c"; g.fillRect(x-5,y2-5,wid+10,hei+10);
      var r=Math.random();
      var gr=g.createLinearGradient(x,y2,x+wid,y2+hei);
      if (r<litChance){ gr.addColorStop(0,"#ffd28a"); gr.addColorStop(1,"#b9641f"); }
      else { gr.addColorStop(0,"#2a3644"); gr.addColorStop(0.5,"#151c25"); gr.addColorStop(1,"#0a0d12"); }
      g.fillStyle=gr; g.fillRect(x,y2,wid,hei);
      if (r<litChance){ g.fillStyle="rgba(40,18,6,.5)"; g.fillRect(x,y2,wid*rand(0.15,0.45),hei); }
      else if (r>0.8){ g.fillStyle="#050607"; g.beginPath(); g.moveTo(x+wid*0.2,y2+hei);
        g.lineTo(x+wid*rand(0.3,0.5),y2+hei*rand(0.2,0.6)); g.lineTo(x+wid*rand(0.6,0.9),y2+hei*rand(0.3,0.8));
        g.lineTo(x+wid,y2+hei); g.fill(); }
      else if (r>0.68){ g.fillStyle="#4a3520"; g.save(); g.translate(x+wid/2,y2+hei/2);
        for (var pl=-1;pl<=1;pl++){ g.rotate(rand(-0.12,0.12)); g.fillRect(-wid/2-6,pl*hei*0.3-9,wid+12,18); }
        g.restore(); }
      g.fillStyle="#524d44"; g.fillRect(x+wid/2-3,y2,6,hei); g.fillRect(x,y2+hei*0.42,wid,5);
      g.fillStyle="#8a8375"; g.fillRect(x-10,y2+hei+5,wid+20,8);
      g.fillStyle="rgba(0,0,0,.5)"; g.fillRect(x-10,y2+hei+13,wid+20,6);
    }
    var gr2=g.createLinearGradient(0,h*0.72,0,h);
    gr2.addColorStop(0,"rgba(0,0,0,0)"); gr2.addColorStop(1,"rgba(0,0,0,.68)");
    g.fillStyle=gr2; g.fillRect(0,0,w,h);
  },1,1);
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
texAsphalt = canvasTex(1024,1024,function(g,w,h){
  g.fillStyle = "#303133"; g.fillRect(0,0,w,h);
  soft(g,w,h,70,["rgba(12,12,14,.5)","rgba(70,70,68,.28)","rgba(52,44,34,.3)"],30,150);
  speckle(g,w,h,42000,["#151618","#3e4043","#55575a","#222325","#6a6a64","#4b453c"],1,3.4);
  for (var p=0;p<7;p++){                                   /* repair patches */
    var px=rand(40,w-200), py=rand(40,h-160), pw=rand(60,190), ph=rand(40,120);
    g.fillStyle="rgba(16,16,18,.55)"; g.fillRect(px,py,pw,ph);
    g.strokeStyle="rgba(5,5,6,.8)"; g.lineWidth=2.5; g.strokeRect(px,py,pw,ph);
  }
  for (var i=0;i<34;i++) crack(g,rand(0,w),rand(0,h),rand(0,6.3),rand(3,11),rand(1,2.8));
  soft(g,w,h,18,["rgba(4,4,5,.65)"],8,40);                  /* oil */
}, 15, 15);
texAsphalt.anisotropy=8;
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
