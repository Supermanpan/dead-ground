import { isPvp } from "../core/state.js";
import * as THREE from "three";
import { S } from "../core/state.js";
import { $, clamp, lerp, rand } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { canvasTex, glowSprite, texConcrete, texRust } from "../render/textures.js";
import { MAT, addObstacle, box, cyl, mesh, scene, sph } from "../render/renderer.js";
import { makeBarrel, makeBarrier, makeCar, makeCrate, makeDumpster } from "./props.js";
import { sparkPS, spawnParticles } from "../render/particles.js";
import { isTouch, playActive } from "../input/input.js";
import { showKillPop, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { overBox } from "../game/collision.js";
import { gainXP } from "../game/leveling.js";
import { NET, netSend } from "../net/common.js";
import { netBroadcastInteractState } from "../net/sync.js";

export var PLATFORMS, RAMPS, INTERACT, DOORS, FLOODS, warehouseLights, promptTarget, zoneToastT;
     /* {x0,x1,z,hd,y0,y1} rising along +x */
export function groundHeightAt(x,z,curY){
  curY=(curY===undefined?0:curY);
  var best=0;
  for (var i=0;i<PLATFORMS.length;i++){
    var pf=PLATFORMS[i];
    if (pf.y<=curY+0.65&&pf.y>best&&overBox(pf,x,z)) best=pf.y;
  }
  for (var j=0;j<RAMPS.length;j++){
    var r=RAMPS[j];
    var zed=r.axis==="z";
    if (zed?(z>=r.z0&&z<=r.z1&&Math.abs(x-r.x)<=r.hw):(x>=r.x0&&x<=r.x1&&Math.abs(z-r.z)<=r.hd)){
      var y=lerp(r.y0,r.y1,zed?(z-r.z0)/(r.z1-r.z0):(x-r.x0)/(r.x1-r.x0));
      if (y<=curY+0.65&&y>best) best=y;
    }
  }
  return best;
}
export function zoneOf(x,z,y){
  if (x>44&&z>-32&&z<32) return (y>3)?"Garage Rooftop":"Parking Garage";
  if (x<-44&&z>-32&&z<32) return "Back Alley";
  if (z<-44&&x>-32&&x<32) return "Warehouse";
  if (z>44&&x>-32&&x<32) return "Subway Concourse";
  if (Math.abs(x)<=44&&Math.abs(z)<=44) return "Central Block";
  return "Outer Streets";
}
/* A bolted street sign: a coloured icon panel, the name, and what you get there. */
export function signTex(text,color,sub,icon){
  return canvasTex(1024,256,function(g,w,h){
    var bg=g.createLinearGradient(0,0,0,h);
    bg.addColorStop(0,"#1b222c"); bg.addColorStop(1,"#0a0d12");
    g.fillStyle=bg; g.fillRect(0,0,w,h);
    g.strokeStyle=color; g.lineWidth=10; g.strokeRect(9,9,w-18,h-18);
    g.textBaseline="middle";
    var left=34;
    if (icon){
      g.fillStyle=color; g.fillRect(26,26,204,204);
      g.fillStyle="#0a0d12"; g.textAlign="center";
      g.font="900 140px Arial, sans-serif"; g.fillText(icon,128,136);
      left=250;
    }
    var mid=(left+w-26)/2, room=w-26-left-24;
    g.textAlign="center";
    g.fillStyle="#ffffff"; g.font="900 112px Arial, sans-serif";
    g.fillText(text,mid,sub?102:h/2+4,room);
    if (sub){
      g.fillStyle=color; g.font="800 52px Arial, sans-serif";
      g.fillText(sub,mid,196,room);
    }
    g.fillStyle="#9aa4b0";
    [[30,30],[w-30,30],[30,h-30],[w-30,h-30]].forEach(function(p){
      g.beginPath(); g.arc(p[0],p[1],7,0,Math.PI*2); g.fill();
    });
  },1,1);
}
export function makeSign(text,x,y,z,ry,color,w,sub,icon){
  w=w||9;
  var t=signTex(text,color||"#ffb04e",sub,icon);
  var m=new THREE.Mesh(new THREE.PlaneGeometry(w,w*0.25),
    new THREE.MeshStandardMaterial({map:t,emissive:0xffffff,emissiveMap:t,
      emissiveIntensity:0.85,roughness:0.6}));
  m.position.set(x,y,z); m.rotation.y=ry||0; scene.add(m);
  var back=new THREE.Mesh(new THREE.BoxGeometry(w+0.3,w*0.25+0.3,0.16),
    new THREE.MeshStandardMaterial({color:0x22262c,roughness:0.5,metalness:0.7}));
  back.position.z=-0.1; m.add(back);
  /* readable from behind too: gates are approached from both sides */
  var rear=new THREE.Mesh(m.geometry,m.material);
  rear.position.z=-0.2; rear.rotation.y=Math.PI; m.add(rear);
  return m;
}
export function wallBox(x,z,w,d,h,mat,y0){
  y0=y0||0;
  /* own geometry with UVs in metres, so long walls do not stretch the texture */
  var geo=new THREE.BoxGeometry(w,h,d), uv=geo.attributes.uv;
  var faces=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
  for (var i=0;i<uv.count;i++){
    var f=faces[Math.floor(i/4)];
    uv.setXY(i,uv.getX(i)*f[0]/6,uv.getY(i)*f[1]/6);
  }
  var wm=mat||MAT.darkConc;
  if (wm.map&&!wm.emissiveMap){   /* lift walls facing away from the moon out of pure black */
    wm.emissive.setHex(0x262b34); wm.emissiveMap=wm.map; wm.needsUpdate=true;
  }
  var m=mesh(geo,wm,x,y0+h/2,z);
  addObstacle(x,z,w/2,d/2,y0+h,y0);
  return m;
}
export function markerSprite(x,y,z,color){
  var sp=glowSprite(color||"rgba(55,224,200,.9)",1.5,0.85);
  sp.material.depthTest=false; sp.renderOrder=20;
  sp.position.set(x,y,z); scene.add(sp); return sp;
}
export function addInteract(o){
  o.cd=0; o.state=o.state||{};
  o.marker=markerSprite(o.x,(o.y||0)+2.3,o.z,o.markerColor);
  INTERACT.push(o); return o;
}
export function lootCrate(x,z,y){
  y=y||0;
  var g=new THREE.Group(); g.position.set(x,y,z); g.rotation.y=rand(0,0.6); scene.add(g);
  mesh(box(1.05,0.72,1.05),MAT.woodDark,0,0.36,0,g);
  var trim=new THREE.MeshStandardMaterial({color:0x37e0c8,emissive:0x1a8a7a,emissiveIntensity:1.6,roughness:0.4});
  var lid=mesh(box(1.12,0.14,1.12),trim,0,0.78,0,g);
  mesh(box(1.12,0.1,0.16),trim,0,0.4,0.5,g).castShadow=false;
  addObstacle(x,z,0.62,0.62,y+0.85,y);
  var glow=glowSprite("rgba(55,224,200,.85)",2.6,0.55);
  glow.position.set(0,1.1,0); g.add(glow);
  return addInteract({kind:"loot",x:x,z:z,y:y,r:3.1,group:g,lid:lid,glow:glow,trim:trim,
    label:function(){ return this.cd>0?"Loot crate — restocking ("+Math.ceil(this.cd)+"s)":"<b>[E]</b> Loot crate"; },
    action:function(){
      if (this.cd>0){ showKillPop("Crate empty — restocking"); return; }
      this.cd=55; this.lid.rotation.z=0.9; this.lid.position.x=0.45;
      this.glow.material.opacity=0.08; this.trim.emissiveIntensity=0.15;
      this.marker.material.opacity=0.15;
      var roll=Math.random();
      if (roll<0.3&&S.player.hp<S.player.maxhp*0.92){
        S.player.hp=Math.min(S.player.maxhp,S.player.hp+45); showKillPop("Loot: +45 health");
      } else if (roll<0.58){
        S.G.reserve[0]+=150; S.G.reserve[1]+=30; showKillPop("Loot: ammo cache");
      } else if (roll<0.76){
        S.player.armor+=40; showKillPop("Loot: +40 armor");
      } else if (roll<0.9){
        S.G.overdriveT=20; showKillPop("Loot: OVERDRIVE 20s — faster fire + move");
      } else {
        gainXP(12); showKillPop("Loot: +3 XP");
      }
      sfx.pickup();
      spawnParticles(sparkPS,this.x,(this.y||0)+1,this.z,26,0x37e0c8,3,0.6,-1);
      updateHUD(); updateWeaponUI();
    }});
}
export function station(x,z,y,kind,ry){
  y=y||0;
  var g=new THREE.Group(); g.position.set(x,y,z); g.rotation.y=ry||0; scene.add(g);
  var bodyMat=new THREE.MeshStandardMaterial({color:kind==="ammo"?0x4a5232:0xd8d8d2,roughness:0.55,metalness:0.35});
  mesh(box(1.15,1.7,0.7),bodyMat,0,0.85,0,g);
  mesh(box(1.25,0.14,0.8),MAT.blackMetal,0,1.77,0,g);
  var faceMat=new THREE.MeshStandardMaterial({
    color:kind==="ammo"?0xffb04e:0xff5147,
    emissive:kind==="ammo"?0xcc7714:0xcc2214,emissiveIntensity:1.5,roughness:0.4});
  mesh(box(0.8,0.55,0.05),faceMat,0,1.22,0.37,g).castShadow=false;
  if (kind==="health"){
    mesh(box(0.44,0.14,0.06),MAT.white,0,1.22,0.4,g).castShadow=false;
    mesh(box(0.14,0.44,0.06),MAT.white,0,1.22,0.4,g).castShadow=false;
  } else {
    for (var i=0;i<3;i++)
      mesh(cyl(0.045,0.045,0.3,8),
        new THREE.MeshStandardMaterial({color:0xc9a83a,metalness:0.8,roughness:0.35}),
        -0.22+i*0.22,1.22,0.42,g).castShadow=false;
  }
  var lamp=glowSprite(kind==="ammo"?"rgba(255,176,78,.9)":"rgba(255,90,80,.9)",1.9,0.6);
  lamp.position.set(0,1.9,0); g.add(lamp);
  addObstacle(x,z,0.68,0.5,y+1.85,y);
  return addInteract({kind:kind+"station",x:x,z:z,y:y,r:3.2,faceMat:faceMat,lamp:lamp,
    markerColor:kind==="ammo"?"rgba(255,176,78,.9)":"rgba(255,90,80,.9)",
    label:function(){
      if (this.cd>0) return (kind==="ammo"?"Ammo":"Health")+" station — recharging ("+Math.ceil(this.cd)+"s)";
      return "<b>[E]</b> "+(kind==="ammo"?"Ammo station — refill reserve":"Health station — heal 65");
    },
    action:function(){
      if (this.cd>0){ showKillPop("Station recharging"); return; }
      if (kind==="health"&&S.player.hp>=S.player.maxhp){ showKillPop("Health already full"); return; }
      this.cd=45;
      this.faceMat.emissiveIntensity=0.25; this.lamp.material.opacity=0.12;
      this.marker.material.opacity=0.15;
      if (kind==="ammo"){ S.G.reserve[0]+=180; S.G.reserve[1]+=36; showKillPop("Reserve ammo refilled"); }
      else { S.player.hp=Math.min(S.player.maxhp,S.player.hp+65); showKillPop("+65 health"); }
      sfx.pickup(); updateHUD(); updateWeaponUI();
      spawnParticles(sparkPS,this.x,(this.y||0)+1.3,this.z,22,
        kind==="ammo"?0xffb04e:0xff8a80,2.6,0.55,-1);
    }});
}
export function makeDoor(x,z,w,ry,label,gate){
  var g=new THREE.Group(); g.position.set(x,0,z); g.rotation.y=ry||0; scene.add(g);
  var doorMat=new THREE.MeshStandardMaterial({color:gate?0x39424e:0x5a4632,roughness:0.6,metalness:0.55});
  if (gate){
    mesh(box(w,0.22,0.14),doorMat,0,3.1,0,g);
    mesh(box(w,0.22,0.14),doorMat,0,0.25,0,g);
    for (var i=0;i<Math.floor(w/0.45);i++)
      mesh(cyl(0.045,0.045,2.9,8),doorMat,-w/2+0.3+i*0.45,1.65,0,g);
  } else {
    mesh(box(w,3.3,0.16),doorMat,0,1.65,0,g);
    mesh(box(w*0.86,0.5,0.2),MAT.rust,0,2.55,0,g);
    mesh(box(0.5,0.09,0.24),MAT.steel,w/2-0.55,1.55,0,g);
    var win=mesh(box(w*0.4,0.7,0.2),MAT.glass,-w*0.18,2.1,0,g); win.castShadow=false;
  }
  var alongX=Math.abs(Math.cos(ry||0))>0.7;
  var ob=addObstacle(x,z,alongX?w/2:0.32,alongX?0.32:w/2,3.3,0);
  var door={group:g,obstacle:ob,open:0,target:0,closedX:x,closedZ:z,
    slideX:alongX?w*0.92:0,slideZ:alongX?0:w*0.92};
  DOORS.push(door);
  return addInteract({kind:"door",x:x,z:z,y:0,r:3.6,door:door,
    label:function(){ return "<b>[E]</b> "+(this.door.target>0.5?"Close ":"Open ")+label; },
    action:function(){
      this.door.target=this.door.target>0.5?0:1;
      sfx.door();
      showKillPop(label+(this.door.target?" opening":" closing"));
    }});
}
export function floodSwitch(x,z,y,group,label){
  y=y||0;
  var g=new THREE.Group(); g.position.set(x,y,z); scene.add(g);
  mesh(box(0.55,1.25,0.4),MAT.steel,0,0.62,0,g);
  var lampMat=new THREE.MeshStandardMaterial({color:0xff5147,emissive:0xaa1408,emissiveIntensity:1.6});
  mesh(sph(0.09,10),lampMat,0,1.42,0,g).castShadow=false;
  addObstacle(x,z,0.4,0.35,y+1.3,y);
  return addInteract({kind:"switch",x:x,z:z,y:y,r:3.1,lampMat:lampMat,group:group,
    state:{on:false},
    label:function(){ return "<b>[E]</b> "+label+(this.state.on?" — ON (turn off)":" — turn on floodlights"); },
    action:function(){
      this.state.on=!this.state.on;
      FLOODS[this.group].forEach(function(L){ L.intensity=this.state.on?L.userData.on:0; },this);
      this.lampMat.emissive.setHex(this.state.on?0x2a9a1e:0xaa1408);
      this.lampMat.color.setHex(this.state.on?0x7ee63a:0xff5147);
      sfx.switchOn();
      showKillPop(label+(this.state.on?" — floodlights ON":" — floodlights off"));
    }});
}
export function shelfUnit(x,z,ry){
  var g=new THREE.Group(); g.position.set(x,0,z); g.rotation.y=ry||0; scene.add(g);
  [-2.2,2.2].forEach(function(xo){ mesh(box(0.14,3.1,1.1),MAT.steel,xo,1.55,0,g); });
  [0.5,1.5,2.5].forEach(function(y){
    mesh(box(4.6,0.1,1.15),MAT.rust,0,y,0,g);
    for (var i=0;i<4;i++)
      if (Math.random()<0.85) mesh(box(rand(0.55,0.85),rand(0.4,0.7),rand(0.6,0.9)),
        Math.random()<0.5?MAT.wood:MAT.woodDark,-1.7+i*1.1+rand(-0.12,0.12),y+0.32,rand(-0.12,0.12),g);
  });
  var alongX=Math.abs(Math.cos(ry||0))>0.7;
  addObstacle(x,z,alongX?2.4:0.7,alongX?0.7:2.4,3.1,0);
}
export function crateStack(x,z,y){
  y=y||0;
  makeCrate(x,z,y,1.15,rand(0,0.4));
  makeCrate(x+1.25,z+0.3,y,1.0,rand(0,0.4));
  makeCrate(x+0.3,z-0.2,y+1.15,0.9,rand(0,0.5));
  addObstacle(x+0.6,z,1.35,0.85,y+2.1,y);
}
export function nearestInteract(){
  var best=null,bd=1e9;
  if (isPvp()) return null;
  for (var i=0;i<INTERACT.length;i++){
    var o=INTERACT[i];
    if (Math.abs((o.y||0)-S.player.pos.y)>2.6) continue;
    var d=Math.hypot(o.x-S.player.pos.x,o.z-S.player.pos.z);
    if (d<o.r&&d<bd){ bd=d; best=o; }
  }
  return best;
}
export function tryInteract(){
  if (!playActive()) return;
  var o=nearestInteract();
  if (!o) return;
  if (o.local){ o.action(); return; }   /* shops and services are per player */
  if (NET.mode==="guest"){
    netSend({t:"interact",idx:INTERACT.indexOf(o)});
    return;
  }
  o.action();
  if (NET.mode==="host") netBroadcastInteractState();
}
export function updateInteractables(dt){
  DOORS.forEach(function(d){
    if (Math.abs(d.open-d.target)>0.001){
      d.open=clamp(d.open+(d.target>d.open?dt*1.6:-dt*1.6),0,1);
      var e=d.open*d.open*(3-2*d.open);
      d.group.position.x=d.closedX+d.slideX*e;
      d.group.position.z=d.closedZ+d.slideZ*e;
      d.obstacle.x=d.group.position.x;
      d.obstacle.z=d.group.position.z;
    }
  });
  INTERACT.forEach(function(o){
    if (o.cd>0){
      o.cd-=dt;
      if (o.cd<=0){
        o.cd=0;
        if (o.kind==="loot"){
          o.lid.rotation.z=0; o.lid.position.x=0;
          o.glow.material.opacity=0.55; o.trim.emissiveIntensity=1.6;
        }
        if (o.faceMat) o.faceMat.emissiveIntensity=1.5;
        if (o.lamp) o.lamp.material.opacity=0.6;
        o.marker.material.opacity=0.85;
      }
    }
    o.marker.position.y=(o.y||0)+2.3+Math.sin(S.perfNow*2.6+o.x)*0.16;
    o.marker.scale.setScalar(1.5+Math.sin(S.perfNow*3.4+o.z)*0.22);
  });
  var pr=$("prompt");
  if (playActive()){
    promptTarget=nearestInteract();
    if (promptTarget){
      var txt=promptTarget.label();
      if (isTouch) txt=txt.replace("<b>[E]</b>","<b>USE</b>");
      pr.innerHTML=txt; pr.style.opacity=1;
    } else pr.style.opacity=0;
  } else pr.style.opacity=0;
}
export function resetInteractables(){
  DOORS.forEach(function(d){
    d.open=0; d.target=0;
    d.group.position.x=d.closedX; d.group.position.z=d.closedZ;
    d.obstacle.x=d.closedX; d.obstacle.z=d.closedZ;
  });
  INTERACT.forEach(function(o){
    o.cd=0;
    if (o.state) o.state.on=false;
    if (o.kind==="loot"){
      o.lid.rotation.z=0; o.lid.position.x=0;
      o.glow.material.opacity=0.55; o.trim.emissiveIntensity=1.6;
    }
    if (o.faceMat) o.faceMat.emissiveIntensity=1.5;
    if (o.lamp) o.lamp.material.opacity=0.6;
    if (o.lampMat){ o.lampMat.emissive.setHex(0xaa1408); o.lampMat.color.setHex(0xff5147); }
    if (o.genLampMat){ o.genLampMat.emissive.setHex(0xaa1408); o.genLampMat.color.setHex(0xff5147); }
    if (o.genGlow) o.genGlow.material.opacity=0.55;
    o.marker.material.opacity=0.85;
  });
  Object.keys(FLOODS).forEach(function(k){
    FLOODS[k].forEach(function(L){ L.intensity=(k==="subway")?34:0; });
  });
  warehouseLights.forEach(function(L){ L.intensity=16; });
}
export function showZoneToast(name,sub){
  var t=$("zonetoast");
  t.innerHTML=name+(sub?"<small>"+sub+"</small>":"");
  t.style.opacity=1; zoneToastT=2.4;
}
export function updateZone(dt){
  if (zoneToastT>0){ zoneToastT-=dt; if (zoneToastT<=0) $("zonetoast").style.opacity=0; }
  if (!S.G||S.inMenu) return;
  var z=zoneOf(S.player.pos.x,S.player.pos.z,S.player.pos.y);
  if (z!==S.G.zone){
    var first=!S.G.zone;
    S.G.zone=z;
    $("h-zone").textContent=z;
    if (!first&&playActive()){
      var subs={"Warehouse":"Armor bench, ammo station, generator",
        "Parking Garage":"Sentry workshop, ramp to the roof",
        "Garage Rooftop":"High ground — loot + ammo station",
        "Subway Concourse":"Clinic, health station, gate",
        "Back Alley":"Gun dealer, floodlight switch",
        "Central Block":"The swarm's front yard",
        "Outer Streets":"Corner lots — check for loot crates"};
      showZoneToast(z,subs[z]||"");
    }
  }
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initWorldZones() {


/* ============================== explorable zones ==============================
   Beyond the barrier ring (4 gate gaps at the street crossings) sit four
   connected zones: north warehouse interior, east parking garage with a
   ramp to the rooftop deck, south subway concourse, west alley + shop.
   Corners are open lots. Interactables (E / USE button): doors, loot
   crates, ammo/health stations, floodlight switches, a generator that
   boosts turrets. Platforms/ramps give real ground height for the deck. */
PLATFORMS = []; /* {x,z,hw,hd,y} */
RAMPS = [];
INTERACT = [];
DOORS = [];
FLOODS = {alley:[],garage:[],subway:[]};
warehouseLights = [];
(function buildZones(){
  var wallMat=new THREE.MeshStandardMaterial({map:texConcrete,color:0x9aa0a4,roughness:0.95});
  var brickMat=new THREE.MeshStandardMaterial({map:texRust,color:0xb08a72,roughness:0.95});
  var tealMat=new THREE.MeshStandardMaterial({map:texConcrete,color:0x7fa8a4,roughness:0.9});
  /* outer boundary ring */
  for (var e=-84;e<=84;e+=8){
    makeBarrier(e,-86.5,0); makeBarrier(e,86.5,0);
    makeBarrier(-86.5,e,Math.PI/2); makeBarrier(86.5,e,Math.PI/2);
  }
  /* gate markers on the inner ring */
  [[0,-41.5],[0,41.5],[-41.5,0],[41.5,0]].forEach(function(p){
    markerSprite(p[0],3.4,p[1],"rgba(255,176,78,.85)");
  });
  makeSign("WAREHOUSE",0,5.9,-44.6,Math.PI,"#ffb04e",11,"ARMOR BENCH","A");
  makeSign("PARKING",44.6,5.9,0,-Math.PI/2,"#7df0dd",11,"TURRET WORKSHOP","T");
  makeSign("SUBWAY",0,5.9,44.6,0,"#57d7ff",11,"CLINIC","+");
  makeSign("ALLEY",-44.6,5.9,0,Math.PI/2,"#ff8a80",11,"BACK STREET","»");

  /* ---------- NORTH: warehouse interior ---------- */
  wallBox(0,-84,52,0.7,7.5,brickMat);
  wallBox(-26,-68,0.7,32,7.5,brickMat);
  wallBox(26,-68,0.7,32,7.5,brickMat);
  wallBox(-21,-52,10,0.7,7.5,brickMat);       /* south wall segments, door gaps at x=-14 and x=14 */
  wallBox(0,-52,24,0.7,7.5,brickMat);
  wallBox(21,-52,10,0.7,7.5,brickMat);
  wallBox(-14,-52,4,0.7,4.2,brickMat,3.3);    /* lintels over doors */
  wallBox(14,-52,4,0.7,4.2,brickMat,3.3);
  var whRoof=mesh(box(53,0.4,33),MAT.darkConc,0,7.7,-68);
  addObstacle(0,-68,26.5,16.5,7.9,7.5);
  [-76,-68,-60].forEach(function(z){
    var sky=mesh(box(30,0.1,2.2),
      new THREE.MeshStandardMaterial({color:0x9fc4e8,emissive:0x4a6a8e,emissiveIntensity:0.9}),
      0,7.45,z);
    sky.castShadow=false;
  });
  makeDoor(14,-52,4,0,"warehouse door",false);
  var whLight=new THREE.PointLight(0xffc98a,16,46,1.8);
  whLight.position.set(0,6.2,-68); whLight.userData.on=85;
  scene.add(whLight); warehouseLights.push(whLight);
  [-18,-6,6,18].forEach(function(x){
    var fix=mesh(box(2.4,0.16,0.5),MAT.blackMetal,x,6.9,-68);
    var tube=mesh(box(2.2,0.08,0.34),
      new THREE.MeshStandardMaterial({color:0xffe2b0,emissive:0xffc98a,emissiveIntensity:2.2}),
      x,6.8,-68);
    tube.castShadow=false;
  });
  shelfUnit(-14,-74,0); shelfUnit(2,-74,0); shelfUnit(16,-66,Math.PI/2);
  shelfUnit(-18,-60,Math.PI/2); shelfUnit(8,-80,0);
  crateStack(-21,-56); crateStack(21,-58); crateStack(-4,-64);
  makeBarrel(-9,-70,true); makeBarrel(12,-58,true); makeBarrel(-22,-80,false,true);
  makeDumpster(23,-76,0.2);
  lootCrate(-21,-81); lootCrate(22,-54);
  station(-22,-68,0,"ammo",Math.PI/2);
  /* generator: boosts turrets + warehouse lights */
  var genG=new THREE.Group(); genG.position.set(20,0,-80); scene.add(genG);
  mesh(box(2.6,1.5,1.5),new THREE.MeshStandardMaterial({color:0x8a6a1e,roughness:0.55,metalness:0.5}),0,0.75,0,genG);
  mesh(box(2.7,0.18,1.6),MAT.blackMetal,0,1.58,0,genG);
  mesh(cyl(0.16,0.16,1.1,10),MAT.steel,0.9,2.1,-0.4,genG);
  var genLampMat=new THREE.MeshStandardMaterial({color:0xff5147,emissive:0xaa1408,emissiveIntensity:1.8});
  mesh(sph(0.13,10),genLampMat,-1.05,1.85,0.55,genG).castShadow=false;
  var genGlow=glowSprite("rgba(255,90,80,.9)",2.2,0.55);
  genGlow.position.set(-1.05,1.85,0.55); genG.add(genGlow);
  addObstacle(20,-80,1.5,0.95,1.7,0);
  addInteract({kind:"generator",x:20,z:-80,y:0,r:3.6,genLampMat:genLampMat,genGlow:genGlow,
    markerColor:"rgba(255,215,94,.95)",state:{on:false},
    label:function(){ return this.state.on?"Generator ONLINE — turrets boosted":"<b>[E]</b> Start generator — boost turrets + lights"; },
    action:function(){
      if (this.state.on){ showKillPop("Generator already running"); return; }
      this.state.on=true; S.G.generatorOn=true;
      warehouseLights.forEach(function(L){ L.intensity=L.userData.on; });
      this.genLampMat.emissive.setHex(0x2a9a1e); this.genLampMat.color.setHex(0x7ee63a);
      this.genGlow.material.opacity=0.25;
      sfx.genStart();
      showZoneToast("Generator Online","Turrets +50% damage, faster fire");
      spawnParticles(sparkPS,20,2,-80,36,0xffd75e,3.4,0.7,-1);
      updateHUD();
    }});

  /* ---------- EAST: parking garage + rooftop deck ---------- */
  var deckY=4.2;
  PLATFORMS.push({x:69,z:0,hw:15,hd:24,y:deckY});
  RAMPS.push({x0:44,x1:54,z:0,hd:5,y0:0,y1:deckY});
  var slab=mesh(box(30,0.36,48),MAT.concrete,69,deckY-0.18,0);
  addObstacle(69,0,15,24,deckY,deckY-0.36);
  /* ramp slab (rotated) */
  var rampLen=Math.hypot(10,deckY);
  var rampMesh=mesh(box(rampLen,0.3,10),MAT.concrete,49,deckY/2-0.15,0);
  rampMesh.rotation.z=Math.atan2(deckY,10);
  [-5.15,5.15].forEach(function(zo){
    for (var seg=0;seg<3;seg++){
      var sx=45.7+seg*3.4, sy=(sx-44)/10*deckY;
      var rail=mesh(box(3.5,0.85,0.24),MAT.concrete,sx,sy+0.42,zo);
      addObstacle(sx,zo,1.75,0.16,sy+0.85,Math.max(0,sy-0.2));
    }
  });
  /* pillars + under-deck */
  [57,69,81].forEach(function(x){ [-18,-6,6,18].forEach(function(z){
    mesh(box(0.9,deckY-0.36,0.9),MAT.darkConc,x,(deckY-0.36)/2,z);
    addObstacle(x,z,0.55,0.55,deckY-0.36,0);
  });});
  wallBox(84.3,0,0.7,48,deckY,MAT.darkConc);          /* east wall under deck */
  wallBox(69,-24.3,30,0.7,deckY,MAT.darkConc);
  wallBox(69,24.3,30,0.7,deckY,MAT.darkConc);
  makeSign("ROOFTOP DECK",69,6.2,-23.6,0,"#7df0dd",12);
  /* parapets on deck (gap at ramp mouth, west z -5..5) */
  wallBox(69,-23.8,30,0.45,1.05,MAT.concrete,deckY);
  wallBox(69,23.8,30,0.45,1.05,MAT.concrete,deckY);
  wallBox(83.8,0,0.45,48,1.05,MAT.concrete,deckY);
  wallBox(54.2,-14.5,0.45,19,1.05,MAT.concrete,deckY);
  wallBox(54.2,14.5,0.45,19,1.05,MAT.concrete,deckY);
  /* deck dressing: parking lines, cars, loot, station, barrels */
  for (var pl2=-20;pl2<=20;pl2+=5){
    var line=new THREE.Mesh(new THREE.PlaneGeometry(0.18,5.4),
      new THREE.MeshBasicMaterial({color:0xb9bcb4,transparent:true,opacity:0.4}));
    line.rotation.x=-Math.PI/2; line.position.set(78,deckY+0.015,pl2); scene.add(line);
  }
  makeCar(76,-14,Math.PI/2,0x5a2a24,false,deckY);
  makeCar(76,10,Math.PI/2+0.08,0x2e4256,true,deckY);
  makeCar(63,18,0.1,0x6b5a2a,false,deckY);
  makeCar(64,-16,Math.PI/2,0x33383e,false,0);
  makeCar(76,4,Math.PI/2,0x4a2e3e,false,0);
  crateStack(58,-20,deckY); crateStack(80,20,0);
  lootCrate(80,-20,deckY); lootCrate(58,20,0);
  station(56,21,deckY,"ammo",0);
  makeBarrel(70,-8,true,false,deckY); makeBarrel(70,14,true,false,0);
  makeBarrel(60,-2,false,true,0);
  var garLight=new THREE.PointLight(0xbfe6ff,0,44,1.8);
  garLight.position.set(69,3.4,0); garLight.userData.on=70;
  scene.add(garLight); FLOODS.garage.push(garLight);
  floodSwitch(55.5,-8,0,"garage","Garage switch");

  /* ---------- SOUTH: subway concourse ---------- */
  wallBox(0,84,48,0.7,7,tealMat);
  wallBox(-24,68,0.7,32,7,tealMat);
  wallBox(24,68,0.7,32,7,tealMat);
  wallBox(-19,52,10,0.7,7,tealMat);
  wallBox(0,52,20,0.7,7,tealMat);
  wallBox(19,52,10,0.7,7,tealMat);
  wallBox(-12,52,4,0.7,3.7,tealMat,3.3);
  wallBox(12,52,4,0.7,3.7,tealMat,3.3);
  mesh(box(49,0.4,33),MAT.darkConc,0,7.2,68);
  addObstacle(0,68,24.5,16.5,7.4,7);
  makeDoor(12,52,4,0,"subway gate",true);
  var subLight=new THREE.PointLight(0x9feaff,34,46,1.8);
  subLight.position.set(0,5.8,68); subLight.userData.on=80;
  scene.add(subLight); FLOODS.subway.push(subLight);
  [-14,0,14].forEach(function(x){ [-1,1].forEach(function(sgn){
    var tube=mesh(box(3.2,0.09,0.3),
      new THREE.MeshStandardMaterial({color:0xd8f4ff,emissive:0x9feaff,emissiveIntensity:2.4}),
      x,6.4,68+sgn*8);
    tube.castShadow=false;
  });});
  [-16,-8,0,8,16].forEach(function(x){
    mesh(cyl(0.42,0.48,7,12),tealMat,x,3.5,62);
    addObstacle(x,62,0.55,0.55,7,0);
    mesh(cyl(0.42,0.48,7,12),tealMat,x,3.5,76);
    addObstacle(x,76,0.55,0.55,7,0);
  });
  /* turnstiles */
  [-6,-3,0,3,6].forEach(function(x){
    mesh(box(0.5,1.05,1.7),MAT.steel,x,0.52,57);
    mesh(box(0.9,0.08,0.08),MAT.cone,x,0.95,57);
    addObstacle(x,57,0.4,0.95,1.1,0);
  });
  /* dead train along the east wall */
  var trainG=new THREE.Group(); trainG.position.set(20.5,0,68); scene.add(trainG);
  var trainMat=new THREE.MeshStandardMaterial({color:0x5a646e,roughness:0.35,metalness:0.8});
  mesh(box(3.1,2.9,26),trainMat,0,1.95,0,trainG);
  mesh(box(3.2,0.5,26.2),MAT.blackMetal,0,0.35,0,trainG);
  mesh(box(3.16,0.55,26.05),new THREE.MeshStandardMaterial({color:0x1e6a8e,roughness:0.5}),0,1.15,0,trainG);
  for (var tw=0;tw<8;tw++){
    var win2=mesh(box(0.06,0.85,1.7),
      new THREE.MeshStandardMaterial({color:0xffd28a,emissive:0xcc8a2e,emissiveIntensity:tw%3?0.25:1.5}),
      -1.58,2.35,-11+tw*3.1,trainG);
    win2.castShadow=false;
  }
  addObstacle(20.5,68,1.75,13.2,3.5,0);
  /* benches */
  [[-14,69],[-4,69],[6,69]].forEach(function(p){
    mesh(box(3.4,0.12,0.7),MAT.wood,p[0],0.55,p[1]);
    mesh(box(3.4,0.5,0.1),MAT.woodDark,p[0],0.95,p[1]+0.32);
    addObstacle(p[0],p[1],1.75,0.45,1.05,0);
  });
  crateStack(-20,80); makeBarrel(-18,58,true); makeBarrel(14,80,true);
  lootCrate(-20,55); lootCrate(16,58);
  station(-21,68,0,"health",Math.PI/2);
  floodSwitch(10,82.5,0,"subway","Concourse switch");

  /* ---------- WEST: alley + shop interior ---------- */
  wallBox(-69,-16,30,20,12,brickMat);        /* north block */
  wallBox(-80,16,8,20,12,brickMat);          /* south block west part */
  wallBox(-52,16,8,20,12,brickMat);          /* south block east part */
  wallBox(-66,23,20,6,12,brickMat);          /* behind shop */
  /* shop room x -76..-56? carved: walls around x -72..-60, z 8..20 */
  wallBox(-72,14,0.6,12,4.6,wallMat);
  wallBox(-60,14,0.6,12,4.6,wallMat);
  wallBox(-66,20,12.6,0.6,4.6,wallMat);
  wallBox(-69.85,8,4.3,0.6,4.6,wallMat);     /* shop front, door gap at x=-66 */
  wallBox(-62.15,8,4.3,0.6,4.6,wallMat);
  wallBox(-66,8,3.4,0.6,1.3,wallMat,3.3);
  mesh(box(13,0.35,13),MAT.darkConc,-66,4.8,14);
  addObstacle(-66,14,6.5,6.5,5,4.6);
  makeDoor(-66,8,3.4,0,"shop door",false);
  var shopLight=new THREE.PointLight(0xffd9a0,26,20,1.8);
  shopLight.position.set(-66,3.6,14); scene.add(shopLight);
  lootCrate(-70,10.5);
  station(-61.5,18.5,0,"health",Math.PI);
  /* alley dressing */
  makeDumpster(-58,-3.4,0.15); makeDumpster(-74,3.6,Math.PI);
  crateStack(-62,3.2); crateStack(-78,-3);
  makeBarrel(-70,-3.8,true); makeBarrel(-82,2.5,true);
  makeBarrel(-56,4,false,true);
  lootCrate(-83,-3.5);
  var alleyLight=new THREE.PointLight(0xffc98a,0,40,1.8);
  alleyLight.position.set(-68,7.5,0); alleyLight.userData.on=85;
  scene.add(alleyLight); FLOODS.alley.push(alleyLight);
  [-58,-68,-78].forEach(function(x){
    var fix=mesh(box(0.5,0.24,0.9),MAT.blackMetal,x,6.6,-5.8);
    var bulb=mesh(box(0.4,0.1,0.7),
      new THREE.MeshStandardMaterial({color:0xffc98a,emissive:0xffa64d,emissiveIntensity:1.8}),
      x,6.45,-5.8);
    bulb.castShadow=false;
  });
  floodSwitch(-54.5,-4.5,0,"alley","Alley switch");

  /* ---------- corner lots ---------- */
  makeCar(62,-62,0.4,0x5a2a24,false); makeCar(-62,-64,1.2,0x2e4256,true);
  makeCar(64,64,2.2,0x3c3f3a,false); makeCar(-64,62,0.2,0x6b5a2a,false);
  makeCar(50,-70,Math.PI/2,0x33383e,false); makeCar(-50,72,0,0x4a2e3e,true);
  crateStack(74,-52); crateStack(-74,-52); crateStack(74,52); crateStack(-38,64);
  makeBarrier(58,-50,0); makeBarrier(-58,-50,Math.PI/2);
  makeBarrier(58,50,Math.PI/2); makeBarrier(-58,50,0);
  makeBarrel(66,-56,true); makeBarrel(-66,56,true);
  makeBarrel(56,66,true); makeBarrel(-56,-66,true);
  makeBarrel(38,-62,false,true); makeBarrel(-38,62,false,true);
  lootCrate(80,-80); lootCrate(-80,-80); lootCrate(80,80); lootCrate(-80,80);
  makeDumpster(48,62,0.4); makeDumpster(-48,-62,1.1);
})();
promptTarget = null;
zoneToastT = 0;
}
