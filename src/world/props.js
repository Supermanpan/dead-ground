import * as THREE from "three";
import { rand } from "../core/utils";
import { glowSprite, texRust } from "../render/textures.js";
import { standingWall } from "./ruins.js";
import { PLATFORMS } from "./zones.js";
import { addModel } from "../render/models.js";
import { MAT, addObstacle, box, cyl, mesh, obstacles, scene } from "../render/renderer.js";

export var barrels, fireBarrels;
/* A collision box turned with its prop. ox, oz: offset from the prop's centre, in its own directions. */
export function propBox(x,z,ry,hw,hd,h,y0,ox,oz){
  ox=ox||0; oz=oz||0;
  var c=Math.cos(ry), s=Math.sin(ry), o=addObstacle(x+ox*c+oz*s,z-ox*s+oz*c,hw,hd,h,y0||0);
  o.yaw=ry; o.prop=true;
  return o;
}
/* You can stand on anything you can jump onto, instead of sinking into it. */
export function standOnProps(){ standOn(obstacles,PLATFORMS); }
export function standOn(boxes,tops){
  boxes.forEach(function(o){
    if (o.mover||o.h-(o.y0||0)>=2.2||Math.min(o.hw,o.hd)<0.1) return;
    if (tops.some(function(t){ return Math.abs(t.y-o.h)<0.05&&Math.abs(t.x-o.x)<0.05&&Math.abs(t.z-o.z)<0.05; })) return;
    tops.push({x:o.x,z:o.z,hw:o.hw,hd:o.hd,y:o.h,yaw:o.yaw,group:o.group});
  });
}
 /* ambient burning barrels */
