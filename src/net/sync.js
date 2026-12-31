import { keeperShot } from "../world/keeper.js";
import { mayFire } from "./fireBudget";
import { placedBell } from "../audio/bell.js";
import { squadLevel } from "../game/leveling.js";
import { setHold } from "./hold.js";
import { clearNades } from "../combat/grenades.js";
import { barricades, clearBarricades, syncBarricades } from "../world/barricades.js";
import { addCoins, bankCoins, dropCoins } from "../game/coins.js";
import * as THREE from "three";
import { S } from "../core/state.js";
import { $, REDUCED, clamp, lerp, rand } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { glowSprite } from "../render/textures.js";
import { MAT, box, cyl, mesh, scene, sph } from "../render/renderer.js";
import { barrels } from "../world/props.js";
import { solidRay } from "../world/shotWorld.js";
import { addBulletHole } from "../render/bulletHoles.js";
import { DOORS, FLOODS, INTERACT, groundHeightAt, warehouseLights } from "../world/zones.js";
import { bleed, stain } from "../render/blood.js";
import { addDecal, bloodPS, fireArc, fireTracer, sparkPS, spawnParticles } from "../render/particles.js";
import { removeZombie, animateZombie, buildZombieMesh } from "../entities/zombies.js";
import { flashLight } from "../render/guns.js";
import { WEAPONS } from "../game/state.js";
import { kickFighter } from "../render/motion.js";
import { escapeHtml } from "../input/input.js";
import { _muzzleWorld, makeAcidPoolMesh, shootRay, updateZombieHpBar } from "../combat/weapons.js";
import { aimLaser, buildDrone, buildTurretMesh, decoys, projectiles } from "../entities/companions.js";
import { waveFlavor } from "../game/spawning.js";
import { spawnPickup } from "../game/pickups.js";
import { showKillPop, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { gainXP, showLevelUp } from "../game/leveling.js";
import { baseFog, clearObjectiveFx, feedItem, setBlackout, setObjectiveMarker } from "../game/meta.js";
import { isPvp } from "../core/state.js";
import { placed } from "../audio/placed.js";
import { NET, NET_ZTYPES, netBroadcast, netLocalRecord, netSend, netSendTo, netSyncLocalRecord, netWithGuestCtx } from "./common.js";


/* ---- host snapshot ---- */
export function r2(v){ return Math.round(v*100)/100; }
/* Aim needs finer steps, or it visibly ticks when you watch someone. */
export function r4(v){ return Math.round(v*1e4)/1e4; }
export function netBuildSnapshot(){
  netSyncLocalRecord();
  var players=Object.keys(NET.players).map(function(id){
    var pl=NET.players[id];
    return {id:id,name:pl.name,slot:pl.slot,color:pl.color,
      x:r2(pl.x),y:r2(pl.y),z:r2(pl.z),yaw:r4(pl.yaw||0),pitch:r4(pl.pitch||0),
      vx:r2(pl.vx||0),vz:r2(pl.vz||0),weapon:pl.weapon||0,
      hp:Math.round(pl.hp||0),maxhp:Math.round(pl.maxhp||100),
      armor:Math.round(pl.armor||0),downed:!!pl.downed,dead:!!pl.dead,
      level:pl.level||1,kills:pl.kills||0,away:!!pl.away,
      crouch:!!pl.crouch,grounded:pl.grounded!==false,rl:pl.rl||0,mv:pl.mv||0,
      reviveFrac:r2(NET.reviveProgress[id]||0),
      bleedFrac:r2(pl.bleedFrac||0)};
  });
  var zombies=[];
  S.G.zombies.forEach(function(z){
    if (z.dead&&z.deathT>2.4) return;
    var flags=0;
    if (z.burnStacks>0) flags|=1;
    if (z.frozenT>0) flags|=2;
    if (z.acidStacks>0) flags|=4;
    if (z.stunT>0) flags|=8;
    if (z.dead) flags|=16;
    if (z.attackAnim>0.1) flags|=32;
    if (z.boss) flags|=64;
    if (z.fuseT>0) flags|=128;
    if (z.screamAnim>0) flags|=256;
    zombies.push([z.netId,NET_ZTYPES.indexOf(z.type),
      r2(z.pos.x),r2(z.pos.y),r2(z.pos.z),
      r2(z.mesh.group.rotation.y),r2(clamp(z.hp/z.maxhp,0,1)),flags,
      z.boss?z.bossKind:""]);
  });
  var comps=[];
  function addComps(ownerId,set){
    if (!set) return;
    set.turrets.forEach(function(t,i){
      comps.push([ownerId,"turret",i,r2(t.x),r2(t.y),r2(t.z),r2(t.yaw||0),
        t.target&&!t.target.dead?r2(t.target.pos.x):null,
        t.target&&!t.target.dead?r2(t.target.pos.y+1.3):null,
        t.target&&!t.target.dead?r2(t.target.pos.z):null]);
    });
    set.drones.forEach(function(d,i){
      var p=d.group.position;
      comps.push([ownerId,"drone",i,r2(p.x),r2(p.y),r2(p.z),
        r2(d.group.rotation.y),
        d.target&&!d.target.dead?r2(d.target.pos.x):null,
        d.target&&!d.target.dead?r2(d.target.pos.y+1.3):null,
        d.target&&!d.target.dead?r2(d.target.pos.z):null]);
    });
    set.medDrones.forEach(function(d,i){
      var p=d.group.position;
      comps.push([ownerId,"med",i,r2(p.x),r2(p.y),r2(p.z),
        r2(d.group.rotation.y),null,null,null]);
    });
  }
  addComps(NET.myId,{turrets:S.turrets,drones:S.drones,medDrones:S.medDrones});
  Object.keys(NET.players).forEach(function(id){
    if (id!==NET.myId) addComps(id,NET.players[id].comp);
  });
  var obj=null;
  if (S.G.objective){
    var o=S.G.objective;
    var extra="";
    if (o.kind==="hold") extra=" · "+Math.floor(o.progress)+"/"+o.need+"s held";
    if (o.kind==="nest") extra=" · "+o.remaining+" screamers left";
    if (o.kind==="defend") extra=" · generator "+
      Math.max(0,Math.ceil(o.genHp/o.genMax*100))+"%";
    obj={kind:o.kind,title:o.title,desc:o.desc,
      left:Math.max(0,Math.ceil(o.dur-o.t)),extra:extra,
      x:r2(o.x),y:r2(o.y||0),z:r2(o.z),r:o.r||0};
  }
  return {t:"snap",seq:++NET.seq,lv:[S.G.level,r2(S.G.xp),S.G.xpNext],hold:NET.hold,
    wave:S.G.wave,kills:S.G.kills,
    weather:S.G.weather,blackout:!!S.G.blackout,gen:!!S.G.generatorOn,
    players:players,zombies:zombies,comps:comps,
    boss:S.G.boss&&!S.G.boss.dead?{name:S.G.boss.bossName,
      frac:r2(clamp(S.G.boss.hp/S.G.boss.maxhp,0,1))}:null,
    obj:obj,
    doors:DOORS.map(function(d){ return d.target; }),
    inter:INTERACT.map(function(o){
      return [Math.round(o.cd||0),o.state&&o.state.on?1:0]; }),
    barrels:barrels.map(function(b){ return b.dead?1:0; }),
    bars:barricades.map(function(b){ return [b.id,r2(b.x),r2(b.y),r2(b.z),b.rot]; }),
    pickups:S.G.pickups.map(function(p){
      return [p.netId,p.kind,r2(p.x),r2(p.y||0),r2(p.z)]; }),
    decoys:decoys.map(function(d){ return [r2(d.x),r2(d.y),r2(d.z)]; }),
    pools:S.acidPools.map(function(p){
      return [r2(p.x),r2(p.y||0),r2(p.z),r2(p.r)]; }),
    projs:projectiles.map(function(pr){
      return [r2(pr.x),r2(pr.y),r2(pr.z)]; }),
    grenades:S.grenades.filter(function(gr){ return !gr.visualOnly; })
      .map(function(gr){ return [gr.ownerId||"",r2(gr.x),r2(gr.y),r2(gr.z)]; })
  };
}
export function netApplyInteractState(doors,inter,gen){
  if (doors) DOORS.forEach(function(d,i){
    if (doors[i]!==undefined) d.target=doors[i];
  });
  if (inter) INTERACT.forEach(function(o,i){
    var st=inter[i]; if (!st) return;
    var wasCd=o.cd||0;
    o.cd=st[0]||0;
    if (o.state) o.state.on=!!st[1];
    if (o.kind==="loot"){
      var open=o.cd>0;
      o.lid.rotation.z=open?0.9:0; o.lid.position.x=open?0.45:0;
      o.glow.material.opacity=open?0.08:0.55;
      o.trim.emissiveIntensity=open?0.15:1.6;
      o.marker.material.opacity=open?0.15:0.85;
    } else if (o.kind==="ammostation"||o.kind==="healthstation"){
      var cd=o.cd>0;
      if (o.faceMat) o.faceMat.emissiveIntensity=cd?0.25:1.5;
      if (o.lamp) o.lamp.material.opacity=cd?0.12:0.6;
      o.marker.material.opacity=cd?0.15:0.85;
    } else if (o.kind==="switch"){
      var on=o.state.on;
      FLOODS[o.group].forEach(function(L){ L.intensity=on?L.userData.on:0; });
      if (o.lampMat){ o.lampMat.emissive.setHex(on?0x2a9a1e:0xaa1408);
        o.lampMat.color.setHex(on?0x7ee63a:0xff5147); }
    } else if (o.kind==="bell"){
      o.marker.material.opacity=o.cd>0?0.15:0.85;
      if (o.cd>80&&wasCd<1&&NET.mode==="guest") placedBell(0,-45.6);
    } else if (o.kind==="generator"){
      var gon=o.state.on;
      warehouseLights.forEach(function(L){
        L.intensity=gon?L.userData.on:16; });
      if (o.genLampMat){ o.genLampMat.emissive.setHex(gon?0x2a9a1e:0xaa1408);
        o.genLampMat.color.setHex(gon?0x7ee63a:0xff5147); }
      if (o.genGlow) o.genGlow.material.opacity=gon?0.25:0.55;
    }
  });
  if (S.G&&gen!==undefined) S.G.generatorOn=!!gen;
}
export function netBroadcastInteractState(){
  if (NET.mode!=="host") return;
  netBroadcast({t:"inter",doors:DOORS.map(function(d){ return d.target; }),
    inter:INTERACT.map(function(o){
      return [Math.round(o.cd||0),o.state&&o.state.on?1:0]; }),
    gen:!!(S.G&&S.G.generatorOn)});
}
/* ---- guest snapshot application ---- */
export function netApplySnapshot(msg){
  if (!S.G||NET.mode!=="guest") return;
  if (msg.seq<=NET.lastSnapSeq) return;
  NET.lastSnapSeq=msg.seq;
  NET.teamKills=msg.kills||0;
  if (msg.wave&&msg.wave!==S.G.wave){
    S.G.wave=msg.wave;
    var b=$("wavebanner");
    b.innerHTML="Wave "+S.G.wave+"<small>"+waveFlavor(S.G.wave)+"</small>";
    b.style.opacity=1;
    setTimeout(function(){ b.style.opacity=0; },2300);
  }
  S.G.kills=msg.kills||0;
  if (!isPvp()){ setHold(msg.hold||null); if (msg.lv) squadLevel(msg.lv[0],msg.lv[1],msg.lv[2]); }
  if (msg.weather&&msg.weather!==S.G.weather){
    S.G.weather=msg.weather;
    if (!S.G.blackout) scene.fog.density=S.G.weather==="fog"?0.0135:baseFog;
  }
  if (!!msg.blackout!==!!S.G.blackout) setBlackout(!!msg.blackout);
  S.G.generatorOn=!!msg.gen;
  if (msg.bars) syncBarricades(msg.bars);
  /* roster */
  var seen={};
  (msg.players||[]).forEach(function(sp){
    seen[sp.id]=1;
    if (sp.id===NET.myId){
      var me=netLocalRecord();
      me.kills=sp.kills; me.reviveFrac=sp.reviveFrac;
      return;
    }
    var pl=NET.players[sp.id]||(NET.players[sp.id]={id:sp.id});
    Object.keys(sp).forEach(function(k){ pl[k]=sp[k]; });
  });
  Object.keys(NET.players).forEach(function(id){
    if (id!==NET.myId&&!seen[id]) delete NET.players[id];
  });
  /* boss bar */
  if (msg.boss){
    $("bossname").textContent="☠ "+msg.boss.name+" — WAVE "+S.G.wave;
    $("bossbar").style.display="block";
    $("bossfill").style.width=clamp(msg.boss.frac*100,0,100)+"%";
  } else $("bossbar").style.display="none";
  /* objective */
  var obj=msg.obj;
  var key=obj?obj.kind+"|"+obj.x+"|"+obj.z:"";
  if (key!==NET.snapObjectiveKey){
    NET.snapObjectiveKey=key;
    clearObjectiveFx();
    if (obj&&obj.kind!=="blackout"){
      setObjectiveMarker(obj.x,obj.y,obj.z,
        obj.kind==="nest"?"rgba(255,90,80,.95)":
        obj.kind==="defend"?"rgba(55,224,200,.95)":null,obj.r);
      if (obj.kind==="supply"||obj.kind==="nest"){
        S.objectiveProp=new THREE.Group();
        S.objectiveProp.position.set(obj.x,obj.y,obj.z);
        scene.add(S.objectiveProp);
        if (obj.kind==="supply"){
          mesh(box(1.2,0.9,1.2),MAT.woodDark,0,0.45,0,S.objectiveProp);
          var trim=new THREE.MeshStandardMaterial({color:0xffd75e,
            emissive:0xaa7711,emissiveIntensity:1.8,roughness:0.4});
          mesh(box(1.3,0.16,1.3),trim,0,0.98,0,S.objectiveProp).castShadow=false;
        } else {
          var nest=mesh(sph(1.15,14),new THREE.MeshStandardMaterial({
            color:0x5e1a2a,emissive:0x8a1030,emissiveIntensity:1.1,
            roughness:0.6}),0,0.8,0,S.objectiveProp);
          nest.scale.y=0.75;
        }
      }
    }
  }
  var oel=$("objective");
  if (obj){
    var extra=obj.extra||"";
    if (obj.kind==="supply"){
      var d=Math.hypot(S.player.pos.x-obj.x,S.player.pos.z-obj.z);
      extra=" · "+Math.round(d)+"m away";
    }
    oel.innerHTML="<b>"+escapeHtml(obj.title)+"</b> — "+
      escapeHtml(obj.desc)+" · ⏱ "+obj.left+"s"+extra;
    oel.style.display="block";
    S.G.objective={kind:obj.kind,x:obj.x,y:obj.y,z:obj.z,r:obj.r};
  } else { oel.style.display="none"; S.G.objective=null; }
  netApplyInteractState(msg.doors,msg.inter,msg.gen);
  if (msg.barrels) barrels.forEach(function(b,i){
    b.dead=!!msg.barrels[i];
    b.group.visible=!b.dead;
  });
  NET.snapData=msg;
  netSyncPuppets(msg.zombies||[]);
  netSyncCompProxies(msg.comps||[]);
  netSyncPickupProxies(msg.pickups||[]);
  netSyncDecoyProxies(msg.decoys||[]);
  updateHUD();
}
export function netSyncPuppets(list){
  var seen={};
  list.forEach(function(za){
    var id=za[0]; seen[id]=1;
    var z=NET.puppets[id];
    if (!z){
      var type=NET_ZTYPES[za[1]]||"walker";
      var m=buildZombieMesh(type);
      z={netId:id,type:type,mesh:m,
        pos:new THREE.Vector3(za[2],za[3],za[4]),
        hp:100,maxhp:100,radius:0.42,animT:rand(0,9),seed:rand(0,9),
        headTilt:rand(-0.3,0.3),attackAnim:0,currentSpeed:0,
        burnStacks:0,acidStacks:0,frozenT:0,stunT:0,fuseT:0,screamAnim:0,
        dead:false,deathT:0,deathDir:1,leapState:"",
        tx:za[2],ty:za[3],tz:za[4],tyaw:za[5]};
      if (za[7]&64){ /* boss */
        z.boss=true; z.bossKind=za[8];
        m.group.scale.setScalar(2.05);
        var tint={charger:0x8a2a1a,spitter:0x3d6a1a,summoner:0x4a2a7a}[za[8]];
        if (tint) m.mats.skin.color.setHex(tint);
        m.mats.shirt.color.setHex(0x1a1210);
        var crown=new THREE.Group();
        for (var i=0;i<7;i++){
          var a=i/7*Math.PI*2;
          var spike=mesh(cyl(0.004,0.035,0.34,6),
            new THREE.MeshStandardMaterial({color:0xd8d0b0,roughness:0.4}),
            Math.cos(a)*0.13,0.24,Math.sin(a)*0.13,crown);
          spike.rotation.z=-Math.cos(a)*0.5; spike.rotation.x=Math.sin(a)*0.5;
        }
        crown.position.y=-0.05; m.headG.add(crown);
        var glow=glowSprite("rgba(255,60,40,.85)",3.4,0.55);
        glow.position.y=1.3; m.group.add(glow);
      }
      m.group.position.copy(z.pos);
      m.group.rotation.y=za[5];
      NET.puppets[id]=z;
      S.G.zombies.push(z);
    }
    z.tx=za[2]; z.ty=za[3]; z.tz=za[4]; z.tyaw=za[5];
    z.hp=za[6]*100;
    var flags=za[7];
    z.burnStacks=flags&1?2:0;
    z.frozenT=flags&2?1:0;
    z.acidStacks=flags&4?2:0;
    z.stunT=flags&8?1:0;
    z.fuseT=flags&128?0.5:0;
    z.screamAnim=flags&256?0.8:0;
    if (flags&32) z.attackAnim=Math.max(z.attackAnim,0.3);
    if ((flags&16)&&!z.dead){
      z.dead=true; z.deathT=0;
      z.deathDir=Math.random()<0.5?1:-1;
      z.mesh.hpBg.visible=false; z.mesh.hpFg.visible=false;
      bleed(z.pos.x,z.pos.y+1.1,z.pos.z,24,0x6e120c,3.4,0.8,8);
      stain(z.pos.x,z.pos.z,1.25,z.pos.y);
      if (Math.hypot(S.player.pos.x-z.pos.x,S.player.pos.z-z.pos.z)<42) sfx.kill();
    }
  });
  Object.keys(NET.puppets).forEach(function(id){
    if (!seen[id]){
      var z=NET.puppets[id];
      removeZombie(z.mesh);
      delete NET.puppets[id];
      var ix=S.G.zombies.indexOf(z);
      if (ix>=0) S.G.zombies.splice(ix,1);
    }
  });
}
export function netSyncCompProxies(list){
  var seen={};
  list.forEach(function(ca){
    var key=ca[0]+"|"+ca[1]+"|"+ca[2];
    seen[key]=1;
    var pr=NET.compProxies[key];
    if (!pr){
      if (ca[1]==="turret"){
        var m=buildTurretMesh();
        pr={kind:"turret",group:m.group,head:m.head,flash:m.flash,
          laser:m.laser,lock:m.lock,tx:ca[3],ty:ca[4],tz:ca[5],tyaw:ca[6]};
        pr.group.position.set(ca[3],ca[4],ca[5]);
      } else {
        var d=buildDrone(ca[1]==="med");
        pr={kind:ca[1],group:d.group,rotors:d.rotors,flash:d.flash,
          laser:d.laser,lock:d.lock,tx:ca[3],ty:ca[4],tz:ca[5],tyaw:ca[6]};
        pr.group.position.set(ca[3],ca[4],ca[5]);
      }
      NET.compProxies[key]=pr;
    }
    pr.tx=ca[3]; pr.ty=ca[4]; pr.tz=ca[5]; pr.tyaw=ca[6];
    pr.target=(ca[7]!==null&&ca[7]!==undefined)
      ?{x:ca[7],y:ca[8],z:ca[9]}:null;
  });
  Object.keys(NET.compProxies).forEach(function(key){
    if (!seen[key]){
      var pr=NET.compProxies[key];
      scene.remove(pr.group);
      if (pr.laser) scene.remove(pr.laser);
      if (pr.lock) scene.remove(pr.lock);
      delete NET.compProxies[key];
    }
  });
}
export function netUpdateCompanionProxies(dt){
  Object.keys(NET.compProxies).forEach(function(key){
    var pr=NET.compProxies[key];
    var k=Math.min(1,dt*12);
    pr.group.position.x+=(pr.tx-pr.group.position.x)*k;
    pr.group.position.y+=(pr.ty-pr.group.position.y)*k;
    pr.group.position.z+=(pr.tz-pr.group.position.z)*k;
    if (pr.kind==="turret"){
      if (pr.head) pr.head.rotation.y=pr.tyaw;
      var p=pr.group.position;
      if (pr.target){
        aimLaser(pr.laser,p.x+Math.sin(pr.tyaw),p.y+0.98,p.z+Math.cos(pr.tyaw),
          pr.target.x,pr.target.y,pr.target.z);
        if (pr.lock){ pr.lock.position.set(pr.target.x,pr.target.y+0.55,
          pr.target.z); pr.lock.visible=true; }
      } else {
        if (pr.laser) pr.laser.visible=false;
        if (pr.lock) pr.lock.visible=false;
      }
    } else {
      pr.group.rotation.y=pr.tyaw;
      if (pr.rotors) pr.rotors.forEach(function(r){ r.rotation.z+=dt*42; });
      var p2=pr.group.position;
      if (pr.target&&pr.laser){
        aimLaser(pr.laser,p2.x,p2.y-0.12,p2.z,
          pr.target.x,pr.target.y,pr.target.z);
        if (pr.lock){ pr.lock.position.set(pr.target.x,pr.target.y+0.55,
          pr.target.z); pr.lock.visible=true; }
      } else {
        if (pr.laser) pr.laser.visible=false;
        if (pr.lock) pr.lock.visible=false;
      }
    }
    if (pr.flash) pr.flash.material.opacity=
      Math.max(0,pr.flash.material.opacity-dt*10);
  });
}
export function netSyncPickupProxies(list){
  var seen={};
  list.forEach(function(pa){
    var id=pa[0]; seen[id]=1;
    if (!NET.pickupProxies[id]){
      var before=S.G.pickups.length;
      spawnPickup(pa[2],pa[4],pa[1],pa[3]);
      var p=S.G.pickups[S.G.pickups.length-1];
      if (S.G.pickups.length>before) S.G.pickups.pop();
      p.netId=id; p.requestT=0;
      NET.pickupProxies[id]=p;
    }
  });
  Object.keys(NET.pickupProxies).forEach(function(id){
    if (!seen[id]){
      scene.remove(NET.pickupProxies[id].group);
      delete NET.pickupProxies[id];
    }
  });
}
export function netUpdatePickupProxies(dt){
  Object.keys(NET.pickupProxies).forEach(function(id){
    var p=NET.pickupProxies[id];
    p.t+=dt; p.requestT=Math.max(0,(p.requestT||0)-dt);
    p.group.rotation.y+=dt*1.6;
    p.group.position.y=(p.y||0)+0.55+Math.sin(S.perfNow*3+p.x)*0.09;
    if (!NET.downed&&!NET.dead&&p.requestT<=0&&
        Math.hypot(S.player.pos.x-p.x,S.player.pos.z-p.z)<1.6&&
        Math.abs(S.player.pos.y-(p.y||0))<2.6){
      p.requestT=0.8;
      netSend({t:"pickup",id:p.netId});
    }
  });
}
export function netSyncDecoyProxies(list){
  var seen={};
  list.forEach(function(da,i){
    var key="d"+i; seen[key]=1;
    var pr=NET.decoyProxies[key];
    if (!pr){
      var g=new THREE.Group(); scene.add(g);
      var holo=new THREE.MeshStandardMaterial({color:0x37e0c8,transparent:true,
        opacity:0.5,emissive:0x1a8a7a,emissiveIntensity:1.4,roughness:0.3,
        depthWrite:false});
      var torso=mesh(cyl(0.24,0.17,0.62,12),holo,0,1.18,0,g); torso.scale.z=0.7;
      mesh(sph(0.15,12),holo,0,1.72,0,g);
      [-0.13,0.13].forEach(function(xo){
        mesh(cyl(0.075,0.055,0.85,8),holo,xo,0.45,0,g); });
      var ring=new THREE.Mesh(new THREE.TorusGeometry(0.85,0.035,8,28),
        new THREE.MeshBasicMaterial({color:0x37e0c8,transparent:true,
          opacity:0.8,blending:THREE.AdditiveBlending,depthWrite:false}));
      ring.rotation.x=Math.PI/2; ring.position.y=0.06; g.add(ring);
      pr={group:g,holo:holo,ring:ring};
      NET.decoyProxies[key]=pr;
    }
    pr.group.position.set(da[0],da[1],da[2]);
  });
  Object.keys(NET.decoyProxies).forEach(function(key){
    if (!seen[key]){
      scene.remove(NET.decoyProxies[key].group);
      delete NET.decoyProxies[key];
    }
  });
}
export function netClearGuestWorld(){
  clearNades();
  Object.keys(NET.puppets).forEach(function(id){
    removeZombie(NET.puppets[id].mesh);
  });
  NET.puppets={};
  if (S.G) S.G.zombies=[];
  clearBarricades();
  Object.keys(NET.compProxies).forEach(function(key){
    var pr=NET.compProxies[key];
    scene.remove(pr.group);
    if (pr.laser) scene.remove(pr.laser);
    if (pr.lock) scene.remove(pr.lock);
  });
  NET.compProxies={};
  Object.keys(NET.pickupProxies).forEach(function(id){
    scene.remove(NET.pickupProxies[id].group);
  });
  NET.pickupProxies={};
  Object.keys(NET.decoyProxies).forEach(function(key){
    scene.remove(NET.decoyProxies[key].group);
  });
  NET.decoyProxies={};
  NET.poolProxies.forEach(function(m){ scene.remove(m); });
  NET.poolProxies=[];
  NET.projProxies.forEach(function(m){ scene.remove(m); });
  NET.projProxies=[];
  NET.grenadeProxies.forEach(function(m){ scene.remove(m); });
  NET.grenadeProxies=[];
  NET.lastSnapSeq=-1; NET.snapObjectiveKey="";
  S.acidPools.forEach(function(p){ scene.remove(p.mesh); });
  S.acidPools=[];
}
/* ---- guest world tick: puppets, pools, projectiles, grenades ---- */
export function netUpdateGuestWorld(dt){
  S.G.zombies.forEach(function(z){
    var ox=z.pos.x, oz=z.pos.z;
    var dx=z.tx-z.pos.x, dy=z.ty-z.pos.y, dz=z.tz-z.pos.z;
    var dist=Math.hypot(dx,dz);
    if (dist>14){ z.pos.set(z.tx,z.ty,z.tz); }
    else {
      var k=Math.min(1,dt*10);
      z.pos.x+=dx*k; z.pos.y+=dy*Math.min(1,dt*12); z.pos.z+=dz*k;
    }
    var dyaw=((z.tyaw-z.mesh.group.rotation.y+Math.PI*3)%(Math.PI*2))-Math.PI;
    z.mesh.group.rotation.y+=dyaw*Math.min(1,dt*10);
    var moved=dt>0?Math.hypot(z.pos.x-ox,z.pos.z-oz)/dt:0;
    z.currentSpeed=lerp(z.currentSpeed||0,moved,Math.min(1,dt*8));
    z.attackAnim=Math.max(0,z.attackAnim-dt);
    var skin=z.mesh.mats.skin, shirt=z.mesh.mats.shirt;
    if (z.frozenT>0){ skin.emissive.setHex(0x1d4a5e); shirt.emissive.setHex(0x14384a); }
    else if (z.burnStacks>0){ skin.emissive.setHex(0x571f04); shirt.emissive.setHex(0x401604);
      if (Math.random()<dt*18) spawnParticles(sparkPS,
        z.pos.x+rand(-0.25,0.25),z.pos.y+rand(0.5,1.6),z.pos.z+rand(-0.25,0.25),
        2,0xff7a2e,0.9,0.42,-3.2);
    }
    else if (z.acidStacks>0){ skin.emissive.setHex(0x1e4208); shirt.emissive.setHex(0x163006); }
    else { skin.emissive.copy(skin.userData.glow); shirt.emissive.copy(shirt.userData.glow); }
    z.animT+=dt*(1.4+z.currentSpeed*1.9)*(z.frozenT>0||z.stunT>0?0.12:1);
    if (!z.dead) z.mesh.group.position.copy(z.pos);
    animateZombie(z,dt);
    if (!z.dead) updateZombieHpBar(z);
  });
  /* groans from nearest puppet */
  NET.groanT-=dt;
  if (NET.groanT<=0){
    NET.groanT=rand(1.8,4.4);
    var nd=1e9;
    S.G.zombies.forEach(function(z){
      if (z.dead) return;
      nd=Math.min(nd,Math.hypot(z.pos.x-S.player.pos.x,z.pos.z-S.player.pos.z));
    });
    if (nd<30) sfx.groan(clamp(0.16-nd*0.004,0.015,0.16));
  }
  var snap=NET.snapData||{};
  /* acid pools */
  var pools=snap.pools||[];
  while (NET.poolProxies.length<pools.length)
    NET.poolProxies.push(makeAcidPoolMesh(0,0,0));
  NET.poolProxies.forEach(function(m,i){
    if (i<pools.length){
      m.visible=true;
      m.position.set(pools[i][0],pools[i][1]+0.03,pools[i][2]);
      m.scale.setScalar((pools[i][3]||1.9)/2.3);
      m.material.opacity=0.42+Math.sin(S.perfNow*5+i)*0.08;
    } else m.visible=false;
  });
  /* spitter projectiles */
  var projs=snap.projs||[];
  while (NET.projProxies.length<projs.length){
    var pm=new THREE.Mesh(sph(0.17,10),new THREE.MeshStandardMaterial({
      color:0x7ee63a,emissive:0x3d8a12,emissiveIntensity:2.2,roughness:0.3}));
    pm.add(glowSprite("rgba(126,230,58,.9)",1.15,0.75));
    scene.add(pm); NET.projProxies.push(pm);
  }
  NET.projProxies.forEach(function(m,i){
    if (i<projs.length){ m.visible=true;
      m.position.set(projs[i][0],projs[i][1],projs[i][2]); }
    else m.visible=false;
  });
  /* other players' grenades */
  var grens=(snap.grenades||[]).filter(function(gr){
    return gr[0]!==NET.myId; });
  while (NET.grenadeProxies.length<grens.length){
    var gm=new THREE.Mesh(sph(0.11,10),new THREE.MeshStandardMaterial({
      color:0x4a5232,roughness:0.4,metalness:0.5,
      emissive:0xff7a2e,emissiveIntensity:0.7}));
    gm.add(glowSprite("rgba(255,150,60,.9)",0.8,0.8));
    scene.add(gm); NET.grenadeProxies.push(gm);
  }
  NET.grenadeProxies.forEach(function(m,i){
    if (i<grens.length){ m.visible=true;
      m.position.set(grens[i][1],grens[i][2],grens[i][3]); }
    else m.visible=false;
  });
  /* decoy flicker + strike rings + markers */
  Object.keys(NET.decoyProxies).forEach(function(key){
    var pr=NET.decoyProxies[key];
    pr.ring.rotation.z+=dt*2.4;
    pr.holo.opacity=0.42+Math.sin(S.perfNow*17)*0.1;
  });
  NET.strikeProxies=NET.strikeProxies.filter(function(stk){
    stk.t-=dt;
    stk.ring.scale.setScalar(1+Math.sin(S.perfNow*16)*0.05);
    stk.beam.material.opacity=0.35+0.4*(1-stk.t/0.95);
    if (stk.t<=0){ scene.remove(stk.ring); scene.remove(stk.beam);
      return false; }
    return true;
  });
  NET.markers=NET.markers.filter(function(mk){
    mk.t+=dt;
    mk.sprite.material.opacity=clamp(1-mk.t/4,0,1)*0.95;
    mk.ring.material.opacity=clamp(1-mk.t/4,0,1)*0.9;
    mk.ring.scale.setScalar(1+mk.t*0.35);
    if (mk.t>4){ scene.remove(mk.sprite); scene.remove(mk.ring);
      return false; }
    return true;
  });
}
/* ---- fx + rewards on guests ---- */
/* Where somebody else's tracer ends on a wall, leave the hole they made. */
function markWall(from,to){
  var dx=to[0]-from[0], dy=to[1]-from[1], dz=to[2]-from[2], len=Math.hypot(dx,dy,dz);
  if (!(len>0.5)) return;
  var hit=solidRay({x:from[0],y:from[1],z:from[2]},{x:dx/len,y:dy/len,z:dz/len},len+0.4);
  if (hit&&hit.t>len-0.4) addBulletHole(from[0]+dx/len*hit.t,from[1]+dy/len*hit.t,from[2]+dz/len*hit.t,hit,0.07);
}
export function netApplyFx(fx){
  if (!S.G) return;
  var d=Math.hypot(S.player.pos.x-(fx.x||0),S.player.pos.z-(fx.z||0));
  if (fx.kind==="keeper") keeperShot(fx.to[0],fx.to[1],fx.to[2]);
  else if (fx.kind==="tracer"){
    var from=new THREE.Vector3(fx.from[0],fx.from[1],fx.from[2]), av=NET.avatars[fx.by], tip;
    if (av&&av.group.visible){                 /* out of the barrel you see in their hands */
      tip=av.flash.getWorldPosition(new THREE.Vector3());
      if (tip.distanceTo(from)<3) from=tip;
    }
    fireTracer(from,new THREE.Vector3(fx.to[0],fx.to[1],fx.to[2]),fx.color||0xffd98a,
      {width:fx.width||(isPvp()?2:1.4),life:isPvp()?0.24:0.16,opacity:0.92});
    markWall(fx.from,fx.to);
  } else if (fx.kind==="arc"){
    var savedMode=NET.mode;
    fireArc(new THREE.Vector3(fx.from[0],fx.from[1],fx.from[2]),
      new THREE.Vector3(fx.to[0],fx.to[1],fx.to[2]));
  } else if (fx.kind==="boom"){
    spawnParticles(sparkPS,fx.x,fx.y,fx.z,54,0xff9a3d,8,0.7,4,3);
    spawnParticles(bloodPS,fx.x,fx.y,fx.z,26,0x2c2c2c,3.6,1.1,-1.2,2);
    var glow=glowSprite("rgba(255,140,50,1)",(fx.r||5)*1.4,0.95);
    glow.position.set(fx.x,fx.y,fx.z); scene.add(glow);
    S.tempGlows.push({sprite:glow,t:0,life:0.34});
    flashLight.position.set(fx.x,fx.y+1,fx.z); flashLight.intensity=110;
    addDecal(fx.x,fx.z,2.2,groundHeightAt(fx.x,fx.z,fx.y));
    if (d<70) sfx.boom();
    if (!REDUCED&&d<30) S.G.shake=Math.min(1,S.G.shake+clamp(1-d/30,0.05,0.7));
  } else if (fx.kind==="splash"){
    var g2=glowSprite("rgba(255,150,60,.9)",(fx.r||1.5)*1.5,0.8);
    g2.position.set(fx.x,fx.y,fx.z); scene.add(g2);
    S.tempGlows.push({sprite:g2,t:0,life:0.22});
    spawnParticles(sparkPS,fx.x,fx.y,fx.z,14,fx.color||0xff8a3d,4.5,0.4,3);
  } else if (fx.kind==="void"){
    var g3=glowSprite("rgba(170,100,255,.95)",4.6,0.9);
    g3.position.set(fx.x,fx.y,fx.z); scene.add(g3);
    S.tempGlows.push({sprite:g3,t:0,life:0.3});
    spawnParticles(sparkPS,fx.x,fx.y,fx.z,30,0xb46bff,4.6,0.5,0);
    if (d<45) sfx.voidProc();
  } else if (fx.kind==="strike"){
    var ring=new THREE.Mesh(new THREE.TorusGeometry(3.4+(fx.lv||1)*0.7,0.09,8,40),
      new THREE.MeshBasicMaterial({color:0xff5147,transparent:true,opacity:0.9,
        blending:THREE.AdditiveBlending,depthWrite:false}));
    ring.rotation.x=Math.PI/2; ring.position.set(fx.x,fx.y+0.15,fx.z);
    scene.add(ring);
    var beam=glowSprite("rgba(255,90,80,.95)",5,0.7);
    beam.position.set(fx.x,fx.y+2.2,fx.z); scene.add(beam);
    NET.strikeProxies.push({ring:ring,beam:beam,t:0.95});
    sfx.orbitalWarn();
  }
}
export function netApplyReward(msg){
  if (!S.G) return;
  if (msg.cores) S.G.coresRun+=msg.cores;
  if (msg.bank) bankCoins();
  if (msg.coins){
    if (msg.at&&!NET.dead) dropCoins(msg.at[0],msg.at[2],msg.coins,msg.at[1]);
    else addCoins(msg.coins);
  }
  if (msg.barricade) S.G.barricadeStock+=msg.barricade;
  if (msg.xp) gainXP(msg.xp);
  if (msg.heal&&!NET.downed&&!NET.dead)
    S.player.hp=Math.min(S.player.maxhp,S.player.hp+msg.heal);
  if (msg.armor) S.player.armor+=msg.armor;
  if (msg.ammoReserve){
    S.G.reserve[0]+=msg.ammoReserve[0]||0;
    S.G.reserve[1]+=msg.ammoReserve[1]||0;
  }
  if (msg.ammoFrac) WEAPONS.forEach(function(w,i){
    if (S.G.unlocked[i]&&S.G.reserve[i]!==Infinity)
      S.G.reserve[i]+=Math.round(w.reserve*msg.ammoFrac);
  });
  if (msg.overdrive) S.G.overdriveT=msg.overdrive;
  if (msg.legendary){
    S.G.pendingLegendary=true;
    setTimeout(function(){
      if (!S.G||S.G.over||S.leveling) return;
      if (S.G.pendingLegendary){ S.G.pendingLegendary=false;
        S.G.legendaryDraft=true; showLevelUp(); }
    },900);
  }
  if (msg.pop) showKillPop(msg.pop);
  updateHUD(); updateWeaponUI();
}
/* ---- host: guest action handlers ---- */
function tally(ok,why){ var r=NET.reg; r.got++; if (ok) r.ok++; else r.why[why]=(r.why[why]||0)+1; }
export function netHostHandleShot(pl,msg){
  if (!S.G||S.G.over||pl.dead) return;          /* downed players may still shoot */
  var wi=msg.weapon|0;
  if (wi<0||wi>=WEAPONS.length) return;
  var w=WEAPONS[wi];
  if (w.melee||w.grenade) return;
  if (pl.unlocked&&!pl.unlocked[wi]) return;
  var now=S.perfNow;
  /* akimbo, adrenaline and overdrive all speed a gun up */
  var rate=w.rate*(pl.stats?pl.stats.rateMul:1)*(w.id==="pistol"&&pl.stats&&pl.stats.akimbo?2.4:1.7);
  if (!mayFire(NET.shotBudget,pl.id+"|"+wi,now,rate)){ if (!isPvp()) tally(0,"too soon"); return; }
  var origin=new THREE.Vector3(msg.origin[0],msg.origin[1],msg.origin[2]);
  var eyeDist=Math.hypot(origin.x-pl.x,origin.z-pl.z);
  if (eyeDist>3.2||Math.abs(origin.y-(pl.y+1.62))>2.6){
    origin.set(pl.x,pl.y+1.62,pl.z);
  }
  var dirs=(msg.dirs||[]).slice(0,(w.pellets||1)+1);
  if (!dirs.length) return;
  var fx=-Math.sin(pl.yaw||0), fz=-Math.cos(pl.yaw||0);
  _muzzleWorld.set(pl.x+fx*0.7,pl.y+1.45,pl.z+fz*0.7);
  var arm=NET.avatars[pl.id];                  /* from the barrel you see in their hands */
  if (arm&&!pl.downed) arm.flash.getWorldPosition(_muzzleWorld);
  var total={hits:0,head:false,kill:false,dmg:0,point:null};
  netWithGuestCtx(pl,function(){
    dirs.forEach(function(da,n){
      var dir=new THREE.Vector3(da[0],da[1],da[2]);
      if (dir.lengthSq()<0.01) return;
      dir.normalize();
      var s=shootRay(origin,dir,w,Array.isArray(msg.on)&&!isPvp()?(Array.isArray(msg.on[n])?msg.on[n]:[]).slice(0,12):null);
      if (s){ total.hits+=s.hits; total.head=total.head||s.head;
        total.kill=total.kill||s.kill; total.dmg+=s.dmg;
        if (s.point) total.point=s.point; }
    });
  });
  if (!isPvp()) tally(total.hits,"missed");
  if (total.hits>0) netSendTo(pl.id,{t:"hitconf",head:total.head,
    kill:total.kill,dmg:Math.round(total.dmg),point:total.point});
  netBroadcast({t:"shotfx",id:pl.id,weapon:wi,
    x:_muzzleWorld.x,y:_muzzleWorld.y,z:_muzzleWorld.z},pl.id);
  netShotHeard(pl.id,w,pl.x,pl.z);
}
/* Someone else fired: light up their gun and play it from where they stand. */
export function netShotHeard(id,w,x,z){
  netFlashAvatar(id);
  var eye=S.spec||S.player.pos;
  if (w&&sfx[w.sfx]&&Math.hypot(eye.x-x,eye.z-z)<(isPvp()?90:58)) placed(x,z,sfx[w.sfx]);
}
export function netFlashAvatar(id){
  var av=NET.avatars[id];
  if (av){ av.flash.material.opacity=1; av.flash.scale.setScalar(1.1); kickFighter(av); }
}
export function netHostHandleInteract(pl,msg){
  if (!S.G||S.G.over||pl.downed||pl.dead) return;
  var o=INTERACT[msg.idx|0];
  if (!o||o.local) return;
  var d=Math.hypot(pl.x-o.x,pl.z-o.z);
  if (d>o.r+1.6||Math.abs(pl.y-(o.y||0))>3.2) return;
  if (o.kind==="door"||o.kind==="switch"||o.kind==="generator"||(o.kind==="bell"&&!(o.cd>0))){
    o.action();
    feedItem(pl.name+" used the "+o.kind,"obj");
    netBroadcastInteractState();
    return;
  }
  if (o.cd>0){
    netSendTo(pl.id,{t:"reward",pop:o.kind==="loot"
      ?"Crate empty — restocking":"Station recharging"});
    return;
  }
  if (o.kind==="loot"){
    o.cd=55;
    var roll=Math.random(), reward={t:"reward"};
    if (roll<0.3&&pl.hp<pl.maxhp*0.92){
      reward.heal=45; reward.pop="Loot: +45 health";
    } else if (roll<0.58){
      reward.ammoReserve=[150,30]; reward.pop="Loot: ammo cache";
    } else if (roll<0.76){
      reward.armor=40; reward.pop="Loot: +40 armor";
    } else if (roll<0.9){
      reward.overdrive=20; reward.pop="Loot: OVERDRIVE 20s";
    } else { reward.xp=12; reward.pop="Loot: +3 XP"; }
    sfx.pickup();
    spawnParticles(sparkPS,o.x,(o.y||0)+1,o.z,26,0x37e0c8,3,0.6,-1);
    netSendTo(pl.id,reward);
  } else if (o.kind==="ammostation"){
    o.cd=45;
    netSendTo(pl.id,{t:"reward",ammoReserve:[180,36],
      pop:"Reserve ammo refilled"});
    sfx.pickup();
  } else if (o.kind==="healthstation"){
    if (pl.hp>=pl.maxhp){
      netSendTo(pl.id,{t:"reward",pop:"Health already full"});
      return;
    }
    o.cd=45;
    netSendTo(pl.id,{t:"reward",heal:65,pop:"+65 health"});
    sfx.pickup();
  }
  netApplyInteractState(null,INTERACT.map(function(x){
    return [Math.round(x.cd||0),x.state&&x.state.on?1:0]; }),null);
  netBroadcastInteractState();
}
export function netHostHandlePickup(pl,msg){
  if (!S.G||S.G.over||pl.downed||pl.dead) return;
  for (var i=0;i<S.G.pickups.length;i++){
    var p=S.G.pickups[i];
    if (p.netId!==msg.id) continue;
    if (Math.hypot(pl.x-p.x,pl.z-p.z)>2.4||
        Math.abs(pl.y-(p.y||0))>3) return;
    if (p.kind==="medkit"&&pl.hp>=pl.maxhp&&p.t<20) return;
    scene.remove(p.group);
    S.G.pickups.splice(i,1);
    sfx.pickup();
    netSendTo(pl.id,p.kind==="medkit"
      ?{t:"reward",heal:38,pop:"+38 health"}
      :{t:"reward",ammoFrac:0.4,pop:"Ammo picked up"});
    return;
  }
}
