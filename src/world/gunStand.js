/* The gun stand at the mouth of the alley. It faces the middle of the map, lit up, with the
   shopkeeper behind the counter. Every gun in Zombie Survival is sold here. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { gunIndex } from "../game/arsenal";
import { MAT, addObstacle, box, cyl, mesh, scene } from "../render/renderer.js";
import { canvasTex, glowSprite } from "../render/textures.js";
import { gunParts, makeBody, reach, weldStatic } from "../render/bodies.js";
import { openGunShop } from "../ui/shop.js";
import { addInteract } from "./zones.js";
import { LANDMARKS } from "./services.js";

export var STAND={x:-47.4,z:2.7};
var keeper=null, V=THREE.Vector3;

function std(o){ return new THREE.MeshStandardMaterial(Object.assign({roughness:0.8},o)); }
function planks(){
  return canvasTex(256,256,function(g,w,h){
    for (var i=0;i<6;i++){
      var c=70+Math.random()*34; g.fillStyle="rgb("+[c*1.25,c*0.9,c*0.6].map(Math.round).join(",")+")"; g.fillRect(0,i*h/6,w,h/6-3);
      g.strokeStyle="rgba(25,14,6,.4)"; g.lineWidth=1.3;
      for (var k=0;k<7;k++){ var y=i*h/6+4+Math.random()*(h/6-10); g.beginPath(); g.moveTo(0,y); g.bezierCurveTo(w*0.3,y+4,w*0.6,y-4,w,y+2); g.stroke(); }
      g.fillStyle="#17120d"; g.fillRect(8,i*h/6+h/12,5,5); g.fillRect(w-14,i*h/6+h/12,5,5);
    }
  },1,1);
}
function board(){                                             /* hand-painted, on the roof of the stand */
  return canvasTex(1024,230,function(g,w,h){
    g.fillStyle="#3c2a1a"; g.fillRect(0,0,w,h);
    for (var i=0;i<4;i++){ g.fillStyle=i%2?"rgba(255,220,170,.06)":"rgba(0,0,0,.16)"; g.fillRect(0,i*h/4,w,h/4-4); }
    g.fillStyle="#f3dfae"; g.font="900 176px Impact, 'Arial Black', sans-serif"; g.textAlign="center"; g.textBaseline="middle";
    g.fillText("GUN SHOP",w/2,h/2+8,w-90);
    for (var k=0;k<900;k++){ g.fillStyle="rgba(50,34,20,.55)"; g.fillRect(Math.random()*w,Math.random()*h,Math.random()*9,2); }
  },1,1);
}
function rack(i){
  var gun=new THREE.Group();
  gunParts(i).meshes.forEach(function(m){ gun.add(new THREE.Mesh(m.geo,m.mat)); });
  return gun;
}
/** Builds a stand that faces east. Returns what `useStand` needs to bring its shopkeeper to life. */
export function gunStand(sx,sz){
  STAND={x:sx,z:sz};
  var g=new THREE.Group(); g.position.set(STAND.x,0,STAND.z); g.rotation.y=Math.PI/2; scene.add(g);   /* front looks at +x */
  var wood=std({map:planks(),emissive:0x1a120a}), dark=std({color:0x2a2420}), olive=std({color:0x4a5a30}), iron=std({color:0x3d4146,roughness:0.5,metalness:0.7});
  function b(w,h,d,m,x,y,z){ return mesh(box(w,h,d),m,x,y,z,g); }
  /* counter */
  b(4.9,1.02,0.6,wood,0,0.51,1.0); b(5.1,0.07,0.8,iron,0,1.055,1.0);
  b(5.1,0.1,2.7,wood,0,0.05,0);
  /* posts, side and back walls */
  [-2.5,2.5].forEach(function(x){
    b(0.13,3.15,0.13,wood,x,1.57,1.3); b(0.13,2.7,0.13,wood,x,1.35,-1.3);
    b(0.06,1.55,2.5,wood,x,0.82,0);
  });
  b(5.1,2.7,0.07,wood,0,1.35,-1.33);
  /* sheet-metal roof, patched, with a canvas awning */
  for (var i=0;i<9;i++){ var sheet=b(0.64,0.035,3.3,i%4===1?MAT.rust:iron,-2.52+i*0.63,3.02+(i%2)*0.02,0); sheet.rotation.x=0.14; }
  for (var k=0;k<11;k++){
    var strip=b(0.5,0.03,0.95,std({color:k%2?0xd9d0ba:0xa83226,side:THREE.DoubleSide,emissive:k%2?0x2c2920:0x240806}),-2.5+k*0.5,2.75,2.0); strip.rotation.x=0.5;
    b(0.5,0.24,0.02,strip.material,-2.5+k*0.5,2.41,2.42);
  }
  var tex=board(), sign=b(3.9,0.86,0.09,std({map:tex,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:0.55}),0,3.72,1.35); sign.rotation.z=-0.02;
  [-1.6,1.6].forEach(function(x){ b(0.08,0.7,0.08,wood,x,3.25,1.3); });
  /* stock on the wall */
  [["rifle",-1.55,2.38],["m4a4",0,2.38],["aug",1.55,2.38],["sniper",-1.35,1.94],["lmg",0.75,1.94],["shotgun",-1.55,1.5],["smg",0,1.5],["p90",1.55,1.5]].forEach(function(o){
    var at=["rifle","shotgun","pistol","smg","sniper","lmg"].indexOf(o[0]), gun=rack(at<0?gunIndex(o[0]):at);
    gun.position.set(o[1]-0.25,o[2],-1.2); gun.rotation.set(0,-Math.PI/2,0); gun.scale.setScalar(o[0]==="sniper"?1.25:1.35); g.add(gun);
    [-0.25,0.2].forEach(function(dx){ b(0.03,0.03,0.14,iron,o[1]+dx,o[2]-0.07,-1.26); });
  });
  /* on and around the counter */
  [[-2.05,0.3],[-1.62,-0.2]].forEach(function(p){ b(0.36,0.2,0.24,olive,p[0],1.19,1.02).rotation.y=p[1]; });
  for (var m=0;m<6;m++) mesh(cyl(0.022,0.022,0.13,10),std({color:0xc9a04a,metalness:0.8,roughness:0.3}),1.7+m*0.06,1.155,1.05+(m%2)*0.05,g);
  var pistol=rack(gunIndex("deagle"));
  pistol.position.set(0.95,1.13,1.05); pistol.rotation.set(0,0.8,Math.PI/2); g.add(pistol);
  b(0.9,0.5,0.55,olive,2.0,0.25,1.72).rotation.y=0.15; b(0.7,0.4,0.5,olive,2.05,0.7,1.7).rotation.y=-0.1;
  b(0.95,0.75,0.8,wood,-2.05,0.375,1.85).rotation.y=-0.2;
  /* lamps under the awning */
  [-1.5,0,1.5].forEach(function(x){
    b(0.015,0.3,0.015,dark,x,2.75,0.9);
    mesh(new THREE.SphereGeometry(0.07,12,10),std({color:0xffe3b0,emissive:0xffc878,emissiveIntensity:4}),x,2.56,0.9,g).castShadow=false;
    var glow=glowSprite("rgba(255,205,130,.9)",1.1,0.55); glow.position.set(x,2.56,0.95); g.add(glow);
  });
  var light=new THREE.PointLight(0xffd9a0,30,17,1.7); light.position.set(0,2.3,2.6); g.add(light);
  var inside=new THREE.PointLight(0xffe2b8,2.6,5,1.6); inside.position.set(0,2.5,0.3); g.add(inside);
  var star=glowSprite("rgba(255,215,94,.95)",3,0.6); star.position.set(0,5,0); g.add(star);

  weldStatic(g);                                           /* a handful of draw calls instead of hundreds */

  /* the shopkeeper leans on the counter and watches whoever comes near */
  keeper=makeBody("mercenary",std({color:0x5a2a20}));
  keeper.group.position.set(0,0.1,0.32); g.add(keeper.group);
  reach(keeper.armL,new V(-0.34,0.06,0.46),new V(-0.7,-0.5,-0.4),new V(0,0.2,1));
  reach(keeper.armR,new V(0.34,0.06,0.46),new V(0.7,-0.5,-0.4),new V(0,0.2,1));
  keeper.hips.rotation.x=0.1;
  keeper.group.traverse(function(o){ o.castShadow=false; }); keeper.noShadow=true;

  addObstacle(STAND.x,STAND.z,1.38,2.6,3.1,0);
  addObstacle(STAND.x+1.78,STAND.z-2.02,0.34,0.5,0.9,0).prop=true;
  addObstacle(STAND.x+1.85,STAND.z+2.05,0.45,0.52,0.75,0).prop=true;
  var stop=addInteract({kind:"dealer",local:true,x:STAND.x+2.7,z:STAND.z,y:0,r:3.2,markerColor:"rgba(255,215,94,.95)",
    label:function(){ return "<b>[E]</b> Gun shop — guns, upgrades and attachments"; },
    action:openGunShop});
  stop.marker.visible=false;                               /* the stand speaks for itself */
  LANDMARKS.push({x:STAND.x,z:STAND.z,letter:"$",color:"#ffd75e"});
  return STAND={x:sx,z:sz,keeper:keeper};
}
/** The stand of the map that is being played. */
export function useStand(s){ STAND=s; keeper=s.keeper; }
export function keeperTick(dt){
  if (!keeper) return;
  var dx=S.player.pos.x-STAND.x, dz=S.player.pos.z-STAND.z, near=dx>0&&Math.hypot(dx,dz)<16;
  var want=near?Math.max(-1,Math.min(1,Math.atan2(-dz,dx))):Math.sin(S.perfNow*0.4)*0.5;
  keeper.headG.rotation.y+=(want-keeper.headG.rotation.y)*Math.min(1,dt*5);
  keeper.hips.scale.y=1+Math.sin(S.perfNow*1.7)*0.005;
}
