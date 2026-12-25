import * as THREE from "three";
import { choice, lerp, rand } from "../core/utils";
import { canvasTex, glowSprite, soft } from "../render/textures.js";
import { buildRuins } from "./ruins.js";
import { MAT, addObstacle, box, cyl, mesh, scene } from "../render/renderer.js";

export var ARENA;


/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initWorldEnvironment() {

/* ============================== environment ============================== */
ARENA = 88;
(function buildWorld(){
  var ground = new THREE.Mesh(new THREE.PlaneGeometry(360,360), MAT.asphalt);
  ground.rotation.x = -Math.PI/2; ground.receiveShadow = true; scene.add(ground);

  /* road markings: two crossing streets */
  var lineMat = new THREE.MeshBasicMaterial({color:0x9a8f4d, transparent:true, opacity:0.5});
  var whiteMat = new THREE.MeshBasicMaterial({color:0xb9bcb4, transparent:true, opacity:0.42});
  for (var i=-84;i<=84;i+=6){
    var d1=new THREE.Mesh(new THREE.PlaneGeometry(0.28,3), lineMat);
    d1.rotation.x=-Math.PI/2; d1.position.set(0,0.012,i); scene.add(d1);
    var d2=new THREE.Mesh(new THREE.PlaneGeometry(3,0.28), lineMat);
    d2.rotation.x=-Math.PI/2; d2.position.set(i,0.012,0); scene.add(d2);
  }
  [[-7.5,0],[7.5,0]].forEach(function(p){
    var s=new THREE.Mesh(new THREE.PlaneGeometry(0.22,176), whiteMat);
    s.rotation.x=-Math.PI/2; s.position.set(p[0],0.01,0); scene.add(s);
    var s2=new THREE.Mesh(new THREE.PlaneGeometry(176,0.22), whiteMat);
    s2.rotation.x=-Math.PI/2; s2.position.set(0,0.01,p[0]); scene.add(s2);
  });
  /* puddles + manholes */
  for (var p=0;p<28;p++){
    var pu=new THREE.Mesh(new THREE.CircleGeometry(rand(1,2.8),20), MAT.puddle);
    pu.rotation.x=-Math.PI/2; pu.position.set(rand(-82,82),0.014,rand(-82,82));
    pu.scale.y=rand(0.5,0.85); pu.receiveShadow=true; scene.add(pu);
  }
  for (var mh=0;mh<10;mh++){
    var man=mesh(cyl(0.55,0.55,0.04,20), MAT.steel, rand(-76,76),0.02,rand(-76,76));
    man.castShadow=false;
  }

  buildRuins();

  /* smoke-choked dusk over the burnt-out city */
  var sky=canvasTex(2048,1024,function(g,w,h){
    var gr=g.createLinearGradient(0,0,0,h);
    gr.addColorStop(0,"#0d1220"); gr.addColorStop(0.25,"#232a3d"); gr.addColorStop(0.39,"#54434a");
    gr.addColorStop(0.47,"#a5603a"); gr.addColorStop(0.51,"#6e4433"); gr.addColorStop(0.58,"#2a2220"); gr.addColorStop(1,"#2a2220");
    g.fillStyle=gr; g.fillRect(0,0,w,h);
    for (var st=0;st<500;st++){ g.fillStyle="rgba(225,232,255,"+rand(0.15,0.8)+")"; g.fillRect(rand(0,w),Math.pow(Math.random(),1.5)*h*0.25,1.2,1.2); }
    for (var c=0;c<320;c++){
      var x=rand(0,w), y=rand(h*0.14,h*0.48), r=rand(30,130);
      g.save(); g.translate(x,y); g.scale(2.4,0.6);
      var cl=g.createRadialGradient(0,0,0,0,0,r);
      cl.addColorStop(0,choice(["rgba(30,26,30,.4)","rgba(20,19,25,.45)","rgba(150,92,62,.2)"])); cl.addColorStop(1,"rgba(0,0,0,0)");
      g.fillStyle=cl; g.fillRect(-r,-r,r*2,r*2); g.restore();
    }
    for (var p=0;p<9;p++){                                 /* smoke columns */
      var px=rand(0,w), py=h*0.5, pr=rand(10,24);
      for (var k=0;k<16;k++){
        var sm=g.createRadialGradient(px,py,0,px,py,pr);
        sm.addColorStop(0,"rgba(16,13,14,.55)"); sm.addColorStop(1,"rgba(16,13,14,0)");
        g.fillStyle=sm; g.fillRect(px-pr,py-pr,pr*2,pr*2);
        px+=rand(2,14); py-=pr*0.55; pr*=1.09;
      }
    }
  });
  sky.mapping=THREE.EquirectangularReflectionMapping;
  scene.background=sky;
  var moonSpr=glowSprite("rgba(190,210,240,.55)",46,0.8);
  moonSpr.position.set(-150,175,-120); moonSpr.material.fog=false; scene.add(moonSpr);
  var moonDisc=new THREE.Mesh(new THREE.SphereGeometry(7,32,20), new THREE.MeshBasicMaterial({fog:false,
    map:canvasTex(512,256,function(g,w,h){ g.fillStyle="#e4ebf5"; g.fillRect(0,0,w,h);
      soft(g,w,h,90,["rgba(120,130,150,.5)","rgba(150,158,175,.45)"],5,40); })}));
  moonDisc.position.set(-147,171.5,-117.6); scene.add(moonDisc);

  /* lamp light pooling on the road, and street litter */
  var paper=new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34,0.24),
    new THREE.MeshStandardMaterial({color:0x8d8a7c,roughness:1,side:THREE.DoubleSide}),420);
  var weed=new THREE.InstancedMesh(new THREE.ConeGeometry(0.025,0.34,4),
    new THREE.MeshStandardMaterial({color:0x4e5a30,roughness:1}),2400);
  var m4=new THREE.Matrix4(), q=new THREE.Quaternion(), e=new THREE.Euler(),
    v=new THREE.Vector3(), sc=new THREE.Vector3(), col=new THREE.Color();
  for (var n=0;n<420;n++){
    e.set(-Math.PI/2+rand(-0.15,0.15),0,rand(0,6.3)); q.setFromEuler(e);
    v.set(rand(-84,84),0.03,rand(-84,84)); sc.setScalar(rand(0.3,1.2));
    paper.setMatrixAt(n,m4.compose(v,q,sc));
    paper.setColorAt(n,col.setHSL(rand(0.05,0.16),rand(0.05,0.35),rand(0.3,0.75)));
  }
  var cx=0, cz=0;
  for (var k=0;k<2400;k++){
    if (k%12===0){
      var edge=choice([-47.2,-41.8,41.8,47.2,-84,84]), along=rand(-84,84);
      if (Math.random()<0.5){ cx=edge; cz=along; } else { cx=along; cz=edge; }
      if (Math.random()<0.35){ cx=rand(-84,84); cz=rand(-84,84); }
    }
    e.set(rand(-0.5,0.5),rand(0,6.3),rand(-0.5,0.5)); q.setFromEuler(e);
    v.set(cx+rand(-0.3,0.3),0.12,cz+rand(-0.3,0.3)); sc.set(1,rand(0.4,1.4),1);
    weed.setMatrixAt(k,m4.compose(v,q,sc));
  }
  paper.userData.noShot=weed.userData.noShot=true;
  paper.receiveShadow=true; weed.receiveShadow=true; scene.add(paper); scene.add(weed);

  /* sidewalks */
  [[0,-44.5,96,5],[0,44.5,96,5],[-44.5,0,5,96],[44.5,0,5,96]].forEach(function(s){
    var sw=mesh(box(s[2],0.16,s[3]), MAT.concrete, s[0],0.08,s[1]);
    sw.castShadow=false;
  });

  /* streetlights */
  window.__lampLights=[];
  var poolMat=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    map:canvasTex(128,128,function(g){
      var gr=g.createRadialGradient(64,64,4,64,64,63);
      gr.addColorStop(0,"rgba(255,170,80,.22)"); gr.addColorStop(0.6,"rgba(255,140,60,.07)"); gr.addColorStop(1,"rgba(0,0,0,0)");
      g.fillStyle=gr; g.fillRect(0,0,128,128); })});
  var lampPos=[[-16,-16],[16,-16],[-16,16],[16,16],[0,-30],[0,30],[-30,0],[30,0],[0,-47],[47,0],[0,47],[-49.5,-5],[64,-64],[-64,64]];
  lampPos.forEach(function(p,i){
    var g=new THREE.Group(); g.position.set(p[0],0,p[1]); scene.add(g);
    var toward=Math.atan2(-p[1],-p[0]); g.rotation.y=-toward;
    mesh(cyl(0.09,0.13,6.4,10), MAT.steel, 0,3.2,0,g);
    mesh(cyl(0.16,0.22,0.5,10), MAT.steel, 0,0.25,0,g);
    var arm=mesh(cyl(0.05,0.05,2.2,8), MAT.steel, 1.0,6.35,0,g);
    arm.rotation.z=Math.PI/2-0.12;
    var head=mesh(box(0.85,0.16,0.34), MAT.blackMetal, 2.05,6.42,0,g);
    var bulbMat=new THREE.MeshStandardMaterial({color:0xffc98a,emissive:0xffa64d,emissiveIntensity:3.2});
    var bulb=mesh(box(0.7,0.07,0.26), bulbMat, 2.05,6.33,0,g);
    bulb.castShadow=false;
    var glow=glowSprite("rgba(255,166,77,.8)",5.2,0.5);
    glow.position.set(2.05,6.3,0); g.add(glow);
    var pool=new THREE.Mesh(new THREE.PlaneGeometry(9,9), poolMat);
    pool.rotation.x=-Math.PI/2; pool.position.set(2.05,0.05+i*0.0004,0); g.add(pool);
    if (i%2===0){
      var pl=new THREE.PointLight(0xffa64d, 55, 30, 1.9);
      pl.position.set(p[0]+Math.cos(toward)*2.05, 6.2, p[1]+Math.sin(toward)*2.05);
      scene.add(pl); window.__lampLights.push(pl);
    }
    addObstacle(p[0],p[1],0.17,0.17,6.4);
  });

  /* power poles + sagging wires */
  var poleTops=[];
  [[-34,-10],[-34,14],[34,-14],[34,10]].forEach(function(p){
    mesh(cyl(0.14,0.18,9,8), MAT.woodDark, p[0],4.5,p[1]);
    var cross=mesh(box(2.4,0.14,0.14), MAT.woodDark, p[0],8.5,p[1]);
    cross.rotation.y=rand(0,1);
    poleTops.push(new THREE.Vector3(p[0],8.6,p[1]));
    addObstacle(p[0],p[1],0.17,0.17,9);
  });
  var wireMat=new THREE.LineBasicMaterial({color:0x05070a,transparent:true,opacity:0.85});
  [[0,2],[1,3],[0,1],[2,3]].forEach(function(pair){
    var a=poleTops[pair[0]], b=poleTops[pair[1]], pts=[];
    for (var i=0;i<=24;i++){ var t=i/24;
      pts.push(new THREE.Vector3(lerp(a.x,b.x,t), lerp(a.y,b.y,t)-Math.sin(t*Math.PI)*2.4, lerp(a.z,b.z,t))); }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
  });
})();
}
