import { mapId } from "../modes/layouts";
import { placeSettings } from "../ui/menu.js";
import { ffaSpawnAll } from "../modes/ffa.js";
import { Peer } from "peerjs";
import { dfOnAway, isDefuse } from "../modes/defuse.js";
import { S } from "../core/state.js";
import { $, rand } from "../core/utils";
import { scene } from "../render/renderer.js";
import { escapeHtml } from "../input/input.js";
import { buildMetaUI, feedItem } from "../game/meta.js";
import { NET, netMaxPlayers, NET_SPAWNS, NET_VERSION, netBroadcast, netBroadcastRoster, netClearGuestCompanions, netLocalRecord, netPlayerCount, netSend, netSendStats, netSendTo, netSyncGuestCompanions, netSyncLocalRecord, netZombieTarget } from "./common.js";
import { netDropAvatar, netCheckTeamWipe, netEnsureAvatars, netRespawnSelf, netUpdateSquadHUD } from "./players.js";
import { hasOwnRelay, hasRelayCandidate, joinReport } from "./diagnostics";
import { netClearGuestWorld } from "./sync.js";
import { netCopyWithFeedback, netFlashManual, netOpenManual, netPeerId, netReadName, netRenderLobby, netRequireName, netRoomCode, netShowView, netStatus } from "./lobby.js";
import { NET_MQTT_BROKERS, NET_SERVICE_COUNT, netCleanupPeer, netMakeRtcConn, netMqttClient, NET_TURN, netMqttTopic, netNewPeerConnection, netPackCode, netPeerOptions, netRenderTransports, netSetConnectButtons, netTimer, netTransportSet, netTransportsSettled, netTransportsUp, netUnpackCode, netWaitIce } from "./signaling.js";
import { netGuestHandleMessage, netHostHandleMessage } from "./messages.js";
import { drawLooks } from "./looks";
import { exitToMenu, menuZombies, spawnMenuZombies, startGame } from "../game/flow.js";


