/* Builds the Cinder Village meshes and collision from infernoLayout. Made once. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { canvasTex, glowSprite } from "../render/textures.js";
import { scene } from "../render/renderer.js";
import { foliage, surface, tinted } from "../render/surfaces.js";
import { standOn } from "../world/props.js";
import { addModel, fitModel } from "../render/models.js";
import { crown, tuft } from "./plants.js";
import * as inferno from "./infernoLayout";

/* The dressing of the town. */
var VILLAGE={
  plaster:["#cfab7c","#bb8a6a","#d9c7a2","#b59478","#c9b18a"], roof:0x9c4a32, roofTop:0xab5338,
  cobble:10, trim:0xc7a57c,
  arches:[[22,14,3,true],[9,16,3,true],[13,10,4,true],[8,20.5,4,false],[24,4.9,3,false],[24,29,3,false],[31,16,3,true]],
  lines:[[9,14,3],[15,20,3],[18,30,3],[31,18,3]], tower:[24,1]
};
var built={};

var cache={};
/* colours that stand for a material */
var KIND={};
[0x8a6238,0x5c3f22,0x7d5730,0x4f361d,0x7a5432,0x6e4a2a,0x3a2816,0x5a3a22,0x6e3f22,0xa9814f].forEach(function(c){ KIND[c]=["planks",{dirt:0.4}]; });
[0xbdb3a0,0x9a948a,0xc7c2b8,0x8f887c,0xa8a092,0x6d675e,0xd8cbb0].forEach(function(c){ KIND[c]=["concrete",{dirt:0.5}]; });
[0x9c4a32,0xab5338].forEach(function(c){ KIND[c]=["rooftile",{dirt:0.35}]; });
KIND[0xc7a57c]=["sandstone",{dirt:0.4}]; KIND[0xd2b283]=["plaster",{under:"sandstone",bare:0.45}]; KIND[0x8a5a44]=["brick",{}];
function flat(color,glow){
  var k=color+"_"+(glow||0);
  if (!cache[k]&&KIND[color]&&!glow) cache[k]=tinted(KIND[color][0],color,KIND[color][1]);
  if (!cache[k]) cache[k]=new THREE.MeshStandardMaterial({color:color,roughness:0.85,
    emissive:color,emissiveIntensity:glow||0});
  return cache[k];
}

/* Thousands of little boxes would mean thousands of draw calls: one mesh per material. */
export function mergeStatic(group){
  group.updateMatrixWorld(true);
  var bins=new Map(), old=[];
  group.traverse(function(o){
    if (!o.isMesh) return;
    var key=o.material.uuid+(o.castShadow?"s":"");
    var bin=bins.get(key)||bins.set(key,{mat:o.material,cast:o.castShadow,geos:[]}).get(key);
    bin.geos.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
    old.push(o);
  });
  old.forEach(function(o){ o.removeFromParent(); });
  bins.forEach(function(bin){
    var m=new THREE.Mesh(mergeGeometries(bin.geos),bin.mat); m.userData.noShot=!!bin.mat.userData.noShot;
    m.castShadow=bin.cast; m.receiveShadow=true; group.add(m);
  });
}

export function buildInferno(){ return buildTown("village",inferno,VILLAGE); }

