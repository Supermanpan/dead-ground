/* Match characters: three for the Counter-Terrorists, three for the Terrorists. All our own
   designs, built from code. Each returns the joints the avatar animation already moves. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { canvasTex } from "./textures.js";

/** Everyone against zombies, every Counter-Terrorist in Bomb Defusal, and one of the seven in Free For All. */
export var SOLDIER="soldier";
export var CHARACTERS={
  ct:[{id:"operator",name:"Operator"},{id:"breacher",name:"Breacher"},{id:"marksman",name:"Marksman"}],
  t:[{id:"enforcer",name:"Enforcer"},{id:"mercenary",name:"Mercenary"},{id:"saboteur",name:"Saboteur"}]
};

/* ---- materials ---- */
var mats={};
function mat(color,rough,metal){
  var k=color+"_"+rough+"_"+metal;
  return mats[k]||(mats[k]=new THREE.MeshStandardMaterial({color:color,roughness:rough===undefined?0.85:rough,metalness:metal||0}));
}
/* woven cloth; with more colours it becomes camouflage */
function cloth(key,colors,scale){
  if (mats[key]) return mats[key];
  var t=canvasTex(256,256,function(g,w,h){
    g.fillStyle=colors[0]; g.fillRect(0,0,w,h);
    for (var c=1;c<colors.length;c++) for (var i=0;i<22;i++){
      var x=Math.random()*w, y=Math.random()*h, r=12+Math.random()*24;
      g.fillStyle=colors[c];
      [-w,0,w].forEach(function(ox){ [-h,0,h].forEach(function(oy){
        g.beginPath();
        for (var k=0;k<7;k++){ var a=k/7*6.283, d=r*(0.55+((k*37+i*13)%10)/14); g.lineTo(x+ox+Math.cos(a)*d*1.5,y+oy+Math.sin(a)*d*0.75); }
        g.fill();
      }); });
    }
    for (var n=0;n<w;n+=2){ g.fillStyle=n%4?"rgba(0,0,0,.07)":"rgba(255,255,255,.05)"; g.fillRect(n,0,1,h); g.fillRect(0,n,w,1); }
  },scale||2,scale||2);
  return mats[key]=new THREE.MeshStandardMaterial({map:t,roughness:0.95});
}

