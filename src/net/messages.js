import { keyName } from "../input/keybinds";
import { mapId } from "../modes/layouts";
import { isPvp } from "../core/state.js";
import { groundGuestMessage, groundHostMessage } from "../modes/groundGuns.js";
import { ffaGuestMessage, ffaHostMessage, ffaSpawn } from "../modes/ffa.js";
import { assignTeams, dfHostMessage, isDefuse } from "../modes/defuse.js";
import { addNade } from "../combat/grenades.js";
import { addBarricade, canPlace } from "../world/barricades.js";
import * as THREE from "three";
import { S } from "../core/state.js";
import { $, clamp, rand } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { scene } from "../render/renderer.js";
import { ARENA } from "../world/environment.js";
import { relayChat, showChat } from "../ui/chat.js";
import { groundHeightAt } from "../world/zones.js";
import { fireArc } from "../render/particles.js";
import { WEAPONS, freshStats } from "../game/state.js";
import { escapeHtml, keys, playActive } from "../input/input.js";
import { _shootDir, damageZombie } from "../combat/weapons.js";
import { deployDecoyAt, deployTurretAt, orbitalAt } from "../entities/companions.js";
import { hurtPlayer } from "../entities/player.js";
import { showHitmarker, showKillPop, spawnDmgNumber, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { showLevelUp } from "../game/leveling.js";
import { announce, feedItem, launchGrenade, meleeSwing } from "../game/meta.js";
import { NET, clampReload, moving, reloading, netMaxPlayers, NET_COLORS, NET_SPAWNS, NET_VERSION, netBroadcast, netBroadcastRoster, netClampStats, netLocalRecord, netMakeProxy, netPlayerName, netRosterMsg, netSend, netSendStats, netSendTo, netSyncGuestCompanions, netSyncLocalRecord, netWithGuestCtx } from "./common.js";
import { netCheckTeamWipe, netDie, netEnsureAvatars, netRespawnSelf, netReviveSelf, netShowCallout, netUpdateAvatars, netUpdateSquadHUD } from "./players.js";
import { netApplyFx, netApplyInteractState, netApplyReward, netApplySnapshot, netBroadcastInteractState, netBuildSnapshot, netFlashAvatar, netHostHandleInteract, netHostHandlePickup, netHostHandleShot, netShotHeard, r2, r4 } from "./sync.js";
import { holdTick, onHold } from "./hold.js";
import { netCloseManual, netRenderLobby, netShowView, netStatus } from "./lobby.js";
import { netGuestAttemptDone } from "./signaling.js";
import { playerAway, netGuestHostGone, netHostGuestLeft, netLeaveSession } from "./session.js";
import { gameOver, startGame, toLobby } from "../game/flow.js";


/* ---- host message handling ---- */
export function netHostHandleMessage(conn,msg){
  if (!msg||typeof msg!=="object") return;
  if (msg.t==="hello"){
    if (msg.version!==NET_VERSION){
      try{ conn.send({t:"reject",reason:"You and your friend have different versions of the game. Both of you refresh the page and try again."}); }catch(e){}
      setTimeout(function(){ try{ conn.close(); }catch(e){} },300);
      return;
    }
    if (Object.keys(NET.players).length>=netMaxPlayers()){
      try{ conn.send({t:"reject",reason:"That game is already full."}); }catch(e){}
      setTimeout(function(){ try{ conn.close(); }catch(e){} },300);
      return;
    }
    var slot=1;
    while (Object.keys(NET.players).some(function(id){
      return NET.players[id].slot===slot; })) slot++;
    var id="p"+slot+"_"+Math.floor(Math.random()*1e6).toString(36);
    var name=String(msg.name||"Player").slice(0,16)||"Player";
    var sp=NET_SPAWNS[slot];
    var pl={id:id,name:name,slot:slot,color:NET_COLORS[slot],
      x:sp[0],y:0,z:sp[1],yaw:0,pitch:0,vx:0,vz:0,weapon:0,
      hp:100,maxhp:100,armor:0,downed:false,dead:false,level:1,kills:0,
      crouch:false,grounded:true,reviveFrac:0,bleedFrac:0,
      stats:freshStats(),unlocked:[false,false,true,false,false,false,false,false],
      comp:{turrets:[],drones:[],medDrones:[]},reviveIntent:null};
    pl.proxy=netMakeProxy(pl);
    NET.players[id]=pl;
    NET.conns[id]=conn;
    if (isDefuse()) assignTeams();
    conn._netId=id;
    conn.send({t:"welcome",yourId:id,slot:slot,code:NET.code,mode:S.gameMode,map:S.mapId,
      started:NET.started,wave:S.G?S.G.wave:1,hostLevel:S.G?S.G.level:1,
      players:netRosterMsg().players});
    feedItem(name+" joined the squad","obj");
    netBroadcastRoster();
    netRenderLobby();
    if (!NET.started)
      netStatus("<b>"+escapeHtml(name)+" joined! ✓</b> ("+
        Object.keys(NET.players).length+"/"+netMaxPlayers()+") Send the invite link to "+
        "more friends, or press <b>Start game</b>.");
    netEnsureAvatars();
    netUpdateSquadHUD();
    if (NET.started&&S.G&&!S.G.over){
      conn.send({t:"start",wave:S.G.wave,hostLevel:S.G.level,lateJoin:true,mode:S.gameMode,map:S.mapId,looks:NET.looks});
      if (isPvp()) ffaSpawn(id);
      else netBroadcastInteractState();
    }
    return;
  }
  var pl=NET.players[conn._netId];
  if (!pl) return;
  switch(msg.t){
    case "input": {
      var nx=clamp(parseFloat(msg.x)||0,-ARENA,ARENA);
      var nz=clamp(parseFloat(msg.z)||0,-ARENA,ARENA);
      var ny=clamp(parseFloat(msg.y)||0,-2,30);
      var jump=Math.hypot(nx-pl.x,nz-pl.z);
      if (jump>26&&NET.started){
        /* implausible teleport: snap them back */
        netSendTo(pl.id,{t:"teleport",x:pl.x,y:pl.y,z:pl.z});
      } else { pl.x=nx; pl.y=ny; pl.z=nz; }
      pl.yaw=parseFloat(msg.yaw)||0;
      pl.pitch=clamp(parseFloat(msg.pitch)||0,-1.5,1.5);
      pl.vx=clamp(parseFloat(msg.vx)||0,-14,14);
      pl.vz=clamp(parseFloat(msg.vz)||0,-14,14);
      pl.weapon=clamp(msg.weapon|0,0,WEAPONS.length-1);
      pl.hp=clamp(parseFloat(msg.hp)||0,0,2000);
      pl.maxhp=clamp(parseFloat(msg.maxhp)||100,50,2000);
      pl.armor=clamp(parseFloat(msg.armor)||0,0,2000);
      pl.downed=!!msg.downed; pl.dead=!!msg.dead; pl.leveling=!!msg.leveling;
      pl.level=clamp(msg.level|0,1,200);
      pl.crouch=!!msg.crouch; pl.rl=clampReload(msg.rl); pl.mv=msg.mv&7;
      pl.grounded=msg.grounded!==false;
      pl.bleedFrac=clamp(parseFloat(msg.bleedFrac)||0,0,1);
      pl.reviveIntent=msg.revive||null;
      if (pl.proxy){
        pl.proxy.pos.set(pl.x,pl.y,pl.z);
        pl.proxy.vel.set(pl.vx,0,pl.vz);
        pl.proxy.yaw=pl.yaw; pl.proxy.pitch=pl.pitch;
        pl.proxy.hp=pl.hp; pl.proxy.maxhp=pl.maxhp;
        pl.proxy.armor=pl.armor;
      }
      break;
    }
    case "stats":
      pl.stats=netClampStats(msg.stats);
      if (Array.isArray(msg.unlocked))
        pl.unlocked=msg.unlocked.map(function(u){ return !!u; });
      if (msg.maxhp) pl.maxhp=clamp(parseFloat(msg.maxhp)||100,50,2000);
      if (NET.started) netSyncGuestCompanions(pl);
      break;
    case "chat": relayChat(pl.id,msg.text,msg.team); break;
    case "shot": netHostHandleShot(pl,msg); break;
    case "melee":
      if (S.G&&!S.G.over&&!pl.downed&&!pl.dead&&pl.unlocked&&pl.unlocked[7]){
        var nowM=S.perfNow;
        if (!NET.lastShotAt[pl.id]||nowM-NET.lastShotAt[pl.id]>0.3){
          NET.lastShotAt[pl.id]=nowM;
          netWithGuestCtx(pl,function(){ meleeSwing(WEAPONS[7]); });
          netBroadcast({t:"shotfx",id:pl.id,weapon:7,
            x:pl.x,y:pl.y+1.45,z:pl.z},pl.id);
          netFlashAvatar(pl.id);
        }
      }
      break;
    case "grenade":
      if (S.G&&!S.G.over&&!pl.downed&&!pl.dead&&pl.unlocked&&pl.unlocked[6]&&
          Array.isArray(msg.dir)){
        var nowG=S.perfNow;
        if (!NET.lastShotAt[pl.id]||nowG-NET.lastShotAt[pl.id]>0.8){
          NET.lastShotAt[pl.id]=nowG;
          netWithGuestCtx(pl,function(){
            _shootDir.set(msg.dir[0],msg.dir[1],msg.dir[2]).normalize();
            launchGrenade(WEAPONS[6]);
          });
          netBroadcast({t:"shotfx",id:pl.id,weapon:6,
            x:pl.x,y:pl.y+1.45,z:pl.z},pl.id);
        }
      }
      break;
    case "nade":
      if (S.G&&!S.G.over&&!pl.downed&&!pl.dead&&S.perfNow-(pl.lastNade||0)>0.4&&
          Array.isArray(msg.pos)&&Array.isArray(msg.vel)&&
          Math.hypot(msg.pos[0]-pl.x,msg.pos[2]-pl.z)<4&&Math.hypot(msg.vel[0],msg.vel[2])<36){
        pl.lastNade=S.perfNow;
        addNade(msg.kind,msg.pos,msg.vel,pl.id);
        netBroadcast({t:"nadefx",kind:msg.kind,pos:msg.pos,vel:msg.vel,id:pl.id},pl.id);
      }
      break;
    case "decoy":
      if (S.G&&!S.G.over&&!pl.downed&&!pl.dead&&pl.stats&&pl.stats.decoyLv>0&&
          !(NET.decoyCd[pl.id]>0)){
        var lv=pl.stats.decoyLv;
        NET.decoyCd[pl.id]=Math.max(12,26-lv*3);
        var fx=-Math.sin(pl.yaw||0), fz=-Math.cos(pl.yaw||0);
        var dx=pl.x+fx*2.4, dz=pl.z+fz*2.4;
        deployDecoyAt(dx,dz,groundHeightAt(dx,dz,pl.y),lv,pl.id);
        sfx.decoy();
        feedItem(pl.name+" threw a decoy","obj");
      }
      break;
    case "orbital":
      if (S.G&&!S.G.over&&!pl.downed&&!pl.dead&&pl.stats&&
          pl.stats.orbitalLv>0&&!(NET.orbitalCd[pl.id]>0)&&
          Array.isArray(msg.dir)&&Array.isArray(msg.origin)){
        var olv=pl.stats.orbitalLv;
        NET.orbitalCd[pl.id]=Math.max(16,36-olv*4);
        var dir=new THREE.Vector3(msg.dir[0],msg.dir[1],msg.dir[2]).normalize();
        var tx,tz;
        if (dir.y<-0.06){
          var tt=clamp((pl.y-msg.origin[1])/dir.y,4,75);
          tx=msg.origin[0]+dir.x*tt; tz=msg.origin[2]+dir.z*tt;
        } else { tx=pl.x+dir.x*20; tz=pl.z+dir.z*20; }
        orbitalAt(clamp(tx,-ARENA+2,ARENA-2),clamp(tz,-ARENA+2,ARENA-2),
          olv,pl.id);
        sfx.orbitalWarn();
        feedItem(pl.name+" called an orbital strike","obj");
      }
      break;
    case "redeploy":
      if (S.G&&pl.comp&&pl.comp.turrets.length){
        pl.comp.turrets.forEach(function(t,i){
          var side=(i-(pl.comp.turrets.length-1)/2)*1.7;
          var x=pl.x-Math.sin(pl.yaw||0)*2.1+Math.cos(pl.yaw||0)*side;
          var z=pl.z-Math.cos(pl.yaw||0)*2.1-Math.sin(pl.yaw||0)*side;
          deployTurretAt(t,x,z,groundHeightAt(x,z,pl.y));
          t.yaw=(pl.yaw||0)+Math.PI; t.scanT=0;
          t.fireT=Math.min(t.fireT,0.15);
        });
        sfx.decoy();
      }
      break;
    case "ffaHit": ffaHostMessage(pl.id,msg); break;
    case "dfUse": case "dfBuy": case "dfSwap": case "dfDrop": case "dfTeam": dfHostMessage(pl.id,msg); break;
    case "gunDrop": case "gunTake": groundHostMessage(pl.id,msg); break;
    case "interact": netHostHandleInteract(pl,msg); break;
    case "build": {
      if (!S.G||S.G.over||pl.downed||pl.dead) break;
      var bx=Number(msg.x), bz=Number(msg.z);
      if (Math.hypot(bx-pl.x,bz-pl.z)<4&&canPlace(bx,bz))
        addBarricade(bx,bz,groundHeightAt(bx,bz,pl.y),msg.rot?1:0);
      else netSendTo(pl.id,{t:"reward",barricade:1,pop:"Can't build there"});
      break;
    }
    case "pickup": netHostHandlePickup(pl,msg); break;
    case "callout":
      netShowCallout(msg);
      netBroadcast(msg,pl.id);
      break;
    case "downed":
      pl.downed=true; pl.hp=0;
      feedItem(pl.name+" is DOWN","boss");
      netBroadcast({t:"playerDown",id:pl.id},pl.id);
      netCheckTeamWipe();
      break;
    case "dead":
      pl.dead=true; pl.downed=false;
      feedItem(pl.name+" bled out","boss");
      netBroadcast({t:"playerDead",id:pl.id},pl.id);
      netCheckTeamWipe();
      break;
    case "ping":
      pl.lag=clamp(Number(msg.p)||0,0,999);
      netSendTo(pl.id,{t:"pong",ts:msg.ts});
      break;
    case "picked": pl.leveling=false; break;
    case "away": if (NET.started) playerAway(pl); break;
    case "rejoin":
      if (!NET.started||!S.G||S.G.over||!pl.away) break;
      pl.away=false; pl.dead=false; pl.downed=false; pl.hp=pl.maxhp=100;
      if (isDefuse()) assignTeams();
      feedItem(pl.name+" is back","obj");
      netSendTo(pl.id,{t:"start",wave:S.G.wave,hostLevel:S.G.level,lateJoin:true,mode:S.gameMode,map:S.mapId,looks:NET.looks});
      netBroadcastRoster();
      if (isPvp()) ffaSpawn(pl.id); else netBroadcastInteractState();
      break;
    case "restartRequest":
      feedItem(pl.name+" wants a restart","obj");
      break;
    case "leave":
      netHostGuestLeft(conn);
      break;
  }
}
/* ---- guest message handling ---- */
export function netGuestHandleMessage(msg){
  if (!msg||typeof msg!=="object") return;
  NET.applyingRemote=true;
  try{
    switch(msg.t){
      case "welcome": {
        NET.myId=msg.yourId; NET.mySlot=msg.slot;
        NET.code=msg.code||NET.code;
        S.gameMode=["ffa","defuse"].indexOf(msg.mode)>=0?msg.mode:"zombies";
        S.mapId=mapId(msg.map,S.gameMode);
        NET.welcomed=true; NET.connecting=false;
        netGuestAttemptDone(NET.via);
        netCloseManual();
        NET.players={};
        (msg.players||[]).forEach(function(sp){
          if (sp.id===NET.myId) return;
          NET.players[sp.id]={id:sp.id,name:sp.name,slot:sp.slot,
            color:sp.color,team:sp.team,x:0,y:0,z:16,yaw:0,pitch:0,weapon:0,
            hp:100,maxhp:100,armor:0,downed:!!sp.downed,dead:!!sp.dead,
            level:sp.level||1,kills:sp.kills||0,
            crouch:false,grounded:true};
        });
        netLocalRecord();
        NET.lobby=true;
        netRenderLobby();
        netStatus(msg.started
          ? "<b>You're in! ✓</b> Dropping you into the game…"
          : "<b>You're in! ✓</b> Waiting for the host to start the game.");
        break;
      }
      case "reject": {
        var rejectReason=msg.reason||"Your friend's game turned the join down.";
        netLeaveSession(true);
        netShowView("home");
        netStatus('<span class="err">'+escapeHtml(rejectReason)+"</span>");
        break;
      }
      case "roster": {
        var seen={};
        (msg.players||[]).forEach(function(sp){
          seen[sp.id]=1;
          if (sp.id===NET.myId) return;
          var pl=NET.players[sp.id]||(NET.players[sp.id]={id:sp.id,x:0,y:0,
            z:16,yaw:0,pitch:0,weapon:0,hp:100,maxhp:100,armor:0,
            crouch:false,grounded:true});
          pl.name=sp.name; pl.slot=sp.slot; pl.color=sp.color; pl.team=sp.team;
          pl.level=sp.level||pl.level||1;
          if (!NET.started){ pl.downed=!!sp.downed; pl.dead=!!sp.dead; }
        });
        Object.keys(NET.players).forEach(function(id){
          if (id!==NET.myId&&!seen[id]) delete NET.players[id];
        });
        var mine=(msg.players||[]).filter(function(sp){ return sp.id===NET.myId; })[0];
        if (mine&&NET.players[NET.myId]) NET.players[NET.myId].team=mine.team;
        netRenderLobby();
        netEnsureAvatars();
        netUpdateSquadHUD();
        break;
      }
      case "lobbyMode": {
        S.gameMode=["ffa","defuse"].indexOf(msg.mode)>=0?msg.mode:"zombies";
        S.mapId=mapId(msg.map,S.gameMode);
        netRenderLobby();
        break;
      }
      case "start": {
        NET.joinWave=msg.wave||1;
        S.gameMode=["ffa","defuse"].indexOf(msg.mode)>=0?msg.mode:"zombies";
        S.mapId=mapId(msg.map,S.gameMode);
        NET.lobby=true; NET.looks=msg.looks|0;
        startGame();
        if (msg.lateJoin&&msg.hostLevel>1){
          var grant=Math.min(30,msg.hostLevel-1);
          S.G.pendingLevels+=grant;
          S.G.level+=grant;
          showKillPop("Late join: +"+grant+" levels to catch up — draft fast");
          if (!S.leveling) showLevelUp();
        }
        netSendStats();
        break;
      }
      case "snap": netApplySnapshot(msg); break;
      case "inter":
        netApplyInteractState(msg.doors,msg.inter,msg.gen);
        break;
      case "hurt": hurtPlayer(msg.dmg||0,msg.fromX,msg.fromZ); break;
      case "heal":
        if (!NET.downed&&!NET.dead&&S.G)
          S.player.hp=Math.min(S.player.maxhp,S.player.hp+(msg.amt||0));
        updateHUD();
        break;
      case "adrenaline": if (S.G) S.G.adrenalineT=msg.dur||1.6; break;
      case "hitconf":
        showHitmarker(msg.head?"head":(msg.kill?"kill":""));
        if (msg.point&&msg.dmg>=8)
          spawnDmgNumber(new THREE.Vector3(msg.point[0],msg.point[1],
            msg.point[2]),msg.dmg,{head:msg.head});
        if (msg.head) sfx.headshot(); else sfx.hit();
        break;
      case "reward": netApplyReward(msg); break;
      case "fx": netApplyFx(msg); break;
      case "ffaSpawn": case "ffaHurt": case "ffaKill": case "ffaState": case "ffaOver": case "dfBoom": case "dfBought": case "dfPaid":
        ffaGuestMessage(msg); break;
      case "guns": case "gunGot": groundGuestMessage(msg); break;
      case "shotfx": {
        netShotHeard(msg.id,WEAPONS[msg.weapon||0],msg.x,msg.z);
        break;
      }
      case "chat": showChat(msg.from,msg.text,msg.team); break;
      case "nadefx": addNade(msg.kind,msg.pos,msg.vel,msg.id); break;
      case "announce": announce(msg.title,msg.sub); break;
      case "feed": feedItem(msg.txt,msg.cls); break;
      case "callout": netShowCallout(msg); break;
      case "wave": {
        if (S.G&&!S.G.over){
          S.G.coresRun+=msg.cores||0;
          WEAPONS.forEach(function(w,i){
            if (S.G.unlocked[i]&&S.G.reserve[i]!==Infinity)
              S.G.reserve[i]+=Math.round(w.reserve*0.45);
          });
          showKillPop("Ammo resupply +"+(msg.cores||0)+" cores");
          updateHUD(); updateWeaponUI();
        }
        break;
      }
      case "playerDown": {
        var pl2=NET.players[msg.id];
        if (pl2){ pl2.downed=true; pl2.hp=0; }
        feedItem(netPlayerName(msg.id)+" is DOWN","boss");
        netUpdateSquadHUD();
        break;
      }
      case "playerDead": {
        var pl3=NET.players[msg.id];
        if (pl3){ pl3.dead=true; pl3.downed=false; }
        feedItem(netPlayerName(msg.id)+" bled out","boss");
        netUpdateSquadHUD();
        break;
      }
      case "revived": netReviveSelf(msg.by); break;
      case "respawn": netRespawnSelf(msg.x,msg.z); break;
      case "teleport":
        S.player.pos.set(msg.x,msg.y,msg.z);
        S.player.vel.set(0,0,0);
        break;
      case "gameover": if (S.G&&!S.G.over) gameOver(); break;
      case "toLobby": toLobby(); break;
      case "hostleft":
        netGuestHostGone("The host left the game.");
        break;
      case "pong":
        NET.ping=Math.max(1,performance.now()-(msg.ts||performance.now()));
        break;
    }
  } finally { NET.applyingRemote=false; }
}
/* ---- per-frame net tick ---- */
export function netTick(dt){
  if (NET.mode==="solo") return;
  netUpdateAvatars(dt);
  /* markers fade on host too */
  if (NET.mode==="host"){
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
  if (!S.G||S.inMenu) return;
  holdTick();
  /* bleed-out */
  if (NET.downed&&!S.G.over&&!onHold()){
    NET.bleedT-=dt;
    $("bleedfill").style.width=clamp(NET.bleedT/45*100,0,100)+"%";
    var me=netLocalRecord();
    $("downedsub").textContent=(me.reviveFrac>0.02
      ? "Reviving… "+Math.round(me.reviveFrac*100)+"%"
      : "Crawl, keep shooting — a teammate holding "+keyName("e")+" next to you revives you")+
      " · bleed-out "+Math.ceil(Math.max(0,NET.bleedT))+"s";
    if (NET.bleedT<=0) netDie();
  }
  /* revive prompt + intent */
  var reviveTarget=null, reviveDist=1e9;
  if (!NET.downed&&!NET.dead&&!S.G.over){
    Object.keys(NET.players).forEach(function(id){
      if (id===NET.myId) return;
      var pl=NET.players[id];
      if (!pl.downed||pl.dead) return;
      var d=Math.hypot(pl.x-S.player.pos.x,pl.z-S.player.pos.z);
      if (d<3.2&&Math.abs(pl.y-S.player.pos.y)<3&&d<reviveDist){
        reviveDist=d; reviveTarget=pl;
      }
    });
  }
  var holdingE=!!keys["e"]||NET.touchUse;
  NET.reviveIntent=(reviveTarget&&holdingE)?reviveTarget.id:null;
  if (reviveTarget&&playActive()){
    var frac=NET.mode==="host"
      ?(NET.reviveProgress[reviveTarget.id]||0)
      :(reviveTarget.reviveFrac||0);
    var pr=$("prompt");
    pr.innerHTML="<b>[Hold "+keyName("e")+"]</b> Revive "+escapeHtml(reviveTarget.name)+
      (frac>0.02?" — "+Math.round(frac*100)+"%":"");
    pr.style.opacity=1;
  }
  if (NET.mode==="guest"){
    NET.inputT-=dt;
    if (NET.inputT<=0){
      NET.inputT=isPvp()?1/30:1/15;
      netSyncLocalRecord();
      netSend({t:"input",x:r2(S.player.pos.x),y:r2(S.player.pos.y),
        z:r2(S.player.pos.z),yaw:r4(S.player.yaw),pitch:r4(S.player.pitch),
        vx:r2(S.player.vel.x),vz:r2(S.player.vel.z),weapon:S.G.weapon,
        hp:Math.round(S.player.hp),maxhp:Math.round(S.player.maxhp),
        armor:Math.round(S.player.armor),downed:NET.downed,dead:NET.dead,leveling:S.leveling,
        level:S.G.level,
        crouch:!!keys["c"],grounded:S.player.grounded,rl:reloading(),mv:moving(),
        bleedFrac:r2(NET.downed?NET.bleedT/45:0),
        revive:NET.reviveIntent});
    }
    NET.pingT-=dt;
    if (NET.pingT<=0){ NET.pingT=2;
      netSend({t:"ping",ts:performance.now(),p:Math.round(NET.ping)}); }
    return;
  }
  /* host */
  Object.keys(NET.decoyCd).forEach(function(id){
    NET.decoyCd[id]=Math.max(0,NET.decoyCd[id]-dt); });
  Object.keys(NET.orbitalCd).forEach(function(id){
    NET.orbitalCd[id]=Math.max(0,NET.orbitalCd[id]-dt); });
  /* revive validation */
  if (NET.started&&!S.G.over){
    netSyncLocalRecord();
    Object.keys(NET.players).forEach(function(id){
      var pl=NET.players[id];
      if (!pl.downed||pl.dead){ NET.reviveProgress[id]=0; return; }
      var reviver=null;
      Object.keys(NET.players).forEach(function(rid){
        if (rid===id||reviver) return;
        var rp=NET.players[rid];
        if (rp.downed||rp.dead) return;
        var intent=rid===NET.myId?NET.reviveIntent:rp.reviveIntent;
        if (intent!==id) return;
        if (Math.hypot(rp.x-pl.x,rp.z-pl.z)<3.4&&
            Math.abs(rp.y-pl.y)<3.2) reviver=rp;
      });
      if (reviver){
        NET.reviveProgress[id]=(NET.reviveProgress[id]||0)+dt/3;
        if (NET.reviveProgress[id]>=1){
          NET.reviveProgress[id]=0;
          pl.downed=false;
          pl.hp=Math.max(1,Math.round((pl.maxhp||100)*0.5));
          if (pl.proxy) pl.proxy.hp=pl.hp;
          feedItem(reviver.name+" revived "+pl.name,"obj");
          if (id===NET.myId) netReviveSelf(reviver.name);
          else netSendTo(id,{t:"revived",by:reviver.name});
          netBroadcastRoster();
        }
      } else {
        NET.reviveProgress[id]=Math.max(0,
          (NET.reviveProgress[id]||0)-dt*0.5);
      }
      pl.reviveFrac=NET.reviveProgress[id]||0;
    });
    /* guest static fields */
    Object.keys(NET.players).forEach(function(id){
      if (id===NET.myId) return;
      var pl=NET.players[id];
      if (!pl.stats||!pl.stats.staticField||pl.downed||pl.dead) return;
      NET.staticT[id]=(NET.staticT[id]||2)-dt;
      if (NET.staticT[id]>0) return;
      NET.staticT[id]=4;
      var st=pl.stats;
      var near=S.G.zombies.filter(function(z){ return !z.dead; })
        .sort(function(a,b){
          return Math.hypot(a.pos.x-pl.x,a.pos.z-pl.z)-
                 Math.hypot(b.pos.x-pl.x,b.pos.z-pl.z);
        }).slice(0,2+st.staticField);
      var any=false;
      near.forEach(function(z){
        if (Math.hypot(z.pos.x-pl.x,z.pos.z-pl.z)<17){
          any=true;
          fireArc(new THREE.Vector3(z.pos.x+rand(-1,1),z.pos.y+13,
            z.pos.z+rand(-1,1)),
            new THREE.Vector3(z.pos.x,z.pos.y+1.5,z.pos.z));
          z.stunT=Math.max(z.stunT,0.5);
          damageZombie(z,(22+st.staticField*14)*st.dmgMul,
            {point:new THREE.Vector3(z.pos.x,z.pos.y+1.5,z.pos.z),
             stats:st,ownerId:id});
        }
      });
      if (any) sfx.zap();
    });
    netCheckTeamWipe();
  }
  NET.snapT-=dt;
  if (NET.snapT<=0&&NET.started&&Object.keys(NET.conns).length){
    NET.snapT=isPvp()?1/20:1/12;
    netBroadcast(netBuildSnapshot());
  }
}
