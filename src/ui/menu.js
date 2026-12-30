import { bloodLevel, setBloodLevel } from "../render/blood.js";
import { initFullScreen } from "./fullScreen.js";
import { paintball, setPaintball } from "../render/bulletHoles.js";
import { difficulty } from "../game/difficulty";
import { mapId, mapName } from "../modes/layouts";
import { loadModels } from "../render/models.js";
import { chooseTeam } from "../modes/defuse.js";
import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { buildMetaUI, meta, saveMeta } from "../game/meta.js";
import { startGame, toLobby, toMenu } from "../game/flow.js";
import { netStartCoop } from "../net/session.js";
import { NET, netBroadcast, netBroadcastRoster } from "../net/common.js";
import { netRenderLobby, netStatus } from "../net/lobby.js";

/* One settings block, shown in the main menu and moved into the Esc menu during a game. */
export function placeSettings(where){
  $(where).appendChild($("settingsbody"));
  $(where==="tab-settings"?"tab-controls":"pausecontrols").appendChild($("controlsbody"));
}
export function showTab(name){
  document.querySelectorAll(".tabs button").forEach(function(b){
    b.setAttribute("aria-selected",String(b.dataset.tab===name));
  });
  document.querySelectorAll(".tabpage").forEach(function(p){
    p.classList.toggle("hidden",p.id!=="tab-"+name);
  });
}
/* The host keeps the pick until the match starts; guests follow along. */
function canPick(){ return NET.mode==="solo"||(NET.mode==="host"&&!NET.started); }
function tellLobby(){
  if (NET.mode!=="host") return;
  netBroadcast({t:"lobbyMode",mode:S.gameMode,map:S.mapId});
  netRenderLobby();        /* sorts defusal teams before the roster goes out */
  netBroadcastRoster();
}
/* Which game Solo and Host will start. Joining takes the host's choice. */
function showDifficulty(){
  document.querySelectorAll("#diffrow button").forEach(function(b){
    b.setAttribute("aria-pressed",String(b.dataset.diff===S.difficulty));
  });
  $("diffnote").textContent=difficulty(S.difficulty).note+" In co-op the host's choice applies.";
}
function showMaps(){
  var now=mapId(S.menuMap,S.menuMode);
  document.querySelectorAll("#maprow button").forEach(function(b){
    b.textContent=mapName(S.menuMode,b.dataset.map);
    b.classList.toggle("hidden",mapId(b.dataset.map,S.menuMode)!==b.dataset.map);   /* not every mode has every map */
    b.setAttribute("aria-pressed",String(b.dataset.map===now));
  });
  $("mapnote").textContent=S.menuMode!=="zombies"?"":now==="ashgrove"?"A small town at dusk: cinema, school, church, motel, farm and more. Every building is open and has at least two ways out.":"Fight in the streets round one big crossing, with a warehouse, a parking garage and a subway station.";
  if (now==="ashgrove"||now==="dust2"||now==="mirage") loadModels(now);                /* so that it is there when you press Play */
}
export function chooseMode(mode){
  $("diffrow").classList.toggle("hidden",mode!=="zombies");
  S.menuMode=mode;
  if (canPick()){ S.gameMode=mode; S.mapId=mapId(S.menuMap,mode); }
  showMaps();
  document.querySelectorAll(".mode").forEach(function(b){
    b.setAttribute("aria-pressed",String(b.dataset.mode===mode));
  });
  var ffa=mode!=="zombies";
  $("startbtn").textContent=ffa?"Explore map solo":"Play solo";
  $("coopsub").textContent="Up to "+(mode==="defuse"?"10":ffa?8:4)+" players. One person hosts, everyone else joins with the link.";
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initUiMenu() {
  document.querySelectorAll("#diffrow button").forEach(function(b){
    b.addEventListener("click",function(){
      S.difficulty=difficulty(b.dataset.diff).id;
      try{ localStorage.setItem("dg_difficulty",S.difficulty); }catch(e){ /* private mode */ }
      showDifficulty();
    });
  });
  showDifficulty(); showMaps();
  document.querySelectorAll("#maprow button").forEach(function(b){
    b.addEventListener("click",function(){
      if (!canPick()) return;
      S.menuMap=S.mapId=mapId(b.dataset.map);
      try{ localStorage.setItem("dg_map",S.menuMap); }catch(e){ /* private mode */ }
      showMaps();
      tellLobby();
    });
  });
/* tabs, mode cards, FOV sliders + menu button wiring */
(function(){
  document.querySelectorAll(".tabs button").forEach(function(b){
    b.addEventListener("click",function(){ showTab(b.dataset.tab); });
  });
  document.querySelectorAll(".mode").forEach(function(b){
    b.addEventListener("click",function(){
      if (!canPick()) return;
      var mode=b.dataset.mode, max=mode==="defuse"?10:mode==="ffa"?8:4;
      if (NET.mode==="host"&&Object.keys(NET.players).length>max){
        netStatus('<span class="err">That mode only fits '+max+" players, and there are more in your lobby.</span>");
        return;
      }
      chooseMode(mode);
      tellLobby();
    });
  });
  document.querySelectorAll("[data-sprint]").forEach(function(b){
    b.addEventListener("click",function(){
      S.toggleSprint=b.dataset.sprint==="toggle";
      try{ localStorage.setItem("dg_sprint",b.dataset.sprint); }catch(e){ /* private mode */ }
      showSprint();
    });
  });
  function showSprint(){
    document.querySelectorAll("[data-sprint]").forEach(function(b){
      b.setAttribute("aria-pressed",String((b.dataset.sprint==="toggle")===S.toggleSprint));
    });
  }
  function showMarks(){
    document.querySelectorAll("[data-marks]").forEach(function(b){
      b.setAttribute("aria-pressed",String((b.dataset.marks==="paint")===paintball())); });
  }
  document.querySelectorAll("[data-marks]").forEach(function(b){
    b.addEventListener("click",function(){ setPaintball(b.dataset.marks==="paint"); showMarks(); });
  });
  showMarks();
  function showBlood(){ document.querySelectorAll("[data-blood]").forEach(function(b){ b.setAttribute("aria-pressed",String(b.dataset.blood===bloodLevel())); }); }
  document.querySelectorAll("[data-blood]").forEach(function(b){ b.addEventListener("click",function(){ setBloodLevel(b.dataset.blood); showBlood(); }); });
  showBlood(); initFullScreen();
  try{ S.toggleSprint=localStorage.getItem("dg_sprint")==="toggle"; }catch(e){ S.toggleSprint=false; }
  showSprint();
  $("menubtn").addEventListener("click",toMenu);
  ["lobbyplayers","lobbyplayersguest"].forEach(function(id){
    $(id).addEventListener("click",function(e){
      var b=e.target.closest("[data-team]");
      if (b) chooseTeam(b.dataset.team);
    });
  });
  $("ffa-menu").addEventListener("click",toMenu);
  document.querySelectorAll(".tolobby").forEach(function(b){ b.addEventListener("click",toLobby); });
  $("ffa-again").addEventListener("click",function(){
    if (NET.mode==="host") netStartCoop();
    else if (NET.mode==="solo") startGame();
  });
  /* leaving mid-run throws the run away, so ask for a second click;
     opening the pause menu again (showPause) disarms it */
  var xb=$("exitbtn");
  xb.addEventListener("click",function(){
    if (xb.dataset.armed){ toMenu(); return; }
    xb.dataset.armed="1"; xb.textContent=NET.mode==="host"?"Click again: ends it for everyone":NET.mode==="guest"?"Click again to leave the match":"Click again to end run";
  });
  buildMetaUI();
})();
}
