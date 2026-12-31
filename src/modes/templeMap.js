/* Builds Jungle Temple from templeLayout: mossy carved stone, a river with two bridges,
   big trees, torches, rain and vines. Made once, in plan metres, then moved into place.
   Every texture is painted here by us. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { S } from "../core/state.js";
import { canvasTex, glowSprite } from "../render/textures.js";
import { scene } from "../render/renderer.js";
import { foliage, surface, water } from "../render/surfaces.js";
import { addModel, loadModels, rawModel } from "../render/models.js";
import { rebuildShotWorld } from "../world/shotWorld.js";
import { gunShine } from "../render/guns.js";
import { crown as leaves, fern, tuft } from "./plants.js";
import * as L from "./templeLayout";

var built=null, seed=7, LOW=-L.LIFT;
function R(){ seed=(seed*16807)%2147483647; return seed/2147483647; }     /* the same jungle for everyone */

function materials(){
  var skin=function(name,tint,o){ return surface(name,tint,Object.assign({mat:{vertexColors:true},dirtColor:0x5f6a4a},o)); };
  var leaf=function(color){ return new THREE.MeshStandardMaterial({color:color,roughness:0.9,side:THREE.DoubleSide,vertexColors:true}); };
  return {
    stone:skin("temple",0xffffff,{dirt:0.6}), slab:skin("slab",0xffffff,{dirt:0.4,wet:0.24}), earth:skin("jungle",0xd9dccb,{dirt:0.2}),
    rock:skin("rock",0xffffff,{round:true}), wood:skin("planks",0xe0d6c6,{dirt:0.6}), bark:skin("bark",0xffffff,{round:true}),
    column:skin("temple",0xffffff,{round:true,dirt:0.6}), bough:foliage("bough",{vertexColors:true}), fern:foliage("fern",{vertexColors:true}),
    vine:foliage("vine",{vertexColors:true}), grass:foliage("grass",{vertexColors:true}), rope:leaf(0xa58a5a),
    gold:new THREE.MeshStandardMaterial({color:0xd8a934,roughness:0.35,metalness:0.6,emissive:0x6b4a08,vertexColors:true}),
    flame:new THREE.MeshStandardMaterial({color:0xffb347,emissive:0xff8a1e,emissiveIntensity:1.6,vertexColors:true})
  };
}

/* ---- light indoors: painted into the corners of the stone, so real lamps are not needed ---- */
var TORCHES=[[5.25,43,1,0],[5.25,50,1,0],[29.75,46.2,-1,0],[17.5,39.25,0,1],[25,53.75,0,-1],[9.75,32,-1,0],[5.25,19,1,0],[13.5,17.25,0,1],[21.75,18.2,-1,0]];
var MOUTHS=[[14,14],[26,22],[23.5,34],[17,61],[38,45]];
function lightAt(x,y,z,out){
  if (y>L.CEILING+0.05||y<-0.3||!L.roofed(x,z)){ out[0]=out[1]=out[2]=1; return; }
  var day=0; MOUTHS.forEach(function(m){ day=Math.max(day,1-Math.hypot(x-m[0],z-m[1])/8); });
  var k=0.3+0.5*day, warm=0;
  TORCHES.forEach(function(t){ var d2=(x-t[0])*(x-t[0])+(y-2.4)*(y-2.4)+(z-t[1])*(z-t[1]); warm+=1/(1+d2/5); });
  warm=Math.min(1.6,warm);
  out[0]=k+warm*1.9; out[1]=k*0.95+warm*0.95; out[2]=k*0.9+warm*0.3;
}