export function buildCharacter(id){
  var root=new THREE.Group(), hips=new THREE.Group(); hips.position.y=0.98; root.add(hips);
  function add(parent,geo,m,x,y,z,rx,ry,rz){
    var o=new THREE.Mesh(geo,m); o.position.set(x||0,y||0,z||0); o.rotation.set(rx||0,ry||0,rz||0);
    o.castShadow=true; o.receiveShadow=true; parent.add(o); return o;
  }
  function rbox(parent,w,h,d,m,x,y,z,r,rx,ry,rz){
    return add(parent,new RoundedBoxGeometry(w,h,d,Math.max(w,h,d)<0.06?1:2,Math.min(r===undefined?0.012:r,Math.min(w,h,d)*0.49)),m,x,y,z,rx,ry,rz);
  }
  function cyl(parent,r1,r2,h,m,x,y,z,rx,ry,rz){ return add(parent,new THREE.CylinderGeometry(r1,r2,h,Math.max(r1,r2)<0.012?6:16),m,x,y,z,rx,ry,rz); }
  /* a turned shape from [radius, height] pairs, flattened front to back */
  function turned(parent,pts,m,flat,x,y,z,from,sweep){
    if (pts[0][1]>pts[pts.length-1][1]) pts=pts.slice().reverse();                 /* bottom to top, or it turns inside out */
    var curve=new THREE.CatmullRomCurve3(pts.map(function(p){ return new THREE.Vector3(p[0],p[1],0); }));
    var line=curve.getPoints(pts.length*3).map(function(p){ return new THREE.Vector2(Math.max(0.001,p.x),p.y); });
    var o=add(parent,new THREE.LatheGeometry(line,sweep?8:22,from||0,sweep||Math.PI*2),m,x,y,z); o.scale.z=flat||1; return o;
  }
  function ball(parent,rx,ry,rz,m,x,y,z,part){
    var o=add(parent,part?new THREE.SphereGeometry(1,22,14,part[0],part[1],part[2],part[3]):new THREE.SphereGeometry(1,18,12),m,x,y,z);
    o.scale.set(rx,ry,rz); return o;
  }

  var L=look(id), skin=mat(L.skin,0.65), black=mat(0x17181a,0.75), dark=mat(0x26282a,0.8), steel=mat(0x7d8288,0.4,0.7);

  /* ---- body ---- */
  turned(hips,[[0.13,-0.06],[0.158,-0.02],[0.152,0.08],[0.164,0.2],[0.19,0.34],[0.2,0.44],[0.19,0.52],[0.13,0.59],[0.062,0.63]],L.top,0.68);
  turned(hips,[[0.05,-0.125],[0.12,-0.105],[0.158,-0.05],[0.165,0.0],[0.156,0.05]],L.legs,0.74);
  cyl(hips,0.05,0.058,0.12,L.neck||skin,0,0.635,-0.008);
  var belt=cyl(hips,0.171,0.171,0.045,black,0,0.045,0); belt.scale.z=0.76;
  rbox(hips,0.06,0.04,0.014,steel,0,0.045,0.13,0.004);

  var headG=new THREE.Group(); headG.position.y=0.725; headG.scale.setScalar(1.1); hips.add(headG);

  /* ---- arms ---- */
  function arm(side){
    var sh=new THREE.Group(); sh.position.set(side*0.205,0.52,-0.004); hips.add(sh);
    ball(sh,0.064,0.068,0.066,L.top,0,-0.012,0);
    var bare=L.sleeve==="none", up=bare?skin:L.top;
    turned(sh,[[0.03,0.03],[bare?0.055:0.062,-0.01],[bare?0.054:0.06,-0.1],[0.049,-0.2],[0.044,-0.28]],up);
    var el=new THREE.Group(); el.position.y=-0.28; sh.add(el);
    ball(el,0.044,0.044,0.044,up,0,0,0);
    var rolled=L.sleeve==="rolled"||bare, fore=rolled?skin:L.top;
    turned(el,[[0.044,0.01],[rolled?0.046:0.053,-0.06],[rolled?0.038:0.045,-0.16],[rolled?0.028:0.038,-0.24]],fore);
    if (L.sleeve==="rolled") cyl(el,0.054,0.054,0.035,L.top,0,-0.03,0);
    if (L.elbowPads) ball(el,0.05,0.062,0.03,dark,0,-0.005,-0.035);
    /* gloved hand, half closed round a grip */
    var hand=new THREE.Group(); hand.position.y=-0.265; el.add(hand);
    var g=L.gloves||skin;
    cyl(hand,0.034,0.037,0.045,g,0,0.012,0);
    rbox(hand,0.05,0.085,0.034,g,0,-0.045,0.004,0.014);
    for (var f=0;f<4;f++){
      var fx=-0.02+f*0.0133;
      add(hand,new THREE.CapsuleGeometry(0.0074,0.026,4,8),g,fx,-0.09,0.012,-0.5);
      add(hand,new THREE.CapsuleGeometry(0.0068,0.022,4,8),g,fx,-0.102,0.036,-1.9);
    }
    add(hand,new THREE.CapsuleGeometry(0.0085,0.034,4,8),g,-side*0.03,-0.045,0.026,-0.7,0,side*0.35);
    if (L.knuckles) rbox(hand,0.05,0.018,0.012,dark,0,-0.068,-0.016,0.005);
    return {sh:sh,el:el,hand:hand};
  }
  /* ---- legs ---- */
  function leg(side){
    var hip=new THREE.Group(); hip.position.set(side*0.095,-0.05,0); hips.add(hip);
    turned(hip,[[0.06,0.04],[0.092,-0.02],[0.094,-0.12],[0.08,-0.27],[0.066,-0.42],[0.062,-0.47]],L.legs);
    var knee=new THREE.Group(); knee.position.y=-0.45; hip.add(knee);
    ball(knee,0.062,0.06,0.063,L.legs,0,0,0);
    turned(knee,[[0.062,0.0],[0.07,-0.09],[0.064,-0.2],[0.062,-0.27],[0.068,-0.31],[0.056,-0.335]],L.legs);     /* bloused over the boot */
    if (L.cargo) rbox(hip,0.03,0.13,0.1,L.legs,side*0.088,-0.25,0,0.01);
    if (L.kneePads){ rbox(knee,0.1,0.13,0.04,dark,0,0.0,0.058,0.018); rbox(knee,0.07,0.07,0.02,black,0,0.01,0.08,0.01); cyl(knee,0.0725,0.0725,0.018,black,0,-0.045,0); }
    var b=L.boots;
    cyl(knee,0.052,0.048,0.13,b,0,-0.365,-0.004);
    rbox(knee,0.092,0.07,0.17,b,0,-0.425,0.03,0.03); ball(knee,0.046,0.036,0.06,b,0,-0.43,0.105);
    rbox(knee,0.096,0.022,0.25,black,0,-0.466,0.042,0.01);
    for (var i=0;i<4;i++) cyl(knee,0.004,0.004,0.05,black,0,-0.335-i*0.022,0.047+i*0.004,0,0,Math.PI/2);
    return {hip:hip,knee:knee};
  }
  var armL=arm(-1), armR=arm(1), legL=leg(-1), legR=leg(1);

  /* ---- heads ---- */
  function face(masked,knit){
    var m=masked||skin;
    ball(headG,0.082,0.108,0.096,m,0,0.055,0);
    ball(headG,0.062,0.055,0.066,m,0,-0.015,0.02);                                   /* jaw */
    if (!knit) add(headG,new THREE.ConeGeometry(0.0125,0.038,10),m,0,0.044,0.094,-0.18);
    [-1,1].forEach(function(s){
      if (!masked&&!knit) ball(headG,0.012,0.024,0.017,skin,s*0.082,0.05,-0.005);
      ball(headG,0.0135,0.0085,0.008,mat(0xf1efe8,0.3),s*0.031,0.068,0.083);
      ball(headG,0.006,0.0065,0.004,mat(L.eyes||0x2a1c12,0.2),s*0.031,0.068,0.0905);
      rbox(headG,0.03,0.007,0.01,mat(L.hair||0x2a1e16),s*0.032,0.084,0.089,0.003,0,0,s*0.16);
    });
  }
  function balaclava(m){            /* covered but for a slot round the eyes */
    face(null,true);
    ball(headG,0.09,0.115,0.104,m,0,0.055,0,[0,6.283,0,1.13]);
    ball(headG,0.09,0.115,0.104,m,0,0.055,0,[0,6.283,1.62,1.52]);
    ball(headG,0.09,0.115,0.104,m,0,0.055,0,[2.45,4.53,1.1,0.55]);
    ball(headG,0.071,0.062,0.076,m,0,-0.017,0.02);
    ball(headG,0.02,0.036,0.022,m,0,0.026,0.084).rotation.x=-0.22;
    cyl(hips,0.06,0.08,0.13,m,0,0.65,-0.006);
  }
  function helmet(m){
    ball(headG,0.112,0.108,0.128,m,0,0.08,-0.008,[0,6.283,0,1.62]);
    var rim=add(headG,new THREE.TorusGeometry(1,0.045,8,36),m,0,0.078,-0.008,Math.PI/2); rim.scale.set(0.111,0.127,0.12);
    ball(headG,0.11,0.09,0.122,m,0,0.082,-0.014,[2.35,4.72,1.5,0.62]);               /* lower at the sides and back */
    [-1,1].forEach(function(s){
      rbox(headG,0.012,0.022,0.12,dark,s*0.111,0.095,-0.01,0.004);
      cyl(headG,0.034,0.036,0.03,black,s*0.1,0.045,-0.005,0,0,Math.PI/2); cyl(headG,0.022,0.022,0.036,dark,s*0.104,0.045,-0.005,0,0,Math.PI/2);
      rbox(headG,0.008,0.1,0.01,black,s*0.078,-0.01,0.045,0.003,0.35,0,s*0.18);
    });
    rbox(headG,0.034,0.042,0.02,black,0,0.135,0.112,0.004,-0.42);                    /* mount on the front */
    rbox(headG,0.056,0.034,0.05,dark,0,0.17,-0.098,0.008,0.5);
  }
  function goggles(up,tint){
    var g=new THREE.Group(); headG.add(g);
    if (up){ g.position.set(0,0.077,0.03); g.rotation.x=-0.42; }
    rbox(g,0.142,0.06,0.036,black,0,0.066,0.092,0.02);
    rbox(g,0.124,0.044,0.03,mat(tint,0.12,0.6),0,0.066,0.1,0.018);
    var strap=add(headG,new THREE.TorusGeometry(1,0.06,6,36),black,0,up?0.118:0.066,up?-0.008:0,Math.PI/2+(up?-0.12:0)); strap.scale.set(up?0.106:0.094,up?0.121:0.106,0.16);
  }

  var DRESS={
    /* --- Counter-Terrorists: navy, slate and olive, squared-away kit --- */
    operator:function(){
      var navy=cloth("navykit",["#24344f","#1c2940"],2);
      balaclava(cloth("blackknit",["#1d2024"],3)); helmet(mat(0x2b3d5c,0.7)); goggles(true,0x3b4c55);
      plateCarrier(navy,{patch:0xd9dde2}); radio(1); beltKit(navy); holster(1);
      backpack(navy,0.24,0.27,0.07);
    },
    breacher:function(){
      var olive=cloth("olivekit",["#3b4232","#31382a"],2), hoodie=cloth("hoodblack",["#22262a"],3);
      face(hoodie);
      ball(headG,0.092,0.118,0.106,hoodie,0,0.055,-0.004,[2.2,5.03,0,3.1]);
      cyl(hips,0.066,0.088,0.09,hoodie,0,0.63,0);
      /* respirator */
      ball(headG,0.083,0.088,0.07,mat(0x1b1d1f,0.55),0,0.035,0.042);
      [-1,1].forEach(function(s){
        cyl(headG,0.031,0.033,0.022,black,s*0.036,0.066,0.1,Math.PI/2,0,-s*0.32);
        cyl(headG,0.025,0.025,0.024,mat(0x7fa7b5,0.08,0.75),s*0.037,0.066,0.102,Math.PI/2,0,-s*0.32);
        rbox(headG,0.05,0.012,0.12,black,s*0.074,0.03,0.02,0.004,0,s*0.25);
      });
      cyl(headG,0.026,0.03,0.04,black,0,-0.008,0.12,Math.PI/2);
      cyl(headG,0.038,0.038,0.045,mat(0x4c5340,0.6),0.062,-0.022,0.098,Math.PI/2,0,-0.75); cyl(headG,0.03,0.03,0.05,black,0.066,-0.022,0.102,Math.PI/2,0,-0.75);
      helmet(mat(0x40473a,0.75)); plateCarrier(olive,{patch:0x9fb7d9}); beltKit(olive); holster(1);
      /* breaching charge pack and heavy shoulders */
      [-1,1].forEach(function(s){ var a=s<0?armL.sh:armR.sh; ball(a,0.076,0.088,0.08,olive,s*0.008,-0.03,0); });
      backpack(olive,0.27,0.33,0.1); cyl(hips,0.05,0.05,0.27,dark,0,0.56,-0.2,0,0,Math.PI/2);
      radio(-1);
    },
    marksman:function(){
      var vest=cloth("slatevest",["#4b5a6b","#404d5c"],2), cap=mat(0x2d3a4b,0.9);
      face();
      ball(headG,0.094,0.088,0.108,cap,0,0.092,-0.008,[0,6.283,0,1.6]); ball(headG,0.0885,0.1,0.101,mat(L.hair,0.95),0,0.055,-0.008,[2.4,4.62,1.1,1.0]);
      var peak=ball(headG,0.078,0.012,0.082,cap,0,0.094,0.09,[0,6.283,0,1.6]); peak.rotation.x=0.16;
      rbox(headG,0.05,0.024,0.006,mat(0xc9d2da,0.7),0,0.125,0.092,0.002,-0.45);
      /* ear defenders and shooting glasses */
      var band=add(headG,new THREE.TorusGeometry(0.106,0.0075,8,28,Math.PI),black,0,0.082,-0.012); band.scale.y=1.06;
      [-1,1].forEach(function(s){ cyl(headG,0.037,0.041,0.036,mat(0x4a5562,0.6),s*0.1,0.05,-0.01,0,0,Math.PI/2); cyl(headG,0.024,0.024,0.04,black,s*0.104,0.05,-0.01,0,0,Math.PI/2);
        ball(headG,0.034,0.022,0.012,mat(0xd9962e,0.1,0.5),s*0.034,0.068,0.093); rbox(headG,0.006,0.006,0.09,black,s*0.074,0.07,0.05,0.002); });
      rbox(headG,0.1,0.006,0.008,black,0,0.086,0.098,0.002);
      add(headG,new THREE.CapsuleGeometry(0.004,0.06,4,6),black,-0.074,0.012,0.045,1.2,0,0.5); ball(headG,0.008,0.008,0.012,black,-0.06,0.0,0.075);
      turned(hips,[[0.09,0.575],[0.112,0.605],[0.1,0.645],[0.078,0.675]],cloth("scarf",["#6d7a86","#56626d"],3),0.95);
      plateCarrier(vest,{patch:0x2f6fe0}); beltKit(vest); holster(1); radio(1);
    },
    /* --- Terrorists: earth colours, street clothes, mismatched kit --- */
    enforcer:function(){
      var jacket=L.top, trim=mat(0x2a211b,0.8);
      balaclava(cloth("maroonknit",["#4a1f1d"],3));
      /* open bomber jacket over a jumper */
      turned(hips,[[0.172,-0.05],[0.186,0.0],[0.178,0.03]],trim,0.76);
      var line=[[0.158,0.03],[0.154,0.08],[0.166,0.2],[0.192,0.34],[0.202,0.44],[0.192,0.52],[0.145,0.58]];
      function layer(k){ return line.map(function(p){ return [p[0]*k,p[1]]; }); }
      turned(hips,layer(1.012),cloth("jumper",["#8c8272"],3),0.68,0,0,0,-0.3,0.6);
      [-1,1].forEach(function(s){
        turned(hips,layer(1.03),jacket,0.68,0,0,0,s<0?-0.52:0.26,0.26);
        turned(hips,layer(1.04),mat(0xb79a56,0.35,0.8),0.68,0,0,0,s<0?-0.295:0.255,0.04);
        rbox(hips,0.07,0.012,0.01,trim,s*0.105,0.16,0.098,0.003,0,s*0.5,s*0.25);
        cyl((s<0?armL:armR).el,0.046,0.043,0.04,trim,0,-0.225,0);
      });
      turned(hips,[[0.1,0.565],[0.105,0.6],[0.085,0.645]],trim,0.9);
      holster(1); pouch(hips,-0.165,0.02,0,0.06,0.1,0.08,trim,-0.2);
    },
    mercenary:function(){
      var rig=cloth("tanrig",["#8d744c","#7c6540"],2), band=cloth("bandana",["#a4532a"],3), hair=mat(L.hair,0.95);
      face();
      ball(headG,0.0885,0.113,0.103,hair,0,0.06,-0.006,[2.5,4.42,0.5,1.2]);
      ball(headG,0.0925,0.107,0.109,band,0,0.07,-0.004,[0,6.283,0,1.36]);
      [-1,1].forEach(function(s){ rbox(headG,0.03,0.1,0.008,band,s*0.018,0.02,-0.112,0.003,0.2,0,s*0.25); });
      /* beard */
      ball(headG,0.07,0.066,0.076,hair,0,-0.018,0.019,[-0.35,3.85,1.2,1.94]); rbox(headG,0.054,0.012,0.012,hair,0,0.016,0.097,0.005);
      /* dark glasses */
      [-1,1].forEach(function(s){ rbox(headG,0.05,0.032,0.014,mat(0x111315,0.1,0.6),s*0.031,0.068,0.094,0.007,0,s*0.18); rbox(headG,0.006,0.008,0.09,black,s*0.074,0.074,0.045,0.002); });
      rbox(headG,0.02,0.007,0.008,black,0,0.074,0.1,0.002);
      /* chest rig over a vest top */
      rbox(hips,0.3,0.15,0.05,rig,0,0.27,0.12,0.02,-0.03); magPouches(hips,rig,0.26,0.16,4);
      [-1,1].forEach(function(s){ rbox(hips,0.04,0.32,0.014,rig,s*0.1,0.45,0.112,0.006,-0.22); rbox(hips,0.04,0.018,0.22,rig,s*0.1,0.594,0,0.007,0,0,-s*0.38); rbox(hips,0.03,0.05,0.2,rig,s*0.165,0.26,0,0.012); });
      [[-1,-0.35],[1,0.35]].forEach(function(q){ rbox(hips,0.04,0.42,0.014,rig,0,0.36,-0.13,0.006,0.03,0,q[1]); });
      add(hips,new THREE.TorusGeometry(0.07,0.003,6,26),steel,0,0.5,0.07,0.8).scale.set(1,1.3,1); rbox(hips,0.02,0.032,0.004,steel,0,0.4,0.128,0.002);
      beltKit(rig); holster(1);
      cyl(armL.el,0.041,0.038,0.05,black,0,-0.17,0); cyl(armL.sh,0.056,0.054,0.035,band,0,-0.12,0);
      /* bedroll */
      cyl(hips,0.062,0.062,0.32,cloth("roll",["#5f5a40","#4f4b35"],2),0,0.09,-0.18,0,0,Math.PI/2); [-0.09,0.09].forEach(function(x){ cyl(hips,0.064,0.064,0.02,black,x,0.09,-0.18,0,0,Math.PI/2); });
    },
    saboteur:function(){
      var hood=L.top, mask=mat(0x2b2b2e,0.6), webbing=mat(0x5a4a34,0.85);
      face();
      ball(headG,0.087,0.112,0.101,mat(L.hair,0.95),0,0.056,0,[0,6.283,0,0.98]).rotation.z=0.14;
      /* half mask */
      ball(headG,0.078,0.062,0.084,mask,0,-0.006,0.02,[-0.35,3.85,0.75,2.0]);
      [-1,1].forEach(function(s){ cyl(headG,0.017,0.02,0.02,mat(0xb5432a,0.5),s*0.04,-0.012,0.088,Math.PI/2,0,-s*0.6); rbox(headG,0.05,0.01,0.09,black,s*0.066,0.006,0.03,0.003,0,s*0.2); });
      /* hood up, open at the front */
      ball(headG,0.106,0.13,0.122,hood,0,0.05,-0.012,[2.5,4.42,0,2.7]).material.side=THREE.DoubleSide;
      ball(headG,0.107,0.131,0.123,hood,0,0.05,-0.012,[0,6.283,0,0.72]);
      var edge=add(headG,new THREE.TorusGeometry(1,0.13,12,40),hood,0,0.046,0.058,-0.1); edge.scale.set(0.082,0.113,0.13);
      turned(hips,[[0.15,0.55],[0.14,0.59],[0.115,0.635],[0.09,0.665]],hood,0.92);
      [-1,1].forEach(function(s){ cyl(hips,0.0035,0.0035,0.15,mat(0xd8d2c0,0.8),s*0.035,0.45,0.135,-0.12); });
      rbox(hips,0.24,0.12,0.03,hood,0,0.06,0.128,0.02);                                                     /* front pocket */
      turned(hips,[[0.17,-0.12],[0.178,-0.07],[0.17,-0.03]],hood,0.78);
      /* one strap across, tools and wire */
      rbox(hips,0.045,0.43,0.012,webbing,0,0.34,0.139,0.005,-0.05,0,0.62); rbox(hips,0.045,0.43,0.012,webbing,0,0.34,-0.142,0.005,0.03,0,0.62);
      pouch(hips,0.075,0.21,0.162,0.075,0.09,0.035,webbing); pouch(hips,-0.045,0.38,0.156,0.06,0.075,0.03,webbing);
      var coil=add(hips,new THREE.TorusGeometry(0.048,0.007,8,26),mat(0xc23b22,0.5),-0.18,-0.03,0.05,0,1.2);
      backpack(cloth("sabpack",["#4a4334","#3d372b"],2),0.26,0.34,0.11);
      cyl(hips,0.006,0.008,0.26,black,0.09,0.6,-0.2); holster(1);
    }
  };
  DRESS[id==="soldier"?"operator":id]();          /* the soldier is a model; until it has loaded, a stand-in in his colours */

  return {group:root,hips:hips,headG:headG,armL:armL,armR:armR,legL:legL,legR:legR};

  /* ---- shared kit ---- */
  function pouch(p,x,y,z,w,h,d,m,ry){ var g=new THREE.Group(); g.position.set(x,y,z); g.rotation.y=ry||0; p.add(g);
    rbox(g,w,h,d,m,0,0,0,0.008); rbox(g,w+0.004,h*0.34,d+0.006,m,0,h*0.34,0.002,0.007); rbox(g,0.012,0.018,0.006,black,0,h*0.16,d/2+0.004,0.002); }
  function magPouches(p,m,y,z,n){ for (var i=0;i<n;i++){ var x=(i-(n-1)/2)*0.074;
    rbox(p,0.064,0.105,0.034,m,x,y,z-Math.abs(x)*0.18,0.008); rbox(p,0.05,0.045,0.024,dark,x,y+0.065,z-Math.abs(x)*0.18,0.006); } }
  function plateCarrier(m,o){
    o=o||{};
    rbox(hips,0.3,0.34,0.075,m,0,0.31,0.108,0.026,-0.05); rbox(hips,0.3,0.36,0.07,m,0,0.32,-0.112,0.026,0.04);
    [-1,1].forEach(function(s){
      rbox(hips,0.062,0.03,0.24,m,s*0.105,0.575,0,0.012,0,0,-s*0.38); rbox(hips,0.056,0.12,0.022,m,s*0.1,0.515,0.105,0.01,-0.32); rbox(hips,0.056,0.12,0.022,m,s*0.1,0.52,-0.11,0.01,0.3);
      rbox(hips,0.05,0.15,0.2,m,s*0.168,0.235,0,0.018);
    });
    for (var r=0;r<4;r++) rbox(hips,0.26,0.012,0.006,dark,0,0.44-r*0.03,0.146-r*0.0015,0.002);                      /* webbing */
    magPouches(hips,m,0.22,0.163,3);
    if (o.patch) rbox(hips,0.09,0.034,0.006,mat(o.patch,0.7),0,0.425,0.15,0.003);
  }
  function radio(s){
    rbox(hips,0.05,0.1,0.034,black,s*0.115,0.4,0.158,0.008);
    cyl(hips,0.004,0.005,0.17,black,s*0.128,0.52,0.15); rbox(hips,0.03,0.05,0.02,dark,-s*0.11,0.46,0.15,0.006);
  }
  function holster(s){
    rbox(s>0?legR.hip:legL.hip,0.045,0.17,0.085,black,s*0.1,-0.16,0.01,0.012); var h=s>0?legR.hip:legL.hip;
    rbox(h,0.03,0.07,0.05,dark,s*0.1,-0.055,0.0,0.008,0.25); [-0.12,-0.2].forEach(function(y){ cyl(h,y<-0.15?0.092:0.1,y<-0.15?0.09:0.098,0.02,black,0,y,0); });
  }
  function beltKit(m){
    pouch(hips,0.165,0.02,-0.035,0.06,0.09,0.08,m,0.2); pouch(hips,-0.168,0.02,-0.02,0.06,0.09,0.08,m,-0.2);
    pouch(hips,-0.08,0.025,-0.14,0.08,0.09,0.05,m,Math.PI); pouch(hips,0.08,0.025,-0.14,0.08,0.09,0.05,m,Math.PI);
  }
  function backpack(m,w,h,d){
    rbox(hips,w,h,d,m,0,0.31,-0.145-d/2,0.04); rbox(hips,w*0.74,h*0.42,0.05,m,0,0.24,-0.155-d,0.02);
    rbox(hips,w*0.9,0.05,d*0.9,dark,0,0.31+h/2,-0.145-d/2,0.02);
    [-1,1].forEach(function(s){ rbox(hips,0.045,0.34,0.018,dark,s*0.1,0.41,0.122,0.008,-0.16); rbox(hips,0.045,0.018,0.23,dark,s*0.1,0.592,0,0.008,0,0,-s*0.38); });
  }
}


