import { $ } from "../core/utils";
import { escapeHtml } from "../input/input.js";
import { NET } from "./common.js";
import { netRenderInvites } from "./session.js";

export var NET_ICE_SERVERS, NET_MQTT_BROKERS, NET_SERVICE_COUNT;

export function netPeerOptions(){
  return {debug:0,host:"0.peerjs.com",port:443,secure:true,path:"/",
    config:{iceServers:NET_ICE_SERVERS,iceTransportPolicy:"all",
      iceCandidatePoolSize:4,sdpSemantics:"unified-plan"}};
}
export function netTimer(fn,ms){
  var t=setTimeout(fn,ms);
  NET.timers.push(t);
  return t;
}
export function netClearTimers(){
  NET.timers.forEach(function(t){ clearTimeout(t); });
  NET.timers=[];
  if (NET.connectTimer){ clearTimeout(NET.connectTimer); NET.connectTimer=null; }
}
export function netTransportSet(id,label,state,detail){
  NET.transports[id]={label:label,state:state,detail:detail||""};
  netRenderTransports();
}
export function netRenderTransports(){
  var el=$("transportstatus");
  if (!el) return;
  var ids=Object.keys(NET.transports);
  if (!NET.detailsOpen){ el.style.display="none"; }
  if (!ids.length&&NET.mode==="solo"){ el.innerHTML=""; return; }
  if (NET.detailsOpen) el.style.display="flex";
  var order=["peerjs"].concat(NET_MQTT_BROKERS.map(function(b){ return b.id; }))
    .concat(["manual"]);
  el.innerHTML='<div class="trow"><span class="tdot up"></span><span>'+
      "Relay servers for strict networks (TURN over TCP/TLS on ports 80/443): <b>on</b></span></div>"+
    order.filter(function(id){ return NET.transports[id]; })
    .map(function(id){
      var t=NET.transports[id];
      var word=t.state==="up"?"connected"
        :t.state==="trying"?"trying…"
        :t.state==="failed"?"unreachable":"waiting";
      return '<div class="trow"><span class="tdot '+t.state+'"></span><span>'+
        escapeHtml(t.label)+": <b>"+word+"</b>"+
        (t.detail?' <span style="opacity:.8">('+escapeHtml(t.detail)+")</span>":"")+
        "</span></div>";
    }).join("");
}
export function netTransportsUp(){
  /* backup codes don't count: "game ready" means friends can join
     with the code, not just that a backup code was made */
  return Object.keys(NET.transports).filter(function(id){
    return id!=="manual"&&NET.transports[id].state==="up";
  });
}
export function netTransportsSettled(){
  /* every service either up or failed (none still trying) */
  var ids=Object.keys(NET.transports);
  return ids.length>0&&ids.every(function(id){
    var s=NET.transports[id].state;
    return s==="up"||s==="failed";
  });
}
export function netTransportSummary(){
  return Object.keys(NET.transports).map(function(id){
    var t=NET.transports[id];
    return t.label+": "+(t.state==="up"?"connected"
      :t.state==="failed"?"unreachable"+(t.detail?" ("+t.detail+")":"")
      :t.state);
  }).join(" · ");
}
/* ---- raw RTC data-channel conn with the PeerJS conn interface ---- */
export function netMakeRtcConn(pc,label){
  var handlers={}, queue=[], closed=false;
  var conn={open:false,_netId:null,_pc:pc,_dc:null,_label:label||"rtc",
    on:function(ev,fn){ (handlers[ev]=handlers[ev]||[]).push(fn); },
    send:function(msg){
      var s=typeof msg==="string"?msg:JSON.stringify(msg);
      if (conn._dc&&conn._dc.readyState==="open"){
        try{ conn._dc.send(s); }catch(e){}
      } else if (!closed&&queue.length<200) queue.push(s);
    },
    close:function(){
      if (closed) return;
      closed=true; conn.open=false;
      try{ if (conn._dc) conn._dc.close(); }catch(e){}
      try{ pc.close(); }catch(e){}
      emit("close");
    },
    _attachDc:function(dc){
      conn._dc=dc;
      var opened=false;
      dc.onopen=function(){
        /* an incoming channel can already be open, and still fire "open" after */
        if (opened) return;
        opened=true;
        conn.open=true;
        queue.forEach(function(s){ try{ dc.send(s); }catch(e){} });
        queue=[];
        emit("open");
      };
      dc.onmessage=function(ev){
        var msg=null;
        try{ msg=JSON.parse(ev.data); }catch(e){ return; }
        emit("data",msg);
      };
      dc.onclose=function(){
        if (!closed){ closed=true; conn.open=false; emit("close"); }
      };
      dc.onerror=function(){ emit("error",new Error("data channel error")); };
      if (dc.readyState==="open") dc.onopen();
    }
  };
  function emit(ev,arg){
    (handlers[ev]||[]).slice().forEach(function(fn){
      try{ fn(arg); }catch(e){}
    });
  }
  conn._emit=emit;
  pc.onconnectionstatechange=function(){
    if (pc.connectionState==="failed"&&!closed){
      emit("error",new Error("peer connection failed (NAT/firewall)"));
      conn.close();
    }
  };
  pc.oniceconnectionstatechange=function(){
    if (pc.iceConnectionState==="failed"&&!closed){
      emit("error",new Error("ICE failed (NAT/firewall)"));
      conn.close();
    }
  };
  return conn;
}
export function netNewPeerConnection(){
  return new RTCPeerConnection({iceServers:NET_ICE_SERVERS,
    iceTransportPolicy:"all",iceCandidatePoolSize:4});
}
export function netWaitIce(pc,timeoutMs){
  return new Promise(function(resolve){
    if (pc.iceGatheringState==="complete"){ resolve(); return; }
    var done=false, sawRelay=false, sawPublic=false;
    var started=Date.now();
    function finish(){ if (!done){ done=true; resolve(); } }
    pc.addEventListener("icegatheringstatechange",function(){
      if (pc.iceGatheringState==="complete") finish();
    });
    pc.addEventListener("icecandidate",function(ev){
      var c=ev.candidate&&ev.candidate.candidate||"";
      if (/ typ relay /.test(c)&&!sawRelay){
        sawRelay=true;
        setTimeout(finish,700); /* brief grace for sibling candidates */
      } else if (/ typ srflx /.test(c)){
        sawPublic=true;
        var wait=Math.max(0,5500-(Date.now()-started));
        setTimeout(function(){ if (sawPublic) finish(); },wait);
      }
    });
    setTimeout(finish,timeoutMs||7000);
  });
}
/* ---- invite/answer code packing (gzip when available) ---- */
export function netB64UrlEncode(bytes){
  var s="";
  for (var i=0;i<bytes.length;i+=0x8000)
    s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000));
  return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
