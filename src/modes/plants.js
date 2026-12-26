/* Leaves on cards: crowns, fronds and tufts for the match maps. Each returns a geometry in metres. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/* a picture standing on its bottom edge, bent backwards along its length */
function blade(w,h,bend,steps){
  var g=new THREE.PlaneGeometry(w,h,1,steps||1), p=g.attributes.position; g.translate(0,h/2,0);
  if (bend) for (var i=0;i<p.count;i++){ var t=p.getY(i)/h, a=t*bend; p.setXYZ(i,p.getX(i),bend?Math.sin(a)/bend*h:p.getY(i),(1-Math.cos(a))/bend*h); }
  return g;
}
/* normals that point away from the middle, so many cards shade like one round thing */
function round(g,x,y,z,flat){
  var p=g.attributes.position, n=g.attributes.normal, v=new THREE.Vector3();
  for (var i=0;i<p.count;i++){ v.set(p.getX(i)-x,(p.getY(i)-y)*(flat||1),p.getZ(i)-z).normalize(); n.setXYZ(i,v.x,v.y,v.z); }
  return g;
}
/** A leafy ball: `count` boughs growing outwards from its middle. R gives numbers from 0 to 1. */
export function crown(count,radius,height,size,R){
  var list=[];
  for (var i=0;i<count;i++){
    var y=1-(i+0.5)/count*1.45, r=Math.sqrt(Math.max(0,1-y*y)), a=i*2.39996+R()*0.6, s=size*(0.75+R()*0.5);
    var g=blade(s,s,0.5,2); g.rotateY(R()*6.28); g.rotateZ(-(Math.acos(Math.max(-1,Math.min(1,y)))*0.85+R()*0.3)); g.rotateY(-a);
    var d=i%3?0.12+R()*0.45:R()*0.12; g.translate(Math.cos(a)*r*radius*d,y*height*d,Math.sin(a)*r*radius*d); list.push(g);
  }
  return round(mergeGeometries(list),0,-height*0.35,0,1.2);
}
/** A fern: fronds arching out from one point. */
export function fern(count,length,R){
  var list=[];
  for (var i=0;i<count;i++){ var g=blade(length*0.62,length*(0.8+R()*0.4),1.5+R()*0.4,4); g.rotateX(0.35+R()*0.3); g.rotateY(i/count*6.28+R()*0.6); list.push(g); }
  return round(mergeGeometries(list),0,-length*0.5,0);
}
/** Crossed cards of long grass. */
export function tuft(size,R){
  var list=[0,1,2].map(function(i){ var g=blade(size,size*0.8,0.35,2); g.rotateY(i*1.05+R()*0.5); return g; });
  return round(mergeGeometries(list),0,-size,0);
}
/** The head of a palm: long fronds that droop. */
export function palmHead(count,length,R){
  var list=[];
  for (var i=0;i<count;i++){
    var low=i%2, g=blade(length*0.42,length*(0.9+R()*0.2),1.25+low*0.5+R()*0.2,6), u=g.attributes.uv;
    for (var k=0;k<u.count;k++) u.setXY(k,u.getY(k),u.getX(k));                    /* the picture lies on its side */
    g.rotateX(0.45+low*0.45+R()*0.2); g.rotateY(i/count*6.28+R()*0.35); list.push(g);
  }
  return round(mergeGeometries(list),0,-length*0.35,0);
}
