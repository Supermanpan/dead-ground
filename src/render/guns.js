import * as THREE from "three";
import { glowSprite } from "./textures.js";
import { MAT, box, camera, cyl, scene, sph } from "./renderer.js";

export var viewmodel, gunMetal, gunMetal2, gloveMat, sleeveMat, gunModels, akimboModel, handR, handL, muzzleFlash, flashSprite, flashCore, flashLight;

export function vmMesh(geo,mat,x,y,z,parent){
  var m=new THREE.Mesh(geo,mat); m.position.set(x,y,z);
  (parent||viewmodel).add(m); return m;
}
export function makeHand(x,y,z,ry){
  var g=new THREE.Group(); g.position.set(x,y,z); g.rotation.y=ry||0; viewmodel.add(g);
  var palm=vmMesh(sph(0.042,12),gloveMat,0,0,0,g); palm.scale.set(0.9,1.05,1.25);
  for (var f=0;f<4;f++){
    var fin=vmMesh(cyl(0.0095,0.0105,0.055,6),gloveMat,(f-1.5)*0.019,-0.028,-0.012,g);
    fin.rotation.x=1.15;
  }
  var thumb=vmMesh(cyl(0.0105,0.0115,0.05,6),gloveMat,0.04,-0.01,-0.02,g);
  thumb.rotation.z=0.7; thumb.rotation.x=0.5;
  var wrist=vmMesh(cyl(0.034,0.04,0.16,10),sleeveMat,0.015,-0.045,0.1,g);
  wrist.rotation.x=1.25; wrist.rotation.z=-0.25;
  return g;
}
export function buildRifle(){
  var g=new THREE.Group(); viewmodel.add(g);
  vmMesh(box(0.052,0.085,0.46),gunMetal,0,0,-0.1,g);                    /* receiver */
  vmMesh(box(0.046,0.06,0.3),MAT.wood,0,-0.008,-0.46,g);                 /* handguard */
  var barrel=vmMesh(cyl(0.011,0.011,0.34,10),gunMetal2,0,0.018,-0.72,g);
  barrel.rotation.x=Math.PI/2;
  var muzzle=vmMesh(cyl(0.017,0.017,0.07,10),gunMetal,0,0.018,-0.9,g);
  muzzle.rotation.x=Math.PI/2;
  vmMesh(box(0.008,0.055,0.012),gunMetal,0,0.062,-0.78,g);               /* front sight */
  vmMesh(box(0.04,0.03,0.05),gunMetal,0,0.058,0.02,g);                   /* rear sight */
  vmMesh(box(0.006,0.02,0.006),gunMetal2,0,0.082,-0.78,g);
  var mag=vmMesh(box(0.04,0.21,0.075),gunMetal2,0,-0.145,-0.16,g);       /* curved mag */
  mag.rotation.x=0.34;
  var mag2=vmMesh(box(0.038,0.12,0.07),gunMetal2,0,-0.245,-0.205,g);
  mag2.rotation.x=0.55;
  var grip=vmMesh(box(0.04,0.13,0.055),MAT.woodDark,0,-0.105,0.1,g);
  grip.rotation.x=0.42;
  var stock=vmMesh(box(0.045,0.1,0.3),MAT.wood,0,-0.028,0.3,g);
  stock.rotation.x=0.1;
  vmMesh(box(0.048,0.13,0.03),MAT.woodDark,0,-0.055,0.45,g);
  var rod=vmMesh(cyl(0.005,0.005,0.4,6),gunMetal2,0,-0.032,-0.55,g);
  rod.rotation.x=Math.PI/2;
  return {group:g,muzzle:new THREE.Vector3(0,0.018,-0.95),
    hip:new THREE.Vector3(0.21,-0.21,-0.42),ads:new THREE.Vector3(0,-0.082,-0.38)};
}
export function buildShotgun(){
  var g=new THREE.Group(); viewmodel.add(g);
  vmMesh(box(0.055,0.09,0.34),gunMetal,0,0,0.02,g);
  var barrel=vmMesh(cyl(0.016,0.016,0.62,12),gunMetal2,0,0.032,-0.46,g);
  barrel.rotation.x=Math.PI/2;
  var tube=vmMesh(cyl(0.014,0.014,0.52,10),gunMetal,0,-0.018,-0.42,g);
  tube.rotation.x=Math.PI/2;
  var pump=vmMesh(cyl(0.032,0.032,0.19,12),MAT.wood,0,-0.012,-0.44,g);
  pump.rotation.x=Math.PI/2; pump.scale.x=0.82;
  vmMesh(sph(0.009,8),new THREE.MeshStandardMaterial({color:0xffd75e,emissive:0xaa7711,emissiveIntensity:0.8}),
    0,0.055,-0.75,g);
  var grip=vmMesh(box(0.042,0.13,0.055),MAT.woodDark,0,-0.1,0.14,g);
  grip.rotation.x=0.45;
  var stock=vmMesh(box(0.047,0.105,0.32),MAT.wood,0,-0.03,0.34,g);
  stock.rotation.x=0.1;
  vmMesh(box(0.05,0.135,0.03),MAT.woodDark,0,-0.06,0.5,g);
  for (var i=0;i<3;i++){ /* shells on side saddle */
    var sh=vmMesh(cyl(0.011,0.011,0.045,8),
      new THREE.MeshStandardMaterial({color:0xb03024,roughness:0.5}),0.036,0.01,-0.02+i*0.055,g);
    sh.rotation.x=0.2;
  }
  return {group:g,muzzle:new THREE.Vector3(0,0.032,-0.79),
    hip:new THREE.Vector3(0.21,-0.215,-0.4),ads:new THREE.Vector3(0,-0.058,-0.36)};
}
export function buildPistol(){
  var g=new THREE.Group(); viewmodel.add(g);
  vmMesh(box(0.042,0.055,0.24),gunMetal,0,0.028,-0.08,g);               /* slide */
  vmMesh(box(0.04,0.04,0.2),gunMetal2,0,-0.018,-0.06,g);                 /* frame */
  var tip=vmMesh(cyl(0.013,0.013,0.03,10),gunMetal,0,0.028,-0.21,g);
  tip.rotation.x=Math.PI/2;
  vmMesh(box(0.007,0.028,0.01),gunMetal,0,0.068,-0.185,g);
  vmMesh(box(0.036,0.026,0.03),gunMetal,0,0.066,0.03,g);
  var grip=vmMesh(box(0.04,0.15,0.06),new THREE.MeshStandardMaterial({color:0x2a2c2e,roughness:0.85}),
    0,-0.1,0.045,g);
  grip.rotation.x=0.3;
  vmMesh(box(0.008,0.045,0.07),gunMetal2,0,-0.055,-0.045,g);             /* trigger guard hint */
  return {group:g,muzzle:new THREE.Vector3(0,0.028,-0.23),
    hip:new THREE.Vector3(0.19,-0.2,-0.38),ads:new THREE.Vector3(0,-0.07,-0.34)};
}
export function buildSMG(){
  var g=new THREE.Group(); viewmodel.add(g);
  vmMesh(box(0.05,0.075,0.34),gunMetal,0,0,-0.06,g);
  var barrel=vmMesh(cyl(0.012,0.012,0.2,10),gunMetal2,0,0.015,-0.32,g); barrel.rotation.x=Math.PI/2;
  var sup=vmMesh(cyl(0.026,0.026,0.16,12),gunMetal,0,0.015,-0.46,g); sup.rotation.x=Math.PI/2;
  vmMesh(box(0.035,0.17,0.055),gunMetal2,0,-0.115,-0.1,g).rotation.x=0.12;
  vmMesh(box(0.04,0.11,0.05),gunMetal2,0,-0.09,0.09,g).rotation.x=0.4;
  vmMesh(box(0.045,0.07,0.2),gunMetal2,0,-0.01,0.22,g);
  vmMesh(box(0.008,0.04,0.01),gunMetal,0,0.055,-0.3,g);
  vmMesh(sph(0.008,8),new THREE.MeshStandardMaterial({color:0x7dff5e,emissive:0x2a8a1e,emissiveIntensity:1.4}),0,0.078,-0.3,g);
  return {group:g,muzzle:new THREE.Vector3(0,0.015,-0.55),
    hip:new THREE.Vector3(0.2,-0.2,-0.4),ads:new THREE.Vector3(0,-0.07,-0.36)};
}
export function buildSniper(){
  var g=new THREE.Group(); viewmodel.add(g);
  vmMesh(box(0.05,0.08,0.42),new THREE.MeshStandardMaterial({color:0x2e3a2c,roughness:0.7}),0,0,-0.05,g);
  var barrel=vmMesh(cyl(0.013,0.013,0.55,10),gunMetal,0,0.02,-0.52,g); barrel.rotation.x=Math.PI/2;
  var brake=vmMesh(cyl(0.024,0.024,0.09,10),gunMetal2,0,0.02,-0.82,g); brake.rotation.x=Math.PI/2;
  var scope=vmMesh(cyl(0.026,0.026,0.2,14),gunMetal,0,0.085,-0.08,g); scope.rotation.x=Math.PI/2;
  var lens=vmMesh(cyl(0.03,0.03,0.03,14),new THREE.MeshStandardMaterial({color:0x1c4a6e,emissive:0x0e3a5e,emissiveIntensity:1.2,roughness:0.15,metalness:0.6}),0,0.085,-0.19,g); lens.rotation.x=Math.PI/2;
  vmMesh(box(0.04,0.13,0.06),gunMetal2,0,-0.1,-0.02,g).rotation.x=0.25;
  vmMesh(box(0.04,0.12,0.05),gunMetal2,0,-0.095,0.13,g).rotation.x=0.42;
  var stock=vmMesh(box(0.045,0.1,0.3),new THREE.MeshStandardMaterial({color:0x2e3a2c,roughness:0.75}),0,-0.03,0.32,g); stock.rotation.x=0.08;
  return {group:g,muzzle:new THREE.Vector3(0,0.02,-0.88),
    hip:new THREE.Vector3(0.21,-0.21,-0.42),ads:new THREE.Vector3(0,-0.085,-0.4)};
}
export function buildLMG(){
  var g=new THREE.Group(); viewmodel.add(g);
  vmMesh(box(0.065,0.11,0.5),gunMetal2,0,0,-0.08,g);
  var barrel=vmMesh(cyl(0.016,0.016,0.42,10),gunMetal,0,0.025,-0.54,g); barrel.rotation.x=Math.PI/2;
  vmMesh(box(0.09,0.16,0.2),new THREE.MeshStandardMaterial({color:0x4a5232,roughness:0.7,metalness:0.3}),0,-0.15,-0.12,g);
  vmMesh(box(0.02,0.05,0.3),gunMetal,0,0.085,-0.12,g);
  vmMesh(box(0.045,0.13,0.055),gunMetal2,0,-0.11,0.14,g).rotation.x=0.42;
  var stock=vmMesh(box(0.05,0.11,0.28),gunMetal2,0,-0.03,0.32,g); stock.rotation.x=0.08;
  for (var i=0;i<5;i++) vmMesh(cyl(0.011,0.011,0.05,8),
    new THREE.MeshStandardMaterial({color:0xc9a83a,metalness:0.8,roughness:0.35}),0.045,-0.05,-0.2+i*0.05,g);
  return {group:g,muzzle:new THREE.Vector3(0,0.025,-0.77),
    hip:new THREE.Vector3(0.22,-0.23,-0.42),ads:new THREE.Vector3(0,-0.09,-0.4)};
}
export function buildLauncher(){
  var g=new THREE.Group(); viewmodel.add(g);
  var tube=vmMesh(cyl(0.045,0.045,0.55,16),new THREE.MeshStandardMaterial({color:0x3a4034,roughness:0.55,metalness:0.5}),0,0.01,-0.2,g); tube.rotation.x=Math.PI/2;
  var mouth=vmMesh(cyl(0.052,0.052,0.05,16),gunMetal,0,0.01,-0.48,g); mouth.rotation.x=Math.PI/2;
  vmMesh(box(0.05,0.09,0.22),gunMetal2,0,-0.06,0.02,g);
  vmMesh(box(0.042,0.13,0.055),MAT.woodDark,0,-0.12,0.1,g).rotation.x=0.42;
  var stock=vmMesh(box(0.047,0.105,0.28),MAT.wood,0,-0.04,0.3,g); stock.rotation.x=0.1;
  vmMesh(box(0.008,0.05,0.012),gunMetal,0,0.08,-0.42,g);
  return {group:g,muzzle:new THREE.Vector3(0,0.01,-0.52),
    hip:new THREE.Vector3(0.21,-0.22,-0.4),ads:new THREE.Vector3(0,-0.075,-0.38)};
}
export function buildKatana(){
  var g=new THREE.Group(); viewmodel.add(g);
  var blade=vmMesh(box(0.006,0.045,0.72),
    new THREE.MeshStandardMaterial({color:0xd8e4ee,roughness:0.12,metalness:0.95,emissive:0x223344,emissiveIntensity:0.5}),0,0.02,-0.55,g);
  blade.rotation.x=0.06;
  vmMesh(box(0.005,0.02,0.14),blade.material,0,0.045,-0.95,g).rotation.x=0.35;
  var guard=vmMesh(cyl(0.045,0.045,0.012,16),new THREE.MeshStandardMaterial({color:0xc9a83a,metalness:0.85,roughness:0.3}),0,0.005,-0.18,g);
  guard.rotation.x=Math.PI/2;
  var grip=vmMesh(cyl(0.017,0.017,0.26,10),new THREE.MeshStandardMaterial({color:0x1c1c26,roughness:0.9}),0,-0.01,-0.03,g);
  grip.rotation.x=Math.PI/2-0.12;
  for (var i=0;i<4;i++){ var wrap=vmMesh(cyl(0.019,0.019,0.02,10),
    new THREE.MeshStandardMaterial({color:0xc92e22,roughness:0.7}),0,-0.01+(i-1.5)*0.008,0.06-i*0.055,g);
    wrap.rotation.x=Math.PI/2-0.12; }
  g.rotation.z=0.5; g.rotation.y=-0.25;
  return {group:g,muzzle:new THREE.Vector3(0,0.02,-0.9),
    hip:new THREE.Vector3(0.24,-0.24,-0.38),ads:new THREE.Vector3(0.16,-0.2,-0.36)};
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initRenderGuns() {

/* ============================== viewmodel guns ============================== */
viewmodel = new THREE.Group();
camera.add(viewmodel);
gunMetal = new THREE.MeshStandardMaterial({color:0x23262a,roughness:0.42,metalness:0.85});
gunMetal2 = new THREE.MeshStandardMaterial({color:0x33373d,roughness:0.5,metalness:0.8});
gloveMat = new THREE.MeshStandardMaterial({color:0x2c2f26,roughness:0.9});
sleeveMat = new THREE.MeshStandardMaterial({color:0x3a4034,roughness:0.95});
gunModels = [buildRifle(),buildShotgun(),buildPistol(),buildSMG(),buildSniper(),buildLMG(),buildLauncher(),buildKatana()];
/* akimbo: second USP in the left hand */
akimboModel = buildPistol();
akimboModel.group.visible=false;
handR = makeHand(0.215,-0.26,-0.32,0);
handL = makeHand(0.2,-0.235,-0.62,0.15);
muzzleFlash = new THREE.Group(); viewmodel.add(muzzleFlash);
flashSprite = glowSprite("rgba(255,180,70,.95)",0.42,0);
muzzleFlash.add(flashSprite);
flashCore = glowSprite("rgba(255,240,200,1)",0.2,0);
muzzleFlash.add(flashCore);
flashLight = new THREE.PointLight(0xffb45e,0,13,2);
scene.add(flashLight);
viewmodel.traverse(function(o){ o.castShadow=false; o.receiveShadow=false; });
}
