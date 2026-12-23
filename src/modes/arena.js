/* Swaps the world between the ruined city (zombies) and Dustbowl (free-for-all).
   Collision lists are swapped in place, so everything that reads them follows. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { amb, hemi, moon, obstacles, renderer, scene } from "../render/renderer.js";
import { PLATFORMS, RAMPS } from "../world/zones.js";
import { ashPS } from "../render/particles.js";
import { buildDust } from "./dustMap.js";

var city=null;

function fill(list,items){ list.length=0; items.forEach(function(i){ list.push(i); }); }

export function setArena(mode){
  var wantDust=mode==="ffa";
  if (wantDust===!!city) return;
  var dust=buildDust();
  if (wantDust){
    city={obstacles:obstacles.slice(),platforms:PLATFORMS.slice(),ramps:RAMPS.slice(),
      visible:S.cityObjects.map(function(o){ return o.visible; }),
      background:scene.background,fogColor:scene.fog.color.getHex(),fogDensity:scene.fog.density,
      exposure:renderer.toneMappingExposure,
      lights:[hemi,moon,amb].map(function(l){
        return {l:l,c:l.color.getHex(),g:l.groundColor&&l.groundColor.getHex(),i:l.intensity}; })};
    fill(obstacles,dust.obstacles); fill(PLATFORMS,dust.platforms); fill(RAMPS,dust.ramps);
    S.cityObjects.forEach(function(o){ o.visible=false; });
    ashPS.points.visible=false;
    dust.group.visible=true;
    scene.background=new THREE.Color(0x9cc3e6);
    scene.fog.color.setHex(0xcdbb94); scene.fog.density=0.0035;
    renderer.toneMappingExposure=1.0;
    hemi.color.setHex(0xdfeeff); hemi.groundColor.setHex(0x9a7c4c); hemi.intensity=1.5;
    moon.color.setHex(0xfff0cc); moon.intensity=2.6;
    amb.color.setHex(0xfff4e0); amb.intensity=0.5;
    return;
  }
  fill(obstacles,city.obstacles); fill(PLATFORMS,city.platforms); fill(RAMPS,city.ramps);
  S.cityObjects.forEach(function(o,i){ o.visible=city.visible[i]; });
  ashPS.points.visible=true;
  dust.group.visible=false;
  scene.background=city.background;
  scene.fog.color.setHex(city.fogColor); scene.fog.density=city.fogDensity;
  renderer.toneMappingExposure=city.exposure;
  city.lights.forEach(function(s){
    s.l.color.setHex(s.c); if (s.g!==undefined) s.l.groundColor.setHex(s.g); s.l.intensity=s.i; });
  city=null;
}
