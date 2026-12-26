import { paintball, setPaintball } from "../render/bulletHoles.js";
import { SPRINT_FEELS, sprintFeel } from "../render/sprintFeel";
import { difficulty } from "../game/difficulty";
import { mapId, mapName } from "../modes/layouts";
import { chooseTeam } from "../modes/defuse.js";
import { OUTLINE_COLORS, outlineSetting, setOutline } from "../render/outline.js";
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
}
export function chooseMode(mode){
  $("diffrow").classList.toggle("hidden",mode!=="zombies");
  S.menuMode=mode;
  if (canPick()){ S.gameMode=mode; S.mapId=mapId(S.menuMap,mode); }
  $("maprow").classList.toggle("hidden",mode==="zombies");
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
  showDifficulty();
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
  var sliders=[["fovmenu","fovmenuval"]];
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
  var feels=$("sprintfeel");
  SPRINT_FEELS.forEach(function(f){
    var b=document.createElement("button");
    b.type="button"; b.className="opt"; b.dataset.feel=f.id; b.textContent=f.label;
    b.addEventListener("click",function(){
      S.sprintFeel=f.id;
      try{ localStorage.setItem("dg_sprintfeel",f.id); }catch(e){ /* private mode */ }
      showFeel();
    });
    feels.appendChild(b);
  });
  function showFeel(){
    Array.prototype.forEach.call(feels.children,function(b){
      b.setAttribute("aria-pressed",String(b.dataset.feel===S.sprintFeel)); });
  }
  try{ S.sprintFeel=sprintFeel(localStorage.getItem("dg_sprintfeel")).id; }catch(e){ S.sprintFeel="subtle"; }
  showFeel();
  try{ S.toggleSprint=localStorage.getItem("dg_sprint")==="toggle"; }catch(e){ S.toggleSprint=false; }
  showSprint();
  function showFov(){
    sliders.forEach(function(p){ $(p[0]).value=S.baseFov; $(p[1]).textContent=S.baseFov+"°"; });
  }
  sliders.forEach(function(p){
    $(p[0]).addEventListener("input",function(){
      S.baseFov=parseInt($(p[0]).value,10)||74;
      meta.fov=S.baseFov; saveMeta();
      showFov();
    });
  });
  showFov();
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

export function initOutlinePicker(){
  var box=$("outlinecolors"), custom=$("outlinecustom"), on=$("outlineon");
  function sync(){
    custom.value=outlineSetting.color; on.checked=outlineSetting.on;
    Array.prototype.forEach.call(box.children,function(b){
      b.setAttribute("aria-pressed",String(b.dataset.color===outlineSetting.color));
    });
  }
  OUTLINE_COLORS.forEach(function(c){
    var b=document.createElement("button");
    b.type="button"; b.className="swatch"; b.dataset.color=c; b.style.background=c;
    b.setAttribute("aria-label","Outline colour "+c);
    b.addEventListener("click",function(){ setOutline(c,true); sync(); });
    box.appendChild(b);
  });
  custom.addEventListener("input",function(){ setOutline(custom.value,true); sync(); });
  on.addEventListener("change",function(){ setOutline(null,on.checked); sync(); });
  sync();
}
