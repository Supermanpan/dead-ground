/* Text chat. The host passes messages on, so it also trims and rate-limits them. */
import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { NET, netPlayerName, netSend, netSendTo } from "../net/common.js";
import { isDefuse, sameTeam } from "../modes/defuse.js";
import { clearKeys } from "../input/input.js";

var MAX=120, SHOWN=9, FADE=9000;
var teamOnly=false, lastFrom={};

export function chatOpen(){ return !$("chatbox").classList.contains("hidden"); }
export function openChat(team){
  if (!S.G||S.inMenu||S.leveling||S.shopOpen) return false;
  teamOnly=!!team&&isDefuse();
  clearKeys(); S.mouseDown=false; S.rmbHeld=false;
  $("chatto").textContent=teamOnly?"Team":"All";
  $("chatbox").classList.remove("hidden"); $("chatlog").classList.add("open");
  $("chatin").value=""; $("chatin").placeholder=NET.mode==="solo"?"Playing solo — nobody else will see this":"";
  $("chatin").focus();
  return true;
}
export function closeChat(){
  if (!chatOpen()) return;
  $("chatbox").classList.add("hidden"); $("chatlog").classList.remove("open");
  $("chatin").blur();
}
export function clearChat(){ $("chatlog").textContent=""; closeChat(); lastFrom={}; }
function clean(text){ return String(text).replace(/\s+/g," ").trim().slice(0,MAX); }
function submit(){
  var text=clean($("chatin").value);
  closeChat();
  if (!text) return;
  if (NET.mode==="solo"){ showChat(NET.myId,text,false); return; }
  if (NET.mode==="host") relayChat(NET.myId,text,teamOnly);
  else netSend({t:"chat",text:text,team:teamOnly});
}
/* Host only: someone said something. */
export function relayChat(from,text,team){
  text=clean(text);
  if (!text||!NET.players[from]) return;
  var now=performance.now();
  if (now-(lastFrom[from]||-1e4)<500) return;
  lastFrom[from]=now;
  team=!!team&&isDefuse();
  Object.keys(NET.players).forEach(function(id){
    if (team&&id!==from&&!sameTeam(id,from)) return;
    if (id===NET.myId) showChat(from,text,team);
    else netSendTo(id,{t:"chat",from:from,text:text,team:team});
  });
}
export function showChat(from,text,team){
  var log=$("chatlog"), line=document.createElement("p"), who=document.createElement("b");
  var pl=NET.players[from];
  who.textContent=(team?"[Team] ":"")+(from===NET.myId?NET.myName||"You":netPlayerName(from))+": ";
  if (pl&&/^#[0-9a-f]{6}$/i.test(pl.color)) who.style.color=pl.color;
  line.appendChild(who); line.appendChild(document.createTextNode(clean(text)));
  log.appendChild(line);
  while (log.children.length>SHOWN) log.firstChild.remove();
  setTimeout(function(){ line.classList.add("old"); },FADE);
}
export function initChat(){
  $("chatin").addEventListener("keydown",function(e){
    e.stopPropagation();
    if (e.key==="Enter"){ e.preventDefault(); submit(); }
    else if (e.key==="Escape") closeChat();
  });
  $("chatin").addEventListener("blur",closeChat);
}