/* ---- hosting ---- */
export function netHostGame(opts){
  opts=opts||{};
  if (!netRequireName()) return false;
  netLeaveSession(true);
  netReadName();
  S.gameMode=S.menuMode; S.mapId=mapId(S.menuMap,S.gameMode);
  NET.mode="host"; NET.myId="p0"; NET.mySlot=0;
  NET.code=netRoomCode();
  NET.codeRestarts=0;
  NET.manualFocus=!!opts.manual;
  NET.manualAutoOpened=false;
  NET.hostReady=false;
  NET.players={}; netLocalRecord();
  NET.lobby=true; NET.started=false; NET.connecting=true;
  netRenderLobby();
  netRenderInvites();
  netSetConnectButtons(true);
  if (NET.manualFocus){
    NET.connecting=false; NET.hostReady=true;
    netSetConnectButtons(false);
    netStatus("<b>You're hosting with backup codes.</b> Copy the code "+
      "below and send it to your friend.");
  } else {
    netStatus("Setting up your game…");
  }
  $("coopbox").scrollIntoView({behavior:"smooth",block:"nearest"});
  if (!NET.manualFocus) netHostStartTransports();
  return true;
}
export function netHostStartTransports(){
  var attempt=NET.attempt;
  netHostPeerAttempt(attempt,1);
  /* backup brokers join in staggered, and stay listening even if PeerJS
     works — a guest whose network blocks PeerJS can still reach the room */
  NET_MQTT_BROKERS.forEach(function(broker,i){
    netTransportSet(broker.id,broker.label,"idle","");
    netTimer(function(){
      if (attempt!==NET.attempt||NET.mode!=="host") return;
      netTransportSet(broker.id,broker.label,"trying","");
      netHostMqtt(broker,attempt);
    },300+i*350);
  });
}
export function netHostPeerAttempt(attempt,tryNum){
  if (attempt!==NET.attempt||NET.mode!=="host") return;
  if (typeof Peer==="undefined"){
    netTransportSet("peerjs","PeerJS cloud (port 443)","failed","library didn't load");
    netHostTransportChanged();
    return;
  }
  if (NET.transportBlock.peerjs){
    netTransportSet("peerjs","PeerJS cloud (port 443)","failed","blocked (test)");
    netHostTransportChanged();
    return;
  }
  netTransportSet("peerjs","PeerJS cloud (port 443)","trying",
    tryNum>1?"retry "+tryNum:"");
  var peer;
  try{ peer=new Peer(netPeerId(NET.code),netPeerOptions()); }
  catch(e){
    netTransportSet("peerjs","PeerJS cloud (port 443)","failed",String(e&&e.message||e));
    netHostTransportChanged();
    return;
  }
  NET.peer=peer; NET.peerOpened=false;
  var settled=false;
  var timer=netTimer(function(){
    if (settled||attempt!==NET.attempt) return;
    settled=true;
    try{ peer.destroy(); }catch(e){}
    if (NET.peer===peer) NET.peer=null;
    if (tryNum<2){
      netTransportSet("peerjs","PeerJS cloud (port 443)","trying",
        "no answer in 10s — retrying");
      netHostPeerAttempt(attempt,tryNum+1);
    } else {
      netTransportSet("peerjs","PeerJS cloud (port 443)","failed",
        "no answer after 2 tries — 0.peerjs.com likely blocked here");
      netHostTransportChanged();
    }
  },10000);
  peer.on("open",function(){
    if (attempt!==NET.attempt) return;
    settled=true; clearTimeout(timer);
    NET.peerOpened=true;
    netTransportSet("peerjs","PeerJS cloud (port 443)","up","");
    netHostTransportChanged();
  });
  peer.on("connection",function(conn){ netHostAcceptConn(conn); });
  peer.on("error",function(err){
    if (attempt!==NET.attempt||NET.mode!=="host") return;
    var type=err&&err.type?err.type:"";
    if (type==="unavailable-id"&&NET.codeRestarts<2){
      /* room code collided with a stranger's room: fresh code, re-register */
      settled=true; clearTimeout(timer);
      NET.codeRestarts++;
      netStatus("Setting up your game… (that code was taken, making a fresh one)");
      netCleanupPeer();
      NET.code=netRoomCode();
      NET.lobby=true; NET.connecting=true;
      netRenderLobby();
      netHostStartTransports();
      return;
    }
    if (NET.peerOpened){
      /* already registered; a later error (e.g. one guest) isn't fatal */
      return;
    }
    if (settled) return;
    settled=true; clearTimeout(timer);
    try{ peer.destroy(); }catch(e){}
    if (NET.peer===peer) NET.peer=null;
    var retryable=(type==="network"||type==="socket-error"||
      type==="socket-closed"||type==="server-error"||!type);
    if (retryable&&tryNum<2){
      netTransportSet("peerjs","PeerJS cloud (port 443)","trying",
        (type||"error")+" — retrying");
      netTimer(function(){ netHostPeerAttempt(attempt,tryNum+1); },900);
    } else {
      netTransportSet("peerjs","PeerJS cloud (port 443)","failed",
        type?("error: "+type):"connection failed");
      netHostTransportChanged();
    }
  });
  peer.on("disconnected",function(){
    if (attempt!==NET.attempt||NET.mode!=="host") return;
    if (NET.peerOpened&&peer&&!peer.destroyed){
      netTransportSet("peerjs","PeerJS cloud (port 443)","trying",
        "dropped — reconnecting (connected friends stay connected)");
      try{ peer.reconnect(); }catch(e){}
      netTimer(function(){
        if (attempt===NET.attempt&&NET.mode==="host"&&peer&&!peer.destroyed&&
            peer.disconnected)
          netTransportSet("peerjs","PeerJS cloud (port 443)","failed",
            "broker connection lost (friends can still join via backup services)");
      },8000);
    }
  });
}
export function netHostMqtt(broker,attempt){
  var presenceTopic=netMqttTopic(NET.code,"host");
  var client=netMqttClient(broker,{
    reconnect:true,
    will:{topic:presenceTopic,payload:"",retain:true},
    onUp:function(c){
      if (attempt!==NET.attempt||NET.mode!=="host") return;
      c.subscribe(netMqttTopic(NET.code,"tohost"));
      c.publish(presenceTopic,JSON.stringify({
        code:NET.code,v:NET_VERSION,ts:Date.now()}),true);
      netTransportSet(broker.id,broker.label,"up","");
      netHostTransportChanged();
    },
    onDown:function(c,reason,wasUp){
      if (attempt!==NET.attempt||NET.mode!=="host") return;
      netTransportSet(broker.id,broker.label,
        wasUp?"trying":"failed",
        wasUp?reason+" — reconnecting":reason);
      netHostTransportChanged();
    },
    onMessage:function(topic,payload,c){
      if (attempt!==NET.attempt||NET.mode!=="host") return;
      var msg=null;
      try{ msg=JSON.parse(payload); }catch(e){ return; }
      if (msg&&msg.kind==="join") netHostMqttJoin(msg,c);
    }
  });
  NET.mqtt.push(client);
  client.connect();
}
export function netHostMqttJoin(msg,client){
  if (!msg.gid||!msg.sdp||!msg.sdp.sdp) return;
  var replyTopic=netMqttTopic(NET.code,"toguest/"+msg.gid);
  if (msg.v!==NET_VERSION){
    client.publish(replyTopic,JSON.stringify({kind:"reject",
      reason:"You and your friend have different versions of the game. Both of you refresh the page and try again."}));
    return;
  }
  var seen=NET.mqttSeen[msg.gid];
  if (seen){
    /* same join arrived via another broker: re-send the same answer */
    if (seen.answer)
      client.publish(replyTopic,JSON.stringify(
        {kind:"answer",gid:msg.gid,sdp:seen.answer}));
    return;
  }
  if (Object.keys(NET.players).length>=netMaxPlayers()){
    client.publish(replyTopic,JSON.stringify({kind:"reject",
      reason:"That game is already full."}));
    return;
  }
  var pc=netNewPeerConnection();
  NET.pendingPcs.push(pc);
  var conn=netMakeRtcConn(pc,"mqtt");
  var record={answer:null,conn:conn};
  NET.mqttSeen[msg.gid]=record;
  pc.ondatachannel=function(ev){
    conn._attachDc(ev.channel);
    netHostAcceptConn(conn);
  };
  pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
    .then(function(){ return pc.createAnswer(); })
    .then(function(answer){ return pc.setLocalDescription(answer); })
    .then(function(){ return netWaitIce(pc,7000); })
    .then(function(){
      record.answer={type:pc.localDescription.type,
        sdp:pc.localDescription.sdp};
      client.publish(replyTopic,JSON.stringify(
        {kind:"answer",gid:msg.gid,sdp:record.answer}));
    })
    .catch(function(err){
      delete NET.mqttSeen[msg.gid];
      client.publish(replyTopic,JSON.stringify({kind:"reject",
        reason:"Your friend's game couldn't finish connecting. Try joining again."}));
      try{ pc.close(); }catch(e){}
    });
}
export function netHostTransportChanged(){
  if (NET.mode!=="host") return;
  var up=netTransportsUp();
  if (up.length){
    NET.connecting=false;
    netSetConnectButtons(false);
    if (!NET.hostReady){
      NET.hostReady=true;
      if (!NET.started&&!NET.manualFocus&&
          Date.now()-(NET.lastCopyAt||0)>6000)
        netStatus("<b>Your game is ready ✓</b> Send the invite link to "+
          "your friends (step 1 above), then press <b>Start game</b> "+
          "when they're in.");
    }
    netRenderLobby();
  } else if (!NET.manualAutoOpened&&netTransportsSettled()&&
             Object.keys(NET.transports).length>=NET_SERVICE_COUNT){
    /* every signaling service blocked: land the host straight on the
       backup-code wizard with a code already made. Once only — this
       handler fires on every transport change, and re-opening here
       yanked the scroll away from the invite link and overwrote the
       "copied" status, which read as the copy button not working. */
    NET.manualAutoOpened=true;
    NET.connecting=false;
    netSetConnectButtons(false);
    /* Don't stomp a copy result the user just got ("Invite link
       copied") -- that reads as the copy button not working. The
       backup wizard still opens below either way. */
    if (Date.now()-(NET.lastCopyAt||0)>6000)
    netStatus('<span class="err"><b>Your network is blocking the easy '+
      "way in.</b> No problem — you're still hosting. Use the backup "+
      "code below: copy it, send it to your friend, and paste back the "+
      "reply code they send you.</span>");
    netOpenManual("host",false); /* no scroll: invite link stays in view */
    netFlashManual();
    if (!NET.invites.length) netManualGenerateInvite();
  }
  netRenderTransports();
}
export function netHostAcceptConn(conn){
  if (conn.on){
    conn.on("open",function(){ /* wait for hello */ });
    conn.on("data",function(msg){ netHostHandleMessage(conn,msg); });
    conn.on("close",function(){ netHostGuestLeft(conn); });
    conn.on("error",function(){ netHostGuestLeft(conn); });
  }
}
export function netHostGuestLeft(conn){
  var id=conn._netId;
  if (!id||!NET.players[id]) return;
  var pl=NET.players[id];
  feedItem(pl.name+" left the squad","boss");
  if (NET.lobby&&!NET.started)
    netStatus(escapeHtml(pl.name)+" left. Waiting for friends…");
  netClearGuestCompanions(pl);
  delete NET.players[id];
  delete NET.conns[id];
  delete NET.reviveProgress[id];
  netEnsureAvatars();
  netBroadcastRoster();
  netRenderLobby();
  netUpdateSquadHUD();
  netCheckTeamWipe();
}
/* ---- joining ---- */
export function netConnectingStatus(html){
  netStatus(html,"Cancel",function(){
    netLeaveSession(false);
    netShowView(NET.inviteRoom?"home":"join");
    netStatus("Cancelled. Join whenever you're ready.");
  });
}
export function netJoinGame(codeOverride,isRetry){
  var raw=String(codeOverride||$("coopcode").value||"").trim();
  if (/DG1\./.test(raw)){
    /* they pasted a backup code into the code box — route it for them */
    if (!netRequireName()) return;
    netOpenManual("guest");
    $("manualinvitein").value=raw;
    netManualJoin(raw);
    return;
  }
  var linkMatch=raw.match(/[#?&]room=([A-Za-z0-9]+)/);
  var code=(linkMatch?linkMatch[1]:raw).toUpperCase()
    .replace(/[^A-Z0-9]/g,"");
  if (!netRequireName()) return;
  if (code.length<6){
    netShowView("join");
    netStatus('<span class="err"><b>Enter the code your friend sent you</b> '+
      "(8 letters/numbers), then hit Join game.</span>");
    try{ $("coopcode").focus(); }catch(e){}
    return;
  }
  if (!isRetry) NET.joinRetries=0;
  netLeaveSession(true);
  netReadName();
  NET.mode="guest"; NET.code=code; NET.myId="guest";
  NET.players={}; NET.lobby=false; NET.started=false;
  NET.connecting=true; NET.welcomed=false; NET.manualFocus=false;
  $("coopcode").value=code;
  netShowView("join");
  netSetConnectButtons(true);
  netConnectingStatus("<b>Connecting to your friend's game…</b> "+
    "This can take up to 30 seconds on some networks — hang tight.");
  netGuestPeerAttempt(NET.attempt,code);
}
/* PeerJS and the backup brokers can both be connecting at once. The first
   data channel to open wins; the other is dropped before it says hello. */
function netClaimRoute(attempt,conn,via){
  if (attempt!==NET.attempt||NET.helloSent) return false;
  NET.helloSent=true; NET.hostConn=conn; NET.via=via;
  conn.send({t:"hello",name:NET.myName,version:NET_VERSION});
  return true;
}
export function netGuestPeerAttempt(attempt,code){
  var backupStarted=false;
  function startBackup(){
    if (backupStarted||attempt!==NET.attempt||NET.mode!=="guest"||
        NET.welcomed||NET.helloSent) return;
    backupStarted=true;
    netConnectingStatus("<b>Still connecting…</b> trying another way in.");
    netGuestMqttAttempt(attempt,code);
  }
  function fallback(reason){
    if (attempt!==NET.attempt||NET.mode!=="guest"||NET.welcomed) return;
    NET.peerPending=false;
    netTransportSet("peerjs","PeerJS cloud (port 443)","failed",reason);
    startBackup();
  }
  if (typeof Peer==="undefined"||NET.transportBlock.peerjs){
    fallback(typeof Peer==="undefined"?"library didn't load":"blocked (test)");
    return;
  }
  netTransportSet("peerjs","PeerJS cloud (port 443)","trying","");
  NET_MQTT_BROKERS.forEach(function(b){
    netTransportSet(b.id,b.label,"idle","");
  });
  var peer;
  try{ peer=new Peer(netPeerOptions()); }
  catch(e){ fallback(String(e&&e.message||e)); return; }
  NET.peer=peer; NET.peerPending=true;
  var settled=false;
  var timer=netTimer(function(){
    if (settled) return;
    /* slow, not necessarily dead: leave it running next to the backup */
    netTransportSet("peerjs","PeerJS cloud (port 443)","trying",
      "slow — still trying while the backup runs");
    startBackup();
  },12000);
  peer.on("open",function(){
    if (attempt!==NET.attempt) return;
    var conn;
    try{ conn=peer.connect(netPeerId(code),{reliable:true}); }
    catch(e){
      if (!settled){ settled=true; clearTimeout(timer); fallback(
        String(e&&e.message||e)); }
      return;
    }
    conn.on("open",function(){
      if (!netClaimRoute(attempt,conn,"PeerJS cloud")){ conn.close(); return; }
      settled=true; clearTimeout(timer);
      netTransportSet("peerjs","PeerJS cloud (port 443)","up","");
    });
    conn.on("data",function(msg){ netGuestHandleMessage(msg); });
    conn.on("close",function(){
      if (NET.welcomed&&NET.hostConn===conn) netGuestHostGone("Your friend closed the game.");
    });
    conn.on("error",function(){
      if (NET.welcomed){
        if (NET.hostConn===conn) netGuestHostGone("The connection to your friend dropped.");
      }
      else if (!settled){
        settled=true; clearTimeout(timer);
        fallback("peer connection failed (NAT/firewall)");
      }
    });
  });
  peer.on("error",function(err){
    if (attempt!==NET.attempt||NET.mode!=="guest"||NET.welcomed) return;
    if (settled) return;
    settled=true; clearTimeout(timer);
    var type=err&&err.type?err.type:"";
    try{ peer.destroy(); }catch(e){}
    if (NET.peer===peer) NET.peer=null;
    fallback(type==="peer-unavailable"
      ? "no host registered there (host may be on a backup service)"
      : type?("error: "+type):"connection failed");
  });
  peer.on("disconnected",function(){
    if (attempt===NET.attempt&&NET.mode==="guest"&&peer&&!peer.destroyed&&
        NET.welcomed){
      try{ peer.reconnect(); }catch(e){}
    }
  });
}
export function netGuestMqttAttempt(attempt,code){
  var gid="g"+Math.random().toString(36).slice(2,12);
  var pc=netNewPeerConnection();
  NET.pendingPcs.push(pc);
  var conn=netMakeRtcConn(pc,"mqtt");
  var dc=pc.createDataChannel("deadground",{ordered:true});
  conn._attachDc(dc);
  var offerSdp=null, answerSdp="", answerApplied=false, presenceSeen=false;
  var brokersUp=0, brokersDown=0, finished=false;
  conn.on("open",function(){
    if (NET.welcomed||!netClaimRoute(attempt,conn,"backup broker")) conn.close();
  });
  conn.on("data",function(msg){ netGuestHandleMessage(msg); });
  conn.on("close",function(){
    if (NET.welcomed&&NET.hostConn===conn) netGuestHostGone("Your friend closed the game.");
  });
  conn.on("error",function(){});
  function failAll(reason,retryable){
    if (finished||attempt!==NET.attempt||NET.welcomed) return;
    finished=true;
    if (retryable!==false&&NET.joinRetries<1){
      /* one automatic retry before bothering the user with backup codes */
      NET.joinRetries++;
      netConnectingStatus("<b>That didn't work — trying once more "+
        "automatically.</b> Hang tight…");
      setTimeout(function(){
        if (attempt===NET.attempt&&NET.mode==="guest"&&!NET.welcomed)
          netJoinGame(code,true);
      },1400);
      return;
    }
    netSetConnectButtons(false);
    NET.connecting=false; NET.peerPending=false;
    if (NET.peer){ try{ NET.peer.destroy(); }catch(e){} NET.peer=null; }
    var report=joinReport({
      hostSeen:presenceSeen, hostReplied:answerApplied,
      myRelay:hasRelayCandidate(offerSdp&&offerSdp.sdp),
      hostRelay:hasRelayCandidate(answerSdp),
      ownRelay:hasOwnRelay(NET_TURN)
    });
    netStatus('<span class="err"><b>Couldn\'t join your friend\'s game.</b> '+
      escapeHtml(reason)+"</span><br>"+
      "<small>"+report.map(escapeHtml).join("<br>")+"</small><br>"+
      "<b>Next step:</b> ask your friend for a <b>backup code</b> "+
      "(on their screen: “Friends can't join? Use backup codes” → "+
      "“I'm hosting”), then paste it below. Also double-check the code "+
      "above and that your friend still has the game open.",
      "Use backup codes",function(){ netOpenManual("guest"); });
    netOpenManual("guest");
    netFlashManual();
  }
  pc.createOffer()
    .then(function(offer){ return pc.setLocalDescription(offer); })
    .then(function(){ return netWaitIce(pc,7000); })
    .then(function(){
      if (attempt!==NET.attempt) return;
      offerSdp={type:pc.localDescription.type,sdp:pc.localDescription.sdp};
      NET_MQTT_BROKERS.forEach(function(broker){
        netTransportSet(broker.id,broker.label,"trying","");
        var client=netMqttClient(broker,{
          reconnect:false,
          onUp:function(c){
            if (attempt!==NET.attempt) return;
            brokersUp++;
            netTransportSet(broker.id,broker.label,"up",
              presenceSeen?"host found here":"waiting for host");
            c.subscribe(netMqttTopic(code,"toguest/"+gid));
            c.subscribe(netMqttTopic(code,"host"));
            c.publish(netMqttTopic(code,"tohost"),JSON.stringify({
              kind:"join",gid:gid,
              v:NET_VERSION,sdp:offerSdp}));
          },
          onDown:function(c,reason,wasUp){
            if (attempt!==NET.attempt||NET.welcomed) return;
            if (!wasUp) brokersDown++;
            netTransportSet(broker.id,broker.label,"failed",reason);
            if (brokersUp===0&&!NET.peerPending&&
                brokersDown>=NET_MQTT_BROKERS.length)
              failAll("Your network seems to be blocking the connection.");
          },
          onMessage:function(topic,payload){
            if (attempt!==NET.attempt||NET.welcomed) return;
            if (topic===netMqttTopic(code,"host")){
              if (payload){
                presenceSeen=true;
                netTransportSet(broker.id,broker.label,"up","host found here");
                netConnectingStatus("<b>Found your friend's game</b> — connecting…");
              }
              return;
            }
            var msg=null;
            try{ msg=JSON.parse(payload); }catch(e){ return; }
            if (!msg) return;
            if (msg.kind==="reject"){
              failAll(msg.reason||"Your friend's game turned the join down.",false);
              return;
            }
            if (msg.kind==="answer"&&msg.sdp&&!answerApplied){
              answerApplied=true;
              answerSdp=msg.sdp.sdp;
              netConnectingStatus("<b>Almost there</b> — finishing the connection…");
              pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
                .catch(function(){
                  failAll("The connection broke at the last step.");
                });
            }
          }
        });
        NET.mqtt.push(client);
        client.connect();
      });
      netTimer(function(){
        if (attempt!==NET.attempt||NET.welcomed||finished) return;
        netConnectingStatus("<b>Still connecting…</b> strict networks "+
          "can take a while. Giving it a bit longer.");
      },14000);
      netTimer(function(){
        if (attempt!==NET.attempt||NET.welcomed||finished) return;
        if (answerApplied)
          failAll("Your friend's game answered, but the connection "+
            "between your browsers never opened — one of your networks "+
            "is blocking it.");
        else if (presenceSeen)
          failAll("Your friend's game is there but didn't answer — "+
            "they may have just closed it. Ask them to host again.");
        else if (brokersUp>0)
          failAll("No game was found with that code. The code may be "+
            "wrong, your friend may have closed the game, or their "+
            "network is blocking the connection.");
        else
          failAll("Your network seems to be blocking the connection.");
      },32000);
    })
    .catch(function(){
      failAll("This browser couldn't start a multiplayer connection. "+
        "Try Chrome, Edge, Firefox or Safari.",false);
    });
}
/* ---- backup codes (copy-paste wizard, no service needed) ---- */
export function netCopyText(text,okMsg){
  netCopyWithFeedback(null,text,okMsg);
}
export function netManualHost(){
  if (NET.mode==="guest"){
    netStatus('<span class="err">You\'re joining a friend\'s game right '+
      "now. Leave it first if you want to host your own.</span>");
    return;
  }
  if (NET.mode==="host"){
    netOpenManual("host");
    var pending=NET.invites.some(function(i){ return i.state!=="connected"; });
    if (!pending) netManualGenerateInvite();
    return;
  }
  if (!netHostGame({manual:true})) return;
  netOpenManual("host");
  netManualGenerateInvite();
}
export function netManualGenerateInvite(){
  if (NET.mode!=="host"){
    netStatus('<span class="err">Hit “Start hosting with backup codes” first.</span>');
    return;
  }
  var pending=NET.invites.filter(function(i){ return i.state!=="connected"; })
    .length;
  if (pending){
    netStatus("Finish the friend below first — one backup code at a time. "+
      "When they're in, you can add another.");
    return;
  }
  if (Object.keys(NET.players).length>=netMaxPlayers()){
    netStatus('<span class="err">Your game is full.</span>');
    return;
  }
  var id="inv"+Math.random().toString(36).slice(2,10);
  var pc=netNewPeerConnection();
  var conn=netMakeRtcConn(pc,"manual");
  var dc=pc.createDataChannel("deadground",{ordered:true});
  conn._attachDc(dc);
  var invite={id:id,pc:pc,conn:conn,state:"making",codeText:"",
    status:"Making your code… (a few seconds)"};
  NET.invites.push(invite);
  netHostAcceptConn(conn);
  conn.on("open",function(){
    invite.state="connected";
    invite.status="Friend connected ✓ — they'll show in your player list above.";
    netRenderInvites();
  });
  conn.on("close",function(){
    if (invite.state!=="connected"){
      invite.state="failed";
      invite.status="That code stopped working before your friend got in. "+
        "Make a fresh code and send that one instead.";
      netRenderInvites();
    }
  });
  netRenderInvites();
  pc.createOffer()
    .then(function(offer){ return pc.setLocalDescription(offer); })
    .then(function(){ return netWaitIce(pc,7000); })
    .then(function(){
      return netPackCode({k:"invite",id:id,v:NET_VERSION,
        host:NET.myName,code:NET.code,
        sdp:{type:pc.localDescription.type,sdp:pc.localDescription.sdp}});
    })
    .then(function(text){
      invite.codeText=text;
      invite.state="waiting-answer";
      invite.status="";
      netTransportSet("manual","Backup codes","up",
        NET.invites.length+" code(s) out");
      netRenderInvites();
    })
    .catch(function(){
      invite.state="failed";
      invite.status="Couldn't make a code. Hit “Make a new code” to try again.";
      netRenderInvites();
    });
}
export function netManualAcceptAnswer(inviteId,answerText){
  var invite=null;
  NET.invites.forEach(function(i){ if (i.id===inviteId) invite=i; });
  if (!invite) return;
  if (!String(answerText||"").trim()){
    invite.status="Paste your friend's reply code in the box first, "+
      "then hit Connect.";
    netRenderInvites();
    return;
  }
  netUnpackCode(answerText).then(function(obj){
    if (obj.k!=="answer"){
      invite.status="That's the code you sent your friend, not their "+
        "reply. Paste the reply code they sent back to you.";
      netRenderInvites();
      return;
    }
    if (obj.id!==invite.id){
      invite.status="That reply code goes with a different code. "+
        "Ask your friend to use the newest code you sent them.";
      netRenderInvites();
      return;
    }
    invite.state="connecting";
    invite.status="Connecting to your friend… this can take up to "+
      "30 seconds on strict networks.";
    netRenderInvites();
    return invite.pc.setRemoteDescription(
      new RTCSessionDescription(obj.sdp)).then(function(){
        netTimer(function(){
          if (invite.state==="connecting"){
            invite.state="failed";
            invite.status="It never connected — one of your networks "+
              "is blocking even the backup way. Make a fresh code and "+
              "try once more; a different network for either of you "+
              "(phone hotspot, home wifi) usually fixes it.";
            netRenderInvites();
          }
        },35000);
      });
  }).catch(function(err){
    invite.status=String(err&&err.message?err.message:err);
    netRenderInvites();
  });
}
export function netRenderInvites(){
  var wrap=$("manualinvites");
  var addBtn=$("manualinvitebtn");
  var startWrap=$("manualhoststart");
  if (!wrap) return;
  if (startWrap)
    startWrap.classList.toggle("hidden",NET.mode==="host");
  var pending=NET.invites.some(function(i){ return i.state!=="connected"; });
  if (addBtn){
    var canAdd=NET.mode==="host"&&NET.invites.length>0&&!pending&&
      Object.keys(NET.players).length<netMaxPlayers();
    addBtn.classList.toggle("hidden",!canAdd);
  }
  /* preserve reply codes the host has pasted but not submitted yet */
  var pasted={};
  wrap.querySelectorAll(".manualcard").forEach(function(card){
    var input=card.querySelector("textarea[data-answer]");
    if (input&&input.value)
      pasted[card.getAttribute("data-invite")]=input.value;
  });
  if (!NET.invites.length){ wrap.innerHTML=""; return; }
  wrap.innerHTML=NET.invites.map(function(inv,i){
    var html='<div class="manualcard" data-invite="'+inv.id+'">'+
      '<div class="mtitle">Friend '+(i+1)+
      (inv.state==="connected"?" — in the game ✓":"")+"</div>";
    if (inv.status)
      html+='<div class="mstatus">'+escapeHtml(inv.status)+"</div>";
    if (inv.state==="connected"){
      /* nothing else to do for this friend */
    } else if (inv.codeText){
      html+='<div class="msteplabel">Step 1 — Copy this code and send '+
        "it to your friend:</div>"+
        '<textarea readonly aria-label="Backup code for friend '+(i+1)+'">'+
        escapeHtml(inv.codeText)+"</textarea>"+
        '<button class="coopbtn primary wide" type="button" data-act="copy">Copy code</button>'+
        '<div class="msteplabel">Step 2 — Your friend sends back a '+
        "reply code. Paste it here:</div>"+
        '<textarea placeholder="Paste your friend\'s reply code here" '+
        'aria-label="Paste reply code from friend '+(i+1)+'" data-answer></textarea>'+
        '<button class="coopbtn wide" type="button" data-act="connect">Connect</button>'+
        '<div style="text-align:center"><button class="textlink" type="button" '+
        'data-act="discard">Start over with a new code</button></div>';
    } else if (inv.state==="failed"){
      html+='<button class="coopbtn primary wide" type="button" '+
        'data-act="retry">Make a new code</button>';
    }
    return html+"</div>";
  }).join("");
  wrap.querySelectorAll(".manualcard").forEach(function(card){
    var id=card.getAttribute("data-invite");
    var invite=null;
    NET.invites.forEach(function(i){ if (i.id===id) invite=i; });
    if (!invite) return;
    var answerInput=card.querySelector("textarea[data-answer]");
    if (answerInput&&pasted[id]) answerInput.value=pasted[id];
    card.querySelectorAll("button[data-act]").forEach(function(b){
      b.addEventListener("click",function(){
        var act=b.getAttribute("data-act");
        if (act==="copy"){
          var ta=card.querySelector("textarea[readonly]");
          if (ta){ ta.select(); }
          netCopyWithFeedback(b,invite.codeText,
            "<b>Code copied ✓</b> Send it to your friend, then paste "+
            "their reply code in step 2.",ta);
        } else if (act==="discard"||act==="retry"){
          try{ invite.conn.close(); }catch(e){}
          NET.invites=NET.invites.filter(function(i){ return i!==invite; });
          netRenderInvites();
          if (act==="retry"||act==="discard") netManualGenerateInvite();
        } else if (act==="connect"){
          var input=card.querySelector("textarea[data-answer]");
          netManualAcceptAnswer(id,input?input.value:"");
        }
      });
    });
  });
}
export function netManualGuestStatus(html){
  var el=$("manualgueststatus");
  if (el) el.innerHTML=html||"";
}
export function netManualJoin(inviteText){
  var raw=String(inviteText||"").trim();
  if (!raw){
    netManualGuestStatus('<span class="err">Paste the code your friend '+
      "sent you in the box first.</span>");
    return;
  }
  if (!/DG1\./.test(raw)){
    /* they pasted a game code or invite link here — route it for them */
    netManualGuestStatus("That's a game code, not a backup code — "+
      "joining with it instead…");
    netJoinGame(raw);
    return;
  }
  if (!netRequireName()) return;
  netUnpackCode(raw).then(function(obj){
    if (obj.k!=="invite"){
      netManualGuestStatus('<span class="err">That\'s a reply code — '+
        "paste the code your friend sent you first.</span>");
      return;
    }
    if (obj.v!==NET_VERSION){
      netManualGuestStatus('<span class="err">You and your friend have '+
        "different versions of the game. Both of you refresh the page "+
        "and try again.</span>");
      return;
    }
    netLeaveSession(true);
    netReadName();
    NET.mode="guest"; NET.code=obj.code||""; NET.myId="guest";
    NET.players={}; NET.lobby=false; NET.started=false;
    NET.connecting=true; NET.welcomed=false; NET.manualFocus=true;
    var attempt=NET.attempt;
    netTransportSet("manual","Backup code","trying",
      "host: "+(obj.host||"friend"));
    netManualGuestStatus("Making your reply code for <b>"+
      escapeHtml(obj.host||"your friend")+"</b>… (a few seconds)");
    var pc=netNewPeerConnection();
    NET.pendingPcs.push(pc);
    var conn=netMakeRtcConn(pc,"manual");
    NET.hostConn=conn;
    pc.ondatachannel=function(ev){ conn._attachDc(ev.channel); };
    conn.on("open",function(){
      if (attempt!==NET.attempt||NET.welcomed) return;
      NET.via="backup code";
      netTransportSet("manual","Backup code","up","");
      netManualGuestStatus("<b>Connected ✓</b> Joining the game…");
      conn.send({t:"hello",name:NET.myName,version:NET_VERSION});
    });
    conn.on("data",function(msg){ netGuestHandleMessage(msg); });
    conn.on("close",function(){
      if (NET.welcomed) netGuestHostGone("Your friend closed the game.");
      else if (attempt===NET.attempt)
        netManualGuestStatus('<span class="err">It disconnected before '+
          "you got in. Ask your friend for a fresh backup code and "+
          "try again.</span>");
    });
    conn.on("error",function(){});
    pc.setRemoteDescription(new RTCSessionDescription(obj.sdp))
      .then(function(){ return pc.createAnswer(); })
      .then(function(answer){ return pc.setLocalDescription(answer); })
      .then(function(){ return netWaitIce(pc,7000); })
      .then(function(){
        return netPackCode({k:"answer",id:obj.id,v:NET_VERSION,
          guest:NET.myName,
          sdp:{type:pc.localDescription.type,sdp:pc.localDescription.sdp}});
      })
      .then(function(text){
        if (attempt!==NET.attempt) return;
        $("manualanswerout").value=text;
        $("manualanswerwrap").classList.remove("hidden");
        netManualGuestStatus("<b>Your reply code is ready.</b> Copy it "+
          "(step 2), send it back to <b>"+
          escapeHtml(obj.host||"your friend")+"</b>, and keep this page "+
          "open — you'll join as soon as they paste it in.");
        netStatus("<b>One more step:</b> send your reply code back to "+
          "your friend, then wait here. You'll drop into the game "+
          "automatically.");
        netTimer(function(){
          if (attempt===NET.attempt&&!NET.welcomed&&NET.mode==="guest")
            netManualGuestStatus("<b>Still waiting…</b> Check your "+
              "friend pasted your reply code and hit Connect. Keep "+
              "this page open — don't refresh.");
        },45000);
      })
      .catch(function(){
        netManualGuestStatus('<span class="err">That code didn\'t work. '+
          "Ask your friend for a fresh backup code and try again.</span>");
      });
  }).catch(function(err){
    netManualGuestStatus('<span class="err">'+
      escapeHtml(String(err&&err.message?err.message:err))+"</span>");
  });
}

export function netGuestHostGone(reason){
  if (NET.mode!=="guest") return;
  var wasStarted=NET.started;
  netLeaveSession(true);
  if (wasStarted&&S.G&&!S.inMenu){
    S.inMenu=true; NET.started=false;
    $("hud").classList.add("hidden");
    $("cross").classList.add("hidden");
    $("paused").classList.add("hidden"); placeSettings("tab-settings");
    $("levelup").classList.add("hidden");
    $("gameover").classList.add("hidden");
    $("start").classList.remove("hidden");
    if (!menuZombies.length) spawnMenuZombies();
    buildMetaUI();
  }
  netShowView("home");
  netStatus('<span class="err">'+escapeHtml(reason)+
    " Someone needs to host a new game — hit <b>Host game</b> above "+
    "and send your friends the new invite.</span>");
  netRenderLobby();
}
/* Host: a guest went back to the lobby while the match runs. Still in the room, no longer in the fight. */
export function playerAway(pl){
  pl.away=true; pl.dead=true; pl.downed=false; pl.leveling=false; pl.hp=0;
  netClearGuestCompanions(pl);
  if (isDefuse()) dfOnAway(pl.id);
  feedItem(pl.name+" went back to the lobby","boss");
  netBroadcastRoster(); netCheckTeamWipe();
}
/* Guest: leave the match but not the friends. The door back stays open while it runs. */
export function netGuestToLobby(){
  var over=!S.G||S.G.over;
  if (!over) netSend({t:"away"});
  exitToMenu(true);
  netBackToLobby();
  NET.canRejoin=!over;
  netRenderLobby();
  netStatus(over?"<b>You are back in the lobby.</b> Waiting for the host to pick the next game."
    :"<b>You are in the lobby.</b> The others are still playing. Rejoin whenever you like.");
}
/* Out of the match but still together: the room as it was before the start. */
export function netBackToLobby(){
  Object.keys(NET.players).forEach(function(id){
    var pl=NET.players[id];
    if (id!==NET.myId) netClearGuestCompanions(pl);
    pl.away=false; pl.leveling=false; pl.downed=false; pl.dead=false; pl.hp=pl.maxhp=100; pl.kills=0; pl.level=1; pl.armor=0;
  });
  Object.keys(NET.avatars).forEach(function(id){ netDropAvatar(NET.avatars[id]); });
  NET.avatars={}; netClearGuestWorld();
  NET.returned=true; NET.canRejoin=false; NET.hold=null;
  NET.started=false; NET.lobby=true; NET.downed=false; NET.dead=false; NET.pauseOverlay=false;
  document.body.classList.remove("coop");
  $("squad").style.display="none"; $("callouts").style.display="none";
  if (NET.mode==="host") netBroadcastRoster();
  netRenderLobby();
  netStatus(NET.mode==="host"?"<b>Everyone is still here.</b> Pick a mode and map at the top, then press <b>Start game</b>."
    :"<b>You are back in the lobby.</b> Waiting for the host to pick the next game.");
}
export function netLeaveSession(silent){
  var wasMode=NET.mode;
  if (wasMode==="host") netBroadcast({t:"hostleft"});
  if (wasMode==="guest") netSend({t:"leave"});
  netCleanupPeer();
  Object.keys(NET.players).forEach(function(id){
    if (id!==NET.myId) netClearGuestCompanions(NET.players[id]);
  });
  Object.keys(NET.avatars).forEach(function(id){
    netDropAvatar(NET.avatars[id]);
  });
  NET.avatars={};
  netClearGuestWorld();
  NET.mode="solo"; NET.lobby=false; NET.started=false; NET.returned=false; NET.canRejoin=false; NET.hold=null;
  document.body.classList.remove("coop");
  NET.players={}; NET.downed=false; NET.dead=false; NET.pauseOverlay=false;
  $("downedbanner").style.display="none";
  $("squad").style.display="none";
  $("callouts").style.display="none";
  $("leavesquadbtn").classList.add("hidden");
  $("pausecoopnote").classList.add("hidden");
  netSetConnectButtons(false);
  NET.manualFocus=false; NET.via=""; NET.hostReady=false;
  $("manualanswerwrap").classList.add("hidden");
  netManualGuestStatus("");
  netRenderLobby(); /* solo again: back to the two big buttons */
  netRenderInvites();
  netRenderTransports();
  if (!silent) netStatus("");
}
export function netStartCoop(){
  if (NET.mode!=="host") return;
  NET.looks=drawLooks();
  startGame();
  netBroadcastStart();
  ffaSpawnAll();   /* after "start", so guests are in the match to hear it */
}
export function netBroadcastStart(){
  NET.started=true;
  netBroadcast({t:"start",wave:S.G?S.G.wave:1,hostLevel:S.G?S.G.level:1,mode:S.gameMode,map:S.mapId,looks:NET.looks});
  netBroadcastRoster();
  netRenderLobby();
}
export function netOnRunStart(){
  document.body.classList.toggle("coop",NET.mode!=="solo");
  if (NET.mode==="solo") NET.looks=drawLooks();
  if (NET.mode==="solo"){
    $("squad").style.display="none";
    $("callouts").style.display="none";
    return;
  }
  NET.started=true; NET.canRejoin=false; NET.hold=null;
  var spawn=NET_SPAWNS[NET.mySlot]||NET_SPAWNS[0];
  S.player.pos.set(spawn[0],0,spawn[1]);
  S.player.vel.set(0,0,0); S.player.yaw=0; S.player.pitch=0;
  netSyncLocalRecord();
  var me=NET.players[NET.myId];
  if (me){ me.kills=0; me.downed=false; me.dead=false; }
  if (NET.mode==="host"){
    Object.keys(NET.players).forEach(function(id){
      if (id===NET.myId) return;
      var pl=NET.players[id];
      pl.away=false; pl.leveling=false;
      var sp=NET_SPAWNS[pl.slot]||NET_SPAWNS[1];
      pl.x=sp[0]; pl.z=sp[1]; pl.y=0; pl.downed=false; pl.dead=false;
      pl.hp=pl.maxhp||100; pl.kills=0;
      if (pl.proxy){ pl.proxy.pos.set(sp[0],0,sp[1]);
        pl.proxy.hp=pl.hp; pl.proxy.maxhp=pl.maxhp||100; }
      netClearGuestCompanions(pl);
      if (pl.stats) netSyncGuestCompanions(pl);
    });
    NET.reviveProgress={};
  }
  if (NET.mode==="guest") netSendStats();
  netEnsureAvatars();
  netUpdateSquadHUD();
  feedItem("Squad deployed — "+netPlayerCount()+"/"+netMaxPlayers()+" players","obj");
}
export function netOnNewWave(wave){
  /* respawn the dead, tell guests to resupply + bank wave cores */
  Object.keys(NET.players).forEach(function(id){
    var pl=NET.players[id];
    if (!pl.dead||pl.away) return;
    pl.dead=false; pl.downed=false; pl.hp=pl.maxhp||100;
    var anchor=netZombieTarget({pos:S.player.pos});
    var ax=S.player.pos.x+rand(-3,3), az=S.player.pos.z+rand(-3,3);
    pl.x=ax; pl.z=az; pl.y=S.player.pos.y;
    if (id===NET.myId) netRespawnSelf(ax,az);
    else {
      if (pl.proxy){ pl.proxy.pos.set(ax,S.player.pos.y,az);
        pl.proxy.hp=pl.hp; }
      netSendTo(id,{t:"respawn",x:ax,z:az});
      feedItem(pl.name+" is back in the fight","obj");
    }
  });
  netBroadcast({t:"wave",wave:wave,cores:2+wave});
}
