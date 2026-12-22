import * as THREE from "three";
import { S } from "../core/state.js";
import { choice, clamp, lerp, rand, randi } from "../core/utils";
import { box, cyl, mesh, scene, sph } from "../render/renderer.js";

export var SKIN_TONES, SHIRTS, PANTS, HAIR, _matCache;

export function limb(r1,r2,len,mat){
  var pivot=new THREE.Group();
  var m=mesh(cyl(r2,r1,len,10),mat,0,-len/2,0,pivot);
  var joint=mesh(sph(r1*0.96,10),mat,0,0,0,pivot);
  return pivot;
}
export function sharedMat(color,rough,emissive,ei){
  var k=color+"_"+rough+"_"+(emissive||0);
  if (!_matCache[k]) _matCache[k]=new THREE.MeshStandardMaterial({
    color:color,roughness:rough,emissive:emissive||0x000000,emissiveIntensity:ei||1});
  return _matCache[k];
}
export function buildZombieMesh(type){
  var brute=type==="brute", runner=type==="runner";
  var bulk=brute?1.55:(runner?0.86:
    type==="armored"?1.38:(type==="spitter"?1.22:(type==="exploder"?1.12:
    (type==="stalker"||type==="leaper")?0.8:(type==="screamer"?0.84:1))));
  var skinCol=choice(SKIN_TONES), shirtCol=choice(SHIRTS);
  if (type==="spitter"){ skinCol=0x7fae4e; shirtCol=0x3d4a22; }
  if (type==="exploder"){ skinCol=0xb08a5e; shirtCol=0x6e3a1e; }
  if (type==="screamer"){ skinCol=0xcac4ae; shirtCol=0x2c2c34; }
  if (type==="stalker"){ skinCol=0x4a4a5e; shirtCol=0x1c1c26; }
  if (type==="leaper"){ skinCol=0xa89a6d; shirtCol=0x4a3a26; }
  if (type==="armored"){ shirtCol=0x39424e; }
  var skin=new THREE.MeshStandardMaterial({color:skinCol,roughness:0.72,metalness:0});
  var shirt=new THREE.MeshStandardMaterial({color:shirtCol,roughness:0.94});
  if (type==="stalker"){
    skin.transparent=true; skin.opacity=0.55;
    shirt.transparent=true; shirt.opacity=0.55;
  }
  var pants=sharedMat(choice(PANTS),0.95);
  var hairM=sharedMat(choice(HAIR),1);
  var bloodM=sharedMat(0x4d0f0a,0.55);
  var g=new THREE.Group();
  var hips=new THREE.Group(); hips.position.y=0.98; g.add(hips);

  /* pelvis + torso (tapered, hunched) */
  var pelvis=mesh(cyl(0.19*bulk,0.16*bulk,0.26,12),pants,0,0.02,0,hips);
  pelvis.scale.z=0.72;
  var torsoG=new THREE.Group(); torsoG.position.y=0.08; hips.add(torsoG);
  var torso=mesh(cyl(0.235*bulk,0.165*bulk,0.5,14),shirt,0,0.24,0,torsoG);
  torso.scale.z=0.68;
  var chest=mesh(sph(0.235*bulk,14),shirt,0,0.44,0,torsoG);
  chest.scale.set(1.12,0.72,0.68);
  /* torn shirt: skin + wound patches showing through */
  for (var i=0;i<randi(2,4);i++){
    var patch=mesh(sph(rand(0.05,0.11)*bulk,8),Math.random()<0.55?bloodM:skin,
      rand(-0.16,0.16)*bulk,rand(0.08,0.44),0.13*bulk,torsoG);
    patch.scale.z=0.32;
  }
  if (brute){ /* exposed ribs / gut wound */
    var gut=mesh(sph(0.17,10),bloodM,0,0.16,0.15,torsoG); gut.scale.set(1,1.25,0.4);
  }

  /* head */
  var neckG=new THREE.Group(); neckG.position.y=0.52; torsoG.add(neckG);
  mesh(cyl(0.055*bulk,0.065*bulk,0.14,10),skin,0,0.02,0,neckG);
  var headG=new THREE.Group(); headG.position.y=0.13; neckG.add(headG);
  var head=mesh(sph(0.128,18),skin,0,0.035,0,headG);
  head.scale.set(0.88,1.12,0.94);
  var jaw=mesh(box(0.13,0.09,0.13),skin,0,-0.075,0.035,headG);
  jaw.rotation.x=rand(0.15,0.5); /* hanging jaw */
  if (type==="screamer"){
    jaw.scale.set(1.25,1.5,1.3); jaw.position.y=-0.14; jaw.rotation.x=0.95;
    var maw=mesh(sph(0.085,10),sharedMat(0x1a0202,0.6),0,-0.055,0.1,headG);
    maw.scale.set(0.95,1.35,0.55); maw.castShadow=false;
  }
  if (type==="spitter"){
    var throat=mesh(sph(0.11,12),
      new THREE.MeshStandardMaterial({color:0x7ee63a,emissive:0x3d8a12,emissiveIntensity:1.7,roughness:0.35}),
      0,-0.1,0.1,neckG);
    throat.scale.set(1,1.25,0.9);
  }
  var mouth=mesh(box(0.085,0.045,0.03),sharedMat(0x2a0805,0.6),
    0,-0.045,0.115,headG);
  mouth.castShadow=false;
  /* teeth */
  mesh(box(0.07,0.02,0.012),sharedMat(0xcac2a4,0.5),
    0,-0.028,0.128,headG).castShadow=false;
  /* sunken glowing eyes */
  var eyeCol=type==="spitter"?0x7ee63a:(type==="leaper"?0xffd75e:
    type==="screamer"?0xffffff:(type==="stalker"?0xb46bff:
    type==="exploder"?0xff9a3d:0xff2a18));
  var eyeM=sharedMat(0x1a0505,0.4,eyeCol,1.9);
  [-0.048,0.048].forEach(function(xo){
    var socket=mesh(sph(0.032,8),sharedMat(0x2c2a22,1),xo,0.06,0.112,headG);
    socket.scale.z=0.5; socket.castShadow=false;
    var eye=mesh(sph(0.017,8),eyeM,xo,0.06,0.132,headG);
    eye.castShadow=false;
  });
  /* nose + ears */
  var nose=mesh(cyl(0.008,0.02,0.05,6),skin,0,0.03,0.13,headG);
  nose.rotation.x=1.2;
  [-0.115,0.115].forEach(function(xo){
    var ear=mesh(sph(0.032,8),skin,xo,0.05,0,headG); ear.scale.set(0.4,1,0.7);
  });
  /* hair cap (patchy) */
  if (Math.random()<0.85){
    var hair=mesh(sph(0.142,16),hairM,0,0.085,-0.018,headG);
    hair.scale.set(0.9,1.05,0.96);
    hair.material=hairM;
    /* flatten front by overlaying forehead skin */
    var brow=mesh(sph(0.128,14),skin,0,0.045,0.035,headG);
    brow.scale.set(0.86,1.05,0.9);
  }
  /* face wound */
  if (Math.random()<0.6){
    var fw=mesh(sph(rand(0.03,0.06),8),bloodM,rand(-0.08,0.08),rand(-0.02,0.1),0.105,headG);
    fw.scale.z=0.35; fw.castShadow=false;
  }

  /* arms: shoulders -> upper -> elbow -> forearm -> hand */
  function makeArm(side){
    var sh=new THREE.Group();
    sh.position.set(side*0.27*bulk,0.46,0); torsoG.add(sh);
    var upper=limb(0.062*bulk,0.05*bulk,0.3,Math.random()<0.6?shirt:skin);
    sh.add(upper);
    var el=new THREE.Group(); el.position.y=-0.3; upper.add(el);
    var fore=limb(0.048*bulk,0.04*bulk,0.28,skin);
    el.add(fore);
    var hand=mesh(sph(0.055*bulk,10),skin,0,-0.31,0,fore);
    hand.scale.set(0.85,1.25,0.5);
    for (var f=0;f<4;f++){
      var fin=mesh(cyl(0.009,0.011,0.085,5),skin,(f-1.5)*0.024*bulk,-0.4,0.01,fore);
      fin.rotation.x=rand(-0.5,-0.15);
    }
    /* bloodied hands/forearms */
    if (Math.random()<0.7){
      var bh=mesh(sph(0.05*bulk,8),bloodM,0,-0.3,0.015,fore);
      bh.scale.set(0.9,1.2,0.55);
    }
    return {sh:sh,el:el};
  }
  var armL=makeArm(-1), armR=makeArm(1);

  /* legs */
  function makeLeg(side){
    var hip=new THREE.Group();
    hip.position.set(side*0.11*bulk,-0.06,0); hips.add(hip);
    var thigh=limb(0.085*bulk,0.062*bulk,0.44,pants);
    hip.add(thigh);
    var knee=new THREE.Group(); knee.position.y=-0.44; thigh.add(knee);
    var shin=limb(0.058*bulk,0.042*bulk,0.42,Math.random()<0.5?pants:skin);
    knee.add(shin);
    var foot=mesh(box(0.09*bulk,0.06,0.24),sharedMat(0x24211c,0.9),
      0,-0.45,0.055,shin);
    return {hip:hip,knee:knee};
  }
  var legL=makeLeg(-1), legR=makeLeg(1);

  /* type silhouettes */
  var extra=null;
  if (type==="spitter"){
    var sac=mesh(sph(0.3,14),
      new THREE.MeshStandardMaterial({color:0x6ec81e,emissive:0x2e6a0a,emissiveIntensity:1.5,roughness:0.3}),
      0,0.34,-0.24,torsoG);
    sac.scale.set(1.05,1.3,0.8); extra=sac;
    var belly=mesh(sph(0.26,12),skin,0,0.1,0.13,torsoG);
    belly.scale.set(1,1.15,0.75);
  }
  if (type==="exploder"){
    var core=mesh(sph(0.27,14),
      new THREE.MeshStandardMaterial({color:0xff7a2e,emissive:0xcc4408,emissiveIntensity:2.2,roughness:0.3}),
      0,0.22,0.14,torsoG);
    core.scale.set(1,1.25,0.85); extra=core;
    [-0.2,0.2].forEach(function(xo){
      var blister=mesh(sph(0.11,10),core.material,xo,0.48,-0.14,torsoG);
      blister.castShadow=false;
    });
  }
  if (type==="armored"){
    var plateMat=new THREE.MeshStandardMaterial({color:0x59636e,roughness:0.32,metalness:0.9});
    var chestPlate=mesh(box(0.58,0.62,0.13),plateMat,0,0.3,0.24,torsoG);
    chestPlate.rotation.x=0.1;
    mesh(box(0.5,0.34,0.11),plateMat,0,-0.02,0.2,torsoG);
    [-0.42,0.42].forEach(function(xo){
      var pad=mesh(sph(0.19,12),plateMat,xo,0.52,0,torsoG);
      pad.scale.set(1,0.72,1);
    });
    var helm=mesh(sph(0.17,14),plateMat,0,0.1,-0.01,headG);
    helm.scale.set(0.95,0.92,1);
    mesh(box(0.2,0.045,0.04),sharedMat(0x0a0a0a,0.4,0xff2a18,1.4),0,0.06,0.145,headG).castShadow=false;
    extra=chestPlate;
  }
  if (type==="leaper"){
    [-1,1].forEach(function(side){
      var arm=side<0?armL:armR;
      for (var c=0;c<3;c++){
        var claw=mesh(cyl(0.004,0.014,0.2,5),sharedMat(0xd8d0b0,0.4),
          (c-1)*0.04,-0.5,0.06,arm.el);
        claw.rotation.x=-0.5;
      }
    });
  }
  if (type==="stalker"){
    var shroud=mesh(cyl(0.3,0.42,0.85,10),
      new THREE.MeshStandardMaterial({color:0x14141f,transparent:true,opacity:0.5,roughness:1}),
      0,0.12,-0.08,torsoG);
    shroud.castShadow=false; extra=shroud;
  }
  /* hp bar sprites */
  var hpBg=new THREE.Sprite(new THREE.SpriteMaterial({color:0x0a0a0a,transparent:true,opacity:0.65,depthWrite:false}));
  hpBg.scale.set(0.95,0.11,1); hpBg.position.y=1.98; hpBg.visible=false; g.add(hpBg);
  var hpFg=new THREE.Sprite(new THREE.SpriteMaterial({color:0x9be33d,transparent:true,opacity:0.95,depthWrite:false}));
  hpFg.scale.set(0.9,0.07,1); hpFg.position.y=1.98; hpFg.visible=false; g.add(hpFg);

  /* perf: only the big masses cast shadows into the horde */
  g.traverse(function(o){ if (o.isMesh) o.castShadow=false; });
  torso.castShadow=true; chest.castShadow=true; head.castShadow=true; pelvis.castShadow=true;
  var scale=brute?1.34:(runner?0.96:(type==="armored"?1.14:
    type==="screamer"?1.09:(type==="exploder"?0.96:rand(0.95,1.05))));
  g.scale.setScalar(scale);
  scene.add(g);
  return {group:g,hips:hips,torsoG:torsoG,neckG:neckG,headG:headG,
    armL:armL,armR:armR,legL:legL,legR:legR,extra:extra,
    mats:{skin:skin,shirt:shirt,pants:pants},hpBg:hpBg,hpFg:hpFg,scale:scale};
}
export function animateZombie(z,dt){
  var m=z.mesh, t=z.animT;
  var spd=z.currentSpeed||0;
  var gait=clamp(spd/2.2,0,2.1);
  var frozen=z.frozenT>0||z.stunT>0;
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
  m.armL.sh.rotation.x=reach+Math.sin(t+z.seed)*0.13-atk*0.9;
  m.armR.sh.rotation.x=reach+Math.cos(t*0.9+z.seed)*0.13-atk*1.15;
  m.armL.sh.rotation.z=0.24+Math.sin(t*0.8)*0.07;
  m.armR.sh.rotation.z=-0.24-Math.cos(t*0.8)*0.07;
  m.armL.el.rotation.x=-0.32+Math.sin(t*1.3+z.seed)*0.16-atk*0.4;
  m.armR.el.rotation.x=-0.32+Math.cos(t*1.2+z.seed)*0.16-atk*0.5;
  if (frozen){
    m.armL.sh.rotation.x+=Math.sin(S.perfNow*40)*0.012;
    m.headG.rotation.z+=Math.sin(S.perfNow*34)*0.015;
  }
  if (m.extra&&(z.type==="exploder"||z.type==="spitter")){
    var pulse=1+Math.sin(S.perfNow*(z.fuseT>0?26:6)+z.seed)*0.13;
    m.extra.scale.set(pulse,pulse*1.25,pulse*0.85);
    if (z.fuseT>0&&Math.sin(S.perfNow*30)>0.2)
      m.extra.material.emissiveIntensity=4.2;
    else if (z.type==="exploder") m.extra.material.emissiveIntensity=2.2;
  }
  if (z.type==="stalker"){
    var flick=0.42+Math.sin(S.perfNow*3.1+z.seed*4)*0.16;
    m.mats.skin.opacity=flick; m.mats.shirt.opacity=flick;
  }
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initEntitiesZombies() {

/* ============================== zombies ============================== */
SKIN_TONES = [0x9aa583,0x8b9578,0xa8ad8f,0x7e8a6d,0xb0a88e,0x93917a];
SHIRTS = [0x4a4238,0x37424e,0x5a3430,0x3d4a34,0x555049,0x2f3a44,0x63523a,0x463a4e];
PANTS = [0x2e3138,0x3a352c,0x26303a,0x40382e,0x22252a];
HAIR = [0x1c1712,0x33241a,0x4a3a26,0x141414,0x5c5348];
_matCache = {};
}
