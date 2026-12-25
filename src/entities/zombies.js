import { forgetHit, warmHit } from "../combat/bodyHit.js";
import { cloneBody, loadModels } from "../render/models.js";
import * as THREE from "three";
import { S } from "../core/state.js";
import { REDUCED, choice, clamp, lerp, rand, randi } from "../core/utils";
import { box, camera, cyl, mesh, renderer, scene, sph } from "../render/renderer.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { sfx } from "../audio/gunSounds.js";
import { canvasTex, glowSprite, speckle } from "../render/textures.js";

export var SKIN_TONES, SHIRTS, PANTS, _matCache;

/* A simple jointed segment, used by the co-op teammate avatars. */
export function limb(r1,r2,len,mat){
  var pivot=new THREE.Group();
  mesh(cyl(r2,r1,len,10),mat,0,-len/2,0,pivot);
  mesh(sph(r1*0.96,10),mat,0,0,0,pivot);
  return pivot;
}
/* ---- textures: near-white so each zombie's own colour tints them ---- */
var skinTex, clothTex;
function textures(){
  if (skinTex) return;
  skinTex=canvasTex(256,256,function(c,w,h){
    c.fillStyle="#d9d6cc"; c.fillRect(0,0,w,h);
    function blot(n,color,r0,r1){
      for (var i=0;i<n;i++){
        var x=rand(0,w), y=rand(0,h), r=rand(r0,r1);
        var g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,color); g.addColorStop(1,"rgba(0,0,0,0)");
        c.fillStyle=g; c.fillRect(x-r,y-r,r*2,r*2);
      }
    }
    blot(60,"rgba(90,100,70,.45)",8,34);
    blot(38,"rgba(96,60,90,.4)",6,26);
    blot(30,"rgba(255,250,235,.45)",5,20);
    blot(16,"rgba(70,20,14,.85)",2,9);
    c.strokeStyle="rgba(60,56,96,.35)";
    for (var v=0;v<34;v++){                       /* veins */
      var x=rand(0,w), y=rand(0,h); c.lineWidth=rand(0.5,1.6); c.beginPath(); c.moveTo(x,y);
      for (var j=0;j<6;j++){ x+=rand(-11,11); y+=rand(-4,13); c.lineTo(x,y); }
      c.stroke();
    }
    speckle(c,w,h,1500,["rgba(40,34,24,.6)","rgba(255,255,240,.5)"],1,2);
  },1,1);
  clothTex=canvasTex(256,256,function(c,w,h){
    c.fillStyle="#d6d6d6"; c.fillRect(0,0,w,h);
    c.lineWidth=1;
    for (var i=0;i<w;i+=3){
      c.strokeStyle="rgba(0,0,0,"+rand(0.05,0.22)+")";
      c.beginPath(); c.moveTo(i,0); c.lineTo(i,h); c.stroke();
      c.beginPath(); c.moveTo(0,i); c.lineTo(w,i); c.stroke();
    }
    for (var k=0;k<34;k++){                       /* grime */
      var x=rand(0,w), y=rand(0,h), r=rand(6,40);
      var g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,choice(["rgba(30,22,12,.55)","rgba(60,8,4,.7)","rgba(20,24,16,.45)"]));
      g.addColorStop(1,"rgba(0,0,0,0)");
      c.fillStyle=g; c.fillRect(x-r,y-r,r*2,r*2);
    }
    c.fillStyle="rgba(10,6,4,.85)";
    for (var t=0;t<9;t++){                        /* tears */
      var tx=rand(0,w), ty=rand(0,h);
      c.beginPath(); c.moveTo(tx,ty); c.lineTo(tx+rand(3,14),ty+rand(-4,6)); c.lineTo(tx+rand(-3,6),ty+rand(8,22)); c.fill();
    }
  },2,2);
}

/* ---- geometry helpers ---- */
var WHITE=[1,1,1], BLOOD=[0.62,0.09,0.06];
function paint(geo,fn){
  var p=geo.attributes.position, col=new Float32Array(p.count*3);
  for (var i=0;i<p.count;i++){
    var c=fn?fn(p.getX(i),p.getY(i),p.getZ(i)):WHITE;
    col[i*3]=c[0]; col[i*3+1]=c[1]; col[i*3+2]=c[2];
  }
  geo.setAttribute("color",new THREE.BufferAttribute(col,3));
  return geo;
}
/* A body segment built from elliptical cross-sections [y, rx, rz, zOffset]. */
function loft(rings,seg,lumps){
  var pos=[], uv=[], idx=[], n=rings.length, cols=seg+1;
  var phase=rand(0,6.3);
  rings.forEach(function(r,j){
    for (var i=0;i<=seg;i++){
      var a=i/seg*Math.PI*2;
      var k=1+(lumps||0)*(Math.sin(a*3+phase+j*1.7)*0.6+Math.sin(a*5-phase+j*2.9)*0.4);
      pos.push(Math.sin(a)*r[1]*k, r[0], Math.cos(a)*r[2]*k+(r[3]||0));
      uv.push(i/seg, r[0]*2.4);
    }
  });
  for (var j=0;j<n-1;j++) for (var i=0;i<seg;i++){
    var a0=j*cols+i, b0=(j+1)*cols+i;
    if (rings[1][0]<rings[0][0]) idx.push(a0,b0,a0+1, b0,b0+1,a0+1);
    else idx.push(a0,a0+1,b0, b0,a0+1,b0+1);
  }
  [0,n-1].forEach(function(j,end){             /* close both ends */
    var r=rings[j], centre=pos.length/3;
    pos.push(0,r[0],r[3]||0); uv.push(0.5,r[0]*2.4);
    var down=(rings[1][0]<rings[0][0]);
    for (var i=0;i<seg;i++){
      var a=j*cols+i, b=a+1;
      if ((end===0)!==down) idx.push(centre,b,a); else idx.push(centre,a,b);
    }
  });
  var g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function at(geo,x,y,z,rx,ry,rz){
  if (rx||ry||rz) geo.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx||0,ry||0,rz||0)));
  geo.translate(x,y,z); return geo;
}
function ball(r,x,y,z,sx,sy,sz){
  var g=new THREE.SphereGeometry(r,10,8); g.scale(sx||1,sy||1,sz||1); g.translate(x,y,z); return g;
}
function stick(r,len,x,y,z,rx,rz){ return at(new THREE.CapsuleGeometry(r,len,2,6),x,y,z,rx||0,0,rz||0); }
function tint(geo,c){ return paint(geo,function(){ return c; }); }
function merge(list){
  var out=mergeGeometries(list.map(function(g){ return g.index?g.toNonIndexed():g; }),false);
  list.forEach(function(g){ g.dispose(); });
  return out;
}
function bleeding(spots){
  return function(x,y,z){
    var v=0.92+Math.sin(x*61+y*43)*Math.sin(z*57)*0.08;
    for (var i=0;i<spots.length;i++){
      var s=spots[i], d=Math.hypot(x-s[0],y-s[1],z-s[2]);
      var edge=s[3]*(1+Math.sin(x*90+z*70+y*80)*0.35);
      if (d<edge) return d<edge*0.45?[0.34,0.04,0.03]:BLOOD;
    }
    return [v,v,v];
  };
}
function spots(n,x,y0,y1,z,r){
  var out=[];
  for (var i=0;i<n;i++) out.push([rand(-x,x),rand(y0,y1),rand(-z,z),rand(r*0.5,r)]);
  return out;
}

