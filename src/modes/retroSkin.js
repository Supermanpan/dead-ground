/* The early-2000s shooter look for Duneside: chunky low-resolution sandstone, sand,
   framed wooden crates and plank doors. Every texture is painted here by us. */
import * as THREE from "three";
import { canvasTex } from "../render/textures.js";

function grain(g,w,h,cols,n,size){
  for (var i=0;i<n;i++){
    g.fillStyle=cols[i%cols.length];
    g.fillRect(Math.floor(Math.random()*w),Math.floor(Math.random()*h),size,size);
  }
}
function pixelated(t){
  t.magFilter=THREE.NearestFilter;
  return new THREE.MeshStandardMaterial({map:t,roughness:1,metalness:0});
}
/* courses of blocks, each a slightly different stone */
function blocks(base,rows,perRow){
  return pixelated(canvasTex(128,128,function(g,w,h){
    var bh=h/rows, bw=w/perRow;
    g.fillStyle="#8d7248"; g.fillRect(0,0,w,h);
    for (var r=0;r<rows;r++) for (var i=-1;i<perRow;i++){
      g.fillStyle="hsl("+base[0]+","+base[1]+"%,"+(base[2]+Math.random()*7-3)+"%)";
      g.fillRect(i*bw+(r%2)*bw/2+1,r*bh+1,bw-2,bh-2);
    }
    grain(g,w,h,["rgba(90,66,36,.22)","rgba(255,232,180,.18)"],1500,2);
  }));
}
function crate(){
  return pixelated(canvasTex(128,128,function(g,w,h){
    g.fillStyle="#9a6b34"; g.fillRect(0,0,w,h);
    for (var x=0;x<w;x+=21){ g.fillStyle="rgba(60,36,14,.55)"; g.fillRect(x,0,2,h); }
    grain(g,w,h,["rgba(60,36,14,.35)","rgba(214,164,96,.28)"],900,2);
    g.strokeStyle="#6b4520"; g.lineWidth=15;
    g.beginPath(); g.moveTo(10,h-10); g.lineTo(w-10,10); g.stroke();
    g.strokeRect(8,8,w-16,h-16);
    g.strokeStyle="#3f280f"; g.lineWidth=2; g.strokeRect(1,1,w-2,h-2); g.strokeRect(16,16,w-32,h-32);
    g.fillStyle="#2c2c2c";
    [[8,8],[w-11,8],[8,h-11],[w-11,h-11]].forEach(function(p){ g.fillRect(p[0],p[1],3,3); });
  }));
}
function planks(){
  return pixelated(canvasTex(128,128,function(g,w,h){
    g.fillStyle="#7a5128"; g.fillRect(0,0,w,h);
    for (var x=0;x<w;x+=18){ g.fillStyle="#3c2712"; g.fillRect(x,0,3,h); }
    grain(g,w,h,["rgba(50,30,10,.4)","rgba(190,140,80,.25)"],1100,2);
    g.fillStyle="#4a4a48"; g.fillRect(0,22,w,9); g.fillRect(0,h-31,w,9);
  }));
}

export function retroSkin(size){
  var sand=canvasTex(128,128,function(g,w,h){
    g.fillStyle="#c2a46c"; g.fillRect(0,0,w,h);
    grain(g,w,h,["rgba(120,92,50,.35)","rgba(240,214,154,.35)","rgba(150,122,78,.3)"],2600,2);
    grain(g,w,h,["#94794c","#d8bd86"],50,4);
  },size/4,size/4);
  var walls=[blocks([38,42,62],6,3),blocks([35,40,56],6,3),blocks([42,46,69],4,2)];
  var mats={sand:pixelated(sand),walls:walls,low:blocks([36,36,52],4,2),crate:crate(),door:planks(),
    trim:new THREE.MeshStandardMaterial({color:0xd9c292,roughness:1})};
  /* a box whose texture repeats every "tile" metres on all six faces; tile 0 = once per face */
  function geo(w,h,d,tile){
    var g=new THREE.BoxGeometry(w,h,d);
    if (tile){
      var uv=g.attributes.uv, faces=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
      for (var i=0;i<uv.count;i++){
        var f=faces[Math.floor(i/4)];
        uv.setXY(i,uv.getX(i)*f[0]/tile,uv.getY(i)*f[1]/tile);
      }
    }
    return g;
  }
  mats.geo=geo;
  return mats;
}
