/* The ruined city: gutted buildings, rubble, wrecks and a broken skyline.
   Static pieces are merged per material so hundreds of them cost a few draw calls. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { choice, rand } from "../core/utils";
import { canvasTex, crack, glowSprite, soft, speckle, texConcrete, texRust } from "../render/textures.js";
import { addObstacle, scene } from "../render/renderer.js";
import { addModel } from "../render/models.js";

var bins, mats;
var FLOOR=3.4;

function masonryTex(base, brick){
  var t=canvasTex(512,512,function(g,w,h){
    g.fillStyle=base; g.fillRect(0,0,w,h);
    if (brick){
      for (var y=0;y<h;y+=16) for (var x=((y/16)%2)*-20;x<w;x+=40){
        g.fillStyle=choice(["rgba(0,0,0,.24)","rgba(0,0,0,.08)","rgba(255,200,160,.12)","rgba(120,40,20,.22)"]);
        g.fillRect(x+1,y+1,38,14);
        g.fillStyle="rgba(200,190,175,.3)"; g.fillRect(x,y,40,1.5); g.fillRect(x,y,1.5,16);
      }
    }
    speckle(g,w,h,5000,["rgba(0,0,0,.45)","rgba(255,235,215,.24)"],1,4);
    soft(g,w,h,40,["rgba(0,0,0,.45)","rgba(70,55,40,.3)","rgba(200,190,170,.12)"],20,90);
    for (var i=0;i<14;i++) crack(g,rand(0,w),rand(0,h),rand(0,6.3),rand(3,8),rand(1,2.5));
  },1/7,1/7);
  t.anisotropy=4;
  return t;
}
function makeMaterials(){
  function lit(map,color){   /* a little self-light keeps shadowed faces readable */
    return new THREE.MeshStandardMaterial({map:map,color:color||0xffffff,roughness:0.95,
      bumpMap:map,bumpScale:2,emissive:0x1d1a1a,emissiveMap:map});
  }
  var slab=texConcrete.clone(); slab.repeat.set(0.3,0.3); slab.needsUpdate=true;
  mats={
    brick:lit(masonryTex("#7c5443",true)),
    plaster:lit(masonryTex("#8b857a",false)),
    ochre:lit(masonryTex("#8f7a5c",false)),
    slab:lit(slab,0xa8a49c),
    dark:new THREE.MeshStandardMaterial({color:0x14110f,roughness:1}),
    rebar:new THREE.MeshStandardMaterial({color:0x4a2c1c,roughness:0.7,metalness:0.6}),
    rust:new THREE.MeshStandardMaterial({map:texRust,roughness:0.9,metalness:0.3}),
    wood:new THREE.MeshStandardMaterial({color:0x5c4630,roughness:0.95})
  };
  Object.keys(mats).forEach(function(k){ mats[k].userData.metres=true; });   /* texture scale is in metres */
  bins={}; Object.keys(mats).forEach(function(k){ bins[k]=[]; });
}
var m4=new THREE.Matrix4(), q=new THREE.Quaternion(), eu=new THREE.Euler(), v=new THREE.Vector3(), one=new THREE.Vector3(1,1,1);
/* queue a geometry at a position/rotation, optionally inside a parent transform */
export function put(key,geo,x,y,z,rx,ry,rz,parent){
  var g=geo.index?geo.toNonIndexed():geo.clone();
  eu.set(rx||0,ry||0,rz||0); q.setFromEuler(eu); v.set(x,y,z);
  g.applyMatrix4(m4.compose(v,q,one));
  if (parent) g.applyMatrix4(parent);
  bins[key].push(g);
}
export function boxG(w,h,d){ return new THREE.BoxGeometry(w,h,d); }

