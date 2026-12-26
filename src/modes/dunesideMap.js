/* Builds Duneside's meshes from dunesideLayout: hills, tunnels, the bridge and the doors.
   Made once; collision comes ready from the layout. */
import * as THREE from "three";
import { canvasTex, glowSprite } from "../render/textures.js";
import { scene } from "../render/renderer.js";
import { mergeStatic } from "./infernoMap.js";
import * as L from "./dunesideLayout";
import { duneSkin } from "./duneSkin.js";
import { copySurface, foliage, surface } from "../render/surfaces.js";
import { addModel, fitModel } from "../render/models.js";
import { palmHead, tuft } from "./plants.js";

var built=null;
var TILE=3.2;

/* A flat four-cornered face. Corners run anticlockwise seen from the front. */
function quad(c,uv){
  var g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(c.flat(),3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv.flat(),2));
  g.setIndex([0,1,2,0,2,3]);
  g.computeVertexNormals();
  return g;
}
/* The top of a hill: heights at its low and high edge along one axis. */
function hill(r){
  var ax=r.axis==="x", y=function(x,z){ return (ax?x===r.x1:z===r.z1)?r.y1:r.y0; };
  var c=[[r.x0,r.z1],[r.x1,r.z1],[r.x1,r.z0],[r.x0,r.z0]];
  return quad(c.map(function(p){ return [p[0],y(p[0],p[1]),p[1]]; }),
    c.map(function(p){ return [p[0]/4,-p[1]/4]; }));
}
/* box with its texture in metres; tile 0 = one picture per face */
function block(w,h,d,tile){
  var g=new THREE.BoxGeometry(w,h,d);
  if (!tile) return g;
  var uv=g.attributes.uv, faces=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
  for (var i=0;i<uv.count;i++){
    var f=faces[Math.floor(i/4)];
    uv.setXY(i,uv.getX(i)*f[0]/tile,uv.getY(i)*f[1]/tile);
  }
  return g;
}