/* ---- head ---- */
function makeHead(scream){
  var g=new THREE.SphereGeometry(0.122,32,26), p=g.attributes.position;
  var bump=function(x,y,z,cx,cy,r){ return z>0?Math.exp(-((x-cx)*(x-cx)+(y-cy)*(y-cy))/(r*r)):0; };
  for (var i=0;i<p.count;i++){
    var x=p.getX(i)*0.87, y=p.getY(i)*1.12, z=p.getZ(i)*0.96;
    if (y<-0.02){ var k=clamp((-0.02-y)/0.12,0,1); x*=1-k*0.42; if (z<0) z*=1-k*0.5; }
    var eyes=bump(x,y,z,-0.043,0.022,0.024)+bump(x,y,z,0.043,0.022,0.024);
    z-=eyes*0.036;
    z+=bump(x,y,z,0,0.05,0.05)*0.011;                            /* brow */
    z+=bump(x,y,z,0,0.0,0.016)*0.03+bump(x,y,z,0,0.02,0.012)*0.014; /* nose */
    z-=(bump(x,y,z,-0.055,-0.045,0.028)+bump(x,y,z,0.055,-0.045,0.028))*0.018; /* hollow cheeks */
    x*=1+(bump(x,y,z,-0.07,-0.008,0.028)+bump(x,y,z,0.07,-0.008,0.028))*0.08;
    z-=bump(x*0.45,y,z,0,-0.058,0.017)*(scream?0.05:0.024);      /* mouth */
    p.setXYZ(i,x,y,z);
  }
  g.computeVertexNormals();
  var wound=[rand(-0.07,0.07),rand(-0.02,0.09),0.09,rand(0.015,0.034)];
  return paint(g,function(x,y,z){
    if (z>0.04){
      if (Math.hypot(Math.abs(x)-0.043,y-0.022)<0.024) return [0.32,0.22,0.22];
      if (Math.abs(x)<0.037&&Math.abs(y+0.058)<(scream?0.03:0.015)) return [0.16,0.02,0.02];
      if (y<-0.052&&Math.abs(x)<0.052+Math.sin(y*310)*0.014) return BLOOD; /* bloody chin */
    }
    if (Math.hypot(x-wound[0],y-wound[1],z-wound[2])<wound[3]) return BLOOD;
    return WHITE;
  });
}

