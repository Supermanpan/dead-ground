/* Ashgrove: an abandoned small town for Zombie Survival. The town itself is made in Blender (tools/ashgrove):
   ashgrove.glb holds what you see, ashgrove.json the hitboxes, floors, stairs, rooms and lamps that go with it.
   Here it is put together for the game: joined into a few big pieces, lit indoors, and given its shops. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { S } from "../core/state.js";
import { canvasTex, glowSprite } from "../render/textures.js";
import { MAT, box, cyl, mesh, obstacles, scene, sph } from "../render/renderer.js";
import { foliage, neutral, surface, atlas } from "../render/surfaces.js";
import { addModel, loadModels, rawModel } from "../render/models.js";
import { crown, tuft } from "./plants.js";
import { makeLayers } from "../entities/layers.js";
import { DOORS, INTERACT, addInteract, generator, lootCrate, station } from "../world/zones.js";
import { LANDMARKS, beacon, buildTurret, grenades, clinicCare, meal, armorPlates, moreAmmo, fireBottles, service } from "../world/services.js";
import { STAND, gunStand, useStand } from "../world/gunStand.js";
import { barrels, fireBarrels, makeBarrel, makeBarrier, makeCar, makeCrate, makeDumpster, standOn } from "../world/props.js";
import { showKillPop } from "../ui/hud.js";
import { feedItem } from "../game/meta.js";
import { placedBell } from "../audio/bell.js";
import DATA from "./ashgrove.json";

var built=null, seed=11;
function R(){ seed=(seed*16807)%2147483647; return seed/2147483647; }       /* the same town for everyone */

/* ---- names ---- */
var PLACES=[["Orpheum Cinema",-36.5,-38.5,-19.5,-7,"Two ways round the seats. Popcorn is off"],["Diner",-58.5,-20.5,-41.5,-7,"Hot meal: health and a rush"],
  ["Miller House",-61,-39,-45,-21,"Stairs inside, balcony stairs outside"],["Police Station",19.5,-26.5,37.5,-7,"Armor bench and an ammo station"],
  ["Supermarket",42.5,-34.5,65.5,-6.5,"Ammo and armor in the stockroom"],["Church",-10,-69,10,-43,"Ring the bell and they all come"],
  ["Clinic",-38.5,7,-19.5,28.5,"Full heal at the operating table"],["School",-64.5,7,-42.5,24,"Classrooms, library, staff room"],["School Gym",-64.5,24,-42.5,40.5,"The shelter that failed"],
  ["Garage",19.5,19.5,37.5,42.5,"Turret workshop, generator out the back"],["Gas Station",18,7,38,19.5,"Do not shoot the red barrels"],
  ["Motel",40.5,11,65.5,30.5,"Two floors, stairs at both ends"],["Barn",-10.5,49.5,10.5,70.5,"Hayloft with two stairs"],
  ["Graveyard",12,-69,43,-45,"Some of the graves are open"],["Army Camp",-42,-69,-13,-46,"Grenades on the table"],["Playground",18,-39.5,40,-27.5,""],
  ["Railway",69.5,-70,76.5,71,"Climb through the open cars"],["Cornfield",-46,48.5,-13,72,"They are in there with you"],["Farm",13.5,49,48,72,""],["Town Square",-17,-17,17,17,"Gun shop"]];
function zoneOf(x,z){
  for (var i=0;i<PLACES.length;i++){ var p=PLACES[i]; if (x>=p[1]&&x<=p[3]&&z>=p[2]&&z<=p[4]) return p[0]; }
  if (Math.abs(z)<8.5) return "Main Street";
  if (Math.abs(x)<8.5) return "Cross Street";
  return Math.abs(z)>45||Math.abs(x)>65?"Edge of Town":"Back Lanes";
}

