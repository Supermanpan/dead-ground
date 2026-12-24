import * as THREE from "three";
import { canvasTex, glowSprite, speckle } from "./textures.js";
import { camera, renderer, scene } from "./renderer.js";
import { gunIndex } from "../game/arsenal";
import { buildMatchGuns } from "./matchGuns.js";
import { rand } from "../core/utils";

var steel, magMat, polymer, rubber, woodMat, woodDarkMat, awpGreen, boxGreen, olive, brass, shellRed, bladeMat, lensMat, bore;

function woodGrain(base,dark){
  var t=canvasTex(256,256,function(c,w,h){
    c.fillStyle=base; c.fillRect(0,0,w,h);
    for (var i=0;i<90;i++){
      c.strokeStyle=dark; c.globalAlpha=rand(0.12,0.6); c.lineWidth=rand(0.6,3);
      var y=rand(0,h); c.beginPath(); c.moveTo(0,y);
      c.bezierCurveTo(w*0.3,y+rand(-9,9),w*0.65,y+rand(-9,9),w,y+rand(-6,6)); c.stroke();
    }
    c.globalAlpha=1;
  });
  t.repeat.set(2.5,6); /* extruded faces are measured in metres */
  return t;
}
function fabric(base){
  return canvasTex(128,128,function(c,w,h){
    c.fillStyle=base; c.fillRect(0,0,w,h);
    speckle(c,w,h,900,["#2c3322","#5c6446","#23261a"],1,4);
  },2,2);
}
function studioEnvironment(){
  var room=new THREE.Scene();
  room.background=new THREE.Color(0x1a2230);
  function panel(color,power,x,y,z,sx,sy){
    var m=new THREE.Mesh(new THREE.PlaneGeometry(sx,sy),
      new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(power),side:THREE.DoubleSide}));
    m.position.set(x,y,z); m.lookAt(0,0,0); room.add(m);
  }
  panel(0xbfd6ff,3.2,-3,4,-2,5,3);
  panel(0xffb46a,2.2,4,1,1,2,3);
  panel(0x8fa8d0,1.2,0,2,4,6,2);
  panel(0x2a2318,1,0,-4,0,8,8);
  var pm=new THREE.PMREMGenerator(renderer);
  var tex=pm.fromScene(room,0.04).texture;
  pm.dispose();
  return tex;
}

export var viewmodel, gunMetal, gunMetal2, gloveMat, sleeveMat, gunModels, akimboModel, dualModel, knuckleMat, handR, handL, muzzleFlash, flashSprite, flashCore, flashLight;

export function vmMesh(geo,mat,x,y,z,parent){
  var m=new THREE.Mesh(geo,mat); m.position.set(x,y,z);
  (parent||viewmodel).add(m); return m;
}
/* A flat side view, given as [z,y] points (-z is forward), extruded to a thickness.
   This is what gives each gun its recognisable outline. */
