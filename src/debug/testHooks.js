import { keeperState, keeperTick } from "../world/keeper.js";
import { beltState } from "../render/ammoBelt.js";
import { bloodCount, bloodHit, bloodOnScreen, updateBlood } from "../render/blood.js";
import { tagPlayer } from "../entities/player.js";
import { flinchFighter } from "../render/motion.js";
import { groundList } from "../modes/groundGuns.js";
import { gunModels, muzzleFlash } from "../render/guns.js";
import { armsWorn, wearArms } from "../render/reloadRig.js";
import { removeZombie } from "../entities/zombies.js";
import { PLACE } from "../world/place.js";
import { warming } from "../render/warmUp.js";
import { SPAWN_POINTS } from "../game/spawning.js";
import * as inferno from "../modes/infernoLayout";
import * as duneside from "../modes/dunesideLayout";
import * as temple from "../modes/templeLayout";
import { setArena } from "../modes/arena.js";
import { meshBottom } from "../world/walkMesh.js";
import { groundHeightAt } from "../world/zones.js";
import * as THREE from "three";
import { spawnPickup } from "../game/pickups.js";
import { dropCoins } from "../game/coins.js";
import { sharpGuns } from "../render/gunDress.js";
import { holdGun } from "../render/bodies.js";
import { kickFighter, moveFighter, settleFighter } from "../render/motion.js";
import { portrait } from "../render/snapshots.js";
import { netBuildAvatar } from "../net/players.js";
import { nextWave } from "../game/spawning.js";
import { modelNames } from "../render/models.js";
import { menuMusicSeek, menuMusicState } from "../audio/menuMusic.js";
import { heardSteps } from "../net/players.js";
import { flyingCases } from "../render/gunKick.js";
import { endObjective } from "../game/meta.js";
import { bulletHoles, setPaintball, updateBulletHoles } from "../render/bulletHoles.js";
import { solidRay, wallBetween } from "../world/shotWorld.js";
import { shielded } from "../combat/shield.js";
import { mapId } from "../modes/layouts";
import { MOVE } from "../game/movement";
import { bombOnMap, ffaClaim, ffaSpawnAll } from "../modes/ffa.js";
import { S, isPvp } from "../core/state.js";
import { $ } from "../core/utils";
import { AC, fxMix, gunMix, masterGain, mixer, resetMixer, setMixer, uiMix, zombieMix } from "../audio/engine.js";
import { AK_SAMPLE_IDX, GUN_PROFILES, akBuf, akVoices, gunSoundSel, previewGun } from "../audio/gunSounds.js";
import { camera, renderer, scene } from "../render/renderer.js";
import { INTERACT, PLATFORMS, RAMPS, tryInteract } from "../world/zones.js";
import { obstacles } from "../render/renderer.js";
import { collideCircle } from "../game/collision.js";
import { tracers } from "../render/particles.js";
import { WEAPONS } from "../game/state.js";
import { UPGRADES, unlockWeapon } from "../game/upgrades.js";
import { keys, locked, requestLock, resumeGame, toggleMute, updateCursorState } from "../input/input.js";
import { currentSpread, killZombie, switchWeapon } from "../combat/weapons.js";
import { callOrbital, companionShots, decoys, deployDecoy, redeployTurrets, syncCompanions, pickCompanionTarget } from "../entities/companions.js";
import { spawnZombie } from "../game/spawning.js";
import { hurtPlayer } from "../entities/player.js";
import { showKillPop, updateBuffBar } from "../ui/hud.js";
import { gainXP } from "../game/leveling.js";
import { buildMetaUI, buyMeta, checkEvolutions, meta, saveMeta, spawnBoss, startObjective } from "../game/meta.js";
import { NET, NET_VERSION, netSend, netSendStats } from "../net/common.js";
import { netCallout } from "../net/players.js";
import { netCopyToClipboard, netInviteLink } from "../net/lobby.js";
import { netPackCode, netUnpackCode } from "../net/signaling.js";
import { netBroadcastStart, netHostAcceptConn, netHostGame, netJoinGame, netLeaveSession, netManualAcceptAnswer, netManualGenerateInvite, netManualHost, netManualJoin, netStartCoop } from "../net/session.js";
import { netGuestHandleMessage, netHostHandleMessage } from "../net/messages.js";
import { gameOver, startGame } from "../game/flow.js";
import { hitBody } from "../combat/bodyHit.js";
import { liveNades, nadeAreas } from "../combat/grenades.js";
import { redDotState } from "../render/redDot.js";
import { gunIndex } from "../game/arsenal";
import { hiddenTick } from "../game/loop.js";
import { addCoins } from "../game/coins.js";
import { buyShop } from "../ui/shop.js";
import { barricades, placeBarricade } from "../world/barricades.js";


