/* Full screen, from the settings or for keeping Ctrl + W in the game. In Chrome, Edge and the like the page may also keep Esc and
   the tab shortcuts for itself, so Esc opens the game menu instead of leaving full screen; holding it down still leaves. */
import { $ } from "../core/utils";

var HELD=["KeyW","KeyT","KeyN","Escape"], root=document.documentElement;
var ask=root.requestFullscreen||root.webkitRequestFullscreen, leave=document.exitFullscreen||document.webkitExitFullscreen;
export function canHoldKeys(){ return !!(navigator.keyboard&&navigator.keyboard.lock&&root.requestFullscreen); }
export function isFullScreen(){ return !!(document.fullscreenElement||document.webkitFullscreenElement); }
export function setFullScreen(on){
  if (on===isFullScreen()) return;
  if (!on){ if (canHoldKeys()) navigator.keyboard.unlock(); Promise.resolve(leave.call(document)).catch(show); return; }
  Promise.resolve(ask.call(root,{navigationUI:"hide"})).then(function(){ return canHoldKeys()?navigator.keyboard.lock(HELD):null; }).then(show,show);
}
export function onFullScreen(fn){ ["fullscreenchange","webkitfullscreenchange"].forEach(function(t){ document.addEventListener(t,fn); }); }
function show(){
  var on=isFullScreen();
  document.querySelectorAll("[data-screen]").forEach(function(b){ b.setAttribute("aria-pressed",String((b.dataset.screen==="full")===on)); });
  $("screennote").textContent=!canHoldKeys()?"Esc leaves full screen in this browser.":on?"Esc opens the menu. Hold Esc to leave full screen.":"In full screen, Ctrl + W and Esc stay in the game.";
}
export function initFullScreen(){
  if (!ask){ $("screenrow").classList.add("hidden"); $("screennote").classList.add("hidden"); return; }      /* iPhones cannot */
  document.querySelectorAll("[data-screen]").forEach(function(b){ b.addEventListener("click",function(){ setFullScreen(b.dataset.screen==="full"); }); });
  onFullScreen(show); show();
}
