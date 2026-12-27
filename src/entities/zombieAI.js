import { PLACE } from "../world/place.js";
import { difficulty } from "../game/difficulty";
import { nadeLure, nadeSlow } from "../combat/grenades.js";
import * as THREE from "three";
import { S } from "../core/state.js";
import { clamp, lerp, rand } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { scene } from "../render/renderer.js";
import { barrels } from "../world/props.js";
import { pathStep, pathTick } from "./paths.js";
import { groundHeightAt } from "../world/zones.js";
import { bloodPS, sparkPS, spawnParticles } from "../render/particles.js";
import { removeZombie, animateZombie } from "./zombies.js";
import { collideCircle } from "../game/collision.js";
import { barricadeNear, damageBarricade } from "../world/barricades.js";
import { damageZombie, explodeZombie, killZombie, updateZombieHpBar } from "../combat/weapons.js";
import { decoys, spitProjectile } from "./companions.js";
import { wallBetween } from "../world/shotWorld.js";
import { BREATHER, batchSize, spawnInterval, waveTimeLimit } from "../game/waves";
import { farGates, hordeCap, nextWave, spawnCluster, squadScale } from "../game/spawning.js";
import { showKillPop, spawnDmgNumber } from "../ui/hud.js";
import { announce, feedItem } from "../game/meta.js";
import { NET, netAllPlayerPositions, netBlizzardSlow, netHurtPlayerById, netPlayerCount, netZombieTarget } from "../net/common.js";