/* The broken top edge of a wall: heights at points from left to right. */
function jaggedTop(width,height,damage){
  var pts=[], x=0, level=height*rand(1-damage,1);
  while (x<width){
    pts.push([x,level]);
    var step=rand(0.5,2.2); x+=step;
    pts.push([Math.min(x,width),level+rand(-0.35,0.35)]);
    level+=rand(-1,1)*(Math.random()<0.18?height*damage*0.7:1.1);
    level=Math.max(height*(1-damage),Math.min(height,level));
  }
  return pts;
}
/* A standing wall with real window openings, centred on x=0, base at y=0. */
function wallGeo(width,height,damage,thick,windows){
  var top=jaggedTop(width,height,damage);
  var shape=new THREE.Shape();
  shape.moveTo(-width/2,0);
  top.forEach(function(p){ shape.lineTo(p[0]-width/2,p[1]); });
  shape.lineTo(width/2,0);
  var sills=[];
  if (windows){
    var cols=Math.max(1,Math.floor(width/2.8)), cw=width/cols;
    for (var f=0;(f+1)*FLOOR<height;f++) for (var c=0;c<cols;c++){
      var x0=c*cw+cw/2-0.65, x1=x0+1.3, y0=f*FLOOR+1.05, y1=y0+1.75;
      var low=height;
      top.forEach(function(p){ if (p[0]>x0-1.2&&p[0]<x1+1.2) low=Math.min(low,p[1]); });
      if (y1+0.35>low) continue;
      var hole=new THREE.Path();
      hole.moveTo(x0-width/2,y0); hole.lineTo(x1-width/2,y0); hole.lineTo(x1-width/2,y1);
      if (Math.random()<0.25){ hole.lineTo((x0+x1)/2-width/2+rand(-0.3,0.3),y1+0.3); } /* blown-out lintel */
      hole.lineTo(x0-width/2,y1);
      shape.holes.push(hole);
      sills.push([(x0+x1)/2-width/2,y0,y1]);
    }
  }
  var geo=new THREE.ExtrudeGeometry(shape,{depth:thick,bevelEnabled:false});
  geo.translate(0,0,-thick/2);
  return {geo:geo,sills:sills,top:top};
}
function wall(key,width,height,damage,x,z,ry,parent,windows){
  var w=wallGeo(width,height,damage,0.55,windows);
  put(key,w.geo,x,0,z,0,ry,0,parent);
  var cos=Math.cos(ry), sin=Math.sin(ry);
  w.sills.forEach(function(s){
    var sx=x+s[0]*cos, sz=z-s[0]*sin;
    put("slab",boxG(1.6,0.16,0.8),sx,s[1],sz,0,ry,0,parent);
    if (Math.random()<0.75) put("slab",boxG(1.55,0.22,0.64),sx,s[2]+0.1,sz,0,ry,rand(-0.03,0.03),parent);
    if (Math.random()<0.16) put("rust",boxG(1.7,0.22,0.1),sx,(s[1]+s[2])/2,sz,0,ry,rand(-0.6,0.6),parent);
  });
  /* reinforcing rods bent out of the broken edge */
  w.top.forEach(function(p){
    if (Math.random()<0.22){
      var lx=p[0]-width/2;
      put("rebar",new THREE.CylinderGeometry(0.035,0.035,rand(0.6,1.7),4),
        x+lx*cos,p[1]+0.3,z-lx*sin,rand(-0.8,0.8),0,rand(-0.8,0.8),parent);
    }
  });
}
/* A floor plate with a torn front edge, still hanging inside the shell. */
function floorPlate(width,depth,y,parent){
  var shape=new THREE.Shape();
  shape.moveTo(-width/2,-depth/2);
  shape.lineTo(width/2,-depth/2);
  for (var x=width/2;x>-width/2;x-=rand(1,3)) shape.lineTo(x,depth/2-rand(0.4,depth*0.75));
  shape.lineTo(-width/2,depth/2-rand(0.4,depth*0.6));
  var geo=new THREE.ExtrudeGeometry(shape,{depth:0.3,bevelEnabled:false});
  geo.rotateX(Math.PI/2);
  put("slab",geo,0,y,0,0,0,rand(-0.02,0.02),parent);
}
/* A gutted building facing local +z. */
export function ruinedBuilding(x,z,width,depth,height,ry){
  var parent=new THREE.Matrix4().makeRotationY(ry); parent.setPosition(x,0,z);
  var key=choice(["brick","brick","plaster","ochre"]);
  wall(key,width,height,0.5,0,depth/2,0,parent,true);
  wall(key,depth,height*rand(0.7,1),0.6,-width/2+0.3,0,Math.PI/2,parent,true);
  wall(key,depth,height*rand(0.7,1),0.6,width/2-0.3,0,Math.PI/2,parent,true);
  wall(choice(["plaster","ochre"]),width,height*0.8,0.45,0,-depth/2,0,parent,true);
  for (var y=FLOOR;y<height*0.62;y+=FLOOR){
    floorPlate(width-0.8,depth-0.8,y,parent);
    if (Math.random()<0.6) put("dark",boxG(rand(2,width*0.4),FLOOR-0.3,0.3),rand(-width/4,width/4),y-FLOOR/2,-depth/4,0,0,0,parent);
  }
  for (var c=-width/2+2.5;c<width/2-1;c+=4.5) put("slab",boxG(0.45,height*rand(0.35,0.7),0.45),c,height*0.2,0,0,0,rand(-0.03,0.03),parent);
  if (Math.random()<0.6){                                      /* a floor that slid out into the street */
    var sw=rand(4,7), sd=rand(2.5,4), sx=rand(-width/4,width/4), sy=rand(1,2.4), tilt=rand(0.4,0.9), turn=rand(-0.3,0.3);
    put("slab",boxG(sw,0.3,sd),sx,sy,depth/2+1.2,tilt,turn,rand(-0.2,0.2),parent);
    v.set(sx,0,depth/2+1.2).applyMatrix4(parent);
    var rise=Math.sin(tilt)*sd/2+0.25;
    addObstacle(v.x,v.z,sw/2-0.1,Math.cos(tilt)*sd/2,sy+rise,Math.max(0,sy-rise)).yaw=ry+turn;
  }
}