export function netB64UrlDecode(str){
  var s=str.replace(/-/g,"+").replace(/_/g,"/");
  while (s.length%4) s+="=";
  var bin=atob(s), bytes=new Uint8Array(bin.length);
  for (var i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
  return bytes;
}
export function netPackCode(obj){
  var json=JSON.stringify(obj);
  var plain="DG1.p."+netB64UrlEncode(new TextEncoder().encode(json));
  if (typeof CompressionStream==="undefined") return Promise.resolve(plain);
  try{
    var stream=new Response(json).body
      .pipeThrough(new CompressionStream("gzip"));
    return new Response(stream).arrayBuffer().then(function(buf){
      return "DG1.g."+netB64UrlEncode(new Uint8Array(buf));
    }).catch(function(){ return plain; });
  }catch(e){ return Promise.resolve(plain); }
}
export function netUnpackCode(text){
  var clean=String(text||"").replace(/\s+/g,"");
  var m=clean.match(/DG1\.([gp])\.([A-Za-z0-9\-_]+)/);
  if (!m) return Promise.reject(new Error(
    "That doesn't look like a backup code. Copy the whole code your "+
    "friend sent you and paste it again."));
  var bytes;
  try{ bytes=netB64UrlDecode(m[2]); }
  catch(e){ return Promise.reject(new Error(
    "That code looks damaged. Copy it again in full and re-paste.")); }
  function parse(str){
    var obj=JSON.parse(str);
    if (!obj||(obj.k!=="invite"&&obj.k!=="answer")||!obj.sdp||!obj.sdp.sdp)
      throw new Error("That isn't a backup code. Copy the whole code your friend sent you.");
    return obj;
  }
  if (m[1]==="p"){
    try{ return Promise.resolve(parse(new TextDecoder().decode(bytes))); }
    catch(e){ return Promise.reject(e); }
  }
  if (typeof DecompressionStream==="undefined")
    return Promise.reject(new Error(
      "This browser can't read backup codes. Try Chrome, Edge, Firefox or a newer Safari."));
  try{
    var stream=new Response(bytes).body
      .pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).text().then(parse).catch(function(){
      throw new Error("That code looks incomplete. Copy it again in full and re-paste.");
    });
  }catch(e){ return Promise.reject(e); }
}
/* ---- minimal MQTT 3.1.1 client over WebSocket ---- */
export function netMqttClient(broker,opts){
  opts=opts||{};
  var client={broker:broker,state:"idle",ws:null,subs:{},closed:false,
    attempt:0,pingTimer:null,reconnectTimer:null,connectTimer:null,
    packetId:1,buf:new Uint8Array(0)};
  var enc=new TextEncoder(), dec=new TextDecoder();
  function encStr(s){
    var b=enc.encode(s), out=new Uint8Array(2+b.length);
    out[0]=b.length>>8; out[1]=b.length&255; out.set(b,2);
    return out;
  }
  function packet(type,body){
    var len=[], n=body.length;
    do{ var d=n%128; n=Math.floor(n/128); if (n>0) d|=128; len.push(d); }
    while (n>0);
    var out=new Uint8Array(1+len.length+body.length);
    out[0]=type; out.set(len,1); out.set(body,1+len.length);
    return out;
  }
  function concat(parts){
    var total=0;
    parts.forEach(function(p){ total+=p.length; });
    var out=new Uint8Array(total), off=0;
    parts.forEach(function(p){ out.set(p,off); off+=p.length; });
    return out;
  }
  function sendRaw(bytes){
    if (client.ws&&client.ws.readyState===1){
      try{ client.ws.send(bytes); return true; }catch(e){}
    }
    return false;
  }
  client.publish=function(topic,payload,retain){
    var body=concat([encStr(topic),enc.encode(payload)]);
    return sendRaw(packet(retain?0x31:0x30,body));
  };
  client.subscribe=function(topic){
    client.subs[topic]=true;
    if (client.state!=="up") return;
    var id=client.packetId++&0xffff;
    sendRaw(packet(0x82,concat([
      new Uint8Array([id>>8,id&255]),encStr(topic),new Uint8Array([0])])));
  };
  function handlePacket(type,body){
    if (type===0x20){ /* CONNACK */
      var rc=body.length>1?body[1]:0;
      if (rc!==0){ fail("broker refused connection (code "+rc+")"); return; }
      client.state="up"; client.attempt=0;
      if (client.connectTimer){ clearTimeout(client.connectTimer);
        client.connectTimer=null; }
      Object.keys(client.subs).forEach(function(t){
        delete client.subs[t]; client.subscribe(t);
      });
      client.pingTimer=setInterval(function(){
        sendRaw(new Uint8Array([0xc0,0x00]));
      },25000);
      if (opts.onUp) opts.onUp(client);
    } else if (type===0x30){ /* PUBLISH */
      if (body.length<2) return;
      var tlen=(body[0]<<8)|body[1];
      var topic=dec.decode(body.subarray(2,2+tlen));
      var off=2+tlen;
      /* QoS bits live in the fixed header; we only subscribe QoS 0, but
         tolerate a QoS 1 delivery by skipping its packet id. */
      if (client._lastFlags&0x06) off+=2;
      var payload=dec.decode(body.subarray(off));
      if (opts.onMessage) opts.onMessage(topic,payload,client);
    }
  }
  function feed(chunk){
    var merged=new Uint8Array(client.buf.length+chunk.length);
    merged.set(client.buf); merged.set(chunk,client.buf.length);
    client.buf=merged;
    while (client.buf.length>=2){
      var mult=1, len=0, pos=1, digit;
      do{
        if (pos>=client.buf.length) return;
        digit=client.buf[pos++];
        len+=(digit&127)*mult; mult*=128;
      }while (digit&128);
      if (client.buf.length<pos+len) return;
      var header=client.buf[0];
      client._lastFlags=header&0x0f;
      var body=client.buf.subarray(pos,pos+len);
      client.buf=client.buf.slice(pos+len);
      handlePacket(header&0xf0,body);
    }
  }
  function fail(reason){
    if (client.closed) return;
    var wasUp=client.state==="up";
    client.state="down";
    if (client.pingTimer){ clearInterval(client.pingTimer);
      client.pingTimer=null; }
    if (client.connectTimer){ clearTimeout(client.connectTimer);
      client.connectTimer=null; }
    try{ if (client.ws) client.ws.close(); }catch(e){}
    client.ws=null;
    if (opts.onDown) opts.onDown(client,reason,wasUp);
    if (opts.reconnect&&!client.closed){
      client.attempt++;
      var delay=Math.min(20000,2500*client.attempt);
      client.reconnectTimer=setTimeout(function(){
        if (!client.closed) client.connect();
      },delay);
    }
  }
  client.connect=function(){
    if (client.closed) return;
    if (NET.transportBlock[broker.id]){
      client.state="down";
      if (opts.onDown) opts.onDown(client,"blocked (test)",false);
      return;
    }
    client.state="connecting";
    var ws;
    try{ ws=new WebSocket(broker.url,["mqtt"]); }
    catch(e){ fail("WebSocket not allowed here"); return; }
    client.ws=ws;
    ws.binaryType="arraybuffer";
    client.connectTimer=setTimeout(function(){
      fail("timed out after 12s (network/firewall likely blocking "+
        broker.url.split("/")[2]+")");
    },12000);
    ws.onopen=function(){
      var flags=0x02; /* clean session */
      var parts=[encStr("MQTT"),new Uint8Array([4,0,0,45])];
      var cid="deadground-"+Math.random().toString(36).slice(2,12);
      var payload=[encStr(cid)];
      if (opts.will){
        flags|=0x04|(opts.will.retain?0x20:0);
        payload.push(encStr(opts.will.topic));
        payload.push(encStr(opts.will.payload||""));
      }
      if (broker.user){
        flags|=0x80;
        payload.push(encStr(broker.user));
        if (broker.pass){ flags|=0x40; payload.push(encStr(broker.pass)); }
      }
      parts[1][1]=flags;
      sendRaw(packet(0x10,concat(parts.concat(payload))));
    };
    ws.onmessage=function(ev){
      feed(new Uint8Array(ev.data));
    };
    ws.onerror=function(){ /* onclose follows with the useful signal */ };
    ws.onclose=function(ev){
      if (client.state==="up"||client.state==="connecting")
        fail(client.state==="up"
          ? "connection dropped (code "+(ev&&ev.code?ev.code:"?")+")"
          : "couldn't open WebSocket to "+broker.url.split("/")[2]+
            " (blocked by network/firewall/browser)");
    };
  };
  client.close=function(graceful){
    client.closed=true;
    if (client.pingTimer) clearInterval(client.pingTimer);
    if (client.reconnectTimer) clearTimeout(client.reconnectTimer);
    if (client.connectTimer) clearTimeout(client.connectTimer);
    if (client.ws){
      if (graceful&&client.state==="up")
        sendRaw(new Uint8Array([0xe0,0x00])); /* DISCONNECT: no will */
      try{ client.ws.close(); }catch(e){}
      client.ws=null;
    }
    client.state="closed";
  };
  return client;
}
export function netMqttTopic(code,suffix){
  return "deadground/coop-v2/"+code.toLowerCase()+"/"+suffix;
}
/* ---- cleanup ---- */
export function netCleanupPeer(){
  NET.attempt++;
  netClearTimers();
  Object.keys(NET.conns).forEach(function(id){
    try{ NET.conns[id].close(); }catch(e){}
  });
  NET.conns={};
  if (NET.hostConn){ try{ NET.hostConn.close(); }catch(e){} NET.hostConn=null; }
  if (NET.peer){ try{ NET.peer.destroy(); }catch(e){} NET.peer=null; }
  NET.mqtt.forEach(function(c){
    /* clear our retained host-presence before leaving gracefully */
    if (NET.mode==="host"&&c.state==="up"&&NET.code)
      c.publish(netMqttTopic(NET.code,"host"),"",true);
    c.close(true);
  });
  NET.mqtt=[];
  NET.invites.forEach(function(inv){
    try{ inv.conn.close(); }catch(e){}
  });
  NET.invites=[];
  NET.pendingPcs.forEach(function(pc){ try{ pc.close(); }catch(e){} });
  NET.pendingPcs=[];
  NET.mqttSeen={};
  NET.transports={};
  NET.peerOpened=false;
  NET.connecting=false; NET.welcomed=false;
  netRenderTransports();
  netRenderInvites();
}
export function netCloseGuestSignaling(){
  NET.mqtt.forEach(function(c){ c.close(true); });
  NET.mqtt=[];
}
export function netSetConnectButtons(disabled){
  ["hostbtn","joinbtn","joininvitebtn","joinshowbtn"].forEach(function(id){
    var b=$(id); if (b) b.disabled=disabled;
  });
}
export function netGuestAttemptDone(via){
  NET.via=via||NET.via;
  netClearTimers();
  netCloseGuestSignaling();
  NET.connecting=false;
  netSetConnectButtons(false);
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initNetSignaling() {
/* ---- signaling transports ----
   1) PeerJS cloud (0.peerjs.com:443), with one retry.
   2-6) Public MQTT-over-WebSocket brokers (hand-rolled MQTT 3.1.1 below),
      443 endpoints first. Host listens on all of them at once under the
      same room code; guests try PeerJS first, then all brokers.
   7) Backup copy-paste codes (compressed SDP) — no service at all.
   Every transport ends in the same RTC data channel + hello/welcome
   protocol, so gameplay sync is identical whichever one connects. */
/* Relay (TURN) servers matter most on strict networks: when a firewall
   blocks direct peer traffic, the game data relays through these instead.
   Open Relay listens on ports 80 and 443 over UDP, TCP and TLS, so at
   least one path looks like ordinary web traffic. The same list is
   passed to PeerJS connections (netPeerOptions) and to every manual /
   backup RTCPeerConnection (netNewPeerConnection). */
NET_ICE_SERVERS = [
  {urls:["stun:stun.l.google.com:19302","stun:stun1.l.google.com:19302",
         "stun:stun.cloudflare.com:3478","stun:openrelay.metered.ca:80"]},
  {urls:["turn:openrelay.metered.ca:80",
         "turn:openrelay.metered.ca:443",
         "turn:openrelay.metered.ca:80?transport=tcp",
         "turn:openrelay.metered.ca:443?transport=tcp",
         "turns:openrelay.metered.ca:443?transport=tcp"],
   username:"openrelayproject",credential:"openrelayproject"},
  {urls:["turn:eu-0.turn.peerjs.com:3478",
         "turn:us-0.turn.peerjs.com:3478",
         "turn:eu-0.turn.peerjs.com:3478?transport=tcp",
         "turn:us-0.turn.peerjs.com:3478?transport=tcp"],
   username:"peerjs",credential:"peerjsp"}
];
/* Signaling services, most firewall-friendly first: PeerJS cloud is
   wss on 443, then MQTT brokers on 443, then the odd-port brokers
   (8084/8884) that strict firewalls often block. Host listens on all
   of them at once; guests try them all. Shiftr's public broker needs
   its public/public login. */
NET_MQTT_BROKERS = [
  {id:"shiftr",label:"Shiftr (port 443)",url:"wss://public.cloud.shiftr.io:443/",
   user:"public",pass:"public"},
  {id:"eclipse",label:"Eclipse (port 443)",url:"wss://mqtt.eclipseprojects.io:443/mqtt"},
  {id:"emqx",label:"EMQX (port 8084)",url:"wss://broker.emqx.io:8084/mqtt"},
  {id:"hivemq",label:"HiveMQ (port 8884)",url:"wss://broker.hivemq.com:8884/mqtt"},
  {id:"emqxcn",label:"EMQX backup (port 8084)",url:"wss://broker-cn.emqx.io:8084/mqtt"}
];
NET_SERVICE_COUNT = 1+NET_MQTT_BROKERS.length;
}
