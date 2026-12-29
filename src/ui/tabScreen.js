/* Held Tab: the scoreboard in a match; in a zombie run also what you carry and the skills you have picked. */
import { S, isPvp } from "../core/state.js";
import { $, fmtTime } from "../core/utils";
import { WEAPONS } from "../game/state.js";
import { UPGRADES, magSize } from "../game/upgrades.js";
import { LEGENDARY } from "../game/meta.js";
import { ATTACHMENTS, has } from "../game/attachments";
import { difficulty } from "../game/difficulty";
import { drawScoreboard, drawSquad } from "./scoreboard.js";
import { mapName } from "../modes/layouts";

var COLORS={fire:"#ff9a52",storm:"#ffe97a",frost:"#8fe6ff",acid:"#b7f35a",void:"#cf9aff",
  weapon:"#ffb04e",survival:"#ff8a80",tech:"#7df0dd"};
var open=false;

function el(tag,cls,text,parent){
  var e=document.createElement(tag);
  if (cls) e.className=cls;
  if (text!==undefined) e.textContent=text;
  if (parent) parent.appendChild(e);
  return e;
}
function tile(parent,label,value){
  var t=el("div","tstat",undefined,parent);
  el("b","",String(value),t); el("span","",label,t);
}
export function tabOpen(){ return open; }
export function showTabScreen(on){
  open=!!(on&&S.G&&!S.inMenu&&!S.leveling&&!S.shopOpen&&!S.paused);
  $("tabscreen").classList.toggle("hidden",!open); document.body.classList.toggle("tabbed",open);
  if (open) renderTabScreen();
}
export function renderTabScreen(){
  if (!open||!S.G) return;
  var G=S.G, pvp=isPvp();
  $("tab-run").classList.toggle("hidden",pvp);
  if (pvp){ if (S.ffa) drawScoreboard(); return; }
  $("tab-title").textContent=mapName(S.gameMode,S.mapId);
  $("tab-sub").textContent="Zombie Survival · Wave "+G.wave+" · "+difficulty(S.difficulty).label;
  $("tab-clock").textContent=fmtTime(G.t); $("tab-clock").className="";
  drawSquad();
  var stats=$("tab-stats"); stats.textContent="";
  var acc=G.shots?Math.min(100,Math.round(100*G.shotsHit/G.shots)):0;
  tile(stats,"Kills",G.kills);
  tile(stats,"Headshot hits",G.headHits);
  tile(stats,"Accuracy",acc+"%");
  tile(stats,"Damage",Math.round(G.damageDone));
  tile(stats,"Coins",G.coins);
  tile(stats,"Level",G.level);
  tile(stats,"Next level",Math.max(0,Math.ceil(G.xpNext-G.xp))+" XP");
  var guns=$("tab-guns"); guns.textContent="";
  WEAPONS.forEach(function(w,i){
    if (!G.unlocked[i]) return;
    var row=el("div","tgun"+(i===G.weapon?" held":""),undefined,guns);
    var tier=G.stats["gun"+i]||0;
    el("b","",w.name+(tier?" · tier "+tier:""),row);
    var ammo=w.melee?"":G.ammo[i]+" / "+(G.reserve[i]===Infinity?"∞":G.reserve[i])+" · mag "+magSize(i);
    el("span","tammo",ammo,row);
    var chips=el("div","tchips",undefined,row);
    if (G.scopes[w.id]||w.scope) el("i","","Scope",chips);
    ATTACHMENTS.forEach(function(a){ if (has(G.stats["att"+i]||0,a.id)) el("i","",a.name,chips); });
  });
  var skills=$("tab-skills"); skills.textContent="";
  UPGRADES.concat(LEGENDARY).forEach(function(u){
    var lv=G.buffLv[u.id]||0; if (!lv) return;
    var card=el("div","tskill",undefined,skills);
    card.style.borderColor=COLORS[u.cat]||"#ffd75e";
    el("span","ic",u.icon,card);
    var body=el("div","",undefined,card);
    el("b","",u.name+(u.max>1?"  ·  Lv "+lv:""),body);
    el("small","",u.desc,body);
  });
  if (!skills.children.length) el("p","tempty","No skills yet. Level up to pick one.",skills);
}
export function initTabScreen(){
  window.addEventListener("blur",function(){ showTabScreen(false); });
}