function buildTown(key,L,theme){
  if (built[key]) return built[key];
  var CELL=L.CELL, PROPS=L.PROPS, PROP_BOXES=L.PROP_BOXES, SITES=L.SITES, SIZE=L.SIZE,
    cellX=L.cellX, cellZ=L.cellZ, isOpen=L.isOpen, wallRects=L.wallRects;
  var marks=new THREE.Group();   /* bomb site paint, hidden outside defusal */
  var group=new THREE.Group(), obstacles=[], platforms=[], ramps=[];
  var cobble=surface("cobble",0xfff0dc,{dirt:0.4,wet:0.14});
  /* plaster in several village colours, fallen off the brick in places */
  var plaster=theme.plaster.map(function(base,i){ return tinted("plaster",base,{under:i%2?"brick":"sandstone",bare:0.36+(i%3)*0.03,seed:i*17,dirt:0.75,dirtColor:0x6f5c48}); });
  var geos={};
  function boxGeo(w,h,d){
    var k=w+"_"+h+"_"+d;
    return geos[k]||(geos[k]=new THREE.BoxGeometry(w,h,d));
  }
  function add(geo,mat,x,y,z,parent){
    var m=new THREE.Mesh(geo,mat); m.position.set(x,y,z);
    m.castShadow=true; m.receiveShadow=true; (parent||group).add(m); return m;
  }
  function box(w,h,d,color,x,y,z,parent,glow){ return add(boxGeo(w,h,d),flat(color,glow),x,y,z,parent); }
  function cyl(rt,rb,h,color,x,y,z,parent){
    return add(new THREE.CylinderGeometry(rt,rb,h,14),flat(color),x,y,z,parent);
  }
  function collide(x,z,w,d,h,y0){ obstacles.push({x:x,z:z,hw:w/2,hd:d/2,h:h,y0:y0||0}); }

  var ground=add(new THREE.PlaneGeometry(SIZE*CELL,SIZE*CELL),cobble,0,0,0);
  ground.rotation.x=-Math.PI/2; ground.castShadow=false;

  /* buildings with tiled roofs */
  wallRects().forEach(function(r,i){
    var w=r[2]*CELL, d=r[3]*CELL;
    var x=(r[0]-SIZE/2)*CELL+w/2, z=(r[1]-SIZE/2)*CELL+d/2;
    var h=5.2+((i*7)%5)*0.55;
    collide(x,z,w,d,h);
    add(boxGeo(w,h,d),plaster[i%plaster.length],x,h/2,z);
    box(w+0.45,0.22,d+0.45,theme.roof,x,h+0.11,z);
    if (w>2.5&&d>2.5) box(w*0.62,0.55,d*0.62,theme.roofTop,x,h+0.45,z);
    if (i%4===0) box(0.6,1.2,0.6,0x8a5a44,x+w*0.2,h+0.8,z-d*0.2);
  });

  var seed=11, boughs=foliage("bough"), weeds=foliage("grass");
  function R(){ seed=(seed*16807)%2147483647; return seed/2147483647; }
  /* a model on the wall. Too small and too many to throw shadows. */
  function hang(name,face,y,x){
    if (!addModel(name,face,1,y)) return false;
    var m=face.children[face.children.length-1]; m.position.x=x||0; m.position.z=-0.04;
    m.traverse(function(o){ o.castShadow=false; }); return true;
  }
  /* shutters, doors and lanterns on the walls that face a street */
  var SHUTTERS=[0x3f6b4a,0x7a3b2c,0x2f5575,0x6b5a2e];
  var n=0;
  for (var row=0;row<SIZE;row++) for (var col=0;col<SIZE;col++){
    if (isOpen(col,row)) continue;
    [[1,0],[-1,0],[0,1],[0,-1]].forEach(function(side){
      if (!isOpen(col+side[0],row+side[1])) return;
      n++;
      if (n%3===2) return;
      var face=new THREE.Group();
      face.position.set(cellX(col)+side[0]*(CELL/2+0.04),0,cellZ(row)+side[1]*(CELL/2+0.04));
      face.rotation.y=Math.atan2(side[0],side[1]); group.add(face);
      if (n%9===0&&hang("vdoor",face,0)) return;
      if (n%9&&hang("vshutter"+"abc"[n%3],face,3.42)){
        if (n%7===0&&hang("vflowers",face,2.62)){ var b1=crown(9,0.42,0.2,0.42,R); b1.scale(1.25,1,0.7); add(b1,boughs,0,2.72,0.2,face); }
        if (n%23===0&&hang("vlantern",face,2.85,1.05)){ var gl=glowSprite("rgba(255,190,110,.8)",0.9,0.5); gl.position.set(1.05,2.77,0.34); face.add(gl); }
        return;
      }
      var c=SHUTTERS[n%SHUTTERS.length];
      box(0.9,1.1,0.06,0x2a2420,0,3.4,0,face);
      box(0.4,1.2,0.08,c,-0.66,3.4,0.02,face); box(0.4,1.2,0.08,c,0.66,3.4,0.02,face);
      box(1.3,0.14,0.22,0xd8cbb0,0,2.76,0.06,face);
      if (n%9===0){ box(1.15,2.3,0.08,0x5a3a22,0,1.15,0.01,face); box(0.08,0.08,0.06,0xd8b45a,0.34,1.1,0.07,face); }
      else if (n%7===0){ box(1.1,0.3,0.35,0x8a5236,0,2.55,0.18,face); box(1,0.22,0.3,0x3f7d38,0,2.78,0.18,face); }
      if (n%23===0){
        box(0.06,0.06,0.4,0x222222,1,2.9,0.18,face); box(0.2,0.3,0.2,0xffcf7a,1,2.7,0.36,face,1.4);
      }
    });
  }

  var BUILD={
    crate:function(g){ box(1.5,1.1,1.5,0x8a6238,0,0.55,0,g); box(1.56,0.12,1.56,0x5c3f22,0,1.05,0,g); box(1.56,0.12,1.56,0x5c3f22,0,0.08,0,g); },
    bigcrate:function(g){ box(2,2.2,2,0x7d5730,0,1.1,0,g); [0.1,1.1,2.1].forEach(function(y){ box(2.06,0.14,2.06,0x4f361d,0,y,0,g); }); },
    barrels:function(g){ [[-0.4,-0.35],[0.42,-0.25],[0,0.42]].forEach(function(p){
      cyl(0.36,0.36,1.2,0x7a4a28,p[0],0.6,p[1],g); cyl(0.38,0.38,0.08,0x333333,p[0],0.3,p[1],g); cyl(0.38,0.38,0.08,0x333333,p[0],0.9,p[1],g); }); },
    sandbags:function(g){ for (var r=0;r<3;r++) for (var i=0;i<3;i++)
      box(0.76,0.3,0.8,(i+r)%2?0xb7a071:0xa89164,-0.8+i*0.8+(r%2)*0.08,0.17+r*0.32,0,g); },
    logs:function(g){ [[-0.35,0.3],[0.35,0.3],[0,0.8]].forEach(function(p){
      var l=cyl(0.3,0.3,2.4,0x6e4a2a,0,p[1],p[0],g); l.rotation.z=Math.PI/2; }); },
    hay:function(g){ box(1.8,0.6,1.4,0xd8b64a,0,0.3,0,g); box(1.4,0.6,1.1,0xc9a53c,0.1,0.9,0,g); },
    cart:function(g){ box(1.4,0.5,2.2,0x7a5432,0,0.85,0,g); box(1.3,0.35,1.9,0xd8b64a,0,1.22,0,g);
      [-0.75,0.75].forEach(function(x){ var w=cyl(0.55,0.55,0.12,0x3a2816,x,0.55,0.2,g); w.rotation.z=Math.PI/2; });
      box(0.1,0.1,1,0x5c3f22,0.4,0.7,1.5,g); box(0.1,0.1,1,0x5c3f22,-0.4,0.7,1.5,g); },
    car:function(g){ box(2,0.7,4,0x9a2f28,0,0.7,0,g); box(1.8,0.6,2,0x86271f,0,1.3,-0.2,g); box(1.82,0.4,1.7,0x22303a,0,1.32,-0.2,g); wheels(g,1.35); },
    van:function(g){ box(2.2,1.7,3.4,0xe4e0d2,0,1.35,-0.5,g); box(2.2,1.2,1,0xd4d0c2,0,1.05,1.7,g); box(2.24,0.5,0.6,0x22303a,0,1.5,1.9,g); wheels(g,1.5); },
    truck:function(g){ box(2.3,1.5,2.8,0x556b3a,0,1.55,-0.9,g); box(2.2,1.7,1.4,0x44582e,0,1.35,1.5,g); box(2.24,0.55,0.4,0x22303a,0,1.85,2.05,g); box(2.3,0.3,4.6,0x2a2a2a,0,0.65,0,g); wheels(g,1.6); },
    fountain:function(g){ cyl(1.5,1.6,0.7,0xbdb3a0,0,0.35,0,g); cyl(1.3,1.3,0.1,0x3f8fb8,0,0.72,0,g);
      cyl(0.22,0.3,1.4,0xbdb3a0,0,1.1,0,g); cyl(0.6,0.2,0.22,0xbdb3a0,0,1.85,0,g); cyl(0.08,0.12,0.5,0x9fd8f0,0,2.15,0,g); },
    coffins:function(g){ [-0.56,0.56].forEach(function(x){ box(1,0.75,2.5,0x8f887c,x,0.38,0,g); box(1.1,0.2,2.6,0xa8a092,x,0.85,0,g); box(0.12,0.08,1.2,0x6d675e,x,0.98,0,g); box(0.6,0.08,0.12,0x6d675e,x,0.98,-0.3,g); }); },
    scaffold:function(g){ [-1.4,0,1.4].forEach(function(x){ [-0.6,0.6].forEach(function(z){ box(0.1,3.6,0.1,0x8d9299,x,1.8,z,g); }); });
      box(3,0.12,1.4,0xa9814f,0,2.35,0,g); box(3,0.12,1.4,0xa9814f,0,3.5,0,g); box(1,0.5,0.8,0xc7c2b8,-0.7,0.25,0,g); box(1.2,1,0.9,0xb0552f,0.7,0.5,0,g); },
    stall:function(g){ box(2.6,1,1.3,0x7a5432,0,0.5,0,g);
      [-0.8,0,0.8].forEach(function(x,i){ box(0.6,0.2,0.9,[0xd0342c,0xe8a030,0x5c9a34][i],x,1.1,0,g); });
      [-1.2,1.2].forEach(function(x){ box(0.08,2.5,0.08,0x3a2816,x,1.25,-0.55,g); });
      for (var i=0;i<6;i++) box(0.45,0.08,1.6,i%2?0xf1ead8:0xb5372c,-1.13+i*0.45,2.55,0,g); },
    bench:function(g){ box(2,0.1,0.6,0x7a5432,0,0.45,0,g); box(2,0.5,0.1,0x7a5432,0,0.75,-0.28,g); [-0.8,0.8].forEach(function(x){ box(0.1,0.45,0.5,0x333333,x,0.22,0,g); }); },
    planter:function(g){ cyl(0.45,0.32,0.7,0xb0603c,0,0.35,0,g); add(new THREE.SphereGeometry(0.5,12,10),flat(0x3f7d38),0,1.05,0,g); },
    table:function(g){ box(1.8,0.1,1,0x8a6238,0,0.82,0,g); [-0.8,0.8].forEach(function(x){ [-0.4,0.4].forEach(function(z){ box(0.1,0.8,0.1,0x5c3f22,x,0.4,z,g); }); });
      cyl(0.08,0.08,0.32,0x2f5a34,0.3,1.03,0,g); cyl(0.18,0.14,0.08,0xe4e0d2,-0.4,0.91,0.1,g); },
    couch:function(g){ box(2.2,0.45,0.9,0x7a2f3a,0,0.25,0,g); box(2.2,0.55,0.25,0x6a2832,0,0.7,-0.32,g); [-1,1].forEach(function(x){ box(0.22,0.35,0.9,0x6a2832,x,0.62,0,g); }); },
    shelf:function(g){ box(2,2.1,0.5,0x5c3f22,0,1.05,0,g); [0.5,1.05,1.6].forEach(function(y){
      for (var i=0;i<7;i++) box(0.18,0.34,0.12,[0x8c3a2e,0x2f5575,0x3f6b4a,0xc9a53c][(i+Math.round(y*2))%4],-0.75+i*0.25,y,0.24,g); }); },
    graves:function(g){ [-0.65,0,0.65].forEach(function(x){ box(0.42,0.8,0.16,0x9a948a,x,0.4,0,g); var t=cyl(0.21,0.21,0.16,0x9a948a,x,0.8,0,g); t.rotation.x=Math.PI/2; box(0.5,0.1,0.34,0x6d675e,x,0.05,0.1,g); }); },
    statue:function(g){ box(1.2,0.9,1.2,0x9a948a,0,0.45,0,g); cyl(0.22,0.36,1.2,0xc7c2b8,0,1.5,0,g); add(new THREE.SphereGeometry(0.22,12,10),flat(0xc7c2b8),0,2.3,0,g); box(1,0.14,0.16,0xc7c2b8,0,1.8,0,g); },
    well:function(g){ cyl(0.9,0.95,1,0x9a948a,0,0.5,0,g); cyl(0.68,0.68,0.06,0x10181c,0,1.01,0,g); [-0.8,0.8].forEach(function(x){ box(0.1,1.6,0.1,0x5c3f22,x,1.6,0,g); }); box(2,0.14,0.8,0x9c4a32,0,2.45,0,g); },
    winecasks:function(g){ [[-0.6,0.5],[0.6,0.5],[0,1.15]].forEach(function(p){ var c=cyl(0.5,0.5,1.1,0x6e3f22,0,p[1],p[0],g); c.rotation.z=Math.PI/2; });
      box(1.2,0.1,2.4,0x3a2816,0,0.05,0,g); }
  };
  function wheels(g,z){ [-1,1].forEach(function(x){ [-z,z].forEach(function(dz){
    var w=cyl(0.42,0.42,0.3,0x141414,x,0.42,dz,g); w.rotation.z=Math.PI/2; }); }); }

  PROPS.forEach(function(p){
    var kind=p[0], x=cellX(p[1]), z=cellZ(p[2]);
    var g=new THREE.Group(); g.position.set(x,0,z); group.add(g);
    if (kind==="car"){ var turned=new THREE.Group(); turned.rotation.y=-Math.PI/2; g.add(turned); if (!fitModel("car",turned,4,1.6,2)) BUILD.car(g); }
    else if (!addModel("v"+kind,g)) BUILD[kind](g);
    else if (kind==="planter") add(crown(16,0.55,0.55,0.72,R),boughs,0,0.95,0,g);
    PROP_BOXES[kind].forEach(function(b){
      collide(x+b[0],z+b[1],b[2],b[3],b[4],b[5]);
      if (b[4]<=1.7&&b[2]>0.3&&b[3]>0.3) platforms.push({x:x+b[0],z:z+b[1],hw:b[2]/2,hd:b[3]/2,y:b[4]});
    });
  });

  /* weeds where the walls meet the street */
  for (var we=0;we<260;we++){
    var wc=Math.floor(R()*SIZE), wr=Math.floor(R()*SIZE), sd=[[1,0],[-1,0],[0,1],[0,-1]][Math.floor(R()*4)];
    if (!isOpen(wc,wr)||isOpen(wc+sd[0],wr+sd[1])) continue;
    var al=(R()-0.5)*CELL, wm=add(tuft(0.28+R()*0.3,R),weeds,cellX(wc)+sd[0]*(CELL/2-0.1)+(sd[0]?0:al),-0.02,cellZ(wr)+sd[1]*(CELL/2-0.1)+(sd[1]?0:al)); wm.castShadow=false;
  }

  /* arches over the chokepoints: [col,row,cells wide,runs east-west] */
  theme.arches.forEach(function(a){
    var x=cellX(a[0]), z=cellZ(a[1]), w=a[3]?a[2]*CELL:1.2, d=a[3]?1.2:a[2]*CELL;
    box(w,1.1,d,theme.trim,x,3.9,z); box(w+0.2,0.2,d+0.2,theme.roof,x,4.55,z);
  });

  /* washing lines over the lanes */
  var linen=[0xd6d0c0,0x5b7488,0x9a5146].map(function(c){ return new THREE.MeshStandardMaterial({color:c,roughness:0.95,side:THREE.DoubleSide}); });
  theme.lines.forEach(function(l,k){
    var x=cellX(l[0]), z=cellZ(l[1]), along=k===1||k===2;
    box(along?0.03:l[2]*CELL,0.03,along?l[2]*CELL:0.03,0x222222,x,4.7,z);
    [-2,0,2].forEach(function(o,i){
      var cloth=new THREE.PlaneGeometry(0.95,1.0,10,8), cp=cloth.attributes.position;
      for (var c=0;c<cp.count;c++){ var cx0=cp.getX(c), low=0.5-cp.getY(c); cp.setZ(c,Math.sin(cx0*11+k*2+i)*0.05*(0.35+low)+low*low*0.10); cp.setX(c,cx0*(1-low*0.06)); }
      cloth.computeVertexNormals(); if (along) cloth.rotateY(Math.PI/2);
      add(cloth,linen[i],x+(along?0:o),4.2,z+(along?o:0));
    });
  });

  /* bell tower behind the church lane */
  if (theme.tower){
    var tx=cellX(theme.tower[0]), tz=cellZ(theme.tower[1]);
    box(4,13,4,0xd2b283,tx,6.5,tz); box(4.6,0.4,4.6,0x9c4a32,tx,13.2,tz);
    box(2.6,2,4.1,0x2a2420,tx,10.8,tz); box(4.1,2,2.6,0x2a2420,tx,10.8,tz);
    cyl(0.5,0.8,0.9,0xb08a3a,tx,10.6,tz);
    add(new THREE.ConeGeometry(3,3,4),flat(0x9c4a32),tx,14.9,tz).rotation.y=Math.PI/4;
  }

  /* bomb sites: painted outline and letters */
  ["A","B"].forEach(function(name){
    var s=SITES[name], x0=cellX(s[0])-CELL/2, x1=cellX(s[2])+CELL/2, z0=cellZ(s[1])-CELL/2, z1=cellZ(s[3])+CELL/2;
    var cx=(x0+x1)/2, cz=(z0+z1)/2;
    [[cx,z0,x1-x0,0.18],[cx,z1,x1-x0,0.18],[x0,cz,0.18,z1-z0],[x1,cz,0.18,z1-z0]].forEach(function(e){
      box(e[2],0.03,e[3],0xd8462c,e[0],0.02,e[1],marks,0.6);
    });
    var tex=canvasTex(128,128,function(g){
      g.clearRect(0,0,128,128); g.fillStyle="#e2492c"; g.font="900 104px Arial, sans-serif";
      g.textAlign="center"; g.textBaseline="middle"; g.fillText(name,64,70);
    });
    var letter=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true}));
    letter.position.set(cx,5,cz); letter.scale.setScalar(2.6); marks.add(letter);
    var glow=glowSprite("rgba(255,110,60,.8)",2,0.35); glow.position.set(cx,0.4,cz); marks.add(glow);
  });

  mergeStatic(group);
  mergeStatic(marks); group.add(marks);
  group.visible=false; scene.add(group);
  standOn(obstacles,platforms);
  built[key]={group:group,marks:marks,obstacles:obstacles,platforms:platforms,ramps:ramps};
  return built[key];
}