export function netRestart(){
  if (NET.mode==="guest"){
    showKillPop("Waiting for the host to restart the run");
    netSend({t:"restartRequest"});
    return;
  }
  startGame();
  if (NET.mode==="host"){ netBroadcastStart(); ffaSpawnAll(); }
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initDebugTestHooks() {
window.__deadGround={gunSoundSel:gunSoundSel, GUN_PROFILES:GUN_PROFILES,
  previewGun:previewGun, requestLock:requestLock,
  akSampleIdx:AK_SAMPLE_IDX,
  akSampleReady:function(){ return !!akBuf; },
  akVoices:function(){ return akVoices.length; },
  isLocked:function(){ return locked; },
  mixer:function(){
    return {master:mixer.master, guns:mixer.guns, fx:mixer.fx,
      zombies:mixer.zombies, ui:mixer.ui};
  },
  setMixer:setMixer, resetMixer:resetMixer,
  mixerGains:function(){
    if (!AC) return null;
    return {master:masterGain.gain.value, guns:gunMix.gain.value,
      fx:fxMix.gain.value, zombies:zombieMix.gain.value, ui:uiMix.gain.value,
      muted:S.muted};
  }};
window.__deadGround.move=MOVE;
window.__deadGround.state=function(){
  return {mode:S.gameMode, punch:S.G?S.G.punchPitch:0, spray:S.G?S.G.sprayPitch:0, slide:S.G?S.G.slideT:0, holdStill:!!S.holdStill, ffa:S.ffa?JSON.parse(JSON.stringify(S.ffa)):null, wave:S.G?S.G.wave:0,waveSize:S.G?S.G.waveSize:0,hardWave:S.G?S.G.hardWave||0:0,armor:S.player.armor,kills:S.G?S.G.kills:0,level:S.G?S.G.level:0,
    zombies:S.G?S.G.zombies.filter(function(z){return !z.dead;}).length:0,
    types:S.G?S.G.zombies.filter(function(z){return !z.dead;}).map(function(z){return z.type;}):[],
    turrets:S.turrets.length,drones:S.drones.length,medDrones:S.medDrones.length,
    companionShots:companionShots,companionKills:S.G?S.G.companionKills||0:0,
    turretTargets:S.turrets.filter(function(t){return t.target&&!t.target.dead;}).length,
    droneTargets:S.drones.filter(function(d){return d.target&&!d.target.dead;}).length,
    tracersVisible:tracers.filter(function(t){return t.mesh.visible;}).length,
    decoys:decoys.length,zone:S.G?S.G.zone:"",generator:!!(S.G&&S.G.generatorOn),
    locked:locked, mouseSens:S.mouseSens, toSpawn:S.G?S.G.toSpawn:0, zoom:S.G?S.G.zoom:0, nades:S.G?Object.assign({},S.G.nades):null,
    aiming:document.body.classList.contains("aiming"),
    sprinting:!!(S.G&&S.G.sprinting),
    speed:Math.hypot(S.player.vel.x,S.player.vel.z),
    paused:S.paused, leveling:S.leveling, inMenu:S.inMenu, over:!!(S.G&&S.G.over),
    xp:S.G?S.G.xp:0, xpNext:S.G?S.G.xpNext:0, pendingLevels:S.G?S.G.pendingLevels:0,
    time:S.G?S.G.t:0, shots:S.G?S.G.shots:0, hits:S.G?S.G.hits:0,
    ammo:S.G?S.G.ammo.slice():[], reserve:S.G?S.G.reserve.slice():[],
    weaponIdx:S.G?S.G.weapon:-1, ads:S.G?S.G.ads:0, fov:camera.fov,
    spread:S.G?currentSpread():0, reloadT:S.G?S.G.reloadT:0, switchT:S.G?S.G.switchT:0,
    zombieHp:S.G?S.G.zombies.filter(function(z){return !z.dead;})
      .map(function(z){return Math.round(z.hp); }):[],
    yaw:S.player.yaw, pitch:S.player.pitch,
    player:{x:S.player.pos.x,y:S.player.pos.y,z:S.player.pos.z,hp:S.player.hp,
      eyeH:S.player.eyeH, grounded:S.player.grounded, vy:S.player.vy,
      speed:Math.hypot(S.player.vel.x,S.player.vel.z)}, weapon:S.G?WEAPONS[S.G.weapon].id:null,
    unlocked:S.G?S.G.unlocked.slice():[], coresRun:S.G?S.G.coresRun:0,
    coins:S.G?S.G.coins:0, barricadeStock:S.G?S.G.barricadeStock:0, barricades:barricades.length, shopOpen:S.shopOpen,
    metaCores:meta.cores, metaClass:meta.cls, best:meta.best,
    boss:S.G&&S.G.boss?{name:S.G.boss.bossName,hp:S.G.boss.hp,maxhp:S.G.boss.maxhp}:null,
    objective:S.G&&S.G.objective?{kind:S.G.objective.kind,t:S.G.objective.t}:null,
    evolutions:S.G?{plasma:S.G.stats.evoPlasma,blackIce:S.G.stats.evoBlackIce,
      napalmGas:S.G.stats.evoNapalmGas,network:S.G.stats.evoNetwork}:null,
    baseFov:S.baseFov, weather:S.G?S.G.weather:null,
    upgrades:UPGRADES.map(function(u){return u.id;})};
};
window.__deadGround.test={
  /* change the match in play, and what the minimap says about the bomb */
  match:function(fn){ fn(S.ffa); }, barrel:function(){          /* where the barrel ends, what it points at on the screen (0,0 is the crosshair), and where the last tracer began */
    var gm=gunModels[S.G.weapon], end=gm.muzzle.clone(), far=gm.muzzle.clone(); far.z-=13; camera.updateMatrixWorld(true);
    gm.group.localToWorld(end); gm.group.localToWorld(far).project(camera);
    var last=tracers.filter(function(t){ return t.mesh.visible&&t.fly; }).sort(function(a,b){ return a.t-b.t; })[0];
    return {end:end.toArray(),at:[far.x,far.y],flash:muzzleFlash.getWorldPosition(new THREE.Vector3()).toArray(),tracer:last?last.from.toArray():null}; },
  bombOnMap:function(){ return bombOnMap(); }, armsWorn:function(){ return armsWorn(); }, arms:function(who){ wearArms(who,true); }, looks:function(n){ NET.looks=n; },
  /* look at a match map without starting a match */
  arena:function(mode,id){ S.mapId=id; setArena(mode); },
  floor:function(x,z){ return groundHeightAt(x,z,99); }, bottom:meshBottom,
  spot:function(map,a,b){ return map==="c"?[inferno.cellX(a),inferno.cellZ(b)]:map==="d"?[duneside.px(a),duneside.px(b)]:[temple.wx(a),temple.wz(b)]; },
  /* the picture from the buy menu, for any character and gun */
  picture:function(who,gun){ return portrait(netBuildAvatar({color:"#5fd0ff",name:"",hp:100},who),gun,460,860).toDataURL(); },
  /* somebody standing in the world, aiming ahead */
  stand:function(who,x,z,yaw,gun){
    var av=netBuildAvatar({color:"#5fd0ff",name:who,hp:100,x:x,y:0,z:z},who);
    av.plate.sprite.visible=av.flash.visible=av.ring.visible=false; av.group.rotation.y=yaw; settleFighter(av,{weapon:gun,take:holdGun,pitch:0}); return av;
  },
  /* moves them on by `dt`: io as in motion.js */
  act:function(av,dt,io){ io.take=holdGun; moveFighter(av,dt,io); }, kick:kickFighter,
  pickup:spawnPickup, coins:dropCoins,
  where:function(){ var at=function(o){ return o&&o.group.getWorldPosition(new THREE.Vector3()).toArray(); };
    return {turret:at(S.turrets[0]),drone:at(S.drones[0]),med:at(S.medDrones[0]),decoy:at(decoys[0]),supply:S.G.objective?[S.G.objective.x,S.G.objective.y,S.G.objective.z]:null}; },
  models:modelNames, sharp:sharpGuns,
  pose:function(av,pitch,k){ settleFighter(av,{weapon:av.motion.weapon,take:holdGun,pitch:pitch,reload:k===undefined?-1:k},0.6); },
  /* stops a reload this far through (0 to 1) */
  reloadAt:function(k){ S.G.reloadDur=1e4; S.G.reloadT=1e4*(1-k); },
  screenBlood:bloodOnScreen, keeper:keeperState, keeperWait:function(s){ for (;s>0;s-=0.05) keeperTick(0.05); }, belt:beltState, ammo:function(i,n){ S.G.ammo[i]=n; }, bloodCount:bloodCount, blood:updateBlood, tag:function(k){ if (k) tagPlayer(k); return S.player.tag; },
  /* a bullet into somebody's chest or head, flying along x, z */
  hitBy:function(av,x,z,power,head){ var p=av.group.position, d=new THREE.Vector3(x,0,z).normalize(); flinchFighter(av,x,z,power,head); bloodHit(new THREE.Vector3(p.x-d.x*0.14,p.y+(head?1.62:1.25),p.z-d.z*0.14),d,head); },
  attach:function(i,mask){ S.G.stats["att"+i]=mask; },
  /* the gun in your hands with everything on it, seen square from its right side */
  sideOfGun:function(left){
    var g=gunModels[S.G.weapon].group, b=new THREE.Box3().setFromObject(g), c=b.getCenter(new THREE.Vector3()), q=g.getWorldQuaternion(new THREE.Quaternion()), eye=new THREE.OrthographicCamera(-0.75,0.75,0.375,-0.375,0.01,5);
    eye.position.copy(c).add(new THREE.Vector3(left?-2:2,left?1.1:0,0).applyQuaternion(q)); eye.up.set(0,1,0).applyQuaternion(q); eye.lookAt(c); eye.updateMatrixWorld(true);
    var size=renderer.getSize(new THREE.Vector2()); renderer.setSize(1200,600,false); renderer.render(scene,eye); var url=renderer.domElement.toDataURL("image/jpeg",0.9); renderer.setSize(size.x,size.y,false); return url; },
  give:function(id){ var u=UPGRADES.filter(function(x){return x.id===id;})[0];
    if(u&&S.G){ S.G.buffLv[id]=(S.G.buffLv[id]||0)+1; u.apply(S.G.stats); syncCompanions(); updateBuffBar(); } },
  spawn:function(type,x,z){ return spawnZombie(type,[x===undefined?S.player.pos.x+8:x,
    z===undefined?S.player.pos.z:z]); },
  teleport:function(x,z,y,yaw){ S.player.pos.set(x,y||0,z); S.player.vel.set(0,0,0); if (yaw!==undefined) S.player.yaw=yaw; },
  interact:tryInteract, decoy:deployDecoy, orbital:callOrbital,
  redeploy:redeployTurrets, start:startGame,
  boss:function(){ return spawnBoss(); },
  objective:function(kind){ return startObjective(kind); },
  roundTime:function(s){ if (S.ffa&&S.ffa.df) S.ffa.df.t=s; },
  money:function(n){ var m=S.ffa.df.money; Object.keys(m).forEach(function(id){ m[id]=n; }); },
  claim:function(id,weapon,heads){ ffaClaim(id,weapon,heads); },
  onGround:function(){ return groundList(); },
  unlock:function(i){ unlockWeapon(i); },
  switchTo:function(i){ S.G.switchT=0; switchWeapon(i); },
  fire:function(){ S.mouseClicked=true; S.mouseDown=true;
    setTimeout(function(){ S.mouseDown=false; },60); },
  tellHost:netSendStats, trigger:function(on){ if (on&&!S.mouseDown) S.mouseClicked=true; S.mouseDown=!!on; if (on&&!WEAPONS[S.G.weapon].auto) S.mouseClicked=true; },
  giveCores:function(n){ meta.cores+=n; saveMeta(); buildMetaUI(); },
  buy:function(id){ buyMeta(id); },
  setClass:function(c){ meta.cls=c; saveMeta(); buildMetaUI(); },
  evolutions:checkEvolutions,
  addCoins:addCoins, shopBuy:buyShop, atDealer:function(on){ S.atDealer=on!==false; }, build:placeBarricade,
  killAll:function(){ S.G.zombies.slice().forEach(function(z){ if (!z.dead) killZombie(z,{}); }); },
  gainXP:gainXP, hurt:function(n,x,z){ hurtPlayer(n,x,z); },
  camera:function(){ return camera.position.toArray(); },
  renderer:renderer, scene:scene,
  /* one picture from anywhere, whatever the player is doing */
  snap:function(x,y,z,yaw,pitch,fov,w,h){
    var c=new THREE.PerspectiveCamera(fov||74,(w||1120)/(h||630),camera.near,camera.far); c.updateProjectionMatrix(); c.position.set(x,y,z); c.rotation.set(pitch||0,yaw||0,0,"YXZ"); c.updateMatrixWorld(true);
    var size=renderer.getSize(new THREE.Vector2()), ratio=renderer.getPixelRatio(); renderer.setPixelRatio(1); renderer.setSize(w||1120,h||630,false);
    renderer.render(scene,c); var url=renderer.domElement.toDataURL("image/jpeg",0.9), n=[renderer.info.render.calls,renderer.info.render.triangles];
    renderer.setPixelRatio(ratio); renderer.setSize(size.x,size.y,false); return {url:url,calls:n[0],triangles:n[1]}; },
  place:function(){ return PLACE; }, solids:function(){ return {obstacles:obstacles,platforms:PLATFORMS,ramps:RAMPS,interact:INTERACT,spawns:SPAWN_POINTS}; },
  busy:warming,
  /* only these zombies, no wave, and nobody dies: for timing walks */
  calm:function(keep){ S.G.toSpawn=0; S.G.clearT=0; S.G.waveT=0; S.G.objective=null; S.player.hp=S.player.maxhp; S.G.zombies.slice().forEach(function(z){ if (keep.indexOf(z)<0) removeZombie(z.mesh); }); S.G.zombies=keep.slice(); }, collide:function(p,r){ collideCircle(p,r,p.y); return p; }, ground:groundHeightAt,
  holes:function(){ return bulletHoles().map(function(h){ return [h.x,h.y,h.z,h.t]; }); },
  ageHoles:updateBulletHoles, music:menuMusicState, musicSeek:menuMusicSeek,
  ray:solidRay, wallBetween:wallBetween, companionTarget:pickCompanionTarget,
  shield:function(x,y,z,tx,ty,tz){          /* does the nearest armored zombie's shield cover that line? */
    var a=S.G.zombies.filter(function(q){ return q.type==="armored"&&!q.dead; })[0]; a.mesh.group.updateMatrixWorld(true);
    return shielded(a,{x:x,y:y,z:z},{x:tx,y:ty,z:tz}); },
  steps:function(){ return heardSteps; }, cases:flyingCases, paint:setPaintball,
  marks:function(){ return bulletHoles().map(function(h){ return h.paint; }); },
  nextWave:function(){ nextWave(); },
  endMatch:function(){ if (S.ffa) S.ffa.time=0; else gameOver(); },
  bodyHit:function(z,from,dir){ z.mesh.posedAt=0; return hitBody(z.type,z.mesh,new THREE.Vector3(from.x,from.y,from.z),new THREE.Vector3(dir.x,dir.y,dir.z)); },
  nadesLive:liveNades, nadeAreas:nadeAreas, hidden:hiddenTick,
  net3:function(){ return {hold:NET.hold,downed:NET.downed,dead:NET.dead,spec:S.spec,started:NET.started,mode:NET.mode,leveling:S.leveling}; },
  bleedOut:function(){ NET.bleedT=0.01; },
  failObjective:function(){ endObjective(false); },
  zombies:function(){ return S.G.zombies.filter(function(z){ return !z.dead; }).map(function(z){ return [z.type,z.maxhp,z.speed]; }); },
  redDot:redDotState, gun:gunIndex,
  keys:keys
};

/* test hooks */
window.__deadGround.net={
  state:function(){
    return {mode:NET.mode,code:NET.code,myId:NET.myId,slot:NET.mySlot,
      started:NET.started,lobby:NET.lobby,downed:NET.downed,dead:NET.dead,
      ping:Math.round(NET.ping),
      players:Object.keys(NET.players).map(function(id){
        var pl=NET.players[id];
        return {id:id,name:pl.name,slot:pl.slot,x:pl.x,y:pl.y,z:pl.z,
          hp:pl.hp,maxhp:pl.maxhp,downed:!!pl.downed,dead:!!pl.dead,
          level:pl.level,kills:pl.kills||0,weapon:pl.weapon};
      }),
      puppets:Object.keys(NET.puppets).length,
      avatars:Object.keys(NET.avatars).length,
      characters:Object.keys(NET.avatars).map(function(id){ return NET.avatars[id].character; }),
      via:NET.via, welcomed:NET.welcomed,
      transports:JSON.parse(JSON.stringify(NET.transports)),
      invites:NET.invites.map(function(i){
        return {id:i.id,state:i.state,codeLength:i.codeText.length}; })};
  },
  host:netHostGame, join:netJoinGame, startCoop:netStartCoop,
  inviteLink:netInviteLink, copyText:netCopyToClipboard,
  leave:function(){ netLeaveSession(false); },
  /* for tools/netbench.mjs: a connection made by hand, and a player that aims at what is drawn */
  pipe:function(role,conn){
    NET.attempt++;                         /* the real ways in stop trying */
    if (role==="host"){ NET.mode="host"; netHostAcceptConn(conn); return function(m){ netHostHandleMessage(conn,m); }; }
    netJoinGame("BENCH1"); NET.attempt++; NET.mode="guest"; NET.helloSent=true; NET.hostConn=conn; NET.via="bench"; conn.send({t:"hello",name:"Guest",version:NET_VERSION});
    return netGuestHandleMessage;
  },
  drawn:function(){                          /* chests as they are on this screen right now */
    var out=Object.keys(NET.avatars).filter(function(id){ return NET.players[id]&&!NET.players[id].dead; }).map(function(id){ return NET.avatars[id]; });
    if (!isPvp()) out=S.G.zombies.filter(function(z){ return !z.dead; }).map(function(z){ return z.mesh; });
    return out.map(function(r){ var g=r.torsoG||r.hips, v=new THREE.Vector3(0,r.torsoG?0.2:0.3,0); g.updateWorldMatrix(true,false); return g.localToWorld(v).toArray(); });
  },
  steady:function(yaw,pitch){ var G=S.G; S.player.yaw=yaw; S.player.pitch=pitch; ["punchYaw","punchPitch","sprayYaw","sprayPitch","sprayIdx","recoilIdx","spreadBloom"].forEach(function(k){ G[k]=0; }); G.sinceShot=9;
    S.player.vel.set(0,0,0); WEAPONS.forEach(function(w,i){ if (G.ammo[i]<5) G.ammo[i]=30; }); },
  hits:function(){ return {shots:S.G.shots,seen:S.G.shotsHit,reg:NET.reg}; },
  straight:function(){                       /* would a bullet without any spread hit the player in front, and how wide is the spread? */
    var o=new THREE.Vector3(), d=new THREE.Vector3(), cp=Math.cos(S.player.pitch); camera.getWorldPosition(o);
    d.set(-Math.sin(S.player.yaw)*cp,Math.sin(S.player.pitch),-Math.cos(S.player.yaw)*cp);
    var on=Object.keys(NET.avatars).some(function(id){ var av=NET.avatars[id]; return hitBody("man:"+av.character,av,o,d,{exact:true,skip:[av.gunG]}); });
    return [on,currentSpread()]; },
  /* a fighter drawn alone, n by n, seen from `from`, and a bullet through every pixel of that picture */
  shootPicture:function(av,from,n){
    var g=av.group, was=g.parent, s=new THREE.Scene(), rt=new THREE.WebGLRenderTarget(n,n), c=new THREE.PerspectiveCamera(28,1,0.1,50), px=new Uint8Array(n*n*4), shown=[];
    c.position.set(from[0],from[1],from[2]); c.lookAt(g.position.x,g.position.y+0.95,g.position.z); c.updateMatrixWorld(true);
    s.add(g); s.overrideMaterial=new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide}); g.updateMatrixWorld(true); av.posedAt=0;
    g.traverse(function(o){ if (o!==av.skin&&(o.isMesh||o.isSprite)&&o.visible&&!o.layers.isEnabled(30)){ shown.push(o); o.visible=false; } });
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000,1); renderer.clear(); renderer.render(s,c); renderer.readRenderTargetPixels(rt,0,0,n,n,px); renderer.setRenderTarget(null); rt.dispose();
    shown.forEach(function(o){ o.visible=true; });
    var out={both:0,missed:0,phantom:0,edge:0,parts:"",drawn:"",ms:0}, d=new THREE.Vector3(), t0=performance.now();
    for (var y=n-1;y>=0;y--) for (var x=0;x<n;x++){
      d.set((x+0.5)/n*2-1,(y+0.5)/n*2-1,0.5).unproject(c).sub(c.position).normalize();
      var hit=hitBody("man:"+av.character,av,c.position,d,{exact:true,skip:[av.gunG]}), i=(y*n+x)*4, real=px[i]>127;
      out.parts+=hit?hit.part[0]:"."; out.drawn+=real?"#":".";
      if (real&&hit) out.both++; else if (real) out.missed++; else if (hit) out.phantom++;
    }
    out.ms=(performance.now()-t0)/n/n; if (was) was.add(g); return out;
  },
  /* rays over a player from `from`, tried against the hit test and against the meshes as drawn */
  scan:function(from,step,who){
    var av=who||NET.avatars[Object.keys(NET.avatars)[0]], g=av.group, rc=Object.assign(new THREE.Raycaster(),{camera:camera}), o=new THREE.Vector3(from[0],from[1],from[2]), rows=[], both=0, only=0, extra=0;
    g.updateWorldMatrix(true,true); av.posedAt=0;
    var side=new THREE.Vector3(g.position.z-o.z,0,-(g.position.x-o.x)).normalize();
    for (var h=1.95;h>0;h-=step){ var row="";
      for (var x=-0.8;x<=0.8;x+=step){
        var d=new THREE.Vector3(g.position.x,g.position.y+h,g.position.z).addScaledVector(side,x).sub(o).normalize();
        rc.set(o,d);
        var real=rc.intersectObject(av.skin||av.hips,!av.skin).filter(function(q){ var m=q.object, up=m; while (up){ if (up===av.gunG||!up.visible) return false; up=up.parent; } return m.isMesh&&m.material.depthWrite; }).length>0;
        var hit=hitBody("man:"+av.character,av,o,d,{exact:true,skip:[av.gunG]});
        row+=real?(hit?"#":"X"):(hit?"+":"."); if (real&&hit) both++; else if (real) only++; else if (hit) extra++;
      }
      rows.push(row); }
    return {rows:rows,both:both,missed:only,phantom:extra}; },
  put:function(x,z){ Object.keys(NET.players).forEach(function(id){ if (id!==NET.myId){ NET.players[id].x=x; NET.players[id].z=z; } }); },
  noShield:function(){ if (S.ffa) Object.keys(S.ffa.stats).forEach(function(id){ var s=S.ffa.stats[id]; s.shield=0; s.hp=100; }); },
  callout:netCallout,
  manualHost:netManualHost,
  manualInvite:netManualGenerateInvite,
  manualJoin:netManualJoin,
  manualAccept:netManualAcceptAnswer,
  packCode:netPackCode, unpackCode:netUnpackCode,
  /* force transports to fail, to test fallback sequencing */
  blockTransports:function(map){ NET.transportBlock=map||{}; },
  /* loopback/mock transport for protocol tests without a broker */
  mockGuest:function(name){
    var sent=[];
    var conn={open:true,_sent:sent,
      on:function(){},
      send:function(m){ sent.push(m); },
      close:function(){}};
    netHostAcceptConn(conn);
    netHostHandleMessage(conn,{t:"hello",name:name||"Mock",
      version:NET_VERSION});
    return {conn:conn,sent:sent,
      send:function(m){ netHostHandleMessage(conn,m); }};
  }
};


$("startbtn").addEventListener("click",function(){
  if (NET.mode!=="solo") netLeaveSession(true);
  NET.mode="solo";
  S.gameMode=S.menuMode; S.mapId=mapId(S.menuMap,S.gameMode);
  startGame();
});
$("restartbtn").addEventListener("click",netRestart);
$("restartbtn2").addEventListener("click",netRestart);
$("resumebtn").addEventListener("click",function(e){
  if (e.currentTarget) e.currentTarget.blur();
  resumeGame();
  updateCursorState();
});
$("mutebtn").addEventListener("click",toggleMute);
}
