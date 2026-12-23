/* Builds the Dustbowl meshes and collision from dustLayout. Made once, on the first match. */
import * as THREE from "three";
import { canvasTex } from "../render/textures.js";
import { scene } from "../render/renderer.js";
import { CELL, CRATES, PLATFORM, RAMP, SIZE, cellX, cellZ, wallRects } from "./dustLayout";

var built=null;

function speckle(g,w,h,base,dots,n){
  g.fillStyle=base; g.fillRect(0,0,w,h);
  for (var i=0;i<n;i++){
    g.fillStyle=dots[i%dots.length];
    g.fillRect(Math.random()*w,Math.random()*h,1+Math.random()*3,1+Math.random()*3);
  }
}
function textures(){
  var sand=canvasTex(512,512,function(g,w,h){
    speckle(g,w,h,"#b89a68",["rgba(120,95,55,.28)","rgba(230,205,150,.25)","rgba(90,72,48,.18)"],9000);
  },22,22);
  var stone=canvasTex(512,512,function(g,w,h){
    speckle(g,w,h,"#b59363",["rgba(110,82,48,.22)","rgba(232,206,156,.2)"],6000);
    g.strokeStyle="rgba(84,62,36,.55)"; g.lineWidth=4;
    for (var row=0;row<8;row++){
      var y=row*64; g.beginPath(); g.moveTo(0,y); g.lineTo(w,y); g.stroke();
      for (var x=(row%2)*64;x<=w;x+=128){ g.beginPath(); g.moveTo(x,y); g.lineTo(x,y+64); g.stroke(); }
    }
  });
  var wood=canvasTex(256,256,function(g,w,h){
    speckle(g,w,h,"#8a6238",["rgba(60,38,18,.3)","rgba(190,145,90,.2)"],2500);
    g.strokeStyle="#4a3019"; g.lineWidth=16; g.strokeRect(8,8,w-16,h-16);
    g.lineWidth=10; g.beginPath(); g.moveTo(12,12); g.lineTo(w-12,h-12); g.stroke();
  });
  function mat(map){
    return new THREE.MeshStandardMaterial({map:map,roughness:0.95,metalness:0});
  }
  return {sand:mat(sand),stone:mat(stone),wood:mat(wood),
    trim:new THREE.MeshStandardMaterial({color:0xd8c08e,roughness:0.9})};
}