/* Colours and cut, by character. The rest is in DRESS above. */
function look(id){
  switch (id){
    case "operator": return {skin:0xc79a78,top:cloth("navyuniform",["#2c3b52"],2),legs:cloth("navytrousers",["#2a3548"],2),
      gloves:mat(0x1b1d20,0.8),knuckles:true,boots:mat(0x1c1c1d,0.6),kneePads:true,elbowPads:true,cargo:true,eyes:0x3a5a78,hair:0x3a2a1e};
    case "soldier": return {skin:0xb98a68,top:cloth("tanuniform",["#6f6350"],2),legs:cloth("tantrousers",["#665b49"],2),
      gloves:mat(0x4a4136,0.85),knuckles:true,boots:mat(0x5a4a38,0.7),kneePads:true,elbowPads:true,cargo:true,hair:0x3a2a1e};
    case "breacher": return {skin:0xb98a68,top:cloth("olivecamo",["#4c5440","#3b422f","#606750","#2c3125"],2),legs:cloth("olivecamo",["#4c5440"],2),
      gloves:mat(0x23261f,0.85),knuckles:true,boots:mat(0x2b2621,0.65),kneePads:true,elbowPads:true,cargo:true};
    case "marksman": return {skin:0x8a5b3e,top:cloth("greyshirt",["#7c8894"],2),legs:cloth("slatetrousers",["#3f4852"],2),
      sleeve:"rolled",gloves:mat(0x2b2f34,0.85),boots:mat(0x4a3d2e,0.7),kneePads:false,cargo:true,hair:0x15100c,eyes:0x2a1c12};
    case "enforcer": return {skin:0xcda07c,top:mat(0x4b3527,0.68),legs:cloth("denim",["#3a4d6b"],3),gloves:mat(0x1d1a18,0.6),
      boots:mat(0x33261b,0.55),hair:0x4a3020,eyes:0x4b6b52};
    case "mercenary": return {skin:0xb98058,top:cloth("vesttop",["#4d5138"],3),legs:cloth("desertcamo",["#a08a62","#7d6a48","#b8a47c","#5f5137"],2),
      sleeve:"none",gloves:mat(0x2a241c,0.8),knuckles:true,boots:mat(0x6b5336,0.75),kneePads:true,cargo:true,hair:0x3a2414,eyes:0x3b2a18};
    default: return {skin:0xd2a988,top:cloth("hoodie",["#665a4c"],3),legs:cloth("blackcargo",["#33312f"],2),
      gloves:mat(0x202020,0.8),boots:mat(0x26221e,0.7),cargo:true,hair:0x7a3f1c,eyes:0x4f6a3c};
  }
}