/* ---- light indoors: worked out once for every corner, so a whole town of lamps costs nothing ---- */
var rooms=DATA.rooms.map(function(r){ return {x0:r[1],z0:r[2],x1:r[3],z1:r[4],y0:r[5],y1:r[6],dark:r[7],lamps:[],mouths:[]}; });
function roomAt(x,y,z){
  for (var i=0;i<rooms.length;i++){ var r=rooms[i]; if (x>=r.x0-0.02&&x<=r.x1+0.02&&z>=r.z0-0.02&&z<=r.z1+0.02&&y>=r.y0-0.05&&y<=r.y1+0.02) return r; }
  return null;
}
var street=new Map(), PATCH=12;                                               /* street lamps, by square of 12 m */
function patch(x,z){ return Math.floor(x/PATCH)*1000+Math.floor(z/PATCH); }
var tmp=new THREE.Color();
DATA.lamps.forEach(function(l){
  tmp.setHex(l[4]); var o={x:l[0],y:l[1],z:l[2],r:tmp.r*l[3],g:tmp.g*l[3],b:tmp.b*l[3]}, r=roomAt(o.x,o.y,o.z);
  if (r){ r.lamps.push(o); return; }
  for (var i=-1;i<=1;i++) for (var j=-1;j<=1;j++){ var k=patch(o.x+i*PATCH,o.z+j*PATCH); if (!street.has(k)) street.set(k,[]); street.get(k).push(o); }
});
DATA.mouths.forEach(function(m){
  rooms.forEach(function(r){ if (m[0]>r.x0-0.4&&m[0]<r.x1+0.4&&m[1]>r.z0-0.4&&m[1]<r.z1+0.4&&m[2]>r.y0-0.5&&m[2]<r.y1+0.3) r.mouths.push(m); });
});
function lightAt(px,py,pz,nx,ny,nz,out){
  var x=px+nx*0.16, y=py+ny*0.16, z=pz+nz*0.16, r=roomAt(x,y,z), i, d2, k, f;
  var cr=1, cg=1, cb=1;
  if (r){
    var day=0;
    for (i=0;i<r.mouths.length;i++){ var m=r.mouths[i], dx=m[0]-x, dy=m[2]-y, dz=m[1]-z; d2=dx*dx+dy*dy+dz*dz; f=(dx*nx+dy*ny+dz*nz)/Math.sqrt(d2+0.01); day+=Math.min(3.2,m[3])*(0.45+0.55*Math.max(0,f))/(3.5+d2); }
    day=Math.min(1,day*0.8); k=0.12+r.dark*1.05;
    cr=k*0.86+day; cg=k*0.9+day*0.9; cb=k+day*0.84;
  }
  var lamps=r?r.lamps:street.get(patch(x,z));
  if (lamps) for (i=0;i<lamps.length;i++){
    var l=lamps[i], ax=l.x-x, ay=l.y-y, az=l.z-z; d2=ax*ax+ay*ay+az*az; if (d2>150) continue;
    f=0.28+0.72*Math.max(0,(ax*nx+ay*ny+az*nz)/Math.sqrt(d2+0.02)); k=f*(r?7.5:2.6)/(r?4.2:2.4+0)*1/(1+d2/(r?4.2:2.4))*(1-d2/150);
    cr+=l.r*k; cg+=l.g*k; cb+=l.b*k;
  }
  out[0]=cr; out[1]=cg; out[2]=cb;
}

