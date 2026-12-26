import * as THREE from "three";
import { $ } from "../core/utils";
import { texAsphalt, texConcrete, texRust } from "./textures.js";

export var renderer, scene, camera, hemi, moon, amb, MAT, GEO, obstacles;

export function box(w,h,d){ var k="b"+w+","+h+","+d;
  if(!GEO[k]) (GEO[k]=new THREE.BoxGeometry(w,h,d)).userData.shared=true; return GEO[k]; }
export function cyl(rt,rb,h,seg){ var k="c"+rt+","+rb+","+h+","+(seg||12);
  if(!GEO[k]) (GEO[k]=new THREE.CylinderGeometry(rt,rb,h,seg||12)).userData.shared=true; return GEO[k]; }
export function sph(r,seg){ var k="s"+r+","+(seg||14);
  if(!GEO[k]) (GEO[k]=new THREE.SphereGeometry(r,seg||14,Math.max(8,(seg||14)-4))).userData.shared=true; return GEO[k]; }
export function mesh(geo,mat,x,y,z,parent){
  var m=new THREE.Mesh(geo,mat); m.position.set(x||0,y||0,z||0);
  m.castShadow=true; m.receiveShadow=true;
  (parent||scene).add(m); return m;
}
export function addObstacle(x,z,hw,hd,h,y0){ var o={x:x,z:z,hw:hw,hd:hd,h:h,y0:y0||0}; obstacles.push(o); return o; }

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initRenderRenderer() {

/* ============================== renderer / scene ============================== */
renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:"high-performance"});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 1.6));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;
if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
$("gl").appendChild(renderer.domElement);

scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a0e15);
scene.fog = new THREE.FogExp2(0x3a2b27, 0.0068);
camera = new THREE.PerspectiveCamera(74, window.innerWidth/window.innerHeight, 0.05, 480);
scene.add(camera);
window.addEventListener("resize", function(){
  camera.aspect = window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

hemi = new THREE.HemisphereLight(0x8a86a0, 0x4a3426, 1.7);
scene.add(hemi);
moon = new THREE.DirectionalLight(0xffc49a, 2.1);
moon.position.set(-38, 52, -24);
moon.castShadow = true;
moon.shadow.mapSize.set(2048,2048);
moon.shadow.camera.left=-102; moon.shadow.camera.right=102;
moon.shadow.camera.top=102; moon.shadow.camera.bottom=-102;
moon.shadow.camera.near=5; moon.shadow.camera.far=230;
moon.shadow.bias = -0.0006;
scene.add(moon);
amb = new THREE.AmbientLight(0x333d4f, 0.78); scene.add(amb);

/* shared materials / geometries */
MAT = {
  asphalt: new THREE.MeshStandardMaterial({map:texAsphalt, bumpMap:texAsphalt, bumpScale:2.2, roughness:0.86, metalness:0.04}),
  concrete:new THREE.MeshStandardMaterial({map:texConcrete, bumpMap:texConcrete, bumpScale:1.6, roughness:0.92, metalness:0}),
  darkConc:new THREE.MeshStandardMaterial({map:texConcrete, bumpMap:texConcrete, bumpScale:2, color:0xc4c6c0, roughness:0.95, emissive:0x262b34, emissiveMap:texConcrete}),
  rust:    new THREE.MeshStandardMaterial({map:texRust, roughness:0.85, metalness:0.35}),
  steel:   new THREE.MeshStandardMaterial({color:0x3c4148, roughness:0.42, metalness:0.85}),
  blackMetal:new THREE.MeshStandardMaterial({color:0x1b1d20, roughness:0.48, metalness:0.8}),
  wood:    new THREE.MeshStandardMaterial({color:0x6e4525, roughness:0.8, metalness:0}),
  woodDark:new THREE.MeshStandardMaterial({color:0x4c3018, roughness:0.85, metalness:0}),
  glass:   new THREE.MeshStandardMaterial({color:0x141c26, roughness:0.12, metalness:0.7}),
  tire:    new THREE.MeshStandardMaterial({color:0x121314, roughness:0.95}),
  rubble:  new THREE.MeshStandardMaterial({color:0x6d6f6a, roughness:1, flatShading:true}),
  barrelRed:new THREE.MeshStandardMaterial({color:0x8e241a, roughness:0.55, metalness:0.45}),
  barrelBlue:new THREE.MeshStandardMaterial({color:0x27435e, roughness:0.6, metalness:0.45}),
  puddle:  new THREE.MeshStandardMaterial({color:0x18242f, roughness:0.05, metalness:0.65}),
  cone:    new THREE.MeshStandardMaterial({color:0xc7511f, roughness:0.7}),
  white:   new THREE.MeshStandardMaterial({color:0xd8d8d2, roughness:0.6}),
  bag:     new THREE.MeshStandardMaterial({color:0x15171a, roughness:0.55, metalness:0.1})
};
MAT.asphalt.color.setRGB(1.32,1.34,1.42);
MAT.concrete.color.setRGB(1.18,1.18,1.2);
GEO = {};

/* obstacles: axis-aligned boxes {x,z,hw,hd,h} */
obstacles = [];
}