export function buildTemple(){
  if (built) return built;
  var mats=materials(), bag={}, plan=new THREE.Group(), marks=new THREE.Group(), tint=[1,1,1];
  function put(kind,geo){
    var g=geo.index?geo.toNonIndexed():geo, p=g.attributes.position, n=g.attributes.normal, c=new Float32Array(p.count*3);
    for (var i=0;i<p.count;i++){
      lightAt(p.getX(i)+n.getX(i)*0.3,p.getY(i)+n.getY(i)*0.3,p.getZ(i)+n.getZ(i)*0.3,tint);
      c.set(tint,i*3);
    }
    g.setAttribute("color",new THREE.BufferAttribute(c,3));
    (bag[kind]=bag[kind]||[]).push(g);
  }
  /* texture laid on in metres */
  function wrap(g,s){
    var p=g.attributes.position, n=g.attributes.normal, u=g.attributes.uv;
    for (var i=0;i<p.count;i++){
      var ax=Math.abs(n.getX(i)), ay=Math.abs(n.getY(i)), az=Math.abs(n.getZ(i));
      if (ay>ax&&ay>az) u.setXY(i,p.getX(i)/s,p.getZ(i)/s);
      else if (ax>az) u.setXY(i,p.getZ(i)/s,p.getY(i)/s);
      else u.setXY(i,p.getX(i)/s,p.getY(i)/s);
    }
    return g;
  }
  function box(kind,x0,y0,z0,x1,y1,z1,s,fine){
    var cut=function(d){ return fine?Math.max(1,Math.ceil(d/1.4)):1; };
    var g=new THREE.BoxGeometry(x1-x0,y1-y0,z1-z0,cut(x1-x0),cut(y1-y0),cut(z1-z0));
    g.translate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2);
    put(kind,wrap(g,s||4));
  }
  function about(kind,x,z,w,d,y0,y1,s,fine){ box(kind,x-w/2,y0,z-d/2,x+w/2,y1,z+d/2,s,fine); }

  /* ---- ground ---- */
  L.GRASS.forEach(function(r){ box("earth",r[0],LOW-1,r[1],r[2],0,r[3],9); });
  L.ROOMS.concat(L.DOORS).forEach(function(r){ box("slab",r[0],LOW-1,r[1],r[2],0.01,r[3],4,true); });
  var P=L.PLAZA, T=L.TERRACE;
  box("slab",P[0],LOW-1,P[1],P[2],0.02,P[3]);
  box("slab",T[0],LOW-1,T[1],T[2],L.LOOKOUT,T[3]);
  L.RIVER.forEach(function(r){ box("rock",r[0],LOW-1.2,r[1],r[2],LOW,r[3],7); });
  L.STAIRS.forEach(function(s){
    var a=s.area, ax=s.axis==="x", n=12, len=(ax?a[2]-a[0]:a[3]-a[1])/n;
    for (var i=0;i<n;i++){
      var y=s.from+(s.to-s.from)*(i+0.5)/n;
      if (ax) box("slab",a[0]+i*len,LOW-1,a[1],a[0]+(i+1)*len,y,a[3]);
      else box("slab",a[0],LOW-1,a[1]+i*len,a[2],y,a[1]+(i+1)*len);
    }
  });

  /* ---- walls, roof and pyramids ---- */
  L.templeWalls().forEach(function(r){ box("stone",r[0],LOW-1,r[1],r[2],L.CEILING,r[3],5,true); });
  L.outerWalls().forEach(function(r){ box("stone",r[0],LOW-1,r[1],r[2],L.OUTER_WALL,r[3],5); });
  box("earth",-30,LOW-1,-30,-1.5,3.4,110,9); box("earth",73.5,LOW-1,-30,104,3.4,110,9);
  L.joinSquares(function(x,z){ return !L.isOpen(x,z)&&!L.isTemple(x,z)&&!L.nearOpen(x,z,1.5); },[-1.5,-1.5],[73.5,79.5]).forEach(function(r){ box("earth",r[0],LOW-1,r[1],r[2],3.4,r[3],9); });
  box("earth",-1.5,LOW-1,-30,73.5,3.4,-1.5,9); box("earth",-1.5,LOW-1,79.5,73.5,3.4,110,9);
  L.DOORS.forEach(function(r){ box("stone",r[0],L.LINTEL,r[1],r[2],L.CEILING,r[3],5,true); });
  L.PYRAMID.forEach(function(s,i){ box("stone",s[0],s[4],s[1],s[2],s[5],s[3],5,i<3); });
  box("slab",13,16,42.9,22,16.6,49.6); box("stone",15,16.6,44.5,20,18.6,48,5);
  for (var n=0;n<20;n++) box("slab",14.8,L.CEILING+n*0.405,55.6-n*0.4,20,L.CEILING+(n+1)*0.405,56.2-n*0.4);
  L.PILLARS.forEach(function(p){
    var g=new THREE.CylinderGeometry(0.62,0.7,L.CEILING,12,4); g.translate(p[0],L.CEILING/2,p[1]);
    var u=g.attributes.uv; for (var i=0;i<u.count;i++) u.setXY(i,u.getX(i),u.getY(i)*0.92);
    put("column",g); about("slab",p[0],p[1],1.8,1.8,0,0.35); about("slab",p[0],p[1],1.8,1.8,L.CEILING-0.4,L.CEILING);
  });

  /* ---- stone cover, the altar and the idol ---- */
  L.STONES.forEach(function(s){ about("stone",s[0],s[1],s[2],s[3],0,s[4],3,true); });
  about("slab",33,26,3.8,3.8,1.2,1.24);
  /* a golden temple monkey with an opinion about visitors (tools/monkey made it) */
  var idol=new THREE.Group(); idol.position.set(13.5,1.55,19.3); plan.add(idol);
  var seat=function(){
    addModel("vidol",idol,1.25);
    idol.traverse(function(o){ if (!o.isMesh) return; var m=o.material=o.material.clone(); m.envMap=gunShine; m.envMapIntensity=1.5; m.metalness=0.72; m.emissive.setHex(0x8f7f66); m.emissiveMap=m.map; });
  };
  if (rawModel("vidol")) seat(); else loadModels("maps").then(function(){ seat(); rebuildShotWorld(built.group); });     /* it may still be on its way */
  L.ROCKS.forEach(function(r){
    var y=L.planFloor(r[0],r[1]), g=new THREE.DodecahedronGeometry(r[2],1), p=g.attributes.position;
    for (var i=0;i<p.count;i++){
      var k=1+Math.sin(p.getX(i)*5+r[0])*Math.cos(p.getZ(i)*4)*0.1;
      p.setXYZ(i,p.getX(i)*k*1.05,p.getY(i)*k*0.95,p.getZ(i)*k*0.88);
    }
    g.computeVertexNormals(); g.translate(r[0],y+r[2]*0.45,r[1]); put("rock",wrap(g,3));
  });
  L.LOGS.forEach(function(l){
    var g=new THREE.CylinderGeometry(L.LOG_RADIUS-0.04,L.LOG_RADIUS+0.04,l[2],14);
    g.rotateZ(Math.PI/2); g.rotateY(-l[3]); g.translate(l[0],L.planFloor(l[0],l[1])+0.48,l[1]); put("bark",g);
  });

  /* ---- trees: the trunks are cover, the leaves stay above your head ---- */
  function tree(x,z,floor,count,size){
    var h=8.5+R()*2.5-floor, bend=R()*6, i;
    var g=new THREE.CylinderGeometry(0.42*size,0.66*size,h,12,6), p=g.attributes.position;
    for (i=0;i<p.count;i++){
      var q=(p.getY(i)+h/2)/h, flare=1+Math.max(0,0.18-q)*2;
      p.setX(i,p.getX(i)*flare+Math.sin(q*3+bend)*0.3*q*q); p.setZ(i,p.getZ(i)*flare);
    }
    g.computeVertexNormals(); g.translate(x,floor+h/2,z); put("bark",g);
    if (size>1.05) return crown(x,floor+h,z,count,size);
    for (var r=0;r<5;r++){                                                       /* roots */
      var f=new THREE.BoxGeometry(1.1,0.5,0.22); f.rotateZ(-0.45); f.translate(0.75,0.1,0); f.rotateY(r/5*6.28+bend);
      f.translate(x,floor,z); put("bark",f);
    }
    crown(x,floor+h,z,count,size);
  }
  function crown(x,y,z,count,size){
    var g=leaves(count,4.2*size,2.6*size,3.2*size,R); g.translate(x,y-0.5,z); put("bough",g);
  }
  L.TREES.forEach(function(t){ tree(t[0],t[1],L.planFloor(t[0],t[1]),96,1); });
  for (n=0;n<46;n++){                                                            /* jungle beyond the walls */
    var a=n/46*6.283, far=5+R()*9, ex=36+Math.cos(a)*(40+far), ez=39+Math.sin(a)*(43+far);
    if (ex<8&&ez>12&&ez<62&&ex>-3) ex-=8;
    tree(ex,ez,3.4,46,1.15+R()*0.6);
  }

  /* ---- bridges ---- */
  var B=L.ROPE_BRIDGE;
  for (var z=B[1]+0.1;z<B[3]-0.1;z+=0.42){ var y=L.sag(z+0.17); box("wood",B[0],y-0.12,z,B[2],y,z+0.34,3); }
  [B[0],B[2]].forEach(function(x){ [1.05,0.55].forEach(function(up){
    var pts=[]; for (var i=0;i<=16;i++){ var zz=35.6+i*1.05; pts.push(new THREE.Vector3(x,up+L.sag(zz)*(1+up*0.6),zz)); }
    put("rope",new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),24,0.045,6));
  }); });
  L.POSTS.forEach(function(p){ about("stone",p[0],p[1],p[2]*2,p[2]*2,LOW,p[3],3); about("slab",p[0],p[1],p[2]*2+0.2,p[2]*2+0.2,p[3],p[3]+0.22); });
  var D=L.STONE_BRIDGE;
  box("stone",D[0],-0.5,D[1],D[2],0.02,D[3]);
  L.PIERS.forEach(function(pz){ box("stone",61.2,LOW-1,pz-0.7,64.8,-0.5,pz+0.7); });
  L.PARAPETS.forEach(function(r){ box("stone",r[0],0,r[1],r[2],L.PARAPET,r[3],3); });

  /* ---- vines, ferns, torches ---- */
  function vine(x,zv,len,turn,top){
    var w=0.7+R()*0.6, g=new THREE.PlaneGeometry(w,len,1,3), u=g.attributes.uv, from=R(), up=R();
    for (var i=0;i<u.count;i++) u.setXY(i,from+u.getX(i)*w/1.3,up+u.getY(i)*len/1.3);
    if (turn) g.rotateY(Math.PI/2); g.translate(x,top-len/2,zv); put("vine",g);
  }
  for (n=0;n<90;n++) vine(R()<0.5?5.06:29.94,39+R()*15,0.8+R()*2.2,true,L.CEILING-0.1);
  for (n=0;n<60;n++) vine(13+R()*8,61.05,0.5+R()*1.6,false,L.CEILING);
  for (n=0;n<26;n++) vine(26.05,34+R()*5,0.5+R()*1.4,true,L.CEILING);
  for (n=0;n<40;n++) vine(26+R()*14,34.0-0.04,0.6+R()*2.2,false,L.CEILING);
  var blockers=[L.ROPE_BRIDGE,L.STONE_BRIDGE];
  for (n=0;n<520;n++){
    var r=L.GRASS[Math.floor(R()*L.GRASS.length)], edge=R()<0.5;
    var fx=edge?(R()<0.5?r[0]+0.4:r[2]-0.4):r[0]+R()*(r[2]-r[0]), fz=edge?r[1]+R()*(r[3]-r[1]):(R()<0.5?r[1]+0.4:r[3]-0.4);
    if (blockers.some(function(q){ return fx>q[0]-1&&fx<q[2]+1&&fz>q[1]-2&&fz<q[3]+2; })) continue;
    var f=n%3?fern(7,0.75+R()*0.5,R):tuft(0.5+R()*0.4,R); f.translate(fx,-0.02,fz); put(n%3?"fern":"grass",f);
  }
  TORCHES.forEach(function(t){
    var x=t[0]+t[2]*0.12, zt=t[1]+t[3]*0.12;
    about("wood",x,zt,0.12,0.12,1.7,2.35);
    var g=new THREE.ConeGeometry(0.11,0.34,8); g.translate(x,2.5,zt); put("flame",g);
    var glow=glowSprite("rgba(255,170,80,.9)",2.6,0.75); glow.position.set(x,2.5,zt); plan.add(glow);
  });

  Object.keys(bag).forEach(function(k){
    var m=new THREE.Mesh(mergeGeometries(bag[k].map(function(g){
      var o=new THREE.BufferGeometry();
      ["position","normal","uv","color"].forEach(function(name){ o.setAttribute(name,g.attributes[name]); });
      return o;
    })),mats[k]);
    m.castShadow=["flame","gold","fern","grass","vine"].indexOf(k)<0; m.receiveShadow=true; m.userData.noShot=!!mats[k].userData.noShot; plan.add(m);
  });

  /* ---- water ---- */
  var river=water(0x2f4a3c), wet=river.mat;
  [[38,37,52,51],[52,31,70,45],[52,45,56,51]].forEach(function(r){
    var g=new THREE.PlaneGeometry(r[2]-r[0],r[3]-r[1]); g.rotateX(-Math.PI/2); g.translate((r[0]+r[2])/2,LOW+L.WATER,(r[1]+r[3])/2);
    var m=new THREE.Mesh(wrap(g,8),wet); m.receiveShadow=true; plan.add(m);
  });

  /* ---- the bomb site, only marked in defusal ---- */
  var paint=new THREE.MeshStandardMaterial({color:0xd8462c,emissive:0xd8462c,emissiveIntensity:0.6});
  [[33,20.2,13.6,0.18],[33,33.8,13.6,0.18],[26.2,27,0.18,13.6],[39.8,27,0.18,13.6]].forEach(function(e){
    var m=new THREE.Mesh(new THREE.BoxGeometry(e[2],0.03,e[3]),paint); m.position.set(e[0],0.04,e[1]); marks.add(m);
  });
  var letter=new THREE.Sprite(new THREE.SpriteMaterial({transparent:true,map:canvasTex(128,128,function(g){
    g.clearRect(0,0,128,128); g.fillStyle="#e2492c"; g.font="900 104px Arial, sans-serif";
    g.textAlign="center"; g.textBaseline="middle"; g.fillText("A",64,70); })}));
  letter.position.set(33,5,26); letter.scale.setScalar(2.4); marks.add(letter);
  plan.add(marks);

  var group=new THREE.Group(), rain=makeRain();
  plan.position.set(-36,L.LIFT,-39); group.add(plan,rain.lines);
  group.visible=false; scene.add(group);
  var solid=L.solids();
  built={group:group,marks:marks,obstacles:solid.obstacles,platforms:solid.platforms,ramps:solid.ramps,
    tick:function(dt){ river.tick(dt); rain.fall(dt); }};
  return built;
}