var heapList=[];
/* A mound of broken masonry. Low ones are only looks; you climb over or walk round the core of a tall one. */
export function rubbleHeap(x,z,radius,height,count){
  heapList.push([x,z,radius,height,count]);
  if (height<0.9||Math.abs(x)>90||Math.abs(z)>90) return;
  [[0.42,0.42,0],[0.24,0.72,0.8]].forEach(function(s){
    var o=addObstacle(x,z,radius*s[0],radius*s[0],height*s[1]); o.yaw=s[2]; o.prop=true;
  });
}
function buildRubble(){
  var chunk=new THREE.IcosahedronGeometry(0.5,0), plank=new THREE.BoxGeometry(1,0.16,0.62), rod=new THREE.CylinderGeometry(0.03,0.03,1,4);
  var total=heapList.reduce(function(n,h){ return n+h[4]; },0);
  var chunks=new THREE.InstancedMesh(chunk,new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,flatShading:true,emissive:0x0c0a09}),total);
  var slabs=new THREE.InstancedMesh(plank,mats.slab,Math.ceil(total/5));
  var rods=new THREE.InstancedMesh(rod,mats.rebar,Math.ceil(total/9));
  var col=new THREE.Color(), s=new THREE.Vector3(), n=0, ns=0, nr=0;
  heapList.forEach(function(h){
    for (var i=0;i<h[4];i++){
      var r=Math.pow(Math.random(),0.7)*h[2], a=rand(0,6.283);
      var px=h[0]+Math.cos(a)*r, pz=h[1]+Math.sin(a)*r, py=h[3]*Math.pow(1-r/h[2],1.2)*rand(0.5,1);
      eu.set(rand(0,3),rand(0,3),rand(0,3)); q.setFromEuler(eu); v.set(px,py+0.05,pz);
      var size=rand(0.18,0.95)*(1-0.45*r/h[2])*Math.min(1,0.3+h[3]*0.75);   /* low drifts are small stuff you wade through */
      chunks.setMatrixAt(n,m4.compose(v,q,s.set(size*rand(0.8,1.6),size*rand(0.5,1),size)));
      chunks.setColorAt(n,col.set(choice([0x6b625a,0x7a5345,0x857d72,0x524b47,0x8a6a55])));
      n++;
      if (i%5===0){
        eu.set(rand(-0.6,0.6),rand(0,6.3),rand(-0.6,0.6)); q.setFromEuler(eu); v.set(px,py+0.2,pz);
        slabs.setMatrixAt(ns++,m4.compose(v,q,s.set(rand(0.8,2.4),1,rand(0.6,1.8))));
      }
      if (i%9===0){
        eu.set(rand(-1.2,1.2),0,rand(-1.2,1.2)); q.setFromEuler(eu); v.set(px,py+0.45,pz);
        rods.setMatrixAt(nr++,m4.compose(v,q,s.set(1,rand(0.5,1.8),1)));
      }
    }
  });
  slabs.count=ns; rods.count=nr;
  [chunks,slabs,rods].forEach(function(m){ m.receiveShadow=true; scene.add(m); });   /* no rubble shadows: too many triangles */
}

function skyline(){
  var geos=[];
  for (var i=0;i<52;i++){
    var a=i/52*Math.PI*2+rand(-0.04,0.04), r=rand(135,190), h=rand(22,62);
    var w=wallGeo(rand(11,24),h,0.55,2,true);
    eu.set(0,Math.atan2(-Math.cos(a),-Math.sin(a)),0); q.setFromEuler(eu); v.set(Math.cos(a)*r,0,Math.sin(a)*r);
    w.geo.applyMatrix4(m4.compose(v,q,one));
    geos.push(w.geo);
  }
  var far=new THREE.Mesh(mergeGeometries(geos),new THREE.MeshBasicMaterial({color:0x17141a}));
  far.userData.noShot=true; scene.add(far);
}