/* Geometry is shared by every zombie of the same build, so a horde stays cheap. */
var geoCache={};
function bodyGeometry(bulk,variant,scream){
  var key=bulk+"/"+variant+"/"+(scream?1:0);
  if (geoCache[key]) return geoCache[key];
  var b=bulk, G={};
  var bone=[0.62,0.56,0.42], dark=[0.09,0.07,0.06], gore=[0.13,0.006,0.004];
  var hairCol=choice([[0.05,0.035,0.02],[0.13,0.08,0.04],[0.02,0.02,0.02],[0.2,0.18,0.15]]);

  G.pelvis=paint(loft([[-0.13,0.12*b,0.085*b],[-0.06,0.17*b,0.11*b],[0.05,0.165*b,0.11*b],[0.13,0.15*b,0.1*b]],16,0.03),
    bleeding(spots(3,0.15*b,-0.1,0.1,0.1*b,0.06)));
  var ragged=loft([[0.0,0.163*b,0.115*b],[0.08,0.148*b,0.103*b],[0.2,0.17*b,0.116*b,0.004],[0.32,0.208*b,0.133*b,0.008],
    [0.43,0.228*b,0.124*b],[0.5,0.19*b,0.1*b,-0.008],[0.545,0.08*b,0.065*b,-0.006]],22,0.05);
  var rp=ragged.attributes.position;
  for (var i=0;i<=22;i++) rp.setY(i,rp.getY(i)+(i%3===0?-0.055:(i%2?0.02:-0.01)));
  ragged.computeVertexNormals();
  G.torso=paint(ragged,bleeding(spots(6,0.18*b,0.04,0.46,0.13*b,0.09)));
  /* wounds: torn flesh, and on some of them bare ribs */
  var gut=[], side=Math.random()<0.5?-1:1;
  gut.push(tint(ball(0.062,side*0.08*b,0.19,0.092*b,1,1.3,0.28),gore));
  if (variant%2===0) for (var r=0;r<4;r++){
    var rib=new THREE.TorusGeometry(0.072,0.0085,5,12,1.9);
    gut.push(tint(at(rib,side*0.075*b,0.13+r*0.038,0.052*b,Math.PI/2,0,0.6),bone));
  }
  for (var w=0;w<3;w++) gut.push(tint(ball(rand(0.018,0.036),rand(-0.14,0.14)*b,rand(0.08,0.44),0.096*b,1,1.4,0.22),gore));
  G.gore=merge(gut);

  G.neck=paint(loft([[-0.06,0.065*b,0.062*b],[0.04,0.048*b,0.05*b],[0.13,0.052*b,0.052*b,0.008]],12,0.08),
    bleeding(spots(1,0.05,0,0.1,0.05,0.035)));

  var head=makeHead(scream);
  var jawY=scream?-0.15:-0.098;
  var jaw=loft([[0.018,0.052,0.05,0.022],[-0.008,0.047,0.052,0.026],[-0.028,0.026,0.03,0.042]],14,0.05);
  paint(jaw,function(x,y,z){ return y>0.006&&z>0.02?[0.14,0.02,0.02]:(z>0.05?BLOOD:WHITE); });
  at(jaw,0,jawY,0.006,scream?0.75:rand(0.12,0.4));
  var ears=[-1,1].map(function(s){ return paint(ball(0.028,s*0.108,0.008,-0.004,0.35,1,0.65)); });
  G.head=merge([head,jaw].concat(ears));

  var fine=[];
  for (var t=-3;t<=3;t++){                          /* broken teeth */
    var tz=0.092-Math.abs(t)*0.0042;
    if ((t+variant)%4!==0) fine.push(tint(at(new THREE.BoxGeometry(0.0095,rand(0.012,0.022),0.008),t*0.0105,-0.048,tz),bone));
    if ((t+variant)%3!==0) fine.push(tint(at(new THREE.BoxGeometry(0.009,rand(0.009,0.017),0.008),t*0.0098,jawY+0.024,tz-0.008),bone));
  }
  fine.push(tint(ball(0.036,0,scream?-0.085:-0.064,0.056,1,scream?1.3:0.5,0.6),[0.06,0,0]));
  if (variant!==3){                                 /* patchy hair */
    var hair=new THREE.SphereGeometry(0.129,24,12,0,Math.PI*2,0,Math.PI*(variant===1?0.56:0.44));
    var hp=hair.attributes.position;
    for (var h=0;h<hp.count;h++){
      var k=1+Math.sin(h*12.9)*0.035;
      hp.setXYZ(h,hp.getX(h)*0.9*k,hp.getY(h)*1.13*k,hp.getZ(h)*0.99*k);
    }
    hair.computeVertexNormals();
    fine.push(tint(at(hair,0,0.006,-0.012,-0.5),hairCol));
    if (variant===1) for (var lk=0;lk<9;lk++)
      fine.push(tint(stick(0.008,rand(0.08,0.16),Math.cos(lk/8*Math.PI)*0.1,-0.04,-0.075-Math.sin(lk/8*Math.PI)*0.035,rand(-0.2,0.2),rand(-0.2,0.2)),hairCol));
  }
  G.fine=merge(fine);

  G.upper=paint(loft([[0.045,0.025*b,0.025*b],[0.01,0.068*b,0.064*b],[-0.08,0.056*b,0.055*b],[-0.2,0.044*b,0.046*b],[-0.29,0.036*b,0.037*b],[-0.32,0.03*b,0.03*b]],12,0.07),
    bleeding(spots(2,0.05*b,-0.28,-0.04,0.05*b,0.055)));

  /* forearm, hand and curled fingers in one piece */
  var parts=[paint(loft([[0.02,0.036*b,0.036*b],[-0.06,0.047*b,0.043*b],[-0.17,0.033*b,0.029*b],[-0.265,0.024*b,0.019*b]],12,0.08),
      bleeding(spots(3,0.04*b,-0.26,-0.05,0.04*b,0.05)))];
  var hand=bleeding(spots(2,0.035,-0.4,-0.3,0.03,0.05));
  parts.push(paint(loft([[-0.255,0.026*b,0.018*b],[-0.3,0.042*b,0.019*b],[-0.34,0.04*b,0.015*b,0.006]],10),hand));
  for (var fi=0;fi<4;fi++){
    var fx=(fi-1.5)*0.021*b;
    parts.push(paint(stick(0.0092*b,0.036,fx,-0.36,0.012,-0.35,(fi-1.5)*0.07),hand));
    parts.push(paint(stick(0.0075*b,0.03,fx*1.1,-0.397,0.034,-0.85),hand));
    parts.push(tint(stick(0.0045,0.012,fx*1.13,-0.414,0.052,-0.95),dark));
  }
  parts.push(paint(stick(0.0105*b,0.04,0.043*b,-0.315,0.016,-0.45,0.6),hand));
  G.fore=merge(parts);

  G.thigh=paint(loft([[0.04,0.07*b,0.07*b],[-0.06,0.09*b,0.087*b],[-0.24,0.07*b,0.069*b],[-0.4,0.054*b,0.055*b],[-0.47,0.05*b,0.05*b]],14,0.05),
    bleeding(spots(3,0.08*b,-0.4,-0.04,0.08*b,0.07)));
  G.shin=paint(loft([[0.03,0.052*b,0.054*b],[-0.1,0.059*b,0.064*b,-0.008],[-0.28,0.04*b,0.042*b],[-0.4,0.033*b,0.035*b],[-0.45,0.037*b,0.04*b]],12,0.06),
    bleeding(spots(3,0.05*b,-0.4,-0.02,0.05*b,0.06)));
  var shoe=loft([[-0.488,0.05*b,0.12,0.045],[-0.455,0.056*b,0.125,0.046],[-0.425,0.049*b,0.095,0.025],[-0.385,0.042*b,0.05,0]],12);
  G.shoe=tint(shoe,choice([[0.075,0.055,0.04],[0.035,0.035,0.04],[0.12,0.08,0.05]]));
  Object.keys(G).forEach(function(k){ G[k].userData.shared=true; });
  geoCache[key]=G;
  return G;
}