function profile(points,thick,mat,parent,x,holes){
  var trace=function(path,pts){
    pts.forEach(function(p,i){
      if (i===0) path.moveTo(-p[0],p[1]);
      else if (p.length===4) path.quadraticCurveTo(-p[2],p[3],-p[0],p[1]); /* [z,y,ctrlZ,ctrlY] */
      else path.lineTo(-p[0],p[1]);
    });
    return path;
  };
  var shape=trace(new THREE.Shape(),points);
  (holes||[]).forEach(function(h){ shape.holes.push(trace(new THREE.Path(),h)); });
  var bevel=Math.min(0.0045,thick*0.22);
  var geo=new THREE.ExtrudeGeometry(shape,{depth:thick-bevel*2,bevelThickness:bevel,
    bevelSize:bevel,bevelOffset:-bevel,bevelSegments:2,curveSegments:10});
  geo.translate(0,0,-(thick-bevel*2)/2);
  geo.rotateY(Math.PI/2);
  return vmMesh(geo,mat,x||0,0,0,parent);
}
/* A round part lying along the barrel, from z0 to z1. */
function tube(r,y,z0,z1,mat,parent,x,r2){
  var m=vmMesh(new THREE.CylinderGeometry(r2===undefined?r:r2,r,Math.abs(z1-z0),20),mat,x||0,y,(z0+z1)/2,parent);
  m.rotation.x=-Math.PI/2; return m;
}
function block(w,h,d,mat,parent,x,y,z){ return vmMesh(new THREE.BoxGeometry(w,h,d),mat,x,y,z,parent); }
function ring(r,t,mat,parent,x,y,z){ return vmMesh(new THREE.TorusGeometry(r,t,8,20),mat,x,y,z,parent); }
function triggerGuard(g,z,y){
  profile([[z+0.045,y],[z+0.04,y-0.042],[z-0.035,y-0.042,z,y-0.052],[z-0.045,y],
    [z-0.037,y],[z-0.03,y-0.034],[z+0.032,y-0.034],[z+0.037,y]],0.008,gunMetal,g);
  profile([[z+0.008,y],[z-0.002,y-0.024,z-0.006,y-0.012],[z+0.006,y-0.022],[z+0.016,y]],0.006,steel,g);
}
export function makeHand(x,y,z,ry){
  var g=new THREE.Group(); g.position.set(x,y,z); g.rotation.y=ry||0; viewmodel.add(g);
  var palm=vmMesh(new THREE.SphereGeometry(0.04,16,12),gloveMat,0,0,0,g); palm.scale.set(0.95,0.9,1.3);
  for (var f=0;f<4;f++){
    var a=vmMesh(new THREE.CapsuleGeometry(0.0095,0.028,3,8),gloveMat,(f-1.5)*0.0195,-0.022,-0.026,g);
    a.rotation.x=1.0;
    var b=vmMesh(new THREE.CapsuleGeometry(0.0088,0.022,3,8),gloveMat,(f-1.5)*0.0195,-0.042,-0.04,g);
    b.rotation.x=0.15;
    vmMesh(new THREE.SphereGeometry(0.0105,8,6),knuckleMat,(f-1.5)*0.0195,0.001,-0.035,g);
  }
  var thumb=vmMesh(new THREE.CapsuleGeometry(0.0105,0.036,3,8),gloveMat,0.038,-0.004,-0.018,g);
  thumb.rotation.z=0.75; thumb.rotation.x=0.85;
  var cuff=vmMesh(new THREE.CylinderGeometry(0.033,0.036,0.035,14),knuckleMat,0.008,-0.022,0.062,g);
  cuff.rotation.x=1.3; cuff.rotation.z=-0.2;
  var arm=vmMesh(new THREE.CylinderGeometry(0.038,0.056,0.26,14),sleeveMat,0.033,-0.066,0.19,g);
  arm.rotation.x=1.25; arm.rotation.z=-0.25;
  return g;
}
function model(g,muzzle,hip,ads,anim){
  return {group:g,anim:anim||null,muzzle:new THREE.Vector3().fromArray(muzzle),
    hip:new THREE.Vector3().fromArray(hip),ads:new THREE.Vector3().fromArray(ads)};
}
function newGun(){ var g=new THREE.Group(); viewmodel.add(g); return g; }
/* Gathers the meshes added since `from` into a part that can move during a reload. */
function part(g,from,pivot){
  var p=new THREE.Group(); p.position.fromArray(pivot||[0,0,0]);
  g.children.slice(from).forEach(function(m){ g.add(p); p.add(m); m.position.sub(p.position); });
  g.add(p); p.userData.seat=p.position.clone(); return p;
}
function shellPart(g,z,r){
  var from=g.children.length;
  tube(r,0,z+0.03,z-0.02,shellRed,g); tube(r*1.05,0,z+0.045,z+0.03,brass,g);
  var p=part(g,from,[0,0,0]); p.visible=false; return p;
}