/* ---- what things are made of ---- */
function materials(){
  var v={mat:{vertexColors:true}}, skin=function(name,tint,o){ return surface(name,tint,Object.assign({},v,o)); };
  var plain=function(o){ return new THREE.MeshStandardMaterial(Object.assign({vertexColors:true},o)); };
  var sheet=atlas("ashgrove_signs"), chain=canvasTex(64,64,function(g){
    g.clearRect(0,0,64,64); g.strokeStyle="#c3c9c9"; g.lineWidth=5; g.beginPath(); g.moveTo(0,32); g.lineTo(32,0); g.lineTo(64,32); g.lineTo(32,64); g.closePath(); g.stroke(); });
  chain.wrapS=chain.wrapT=THREE.RepeatWrapping;
  var out={
    brick:skin("brick",new THREE.Color(1.45,1.4,1.35),{dirt:0.45}), brick2:skin("brick",new THREE.Color(1.45,2.3,2.9),{dirt:0.7}), plaster:skin("plaster",0xffffff,{dirt:0.7}),
    concrete:skin("concrete",0xffffff,{dirt:0.5}), asphalt:skin("asphalt",new THREE.Color(1.5,1.45,1.4),{dirt:0.3,wet:0.2}), pavers:skin("pavers",0xffffff,{dirt:0.4}),
    planks:skin("planks",new THREE.Color(1.7,1.65,1.6),{dirt:0.4}), siding:skin("plaster",new THREE.Color(1.25,1.25,1.25),{under:"planks",bare:0.3,dirt:0.8,lap:true}), rooftile:skin("rooftile",new THREE.Color(0.8,0.75,0.75),{dirt:0.4}),
    rust:skin("rust",new THREE.Color(1.5,1.4,1.3),{dirt:0.3}), rock:skin("rock",new THREE.Color(1.8,1.75,1.7),{dirt:0.4}), bark:skin("bark",0xffffff,{round:true}),
    earth:skin("jungle",new THREE.Color(1.7,1.6,1.25),{dirt:0.2}), tiles:skin("concrete",neutral("concrete",0.62),{grid:true,dirt:0.5,relief:0.3}),
    paint:skin("sand",neutral("sand",0.95),{dirt:0.6,relief:0.2}), wood:skin("planks",neutral("planks",0.95),{dirt:0.4}), cloth:skin("sand",neutral("sand",0.95),{dirt:0.8,relief:0.8,size:1.5}),
    metal:skin("sand",neutral("sand",0.95),{under:"rust",bare:0.2,dirt:0.6,relief:0.3,metal:0.25}),
    gloss:plain({roughness:0.3,metalness:0.1}), glow:new THREE.MeshBasicMaterial({vertexColors:true}),
    sign:plain({map:sheet,roughness:0.75,emissive:0x2c2a28,emissiveMap:sheet}), glowsign:new THREE.MeshBasicMaterial({map:sheet}),
    decal:plain({map:sheet,transparent:true,depthWrite:false,roughness:0.9,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),
    glass:new THREE.MeshStandardMaterial({color:0xa9c0c4,transparent:true,opacity:0.32,roughness:0.08,metalness:0.1,depthWrite:false,side:THREE.DoubleSide}),
    chain:plain({map:chain,alphaTest:0.4,alphaToCoverage:true,side:THREE.DoubleSide,roughness:0.6,metalness:0.4}),
    bough:foliage("bough",{vertexColors:true,color:0xe0a868,emissive:0x2c1e10}), grass:foliage("grass",{vertexColors:true,color:0xd8c088,emissive:0x2a2412})
  };
  out.chain.userData.noShot=true; out.glow.color.setScalar(1.5); out.glowsign.color.setScalar(1.15);
  Object.keys(out).forEach(function(k){ out[k].userData.shared=true; });
  /* the outside of a wall throws the shadow, so no sun creeps in along the floor */
  ["brick","brick2","plaster","siding","rock","rooftile","rust","concrete","planks"].forEach(function(k){ out[k].shadowSide=THREE.DoubleSide; });
  return out;
}
var FLAT={decal:1,glass:1,glow:1,glowsign:1,sign:1}, UNLIT={glow:1,glowsign:1,glass:1}, PICTURED={sign:1,decal:1,glowsign:1,chain:1};
var INSIDE={cinema:1,diner:1,house:1,police:1,mart:1,church:1,clinic:1,school:1,garage:1,motel:1};

/* Joins every shape of one part of town that is made of the same stuff. Works through them a little at a time, so the page keeps going. */
async function assemble(root,group,mats){
  var bags=new Map(), order=[], tint=[1,1,1], v=new THREE.Vector3(), nm=new THREE.Matrix3();
  root.updateMatrixWorld(true);
  root.traverse(function(o){
    if (!o.isMesh) return;
    var own=o; while (own.parent&&own.name.indexOf("|")<0&&!own.userData.name) own=own.parent;
    var label=(own.userData.name||own.name), zone=label.split("|")[0], walls=label.indexOf("|walls")>0, mat=o.material.name;
    if (!mats[mat]) mat="paint";
    var key=zone+(INSIDE[zone]&&!walls?"#":"")+"/"+mat;
    if (!bags.has(key)){ var b={key:key,mat:mat,zone:zone,inside:INSIDE[zone]&&!walls,list:[],verts:0,idx:0}; bags.set(key,b); order.push(b); }
    var bag=bags.get(key); bag.list.push(o); bag.verts+=o.geometry.attributes.position.count; bag.idx+=o.geometry.index.count;
  });
  var t0=performance.now();
  for (var b of order){
    var P=new Float32Array(b.verts*3), Q=new Float32Array(b.verts*3), C=new Float32Array(b.verts*3), U=PICTURED[b.mat]?new Float32Array(b.verts*2):null, I=new Uint32Array(b.idx), at=0, ai=0;
    for (var o of b.list){
      var g=o.geometry, p=g.attributes.position, n=g.attributes.normal, c=g.attributes.color, u=g.attributes.uv, m=o.matrixWorld; nm.getNormalMatrix(m);
      for (var i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i).applyMatrix4(m); var x=v.x, y=v.y, z=v.z; P[(at+i)*3]=x; P[(at+i)*3+1]=y; P[(at+i)*3+2]=z;
        v.fromBufferAttribute(n,i).applyMatrix3(nm).normalize(); Q[(at+i)*3]=v.x; Q[(at+i)*3+1]=v.y; Q[(at+i)*3+2]=v.z;
        if (UNLIT[b.mat]) tint[0]=tint[1]=tint[2]=1; else lightAt(x,y,z,v.x,v.y,v.z,tint);
        C[(at+i)*3]=tint[0]*(c?c.getX(i):1); C[(at+i)*3+1]=tint[1]*(c?c.getY(i):1); C[(at+i)*3+2]=tint[2]*(c?c.getZ(i):1);
        if (U){ U[(at+i)*2]=u.getX(i); U[(at+i)*2+1]=u.getY(i); }
      }
      for (var k=0;k<g.index.count;k++) I[ai+k]=g.index.getX(k)+at;
      at+=p.count; ai+=g.index.count;
      if (performance.now()-t0>24){ await new Promise(function(r){ setTimeout(r,0); }); t0=performance.now(); }
    }
    var geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.BufferAttribute(P,3)); geo.setAttribute("normal",new THREE.BufferAttribute(Q,3)); geo.setAttribute("color",new THREE.BufferAttribute(C,3));
    if (U) geo.setAttribute("uv",new THREE.BufferAttribute(U,2));
    geo.setIndex(new THREE.BufferAttribute(I,1)); geo.computeBoundingSphere(); geo.computeBoundingBox();
    var piece=new THREE.Mesh(geo,mats[b.mat]); piece.name=b.key; piece.receiveShadow=!UNLIT[b.mat]; piece.castShadow=!b.inside&&!FLAT[b.mat]&&b.zone!=="ground"&&b.mat!=="chain";
    piece.userData.noShot=!!mats[b.mat].userData.noShot||b.mat==="decal"||b.mat==="glass"; piece.matrixAutoUpdate=false; piece.userData.inside=!!b.inside; group.add(piece);
  }
}