export function sharedMat(color,rough,emissive,ei){
  var k=color+"_"+rough+"_"+(emissive||0);
  if (!_matCache[k]) _matCache[k]=new THREE.MeshStandardMaterial({
    color:color,roughness:rough,emissive:emissive||0x000000,emissiveIntensity:ei||1});
  _matCache[k].userData.shared=true;
  return _matCache[k];
}
function clothMat(color){
  var k="cloth"+color;
  if (!_matCache[k]) _matCache[k]=new THREE.MeshStandardMaterial({color:color,map:clothTex,bumpMap:clothTex,
    bumpScale:0.6,vertexColors:true,roughness:0.95,emissive:new THREE.Color(color).multiplyScalar(0.3),emissiveMap:clothTex});
  _matCache[k].userData.shared=true;
  return _matCache[k];
}
function detailMat(){
  if (!_matCache.detail){
    _matCache.detail=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.62});
    _matCache.detail.userData.shared=true;
  }
  return _matCache.detail;
}
function bulkOf(type){
  return type==="bloater"?1.7:type==="crawler"?1.05:type==="brute"?1.55:type==="runner"?0.86:
    type==="armored"?1.38:type==="spitter"?1.22:type==="exploder"?1.12:
    (type==="stalker"||type==="leaper")?0.8:type==="screamer"?0.84:1;
}
var TYPES=["walker","runner","crawler","screamer","spitter","exploder","leaper","bloater","armored","stalker","brute"];
/* Frees what belongs to one zombie alone. Shared bodies and materials stay. */
export function removeZombie(m){
  scene.remove(m.group);
  m.group.traverse(function(o){
    if (o.geometry&&!o.isSprite&&!o.geometry.userData.shared) o.geometry.dispose();
    if (o.material&&!o.material.userData.shared) o.material.dispose();
  });
}
/* Builds every body shape and shader before they are needed, a little at a time, so a
   new kind of zombie does not stall the game when it first appears. */