function fire(x,y,z,size){
  var f=glowSprite("rgba(255,120,35,.9)",size,0.8); f.position.set(x,y,z); scene.add(f);
  var core=glowSprite("rgba(255,215,120,.95)",size*0.4,0.9); core.position.set(x,y-size*0.08,z); scene.add(core);
  var smoke=canvasTex(128,128,function(g){
    var gr=g.createRadialGradient(64,64,4,64,64,62);
    gr.addColorStop(0,"rgba(22,19,19,.75)"); gr.addColorStop(1,"rgba(22,19,19,0)");
    g.fillStyle=gr; g.fillRect(0,0,128,128); });
  for (var i=1;i<7;i++){
    var s=new THREE.Sprite(new THREE.SpriteMaterial({map:smoke,transparent:true,opacity:0.75-i*0.08,depthWrite:false}));
    s.position.set(x+i*1.4+rand(-0.6,0.6),y+i*size*0.55,z+rand(-1,1)); s.scale.setScalar(size*(0.8+i*0.45)); scene.add(s);
  }
}

function wreckedBus(x,z,ry){
  addObstacle(x,z,5.25,1.4,3.25).yaw=ry;
  var g=new THREE.Group(); g.position.set(x,0,z); g.rotation.y=ry;
  if (addModel("bus",g)){ scene.add(g); return; }
  var parent=new THREE.Matrix4().makeRotationY(ry); parent.setPosition(x,0,z);
  put("rust",boxG(10.5,1.1,2.7),0,0.95,0,0,0,0,parent);
  put("rust",boxG(10.5,0.35,2.7),0,3.05,0,0,0,0.015,parent);
  for (var i=-5;i<=5;i+=1.45) [-1.3,1.3].forEach(function(side){ put("rust",boxG(0.14,1.4,0.1),i,2.2,side,0,0,rand(-0.08,0.08),parent); });
  put("dark",boxG(10,1.35,2.2),0,2.15,0,0,0,0,parent);
  [-3.6,3.6].forEach(function(wx){ [-1.3,1.3].forEach(function(side){
    put("dark",new THREE.CylinderGeometry(0.55,0.55,0.4,14),wx,0.5,side,Math.PI/2,0,0,parent); }); });
}

/* A free-standing stretch of broken wall, used for cover inside the arena. */
export function standingWall(x,z,len,ry,h){
  var w=wallGeo(len,h+1.6,0.55,0.45,h>2.3);
  var m=new THREE.Mesh(w.geo,mats.brick);
  m.position.set(x,0,z); m.rotation.y=ry; m.castShadow=true; m.receiveShadow=true; scene.add(m);
  rubbleLoose(x,z,len,ry);
}
function rubbleLoose(x,z,len,ry){
  var geo=new THREE.IcosahedronGeometry(0.3,0);
  for (var i=0;i<10;i++){
    var t=rand(-len/2,len/2), off=choice([-0.55,0.55]);
    var r=new THREE.Mesh(geo,mats.slab);
    r.position.set(x+Math.cos(ry)*t+Math.sin(ry)*off,0.1,z-Math.sin(ry)*t+Math.cos(ry)*off);
    r.scale.setScalar(rand(0.3,1.1)); r.rotation.set(rand(0,3),rand(0,3),rand(0,3)); r.receiveShadow=true; scene.add(r);
  }
}