/* ============================== zombie update ============================== */
/* The next step on a map with floors. Big ones keep to broad ways while those lead there. */
function wayTo(z,goal,tight){
  var wide=z.radius>0.5&&PLACE.nav.wide;
  return wide&&wide.leads(goal.id,goal)&&wide.step(goal.id,z.pos,goal,tight)||PLACE.nav.step(goal.id,z.pos,goal,tight);
}
/* A boss is a metre wide each way. Where houses can be entered it squeezes through their doors, or they would be a safe place. */
export function girth(z){ return PLACE.nav?Math.min(z.radius,0.66):z.radius; }
function ringing(){ return !!PLACE.bell&&S.perfNow<PLACE.bell.until; }
export function updateZombies(dt){
  var st=S.G.stats;
  /* spawning */
  S.G.waveT+=dt;
  var alive=S.G.zombies.filter(function(z){ return !z.dead; }).length;
  /* next wave: shortly after this one is cleared, or when it has dragged on */
  S.G.clearT=(S.G.toSpawn<=0&&alive<=1)?S.G.clearT+dt:0;
  if (S.G.clearT>BREATHER||S.G.waveT>waveTimeLimit(S.G.wave)) nextWave();
  S.G.spawnT-=dt;
  var progress=1-S.G.toSpawn/S.G.waveSize;
  if (S.G.spawnT<=0&&S.G.toSpawn>0&&alive<hordeCap()){
    S.G.spawnT=spawnInterval(S.G.wave,progress,squadScale());
    var batch=Math.min(S.G.toSpawn,batchSize(S.G.wave));
    spawnCluster(batch,farGates(2)); S.G.toSpawn-=batch;
  }
  /* from wave 4, one surge halfway through: a chunk of the wave all at once */
  if (!S.G.surged&&S.G.wave>=4&&progress>0.5){
    S.G.surged=true;
    var rush=Math.min(S.G.toSpawn,Math.round(S.G.waveSize*0.25));
    if (rush>0){
      announce("HORDE SURGE","They pour in from the gates");
      feedItem("Horde surge");
      sfx.groan(0.14); setTimeout(function(){ sfx.groan(0.12); },260);
      spawnCluster(rush,farGates(2)); S.G.toSpawn-=rush;
    }
  }
  /* groans */
  S.G.groanT-=dt;
  if (S.G.groanT<=0){
    S.G.groanT=rand(1.6,4.2);
    var near=S.G.zombies.filter(function(z){ return !z.dead; })
      .sort(function(a,b){
        return Math.hypot(a.pos.x-S.player.pos.x,a.pos.z-S.player.pos.z)-
               Math.hypot(b.pos.x-S.player.pos.x,b.pos.z-S.player.pos.z);
      })[0];
    if (near){
      var nd=Math.hypot(near.pos.x-S.player.pos.x,near.pos.z-S.player.pos.z);
      if (nd<30) sfx.groan(clamp(0.16-nd*0.004,0.015,0.16));
    }
  }
  /* acid pools */
  S.acidPools=S.acidPools.filter(function(p){
    p.t+=dt;
    p.mesh.material.opacity=0.5*(1-p.t/p.life);
    if (Math.random()<dt*14)
      spawnParticles(bloodPS,p.x+rand(-p.r,p.r)*0.8,(p.y||0)+0.15,p.z+rand(-p.r,p.r)*0.8,
        2,0x7ee63a,0.7,0.5,-1.6);
    if (p.dps>0) S.G.zombies.forEach(function(z){
      if (!z.dead&&Math.hypot(z.pos.x-p.x,z.pos.z-p.z)<p.r&&
          Math.abs(z.pos.y-(p.y||0))<2.4)
        damageZombie(z,p.dps*dt,{});
    });
    if (p.playerDps){
      p.tickT=(p.tickT||0)+dt;
      if (p.tickT>0.5){
        p.tickT=0;
        netAllPlayerPositions().forEach(function(pp){
          if (!pp.downed&&!pp.dead&&
              Math.hypot(pp.x-p.x,pp.z-p.z)<p.r&&
              Math.abs(pp.y-(p.y||0))<2.4)
            netHurtPlayerById(pp.id,p.playerDps*0.5*difficulty(S.difficulty).damage,p.x,p.z);
        });
      }
    }
    if (p.t>=p.life){ scene.remove(p.mesh); return false; }
    return true;
  });

  if (PLACE.nav){
    var prey=netAllPlayerPositions().filter(function(p){ return !p.dead; }).concat(ringing()?[PLACE.bell]:[]);
    PLACE.nav.tick(S.perfNow,prey);
    if (S.G.zombies.some(function(z){ return !z.dead&&z.radius>0.5; })) PLACE.nav.wide.tick(S.perfNow,prey);
  }
  else pathTick(S.perfNow,netAllPlayerPositions().filter(function(p){ return !p.dead; }).concat([{id:"ramp",x:43.2,z:0}]));
  S.G.zombies.forEach(function(z){
    if (z.dead){
      animateZombie(z,dt);
      return;
    }
    /* ---- status ticks ---- */
    if (z.burnStacks>0){
      z.burnT-=dt;
      damageZombie(z,z.burnDps*z.burnStacks*dt,
        {ownerId:z.burnOwner||null,stats:z.burnStats||null});
      if (z.dead) return;
      if (Math.random()<dt*22)
        spawnParticles(sparkPS,z.pos.x+rand(-0.25,0.25),z.pos.y+rand(0.5,1.6),z.pos.z+rand(-0.25,0.25),
          2,Math.random()<0.5?0xff7a2e:0xffb45e,0.9,0.42,-3.2);
      if (st.wildfire&&Math.random()<dt*2.2){
        S.G.zombies.forEach(function(o){
          if (!o.dead&&o!==z&&o.burnStacks===0&&
              Math.hypot(o.pos.x-z.pos.x,o.pos.z-z.pos.z)<2.6){
            o.burnStacks=1; o.burnT=3; o.burnDps=z.burnDps;
            o.burnOwner=z.burnOwner; o.burnStats=z.burnStats;
            spawnParticles(sparkPS,o.pos.x,1.1,o.pos.z,8,0xff7a2e,1.8,0.4,-2);
          }
        });
      }
      if (z.burnT<=0) z.burnStacks=0;
    }
    if (z.acidStacks>0){
      z.acidT-=dt;
      damageZombie(z,z.acidDps*z.acidStacks*dt,
        {ownerId:z.acidOwner||null,stats:z.acidStats||null});
      if (z.dead) return;
      if (Math.random()<dt*10)
        spawnParticles(bloodPS,z.pos.x+rand(-0.25,0.25),z.pos.y+rand(0.6,1.5),z.pos.z+rand(-0.25,0.25),
          2,0x7ee63a,0.6,0.5,4);
      if (z.acidT<=0) z.acidStacks=0;
    }
    z.chillT-=dt; if (z.chillT<=0) z.chillStacks=0;
    z.frozenT=Math.max(0,z.frozenT-dt);
    z.stunT=Math.max(0,z.stunT-dt);
    z.flashT=Math.max(0,z.flashT-dt);
    /* tint by status */
    var skin=z.mesh.mats.skin, shirt=z.mesh.mats.shirt;
    if (z.flashT>0){ skin.emissive.setHex(0x5a1408); shirt.emissive.setHex(0x3d0d05); }
    else if (z.frozenT>0){ skin.emissive.setHex(0x1d4a5e); shirt.emissive.setHex(0x14384a); }
    else if (z.burnStacks>0){ skin.emissive.setHex(0x571f04); shirt.emissive.setHex(0x401604); }
    else if (z.acidStacks>0){ skin.emissive.setHex(0x1e4208); shirt.emissive.setHex(0x163006); }
    else { skin.emissive.copy(skin.userData.glow); shirt.emissive.copy(shirt.userData.glow); }

    /* ---- movement + special behaviors ---- */
    z.buffT=Math.max(0,z.buffT-dt);
    z.screamAnim=Math.max(0,z.screamAnim-dt);
    var tp=netZombieTarget(z);
    var pdx=tp.x-z.pos.x, pdz=tp.z-z.pos.z;
    var pDist=Math.hypot(pdx,pdz)||0.001;
    /* target: nearest decoy draws aggro, else nearest living player,
       routed through zone portals */
    var tx=tp.x, tz=tp.z, targetDecoy=null;
    decoys.forEach(function(dc){
      if (dc.hp<=0) return;
      var dd=Math.hypot(dc.x-z.pos.x,dc.z-z.pos.z);
      if (dd<32&&(dd<pDist||pDist>7)&&
          (!targetDecoy||dd<Math.hypot(targetDecoy.x-z.pos.x,targetDecoy.z-z.pos.z))){
        tx=dc.x; tz=dc.z; targetDecoy=dc;
      }
    });
    var lure=targetDecoy?null:nadeLure(z.pos);
    if (lure){ tx=lure.x; tz=lure.z; targetDecoy=lure; }
    if (!targetDecoy&&PLACE.nav){
      /* a map with floors above each other: the pathfinder knows the stairs */
      var held=z.caughtT>0; z.caughtT=z.stuckT>0.25?0.8:Math.max(0,(z.caughtT||0)-dt);
      var goal=ringing()&&!(pDist<5&&Math.abs(tp.y-z.pos.y)<2)?PLACE.bell:tp;
      var next=goal===tp&&pDist<1.6&&Math.abs(tp.y-z.pos.y)<1.5?null:wayTo(z,goal,held);
      z.lastT=(z.lastT||0)+dt;
      if (z.lastT>4){                                 /* wedged for four seconds: on to the next free spot */
        if (z.lastX!==undefined&&Math.hypot(z.pos.x-z.lastX,z.pos.z-z.lastZ)<0.7&&pDist>4&&z.frozenT<=0&&z.stunT<=0){
          var spot=wayTo(z,goal,true);
          if (spot&&spot.length>2&&!barricadeNear(z.pos.x,z.pos.z,z.pos.y,z.radius+0.6)) z.pos.set(spot[0],spot[2],spot[1]);
        }
        z.lastT=0; z.lastX=z.pos.x; z.lastZ=z.pos.z;
      }
      if (next){ tx=next[0]; tz=next[1]; }
    } else if (!targetDecoy){
      /* the garage roof is a floor of its own, reached by the ramp in the middle of its west side */
      var up=z.pos.y>3, high=tp.y>3&&tp.x>44, rampFoot=[43.2,0], rampTop=[55.5,0];
      var climbing=z.pos.x>43.5&&z.pos.x<54.6&&Math.abs(z.pos.z)<5&&z.pos.y>0.2;
      var way=null, caught=z.caughtT>0; z.caughtT=z.stuckT>0.25?0.8:Math.max(0,(z.caughtT||0)-dt);
      if (high){
        if (up||climbing) way=climbing?rampTop:null;
        else {                                       /* round to the foot, then straight up */
          way=Math.hypot(rampFoot[0]-z.pos.x,rampFoot[1]-z.pos.z)<2.5||(z.pos.x>43&&z.pos.x<46&&Math.abs(z.pos.z)<4.6)?rampTop:pathStep("ramp",z.pos.x,z.pos.z,rampFoot[0],rampFoot[1],caught);
        }
      } else if (climbing) way=rampFoot;
      else if (up) way=z.pos.x<57&&Math.abs(z.pos.z)<4.4?rampFoot:rampTop;
      else if (pDist>1.6) way=pathStep(tp.id,z.pos.x,z.pos.z,tp.x,tp.z,caught);
      /* wedged into a corner for four seconds: put it on the next bit of open ground */
      z.lastT=(z.lastT||0)+dt;
      if (z.lastT>4){
        var stood=z.lastX!==undefined&&Math.hypot(z.pos.x-z.lastX,z.pos.z-z.lastZ)<0.7&&pDist>4&&!up&&!climbing&&z.frozenT<=0&&z.stunT<=0;
        var free=stood&&pathStep(high?"ramp":tp.id,z.pos.x,z.pos.z,high?rampFoot[0]:tp.x,high?rampFoot[1]:tp.z,true);
        if (free&&!barricadeNear(z.pos.x,z.pos.z,z.pos.y,z.radius+0.6)){ z.pos.x=free[0]; z.pos.z=free[1]; }
        z.lastT=0; z.lastX=z.pos.x; z.lastZ=z.pos.z;
      }
      if (way){ tx=way[0]; tz=way[1]; }
    }
    var dx=tx-z.pos.x, dz=tz-z.pos.z;
    var dist=Math.hypot(dx,dz)||0.001;
    var slow=1-z.chillStacks*0.11;
    slow*=netBlizzardSlow(z)*nadeSlow(z.pos);
    if (z.frozenT>0||z.stunT>0) slow=0;
    var speed=z.speed*slow*(z.buffT>0?1.38:1);
  if (z.boss&&z.chargeState) speed=0;
    if (z.type==="exploder"&&pDist<9) speed*=1.3;
    z.currentSpeed=lerp(z.currentSpeed,speed,dt*6);
    var holdMove=false, backAway=false;
    var canAct=z.frozenT<=0&&z.stunT<=0&&!S.G.over;
    /* SPITTER: keep range, lob acid */
    if (z.type==="spitter"&&canAct&&!targetDecoy){
      z.spitT-=dt;
      /* no line of sight: walk round the wall instead of spitting into it */
      var sees=!wallBetween(z.pos.x,z.pos.y+1.45,z.pos.z,tp.x,tp.y+1.2,tp.z);
      if (sees&&pDist<10) backAway=true;
      else if (sees&&pDist<17) holdMove=true;
      if (sees&&z.spitT<=0&&pDist>5&&pDist<26&&Math.abs(tp.y-z.pos.y)<7){
        z.spitT=rand(2.4,3.2);
        z.attackAnim=0.42;
        spitProjectile(z,tp);
      }
    }
    /* EXPLODER: fuse up close, beeping faster */
    if (z.type==="exploder"&&canAct){
      var fuseDist=targetDecoy?Math.hypot(targetDecoy.x-z.pos.x,targetDecoy.z-z.pos.z):pDist;
      if (z.fuseT>0){
        z.fuseT-=dt;
        z.beepT-=dt;
        if (z.beepT<=0){ z.beepT=Math.max(0.07,z.fuseT*0.32); sfx.beep(z.fuseT<0.35); }
        holdMove=true;
        if (z.fuseT<=0){
          z.hp=0;
          killZombie(z,{exploded:true});
          explodeZombie(z,null);
          animateZombie(z,dt);
          return;
        }
      } else if (fuseDist<2.8&&Math.abs(tp.y-z.pos.y)<3){
        z.fuseT=0.78; z.beepT=0;
        sfx.beep(false);
      }
    }
    /* LEAPER: crouch telegraph, then pounce */
    if (z.type==="leaper"&&canAct&&!targetDecoy){
      z.leapT-=dt;
      if (z.leapState==="windup"){
        holdMove=true;
        z.windT-=dt;
        if (z.windT<=0){
          z.leapState="air";
          var lead=0.55;
          var lx=tp.x+(tp.vx||0)*lead-z.pos.x;
          var lz=tp.z+(tp.vz||0)*lead-z.pos.z;
          var ld=Math.hypot(lx,lz)||1;
          var flight=clamp(ld/11,0.45,0.95);
          z.leapVx=lx/flight; z.leapVz=lz/flight;
          z.leapVy=0.5*14.5*flight+((tp.y-z.pos.y)/flight);
          sfx.leap();
          z.attackAnim=0.42;
        }
      } else if (z.leapState==="air"){
        holdMove=true;
        z.leapVy-=14.5*dt;
        z.pos.x+=z.leapVx*dt; z.pos.z+=z.leapVz*dt; z.pos.y+=z.leapVy*dt;
        var gy=groundHeightAt(z.pos.x,z.pos.z,z.pos.y);
        if (z.pos.y<=gy&&z.leapVy<0){
          z.pos.y=gy; z.leapState=""; z.leapT=rand(2.8,4);
          spawnParticles(bloodPS,z.pos.x,gy+0.2,z.pos.z,16,0x8a8d88,2.6,0.45,6);
          if (pDist<2.1&&Math.abs(tp.y-gy)<2.4)
            netHurtPlayerById(tp.id,z.dmg*rand(0.9,1.2),z.pos.x,z.pos.z);
        }
      } else if (z.leapT<=0&&pDist>5&&pDist<13.5&&Math.abs(tp.y-z.pos.y)<3){
        z.leapState="windup"; z.windT=0.55;
        sfx.groan(0.1);
      }
    }
    /* SCREAMER: buff the pack + call a mini-surge */
    if (z.type==="screamer"&&canAct){
      z.screamT-=dt;
      if (z.screamT<=0){
        z.screamT=rand(8,11);
        var nearby=S.G.zombies.filter(function(o){
          return !o.dead&&o!==z&&Math.hypot(o.pos.x-z.pos.x,o.pos.z-z.pos.z)<17;
        });
        if (pDist<30){
          z.screamAnim=1.6; z.attackAnim=0.42;   /* the sound and screen shake follow screamAnim */
          nearby.forEach(function(o){ o.buffT=4.5; });
          spawnParticles(sparkPS,z.pos.x,z.pos.y+1.7,z.pos.z,36,0xffffff,4.5,0.6,0);
          spawnDmgNumber(new THREE.Vector3(z.pos.x,z.pos.y+2.2,z.pos.z),"SCREAM!",{crit:true});
          var aliveNow=S.G.zombies.filter(function(o){ return !o.dead; }).length;
          if (aliveNow<hordeCap()+4){
            showKillPop("The screamer calls more of them");
            spawnCluster(Math.min(2+Math.floor(S.G.wave/3),7),farGates(1));
          }
        } else z.screamT=1;
      }
    }
    var wobble=z.type==="runner"||z.type==="stalker"?0.05:0.16;
    var around=!targetDecoy&&(tx!==tp.x||tz!==tp.z);      /* following a path: no swaying into the wall */
    var ang=Math.atan2(dx,dz)+Math.sin(S.perfNow*0.9+z.seed*3)*(around?0.03:wobble);
    /* STALKER: flank wide until close */
    if (z.type==="stalker"&&!targetDecoy&&!around&&pDist>6)
      ang+=z.sideSign*clamp((pDist-6)/14,0,1)*0.85;
    var mx=Math.sin(ang), mz=Math.cos(ang);
    if (backAway){ mx=-Math.sin(Math.atan2(pdx,pdz)); mz=-Math.cos(Math.atan2(pdx,pdz)); }
    var reach=z.radius+0.42+0.55;
    z.attackAnim=Math.max(0,z.attackAnim-dt);
    z.atkT-=dt;
    var targetDist=targetDecoy?dist:pDist;
    var sameLevel=Math.abs(z.pos.y-tp.y)<2.3;
    /* a barricade in the way gets torn down */
    var wall=null;
    if (canAct&&z.leapState!=="air"&&!(targetDist<=reach+0.25&&sameLevel)){
      var near=barricadeNear(z.pos.x,z.pos.z,z.pos.y,z.radius+0.3);
      if (near&&(near.x-z.pos.x)*mx+(near.z-z.pos.z)*mz>0) wall=near;
    }
    if (wall){
      if (z.atkT<=0){
        z.atkT=z.type==="runner"||z.type==="stalker"?0.62:0.92;
        z.attackAnim=0.42;
        damageBarricade(wall,z.boss?z.dmg*4:z.dmg*(z.type==="brute"?2:1));
      }
    } else if (z.leapState!=="air"){
      if ((dist>reach||backAway||(around&&!(targetDist<=reach+0.25&&sameLevel)))&&speed>0&&!holdMove){
        var ox=z.pos.x, oz=z.pos.z;
        z.pos.x+=mx*speed*dt;
        z.pos.z+=mz*speed*dt;
        collideCircle(z.pos,girth(z),z.pos.y);
        var moved=Math.hypot(z.pos.x-ox,z.pos.z-oz);
        if (moved<speed*dt*0.35){
          z.stuckT+=dt;
          z.pos.x+=-mz*z.sideSign*speed*dt*1.15;
          z.pos.z+=mx*z.sideSign*speed*dt*1.15;
          collideCircle(z.pos,girth(z),z.pos.y);
          if (z.stuckT>1.6){ z.sideSign*=-1; z.stuckT=0; }
        } else z.stuckT=0;
      } else if (targetDist<=reach+0.25&&canAct&&(targetDecoy||sameLevel)){
        if (z.atkT<=0){
          z.atkT=z.type==="runner"||z.type==="stalker"?0.62:0.92;
          z.attackAnim=0.42;
          if (targetDecoy){
            if (targetDist<reach+0.9){
              targetDecoy.hp-=z.dmg*1.6;
              spawnParticles(sparkPS,targetDecoy.x,targetDecoy.y+1.2,targetDecoy.z,
                6,0x37e0c8,2,0.35,2);
            }
          } else if (pDist<reach+0.75){
            netHurtPlayerById(tp.id,z.dmg*rand(0.85,1.15),z.pos.x,z.pos.z);
            var thorns=tp.stats?tp.stats.thorns:st.thorns;
            if (thorns>0) damageZombie(z,thorns,
              {ownerId:tp.id,stats:tp.stats||null});
          }
        }
      }
      z.pos.y=groundHeightAt(z.pos.x,z.pos.z,z.pos.y);
    }
    z.mesh.group.position.set(z.pos.x,z.pos.y,z.pos.z);
    z.mesh.group.rotation.y=Math.atan2(targetDecoy?dx:pdx,targetDecoy?dz:pdz);
    z.animT+=dt*(1.4+z.currentSpeed*1.9)*(z.frozenT>0||z.stunT>0?0.12:1);
    animateZombie(z,dt);
    updateZombieHpBar(z);
  });
  /* separation */
  var zs=S.G.zombies;
  for (var i=0;i<zs.length;i++){
    var a=zs[i]; if (a.dead) continue;
    for (var j=i+1;j<zs.length;j++){
      var b=zs[j]; if (b.dead) continue;
      var ddx=b.pos.x-a.pos.x, ddz=b.pos.z-a.pos.z;
      var min=a.radius+b.radius+0.04, d2=ddx*ddx+ddz*ddz;
      if (d2<min*min&&d2>0.0001&&Math.abs(a.pos.y-b.pos.y)<1.9){          /* not through the floor */
        var d=Math.sqrt(d2), push=(min-d)/d*0.3;
        a.pos.x-=ddx*push; a.pos.z-=ddz*push;
        b.pos.x+=ddx*push; b.pos.z+=ddz*push;
      }
    }
    /* don't overlap any player */
    netAllPlayerPositions().forEach(function(pp){
      var pdx=pp.x-a.pos.x, pdz=pp.z-a.pos.z;
      var pd=Math.hypot(pdx,pdz), pmin=a.radius+0.42+0.18;
      if (pd<pmin&&pd>0.001&&Math.abs(a.pos.y-pp.y)<2.3){
        a.pos.x=pp.x-pdx/pd*pmin;
        a.pos.z=pp.z-pdz/pd*pmin;
      }
    });
  }
  /* remove long-dead */
  S.G.zombies=S.G.zombies.filter(function(z){
    if (z.dead&&z.deathT>4.6){ removeZombie(z.mesh); return false; }
    return true;
  });
  /* barrel respawns */
  barrels.forEach(function(b){
    if (b.dead){
      b.respawnT-=dt;
      if (b.respawnT<=0){ b.dead=false; b.hp=22; b.group.visible=true; }
    }
  });
}