export function prewarmZombies(){
  loadModels("zombies",forgetHit).then(prewarmBodies);
}
function prewarmBodies(){
  textures();
  var jobs=[];
  TYPES.forEach(function(type){
    if (!cloneBody(type)) for (var v=0;v<4;v++) jobs.push(function(){ bodyGeometry(bulkOf(type),v,type==="screamer"); });
    /* kept, never disposed: that keeps the compiled shaders alive between waves */
    jobs.push(function(){
      var m=buildZombieMesh(type);
      renderer.compile(scene,camera); warmHit(type,m,m.shield?[m.shield]:[]);
      scene.remove(m.group);
    });
  });
  (function next(){
    var job=jobs.shift(); if (!job) return;
    job(); setTimeout(next,30);
  })();
}
/* ---- what every kind of body has, hand-built or modelled ---- */
function addShield(torsoG,part){
  /* a police riot shield: scarred black steel, a slit to look through, dried blood and a worn warning stripe */
  var shield=new THREE.Group(); shield.position.set(0,0.12,0.52); torsoG.add(shield);
  var face=shieldFace(), steel=sharedMat(0x3b4149,0.42,0x0c0e11,1);
  part(box(0.66,0.86,0.035),face,shield,true);
  part(box(0.36,0.085,0.04),sharedMat(0x0d1418,0.12,0x2f6f8a,0.9),shield).position.y=0.25;
  [[0.7,0.03,0,0.43],[0.7,0.03,0,-0.43],[0.03,0.88,-0.34,0],[0.03,0.88,0.34,0],[0.42,0.02,0,0.303],[0.42,0.02,0,0.197]].forEach(function(r){
    part(box(r[0],r[1],0.055),steel,shield).position.set(r[2],r[3],0);
  });
  return shield;
}
function shieldFace(){
  if (_matCache.shieldFace) return _matCache.shieldFace;
  var tex=canvasTex(512,512,function(c,w,h){
    c.fillStyle="#33383f"; c.fillRect(0,0,w,h);
    speckle(c,w,h,5000,["rgba(0,0,0,.35)","rgba(190,200,210,.12)"],1,3);
    c.save(); c.beginPath(); c.rect(0,h*0.60,w,h*0.10); c.clip();
    for (var i=-2;i<14;i++){
      c.fillStyle=i%2?"#15130f":"#a8851c"; c.beginPath();
      c.moveTo(i*44,h*0.60); c.lineTo(i*44+44,h*0.60); c.lineTo(i*44+4,h*0.70); c.lineTo(i*44-40,h*0.70); c.fill();
    }
    c.restore();
    function blot(n,css,r0,r1,x0,y0,sx,sy){
      for (var k=0;k<n;k++){
        var x=x0+rand(-sx,sx), y=y0+rand(-sy,sy), r=rand(r0,r1), g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,css); g.addColorStop(0.6,css); g.addColorStop(1,"rgba(0,0,0,0)"); c.fillStyle=g; c.fillRect(x-r,y-r,r*2,r*2);
      }
    }
    blot(26,"rgba(60,34,18,.5)",6,40,w/2,h/2,w/2,h/2);                /* rust */
    blot(40,"rgba(78,8,6,.8)",4,46,w*0.62,h*0.42,110,80);             /* blood, and what ran down from it */
    for (var d=0;d<16;d++){ c.fillStyle="rgba(70,7,5,.8)"; var dx=w*0.62+rand(-120,120); c.fillRect(dx,h*0.42,rand(2,7),rand(60,250)); }
    for (var s=0;s<70;s++){                                            /* scratches down to bare metal */
      c.strokeStyle="rgba(175,182,190,"+rand(0.15,0.55)+")"; c.lineWidth=rand(0.6,2.2);
      var x1=rand(0,w), y1=rand(0,h), an=rand(0,6.3), l=rand(12,90); c.beginPath(); c.moveTo(x1,y1); c.lineTo(x1+Math.cos(an)*l,y1+Math.sin(an)*l); c.stroke();
    }
    for (var q=0;q<9;q++){ var hx=rand(40,w-40), hy=rand(150,h-40);    /* bullet dents */
      c.fillStyle="rgba(170,176,182,.7)"; c.beginPath(); c.arc(hx,hy,9,0,7); c.fill(); c.fillStyle="#0b0b0c"; c.beginPath(); c.arc(hx,hy,5,0,7); c.fill(); }
  },1,1);
  var m=new THREE.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:1.2,roughness:0.5,metalness:0.35,emissive:0x5a5a5a,emissiveMap:tex});
  m.userData.shared=true; _matCache.shieldFace=m; return m;
}
function addScream(g){
  var halo=glowSprite("rgba(255,40,190,.9)",1.5,0.55); halo.position.y=1.9; g.add(halo);
  var rings=[0,1,2].map(function(){
    var r=new THREE.Mesh(new THREE.TorusGeometry(1,0.035,6,40),
      new THREE.MeshBasicMaterial({color:0xff4fc8,transparent:true,opacity:0,depthWrite:false,fog:false}));
    r.position.y=1.5; g.add(r); return r;
  });
  return {halo:halo,rings:rings};
}
function addBars(g){
  /* hp bar sprites */
  var hpBg=new THREE.Sprite(new THREE.SpriteMaterial({color:0x0a0a0a,transparent:true,opacity:0.65,depthWrite:false}));
  hpBg.scale.set(0.95,0.11,1); hpBg.position.y=1.98; hpBg.visible=false; g.add(hpBg);
  var hpFg=new THREE.Sprite(new THREE.SpriteMaterial({color:0x9be33d,transparent:true,opacity:0.95,depthWrite:false}));
  hpFg.scale.set(0.9,0.07,1); hpFg.position.y=1.98; hpFg.visible=false; g.add(hpFg);

  return [hpBg,hpFg];
}
function sizeOf(type){
  return type==="crawler"?0.55:type==="bloater"?1.18:type==="brute"?1.34:(type==="runner"?0.96:(type==="armored"?1.14:
    type==="screamer"?1.09:(type==="exploder"?0.96:rand(0.95,1.05))));
}
/* A body made in Blender. One material of its own, so hits and status effects can tint it. */
function modelledZombie(type){
  var body=cloneBody(type); if (!body) return null;
  var g=new THREE.Group(), j=body.joints, own=null, casters=[], fine=[], extra=null;
  g.add(body.root);
  body.root.traverse(function(o){
    if (!o.isMesh) return;
    var name=o.name.split("_")[1];
    o.receiveShadow=true;
    if (name==="hair"){ o.userData.noHit=true; fine.push(o); return; }
    if (name==="eyes"){ o.material=eyeMat(type,o.material); return; }
    if (name==="extra"){
      o.material=o.material.clone(); o.material.userData={};
      o.material.emissive.set(0xffffff); o.material.emissiveMap=o.material.map; o.material.emissiveIntensity=0.8;
      extra=o; return;
    }
    if (!own){
      own=o.material.clone(); own.userData={};
      own.color.setHSL(rand(0.02,0.12),rand(0,0.12),rand(0.88,1)).multiplyScalar(1.3);
      /* a little self-light, so they read against the dark city */
      own.userData.glow=new THREE.Color(0xffffff).multiplyScalar(type==="stalker"?0.14:0.32);
      own.emissive.copy(own.userData.glow); own.emissiveMap=own.map;
      if (type==="stalker"){ own.transparent=true; own.opacity=0.55; }
    }
    o.material=own;
    if (name!=="neck"){ o.castShadow=true; casters.push(o); }
  });
  function part(geo,mat,parent,shadow){
    var m=new THREE.Mesh(geo,mat); m.castShadow=!!shadow; m.receiveShadow=true; parent.add(m); return m;
  }
  if (type==="crawler") j.head.scale.setScalar(1.55);
  var shield=type==="armored"?addShield(j.torso,part):null;
  var scream=type==="screamer"?addScream(g):null, bars=addBars(g), scale=sizeOf(type);
  /* boss colours go to "shirt" as well; here the skin carries the whole body */
  var shirt=new THREE.MeshStandardMaterial(); shirt.userData.glow=new THREE.Color(0);
  g.scale.setScalar(scale); scene.add(g);
  return {casters:casters,fine:fine,group:g,hips:j.hips,torsoG:j.torso,neckG:j.neck,headG:j.head,
    armL:{sh:j.upperL,el:j.foreL},armR:{sh:j.upperR,el:j.foreR},legL:{hip:j.thighL,knee:j.shinL},legR:{hip:j.thighR,knee:j.shinR},
    extra:extra,modelled:true,shield:shield,mats:{skin:own,shirt:shirt,pants:own},scream:scream,hpBg:bars[0],hpFg:bars[1],scale:scale};
}
function eyeMat(type,from){
  var k="eyes"+type;
  if (!_matCache[k]){
    _matCache[k]=from.clone(); _matCache[k].userData={shared:true};
    _matCache[k].emissive.set(EYES[type]||0xffffff); _matCache[k].emissiveMap=from.map; _matCache[k].emissiveIntensity=1.3;
  }
  return _matCache[k];
}
var EYES={spitter:0xc8ff6a,leaper:0xffd75e,stalker:0xc08cff,exploder:0xffa04a,brute:0xff7a5a,armored:0xff7a5a,runner:0xffb0a0};
export function buildZombieMesh(type){
  var made=modelledZombie(type); if (made) return made;
  textures();
  var brute=type==="brute", runner=type==="runner";
  var baby=type==="crawler", bloat=type==="bloater";
  var bulk=bulkOf(type);
  var skinCol=choice(SKIN_TONES), shirtCol=choice(SHIRTS);
  if (type==="spitter"){ skinCol=0x8cbc5a; shirtCol=0x56682f; }
  if (type==="exploder"){ skinCol=0xc49a6c; shirtCol=0x8a4a26; }
  if (type==="screamer"){ skinCol=0xfff0f8; shirtCol=0xff1fb4; }
  if (type==="stalker"){ skinCol=0x66667e; shirtCol=0x2c2c3a; }
  if (type==="leaper"){ skinCol=0xbcae7e; shirtCol=0x6a5238; }
  if (type==="armored"){ shirtCol=0x505c6c; }
  if (baby){ skinCol=0xd2b4a8; shirtCol=0xb9c2c4; }
  if (bloat){ skinCol=0xa7a36a; shirtCol=0x4d4a35; }
  var G=bodyGeometry(bulk,randi(0,3),type==="screamer");
  /* per-zombie materials: hits and status effects tint them */
  var skin=new THREE.MeshStandardMaterial({color:skinCol,map:skinTex,bumpMap:skinTex,bumpScale:0.9,
    vertexColors:true,roughness:0.66,metalness:0});
  var shirt=new THREE.MeshStandardMaterial({color:shirtCol,map:clothTex,bumpMap:clothTex,bumpScale:0.7,
    vertexColors:true,roughness:0.94});
  if (type==="stalker"){
    skin.transparent=true; skin.opacity=0.55;
    shirt.transparent=true; shirt.opacity=0.55;
  }
  /* lifted colours plus a touch of self-light, so they read against the dark city */
  [skin,shirt].forEach(function(m){
    m.color.multiplyScalar(1.3);
    m.userData.glow=m.color.clone().multiplyScalar(type==="screamer"?0.55:0.34);
    m.emissive.copy(m.userData.glow); m.emissiveMap=m.map;
  });
  var pants=clothMat(baby?0xb9c2c4:choice(PANTS));
  var detail=detailMat();
  var g=new THREE.Group();
  function part(geo,mat,parent,shadow){
    var m=new THREE.Mesh(geo,mat); m.castShadow=!!shadow; m.receiveShadow=true;
    parent.add(m); return m;
  }
  var hips=new THREE.Group(); hips.position.y=0.98; g.add(hips);
  part(G.pelvis,pants,hips,true);
  var torsoG=new THREE.Group(); torsoG.position.y=0.04; hips.add(torsoG);
  part(G.torso,shirt,torsoG,true);
  var gore=part(G.gore,detail,torsoG);

  var neckG=new THREE.Group(); neckG.position.y=0.52; torsoG.add(neckG);
  part(G.neck,skin,neckG);
  var headG=new THREE.Group(); headG.position.y=0.15; neckG.add(headG);
  part(G.head,skin,headG,true);
  var fineMesh=part(G.fine,detail,headG);
  if (type==="spitter"){
    var throat=mesh(sph(0.085,14),
      new THREE.MeshStandardMaterial({color:0x7ee63a,emissive:0x3d8a12,emissiveIntensity:1.7,roughness:0.35}),
      0,-0.02,0.04,neckG);
    throat.scale.set(1,1.25,0.9);
  }
  /* sunken glowing eyes */
  var eyeCol=type==="spitter"?0x7ee63a:(type==="leaper"?0xffd75e:
    type==="screamer"?0xffffff:(type==="stalker"?0xb46bff:
    type==="exploder"?0xff9a3d:0xff2a18));
  var eyeM=sharedMat(0x2a0806,0.25,eyeCol,1.6);
  [-0.043,0.043].forEach(function(xo){
    part(sph(0.012,10),eyeM,headG).position.set(xo,0.022,0.079);
  });

  /* arms: shoulders -> upper -> elbow -> forearm -> hand */
  function makeArm(side){
    var sh=new THREE.Group();
    sh.position.set(side*0.235*bulk,0.45,0); torsoG.add(sh);
    part(G.upper,Math.random()<0.6?shirt:skin,sh);
    var el=new THREE.Group(); el.position.y=-0.3; sh.add(el);
    var fore=part(G.fore,skin,el);
    fore.scale.x=side;
    return {sh:sh,el:el};
  }
  var armL=makeArm(-1), armR=makeArm(1);

  /* legs */
  function makeLeg(side){
    var hip=new THREE.Group();
    hip.position.set(side*0.095*bulk,-0.06,0); hips.add(hip);
    part(G.thigh,pants,hip,true);
    var knee=new THREE.Group(); knee.position.y=-0.44; hip.add(knee);
    part(G.shin,Math.random()<0.7?pants:skin,knee);
    part(G.shoe,detail,knee);
    return {hip:hip,knee:knee};
  }
  var legL=makeLeg(-1), legR=makeLeg(1);

  /* type silhouettes */
  var extra=null, shield=null;
  if (type==="spitter"){
    var sac=mesh(sph(0.27,20),
      new THREE.MeshStandardMaterial({color:0x6ec81e,emissive:0x2e6a0a,emissiveIntensity:1.5,roughness:0.3}),
      0,0.34,-0.22,torsoG);
    sac.scale.set(1.05,1.3,0.8); extra=sac;
    var belly=mesh(sph(0.21,18),skin,0,0.1,0.08,torsoG);
    belly.geometry=paint(belly.geometry.clone());
    belly.scale.set(1,1.15,0.75);
  }
  if (type==="exploder"){
    var core=mesh(sph(0.2,20),
      new THREE.MeshStandardMaterial({color:0xff7a2e,emissive:0xcc4408,emissiveIntensity:2.2,roughness:0.3}),
      0,0.22,0.11,torsoG);
    core.scale.set(1,1.25,0.85); extra=core;
    [[-0.2,0.47,-0.11,0.1],[0.19,0.4,-0.13,0.08],[0.12,0.52,0.05,0.06],[-0.1,0.12,-0.14,0.07]].forEach(function(p){
      mesh(sph(p[3],12),core.material,p[0],p[1],p[2],torsoG).castShadow=false;
    });
  }
  if (type==="armored"){
    var plateMat=new THREE.MeshStandardMaterial({color:0x59636e,roughness:0.34,metalness:0.88});
    var vest=part(loft([[0.02,0.18*bulk,0.135*bulk],[0.2,0.2*bulk,0.15*bulk],[0.36,0.235*bulk,0.165*bulk],[0.48,0.22*bulk,0.14*bulk]],18),plateMat,torsoG,true);
    [-0.34,0.34].forEach(function(xo){
      var pad=mesh(sph(0.13,16),plateMat,xo,0.49,0,torsoG);
      pad.scale.set(1,0.66,1.1);
    });
    var helm=part(new THREE.SphereGeometry(0.152,22,14,0,Math.PI*2,0,Math.PI*0.56),plateMat,headG,true);
    helm.position.set(0,0.022,-0.008); helm.scale.set(0.96,1.1,1.04);
    part(box(0.19,0.03,0.025),sharedMat(0x0a0a0a,0.4,0xff2a18,1.4),headG).position.set(0,0.022,0.132);
    shield=addShield(torsoG,part);
    extra=vest;
  }
  if (type==="leaper"){
    [armL,armR].forEach(function(arm){
      for (var c=0;c<3;c++){
        var claw=mesh(cyl(0.001,0.011,0.17,6),sharedMat(0xd8d0b0,0.4),
          (c-1)*0.03,-0.45,0.085,arm.el);
        claw.rotation.x=-0.7;
      }
    });
  }
  if (type==="stalker"){
    var shroud=mesh(cyl(0.22,0.36,0.85,14),
      new THREE.MeshStandardMaterial({color:0x14141f,transparent:true,opacity:0.5,roughness:1}),
      0,0.08,-0.06,torsoG);
    shroud.castShadow=false; extra=shroud;
  }
  var scream=null;
  if (type==="screamer"){                      /* tall pink crest, halo and sound rings */
    var spikeMat=sharedMat(0xff1fb4,0.4,0xff1fb4,1.6);
    for (var k=-3;k<=3;k++){
      var sp=part(cyl(0.001,0.03,0.34-Math.abs(k)*0.05,6),spikeMat,headG);
      sp.position.set(k*0.035,0.21-Math.abs(k)*0.015,-0.02); sp.rotation.z=-k*0.16;
    }
    scream=addScream(g);
  }
  if (baby) headG.scale.setScalar(1.55);                /* big head, small body */
  if (bloat){
    var gutM=new THREE.MeshStandardMaterial({color:0xb9b56e,emissive:0x3a3608,roughness:0.4,map:skinTex});
    var gutBall=mesh(sph(0.34,22),gutM,0,0.17,0.09,torsoG); gutBall.scale.set(1.15,1.05,0.95); extra=gutBall;
    [[-0.19,0.28,0.33,0.08],[0.16,0.08,0.37,0.07],[0.05,0.33,0.35,0.05]].forEach(function(p){
      mesh(sph(p[3],10),gutM,p[0],p[1],p[2],torsoG).castShadow=false;
    });
  }
  var bars=addBars(g), scale=sizeOf(type);
  g.scale.setScalar(scale);
  scene.add(g);
  var casters=[];
  g.traverse(function(o){ if (o.isMesh&&o.castShadow) casters.push(o); });
  return {casters:casters,fine:[gore,fineMesh],group:g,hips:hips,torsoG:torsoG,neckG:neckG,headG:headG,
    armL:armL,armR:armR,legL:legL,legR:legR,extra:extra,shield:shield,
    mats:{skin:skin,shirt:shirt,pants:pants},scream:scream,hpBg:bars[0],hpFg:bars[1],scale:scale};
}
/* On all fours: torso level, knees and hands on the ground, head up at you. */
function poseCrawler(m,z,t,gait,atk){
  var s=Math.sin(t*1.7)*0.45*Math.min(1,gait+0.2);
  m.hips.position.y=0.44+Math.abs(Math.sin(t*1.7))*0.03;
  m.hips.rotation.set(1.35,Math.sin(t*1.7)*0.14,0);
  m.torsoG.rotation.set(0.05,Math.sin(t*1.7)*0.08,0);
  m.neckG.rotation.x=-1.0;
  m.headG.rotation.set(-0.25,Math.sin(t*0.5+z.seed)*0.25,z.headTilt);
  m.legL.hip.rotation.x=-1.35+s; m.legR.hip.rotation.x=-1.35-s;
  m.legL.knee.rotation.x=1.55; m.legR.knee.rotation.x=1.55;
  m.armL.sh.rotation.set(-1.75-s-atk*0.8,0,0.18); m.armR.sh.rotation.set(-1.75+s-atk*0.8,0,-0.18);
  m.armL.el.rotation.x=-0.2; m.armR.el.rotation.x=-0.2;
}
export function animateZombie(z,dt){
  var m=z.mesh, t=z.animT;
  var dist=Math.hypot(camera.position.x-z.pos.x,camera.position.z-z.pos.z);
  var near=dist<22;
  if (m.near!==near){
    m.near=near;
    m.casters.forEach(function(c){ c.castShadow=near; });
  }
  m.fine.forEach(function(f){ f.visible=dist<32; });
  var spd=z.currentSpeed||0;
  var gait=clamp(spd/2.2,0,2.1);
  var frozen=z.frozenT>0||z.stunT>0;
  /* a scream starting: heard, and felt through the screen, more the closer it is */
  if (z.screamAnim>0&&!z.screaming&&!z.dead){
    z.screaming=true;
    sfx.scream();
    var sd=Math.hypot(S.player.pos.x-z.pos.x,S.player.pos.z-z.pos.z);
    if (sd<34&&!REDUCED){
      S.G.screamT=1.6; S.G.screamPower=clamp(1.25-sd/34,0.3,1);
    }
  } else if (z.screamAnim<=0) z.screaming=false;
  if (m.scream){
    var loud=z.screamAnim>0&&!z.dead;
    m.scream.halo.visible=!z.dead;
    m.scream.halo.scale.setScalar((loud?3.4:1.5)+Math.sin(S.perfNow*(loud?18:4))*0.25);
    m.scream.rings.forEach(function(r,i){
      var k=(S.perfNow*1.6+i/3)%1;
      r.visible=loud; r.scale.setScalar(0.3+k*3.2); r.material.opacity=(1-k)*0.85;
    });
  }
  var swing=Math.sin(t)*0.62*gait;
  var dead=z.dead;
  if (dead){
    z.deathT+=dt;
    var f=clamp(z.deathT*2.6,0,1);
    var ease=1-Math.pow(1-f,3);
    m.group.rotation.x=-ease*Math.PI/2*0.96*z.deathDir;
    m.group.position.y=z.pos.y+Math.sin(ease*Math.PI)*0.12;
    if (z.deathT>3.2) m.group.position.y=z.pos.y-((z.deathT-3.2)*0.35);
    m.armL.sh.rotation.x=lerp(m.armL.sh.rotation.x,-0.4,dt*5);
    m.armR.sh.rotation.x=lerp(m.armR.sh.rotation.x,-2.4,dt*5);
    return;
  }
  /* legs shamble */
  m.legL.hip.rotation.x=swing;
  m.legR.hip.rotation.x=-swing;
  m.legL.knee.rotation.x=Math.max(0,-Math.sin(t-0.6))*0.85*gait+0.06;
  m.legR.knee.rotation.x=Math.max(0,Math.sin(t-0.6))*0.85*gait+0.06;
  /* hips bob + sway */
  m.hips.position.y=0.98+Math.abs(Math.sin(t))*0.045*gait-(z.type==="brute"?0.05:0)
    -(z.type==="leaper"?0.2:0)-(z.leapState==="windup"?0.22:0);
  m.hips.rotation.z=Math.sin(t)*0.07*(z.type==="brute"?1.6:1);
  m.hips.rotation.y=Math.sin(t)*0.1;
  /* torso hunch */
  var hunch=z.type==="runner"?0.42:(z.type==="brute"?0.3:
    z.type==="leaper"?0.68:(z.type==="spitter"?0.46:
    z.type==="screamer"?(z.screamAnim>0?-0.32:0.16):
    z.type==="stalker"?0.5:0.24));
  m.torsoG.rotation.x=hunch+Math.sin(t*2)*0.03;
  m.torsoG.rotation.z=Math.sin(t)*0.06;
  /* head: tilted, twitchy */
  m.neckG.rotation.x=-hunch*0.75;
  m.headG.rotation.z=z.headTilt+Math.sin(t*0.7+z.seed)*0.08;
  m.headG.rotation.y=Math.sin(t*0.45+z.seed*2)*0.22;
  if (Math.random()<dt*0.7) z.headTilt=rand(-0.42,0.42);
  /* arms reaching for you */
  var reach=z.type==="runner"?-0.85:(z.type==="leaper"?-0.35:
    z.type==="screamer"?(z.screamAnim>0?-2.5:-0.7):
    z.type==="spitter"?-0.55:z.type==="stalker"?-0.45:-1.32);
  var atk=z.attackAnim>0?Math.sin((1-z.attackAnim/0.42)*Math.PI):0;
  if (z.type==="crawler"){ poseCrawler(m,z,t,gait,atk); return; }
  m.armL.sh.rotation.x=reach+Math.sin(t+z.seed)*0.13-atk*0.9;
  m.armR.sh.rotation.x=reach+Math.cos(t*0.9+z.seed)*0.13-atk*1.15;
  m.armL.sh.rotation.z=0.24+Math.sin(t*0.8)*0.07;
  m.armR.sh.rotation.z=-0.24-Math.cos(t*0.8)*0.07;
  m.armL.el.rotation.x=-0.32+Math.sin(t*1.3+z.seed)*0.16-atk*0.4;
  m.armR.el.rotation.x=-0.32+Math.cos(t*1.2+z.seed)*0.16-atk*0.5;
  if (z.type==="armored"){                      /* both hands on the back of the shield, shoving with it */
    m.armL.sh.rotation.x=m.armR.sh.rotation.x=-0.2-atk*0.35;
    m.armL.el.rotation.x=m.armR.el.rotation.x=-1.0;
    if (m.shield) m.shield.position.z=0.52+atk*0.14;
  }
  if (frozen){
    m.armL.sh.rotation.x+=Math.sin(S.perfNow*40)*0.012;
    m.headG.rotation.z+=Math.sin(S.perfNow*34)*0.015;
  }
  if (m.extra&&(z.type==="exploder"||z.type==="spitter")){
    var pulse=1+Math.sin(S.perfNow*(z.fuseT>0?26:6)+z.seed)*0.13;
    if (m.modelled) m.extra.scale.setScalar(pulse); else m.extra.scale.set(pulse,pulse*1.25,pulse*0.85);
    var dim=m.modelled?0.55:1;
    if (z.fuseT>0&&Math.sin(S.perfNow*30)>0.2)
      m.extra.material.emissiveIntensity=4.2*dim;
    else if (z.type==="exploder") m.extra.material.emissiveIntensity=2.2*dim;
  }
  if (z.type==="stalker"){
    var flick=0.42+Math.sin(S.perfNow*3.1+z.seed*4)*0.16;
    m.mats.skin.opacity=flick; m.mats.shirt.opacity=flick;
  }
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initEntitiesZombies() {

/* ============================== zombies ============================== */
SKIN_TONES = [0xaab690,0x99a684,0xbcc0a0,0x8e9c7a,0xc4ba9c,0xa4a288];
SHIRTS = [0x6e6252,0x4f6072,0x86483f,0x56684a,0x807a70,0x465766,0x947a52,0xa8a49a];
PANTS = [0x454a56,0x57503f,0x3a4a5a,0x605444,0x34383f];
_matCache = {};
}
