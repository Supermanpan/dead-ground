import { groundTick } from "../modes/groundGuns.js";
import { townTick } from "../modes/arena.js";
import { warming } from "../render/warmUp.js";
import { tuneQuality } from "../render/quality.js";
import { renderTabScreen } from "../ui/tabScreen.js";
import { isPvp } from "../core/state.js";
import { buyMenuTick } from "../modes/buyMenu.js";
import { chargeZeus } from "../modes/ffaBuy.js";
import { ffaTick } from "../modes/ffa.js";
import { S } from "../core/state.js";
import { $, rand } from "../core/utils";
import { camera, renderer, scene } from "../render/renderer.js";
import { fireBarrels } from "../world/props.js";
import { updateInteractables, updateZone } from "../world/zones.js";
import { keeperTick } from "../world/gunStand.js";
import { updateBulletHoles } from "../render/bulletHoles.js";
import { bloodPS, sparkPS, spawnParticles, updateArcs, updateAsh, updateDecals, updateParticles, updateTracers } from "../render/particles.js";
import { animateZombie } from "../entities/zombies.js";
import { viewmodel } from "../render/guns.js";
import { updateCursorState, updateKeyLook } from "../input/input.js";
import { collideCircle } from "./collision.js";
import { updateCompanions } from "../entities/companions.js";
import { updatePickups } from "./pickups.js";
import { updateCoins } from "./coins.js";
import { updatePlayer } from "../entities/player.js";
import { updateZombies } from "../entities/zombieAI.js";
import { updateDmgNumbers, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { menuMusicTick } from "../audio/menuMusic.js";
import { updateExpansion } from "../ui/minimap.js";
import { NET } from "../net/common.js";
import { onHold } from "../net/hold.js";
import { spectateTick } from "../entities/spectate.js";
import { netCharacter, netUpdateSquadHUD } from "../net/players.js";
import { SOLDIER } from "../render/characters.js";
import { soldierArms } from "../render/reloadRig.js";
import { netUpdateGuestWorld } from "../net/sync.js";
import { netTick } from "../net/messages.js";
import { updateDamageDir } from "../ui/damageDir.js";
import { menuZombies, spawnMenuZombies } from "./flow.js";
import { updateCameraAndGun } from "../render/camera.js";

export var last, hudT, menuAngle;

/* The counter above the minimap: pictures drawn in the last half second. */
var frames=0, countedAt=0;
function countFrame(now){
  frames++;
  if (now-countedAt<500) return;
  $("fps").textContent=Math.round(frames*1000/(now-countedAt))+" FPS";
  frames=0; countedAt=now;
}
export function frame(now){
  requestAnimationFrame(frame);
  countFrame(now);
  if (now>last) tick(now,false);
}
/* A hidden tab gets no frames, and the host's tab runs the zombies for everyone. A worker keeps time
   instead: it is not slowed down in the background. Nothing is drawn then. */
var ticker=null;
function keepTime(){
  if (ticker||typeof Worker==="undefined") return;
  try{
    var url=URL.createObjectURL(new Blob(["setInterval(function(){ postMessage(0); },33);"],{type:"text/javascript"}));
    ticker=new Worker(url);
    ticker.onmessage=function(){ if (document.hidden) hiddenTick(performance.now()); };
  }catch(e){ ticker=null; }
}
export function hiddenTick(now){
  if (NET.mode==="solo"||now-last<20) return;
  if (now-last>1000) last=now-1000;
  while (now-last>=20) tick(Math.min(now,last+33),true);
}
function tick(now,unseen){
  var real=(now-last)/1000;
  var dt=Math.min(0.033,real);
  if (!unseen) tuneQuality(real);
  last=now; S.perfNow=now/1000;
  /* nothing is drawn until the shaders are ready; alone, the game waits too */
  if (!unseen&&warming()&&(S.inMenu||NET.mode==="solo")){ if (S.inMenu) netTick(dt); return; }
  try{
    updateCursorState(); buyMenuTick(); menuMusicTick(Math.min(0.25,real));
    /* ambient world life */
    if (!isPvp()||S.inMenu) fireBarrels.forEach(function(fb){
      var fl=0.82+Math.sin(S.perfNow*11+fb.seed)*0.13+Math.sin(S.perfNow*23+fb.seed*2)*0.08;
      fb.light.intensity=26*fl;
      fb.glow.scale.setScalar(2.4*fl);
      if (Math.random()<dt*16)
        spawnParticles(sparkPS,fb.x+rand(-0.16,0.16),(fb.y||0)+1.05,fb.z+rand(-0.16,0.16),
          2,Math.random()<0.5?0xff7a2e:0xffb45e,0.55,0.55,-3.4);
    });
    if (window.__lampLights&&window.__lampLights[1])
      window.__lampLights[1].intensity=Math.random()<0.06?rand(8,30):55;
    updateParticles(bloodPS,dt);
    updateParticles(sparkPS,dt);
    if (!isPvp()||S.inMenu) updateAsh(dt);
    updateTracers(dt);
    updateArcs(dt);
    updateDecals(dt); updateBulletHoles(dt);
    S.tempGlows=S.tempGlows.filter(function(g){
      g.t+=dt;
      g.sprite.material.opacity=Math.max(0,0.92*(1-g.t/g.life));
      if (g.t>=g.life){ scene.remove(g.sprite); g.sprite.material.dispose(); return false; }
      return true;
    });
    if (S.hitmarkT>0){ S.hitmarkT-=dt; if(S.hitmarkT<=0) $("hitmark").style.opacity=0; }
    if (S.killpopT>0){ S.killpopT-=dt; if(S.killpopT<=0) $("killpop").style.opacity=0; }

    if (S.inMenu){
      menuAngle+=dt*0.055;
      camera.position.set(Math.cos(menuAngle)*25,7.5+Math.sin(S.perfNow*0.24)*1.4,
        Math.sin(menuAngle)*25);
      camera.lookAt(0,1.6,0);
      camera.fov=62; camera.updateProjectionMatrix();
      menuZombies.forEach(function(z){
        var dx=z.waypoint.x-z.pos.x, dz=z.waypoint.z-z.pos.z;
        var d=Math.hypot(dx,dz);
        if (d<1.4) z.waypoint.set(rand(-24,24),0,rand(-24,24));
        else{
          z.pos.x+=dx/d*z.speed*0.55*dt;
          z.pos.z+=dz/d*z.speed*0.55*dt;
          collideCircle(z.pos,z.radius);
        }
        z.currentSpeed=z.speed*0.55;
        z.animT+=dt*(1.4+z.currentSpeed*1.9);
        z.mesh.group.position.set(z.pos.x,0,z.pos.z);
        z.mesh.group.rotation.y=Math.atan2(dx,dz);
        animateZombie(z,dt);
      });
    } else if (S.G&&(NET.mode!=="solo"?!onHold():(!S.paused&&!S.leveling))){
      if (!S.G.over){
        S.G.t+=dt;
        updateKeyLook(dt);
        if (!NET.dead) updatePlayer(dt);
        if (isPvp()) ffaTick(dt);
        else {
          spectateTick();
          chargeZeus(dt);
          if (NET.mode==="guest"){
            netUpdateGuestWorld(dt);
            updateCompanions(dt);
          } else {
            updateZombies(dt);
            updateCompanions(dt);
          }
          updateCoins(dt);
          updateInteractables(dt); keeperTick(dt); townTick();
          updateZone(dt);
          updatePickups(dt);
          updateExpansion(dt);
        }
      } else {
        if (!S.G.deathAt) S.G.deathAt=S.perfNow;
        if (!isPvp()){
          if (NET.mode==="guest") netUpdateGuestWorld(dt);
          else updateZombies(dt);
        }
      }
      if (!S.G.over) groundTick(dt);
      netTick(dt);
      soldierArms(netCharacter(NET.myId||"p0")===SOLDIER);      /* your arms match what everyone else sees */
      updateCameraAndGun(dt);
      updateDmgNumbers(dt);
      updateDamageDir(dt);
      hudT+=dt;
      if (hudT>0.2){ hudT=0; updateHUD(); updateWeaponUI(); netUpdateSquadHUD(); renderTabScreen(); }
    } else if (S.G){
      S.mouseClicked=false; S.mouseDown=false; S.nadePull=0;
      netTick(dt);
      updateCameraAndGun(dt);
      updateInteractables(0);
    }
    if (S.inMenu) netTick(dt);
    if (!unseen&&!warming()) renderer.render(scene,camera);
  }catch(err){
    var b=$("errbox");
    b.style.display="block";
    b.textContent="Error: "+(err&&err.message?err.message:err);
    if (window.console) console.error(err);
  }
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initGameLoop() {

/* ============================== main loop ============================== */
spawnMenuZombies();
viewmodel.visible=false;
last = performance.now(); hudT = 0; menuAngle = 0.6;
keepTime();
requestAnimationFrame(frame);
}
