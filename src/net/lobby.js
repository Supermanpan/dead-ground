import { mapName } from "../modes/layouts";
import { assignTeams } from "../modes/defuse.js";
import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { escapeHtml } from "../input/input.js";
import { NET, netMaxPlayers, netSyncLocalRecord } from "./common.js";
import { netRenderInvites } from "./session.js";


/* ---- lobby / session ----
   The main UI speaks plain English only. Anything technical (which
   connection services are up, relay servers, error codes) lives behind
   the collapsed "Connection details" toggle. */
export function netStatus(html,actionLabel,actionFn){
  var el=$("coopstatus");
  if (el) el.innerHTML=html||"";
  var btn=$("coopactionbtn");
  NET.statusAction=actionFn||null;
  if (btn){
    if (actionLabel&&actionFn){
      btn.textContent=actionLabel;
      btn.classList.remove("hidden");
    } else btn.classList.add("hidden");
  }
}
export function netShowView(view){
  /* view: "home" | "join" | "lobby" */
  var invited=!!NET.inviteRoom&&view==="home"&&NET.mode==="solo";
  $("invitebanner").classList.toggle("hidden",!invited);
  $("coophome").classList.toggle("hidden",view!=="home");
  $("coopjoin").classList.toggle("hidden",view!=="join");
  $("lobby").classList.toggle("hidden",view!=="lobby");
  $("namewrap").classList.toggle("hidden",view==="lobby");
  if (view!=="lobby") $("lobbymode").textContent="";
  if (view==="home"){
    var showInvite=invited;
    $("invitejoin").classList.toggle("hidden",!showInvite);
    document.querySelector("#coophome .bigchoice")
      .classList.toggle("hidden",showInvite);
  }
}
export function netOpenManual(mode,scroll){
  var box=$("manualbox");
  box.classList.remove("hidden");
  $("backuprow").classList.add("hidden");
  if (mode) NET.manualMode=mode;
  var m=NET.manualMode;
  $("manualchoose").classList.toggle("hidden",!!m);
  $("manualhost").classList.toggle("hidden",m!=="host");
  $("manualguest").classList.toggle("hidden",m!=="guest");
  netRenderInvites();
  if (scroll!==false)
    box.scrollIntoView({behavior:"smooth",block:"nearest"});
}
export function netCloseManual(){
  $("manualbox").classList.add("hidden");
  $("backuprow").classList.remove("hidden");
}
export function netFlashManual(){
  var box=$("manualbox");
  box.classList.add("flash");
  setTimeout(function(){ box.classList.remove("flash"); },4000);
}
export function netRequireName(){
  var input=$("coopname");
  var v=(input.value||"").trim();
  if (!v){
    input.classList.add("need");
    netStatus('<span class="err"><b>Type your name first</b> — '+
      "that's how your friends will see you in the game.</span>");
    input.scrollIntoView({behavior:"smooth",block:"center"});
    setTimeout(function(){ try{ input.focus(); }catch(e){} },250);
    return false;
  }
  input.classList.remove("need");
  return true;
}
export function netRoomCode(){
  var alphabet="ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  var bytes=new Uint8Array(8);
  if (window.crypto&&crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (var i=0;i<8;i++) bytes[i]=Math.floor(Math.random()*256);
  var code="";
  for (var j=0;j<8;j++) code+=alphabet[bytes[j]%alphabet.length];
  return code;
}
export function netPeerId(code){ return "deadground-v1-"+code.toLowerCase(); }
export function netReadName(){
  var v=($("coopname").value||"").trim().slice(0,16);
  NET.myName=v||"Player";
  try{ localStorage.setItem("deadground-name",NET.myName); }catch(e){}
  return NET.myName;
}
export function netInviteLink(code){
  /* Hash form: a #room=CODE fragment is never sent to a server and
     survives redirects that strip a ?room= query string. The loader
     accepts both forms. */
  /* Friends join at the same address the host is playing on. */
  return location.origin+location.pathname+"#room="+encodeURIComponent(code||NET.code);
}
/* Copy that never lies: resolves true only when a copy actually
   happened. Chain: async clipboard API -> execCommand('copy') on a
   selected field -> false, and the caller selects the text and tells
   the user to press Ctrl+C. Inside embedded views the clipboard API
   is often denied by permissions policy; execCommand on a visible
   selected field still works there. */
export function netCopyToClipboard(text,field){
  function execCopy(){
    try{
      var el=field;
      if (!el||el.value!==text){
        el=document.createElement("textarea");
        el.value=text;
        el.setAttribute("readonly","");
        el.style.position="fixed"; el.style.left="-9999px"; el.style.top="0";
        document.body.appendChild(el);
      }
      el.focus(); el.select();
      try{ el.setSelectionRange(0,text.length); }catch(e){}
      var ok=document.execCommand("copy");
      if (el!==field&&el.parentNode) el.parentNode.removeChild(el);
      return !!ok;
    }catch(e){ return false; }
  }
  if (navigator.clipboard&&navigator.clipboard.writeText&&window.isSecureContext){
    return navigator.clipboard.writeText(text).then(
      function(){ return true; },
      function(){ return execCopy(); });
  }
  return Promise.resolve(execCopy());
}
export function netSelectField(field){
  if (!field) return;
  try{
    field.focus(); field.select();
    field.setSelectionRange(0,field.value.length);
  }catch(e){}
}
export function netCopyWithFeedback(btn,text,okHtml,field){
  /* Remember the button's real label once: a rapid second click while
     it still reads "Copied \u2713" must not make that the label a later
     failure restores (which would falsely claim success). */
  if (btn&&!btn._copyLabel) btn._copyLabel=btn.innerHTML;
  var label=btn?btn._copyLabel:"";
  var tempField=null;
  if (!field){
    /* Every copy action gets a visible selectable field, so a blocked
       clipboard still leaves text the user can select + Ctrl+C. */
    tempField=document.createElement("textarea");
    tempField.value=text;
    tempField.setAttribute("readonly","");
    tempField.setAttribute("aria-label","Text to copy — selected, press Ctrl+C");
    tempField.style.cssText="width:100%;box-sizing:border-box;margin-top:8px;"+
      "background:rgba(0,0,0,.65);border:2px solid rgba(87,215,255,.7);"+
      "color:#bfeaff;padding:11px;font:inherit;font-size:13px;min-height:56px;"+
      "border-radius:6px;word-break:break-all";
    tempField.addEventListener("click",function(){ netSelectField(tempField); });
    if (btn&&btn.parentNode) btn.parentNode.insertBefore(tempField,btn.nextSibling);
    else $("coopstatus").appendChild(tempField);
    field=tempField;
  }
  /* Immediate feedback: a click must never look like it did nothing,
     even while the clipboard request is still in flight. */
  if (btn) btn.textContent="Copying\u2026";
  netStatus("Copying\u2026");
  function done(){
    if (tempField&&tempField.parentNode) tempField.parentNode.removeChild(tempField);
    if (btn){
      btn.textContent="Copied \u2713";
      setTimeout(function(){ btn.innerHTML=label; },2200);
    }
    NET.lastCopyAt=Date.now();
    if (okHtml) netStatus(okHtml);
  }
  function failed(){
    NET.lastCopyAt=Date.now();
    if (btn) btn.innerHTML=label;
    netSelectField(field);
    netStatus('<span class="err"><b>Copy didn\u2019t go through</b> \u2014 '+
      "the text above is selected. Press <b>Ctrl+C</b> "+
      "(<b>Cmd+C</b> on Mac) to copy it, then send it to your friends.</span>");
  }
  netCopyToClipboard(text,field).then(function(ok){
    if (ok){ done(); return; }
    /* Last resort on devices that have it: the system share sheet. */
    if (navigator.share){
      navigator.share({title:"Dead Ground co-op",text:text}).then(
        function(){
          if (tempField&&tempField.parentNode)
            tempField.parentNode.removeChild(tempField);
          if (btn){
            btn.textContent="Shared \u2713";
            setTimeout(function(){ btn.innerHTML=label; },2200);
          }
          netStatus("<b>Invite sent \u2713</b> Your friends click the link, "+
            "type their name, and hit <b>Join game</b>.");
        },
        function(){ failed(); });
    } else failed();
  });
}
export function netRenderLobby(){
  if (!NET.lobby){
    if (NET.mode==="solo") netShowView("home");
    else $("lobby").classList.add("hidden");
    return;
  }
  netShowView("lobby");
  $("roomcode").textContent=NET.code||"········";
  var linkField=$("invitelinkfield");
  if (linkField) linkField.value=NET.code?netInviteLink():"";
  var isHost=NET.mode==="host";
  $("hoststeps").classList.toggle("hidden",!isHost);
  $("guestwait").classList.toggle("hidden",isHost);
  /* The invite link stays visible on the host screen no matter what —
     even when backup codes auto-open after a blocked connection. */
  $("hoststep1").classList.remove("hidden");
  $("hoststep2").classList.remove("hidden");
  $("hoststep3num").textContent="3";
  $("hoststeps").classList.toggle("again",!!NET.returned);   /* friends are here already: who is in and Start come first */
  netSyncLocalRecord();
  var rows=Object.keys(NET.players).map(function(id){ return NET.players[id]; })
    .sort(function(a,b){ return a.slot-b.slot; });
  var defuse=S.gameMode==="defuse";
  if (defuse&&isHost) assignTeams();
  var line=function(pl){
    return '<div class="lobbyplayer"><span class="dot" style="background:'+
      pl.color+'"></span>'+escapeHtml(pl.name)+
      (pl.id===NET.myId?" (you)":"")+
      '<span class="tag2">'+(pl.slot===0?"Host":"In ✓")+"</span></div>";
  };
  var html=rows.map(line).join("");
  if (defuse) html=["ct","t"].map(function(side){
    var mates=rows.filter(function(pl){ return pl.team===side; });
    var mine=mates.some(function(pl){ return pl.id===NET.myId; });
    return '<div class="teamhead '+side+'"><b>'+(side==="ct"?"Counter-Terrorists":"Terrorists")+" "+mates.length+
      "/5</b>"+(mine||NET.started||mates.length>=5?"":'<button type="button" data-team="'+side+'">Join</button>')+
      "</div>"+mates.map(line).join("");
  }).join("");
  if (!defuse) for (var i=rows.length;i<netMaxPlayers();i++)
    html+='<div class="lobbyplayer" style="opacity:.45">'+
      '<span class="dot" style="background:#555"></span>Waiting for a friend…'+
      "</div>";
  $("lobbymode").textContent="Mode: "+(S.gameMode==="zombies"?"Zombie Survival":(S.gameMode==="defuse"?"Bomb Defusal":"Free For All")+" · "+mapName(S.gameMode,S.mapId))+
    (isHost&&!NET.started?" — you can still change it at the top":"");
  $("rejoinbtn").classList.toggle("hidden",!NET.canRejoin);
  $("lobbyplayers").innerHTML=html;
  $("lobbyplayersguest").innerHTML=html;
  var count=rows.length+"/"+netMaxPlayers();
  $("lobbycount").textContent=rows.length>1
    ? rows.length+" players in — ready when you are ("+count+")"
    : "Waiting for friends… ("+count+")";
  $("lobbycountguest").innerHTML=
    '<div style="font-size:17px;font-weight:900;color:#bfeaff;margin-bottom:8px">'+
    rows.length+" players in ("+count+")</div>";
  var startBtn=$("coopstartbtn");
  startBtn.disabled=false;
  startBtn.textContent=NET.started?"Restart game"
    :"Start game ("+count+")";
}
export function netPeerErrorText(err){
  var type=err&&err.type?err.type:"";
  if (type==="peer-unavailable")
    return "Couldn't find that game. Check the code, and make sure your friend still has the game open.";
  if (type==="browser-incompatible")
    return "This browser can't do multiplayer. Try Chrome, Edge, Firefox or Safari.";
  return "Couldn't connect. One of your networks may be blocking it — the backup codes below still work.";
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initNetLobby() {
}