/* ---- trees and grass ---- */
function plantAll(group,mats){
  var bag={bark:[],bough:[],grass:[],far:[],farb:[]};
  function colour(g,dark){ var p=g.attributes.position, c=new Float32Array(p.count*3); for (var i=0;i<p.count;i++) c.fill(dark,i*3,i*3+3); g.setAttribute("color",new THREE.BufferAttribute(c,3)); return g; }
  DATA.trees.forEach(function(t){
    var s=t[2], h=(5.2+R()*1.6)*s, bend=R()*6, inside=t[3], g=new THREE.CylinderGeometry(0.13*s,0.3*s,h,9,5), p=g.attributes.position;
    for (var i=0;i<p.count;i++){ var q=(p.getY(i)+h/2)/h, flare=1+Math.max(0,0.16-q)*2.4; p.setX(i,p.getX(i)*flare+Math.sin(q*3+bend)*0.22*q*q); p.setZ(i,p.getZ(i)*flare+Math.cos(q*2+bend)*0.16*q*q); }
    g.computeVertexNormals(); g.translate(t[0],h/2-0.1,t[1]); bag[inside?"bark":"farb"].push(colour(g.toNonIndexed(),1));
    for (var b=0;b<4;b++){ var l=(1.5+R())*s, br=new THREE.CylinderGeometry(0.03*s,0.09*s,l,5); br.translate(0,l/2,0); br.rotateZ(0.7+R()*0.5); br.rotateY(b*1.57+bend); br.translate(t[0]+Math.sin(bend+2)*0.1,h*(0.55+b*0.1),t[1]); bag[inside?"bark":"farb"].push(colour(br.toNonIndexed(),1)); }
    var c=crown(inside?46:26,(1.9+R()*0.5)*s,(1.7+R()*0.5)*s,(1.9+R()*0.4)*s,R); c.translate(t[0],h+0.2,t[1]); bag[inside?"bough":"far"].push(colour(c,0.75+R()*0.4));
  });
  DATA.grass.forEach(function(q){ var g=tuft(q[2]*1.15,R); g.translate(q[0],-0.03,q[1]); bag.grass.push(colour(g,q[3]?0.85+R()*0.3:0.6+R()*0.4)); });
  function add(list,mat,shadow,name){
    if (!list.length) return;
    var m=new THREE.Mesh(mergeGeometries(list.map(function(g){ var o=new THREE.BufferGeometry(); g=g.index?g.toNonIndexed():g; ["position","normal","uv","color"].forEach(function(k){ o.setAttribute(k,g.attributes[k]); }); return o; })),mat);
    m.castShadow=shadow; m.receiveShadow=true; m.name=name; m.userData.noShot=!!mat.userData.noShot; m.matrixAutoUpdate=false; group.add(m);
  }
  add(bag.bark,mats.bark,true,"trees/bark"); add(bag.farb,mats.bark,false,"forest/bark"); add(bag.bough,mats.bough,true,"trees/bough"); add(bag.far,mats.bough,false,"forest/bough"); add(bag.grass,mats.grass,false,"grass/grass");
}

