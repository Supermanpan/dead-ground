/* Armour lying around the map in Free-for-all. The host decides who takes it; everyone draws it. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { scene } from "../render/renderer.js";
import { ARMOR_REACH, ARMOR_SECONDS } from "./ffaRules";
import { armorSpots, spawnHeight } from "./layouts";

var stands=[], root=null, wait=[], parts=null;

/* A plate carrier with a helmet on top, over a ring of light on the floor. */
function build(){
  if (!parts){
    var cloth=new THREE.MeshStandardMaterial({color:0x7d8f63,roughness:0.8,emissive:0x2a3420}),
      dark=new THREE.MeshStandardMaterial({color:0x23281f,roughness:0.7,emissive:0x0b0d09}),
      shell=new THREE.MeshStandardMaterial({color:0x8fa172,roughness:0.5,emissive:0x2c3622}),
      ring=new THREE.MeshBasicMaterial({color:0x4fb4ff,transparent:true,opacity:0.75,depthWrite:false,side:THREE.DoubleSide}),
      beam=new THREE.MeshBasicMaterial({color:0x4fb4ff,transparent:true,opacity:0.2,vertexColors:true,fog:false,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
    parts={cloth:cloth,dark:dark,shell:shell,ring:ring,beam:beam};
  }
  var g=new THREE.Group(), kit=new THREE.Group();
  function add(geo,mat,x,y,z,to){ var m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); (to||kit).add(m); return m; }
  [0.11,-0.11].forEach(function(z){                          /* front and back plates */
    var o=new THREE.Shape(); o.moveTo(-0.19,-0.24); o.lineTo(0.19,-0.24); o.lineTo(0.21,0.06); o.lineTo(0.13,0.2); o.lineTo(-0.13,0.2); o.lineTo(-0.21,0.06);
    var e=new THREE.ExtrudeGeometry(o,{depth:0.045,bevelEnabled:true,bevelSize:0.014,bevelThickness:0.014,bevelSegments:2}); e.translate(0,0,-0.022);
    add(e,parts.cloth,0,0,z);
  });
  [-1,1].forEach(function(s){
    add(new THREE.BoxGeometry(0.075,0.03,0.27),parts.dark,s*0.11,0.215,0);     /* shoulder straps */
    add(new THREE.BoxGeometry(0.03,0.15,0.2),parts.dark,s*0.205,-0.12,0);       /* side bands */
  });
  [-0.12,0,0.12].forEach(function(x){
    add(new THREE.BoxGeometry(0.095,0.15,0.05),parts.dark,x,-0.13,0.17); add(new THREE.BoxGeometry(0.1,0.05,0.056),parts.cloth,x,-0.07,0.172); });
  add(new THREE.SphereGeometry(0.15,24,14,0,6.283,0,1.75),parts.shell,0,0.4,0).scale.set(0.95,0.95,1.12);
  add(new THREE.TorusGeometry(0.146,0.012,8,28),parts.dark,0,0.375,0).rotation.x=Math.PI/2;
  add(new THREE.BoxGeometry(0.05,0.05,0.03),parts.dark,0,0.46,0.15);
  kit.position.y=0.85; g.add(kit); g.kit=kit;
  add(new THREE.RingGeometry(0.5,0.58,40),parts.ring,0,0.03,0,g).rotation.x=-Math.PI/2;
  var glow=new THREE.CylinderGeometry(0.5,0.5,1.5,28,1,true), n=glow.attributes.position.count, shade=new Float32Array(n*3);
  for (var i=0;i<n;i++) shade.fill(glow.attributes.position.getY(i)>0?0:1,i*3,i*3+3);          /* fades out upwards */
  glow.setAttribute("color",new THREE.BufferAttribute(shade,3)); add(glow,parts.beam,0,0.75,0,g);
  return g;
}
export function armorStart(){
  armorStop();
  root=new THREE.Group(); scene.add(root);
  stands=armorSpots(S.mapId).map(function(s){
    var g=build(); g.position.set(s.x,spawnHeight(S.mapId,s.x,s.z),s.z); root.add(g);
    return {x:s.x,y:g.position.y,z:s.z,group:g};
  });
  wait=stands.map(function(){ return 0; });
}
export function armorStop(){
  if (root){ scene.remove(root); root.traverse(function(o){ if (o.geometry) o.geometry.dispose(); }); }
  root=null; stands=[]; wait=[];
}
/* Host: who walks over a set and has something to gain? take(id) answers false when they do not. */
export function armorHost(dt,people,take){
  stands.forEach(function(s,i){
    if (wait[i]>0){ wait[i]=Math.max(0,wait[i]-dt); return; }
    for (var k=0;k<people.length;k++){
      var p=people[k];
      if (Math.hypot(p.x-s.x,p.z-s.z)<ARMOR_REACH&&Math.abs(p.y-s.y)<1.6&&take(p.id)){ wait[i]=ARMOR_SECONDS; return; }
    }
  });
}
/* What guests are told: 1 for each set that is there. */
export function armorState(){ return wait.map(function(t){ return t>0?0:1; }); }
export function armorApply(list){ if (Array.isArray(list)) wait=stands.map(function(s,i){ return list[i]?0:1; }); }
export function armorDraw(){
  stands.forEach(function(s,i){
    s.group.visible=wait[i]<=0;
    s.group.kit.rotation.y=S.perfNow*1.1+i; s.group.kit.position.y=0.85+Math.sin(S.perfNow*2+i)*0.05;
  });
}
export function armorReady(){ return stands.filter(function(s,i){ return wait[i]<=0; }); }
