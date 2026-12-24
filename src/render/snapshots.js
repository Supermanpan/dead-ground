/* Still pictures of our own models, for menus: white gun silhouettes and a portrait of a player. */
import * as THREE from "three";
import { renderer } from "./renderer.js";
import { gunModels } from "./guns.js";

var silhouettes={}, white=null;

/* Renders a scene off screen and returns it as a canvas. `lit` turns light values into screen colours. */
function snap(scene,camera,w,h,lit){
  var rt=new THREE.WebGLRenderTarget(w,h,{samples:4});
  var before=renderer.getRenderTarget(), color=new THREE.Color(), alpha=renderer.getClearAlpha();
  renderer.getClearColor(color);
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000,0); renderer.clear();
  renderer.render(scene,camera);
  var px=new Uint8Array(w*h*4);
  renderer.readRenderTargetPixels(rt,0,0,w,h,px);
  renderer.setRenderTarget(before); renderer.setClearColor(color,alpha); rt.dispose();
  var cv=document.createElement("canvas"); cv.width=w; cv.height=h;
  var g=cv.getContext("2d"), img=g.createImageData(w,h);
  for (var y=0;y<h;y++) for (var x=0;x<w;x++){
    var a=((h-1-y)*w+x)*4, b=(y*w+x)*4;
    for (var c=0;c<3;c++) img.data[b+c]=lit?Math.round(255*Math.pow(px[a+c]/255,1/2.2)):px[a+c];
    img.data[b+3]=px[a+3];
  }
  g.putImageData(img,0,0);
  return cv;
}
function still(object){
  var o=object.clone(true); o.visible=true; o.position.set(0,0,0); o.rotation.set(0,0,0);
  o.traverse(function(m){ if (m.isMesh) m.frustumCulled=false; });
  return o;
}
/* Side view in white, muzzle to the right. `object` defaults to the gun's own model. */
export function silhouette(key,object){
  if (silhouettes[key]) return silhouettes[key];
  if (!white) white=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide});
  var s=new THREE.Scene(), o=still(object), box=new THREE.Box3();
  s.add(o); s.overrideMaterial=white; s.updateMatrixWorld(true);
  o.traverseVisible(function(m){ if (m.isMesh) box.expandByObject(m); });
  var mid=box.getCenter(new THREE.Vector3()), size=box.getSize(new THREE.Vector3());
  var half=Math.max(size.z,size.y*2,0.17)*0.53;            /* small things are not blown up to gun size */
  var cam=new THREE.OrthographicCamera(-half,half,half/2,-half/2,0.01,10);
  cam.position.set(mid.x+3,mid.y,mid.z); cam.lookAt(mid);
  return silhouettes[key]=snap(s,cam,240,120,false).toDataURL();
}
export function gunSilhouette(i){ return silhouette("gun"+i,gunModels[i].group); }
export function nadeSilhouette(kind){
  var o=gunModels[9].kinds[kind];
  return silhouette(kind,o);
}
/* A player from the front, holding `gun`. Takes a freshly built avatar and throws it away. */
export function portrait(av,gun,w,h){
  var s=new THREE.Scene(); s.add(av.group);
  av.group.position.set(0,0,0); av.group.rotation.y=0.18;
  av.ring.visible=av.flash.visible=av.plate.sprite.visible=false;
  av.gunG.children.forEach(function(c){ c.visible=false; });
  /* gun across the body, muzzle low */
  var held=still(gunModels[gun].group); held.rotation.y=-Math.PI/2;
  av.gunG.add(held); av.gunG.position.set(0.02,0.24,0.33); av.gunG.rotation.set(0,0,-0.42); av.gunG.scale.setScalar(1.15);
  av.accent.emissiveIntensity=0.05;
  av.armL.sh.rotation.set(-0.35,0,0.12); av.armL.el.rotation.set(-1.15,0,0.45);
  av.armR.sh.rotation.set(-0.55,0,-0.05); av.armR.el.rotation.set(-0.75,0,-0.1);
  av.legL.hip.rotation.z=-0.1; av.legR.hip.rotation.z=0.1;
  av.headG.rotation.y=0.25;
  s.add(new THREE.HemisphereLight(0xcfe0ff,0x4a3a28,1.6));
  var key=new THREE.DirectionalLight(0xffe6c4,2.6); key.position.set(2,3,3); s.add(key);
  var rim=new THREE.DirectionalLight(0x8fb4ff,1.8); rim.position.set(-3,2,-2); s.add(rim);
  var cam=new THREE.PerspectiveCamera(24,w/h,0.1,20); cam.position.set(0.08,1.2,5.5); cam.lookAt(0.08,0.97,0);
  return snap(s,cam,w,h,true);
}
