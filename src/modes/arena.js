/* Swaps the world between the ruined city (zombies) and the match maps.
   Collision lists are swapped in place, so everything that reads them follows. */
import { warmUp } from "../render/warmUp.js";
import { S } from "../core/state.js";
import { amb, hemi, moon, obstacles, renderer, scene } from "../render/renderer.js";
import { PLATFORMS, RAMPS } from "../world/zones.js";
import { mirrorSky, skyGlow, skyPicture } from "../render/surfaces.js";
import { ashPS } from "../render/particles.js";
import { buildInferno } from "./infernoMap.js";
import { buildDuneside } from "./dunesideMap.js";
import { buildTemple } from "./templeMap.js";
import { WATER, inRiver, roofed } from "./templeLayout";
import { jungleStop, jungleTick, splash } from "../audio/jungle.js";
import { placed } from "../audio/placed.js";
import { NET } from "../net/common.js";
import { mapId } from "./layouts";
import { useShotWorld } from "../world/shotWorld.js";

var city=null, current=null;

var MAPS={
  defuse:{build:buildInferno,sky:"village",light:0.75,fog:0xd8b891,density:0.0032,ground:0x8a6a52,sun:0xffdfae}
};
var DUNE={build:buildDuneside,sky:"dune",light:0.8,fog:0xdcc9a0,density:0.003,ground:0xa8895a,sun:0xfff2d4};
MAPS["ffa:duneside"]=DUNE;
MAPS["defuse:duneside"]=Object.assign({},DUNE);

var WET={build:buildTemple,sky:"jungle",light:0.85,fog:0xa3b5aa,density:0.0085,ground:0x59633f,sun:0xfff0d2,jungle:true};
MAPS["ffa:temple"]=WET;
MAPS["defuse:temple"]=Object.assign({},WET);

function fill(list,items){ list.length=0; items.forEach(function(i){ list.push(i); }); }

function restoreCity(){
  fill(obstacles,city.obstacles); fill(PLATFORMS,city.platforms); fill(RAMPS,city.ramps);
  S.cityObjects.forEach(function(o,i){ o.visible=city.visible[i]; });
  ashPS.points.visible=true;
  current.build().group.visible=false; useShotWorld(null);
  if (current.jungle) jungleStop();
  scene.background=city.background; scene.environment=skyGlow(city.background); scene.environmentIntensity=city.light; mirrorSky(scene.environment);
  scene.fog.color.setHex(city.fogColor); scene.fog.density=city.fogDensity;
  renderer.toneMappingExposure=city.exposure;
  city.lights.forEach(function(s){
    s.l.color.setHex(s.c); if (s.g!==undefined) s.l.groundColor.setHex(s.g); s.l.intensity=s.i; });
  city=null; current=null;
}
/* Standing in the river of Jungle Temple. */
export function wading(pos){ return !!(current&&current.jungle)&&pos.y<WATER-0.05; }
function toRiver(x,z){                       /* metres to the water, near enough for a sound level */
  for (var r=0;r<=24;r+=3) for (var a=0;a<8;a++) if (inRiver(x+Math.cos(a*0.785)*r,z+Math.sin(a*0.785)*r)) return r;
  return 30;
}
/* Every frame of a match: moving water, rain, jungle sounds and everybody else's splashes. */
export function arenaTick(dt){
  if (!current||!current.jungle) return;
  current.build().tick(dt);
  var eye=S.spec||S.player.pos;
  jungleTick(dt,toRiver(eye.x+36,eye.z+39),roofed(eye.x+36,eye.z+39));
  Object.keys(NET.avatars).forEach(function(id){
    var av=NET.avatars[id], p=av.group.position, pl=NET.players[id], was=av.wetAt;
    av.wetAt={x:p.x,z:p.z};
    if (!was||!pl||pl.dead||!wading(p)){ av.wetWalk=1.5; return; }
    var moved=Math.hypot(p.x-was.x,p.z-was.z);
    if (moved/Math.max(dt,0.001)<3) return;                /* slow and crouched is quiet */
    av.wetWalk=(av.wetWalk||0)-moved;
    if (av.wetWalk<=0){ av.wetWalk=2.5; placed(p.x,p.z,splash); }
  });
}
export function setArena(mode){
  var id=mapId(S.mapId,mode);
  var map=(id==="classic"?MAPS[mode]:MAPS[mode+":"+id])||null;
  if (map===current) return;
  if (current) restoreCity();
  warmUp();
  if (!map) return;
  var built=map.build();
  city={obstacles:obstacles.slice(),platforms:PLATFORMS.slice(),ramps:RAMPS.slice(),
    visible:S.cityObjects.map(function(o){ return o.visible; }),
    background:scene.background,light:scene.environmentIntensity,fogColor:scene.fog.color.getHex(),fogDensity:scene.fog.density,
    exposure:renderer.toneMappingExposure,
    lights:[hemi,moon,amb].map(function(l){
      return {l:l,c:l.color.getHex(),g:l.groundColor&&l.groundColor.getHex(),i:l.intensity}; })};
  current=map;
  fill(obstacles,built.obstacles); fill(PLATFORMS,built.platforms); fill(RAMPS,built.ramps);
  S.cityObjects.forEach(function(o){ o.visible=false; });
  ashPS.points.visible=false;
  built.group.visible=true; useShotWorld(built.group);
  if (built.marks) built.marks.visible=mode==="defuse";
  scene.background=skyPicture(map.sky); scene.environment=skyGlow(scene.background); scene.environmentIntensity=map.light; mirrorSky(scene.environment);
  scene.fog.color.setHex(map.fog); scene.fog.density=map.density;
  renderer.toneMappingExposure=1.0;
  hemi.color.setHex(0xdfeeff); hemi.groundColor.setHex(map.ground); hemi.intensity=1.0;
  moon.color.setHex(map.sun); moon.intensity=3.4;
  amb.color.setHex(0xfff4e0); amb.intensity=0.3;
}
