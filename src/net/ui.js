import { placeSettings } from "../ui/menu.js";
import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { audio } from "../audio/engine.js";
import { buildMetaUI } from "../game/meta.js";
import { NET, netSend } from "./common.js";
import { netCallout } from "./players.js";
import { netCloseManual, netCopyWithFeedback, netInviteLink, netOpenManual, netRequireName, netSelectField, netShowView, netStatus } from "./lobby.js";
import { netRenderTransports } from "./signaling.js";
import { netHostGame, netJoinGame, netLeaveSession, netManualGenerateInvite, netManualHost, netManualJoin, netStartCoop } from "./session.js";
import { menuZombies, spawnMenuZombies } from "../game/flow.js";


/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initNetUi() {
/* ---- UI wiring ---- */
(function(){
  try{
    var savedName=localStorage.getItem("deadground-name");
    if (savedName) $("coopname").value=savedName;
  }catch(e){}
  /* Invite link (#room=CODE or ?room=CODE, optional host=Name): one
     big Join button, no code typing. Both forms are read because
     link routing can strip a query string but never a fragment. */
  try{
    var params=new URLSearchParams(location.search);
    var hashParams=new URLSearchParams(
      (location.hash||"").replace(/^#/,"").replace(/;/g,"&"));
    var room=(params.get("room")||hashParams.get("room")||"").toUpperCase()
      .replace(/[^A-Z0-9]/g,"");
    if (room.length>=6){
      NET.inviteRoom=room;
      NET.inviteHost=(params.get("host")||hashParams.get("host")||"").slice(0,16);
      $("coopcode").value=room;
      $("invitetitle").textContent=NET.inviteHost
        ? NET.inviteHost+" invited you to play!"
        : "Your friend invited you to play!";
      $("joininvitebtn").textContent=NET.inviteHost
        ? "Join "+NET.inviteHost+"'s game" : "Join game";
    }
  }catch(e){}
  netShowView("home");
  if (NET.inviteRoom){
    setTimeout(function(){
      $("coopbox").scrollIntoView({behavior:"smooth",block:"start"});
      try{
        if (!$("coopname").value.trim()) $("coopname").focus();
        else $("joininvitebtn").focus();
      }catch(e){}
    },350);
  }
  $("hostbtn").addEventListener("click",function(){ audio(); netHostGame(); });
  $("joinshowbtn").addEventListener("click",function(){
    if (!netRequireName()) return;
    netShowView("join");
    netStatus("");
    setTimeout(function(){ try{ $("coopcode").focus(); }catch(e){} },60);
  });
  $("joininvitebtn").addEventListener("click",function(){
    audio(); netJoinGame(NET.inviteRoom);
  });
  $("hostinsteadbtn").addEventListener("click",function(){
    NET.inviteRoom=""; NET.inviteHost="";
    netShowView("home");
    netStatus("");
  });
  $("joinbackbtn").addEventListener("click",function(){
    if (NET.mode==="guest"&&NET.connecting) netLeaveSession(true);
    netShowView("home");
    netStatus("");
  });
  $("joinbtn").addEventListener("click",function(){ audio(); netJoinGame(); });
  $("coopcode").addEventListener("keydown",function(e){
    if (e.key==="Enter") netJoinGame();
  });
  $("coopname").addEventListener("input",function(){
    $("coopname").classList.remove("need");
  });
  $("coopname").addEventListener("keydown",function(e){
    if (e.key!=="Enter") return;
    if (NET.inviteRoom&&NET.mode==="solo") netJoinGame(NET.inviteRoom);
    else if (!$("coopjoin").classList.contains("hidden")) netJoinGame();
    else netHostGame();
  });
  $("coopstartbtn").addEventListener("click",function(){
    audio(); netStartCoop();
  });
  $("copyinvitelinkbtn").addEventListener("click",function(){
    var field=$("invitelinkfield");
    field.value=netInviteLink();
    netCopyWithFeedback(this,field.value,
      "<b>Invite link copied ✓</b> Send it to your friends. They click "+
      "it, type their name, and hit <b>Join game</b> \u2014 no code to type.",
      field);
  });
  $("invitelinkfield").addEventListener("click",function(){
    netSelectField(this);
  });
  $("invitelinkfield").addEventListener("focus",function(){
    netSelectField(this);
  });
  $("copylinkbtn").addEventListener("click",function(){
    netCopyWithFeedback(this,
      "Join my Dead Ground game: "+netInviteLink()+
      " — click the link, type your name, and hit JOIN GAME. "+
      "If the link won't open, enter this code instead: "+NET.code,
      "<b>Invite message copied ✓</b> Send it to your friends. They "+
      "click the link, type their name, and hit <b>Join game</b>.");
  });
  $("copycodebtn").addEventListener("click",function(){
    netCopyWithFeedback(this,NET.code,
      "<b>Code copied ✓</b> Friends hit <b>Join game</b> and enter "+
      "<b>"+NET.code+"</b>.");
  });
  $("coopactionbtn").addEventListener("click",function(){
    if (NET.statusAction) NET.statusAction();
  });
  $("backuplink").addEventListener("click",function(){
    if (NET.mode==="host") netOpenManual("host");
    else if (NET.mode==="guest") netOpenManual("guest");
    else netOpenManual(NET.manualMode);
  });
  $("manualhidebtn").addEventListener("click",function(){
    netCloseManual();
  });
  $("manualchoosehost").addEventListener("click",function(){
    audio();
    if (!netRequireName()) return;
    NET.manualMode="host";
    netOpenManual("host",false);
    netManualHost();
  });
  $("manualchooseguest").addEventListener("click",function(){
    NET.manualMode="guest";
    netOpenManual("guest",false);
    setTimeout(function(){
      try{ $("manualinvitein").focus(); }catch(e){}
    },60);
  });
  $("manualhostbtn").addEventListener("click",function(){
    audio(); netManualHost();
  });
  $("manualinvitebtn").addEventListener("click",function(){
    audio(); netManualGenerateInvite();
  });
  $("manualanswerbtn").addEventListener("click",function(){
    audio(); netManualJoin($("manualinvitein").value);
  });
  $("manualanswercopy").addEventListener("click",function(){
    var ta=$("manualanswerout");
    ta.select();
    netCopyWithFeedback(this,ta.value,
      "<b>Reply code copied ✓</b> Send it back to your friend, then "+
      "keep this page open.",ta);
  });
  $("detailstoggle").addEventListener("click",function(){
    NET.detailsOpen=!NET.detailsOpen;
    this.setAttribute("aria-expanded",NET.detailsOpen?"true":"false");
    this.textContent=NET.detailsOpen
      ? "Hide connection details" : "Connection details";
    netRenderTransports();
  });
  $("leavelobbybtn").addEventListener("click",function(){
    netLeaveSession(false);
    netCloseManual();
    netShowView("home");
    netStatus("You left. Host or join whenever you're ready.");
  });
  $("rejoinbtn").addEventListener("click",function(){ netSend({t:"rejoin"}); });
  $("leavesquadbtn").addEventListener("click",function(){
    netLeaveSession(false);
    netCloseManual();
    NET.pauseOverlay=false;
    $("paused").classList.add("hidden"); placeSettings("tab-settings");
    S.inMenu=true;
    $("hud").classList.add("hidden");
    $("cross").classList.add("hidden");
    $("start").classList.remove("hidden");
    if (!menuZombies.length) spawnMenuZombies();
    buildMetaUI();
    netStatus("You left the game.");
  });
  document.querySelectorAll("#callouts button").forEach(function(b){
    b.addEventListener("click",function(){
      netCallout(b.getAttribute("data-call"));
      b.blur();
    });
  });
})();
}