/* ---- cars, barrels and the like: the same ones as in the city ---- */
function streetThings(){
  DATA.things.forEach(function(t){
    var k=t[0], x=t[1], z=t[2], r=t[3];
    if (k==="car") makeCar(x,z,r,t[4],false); else if (k==="burnt") makeCar(x,z,r,0,true); else if (k==="lifted") makeCar(x,z,r,t[4],false,1.8);
    else if (k==="barrier") makeBarrier(x,z,r); else if (k==="dumpster") makeDumpster(x,z,r);
    else if (k==="red") makeBarrel(x,z,true); else if (k==="fire") makeBarrel(x,z,false,true); else if (k==="blue") makeBarrel(x,z,false);
    else if (k==="cone"){ var g=new THREE.Group(); g.position.set(x,0,z); scene.add(g); if (!addModel("cone",g)) mesh(cyl(0.03,0.19,0.55,12),MAT.cone,0,0.28,0,g); }
  });
}
/* ---- shops: each one where it belongs ---- */
export var BELL={x:0,y:0,z:-56,id:"bell",until:-1};
function shops(){
  function mark(x,z,letter,color){ LANDMARKS.push({x:x,z:z,letter:letter,color:color}); }
  function sell(o,letter){ service(o); mark(o.x,o.z,letter,o.color.replace("rgba","rgb").replace(/,[.\d]+\)$/,")")); }
  sell({name:"Armor bench",what:"+50 armor",cost:80,wait:20,x:22.3,z:-16.7,r:3,color:"rgba(255,176,78,.9)",use:armorPlates},"A");
  sell({name:"Sentry workshop",what:"build a turret",cost:250,wait:45,x:28.4,z:33.6,color:"rgba(125,240,221,.9)",use:buildTurret},"T");
  sell({name:"Clinic",what:"full heal, +10 max health",cost:100,wait:40,x:-23.5,z:19.4,r:2.8,color:"rgba(255,90,90,.9)",use:clinicCare},"+");
  sell({name:"Diner",what:"hot meal: +40 health and a rush",cost:60,wait:45,x:-50,z:-11.4,color:"rgba(255,122,217,.9)",use:meal},"D");
  sell({name:"Army camp",what:"grenade resupply",cost:0,wait:75,x:-27.6,z:-51,color:"rgba(90,141,255,.9)",use:grenades},"P");
  sell({name:"Stockroom",what:"ammo and armor",cost:120,wait:60,x:54,z:-30.4,color:"rgba(155,227,61,.9)",use:moreAmmo},"R");
  sell({name:"Moonshine still",what:"molotov and smoke",cost:50,wait:60,x:4.2,z:52.6,color:"rgba(255,138,61,.9)",use:fireBottles},"F");
  /* a copper still beside the drum in the barn */
  var g=new THREE.Group(); g.position.set(5.6,0,51.3); scene.add(g);
  var copper=new THREE.MeshStandardMaterial({color:0xb06a38,roughness:0.35,metalness:0.7});
  mesh(cyl(0.42,0.46,0.7,18),copper,0,0.65,0,g); mesh(sph(0.42,16),copper,0,1.0,0,g); mesh(cyl(0.05,0.16,0.5,12),copper,0,1.5,0,g); mesh(cyl(0.5,0.5,0.3,14),MAT.darkConc,0,0.15,0,g);
  var pipe=mesh(cyl(0.04,0.04,1.2,8),copper,-0.55,1.62,0,g); pipe.rotation.z=1.75;
  obstacles.push({x:5.6,z:51.3,hw:0.46,hd:0.46,h:1.45,y0:0,prop:true});
  station(20.75,-12.0,0,"ammo",Math.PI/2); station(43.75,-28.2,0,"ammo",Math.PI/2); station(-45.4,31.2,0,"ammo",-Math.PI/2); station(62.4,28.9,3.1,"ammo",-Math.PI/2);
  station(-61.6,37.0,0,"health",Math.PI/2); station(8.3,-47.6,0,"health",-Math.PI/2);
  [[-24.2,-36.6],[-42.9,-16.2],[-52.6,-31.7,3.1],[36.2,-22.2],[63.8,-28.4],[7.7,-66.6],[-21.0,22.9],[-62.6,17.2],[-44.2,39.0],[36.1,34.6],[61.8,21.4,3.1],[43.9,29.2],[8.9,69.0,3.3],[74.2,-29.4,1.08],[74.2,28.4,1.08],[-34.0,-60.6],[37.6,-54.2],[44,66]].forEach(function(p){ lootCrate(p[0],p[1],p[2]); });
  generator(31.6,38.6,0,"Generator");
  mark(31.6,38.6,"G","#ffd75e");
  /* ring the church bell: for a while the dead only have ears for that */
  addInteract({kind:"bell",x:-3.4,z:-45.6,y:0,r:2.8,markerColor:"rgba(255,230,170,.95)",
    label:function(){ return this.cd>0?"Church bell — ready in "+Math.ceil(this.cd)+"s":"<b>[E]</b> Ring the church bell — every zombie comes here for 14 seconds"; },
    action:function(){
      if (this.cd>0){ showKillPop("The bell is still swinging"); return; }
      this.cd=90; BELL.until=S.perfNow+14; this.marker.material.opacity=0.15; placedBell(0,-45.6); feedItem("The church bell rings — they are all going to the church","obj");
    }});
  mark(0,-56,"B","#ffe6aa");
}