export function buildDuneside(){
  if (built) return built;
  var skin=duneSkin(), px=L.px, up=L.up, roof=up(L.ROOF);
  var group=new THREE.Group(), marks=new THREE.Group(), flats={};
  function flat(color,glow){
    var k=color+"_"+(glow||0);
    return flats[k]||(flats[k]=new THREE.MeshStandardMaterial({color:color,roughness:0.85,emissive:color,emissiveIntensity:glow||0}));
  }
  function add(geo,mat,x,y,z,parent,shadow){
    var m=new THREE.Mesh(geo,mat); m.position.set(x,y,z);
    m.castShadow=shadow!==false; m.receiveShadow=true; (parent||group).add(m); return m;
  }
  function box(w,h,d,color,x,y,z,parent,glow){ return add(block(w,h,d,0),flat(color,glow),x,y,z,parent); }
  function area(a){ return {x:px((a[0]+a[2])/2),z:px((a[1]+a[3])/2),w:(a[2]-a[0])*L.CELL,d:(a[3]-a[1])*L.CELL}; }
  var PAVING={sand:skin.sand,cobble:skin.cobble,dark:skin.darkFloor};

  /* ---- ground ---- */
  L.FLATS.forEach(function(f){
    var a=area(f[0]), h=up(f[1]);
    if (h>0.01) add(block(a.w,h,a.d,TILE),f[2]==="dark"?skin.dark:skin.low,a.x,h/2-0.03,a.z,null,false);
    var x0=a.x-a.w/2, z0=a.z-a.d/2;
    add(hill({axis:"x",x0:x0,x1:x0+a.w,z0:z0,z1:z0+a.d,y0:h,y1:h}),PAVING[f[2]],0,0,0,null,false);
  });
  L.SLOPES.forEach(function(s){
    var a=area(s[0]), ax=s[1]==="x", y0=up(s[2]), y1=up(s[3]);
    var x0=a.x-a.w/2, z0=a.z-a.d/2, x1=x0+a.w, z1=z0+a.d;
    if (s[4]==="stairs"){
      var n=Math.ceil(Math.abs(s[3]-s[2])/9), run=(ax?a.w:a.d)/n;
      for (var i=0;i<n;i++){
        var top=y0+(y1-y0)*(i+0.5)/n;
        add(block(ax?run:a.w,top,ax?a.d:run,TILE),skin.low,ax?x0+run*(i+0.5):a.x,top/2,ax?a.z:z0+run*(i+0.5),null,false);
      }
      return;
    }
    add(hill({axis:s[1],x0:x0,x1:x1,z0:z0,z1:z1,y0:y0,y1:y1}),PAVING[s[4]],0,0,0,null,false);
    /* its four sides */
    var h=function(x,z){ return (ax?x===x1:z===z1)?y1:y0; };
    [[x0,z1,x1,z1],[x1,z1,x1,z0],[x1,z0,x0,z0],[x0,z0,x0,z1]].forEach(function(e){
      var len=Math.hypot(e[2]-e[0],e[3]-e[1])/TILE, ha=h(e[0],e[1]), hb=h(e[2],e[3]);
      if (ha<0.02&&hb<0.02) return;
      add(quad([[e[0],0,e[1]],[e[2],0,e[3]],[e[2],hb,e[3]],[e[0],ha,e[1]]],
        [[0,0],[len,0],[len,hb/TILE],[0,ha/TILE]]),skin.low,0,0,0,null,false);
    });
  });
  L.fanSteps().forEach(function(b){
    add(block(b.hw*2,b.h,b.hd*2,TILE),skin.dark,b.x,b.h/2,b.z,null,false).rotation.y=b.yaw;
  });

  /* ---- buildings: one wall per edge of the plan, then the roofs ---- */
  var paints={}, band=function(x,y){ return x>690?0x5f8079:(y<300?0x7c8a78:0xb8894a); };   /* long, CT, mid */
  L.walls().forEach(function(w){
    var tunnel=L.inTunnel(w.mx-w.nx*3,w.my-w.nz*3);
    var warm=w.mx<340||w.my>700;                    /* mud brick round B and the T side */
    var set=warm?skin.brick:skin.pale;
    var mat=tunnel?skin.dark:set[Math.floor(w.mx/90+w.my/130)%set.length];
    /* b is the left end as you face the wall */
    var a=[w.x0,w.z0], b=[w.x1,w.z1];
    if ((b[0]-a[0])*w.nz-(b[1]-a[1])*w.nx<0){ var t=a; a=b; b=t; }
    var len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    var face=function(y0,y1,z0,z1,out,m,tile){
      var ox=-w.nx*out, oz=-w.nz*out;
      return add(quad([[b[0]+ox,y0,b[1]+oz],[a[0]+ox,z0,a[1]+oz],[a[0]+ox,z1,a[1]+oz],[b[0]+ox,y1,b[1]+oz]],
        [[0,y0/tile],[len/tile,z0/tile],[len/tile,z1/tile],[0,y1/tile]]),m,0,0,0,null,false);
    };
    face(0,w.top,0,w.top,0,mat,TILE);
    if (w.top>roof) add(block(len,w.top-roof,0.3,TILE),skin.brick[1],(a[0]+b[0])/2+w.nx*0.2,(w.top+roof)/2,(a[1]+b[1])/2+w.nz*0.2)
      .rotation.y=Math.atan2(a[1]-b[1],b[0]-a[0]);
    if (tunnel) return;
    face(w.top-0.35,w.top,w.top-0.35,w.top,0.05,skin.trim,TILE);
    if (warm||len<2) return;
    /* a painted band that follows the ground */
    var n=Math.ceil(len/1.5), color=band(w.mx,w.my), paint=paints[color]||(paints[color]=skin.paint(color));
    for (var k=0;k<n;k++){
      var at=function(f){ return [b[0]+(a[0]-b[0])*f,b[1]+(a[1]-b[1])*f]; };
      var p=at(k/n), q=at((k+1)/n);
      var hp=L.floorAt(p[0]-w.nx*0.3,p[1]-w.nz*0.3), hq=L.floorAt(q[0]-w.nx*0.3,q[1]-w.nz*0.3);
      if (Math.abs(hp-hq)>1.2) continue;
      var ox=-w.nx*0.02, oz=-w.nz*0.02;
      add(quad([[p[0]+ox,hp,p[1]+oz],[q[0]+ox,hq,q[1]+oz],[q[0]+ox,hq+1.3,q[1]+oz],[p[0]+ox,hp+1.3,p[1]+oz]],
        [[0,0],[1,0],[1,1],[0,1]]),paint,0,0,0,null,false);
    }
  });
  function shape(points,Kind){
    return new Kind(points.map(function(p){ return new THREE.Vector2(px(p[0]),px(p[1])); }));
  }
  var rim=shape([[-160,-160],[1184,-160],[1184,1184],[-160,1184]],THREE.Shape);
  rim.holes.push(shape(L.OUTER,THREE.Path));
  var caps=copySurface(skin.sand); caps.side=THREE.DoubleSide; caps.shadowSide=THREE.DoubleSide;
  [rim].concat(L.BLOCKS.map(function(b){ return shape(b,THREE.Shape); })).forEach(function(s){
    var g=new THREE.ShapeGeometry(s), uv=g.attributes.uv;
    for (var i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)/4,uv.getY(i)/4);
    g.rotateX(Math.PI/2);
    for (var j=0,nn=g.attributes.normal;j<nn.count;j++) nn.setXYZ(j,0,1,0);
    var idx=g.index.array;                          /* turn it face up */
    for (var k=0;k<idx.length;k+=3){ var t=idx[k]; idx[k]=idx[k+1]; idx[k+1]=t; }
    add(g,caps,0,roof,0);
  });
  L.SKYLINE.forEach(function(s,i){
    var a=area(s[0]), h=s[1], warm=s[0][0]<340||s[0][1]>700, set=warm?skin.brick:skin.pale;
    add(block(a.w,h,a.d,TILE),set[i%set.length],a.x,roof+h/2,a.z);
    add(block(a.w+0.4,0.25,a.d+0.4,0),skin.trim,a.x,roof+h+0.1,a.z);
    /* windows on the long sides */
    var alongX=a.w>=a.d, long=Math.max(a.w,a.d), count=Math.max(1,Math.floor(long/3));
    for (var k=0;k<count;k++) [-1,1].forEach(function(side){
      var o=(k+0.5)*long/count-long/2, off=side*((alongX?a.d:a.w)/2+0.02);
      var hole=new THREE.Group(); hole.position.set(a.x+(alongX?o:off),0,a.z+(alongX?off:o)); hole.rotation.y=alongX?(side>0?0:Math.PI):side*Math.PI/2; group.add(hole);
      if (addModel(k%2?"vshutterb":"vshutterc",hole,0.85,roof+h*0.55)) return hole.traverse(function(q){ q.castShadow=false; });
      box(alongX?0.9:0.08,1.2,alongX?0.08:0.9,0x3a3028,a.x+(alongX?o:off),roof+h*0.55,a.z+(alongX?off:o));
    });
  });

  /* ---- bridge, tunnel roofs, lintels, parapets ---- */
  var LOOK={low:skin.low,trim:skin.trim,dark:skin.dark,wall:skin.pale[1]};
  L.SLABS.forEach(function(s){
    var a=area(s[0]), y0=Math.max(0,up(s[2])), h=up(s[1])-y0;
    var mat=s[3]==="wall"&&s[0][0]<340?skin.brick[0]:LOOK[s[3]];
    add(block(a.w,h,a.d,s[3]==="trim"?0:TILE),mat,a.x,y0+h/2-0.004,a.z);
  });

  /* ---- cover ---- */
  var BUILD={
    crate:function(g,w,h,d){ add(block(w,h,d,0),skin.crate,0,h/2,0,g); },
    blue:function(g,w,h,d){ box(w,h,d,0x2f7f86,0,h/2,0,g); box(w+0.06,0.1,d+0.06,0x86b3ae,0,h-0.05,0,g); box(w+0.05,0.1,d+0.05,0x24585e,0,h*0.45,0,g); },
    barrel:function(g,w,h){
      add(new THREE.CylinderGeometry(w/2,w/2,h,12),flat(0x5a7f8c),0,h/2,0,g);
      [0.3,0.7].forEach(function(k){ add(new THREE.CylinderGeometry(w/2+0.03,w/2+0.03,0.06,12),flat(0x3b4d54),0,h*k,0,g); });
    },
    door:function(g,w,h,d){                        /* planks, two cross bars, and iron hinges at the wall end */
      add(block(w,h,d,0),skin.door,0,h/2,0,g);
      [0.2,0.8].forEach(function(k){ box(w*0.96,0.2,d+0.08,0x4a3520,0,h*k,0,g); box(0.5,0.09,d+0.14,0x2b2926,-w/2+0.25,h*k,0,g); });
      box(0.16,h,d+0.12,0x3a2a1a,-w/2+0.08,h/2,0,g);
    },
    car:function(g,w,h,d){
      box(w,h*0.42,d,0xc9c3b2,0,h*0.42,0,g); box(w*0.86,h*0.4,d*0.5,0xb8b2a2,0,h*0.8,-d*0.04,g);
      box(w*0.88,h*0.26,d*0.44,0x27343a,0,h*0.79,-d*0.04,g); wheels(g,w,d,h*0.24);
    },
    truck:function(g,w,h,d){
      box(w,h*0.62,d*0.68,0x7d8a5a,0,h*0.66,-d*0.16,g); box(w*0.94,h*0.55,d*0.28,0x66733f,0,h*0.48,d*0.35,g);
      box(w*0.96,h*0.2,d*0.12,0x27343a,0,h*0.62,d*0.43,g); box(w*0.9,h*0.14,d,0x2c2a26,0,h*0.26,0,g); wheels(g,w,d,h*0.19);
    }
  };
  function wheels(g,w,d,r){
    [-1,1].forEach(function(x){ [-1,1].forEach(function(z){
      add(new THREE.CylinderGeometry(r,r,0.24,12),flat(0x1c1a18),x*(w/2-0.1),r,z*d*0.32,g).rotation.z=Math.PI/2;
    }); });
  }
  function model(kind,g,w,h,d){
    if (kind==="crate") return fitModel(h>1.6?"vbigcrate":"vcrate",g,w,h,d);
    if (kind==="blue") return fitModel("vbigcrate",g,w,h,d,0,0x7fd0dc);
    if (kind==="barrel") return fitModel("barrelblue",g,w,h,d);
    if (kind==="truck") return fitModel("vtruck",g,w,h,d);
    if (kind!=="car") return false;
    var side=new THREE.Group(); side.rotation.y=-Math.PI/2; g.add(side);           /* this one was made facing sideways */
    return fitModel("car",side,d,h,w,0,0xe6d8bc);
  }
  L.COVER.forEach(function(c){
    var g=new THREE.Group(), y=up(c[6]);
    g.position.set(px(c[1]),y,px(c[2])); g.rotation.y=-c[5]*Math.PI/180; group.add(g);
    if (!model(c[0],g,c[3]*L.CELL,up(c[7])-y,c[4]*L.CELL)) BUILD[c[0]](g,c[3]*L.CELL,up(c[7])-y,c[4]*L.CELL);
  });

  /* ---- dressing ---- */
  var seed=5, fronds=foliage("palm"), dry=foliage("grass",{color:0xd8c48c}), husk=surface("bark",0xe6d2b4,{round:true,size:1});
  function R(){ seed=(seed*16807)%2147483647; return seed/2147483647; }
  [[520,850,0],[600,310,0],[705,270,0],[760,440,0],[985,300,0],[935,70,0],[770,70,0],[350,130,0],[40,420,0],[430,860,0],[40,640,0],[850,740,0]].forEach(function(p,i){
    var x=px(p[0]), z=px(p[1]), h=4.6+(i%3)*0.8;
    var lean=(R()-0.5)*0.9, turn=R()*6.28, trunk=new THREE.CylinderGeometry(0.15,0.25,h,12,14), p0=trunk.attributes.position;
    for (var k=0;k<p0.count;k++){                          /* leaning, with the rings of old fronds */
      var t=p0.getY(k)/h+0.5, ring=1+((t*18)%1)*0.16; p0.setX(k,p0.getX(k)*ring+Math.cos(turn)*lean*t*t); p0.setZ(k,p0.getZ(k)*ring+Math.sin(turn)*lean*t*t);
    }
    trunk.computeVertexNormals(); add(trunk,husk,x,roof+h/2,z);
    add(palmHead(15,2.9,R),fronds,x+Math.cos(turn)*lean,roof+h-0.05,z+Math.sin(turn)*lean);
  });
  /* dry grass along the foot of the walls */
  L.walls().forEach(function(w){
    if (L.inTunnel(w.mx-w.nx*3,w.my-w.nz*3)) return;
    var len=Math.hypot(w.x1-w.x0,w.z1-w.z0);
    for (var k=0;k<len/3.2;k++){
      if (R()<0.45) continue;
      var f=R(), gx=w.x0+(w.x1-w.x0)*f-w.nx*0.16, gz=w.z0+(w.z1-w.z0)*f-w.nz*0.16;
      add(tuft(0.25+R()*0.35,R),dry,gx,L.floorAt(gx-w.nx*0.2,gz-w.nz*0.2)-0.03,gz,null,false);
    }
  });
  /* a minaret over CT, to steer by */
  add(new THREE.CylinderGeometry(1.1,1.3,9,12),skin.pale[0],px(410),roof+4.5,px(20));
  add(new THREE.CylinderGeometry(1.7,1.7,0.4,12),skin.trim,px(410),roof+8,px(20));
  add(new THREE.SphereGeometry(1.15,14,10),flat(0x4f8f86),px(410),roof+9.3,px(20));
  /* lamps in the tunnels */
  [[112,375,120],[80,470,190],[232,452,190],[184,540,130],[316,470,60],[345,386,40],[420,434,40]].forEach(function(l){
    var x=px(l[0]), y=up(l[2]), z=px(l[1]);
    box(0.25,0.32,0.25,0xffd79a,x,y,z,null,1.3);
    var s=glowSprite("rgba(255,190,110,.9)",2.4,0.45); s.position.set(x,y,z); group.add(s);
  });
  /* bomb sites: outline and letter, only shown in defusal */
  ["A","B"].forEach(function(name){
    var a=area(L.SITES[name]), y=L.floorAt(a.x,name==="A"?px(150):a.z)+0.02;
    [[a.x,a.z-a.d/2,a.w,0.18],[a.x,a.z+a.d/2,a.w,0.18],[a.x-a.w/2,a.z,0.18,a.d],[a.x+a.w/2,a.z,0.18,a.d]].forEach(function(e){
      box(e[2],0.03,e[3],0xd8462c,e[0],y,e[1],marks,0.6);
    });
    var tex=canvasTex(128,128,function(g){
      g.clearRect(0,0,128,128); g.fillStyle="#e2492c"; g.font="900 104px Arial, sans-serif";
      g.textAlign="center"; g.textBaseline="middle"; g.fillText(name,64,70);
    });
    var letter=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true}));
    letter.position.set(a.x,y+5,a.z); letter.scale.setScalar(2.6); marks.add(letter);
  });

  mergeStatic(group);
  mergeStatic(marks); group.add(marks);
  group.visible=false; scene.add(group);
  var solid=L.solids();
  built={group:group,marks:marks,obstacles:solid.obstacles,platforms:solid.platforms,ramps:solid.ramps};
  return built;
}
