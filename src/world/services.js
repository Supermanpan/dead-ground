/* What each building is for: the gun dealer, and one service per landmark,
   each with its own props and sign so they can be told apart. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { sfx } from "../audio/gunSounds.js";
import { MAT, addObstacle, box, cyl, mesh, scene, sph } from "../render/renderer.js";
import { glowSprite } from "../render/textures.js";
import { gunModels } from "../render/guns.js";
import { sparkPS, spawnParticles } from "../render/particles.js";
import { showKillPop, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { openShop } from "../ui/shop.js";
import { netSendStats } from "../net/common.js";
import { canCarry } from "../combat/nades";
import { addInteract, makeSign } from "./zones.js";

/* Services shown on the minimap. */
export var LANDMARKS=[];
var mats={};
function mat(color,glow){
  var k=color+"_"+(glow||0);
  if (!mats[k]) mats[k]=new THREE.MeshStandardMaterial({color:color,roughness:0.65,metalness:0.2,
    emissive:color,emissiveIntensity:glow||0.12});
  return mats[k];
}
function prop(geo,color,x,y,z,parent,glow){ return mesh(geo,mat(color,glow),x,y,z,parent); }
function solid(w,h,d,color,x,z,y0){
  y0=y0||0;
  prop(box(w,h,d),color,x,y0+h/2,z);
  addObstacle(x,z,w/2,d/2,y0+h,y0);
}
function beacon(x,y,z,css){
  var g=glowSprite(css,3.2,0.7); g.position.set(x,y,z); scene.add(g);
}
/* A paid or timed service. Each player uses their own, so nothing crosses the network. */
function service(o){
  return addInteract({kind:"service",local:true,x:o.x,z:o.z,y:0,r:o.r||3.4,
    markerColor:o.color,
    label:function(){
      if (this.cd>0) return o.name+" — ready in "+Math.ceil(this.cd)+"s";
      return "<b>[E]</b> "+o.name+" — "+o.what+(o.cost?" (● "+o.cost+")":" (free)");
    },
    action:function(){
      if (this.cd>0){ showKillPop(o.name+" is not ready yet"); return; }
      if (S.G.coins<(o.cost||0)){ showKillPop("Not enough coins — need "+o.cost); return; }
      var refused=o.use();
      if (refused){ showKillPop(refused); return; }
      S.G.coins-=o.cost||0; this.cd=o.wait; this.marker.material.opacity=0.15;
      sfx.pickup(); updateHUD(); updateWeaponUI(); netSendStats();
      spawnParticles(sparkPS,this.x,1.3,this.z,24,0xffd75e,2.8,0.6,-1);
    }});
}
function person(x,z,ry){
  var g=new THREE.Group(); g.position.set(x,0,z); g.rotation.y=ry; scene.add(g);
  [-0.16,0.16].forEach(function(dx){ prop(box(0.22,0.95,0.26),0x3a4250,dx,0.48,0,g); });
  prop(box(0.7,0.8,0.36),0x6b7a3a,0,1.36,0,g,0.25);
  prop(box(0.5,0.34,0.4),0x2a2d22,0,1.36,0.02,g);             /* vest */
  [-0.47,0.47].forEach(function(dx){ prop(box(0.19,0.42,0.22),0x4d5a28,dx,1.53,0,g); prop(box(0.14,0.36,0.16),0xd9a47a,dx,1.15,0.04,g,0.16); });
  prop(sph(0.2,18),0xd9a47a,0,1.98,0,g,0.16);
  prop(box(0.34,0.13,0.1),0x4a2c18,0,1.88,0.15,g);            /* beard */
  prop(cyl(0.21,0.23,0.13,18),0xc0392b,0,2.16,0,g,0.3);        /* cap */
  prop(box(0.24,0.04,0.2),0xc0392b,0,2.12,0.24,g,0.3);
  addObstacle(x,z,0.45,0.35,2.2,0);
}
function gunShop(){
  var cx=-66;
  /* counter, dealer and his stock */
  solid(6.4,1.05,0.8,0x6a4526,cx,15.2);
  prop(box(6.7,0.1,1.0),0x2c2f33,cx,1.1,15.2);
  person(cx,16.6,Math.PI);
  prop(box(9,2.6,0.12),0x3a2a1c,cx,2.3,19.62);                /* display wall */
  [[0,-2.8,2.9],[1,0,2.9],[3,2.8,2.9],[4,-2.8,1.9],[5,0,1.9],[6,2.8,1.9]].forEach(function(o){
    var g=gunModels[o[0]].group.clone(true);
    g.traverse(function(c){ if (c.isMesh){ c.visible=true; c.frustumCulled=true; } });
    g.visible=true; g.position.set(cx+o[1],o[2],19.45); g.rotation.set(0,Math.PI/2,0); g.scale.setScalar(1.9);
    scene.add(g);
  });
  [-2.4,-1.6,1.7,2.5].forEach(function(dx){ prop(box(0.55,0.3,0.4),0x46602f,cx+dx,1.3,15.2); });
  solid(1.2,0.8,1.2,0x46602f,cx-4.8,17.6);
  prop(box(1.0,0.5,1.0),0x46602f,cx-4.8,1.05,17.6);
  makeSign("GUN DEALER",cx,4.05,19.5,Math.PI,"#ffd75e",7);
  makeSign("GUNS · AMMO",cx,6,7.4,Math.PI,"#ffd75e",9);
  var lamp=new THREE.PointLight(0xffe2b0,14,14,1.8); lamp.position.set(cx,3.9,13.8); scene.add(lamp);
  beacon(cx,8.2,8,"rgba(255,215,94,.95)");
  addInteract({kind:"dealer",local:true,x:cx,z:13.9,y:0,r:3.4,markerColor:"rgba(255,215,94,.95)",
    label:function(){ return "<b>[E]</b> Gun dealer — buy weapons"; },
    action:function(){ openShop(true); }});
  LANDMARKS.push({x:cx,z:14,letter:"$",color:"#ffd75e"});
}
function warehouseDepot(){
  /* armour bench, forklift and pallets */
  solid(2.6,0.95,1.1,0x5a5f66,8,-55);
  prop(box(0.8,0.55,0.3),0x39424e,7.4,1.25,-55); prop(box(0.8,0.55,0.3),0x39424e,8.6,1.25,-55);
  solid(1.7,1.3,2.6,0xd9a521,-10,-57);
  prop(box(0.16,2.8,0.16),0x22252a,-10.6,1.4,-55.6); prop(box(0.16,2.8,0.16),0x22252a,-9.4,1.4,-55.6);
  prop(box(1.4,0.1,1.2),0x22252a,-10,0.3,-55);
  for (var i=0;i<4;i++) prop(box(2,0.14,1.6),0xa9814f,4,0.1+i*0.18,-78);
  makeSign("ARMOR BENCH",8,3.2,-52.6,Math.PI,"#ffb04e",5);
  var lamp=new THREE.PointLight(0xffc98a,12,10,1.8); lamp.position.set(8,3.4,-57); scene.add(lamp);
  service({name:"Armor bench",what:"+50 armor",cost:80,wait:20,x:8,z:-56.6,color:"rgba(255,176,78,.9)",
    use:function(){ if (S.player.armor>=150) return "Armor is already full"; S.player.armor=Math.min(150,S.player.armor+50); }});
  LANDMARKS.push({x:0,z:-68,letter:"A",color:"#ffb04e"});
}
function sentryWorkshop(){
  /* car lift, tyre stacks, tool chest */
  [63,66].forEach(function(x){ solid(0.35,2.6,0.35,0x2e6da4,x,9); });
  prop(box(3.6,0.2,1.9),0x8a2f26,64.5,1.9,9);
  [[58,-12],[59.2,-12.6],[72,16]].forEach(function(p){
    for (var i=0;i<4;i++) prop(cyl(0.55,0.55,0.28,18),0x17181a,p[0],0.15+i*0.3,p[1]);
    addObstacle(p[0],p[1],0.55,0.55,1.25,0);
  });
  solid(1.8,1.2,0.8,0xc0392b,60,8);
  for (var j=0;j<3;j++) prop(box(1.6,0.06,0.04),0xd8dde2,60,0.35+j*0.3,7.58);
  makeSign("TURRETS",60,3,8.6,Math.PI,"#7df0dd",6);
  service({name:"Sentry workshop",what:"build a turret",cost:250,wait:45,x:60,z:6.2,color:"rgba(125,240,221,.9)",
    use:function(){ if (S.G.stats.turretCount>=4) return "No room for more turrets"; S.G.stats.turretCount++; }});
  LANDMARKS.push({x:69,z:0,letter:"T",color:"#7df0dd"});
}
function clinic(){
  /* cots, drip stands, medicine cabinet and a red cross */
  [-15,-10].forEach(function(x){
    solid(1.3,0.55,2.6,0xe8ecef,x,79.5);
    prop(box(1.2,0.2,0.6),0x9fd0ff,x,0.66,80.4);
    prop(cyl(0.03,0.03,1.9,8),0xc8ccd0,x+0.9,0.95,80.4);
    prop(box(0.22,0.36,0.1),0xff6a6a,x+0.9,1.85,80.4,null,0.6);
  });
  solid(1.8,2.1,0.6,0xf2f4f5,-6,82.6);
  prop(box(0.7,0.22,0.06),0xe02f2f,-6,1.5,82.26,null,0.8);
  prop(box(0.22,0.7,0.06),0xe02f2f,-6,1.5,82.26,null,0.8);
  makeSign("CLINIC",-10,3.6,83.4,Math.PI,"#ff6a6a",6);
  beacon(-10,4.6,82,"rgba(255,90,90,.9)");
  service({name:"Clinic",what:"full heal, +10 max health",cost:100,wait:40,x:-8,z:80,color:"rgba(255,90,90,.9)",
    use:function(){
      if (S.player.maxhp>=200&&S.player.hp>=S.player.maxhp) return "You are already in top shape";
      S.player.maxhp=Math.min(200,S.player.maxhp+10); S.player.hp=S.player.maxhp;
    }});
  LANDMARKS.push({x:-8,z:75,letter:"+",color:"#ff6a6a"});
}
/* The four gutted towers round the central block. Props face the middle. */
function towers(){
  /* police post: blue and red light bar, riot barriers */
  solid(3.2,1.1,0.7,0x1f3f8a,-46,-45.6);
  prop(box(0.5,0.22,0.35),0x2a6bff,-46.6,1.3,-45.6,null,2);
  prop(box(0.5,0.22,0.35),0xff2a2a,-45.4,1.3,-45.6,null,2);
  makeSign("POLICE",-52,3.4,-47.4,0,"#5a8dff",6);
  service({name:"Police post",what:"grenade resupply",cost:0,wait:75,x:-46,z:-43.8,color:"rgba(90,141,255,.9)",
    use:function(){
      var got=0;
      ["he","flash"].forEach(function(k){ if (canCarry(S.G.nades,k)){ S.G.nades[k]++; got++; } });
      if (!got) return "You cannot carry any more grenades";
    }});
  LANDMARKS.push({x:-52,z:-52,letter:"P",color:"#5a8dff"});

  /* diner: striped awning and stools */
  solid(3.6,1.05,0.8,0xb03a48,46,-45.6);
  for (var i=0;i<6;i++) prop(box(0.65,0.1,1.6),i%2?0xf4f1ea:0xd0343f,44.4+i*0.65,2.7,-45.6,null,0.35);
  [44.6,46,47.4].forEach(function(x){ prop(cyl(0.28,0.1,0.75,12),0xc8ccd0,x,0.38,-44.4); });
  makeSign("DINER",52,3.4,-47.4,0,"#ff7ad9",6);
  service({name:"Diner",what:"hot meal: +40 health and a rush",cost:60,wait:45,x:46,z:-43,color:"rgba(255,122,217,.9)",
    use:function(){ S.player.hp=Math.min(S.player.maxhp,S.player.hp+40); S.G.overdriveT=Math.max(S.G.overdriveT,15); }});
  LANDMARKS.push({x:52,z:-52,letter:"D",color:"#ff7ad9"});

  /* radio tower: mast with a blinking top, supply drop on call */
  solid(2,1.2,1.2,0x55603a,-46,45.6);
  prop(cyl(0.08,0.14,14,8),0xb8bcc2,-44.4,7,46);
  for (var y=2;y<13;y+=2.2) prop(box(1.2-y*0.05,0.08,0.08),0xd0343f,-44.4,y,46);
  beacon(-44.4,14.3,46,"rgba(255,60,60,.95)");
  prop(sph(0.45,14),0xd8dde2,-46.4,1.7,45.6);
  makeSign("RADIO",-52,3.4,47.4,Math.PI,"#9be33d",6);
  service({name:"Radio tower",what:"call an ammo and armor drop",cost:120,wait:60,x:-46,z:43.6,color:"rgba(155,227,61,.9)",
    use:function(){
      S.player.armor=Math.min(150,S.player.armor+25);
      S.G.reserve.forEach(function(r,i){ if (S.G.unlocked[i]&&r!==Infinity) S.G.reserve[i]=r+(i===6?4:90); });
      showKillPop("Supply drop: ammo and armor");
    }});
  LANDMARKS.push({x:-52,z:52,letter:"R",color:"#9be33d"});

  /* fire station: red doors, hose reel, hydrant */
  solid(1.4,1.6,0.5,0xc0392b,46,45.8);
  prop(cyl(0.5,0.5,0.2,18),0xf0c419,46,1.0,45.4).rotation.x=Math.PI/2;
  prop(cyl(0.22,0.26,0.8,12),0xe02f2f,48,0.4,45,null,0.4);
  [50,54].forEach(function(x){ prop(box(2.6,2.8,0.2),0xa82a22,x,1.4,47.55,null,0.3); });
  makeSign("FIRE STATION",52,3.6,47.4,Math.PI,"#ff8a3d",7);
  service({name:"Fire station",what:"molotov and smoke",cost:50,wait:60,x:46,z:43.8,color:"rgba(255,138,61,.9)",
    use:function(){
      var got=0;
      ["molotov","smoke"].forEach(function(k){ if (canCarry(S.G.nades,k)){ S.G.nades[k]++; got++; } });
      if (!got) return "You cannot carry any more grenades";
    }});
  LANDMARKS.push({x:52,z:52,letter:"F",color:"#ff8a3d"});
}
export function initWorldServices(){
  LANDMARKS.length=0;
  gunShop(); warehouseDepot(); sentryWorkshop(); clinic(); towers();
}
