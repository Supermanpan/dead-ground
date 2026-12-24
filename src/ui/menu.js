import { difficulty } from "../game/difficulty";
import { mapId, mapName } from "../modes/layouts";
import { chooseTeam } from "../modes/defuse.js";
import { OUTLINE_COLORS, outlineSetting, setOutline } from "../render/outline.js";
import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { buildMetaUI, meta, saveMeta } from "../game/meta.js";
import { exitToMenu, startGame } from "../game/flow.js";
import { netStartCoop } from "../net/session.js";
import { NET } from "../net/common.js";

export function showTab(name){
  document.querySelectorAll(".tabs button").forEach(function(b){
    b.setAttribute("aria-selected",String(b.dataset.tab===name));
  });
  document.querySelectorAll(".tabpage").forEach(function(p){
    p.classList.toggle("hidden",p.id!=="tab-"+name);
  });
}
/* Which game Solo and Host will start. Joining takes the host's choice. */
function showDifficulty(){
  document.querySelectorAll("#diffrow button").forEach(function(b){
    b.setAttribute("aria-pressed",String(b.dataset.diff===S.difficulty));
  });
  $("diffnote").textContent=difficulty(S.difficulty).note+" In co-op the host's choice applies.";
}
function showMaps(){
  document.querySelectorAll("#maprow button").forEach(function(b){
    b.textContent=mapName(S.menuMode,b.dataset.map);
    b.setAttribute("aria-pressed",String(b.dataset.map===S.menuMap));
  });
}
export function chooseMode(mode){
  $("diffrow").classList.toggle("hidden",mode!=="zombies");
  S.menuMode=mode;
  if (NET.mode==="solo"){ S.gameMode=mode; S.mapId=S.menuMap; }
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
      if (NET.mode!=="solo") return;
      S.menuMap=S.mapId=mapId(b.dataset.map);
      try{ localStorage.setItem("dg_map",S.menuMap); }catch(e){ /* private mode */ }
      showMaps();
    });
  });
/* tabs, mode cards, FOV sliders + menu button wiring */
(function(){
  document.querySelectorAll(".tabs button").forEach(function(b){
    b.addEventListener("click",function(){ showTab(b.dataset.tab); });
  });
  document.querySelectorAll(".mode").forEach(function(b){
    b.addEventListener("click",function(){
      /* the mode is fixed while a lobby is open */
      if (NET.mode!=="solo") return;
      chooseMode(b.dataset.mode);
    });
  });
  var sliders=[["fovslider","fovval"],["fovmenu","fovmenuval"]];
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
  $("menubtn").addEventListener("click",exitToMenu);
  ["lobbyplayers","lobbyplayersguest"].forEach(function(id){
    $(id).addEventListener("click",function(e){
      var b=e.target.closest("[data-team]");
      if (b) chooseTeam(b.dataset.team);
    });
  });
  $("ffa-menu").addEventListener("click",exitToMenu);
  $("ffa-again").addEventListener("click",function(){
    if (NET.mode==="host") netStartCoop();
    else if (NET.mode==="solo") startGame();
  });
  /* leaving mid-run throws the run away, so ask for a second click;
     opening the pause menu again (showPause) disarms it */
  var xb=$("exitbtn");
  xb.addEventListener("click",function(){
    if (xb.dataset.armed){ exitToMenu(); return; }
    xb.dataset.armed="1"; xb.textContent="Click again to end run";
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
