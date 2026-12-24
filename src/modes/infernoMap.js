/* Builds the Cinder Village meshes and collision from infernoLayout. Made once. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { canvasTex, glowSprite } from "../render/textures.js";
import { scene } from "../render/renderer.js";
import * as inferno from "./infernoLayout";
import * as sandgate from "./sandgateLayout";
import * as duneside from "./dunesideLayout";
import { retroSkin } from "./retroSkin.js";

/* The town builder is shared; each map brings its floor plan and its dressing. */
var VILLAGE={
  plaster:["#d9a868","#c9805a","#dcc59a","#b98d6a","#cfae7c"], roof:0x9c4a32, roofTop:0xab5338,
  cobble:10, trim:0xc7a57c,
  arches:[[22,14,3,true],[9,16,3,true],[13,10,4,true],[8,20.5,4,false],[24,4.9,3,false],[24,29,3,false],[31,16,3,true]],
  lines:[[9,14,3],[15,20,3],[18,30,3],[31,18,3]], tower:[24,1]
};
var DESERT={
  plaster:["#e0c48e","#cfa86f","#e9dcbd","#c99f72","#d8bd8a"], roof:0xb59469, roofTop:0xc7a878,
  cobble:30, trim:0xd8bc8c,
  arches:[[4,14,1,true],[18.5,12,2,true],[18,30,1,true],[13,16,2,false],[34,15,3,true],[12,8,5,false],[29.5,21,5,false]],
  lines:[[7,17,3],[34,17,3],[24,28,3]], tower:[14,2]
};
/* arches sit over the mid doors and both pairs of long doors */
var DUNE=Object.assign({},DESERT,{ retro:true, shutters:false, lines:[], tower:null,
  arches:[[28.9,22.5,3,true],[43.7,34.7,4,true],[43.7,41.4,4,true]] });
var built={};

function speckle(g,w,h,base,dots,n){
  g.fillStyle=base; g.fillRect(0,0,w,h);
  for (var i=0;i<n;i++){
    g.fillStyle=dots[i%dots.length];
    g.fillRect(Math.random()*w,Math.random()*h,1+Math.random()*3,1+Math.random()*3);
  }
}
var cache={};
function flat(color,glow){
  var k=color+"_"+(glow||0);
  if (!cache[k]) cache[k]=new THREE.MeshStandardMaterial({color:color,roughness:0.85,
    emissive:color,emissiveIntensity:glow||0});
  return cache[k];
}

/* Thousands of little boxes would mean thousands of draw calls: one mesh per material. */
function mergeStatic(group){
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
    var m=new THREE.Mesh(mergeGeometries(bin.geos),bin.mat);
    m.castShadow=bin.cast; m.receiveShadow=true; group.add(m);
  });
}

export function buildInferno(){ return buildTown("village",inferno,VILLAGE); }
export function buildSandgate(){ return buildTown("sandgate",sandgate,DESERT); }
export function buildDuneside(){ return buildTown("duneside",duneside,DUNE); }