/* Builds something that adds itself to the scene and the city's lists, and takes it out again as a map of its own. */
function apart(make,group){
  var lists={obstacles:obstacles,interact:INTERACT,doors:DOORS,landmarks:LANDMARKS,barrels:barrels,fires:fireBarrels}, was={}, kids=scene.children.length, out={};
  Object.keys(lists).forEach(function(k){ was[k]=lists[k].length; });
  var dice=Math.random; Math.random=R;                                        /* crates and dents the same on every computer */
  try{ make(); } finally { Math.random=dice; }
  Object.keys(lists).forEach(function(k){ out[k]=lists[k].splice(was[k]); });
  scene.children.slice(kids).forEach(function(o){ group.add(o); });
  return out;
}

export function buildAshgrove(){
  if (built) return built;
  var group=new THREE.Group(), mats=materials(), stand=Object.assign({},STAND), own; group.name="ashgrove";
  var got=apart(function(){ streetThings(); own=gunStand(-15.2,-6.2); shops(); },group);
  useStand(stand);
  /* a few real lamps, for whoever walks under them */
  DATA.lamps.forEach(function(l){
    if (!l[5]) return;
    var p=new THREE.PointLight(l[4],20*l[3],15,1.7); p.position.set(l[0],l[1],l[2]); group.add(p);
  });
  DATA.lamps.forEach(function(l){ if (Math.abs(l[1]-3.4)>0.01) return; var glow=glowSprite("rgba(255,190,110,.85)",1.9,0.5); glow.position.set(l[0],3.6,l[2]); group.add(glow); });
  var solid=DATA.obstacles.map(function(o){ var b={x:o[0],z:o[1],hw:o[2],hd:o[3],h:o[4],y0:o[5]}; if (o[6]) b.yaw=o[6]; if (o[7]) b.slope=true; return b; });
  DATA.trees.forEach(function(t){ if (t[3]) solid.push({x:t[0],z:t[1],hw:0.27*t[2],hd:0.27*t[2],h:5,y0:0}); });
  solid=solid.concat(got.obstacles);
  var platforms=DATA.floors.map(function(f){ return {x:f[0],z:f[1],hw:f[2],hd:f[3],y:f[4],floor:true}; }), ramps=DATA.ramps;
  var plan={obstacles:solid,platforms:platforms,ramps:ramps,x0:-78,z0:-74,x1:78,z1:74}, nav=makeLayers(plan,0.42), wide=makeLayers(plan,0.68);
  nav.anchor(0,0,14); wide.anchor(0,0,14); nav.wide=wide;            /* brutes and bosses need broader ways */
  standOn(solid.filter(function(o){ return !o.slope; }),platforms);
  group.visible=false; scene.add(group);

  async function furnish(tries){
    await loadModels("ashgrove");
    var src=rawModel("ashgrove");
    if (!src){ if (tries>1) throw new Error("The map file did not arrive"); return furnish(tries+1); }
    await assemble(src,group,mats); plantAll(group,mats);
    src.traverse(function(o){ if (o.isMesh) o.geometry.dispose(); });
    group.traverse(function(o){ if (o.isMesh&&!o.userData.moves) o.updateMatrixWorld(true); });
  }
  var ready=null;
  built={group:group,obstacles:solid,platforms:platforms,ramps:ramps,stand:own,
    ready:function(){ if (!ready) ready=furnish(1).catch(function(e){ ready=null; throw e; }); return ready; },
    lists:{interact:got.interact,doors:got.doors,landmarks:got.landmarks,barrels:got.barrels,fires:got.fires,spawns:DATA.spawns.map(function(s){ return [s[0],s[1],s[2]||0]; })},
    place:{
      zoneOf:zoneOf, subs:PLACES.reduce(function(o,p){ o[p[0]]=p[5]; return o; },{"Main Street":"","Back Lanes":"","Edge of Town":""}),
      holds:[[0,0,"the Town Square"],[54,-17,"the Supermarket"],[-53.5,31,"the School Gym"],[0,-57,"the Church"],[0,60,"the Barn"],[52,14,"the Motel"],[-28,-13,"the Cinema"]],
      generator:{x:31.6,z:38.6,name:"The generator behind the garage"}, start:{x:0,z:15,yaw:0}, edge:68, nav:nav, bell:BELL,
      outline:[[-36,-38,-20,-8],[-58,-20,-42,-8],[-60,-38,-48,-27],[20,-26,37,-8],[43,-34,65,-8],[-9,-68,9,-44],[-38,8,-20,28],[-64,8,-43,40],[20,20,37,36],[43,20.5,63,30],[-10,50,10,70]],
      roads:[[-76,-5,76,5],[-5,-44,5,48],[-72,-44,72,-39.5],[-72,43,71,47.5],[-70.5,-39.5,-66,43],[66.5,-39.5,71,47.5]],
      indoors:function(x,y,z){ return !!roomAt(x,y+0.5,z); }
    }};
  /* small things indoors are not drawn from the other side of town */
  built.tick=function(){
    var eye=S.spec||S.player.pos;
    group.children.forEach(function(m){ if (m.userData.inside){ var b=m.geometry.boundingSphere; m.visible=Math.hypot(b.center.x-eye.x,b.center.z-eye.z)<b.radius+46; } });
  };
  return built;
}