/* Ruined masonry for other builders. */
export function ruinMat(key){ return mats[key]; }
/* Turns everything queued so far into a handful of meshes. */
export function flushRuins(){
  if (heapList.length) buildRubble();
  heapList.length=0;
  Object.keys(bins).forEach(function(k){
    if (!bins[k].length) return;
    var m=new THREE.Mesh(mergeGeometries(bins[k]),mats[k]);
    m.receiveShadow=true; scene.add(m);   /* moon shadows from here would double the triangle cost */
    bins[k]=[];
  });
}
/** Builds the whole ruined city. Called once by initWorldEnvironment(). */
export function buildRuins(){
  makeMaterials();
  heapList.length=0;

  /* the city block around the playable area, facing inwards */
  var ring=104;
  [[0,-1,0],[0,1,Math.PI],[-1,0,Math.PI/2],[1,0,-Math.PI/2]].forEach(function(side){
    var pos=-ring;
    while (pos<ring){
      var w=rand(13,21), c=pos+w/2, collapsed=Math.random()<0.16;
      var bx=side[0]?side[0]*(ring-1):c, bz=side[1]?side[1]*(ring-1):c;
      if (collapsed) rubbleHeap(bx-side[0]*6,bz-side[1]*6,w*0.6,rand(4,7),130);
      else {
        ruinedBuilding(bx,bz,w,rand(9,13),rand(14,32),side[2]);
        rubbleHeap(bx-side[0]*9,bz-side[1]*9,rand(4,7),rand(1.2,3),45);
      }
      pos+=w+rand(0.3,2.5);
    }
  });

  /* gutted shells standing in the corner lots: solid cover */
  [[72,36],[-72,36],[72,-36],[-72,-36]].forEach(function(p){
    ruinedBuilding(p[0],p[1],15,9,rand(11,17),p[1]>0?Math.PI:0);
    addObstacle(p[0],p[1],7.52,4.78,11);
    rubbleHeap(p[0]+rand(-7,7),p[1]+(p[1]>0?-6.5:6.5),3.5,1.3,55);
  });
  [[40,75],[-40,75],[40,-75],[-40,-75]].forEach(function(p){
    ruinedBuilding(p[0],p[1],10,11,rand(10,18),p[0]>0?-Math.PI/2:Math.PI/2);
    addObstacle(p[0],p[1],5.78,5.02,10);
    rubbleHeap(p[0]-Math.sign(p[0])*7,p[1]+rand(-4,4),3.2,1.4,55);
  });

  /* gutted towers on the four corners of the central block */
  [[52,52],[-52,52],[52,-52],[-52,-52]].forEach(function(p){
    ruinedBuilding(p[0],p[1],9,8,rand(15,22),p[1]>0?Math.PI:0);
    addObstacle(p[0],p[1],4.52,4.28,13);
    rubbleHeap(p[0]-Math.sign(p[0])*6,p[1]-Math.sign(p[1])*6,3,1.2,45);
  });

  /* upper storeys torn open above the connected zones */
  [[0,-52.05,52,7.7,0],[-26,-68,32,7.7,Math.PI/2],[26,-68,32,7.7,Math.PI/2],
   [0,52.05,48,7.2,0],[-24,68,32,7.2,Math.PI/2],[24,68,32,7.2,Math.PI/2],
   [-69,-6.3,30,12,0],[-80,6.3,8,12,0],[-52,6.3,8,12,0],[-54,-16,20,12,Math.PI/2]].forEach(function(s){
    var parent=new THREE.Matrix4().makeRotationY(s[4]); parent.setPosition(s[0],0,s[1]);
    var w=wallGeo(s[2],9,0.75,0.5,true);
    put("brick",w.geo,0,s[3],0,0,0,0,parent);
    w.sills.forEach(function(o){ put("slab",boxG(1.6,0.16,0.75),o[0],s[3]+o[1],0,0,0,0,parent); });
  });

  /* drifts of debris along kerbs and walls, thin enough to walk through */
  [-47,47].forEach(function(e){
    for (var t=-40;t<=40;t+=rand(9,16)){
      if (Math.abs(t)<10) continue;
      rubbleHeap(e,t,rand(1.6,3),rand(0.3,0.7),30); rubbleHeap(t,e,rand(1.6,3),rand(0.3,0.7),30);
    }
  });
  for (var i=0;i<34;i++){
    var x=rand(-82,82), z=rand(-82,82);
    rubbleHeap(x,z,rand(0.9,2.2),rand(0.12,0.35),16);
  }

  wreckedBus(36,54,0.08); wreckedBus(-36,-54,Math.PI+0.12);

  /* toppled street furniture and fallen beams */
  [[24,30,0.7],[-28,-34,2.4],[34,-30,4.1],[-32,26,5.3]].forEach(function(p){
    put("rust",new THREE.CylinderGeometry(0.1,0.14,6.5,8),p[0],0.16,p[1],Math.PI/2,0,p[2]);
    put("rust",boxG(0.8,0.2,0.36),p[0]-Math.sin(p[2])*3.3,0.14,p[1]+Math.cos(p[2])*3.3,0,p[2],0);
  });

  flushRuins();
  skyline();
  [[-98,12,-60,9],[96,9,44,8],[30,7,98,7],[-70,5,97,6],[60,16,-99,10]].forEach(function(f){ fire(f[0],f[1],f[2],f[3]); });
}
