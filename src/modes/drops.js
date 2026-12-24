/* Guns lying on the ground in Bomb Defusal. The host decides who gets one; everybody draws them. */
import * as THREE from "three";
import { scene } from "../render/renderer.js";
import { gunModels } from "../render/guns.js";
import { glowSprite } from "../render/textures.js";

var shown={};

export function drawDrops(list){
  var keep={};
  (list||[]).forEach(function(d){
    keep[d.id]=1;
    if (shown[d.id]) return;
    var g=new THREE.Group(), gun=gunModels[d.gun].group.clone(true);
    gun.traverse(function(c){ if (c.isMesh){ c.visible=true; c.frustumCulled=true; c.castShadow=true; } });
    gun.visible=true; gun.position.set(0,0.05,0); gun.rotation.set(0,0,Math.PI/2); gun.scale.setScalar(1.25);
    g.add(gun);
    var glow=glowSprite("rgba(255,215,120,.9)",0.9,0.3); glow.position.y=0.15; g.add(glow);
    g.position.set(d.x,d.y,d.z); g.rotation.y=d.id*2.4;
    scene.add(g); shown[d.id]=g;
  });
  Object.keys(shown).forEach(function(id){ if (!keep[id]){ scene.remove(shown[id]); delete shown[id]; } });
}