/* AK-47 */
export function buildRifle(){
  var g=newGun();
  profile([[0.13,-0.034],[0.13,0.022],[0.1,0.034],[-0.33,0.034],[-0.345,0.02],[-0.345,-0.034]],0.044,gunMetal,g);
  tube(0.021,0.033,0.09,-0.19,gunMetal2,g).scale.x=1.0;                       /* dust cover */
  for (var r=0;r<3;r++) block(0.043,0.004,0.008,gunMetal,g,0,0.053,0.05-r*0.06);
  block(0.03,0.02,0.07,gunMetal,g,0,0.052,-0.24);                             /* rear sight base */
  block(0.016,0.022,0.018,gunMetal,g,0,0.068,-0.262);
  /* wooden stock and hand guards */
  profile([[0.125,0.02],[0.45,-0.008],[0.475,-0.012],[0.465,-0.142],[0.44,-0.14],[0.2,-0.052,0.3,-0.078],[0.125,-0.034]],0.037,woodMat,g);
  profile([[0.47,-0.008],[0.484,-0.012],[0.474,-0.145],[0.46,-0.142]],0.042,gunMetal,g);
  profile([[-0.343,0.012],[-0.545,0.012],[-0.545,-0.026],[-0.51,-0.034],[-0.355,-0.04,-0.43,-0.056]],0.05,woodMat,g);
  tube(0.02,0.038,-0.36,-0.52,woodMat,g);
  tube(0.022,0.038,-0.345,-0.362,gunMetal,g); tube(0.022,0.038,-0.518,-0.548,gunMetal,g);
  tube(0.012,0.04,-0.548,-0.66,gunMetal2,g);                                  /* gas tube */
  block(0.03,0.05,0.035,gunMetal,g,0,0.028,-0.665);                           /* gas block */
  tube(0.0115,0.012,-0.545,-0.84,steel,g);
  block(0.024,0.028,0.028,gunMetal,g,0,0.022,-0.775);                         /* front sight */
  block(0.007,0.05,0.008,gunMetal,g,0,0.058,-0.775);
  ring(0.014,0.0028,gunMetal,g,0,0.074,-0.775);
  tube(0.016,0.012,-0.84,-0.885,gunMetal,g);
  tube(0.004,-0.012,-0.545,-0.8,steel,g);                                     /* cleaning rod */
  var magFrom=g.children.length;
  /* the curved magazine */
  profile([[-0.095,-0.03],[-0.19,-0.03],[-0.325,-0.245,-0.215,-0.17],[-0.255,-0.285],[-0.095,-0.03,-0.14,-0.19]],0.033,magMat,g);
  [-0.0,0.022].forEach(function(o){
    profile([[-0.13-o,-0.045],[-0.14-o,-0.045],[-0.28-o*0.6,-0.252,-0.172-o,-0.17],[-0.27-o*0.6,-0.257],[-0.13-o,-0.045,-0.165-o,-0.165]],0.037,gunMetal2,g);
  });
  var mag=part(g,magFrom,[0,-0.14,-0.18]);
  profile([[0.075,-0.033],[0.022,-0.033],[0.05,-0.07],[0.082,-0.158],[0.135,-0.142],[0.1,-0.062],[0.09,-0.033]],0.03,woodDarkMat,g);
  triggerGuard(g,-0.028,-0.033);
  block(0.006,0.008,0.09,steel,g,0.025,0.004,-0.05);                          /* selector */
  var actFrom=g.children.length;
  tube(0.007,0.014,-0.1,-0.07,steel,g,0.03);                                  /* charging handle */
  var act=part(g,actFrom,null);
  return model(g,[0,0.012,-0.9],[0.2,-0.2,-0.46],[0,-0.086,-0.38],{mag:mag,action:act,drop:[-0.03,-0.2,0.04],travel:[0,0,0.07],grab:[0,-0.04,0]});
}
/* Nova-style pump shotgun */
export function buildShotgun(){
  var g=newGun();
  profile([[0.14,-0.042],[0.14,0.028],[0.09,0.05],[-0.2,0.052],[-0.23,0.035],[-0.23,-0.035],[-0.02,-0.05]],0.048,gunMetal,g);
  tube(0.017,0.032,-0.22,-0.79,gunMetal2,g);
  tube(0.015,-0.008,-0.22,-0.68,gunMetal,g);
  tube(0.02,-0.008,-0.66,-0.69,steel,g);
  var actFrom=g.children.length;
  profile([[-0.3,0.014],[-0.52,0.014],[-0.53,-0.03],[-0.5,-0.045],[-0.31,-0.045],[-0.29,-0.025]],0.052,polymer,g);
  for (var i=0;i<6;i++) block(0.056,0.05,0.008,gunMetal,g,0,-0.016,-0.335-i*0.033);
  var act=part(g,actFrom,null);
  profile([[0.13,0.02],[0.48,0.0],[0.5,-0.01],[0.49,-0.14],[0.45,-0.138],[0.22,-0.07],[0.19,-0.14],[0.135,-0.135],[0.1,-0.045]],0.038,polymer,g,0,
    [[[0.215,-0.012],[0.38,-0.026],[0.38,-0.074],[0.23,-0.045]]]);
  profile([[0.49,-0.008],[0.515,-0.012],[0.505,-0.142],[0.485,-0.14]],0.042,rubber,g);
  triggerGuard(g,0.055,-0.045);
  block(0.006,0.03,0.008,gunMetal,g,0,0.055,-0.77);
  vmMesh(new THREE.SphereGeometry(0.006,8,6),brass,0,0.072,-0.77,g);
  block(0.022,0.014,0.03,gunMetal,g,0,0.058,0.06);
  block(0.004,0.028,0.09,gunMetal2,g,0.025,0.012,-0.06);                      /* ejection port */
  for (var k=0;k<3;k++){
    tube(0.011,0.008,0.02-k*0.045+0.022,0.02-k*0.045-0.018,shellRed,g,-0.033);
  }
  var shell=shellPart(g,0,0.012);
  shell.userData.seat.set(0,-0.045,-0.12); shell.position.copy(shell.userData.seat);
  return model(g,[0,0.032,-0.81],[0.2,-0.21,-0.42],[0,-0.072,-0.36],{mag:shell,loose:true,action:act,drop:[-0.04,-0.16,0.08],travel:[0,0,0.09],grab:[0,-0.03,0.03]});
}
/* USP-S */
export function buildPistol(){
  var g=newGun();
  var actFrom=g.children.length;
  profile([[0.045,0.012],[0.045,0.05],[0.032,0.06],[-0.185,0.06],[-0.198,0.048],[-0.198,0.012]],0.032,gunMetal2,g);
  for (var i=0;i<6;i++) block(0.034,0.034,0.0035,gunMetal,g,0,0.035,0.032-i*0.008);
  block(0.004,0.018,0.052,steel,g,0.0158,0.045,-0.07);                        /* ejection port */
  var act=part(g,actFrom,null);
  profile([[0.052,0.012],[-0.19,0.012],[-0.19,-0.006],[-0.085,-0.01],[-0.06,-0.022],[0.04,-0.02]],0.03,polymer,g);
  profile([[0.05,0.0],[-0.012,-0.012],[0.012,-0.06,-0.002,-0.03],[0.022,-0.14],[0.088,-0.136],[0.062,-0.04,0.058,-0.08],[0.062,0.006]],0.032,polymer,g);
  var magFrom=g.children.length;
  profile([[0.018,-0.138],[0.092,-0.133],[0.094,-0.148],[0.02,-0.153]],0.036,gunMetal,g);
  profile([[0.026,-0.04],[0.056,-0.036],[0.084,-0.138],[0.03,-0.142]],0.022,magMat,g);
  var mag=part(g,magFrom,[0,-0.11,0.055]);
  [-0.0,0.022,0.044].forEach(function(o){ block(0.0345,0.004,0.042,rubber,g,0,-0.055-o*1.2,0.032+o*0.3); });
  triggerGuard(g,-0.045,-0.012);
  tube(0.011,0.036,-0.198,-0.215,steel,g);
  tube(0.0215,0.036,-0.212,-0.41,gunMetal,g);                                 /* suppressor */
  [-0.225,-0.245,-0.38,-0.398].forEach(function(z){ tube(0.0225,0.036,z,z-0.006,gunMetal2,g); });
  var sightFrom=g.children.length;
  block(0.006,0.016,0.008,gunMetal,g,0,0.068,-0.18);
  block(0.008,0.016,0.012,gunMetal,g,-0.009,0.068,0.028); block(0.008,0.016,0.012,gunMetal,g,0.009,0.068,0.028);
  g.children.slice(sightFrom).forEach(function(m){ act.add(m); });
  return model(g,[0,0.036,-0.42],[0.17,-0.18,-0.4],[0,-0.078,-0.32],{mag:mag,action:act,drop:[-0.02,-0.16,0.04],travel:[0,0,0.05],grab:[0,-0.05,0]});
}
/* MP5-SD */
export function buildSMG(){
  var g=newGun();
  profile([[0.12,-0.02],[0.12,0.028],[-0.2,0.028],[-0.2,-0.03],[-0.02,-0.038]],0.042,gunMetal,g);
  tube(0.022,0.026,0.11,-0.21,gunMetal,g);
  tube(0.029,0.014,-0.2,-0.52,gunMetal2,g);                                   /* integral suppressor */
  tube(0.032,0.008,-0.2,-0.35,polymer,g).scale.z=1.04;
  [-0.36,-0.5].forEach(function(z){ tube(0.031,0.014,z,z-0.012,gunMetal,g); });
  var actFrom=g.children.length;
  tube(0.009,0.052,-0.12,-0.34,gunMetal,g);                                   /* cocking tube */
  block(0.04,0.006,0.012,steel,g,-0.02,0.056,-0.26);
  var act=part(g,actFrom,null);
  ring(0.016,0.004,gunMetal,g,0,0.072,-0.33); block(0.003,0.016,0.005,gunMetal,g,0,0.064,-0.33);  /* front hood and post */
  block(0.006,0.022,0.008,gunMetal,g,0,0.05,-0.33);
  ring(0.016,0.0035,gunMetal,g,0,0.072,0.04);                                  /* rear sight: open, to look through */
  block(0.012,0.022,0.02,gunMetal,g,0,0.043,0.04);
  var magFrom=g.children.length;
  profile([[-0.07,-0.03],[-0.13,-0.03],[-0.19,-0.225,-0.14,-0.14],[-0.13,-0.24],[-0.07,-0.03,-0.082,-0.14]],0.024,magMat,g);
  var mag=part(g,magFrom,[0,-0.13,-0.11]);
  profile([[-0.06,-0.028],[-0.14,-0.028],[-0.14,-0.06],[-0.062,-0.058]],0.04,gunMetal2,g);
  profile([[0.085,-0.02],[0.035,-0.03],[0.06,-0.07],[0.085,-0.135],[0.135,-0.125],[0.105,-0.055],[0.11,-0.02]],0.032,polymer,g);
  triggerGuard(g,0.0,-0.032);
  profile([[0.12,0.026],[0.37,0.014],[0.39,0.008],[0.385,-0.095],[0.355,-0.095],[0.19,-0.03],[0.12,-0.02]],0.036,polymer,g,0,
    [[[0.18,0.006],[0.33,-0.004],[0.33,-0.052]]]);
  return model(g,[0,0.014,-0.55],[0.19,-0.19,-0.42],[0,-0.072,-0.32],{mag:mag,action:act,drop:[-0.03,-0.2,0.02],travel:[0,0,0.06],grab:[0,-0.04,0]});
}
/* AWP */
export function buildSniper(){
  var g=newGun();
  profile([[0.1,0.02],[0.47,0.012],[0.49,0.006],[0.485,-0.135],[0.455,-0.14],[0.25,-0.082],[0.215,-0.13],[0.14,-0.13],[0.075,-0.05],
    [-0.12,-0.046],[-0.38,-0.028,-0.25,-0.04],[-0.39,0.012],[-0.1,0.02]],0.05,awpGreen,g,0,
    [[[0.175,-0.014],[0.285,-0.02],[0.265,-0.05],[0.185,-0.078]]]);                    /* thumbhole */
  profile([[0.485,0.008],[0.512,0.0],[0.508,-0.14],[0.483,-0.138]],0.052,rubber,g);
  profile([[0.24,0.018],[0.4,0.016],[0.4,0.042,0.41,0.03],[0.25,0.044]],0.04,awpGreen,g); /* cheek rest */
  tube(0.022,0.028,0.13,-0.24,gunMetal,g);
  tube(0.013,0.026,-0.24,-0.84,gunMetal2,g,0,0.0105);
  tube(0.022,0.026,-0.84,-0.93,gunMetal,g);
  [-0.858,-0.884,-0.91].forEach(function(z){ block(0.047,0.012,0.009,rubber,g,0,0.026,z); });
  var actFrom=g.children.length;
  /* bolt */
  var bolt=tube(0.006,0.028,0.05,0.07,steel,g,0.03); bolt.rotation.set(0,0,Math.PI/2-0.5);
  vmMesh(new THREE.SphereGeometry(0.014,12,10),gunMetal,0.052,0.012,0.06,g);
  var act=part(g,actFrom,null);
  /* scope */
  tube(0.021,0.098,0.085,-0.19,gunMetal,g);
  tube(0.021,0.098,-0.19,-0.225,gunMetal,g,0,0.036); tube(0.036,0.098,-0.224,-0.285,gunMetal,g);
  tube(0.028,0.098,0.085,0.13,gunMetal,g);
  tube(0.031,0.098,-0.283,-0.286,lensMat,g); tube(0.024,0.098,0.129,0.133,lensMat,g);
  tube(0.026,0.098,-0.035,-0.075,gunMetal2,g);
  vmMesh(new THREE.CylinderGeometry(0.014,0.014,0.028,14),gunMetal,0,0.128,-0.055,g);
  var tur=vmMesh(new THREE.CylinderGeometry(0.014,0.014,0.028,14),gunMetal,0.028,0.098,-0.055,g); tur.rotation.z=Math.PI/2;
  [0.035,-0.14].forEach(function(z){ block(0.02,0.038,0.022,gunMetal,g,0,0.062,z); });
  var magFrom=g.children.length;
  profile([[-0.01,-0.04],[-0.1,-0.04],[-0.105,-0.115],[-0.015,-0.11]],0.036,gunMetal,g);
  var mag=part(g,magFrom,[0,-0.08,-0.055]);
  triggerGuard(g,0.05,-0.048);
  return model(g,[0,0.026,-0.94],[0.2,-0.2,-0.48],[0,-0.098,-0.4],{mag:mag,action:act,drop:[-0.03,-0.18,0.03],travel:[0,0,0.085],grab:[0,-0.04,0]});
}
/* M249 */
export function buildLMG(){
  var g=newGun();
  profile([[0.14,-0.05],[0.14,0.036],[0.1,0.05],[-0.24,0.05],[-0.26,0.03],[-0.26,-0.05]],0.066,gunMetal2,g);
  var actFrom=g.children.length;
  profile([[0.08,0.05],[0.07,0.075],[-0.17,0.078],[-0.2,0.05]],0.052,gunMetal,g);                /* feed cover */
  for (var i=0;i<6;i++) block(0.03,0.008,0.012,gunMetal2,g,0,0.082,0.04-i*0.032);
  var act=part(g,actFrom,[0,0.05,0.08]);
  tube(0.028,0.018,-0.26,-0.46,gunMetal,g);
  [-0.29,-0.32,-0.35,-0.38,-0.41].forEach(function(z){ tube(0.031,0.018,z,z-0.01,gunMetal2,g); });
  tube(0.015,0.02,-0.46,-0.75,steel,g);
  tube(0.02,0.02,-0.72,-0.79,gunMetal,g);
  tube(0.012,-0.02,-0.26,-0.58,gunMetal2,g);
  [-0.02,0.02].forEach(function(x){ tube(0.006,-0.042,-0.34,-0.62,gunMetal,g,x); }); /* folded bipod */
  profile([[-0.28,0.0],[-0.4,0.0],[-0.4,-0.045],[-0.29,-0.048]],0.058,polymer,g);
  block(0.006,0.05,0.008,gunMetal,g,0,0.07,-0.68);
  profile([[-0.3,0.05],[-0.33,0.105],[-0.46,0.105],[-0.47,0.05],[-0.455,0.05],[-0.448,0.09],[-0.342,0.09],[-0.315,0.05]],0.012,gunMetal,g,0.012); /* carry handle */
  var magFrom=g.children.length;
  profile([[-0.05,-0.05],[-0.21,-0.05],[-0.215,-0.21],[-0.055,-0.2]],0.095,boxGreen,g,-0.008);
  block(0.1,0.016,0.15,gunMetal,g,-0.008,-0.064,-0.13);
  for (var k=0;k<7;k++){                                                       /* belt */
    var a=k/6; tube(0.0085,-0.062+a*0.052,-0.13-0.033,-0.13+0.022,brass,g,-0.052+a*0.022);
  }
  var mag=part(g,magFrom,[-0.008,-0.13,-0.13]);
  profile([[0.13,0.03],[0.42,0.016],[0.44,0.01],[0.435,-0.11],[0.405,-0.11],[0.14,-0.045]],0.044,polymer,g,0,
    [[[0.2,0.008],[0.385,-0.004],[0.385,-0.072]]]);
  profile([[0.11,-0.045],[0.06,-0.05],[0.09,-0.09],[0.115,-0.17],[0.165,-0.158],[0.13,-0.075],[0.135,-0.045]],0.034,polymer,g);
  triggerGuard(g,0.025,-0.05);
  return model(g,[0,0.02,-0.8],[0.21,-0.21,-0.48],[0,-0.098,-0.42],{mag:mag,action:act,drop:[-0.05,-0.3,0.04],travel:[0,0,0],swing:0.95,grab:[0,-0.07,0]});
}
/* M79 */
export function buildLauncher(){
  var g=newGun();
  var actFrom=g.children.length;
  tube(0.047,0.022,-0.06,-0.47,olive,g);
  tube(0.053,0.022,-0.46,-0.5,gunMetal,g); tube(0.053,0.022,-0.04,-0.09,gunMetal,g);
  tube(0.037,0.022,-0.499,-0.502,bore,g);
  var act=part(g,actFrom,[0,-0.03,-0.06]);
  profile([[0.08,-0.05],[0.08,0.045],[0.03,0.062],[-0.06,0.062],[-0.07,-0.045]],0.064,gunMetal,g);
  profile([[-0.08,-0.012],[-0.3,-0.012],[-0.31,-0.04],[-0.28,-0.056],[-0.085,-0.056]],0.062,woodMat,g);
  profile([[0.075,0.01],[0.15,-0.004,0.11,-0.012],[0.42,-0.04],[0.445,-0.045],[0.43,-0.165],[0.4,-0.162],[0.19,-0.095,0.29,-0.1],[0.12,-0.13],[0.07,-0.05]],0.046,woodMat,g);
  profile([[0.442,-0.043],[0.466,-0.05],[0.45,-0.17],[0.427,-0.167]],0.05,rubber,g);
  triggerGuard(g,0.025,-0.05);
  [-0.016,0.016].forEach(function(x){ block(0.005,0.07,0.008,gunMetal,g,x,0.103,-0.22); });
  block(0.037,0.006,0.008,gunMetal,g,0,0.11,-0.22); block(0.037,0.006,0.008,gunMetal,g,0,0.138,-0.22);
  block(0.008,0.028,0.012,gunMetal,g,0,0.08,-0.47);
  var shell=shellPart(g,0,0.033);
  shell.userData.seat.set(0,0.022,-0.03); shell.position.copy(shell.userData.seat);
  return model(g,[0,0.022,-0.52],[0.2,-0.2,-0.42],[0,-0.11,-0.38],{mag:shell,loose:true,action:act,drop:[-0.05,-0.14,0.12],travel:[0,0,0],swing:-0.6,grab:[0,-0.03,0.04]});
}
/* Katana */
export function buildKatana(){
  var g=newGun();
  profile([[-0.17,-0.008],[-0.78,0.03,-0.48,-0.012],[-0.95,0.11,-0.9,0.055],[-0.86,0.09],[-0.6,0.05,-0.73,0.062],[-0.17,0.03,-0.4,0.026]],0.008,bladeMat,g);
  profile([[-0.17,0.012],[-0.62,0.03,-0.4,0.01],[-0.62,0.035],[-0.17,0.018]],0.0095,steel,g);
  var guard=tube(0.047,0.012,-0.158,-0.172,brass,g); guard.scale.x=0.75;
  tube(0.018,0.01,-0.158,0.12,rubber,g);
  for (var i=0;i<6;i++){
    [0.75,-0.75].forEach(function(t){
      var wrap=block(0.039,0.006,0.008,shellRed,g,0,0.01,-0.13+i*0.043); wrap.rotation.y=t;
    });
  }
  tube(0.021,0.01,0.12,0.14,brass,g);
  g.rotation.z=0.5; g.rotation.y=-0.25;
  return model(g,[0,0.02,-0.9],[0.24,-0.24,-0.38],[0.16,-0.2,-0.36]);
}

