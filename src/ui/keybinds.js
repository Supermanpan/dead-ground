/* The key bindings window, opened from Settings and from the controls list, in the main menu and the Esc menu. */
import { $ } from "../core/utils";
import { S } from "../core/state.js";
import { ACTION_GROUPS, actionName, initKeys, keyName, physicalKey, isBound, rebind, refusal, resetKeys, unbind, wheelTurn } from "../input/keybinds";
import { clearKeys } from "../input/input.js";
import { updateWeaponUI } from "./hud.js";

var waiting=null;       /* the action whose new key we are listening for */
export function keybindsOpen(){ return !$("keybinds").classList.contains("hidden"); }
export function openKeybinds(){
  say("Click an action, then press the key, mouse button or wheel you want."); render();
  $("keybinds").classList.remove("hidden"); $("keybinds").querySelector(".panel").scrollTop=0;
}
export function closeKeybinds(){ waiting=null; $("keybinds").classList.add("hidden"); }
function say(text){ $("keysnote").textContent=text; }
function render(){
  document.querySelectorAll("#keyrows [data-bind]").forEach(function(b){
    var on=b.dataset.bind===waiting;
    b.textContent=on?"Press a key…":keyName(b.dataset.bind);
    b.classList.toggle("listening",on);
    b.setAttribute("aria-label",actionName(b.dataset.bind)+": "+b.textContent);
  });
}
/* Ctrl + W closes a tab. Only a full screen page may keep such keys for itself, and only in Chrome, Edge and the like. */
var held=["KeyW","KeyT","KeyN","Escape"], canHold=function(){ return !!(navigator.keyboard&&navigator.keyboard.lock&&document.documentElement.requestFullscreen); };
function fullScreen(){
  document.documentElement.requestFullscreen().then(function(){ return navigator.keyboard.lock(held); }).then(ctrlNote,ctrlNote);
}
function ctrlNote(){
  var on=isBound("control"), full=!!document.fullscreenElement;
  $("ctrlnote").classList.toggle("hidden",!on);
  $("ctrltext").textContent=canHold()?(full?"Full screen is on: Ctrl + W stays in the game.":"Ctrl + W closes the tab. In full screen it stays in the game."):"Ctrl + W closes the tab in this browser. It will ask you first during a game.";
  $("ctrlfull").classList.toggle("hidden",!canHold()||full);
}
/* Every place in the menus that names a key. */
function relabel(){
  document.querySelectorAll("[data-act]").forEach(function(el){ el.textContent=keyName(el.dataset.act); });
  if (S.G) updateWeaponUI();
  ctrlNote();
}
function take(key){
  var id=waiting, no=refusal(key);
  if (no){ say(no); return; }
  waiting=null;
  var other=rebind(id,key);
  clearKeys(); S.mouseDown=false; S.rmbHeld=false;
  say(actionName(id)+" is now "+keyName(id)+"."+(!other?"":keyName(other)==="None"?" "+actionName(other)+" has no key now, so give it a new one.":" "+actionName(other)+" moved to "+keyName(other)+"."));
  render(); relabel();
}
function stop(e){ e.preventDefault(); e.stopImmediatePropagation(); }
export function initKeybinds(){
  initKeys();
  ACTION_GROUPS.forEach(function(g){
    var box=document.createElement("section"), h=document.createElement("h3");
    h.textContent=g.title; box.appendChild(h);
    g.actions.forEach(function(a){
      var row=document.createElement("div"), name=document.createElement("span"), b=document.createElement("button");
      row.className="keyrow"; name.textContent=a.name; b.type="button"; b.className="opt"; b.dataset.bind=a.id;
      b.addEventListener("click",function(){ waiting=a.id; say("Press the new key for “"+a.name+"”. Esc cancels"+(a.id==="jump2"?", Delete removes it.":".")); render(); });
      row.appendChild(name); row.appendChild(b); box.appendChild(row);
    });
    $("keyrows").appendChild(box);
  });
  /* While listening, the next press belongs to us alone. */
  window.addEventListener("keydown",function(e){
    if (!waiting) return;
    stop(e);
    if (e.repeat) return;
    if (e.key==="Escape"){ waiting=null; say("Nothing changed."); render(); return; }
    if (e.key==="Delete"&&unbind(waiting)){ say(actionName(waiting)+" has no key now."); waiting=null; clearKeys(); render(); relabel(); return; }
    take(physicalKey(e));
  },true);
  window.addEventListener("mousedown",function(e){ if (waiting){ stop(e); eat=true; take("mouse"+e.button); } },true);
  /* the click that follows that press must not start a new one */
  var eat=false;
  ["mouseup","click","auxclick"].forEach(function(type){
    window.addEventListener(type,function(e){
      if (!eat||!keybindsOpen()) return;
      stop(e); if (type!=="mouseup") eat=false; else setTimeout(function(){ eat=false; },0);
    },true);
  });
  window.addEventListener("wheel",function(e){
    if (!waiting||!wheelTurn(e)) return;
    stop(e); take(wheelTurn(e)<0?"wheelup":"wheeldown");
  },{capture:true,passive:false});
  document.querySelectorAll(".keysbtn").forEach(function(b){ b.addEventListener("click",openKeybinds); });
  $("ctrlfull").addEventListener("click",fullScreen); document.addEventListener("fullscreenchange",ctrlNote);
  $("keysclose").addEventListener("click",closeKeybinds);
  $("keysreset").addEventListener("click",function(){ waiting=null; resetKeys(); clearKeys(); say("All keys are back to how they came."); render(); relabel(); });
  render(); relabel();
}
