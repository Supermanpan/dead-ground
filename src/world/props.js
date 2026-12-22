import * as THREE from "three";
import { rand } from "../core/utils";
import { glowSprite } from "../render/textures.js";
import { MAT, addObstacle, box, cyl, mesh, scene, sph } from "../render/renderer.js";

export var barrels, fireBarrels;
 /* ambient burning barrels */
export function makeCar(x,z,ry,color,burnt,y){
  var g=new THREE.Group(); g.position.set(x,y||0,z); g.rotation.y=ry; scene.add(g);
  var paint=new THREE.MeshStandardMaterial({color:burnt?0x24211e:color,roughness:burnt?0.95:0.38,metalness:burnt?0.1:0.55});
  var body=mesh(box(4.4,0.62,1.85), paint, 0,0.62,0,g);
  mesh(box(4.5,0.3,1.9), paint, 0,0.34,0,g);
  var cabin=mesh(box(2.25,0.58,1.68), MAT.glass, -0.18,1.18,0,g);
  mesh(box(2.35,0.09,1.74), paint, -0.18,1.5,0,g);
  mesh(box(0.5,0.16,1.7), MAT.blackMetal, 2.28,0.42,0,g);   /* bumpers */
  mesh(box(0.4,0.16,1.7), MAT.blackMetal, -2.28,0.42,0,g);
  var lightMat=new THREE.MeshStandardMaterial({color:0xd8d4b8,emissive:0x55503a,emissiveIntensity:0.4,roughness:0.3});
  [-0.62,0.62].forEach(function(zo){
    mesh(box(0.08,0.2,0.44), burnt?MAT.blackMetal:lightMat, 2.24,0.68,zo,g);
    mesh(box(0.08,0.16,0.4), new THREE.MeshStandardMaterial({color:0x6e1610,roughness:0.4}), -2.24,0.68,zo,g);
  });
  [[1.45,0.86],[1.45,-0.86],[-1.45,0.86],[-1.45,-0.86]].forEach(function(wp){
    var w=mesh(cyl(0.36,0.36,0.26,16), MAT.tire, wp[0],0.36,wp[1],g);
    w.rotation.x=Math.PI/2;
    var hub=mesh(cyl(0.17,0.17,0.28,10), MAT.steel, wp[0],0.36,wp[1],g);
    hub.rotation.x=Math.PI/2;
  });
  if (Math.random()<0.6){ /* open door */
    var door=mesh(box(1.05,0.85,0.07), paint, 0.55,0.78,1.25,g);
    door.rotation.y=rand(0.7,1.2);
  }
  if (burnt) g.rotation.z=rand(-0.03,0.03);
  var alongX=Math.abs(Math.cos(ry))>0.7;
  addObstacle(x,z, alongX?2.35:1.15, alongX?1.15:2.35, (y||0)+1.55, y||0);
  return g;
}
export function makeCrate(x,z,y,s,ry){
  var c=mesh(box(s,s,s), Math.random()<0.5?MAT.wood:MAT.woodDark, x,y+s/2,z);
  c.rotation.y=ry||0;
  var e1=mesh(box(s*1.02,s*0.12,s*1.02), MAT.woodDark, x,y+s*0.5,z); e1.rotation.y=ry||0;
  return c;
}
export function makeBarrier(x,z,ry){
  var g=new THREE.Group(); g.position.set(x,0,z); g.rotation.y=ry; scene.add(g);
  mesh(box(2.6,0.55,0.62), MAT.concrete, 0,0.28,0,g);
  mesh(box(2.6,0.5,0.34), MAT.concrete, 0,0.78,0,g);
  var stripe=mesh(box(2.62,0.16,0.64), MAT.cone, 0,0.5,0,g); stripe.castShadow=false;
  var alongX=Math.abs(Math.cos(ry))>0.7;
  addObstacle(x,z, alongX?1.35:0.45, alongX?0.45:1.35, 1.05);
}
export function makeDumpster(x,z,ry){
  var g=new THREE.Group(); g.position.set(x,0,z); g.rotation.y=ry; scene.add(g);
  var m=new THREE.MeshStandardMaterial({color:0x2c4632,roughness:0.7,metalness:0.4});
  mesh(box(2.3,1.25,1.2), m, 0,0.72,0,g);
  var lid=mesh(box(2.34,0.09,1.24), MAT.blackMetal, 0,1.4,-0.1,g);
  lid.rotation.x=rand(-0.28,0.05);
  [[-0.95,0.45],[0.95,0.45],[-0.95,-0.45],[0.95,-0.45]].forEach(function(wp){
    mesh(cyl(0.13,0.13,0.09,10), MAT.tire, wp[0],0.13,wp[1],g).rotation.x=Math.PI/2;
  });
  var alongX=Math.abs(Math.cos(ry))>0.7;
  addObstacle(x,z, alongX?1.25:0.75, alongX?0.75:1.25, 1.45);
}
export function makeBarrel(x,z,explosive,burning,y){
  y=y||0;
  var g=new THREE.Group(); g.position.set(x,y,z); scene.add(g);
  var body=mesh(cyl(0.34,0.34,0.95,16), explosive?MAT.barrelRed:MAT.barrelBlue, 0,0.48,0,g);
  [0.18,0.5,0.8].forEach(function(y){
    var ring=mesh(new THREE.TorusGeometry(0.345,0.022,8,20),
      explosive?MAT.barrelRed:MAT.rust, 0,y,0,g);
    ring.rotation.x=Math.PI/2;
  });
  if (explosive){
    var warn=mesh(box(0.3,0.3,0.02), MAT.white, 0,0.55,0.345,g);
    warn.castShadow=false;
    barrels.push({x:x,z:z,y:y+0.5,hp:22,dead:false,group:g,respawnT:0});
  }
  if (burning){
    var fl=glowSprite("rgba(255,130,40,.9)",2.4,0.75);
    fl.position.set(0,1.35,0); g.add(fl);
    var pl=new THREE.PointLight(0xff7a2e,26,17,1.9);
    pl.position.set(x,y+1.7,z); scene.add(pl);
    fireBarrels.push({x:x,z:z,y:y,light:pl,glow:fl,seed:rand(0,9)});
  }
  var ob=addObstacle(x,z,0.42,0.42,y+0.98,y); ob.barrel=true;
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
  makeBarrier(-14,0,Math.PI/2); makeBarrier(14,0,Math.PI/2);
  makeBarrier(20,2,0.0); makeBarrier(-20,-2,Math.PI/2);
  makeBarrier(9,22,Math.PI/2); makeBarrier(-9,-22,Math.PI/2);

  makeDumpster(-18,7,0.3); makeDumpster(18,-8,Math.PI/2);
  makeDumpster(4,34,0); makeDumpster(-4,-34,Math.PI);

  /* crate stacks */
  [[17,17],[ -17,-17],[24,-4],[-24,4],[10,-33],[-10,33]].forEach(function(p){
    makeCrate(p[0],p[1],0,1.15,rand(0,0.4));
    makeCrate(p[0]+1.25,p[1]+0.3,0,1.0,rand(0,0.4));
    if (Math.random()<0.8) makeCrate(p[0]+0.3,p[1]-0.2,1.15,0.9,rand(0,0.5));
    addObstacle(p[0]+0.6,p[1],1.35,0.85,2.1);
  });

  /* ruined interior walls (cover) */
  function ruinWall(x,z,len,ry,h){
    var w=mesh(box(len,h,0.45), MAT.darkConc, x,h/2,z);
    w.rotation.y=ry;
    var top=mesh(box(len*rand(0.4,0.7),rand(0.4,0.9),0.45), MAT.darkConc,
      x+rand(-len/5,len/5), h+0.3, z);
    top.rotation.y=ry; top.rotation.z=rand(-0.06,0.06);
    var alongX=Math.abs(Math.cos(ry))>0.7;
    addObstacle(x,z, alongX?len/2:0.4, alongX?0.4:len/2, h+0.6);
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

  /* rubble, cones, trash */
  var rubbleGeo=new THREE.DodecahedronGeometry(0.32,0);
  for (var i=0;i<190;i++){
    var r=mesh(rubbleGeo, MAT.rubble, rand(-84,84),rand(0.05,0.2),rand(-84,84));
    r.scale.setScalar(rand(0.35,1.7)); r.scale.y*=0.6;
    r.rotation.set(rand(0,3),rand(0,3),rand(0,3));
    if (Math.random()<0.5) r.castShadow=false;
  }
  for (var c=0;c<16;c++){
    var g=new THREE.Group(); g.position.set(rand(-80,80),0,rand(-80,80)); scene.add(g);
    mesh(cyl(0.03,0.19,0.55,12), MAT.cone, 0,0.28,0,g);
    mesh(cyl(0.115,0.15,0.13,12), MAT.white, 0,0.3,0,g);
    mesh(box(0.42,0.04,0.42), MAT.cone, 0,0.02,0,g);
    if (Math.random()<0.3){ g.rotation.z=Math.PI/2; g.position.y=0.2; }
  }
  for (var b=0;b<22;b++){
    var bag=mesh(sph(rand(0.32,0.5),10), MAT.bag, rand(-83,83),0.26,rand(-83,83));
    bag.scale.y=0.72;
  }
  /* dead trees */
  [[-36,30],[36,-30],[36,34],[-36,-34]].forEach(function(p){
    var g=new THREE.Group(); g.position.set(p[0],0,p[1]); scene.add(g);
    var trunk=mesh(cyl(0.13,0.26,3.6,8), MAT.woodDark, 0,1.8,0,g);
    trunk.rotation.z=rand(-0.08,0.08);
    for (var br=0;br<6;br++){
      var branch=mesh(cyl(0.02,0.07,rand(1.2,2.2),6), MAT.woodDark, 0,3.3,0,g);
      branch.rotation.set(rand(-0.9,0.9),rand(0,6.3),rand(0.5,1.1));
      branch.position.y=rand(2.7,3.6);
    }
    addObstacle(p[0],p[1],0.4,0.4,3.6);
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