/* Combat knife */
export function buildKnife(){
  var g=newGun();
  profile([[-0.05,-0.014],[-0.2,-0.01],[-0.27,0.022,-0.25,-0.004],[-0.2,0.022],[-0.05,0.02]],0.006,bladeMat,g);
  profile([[-0.06,0.02],[-0.17,0.021],[-0.165,0.012],[-0.06,0.011]],0.0075,steel,g);
  block(0.02,0.06,0.012,gunMetal,g,0,0.003,-0.046);
  tube(0.015,0.002,-0.04,0.075,rubber,g); tube(0.017,0.002,0.075,0.088,gunMetal,g);
  g.rotation.z=0.3;
  return model(g,[0,0.01,-0.28],[0.2,-0.19,-0.36],[0.16,-0.18,-0.36]);
}
/* A grenade in the hand. The camera code picks the body that matches the chosen kind. */
export function buildNade(){
  var g=newGun(), kinds={}, colors={he:0x3f4a2c,flash:0x8d949c,smoke:0x57606a,molotov:0x7a3b16,decoy:0x6b6f3a};
  Object.keys(colors).forEach(function(k){
    var b=new THREE.Group(), mat=gunMetal.clone(); g.add(b); kinds[k]=b;
    mat.color.setHex(colors[k]); mat.metalness=0.4; mat.roughness=0.5;
    if (k==="he") vmMesh(new THREE.SphereGeometry(0.036,16,12),mat,0,0,0,b);
    else if (k==="molotov"){
      vmMesh(new THREE.CylinderGeometry(0.026,0.03,0.11,14),mat,0,0,0,b);
      vmMesh(new THREE.CylinderGeometry(0.012,0.02,0.05,12),mat,0,0.078,0,b); block(0.018,0.04,0.018,sleeveMat,b,0,0.115,0);
    } else {
      vmMesh(new THREE.CylinderGeometry(0.027,0.027,0.11,16),mat,0,0,0,b);
      if (k!=="flash") vmMesh(new THREE.CylinderGeometry(0.0275,0.0275,0.02,16),k==="smoke"?boxGreen:brass,0,0.02,0,b);
    }
    if (k!=="molotov"){
      var top=k==="he"?0.036:0.055;
      vmMesh(new THREE.CylinderGeometry(0.01,0.012,0.02,12),steel,0,top+0.006,0,b);
      block(0.009,0.06,0.006,steel,b,0.018,top-0.02,0.012);
      var ring=vmMesh(new THREE.TorusGeometry(0.012,0.002,8,18),steel,-0.02,top+0.008,0,b); ring.rotation.y=0.6;
    }
  });
  var m=model(g,[0,0.02,-0.05],[0.2,-0.18,-0.36],[0.18,-0.18,-0.36]);
  m.kinds=kinds;
  return m;
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initRenderGuns() {

/* ============================== viewmodel guns ============================== */
viewmodel = new THREE.Group();
camera.add(viewmodel);
/* A small studio environment so the metal has something to reflect. */
var env=studioEnvironment();
var std=function(o){ var m=new THREE.MeshStandardMaterial(o); m.envMap=env; return m; };
gunMetal = std({color:0x2b2e33,roughness:0.36,metalness:0.9});
gunMetal2 = std({color:0x44484f,roughness:0.42,metalness:0.85});
steel = std({color:0x8b9098,roughness:0.3,metalness:0.95});
magMat = std({color:0x3a302a,roughness:0.45,metalness:0.75});
polymer = std({color:0x2e3134,roughness:0.68,metalness:0.1});
rubber = std({color:0x101112,roughness:0.95});
woodMat = std({map:woodGrain("#8a4a20","#4a2208"),roughness:0.42,metalness:0.05,envMapIntensity:0.5});
woodDarkMat = std({map:woodGrain("#5e3014","#2a1204"),roughness:0.5,envMapIntensity:0.5});
awpGreen = std({color:0x4b5a34,roughness:0.55,metalness:0.15,envMapIntensity:0.7});
boxGreen = std({color:0x46502f,roughness:0.7,metalness:0.25});
olive = std({color:0x4a5038,roughness:0.45,metalness:0.6});
brass = std({color:0xc9a04a,roughness:0.28,metalness:0.95});
shellRed = std({color:0x93231b,roughness:0.55});
bladeMat = std({color:0xdfe8f0,roughness:0.14,metalness:1,envMapIntensity:1.6});
lensMat = std({color:0x14304a,roughness:0.05,metalness:0.8,emissive:0x07233a,envMapIntensity:2});
bore = new THREE.MeshBasicMaterial({color:0x030303});
gloveMat = std({color:0x26281f,roughness:0.82,envMapIntensity:0.4});
knuckleMat = std({color:0x15160f,roughness:0.6,envMapIntensity:0.4});
sleeveMat = std({map:fabric("#4a5138"),roughness:0.95,envMapIntensity:0.25});
gunModels = [buildRifle(),buildShotgun(),buildPistol(),buildSMG(),buildSniper(),buildLMG(),buildLauncher(),buildKatana(),buildKnife(),buildNade()].concat(buildMatchGuns({
  profile:profile,tube:tube,block:block,ring:ring,part:part,shellPart:shellPart,triggerGuard:triggerGuard,model:model,newGun:newGun,vmMesh:vmMesh,
  mats:{gunMetal:gunMetal,gunMetal2:gunMetal2,steel:steel,magMat:magMat,polymer:polymer,rubber:rubber,woodMat:woodMat,woodDarkMat:woodDarkMat,
    awpGreen:awpGreen,olive:olive,brass:brass,lensMat:lensMat,bore:bore,
    tan:std({color:0x9a7f56,roughness:0.6,metalness:0.1,envMapIntensity:0.6}),yellow:std({color:0xd9b21f,roughness:0.5}),
    amber:std({color:0x5d4a34,roughness:0.25,metalness:0.1})}}));
/* the bought scope, bolted on top of each gun that can take one: [index, height, z] */
[[0,0.06,-0.06],[1,0.058,-0.06],[2,0.066,-0.07],[3,0.052,-0.06],[5,0.084,-0.08],[6,0.066,0.01]].forEach(function(o){
  var g=gunModels[o[0]].group, from=g.children.length, y=o[1]+0.026, z=o[2];
  block(0.018,0.026,0.06,gunMetal,g,0,o[1]+0.006,z);
  tube(0.019,y,z+0.055,z-0.06,gunMetal,g);
  tube(0.019,y,z-0.06,z-0.085,gunMetal,g,0,0.027); tube(0.027,y,z-0.085,z-0.11,gunMetal,g);
  tube(0.023,y,z-0.108,z-0.112,lensMat,g); tube(0.02,y,z+0.055,z+0.059,lensMat,g);
  vmMesh(new THREE.CylinderGeometry(0.009,0.009,0.018,12),gunMetal2,0,y+0.024,z,g);
  var optic=part(g,from); optic.visible=false; gunModels[o[0]].optic=optic;
});
/* akimbo: second USP in the left hand */
akimboModel = buildPistol();
akimboModel.group.visible=false;
/* the left-hand Beretta */
dualModel = {group:gunModels[gunIndex("dualies")].group.clone(true)};
viewmodel.add(dualModel.group); dualModel.group.visible=false;
handR = makeHand(0.215,-0.26,-0.32,0);
handL = makeHand(0.2,-0.235,-0.62,0.15);
muzzleFlash = new THREE.Group(); viewmodel.add(muzzleFlash);
flashSprite = glowSprite("rgba(255,180,70,.95)",0.42,0);
muzzleFlash.add(flashSprite);
flashCore = glowSprite("rgba(255,240,200,1)",0.2,0);
muzzleFlash.add(flashCore);
flashLight = new THREE.PointLight(0xffb45e,0,13,2);
scene.add(flashLight);
/* Short-range fill so the weapon reads at night without lighting the street. */
var key=new THREE.PointLight(0xd8e2ff,1.5,1.7,2); key.position.set(-0.42,0.3,-0.25); camera.add(key);
var rim=new THREE.PointLight(0xffc48a,0.5,1.7,2); rim.position.set(0.6,0.18,-0.75); camera.add(rim);
viewmodel.traverse(function(o){ o.castShadow=false; o.receiveShadow=false; });
}