/* Light rain round whoever is watching. None of it falls through the temple roof. */
function makeRain(){
  var N=520, drops=[], at=new Float32Array(N*6), geo=new THREE.BufferGeometry();
  for (var i=0;i<N;i++) drops.push([(Math.random()-0.5)*34,Math.random()*13,(Math.random()-0.5)*34]);
  geo.setAttribute("position",new THREE.BufferAttribute(at,3));
  var lines=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xe3efee,transparent:true,opacity:0.3,depthWrite:false}));
  lines.frustumCulled=false;
  function wrapTo(v,mid,size){ return mid+((v-mid+size/2)%size+size)%size-size/2; }
  return {lines:lines,fall:function(dt){
    var eye=S.spec||S.player.pos, ey=S.player.pos.y-3;
    drops.forEach(function(d,i){
      d[1]-=dt*15; if (d[1]<0) d[1]+=13;
      var x=wrapTo(d[0],eye.x,34), z=wrapTo(d[2],eye.z,34), y=ey+d[1], k=i*6;
      if (L.roofed(x+36,z+39)) y=-90;
      at[k]=x; at[k+1]=y; at[k+2]=z; at[k+3]=x+0.03; at[k+4]=y-0.42; at[k+5]=z;
    });
    geo.attributes.position.needsUpdate=true;
  }};
}
