/* Swaps the world between the ruined city (zombies) and the match maps.
   Collision lists are swapped in place, so everything that reads them follows. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { amb, hemi, moon, obstacles, renderer, scene } from "../render/renderer.js";
import { PLATFORMS, RAMPS } from "../world/zones.js";
import { ashPS } from "../render/particles.js";
import { buildDust } from "./dustMap.js";
import { buildInferno } from "./infernoMap.js";

var city=null, current=null;

var MAPS={
  ffa:{build:buildDust,sky:0x9cc3e6,fog:0xcdbb94,density:0.0035,ground:0x9a7c4c,sun:0xfff0cc},
  defuse:{build:buildInferno,sky:0xa9c6e2,fog:0xd8b891,density:0.0032,ground:0x8a6a52,sun:0xffdfae}
};

function fill(list,items){ list.length=0; items.forEach(function(i){ list.push(i); }); }

function restoreCity(){
  fill(obstacles,city.obstacles); fill(PLATFORMS,city.platforms); fill(RAMPS,city.ramps);
  S.cityObjects.forEach(function(o,i){ o.visible=city.visible[i]; });
  ashPS.points.visible=true;
  current.build().group.visible=false;
  scene.background=city.background;
  scene.fog.color.setHex(city.fogColor); scene.fog.density=city.fogDensity;
  renderer.toneMappingExposure=city.exposure;
  city.lights.forEach(function(s){
    s.l.color.setHex(s.c); if (s.g!==undefined) s.l.groundColor.setHex(s.g); s.l.intensity=s.i; });
  city=null; current=null;
}
export function setArena(mode){
  var map=MAPS[mode]||null;
  if (map===current) return;
  if (current) restoreCity();
  if (!map) return;
  var built=map.build();
  city={obstacles:obstacles.slice(),platforms:PLATFORMS.slice(),ramps:RAMPS.slice(),
    visible:S.cityObjects.map(function(o){ return o.visible; }),
    background:scene.background,fogColor:scene.fog.color.getHex(),fogDensity:scene.fog.density,
    exposure:renderer.toneMappingExposure,
    lights:[hemi,moon,amb].map(function(l){
      return {l:l,c:l.color.getHex(),g:l.groundColor&&l.groundColor.getHex(),i:l.intensity}; })};
  current=map;
  fill(obstacles,built.obstacles); fill(PLATFORMS,built.platforms); fill(RAMPS,built.ramps);
  S.cityObjects.forEach(function(o){ o.visible=false; });
  ashPS.points.visible=false;
  built.group.visible=true;
  scene.background=new THREE.Color(map.sky);
  scene.fog.color.setHex(map.fog); scene.fog.density=map.density;
  renderer.toneMappingExposure=1.0;
  hemi.color.setHex(0xdfeeff); hemi.groundColor.setHex(map.ground); hemi.intensity=1.5;
  moon.color.setHex(map.sun); moon.intensity=2.6;
  amb.color.setHex(0xfff4e0); amb.intensity=0.5;
}
