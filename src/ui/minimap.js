import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { camera, scene } from "../render/renderer.js";
import { groundHeightAt } from "../world/zones.js";
import { _origin, _shootDir } from "../combat/weapons.js";
import { baseFog, clearObjectiveFx, explodeGrenade, flashlight, rain, setBlackout, updateBoss, updateObjective } from "../game/meta.js";
import { updateMusic } from "../audio/music.js";
import { updateWeather } from "../world/weather.js";
import { NET } from "../net/common.js";
import { LANDMARKS } from "../world/services.js";
import { PLACE } from "../world/place.js";

export var minimapT;

export function drawMinimap(){
  var cv=$("minimap"); if (!cv||!S.G) return;
  var g=cv.getContext("2d"), W=cv.width, C=W/2, scale=W/2/92;
  g.clearRect(0,0,W,W);
  g.fillStyle="rgba(10,16,12,0.9)"; g.beginPath(); g.arc(C,C,C-1,0,7); g.fill();
  if (PLACE.outline){
    g.save(); g.beginPath(); g.arc(C,C,C-2,0,7); g.clip();
    var slab=function(r){ g.fillRect(C+r[0]*scale,C+r[1]*scale,(r[2]-r[0])*scale,(r[3]-r[1])*scale); };
    g.fillStyle="rgba(150,150,140,0.16)"; PLACE.roads.forEach(slab);
    g.fillStyle="rgba(205,190,160,0.34)"; PLACE.outline.forEach(slab);
    g.restore();
  }
  g.strokeStyle="rgba(125,240,221,0.25)";
  [30,60,90].forEach(function(r){ g.beginPath(); g.arc(C,C,r*scale,0,7); g.stroke(); });
  function dot(x,z,color,r){
    var px=C+x*scale, py=C+z*scale;
    if (Math.hypot(px-C,py-C)>C-3) return;
    g.fillStyle=color; g.beginPath(); g.arc(px,py,r,0,7); g.fill();
  }
  g.font="900 11px Arial, sans-serif"; g.textAlign="center"; g.textBaseline="middle";
  LANDMARKS.forEach(function(m){
    g.fillStyle=m.color; g.fillText(m.letter,C+m.x*scale,C+m.z*scale);
  });
  S.turrets.forEach(function(t){ dot(t.x,t.z,"#37e0c8",2.4); });
  if (NET.mode!=="solo") Object.keys(NET.players).forEach(function(id){
    if (id===NET.myId) return;
    var pl=NET.players[id];
    dot(pl.x,pl.z,pl.downed?"#ff5147":pl.color,pl.downed?4:3.2);
  });
  S.G.zombies.forEach(function(z){
    if (z.dead) return;
    if (z.boss) dot(z.pos.x,z.pos.z,"#ff5147",5);
    else if (z.type==="screamer") dot(z.pos.x,z.pos.z,"#ff2bd6",3.6);
    else dot(z.pos.x,z.pos.z,"rgba(255,110,90,0.85)",1.8);
  });
  if (S.G.objective&&S.G.objective.kind!=="blackout")
    dot(S.G.objective.x,S.G.objective.z,"#ffd75e",4.5);
  /* player arrow */
  g.save(); g.translate(C+S.player.pos.x*scale,C+S.player.pos.z*scale);
  g.rotate(-S.player.yaw);
  g.fillStyle="#ffffff";
  g.beginPath(); g.moveTo(0,-6); g.lineTo(4,5); g.lineTo(-4,5); g.closePath(); g.fill();
  g.restore();
  g.fillStyle="rgba(232,236,223,0.8)"; g.font="900 10px sans-serif";
  g.fillText("N",C-3,12);
}
export function clearExpansionFx(){
  S.grenades.forEach(function(gr){ scene.remove(gr.mesh); }); S.grenades=[];
  clearObjectiveFx();
  if (S.slamRing){ scene.remove(S.slamRing); S.slamRing=null; }
  $("bossbar").style.display="none";
  $("objective").style.display="none";
  $("killfeed").innerHTML="";
  setBlackout(false);
  scene.fog.density=baseFog;
  rain.visible=false;
}
export function updateExpansion(dt){
  S.G.meleeT=Math.max(0,(S.G.meleeT||0)-dt);
  /* grenades */
  S.grenades=S.grenades.filter(function(gr){
    gr.t+=dt; gr.vy-=13.5*dt;
    gr.x+=gr.vx*dt; gr.y+=gr.vy*dt; gr.z+=gr.vz*dt;
    gr.mesh.position.set(gr.x,gr.y,gr.z);
    gr.mesh.rotation.x+=dt*9;
    var gy=groundHeightAt(gr.x,gr.z,gr.y);
    var hitZombie=!gr.visualOnly&&S.G.zombies.some(function(z){
      return !z.dead&&Math.hypot(z.pos.x-gr.x,z.pos.z-gr.z)<0.8&&
        Math.abs(z.pos.y+1-gr.y)<1.6;
    });
    if (gr.y<=gy+0.12||hitZombie||gr.t>4){ explodeGrenade(gr); return false; }
    return true;
  });
  if (NET.mode!=="guest"){ updateBoss(dt); updateObjective(dt); }
  updateMusic(dt);
  updateWeather(dt);
  /* flashlight follows aim */
  if (S.G.blackout){
    camera.getWorldPosition(_origin);
    camera.getWorldDirection(_shootDir);
    flashlight.position.copy(_origin);
    flashlight.target.position.copy(_origin).addScaledVector(_shootDir,24);
  }
  minimapT-=dt;
  if (minimapT<=0){ minimapT=0.18; drawMinimap(); }
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initUiMinimap() {
/* minimap */
minimapT = 0;
}