export function buildDust(){
  if (built) return built;
  var group=new THREE.Group(), obstacles=[], platforms=[], ramps=[];
  var mats=textures();

  function block(x,y0,z,w,h,d,mat,collide){
    var geo=new THREE.BoxGeometry(w,h,d), uv=geo.attributes.uv;
    if (mat===mats.stone){   /* courses of the same size on every wall */
      var faces=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
      for (var i=0;i<uv.count;i++){
        var f=faces[Math.floor(i/4)];
        uv.setXY(i,uv.getX(i)*f[0]/5,uv.getY(i)*f[1]/5);
      }
    }
    var m=new THREE.Mesh(geo,mat);
    m.position.set(x,y0+h/2,z); m.castShadow=true; m.receiveShadow=true;
    group.add(m);
    if (collide!==false) obstacles.push({x:x,z:z,hw:w/2,hd:d/2,h:y0+h,y0:y0});
    return m;
  }

  var ground=new THREE.Mesh(new THREE.PlaneGeometry(SIZE*CELL,SIZE*CELL),mats.sand);
  ground.rotation.x=-Math.PI/2; ground.receiveShadow=true; group.add(ground);

  wallRects().forEach(function(r,i){
    var w=r[2]*CELL, d=r[3]*CELL;
    var x=(r[0]-SIZE/2)*CELL+w/2, z=(r[1]-SIZE/2)*CELL+d/2;
    var h=5+((i*7)%4)*0.6;          /* rooftops at different heights */
    block(x,0,z,w,h,d,mats.stone);
    block(x,h,z,w+0.3,0.25,d+0.3,mats.trim,false);
  });

  CRATES.forEach(function(c){
    var x=cellX(c[0]), z=cellZ(c[1]), h=c[2], s=h>1.5?2.1:1.6;
    if (h>1.5){ block(x,0,z,s,h,s,mats.wood); }
    else {
      block(x,0,z,s,h,s,mats.wood);
      platforms.push({x:x,z:z,hw:s/2+0.15,hd:s/2+0.15,y:h});
    }
  });

  /* raised A site with its ramp */
  function edge(col){ return (col-SIZE/2)*CELL; }
  var px0=edge(PLATFORM.col0), px1=edge(PLATFORM.col1+1), pz0=edge(PLATFORM.row0), pz1=edge(PLATFORM.row1+1);
  block((px0+px1)/2,0,(pz0+pz1)/2,px1-px0,PLATFORM.height,pz1-pz0,mats.stone);
  platforms.push({x:(px0+px1)/2,z:(pz0+pz1)/2,hw:(px1-px0)/2,hd:(pz1-pz0)/2,y:PLATFORM.height});
  var rx0=edge(RAMP.col0), rx1=edge(RAMP.col1+1), rz0=edge(RAMP.row0), rz1=edge(RAMP.row1+1);
  ramps.push({x0:rx0,x1:rx1,z:(rz0+rz1)/2,hd:(rz1-rz0)/2,y0:0,y1:RAMP.height});
  var rise=RAMP.height, run=rx1-rx0;
  var wedge=new THREE.BoxGeometry(Math.hypot(run,rise),0.12,rz1-rz0);
  var rm=new THREE.Mesh(wedge,mats.trim);
  rm.position.set((rx0+rx1)/2,rise/2-0.05,(rz0+rz1)/2); rm.rotation.z=Math.atan2(rise,run);
  rm.receiveShadow=true; group.add(rm);
  [rz0-0.1,rz1+0.1].forEach(function(z){ block(rx0+run*0.75,0,z,run/2,0.9,0.2,mats.stone); });

  /* arches over the doorways, and the half-open wooden doors at mid */
  [[24,28,3,1,true],[15.5,9,2,1,false],[10,5,1,3,false]].forEach(function(a){
    var alongX=a[0]!==10;
    var x=cellX(a[0]), z=cellZ(a[1]);
    block(x,3.2,z,alongX?a[2]*CELL:1.2,1.3,alongX?1.2:3*CELL,mats.stone);
  });
  block(cellX(15)-0.75,0,cellZ(9),1.0,3.2,0.25,mats.wood);
  block(cellX(16)+0.75,0,cellZ(9),1.0,3.2,0.25,mats.wood);
  [-1,1].forEach(function(s){ block(cellX(24)+s*3.1,0,cellZ(28),1.3,3.2,0.25,mats.wood); });

  function sign(text,x,y,z,ry){
    var t=canvasTex(128,128,function(g){
      g.clearRect(0,0,128,128); g.fillStyle="#a8321f"; g.font="900 104px Arial, sans-serif";
      g.textAlign="center"; g.textBaseline="middle"; g.fillText(text,64,70);
      g.lineWidth=7; g.strokeStyle="#a8321f"; g.beginPath(); g.arc(64,64,58,0,7); g.stroke();
    });
    var m=new THREE.Mesh(new THREE.PlaneGeometry(2.4,2.4),new THREE.MeshBasicMaterial({map:t,transparent:true}));
    m.position.set(x,y,z); m.rotation.y=ry; group.add(m);
  }
  sign("A",cellX(27),3,(1-SIZE/2)*CELL+0.05,0);
  sign("B",(1-SIZE/2)*CELL+0.05,3,cellZ(5),Math.PI/2);

  group.visible=false; scene.add(group);
  built={group:group,obstacles:obstacles,platforms:platforms,ramps:ramps};
  return built;
}