function buildTown(key,L,theme){
  if (built[key]) return built[key];
  var CELL=L.CELL, PROPS=L.PROPS, PROP_SIZE=L.PROP_SIZE, SITES=L.SITES, SIZE=L.SIZE,
    cellX=L.cellX, cellZ=L.cellZ, isOpen=L.isOpen, wallRects=L.wallRects;
  var marks=new THREE.Group();   /* bomb site paint, hidden outside defusal */
  var group=new THREE.Group(), obstacles=[], platforms=[], ramps=[];
  var cobble=new THREE.MeshStandardMaterial({roughness:0.95,map:canvasTex(512,512,function(g,w,h){
    g.fillStyle="#6f665c"; g.fillRect(0,0,w,h);
    for (var y=0;y<h;y+=32) for (var x=(y/32%2)*20;x<w;x+=40){
      var l=38+Math.random()*16+(theme.cobble-10);
      g.fillStyle="hsl(30,10%,"+l+"%)"; g.fillRect(x+2,y+2,36,28);
    }
  },26,26)});
  /* plaster in several village colours */
  var plaster=theme.plaster.map(function(base){
    return new THREE.MeshStandardMaterial({roughness:0.95,map:canvasTex(256,256,function(g,w,h){
      speckle(g,w,h,base,["rgba(90,60,35,.16)","rgba(255,235,200,.18)"],2600);
      g.fillStyle="rgba(120,85,60,.55)"; g.fillRect(0,h-22,w,22);
    })});
  });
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

  var skin=theme.retro?retroSkin(SIZE*CELL):null;
  /* textured block for the retro skin */
  function stone(w,h,d,mat,x,y,z,tile){ return add(skin.geo(w,h,d,tile===undefined?3.2:tile),mat,x,y,z); }

  var ground=add(new THREE.PlaneGeometry(SIZE*CELL,SIZE*CELL),skin?skin.sand:cobble,0,0,0);
  ground.rotation.x=-Math.PI/2; ground.castShadow=false;

  /* buildings with tiled roofs */
  wallRects().forEach(function(r,i){
    var w=r[2]*CELL, d=r[3]*CELL;
    var x=(r[0]-SIZE/2)*CELL+w/2, z=(r[1]-SIZE/2)*CELL+d/2;
    var h=5.2+((i*7)%5)*0.55;
    collide(x,z,w,d,h);
    if (skin){
      stone(w,h,d,skin.walls[i%skin.walls.length],x,h/2,z);
      add(skin.geo(w+0.3,0.3,d+0.3),skin.trim,x,h+0.12,z);
      return;
    }
    add(boxGeo(w,h,d),plaster[i%plaster.length],x,h/2,z);
    box(w+0.45,0.22,d+0.45,theme.roof,x,h+0.11,z);
    if (w>2.5&&d>2.5) box(w*0.62,0.55,d*0.62,theme.roofTop,x,h+0.45,z);
    if (i%4===0) box(0.6,1.2,0.6,0x8a5a44,x+w*0.2,h+0.8,z-d*0.2);
  });

  /* shutters, doors and lanterns on the walls that face a street */
  var SHUTTERS=[0x3f6b4a,0x7a3b2c,0x2f5575,0x6b5a2e];
  var n=0;
  for (var row=0;row<SIZE;row++) for (var col=0;col<SIZE;col++){
    if (isOpen(col,row)) continue;
    [[1,0],[-1,0],[0,1],[0,-1]].forEach(function(side){
      if (!isOpen(col+side[0],row+side[1])) return;
      n++;
      if (theme.shutters===false||n%3===2) return;
      var face=new THREE.Group();
      face.position.set(cellX(col)+side[0]*(CELL/2+0.04),0,cellZ(row)+side[1]*(CELL/2+0.04));
      face.rotation.y=Math.atan2(side[0],side[1]); group.add(face);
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
    var kind=p[0], s=PROP_SIZE[kind], x=cellX(p[1]), z=cellZ(p[2]);
    var g=new THREE.Group(); g.position.set(x,0,z); group.add(g);
    BUILD[kind](g);
    collide(x,z,s[0],s[1],s[2]);
    if (s[2]<=1.2) platforms.push({x:x,z:z,hw:s[0]/2+0.1,hd:s[1]/2+0.1,y:s[2]});
  });

  if (L.THIN) sculpt();

  /* arches over the chokepoints: [col,row,cells wide,runs east-west] */
  theme.arches.forEach(function(a){
    var x=cellX(a[0]), z=cellZ(a[1]), w=a[3]?a[2]*CELL:1.2, d=a[3]?1.2:a[2]*CELL;
    box(w,1.1,d,theme.trim,x,3.9,z); box(w+0.2,0.2,d+0.2,theme.roof,x,4.55,z);
  });

  /* washing lines over the lanes */
  theme.lines.forEach(function(l,k){
    var x=cellX(l[0]), z=cellZ(l[1]), along=k===1||k===2;
    box(along?0.03:l[2]*CELL,0.03,along?l[2]*CELL:0.03,0x222222,x,4.7,z);
    [-2,0,2].forEach(function(o,i){
      box(along?0.04:0.9,0.9,along?0.9:0.04,[0xe8e4da,0x3f6fa8,0xb5372c][i],x+(along?0:o),4.2,z+(along?o:0));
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
    var lift=L.RAISED&&name==="A"?L.HEIGHT:0;
    [[cx,z0,x1-x0,0.18],[cx,z1,x1-x0,0.18],[x0,cz,0.18,z1-z0],[x1,cz,0.18,z1-z0]].forEach(function(e){
      box(e[2],0.03,e[3],0xd8462c,e[0],lift+0.02,e[1],marks,0.6);
    });
    var tex=canvasTex(128,128,function(g){
      g.clearRect(0,0,128,128); g.fillStyle="#e2492c"; g.font="900 104px Arial, sans-serif";
      g.textAlign="center"; g.textBaseline="middle"; g.fillText(name,64,70);
    });
    var letter=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true}));
    letter.position.set(cx,lift+5,cz); letter.scale.setScalar(2.6); marks.add(letter);
    var glow=glowSprite("rgba(255,110,60,.8)",2,0.35); glow.position.set(cx,lift+0.4,cz); marks.add(glow);
  });

  /* traced maps: free-standing walls, cover, the raised site and its ramps */
  function sculpt(){
    var H=L.HEIGHT;
    var edge=function(v){ return (v-SIZE/2)*CELL; };
    var span=function(c){ return {x0:edge(c[0]),x1:edge(c[2]+1),z0:edge(c[1]),z1:edge(c[3]+1)}; };
    var raisedAt=function(x,z){ return L.RAISED.some(function(c){ var s=span(c); return x>s.x0&&x<s.x1&&z>s.z0&&z<s.z1; }); };
    L.RAISED.forEach(function(c){
      var s=span(c), w=s.x1-s.x0, d=s.z1-s.z0, x=s.x0+w/2, z=s.z0+d/2;
      (skin?stone(w,H,d,skin.low,x,H/2,z):box(w,H,d,0xc4a574,x,H/2,z)).castShadow=false;   /* flat tops striped with self-shadow */
      collide(x,z,w,d,H);
      platforms.push({x:x,z:z,hw:w/2,hd:d/2,y:H});
    });
    L.RAMPS.forEach(function(r){
      var s=span(r.cells), w=s.x1-s.x0, d=s.z1-s.z0, alongX=r.axis==="x";
      var run=alongX?w:d, len=Math.hypot(run,H), tilt=Math.atan2(r.to-r.from,run);
      var m=add(new THREE.BoxGeometry(alongX?len:w,0.14,alongX?d:len),skin?skin.sand:flat(theme.trim),s.x0+w/2,H/2-0.06,s.z0+d/2);
      if (alongX) m.rotation.z=tilt; else m.rotation.x=-tilt;
      m.castShadow=false;
      ramps.push(alongX?{x0:s.x0,x1:s.x1,z:s.z0+d/2,hd:d/2,y0:r.from,y1:r.to}
        :{axis:"z",x:s.x0+w/2,hw:w/2,z0:s.z0,z1:s.z1,y0:r.from,y1:r.to});
    });
    L.THIN.forEach(function(t){
      var x=L.at((t[0]+t[2])/2), z=L.at((t[1]+t[3])/2);
      var w=Math.max(0.3,(t[2]-t[0])*L.UNIT), d=Math.max(0.3,(t[3]-t[1])*L.UNIT);
      var door=t[4]===3;
      if (skin) stone(w,t[4],d,door?skin.door:skin.low,x,t[4]/2,z,door?0:2.4);
      else box(w,t[4],d,door?0x6e4a28:0xb89668,x,t[4]/2,z);
      collide(x,z,w,d,t[4]);
    });
    L.COVER.forEach(function(c,i){
      var x=L.at(c[0]+c[2]/2), z=L.at(c[1]+c[3]/2), w=c[2]*L.UNIT, d=c[3]*L.UNIT, h=c[4];
      var base=raisedAt(x,z)?H:0;
      if (skin){
        /* a long stretch of cover reads as a row of crates */
        var alongX=w>=d, long=Math.max(w,d), count=Math.max(1,Math.round(long/Math.min(w,d))), each=long/count;
        for (var k=0;k<count;k++){
          var off=(k+0.5)*each-long/2;
          stone(alongX?each-0.02:w,h,alongX?d:each-0.02,skin.crate,x+(alongX?off:0),base+h/2,z+(alongX?0:off),0);
        }
      } else box(w,h,d,i%3?0x8a6238:0x74603f,x,base+h/2,z);
      collide(x,z,w,d,base+h,base);
      if (h<=1.2) platforms.push({x:x,z:z,hw:w/2+0.1,hd:d/2+0.1,y:base+h});
    });
  }

  mergeStatic(group);
  mergeStatic(marks); group.add(marks);
  group.visible=false; scene.add(group);
  built[key]={group:group,marks:marks,obstacles:obstacles,platforms:platforms,ramps:ramps};
  return built[key];
}