/* A side view ([x,y] points) extruded across the width. Four-value points are curves [x,y,ctrlX,ctrlY]. */
function sideShape(points,width,bevel,mat,parent){
  var shape=new THREE.Shape();
  points.forEach(function(p,i){
    if (i===0) shape.moveTo(p[0],p[1]);
    else if (p.length===4) shape.quadraticCurveTo(p[2],p[3],p[0],p[1]);
    else shape.lineTo(p[0],p[1]);
  });
  var geo=new THREE.ExtrudeGeometry(shape,{depth:width-bevel*2,bevelThickness:bevel,bevelSize:bevel,
    bevelOffset:-bevel,bevelSegments:3,curveSegments:14});
  geo.translate(0,0,-(width-bevel*2)/2);
  return mesh(geo,mat,0,0,0,parent);
}
/* The car as built in code, for when its model is missing. */
function carBody(g,color,burnt){
  var paint=new THREE.MeshStandardMaterial(burnt
    ?{map:texRust,color:0x55453a,roughness:0.95,metalness:0.2,bumpMap:texRust,bumpScale:3}
    :{color:new THREE.Color(color).multiplyScalar(1.5),roughness:0.3,metalness:0.35});
  /* body with wheel arches */
  sideShape([[2.3,0.36],[2.34,0.66],[2.18,0.86,2.34,0.82],[1.05,0.98,1.6,0.96],[-1.55,1.02],[-2.22,0.94,-2.1,1.04],
    [-2.3,0.42],[-1.93,0.3],[-1.45,0.82,-1.93,0.82],[-0.97,0.3,-0.97,0.82],[0.97,0.3],[1.45,0.82,0.97,0.82],[1.93,0.3,1.93,0.82]],
    1.86,0.09,paint,g);
  /* glasshouse and roof */
  sideShape([[1.08,0.94],[0.42,1.48,0.66,1.42],[-0.85,1.51,-0.2,1.57],[-1.62,0.98,-1.4,1.42]],1.66,0.07,MAT.glass,g);
  sideShape([[0.5,1.46],[0.36,1.54],[-0.85,1.56,-0.25,1.62],[-1.0,1.47]],1.69,0.04,paint,g);
  [0.45,-0.35].forEach(function(px){ mesh(box(0.09,0.54,1.69), paint, px-0.12,1.23,0,g); });
  mesh(box(0.34,0.22,1.8), MAT.blackMetal, 2.24,0.44,0,g);   /* bumpers */
  mesh(box(0.3,0.22,1.8), MAT.blackMetal, -2.22,0.46,0,g);
  mesh(box(0.06,0.16,0.8), MAT.blackMetal, 2.33,0.66,0,g);   /* grille */
  var lightMat=new THREE.MeshStandardMaterial({color:0xf0ecd4,emissive:0x8a8060,emissiveIntensity:0.5,roughness:0.15,metalness:0.4});
  var tail=new THREE.MeshStandardMaterial({color:0x8e1a10,emissive:0x3a0604,roughness:0.25});
  [-0.68,0.68].forEach(function(zo){
    mesh(box(0.07,0.15,0.34), burnt?MAT.blackMetal:lightMat, 2.31,0.7,zo,g);
    mesh(box(0.07,0.14,0.34), burnt?MAT.blackMetal:tail, -2.29,0.78,zo,g);
    mesh(box(0.12,0.1,0.2), paint, 0.92,1.07,zo*1.55,g);       /* mirrors */
  });
  [[1.45,0.82],[1.45,-0.82],[-1.45,0.82],[-1.45,-0.82]].forEach(function(wp){
    var w=mesh(new THREE.TorusGeometry(0.27,0.11,12,24), MAT.tire, wp[0],0.38,wp[1],g);
    var rim=mesh(cyl(0.2,0.2,0.16,18), burnt?MAT.rust:MAT.steel, wp[0],0.38,wp[1],g);
    rim.rotation.x=Math.PI/2;
    mesh(cyl(0.06,0.06,0.22,10), MAT.blackMetal, wp[0],0.38,wp[1],g).rotation.x=Math.PI/2;
    if (burnt) w.scale.y=0.86;
  });
}
export function makeCar(x,z,ry,color,burnt,y){
  var g=new THREE.Group(); g.position.set(x,y||0,z); g.rotation.y=ry; scene.add(g);
  var c=new THREE.Color(color);
  if (!addModel(burnt?"carburnt":c.b>c.r?"car2":"car",g)) carBody(g,color,burnt);
  if (burnt) g.rotation.z=rand(-0.03,0.03);
  y=y||0;
  propBox(x,z,ry,2.33,0.94,y+1,y); propBox(x,z,ry,1.2,0.82,y+1.55,y+1,-0.28);     /* body, then cabin */
  return g;
}
export function makeCrate(x,z,y,s,ry){
  var g=new THREE.Group(); g.position.set(x,y+s/2,z); g.rotation.y=ry||0; scene.add(g);
  propBox(x,z,ry||0,s/2,s/2,y+s,y);
  if (addModel("crate",g,s,-s/2)) return g;
  mesh(box(s*0.94,s*0.94,s*0.94), MAT.woodDark, 0,0,0,g);
  var t=s*0.1, h=s/2-t/2;
  [-h,h].forEach(function(a){
    [-h,h].forEach(function(b){
      mesh(box(s,t,t), MAT.wood, 0,a,b,g); mesh(box(t,s,t), MAT.wood, a,0,b,g); mesh(box(t,t,s), MAT.wood, a,b,0,g);
    });
  });
  [-1,1].forEach(function(f){
    mesh(box(s*1.18,t*0.8,t*0.4), MAT.wood, 0,0,f*s*0.48,g).rotation.z=Math.PI/4*f;
  });
  return g;
}
export function makeBarrier(x,z,ry){
  var g=new THREE.Group(); g.position.set(x,0,z); g.rotation.y=ry; scene.add(g);
  propBox(x,z,ry,1.31,0.3,1.03);
  if (addModel("barrier",g)) return;
  /* Jersey barrier: the profile runs across the wall, so turn it a quarter. */
  var inner=new THREE.Group(); inner.rotation.y=Math.PI/2; g.add(inner);
  sideShape([[-0.36,0],[0.36,0],[0.36,0.1],[0.2,0.34],[0.12,1.02],[-0.12,1.02],[-0.2,0.34],[-0.36,0.1]],2.6,0.03,MAT.concrete,inner);
  var stripe=mesh(box(2.62,0.14,0.32), MAT.cone, 0,0.66,0,g); stripe.castShadow=false;
}
export function makeDumpster(x,z,ry){
  var g=new THREE.Group(); g.position.set(x,0,z); g.rotation.y=ry; scene.add(g);
  propBox(x,z,ry,1.17,0.62,1.42);
  if (addModel("dumpster",g)) return;
  var m=new THREE.MeshStandardMaterial({color:0x2c4632,roughness:0.7,metalness:0.4});
  mesh(box(2.3,1.25,1.2), m, 0,0.72,0,g);
  var lid=mesh(box(2.34,0.09,1.24), MAT.blackMetal, 0,1.4,-0.1,g);
  lid.rotation.x=rand(-0.28,0.05);
  [[-0.95,0.45],[0.95,0.45],[-0.95,-0.45],[0.95,-0.45]].forEach(function(wp){
    mesh(cyl(0.13,0.13,0.09,10), MAT.tire, wp[0],0.13,wp[1],g).rotation.x=Math.PI/2;
  });
}
export function makeBarrel(x,z,explosive,burning,y){
  y=y||0;
  var g=new THREE.Group(); g.position.set(x,y,z); scene.add(g);
  var made=addModel(explosive?"barrelred":burning?"barrelfire":"barrelblue",g);
  if (made) g.rotation.y=(x*7.3+z*3.1)%6.28;
  if (!made){
  mesh(cyl(0.34,0.34,0.95,16), explosive?MAT.barrelRed:MAT.barrelBlue, 0,0.48,0,g);
  [0.18,0.5,0.8].forEach(function(y){
    var ring=mesh(new THREE.TorusGeometry(0.345,0.022,8,20),
      explosive?MAT.barrelRed:MAT.rust, 0,y,0,g);
    ring.rotation.x=Math.PI/2;
  });
  }
  if (explosive){
    if (!made){ var warn=mesh(box(0.3,0.3,0.02), MAT.white, 0,0.55,0.345,g);
    warn.castShadow=false; }
    barrels.push({x:x,z:z,y:y+0.5,hp:22,dead:false,group:g,respawnT:0});
  }
  if (burning){
    var fl=glowSprite("rgba(255,130,40,.9)",2.4,0.75);
    fl.position.set(0,1.35,0); g.add(fl);
    var pl=new THREE.PointLight(0xff7a2e,26,17,1.9);
    pl.position.set(x,y+1.7,z); scene.add(pl);
    fireBarrels.push({x:x,z:z,y:y,light:pl,glow:fl,seed:rand(0,9)});
  }
  var ob=addObstacle(x,z,0.32,0.32,y+0.96,y); ob.barrel=true; ob.group=g;
  if (explosive) g.userData.noShot=true;                      /* these are shot by their own rule */
  return g;
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initWorldProps() {

/* ============================== props ============================== */
barrels = [];   /* explosive, shootable */
fireBarrels = [];
(function buildProps(){
  makeCar(-11,-6,0.12,0x5a2a24,false);
  makeCar(13,9,Math.PI/2+0.06,0x2e4256,false);
  makeCar(-20,18,Math.PI+0.2,0x3c3f3a,true);
  makeCar(22,-19,-0.15,0x6b5a2a,false);
  makeCar(6,-26,Math.PI/2-0.1,0x33383e,true);
  makeCar(-27,-22,0.9,0x4a2e3e,false);
  makeCar(28,24,2.4,0x2c3a30,false);
  makeCar(-6,30,Math.PI/2+0.35,0x585049,false);

  makeBarrier(6.5,-14,0); makeBarrier(-6.5,14,0);
  makeBarrier(-14,-3.6,Math.PI/2); makeBarrier(14,0,Math.PI/2);
  makeBarrier(20,2,0.0); makeBarrier(-20,-2,Math.PI/2);
  makeBarrier(9,22,Math.PI/2); makeBarrier(-9,-22,Math.PI/2);

  makeDumpster(-18,7,0.3); makeDumpster(18,-8,Math.PI/2);
  makeDumpster(4,34,0); makeDumpster(-4,-34,Math.PI);

  /* crate stacks */
  [[17,17],[ -17,-17],[24,-4],[-24,4],[10,-33],[-10,33]].forEach(function(p){
    makeCrate(p[0],p[1],0,1.15,rand(0,0.4));
    makeCrate(p[0]+1.25,p[1]+0.3,0,1.0,rand(0,0.4));
    if (Math.random()<0.8) makeCrate(p[0]+0.3,p[1]-0.2,1.15,0.9,rand(0,0.5));
  });

  /* ruined interior walls (cover) */
  function ruinWall(x,z,len,ry,h){
    standingWall(x,z,len,ry,h);
    propBox(x,z,ry,len/2,0.24,h+0.6);
  }
  ruinWall(-26,26,7,0,2.6); ruinWall(-29.5,22.5,7,Math.PI/2,2.2);
  ruinWall(26,-26,7,0,2.8); ruinWall(29.5,-22.5,7,Math.PI/2,2.0);
  ruinWall(30,12,6,Math.PI/2,2.4); ruinWall(-30,-12,6,Math.PI/2,2.4);

  /* explosive + burning + plain barrels */
  makeBarrel(8,-8,true); makeBarrel(-8,8,true);
  makeBarrel(19,-14,true); makeBarrel(-19,14,true);
  makeBarrel(2,20,true); makeBarrel(-2,-20,true);
  makeBarrel(-13,-13,false,true); makeBarrel(13,13,false,true);
  makeBarrel(25,18,false); makeBarrel(25.8,17.2,false);
  makeBarrel(-25,-18,false); makeBarrel(-25.8,-17.2,false);

  /* cones (rubble lives in ruins.js) */
  for (var c=0;c<16;c++){
    var g=new THREE.Group(); g.position.set(rand(-80,80),0,rand(-80,80)); scene.add(g);
    if (!addModel("cone",g)){
    mesh(cyl(0.03,0.19,0.55,12), MAT.cone, 0,0.28,0,g);
    mesh(cyl(0.115,0.15,0.13,12), MAT.white, 0,0.3,0,g);
    mesh(box(0.42,0.04,0.42), MAT.cone, 0,0.02,0,g);
    }
    if (Math.random()<0.3){ g.rotation.z=Math.PI/2; g.position.y=0.2; }
  }
  /* dead trees */
  [[-36,30],[36,-30],[36,34],[-36,-34]].forEach(function(p){
    var g=new THREE.Group(); g.position.set(p[0],0,p[1]); scene.add(g);
    addObstacle(p[0],p[1],0.24,0.24,3.6);
    if (addModel("tree",g,rand(0.95,1.2))){ g.rotation.y=rand(0,6.28); return; }
    /* bare tree: each limb forks into thinner ones */
    (function limbs(parent,len,r,depth){
      var seg=mesh(cyl(r*0.62,r,len,depth>1?9:5), MAT.woodDark, 0,len/2,0,parent);
      seg.castShadow=depth>1;
      if (depth===0) return;
      var forks=depth>2?3:2;
      for (var f=0;f<forks;f++){
        var joint=new THREE.Group(); joint.position.y=len*rand(0.62,1); parent.add(joint);
        joint.rotation.set(0,f*Math.PI*2/forks+rand(-0.5,0.5),rand(0.35,0.95),"YXZ");
        limbs(joint,len*rand(0.58,0.76),r*0.56,depth-1);
      }
    })(g,2.6,0.24,4);
  });
  /* perimeter wreck ring so arena edge reads as blocked */
  for (var e=-40;e<=40;e+=8){
    if (Math.abs(e)>4){
      makeBarrier(e,-41.5,0); makeBarrier(e,41.5,0);
      makeBarrier(-41.5,e,Math.PI/2); makeBarrier(41.5,e,Math.PI/2);
    }
  }
})();
}
