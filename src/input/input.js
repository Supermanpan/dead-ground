import { dropHeld } from "../modes/groundGuns.js";
import { crosshairOpen } from "../ui/crosshairMenu.js";
import { closeKeybinds, keybindsOpen } from "../ui/keybinds.js";
import { actionFor, isBound, physicalKey, wheelTurn } from "./keybinds";
import { showTabScreen } from "../ui/tabScreen.js";
import { isDefuse } from "../modes/defuse.js";
import { isPvp } from "../core/state.js";
import { S } from "../core/state.js";
import { $, clamp } from "../core/utils";
import { applyMute } from "../audio/engine.js";
import { syncMuteButtons } from "../audio/gunSounds.js";
import { camera, renderer } from "../render/renderer.js";
import { tryInteract } from "../world/zones.js";
import { gunRack, nextUnlockedWeapon } from "../game/upgrades.js";
import { WEAPONS } from "../game/state.js";
import { cycleNade, throwNade } from "../combat/grenades.js";
import { startReload, switchWeapon } from "../combat/weapons.js";
import { callOrbital, deployDecoy, redeployTurrets } from "../entities/companions.js";
import { NET } from "../net/common.js";
import { netCallout } from "../net/players.js";
import { closeSoundLab } from "../ui/soundLab.js";
import { closeMixer } from "../ui/mixer.js";
import { escapeShop, shopToBuyMenu } from "../ui/shop.js";
import { buyMenuKey, toggleBuyMenu } from "../modes/buyMenu.js";
import { nadeKey, slotKey, slotWheel } from "../modes/slots.js";
import { placeSettings } from "../ui/menu.js";
import { closeChat, openChat } from "../ui/chat.js";
import { placeBarricade } from "../world/barricades.js";

export var keys, locked, isTouch, joyVec, touchFire, touchSprint, realMouseSeen, joyEl, stickEl, joyId, lookId, lookLast;

export function clearKeys(){ keys={}; }
/* Hold: down means sprint. Toggle: one press starts it, and it lasts until you stop,
   shoot, aim, crouch or press again. */
var sprintOn=false, shiftWas=false;
export function sprintWanted(able){
  var shift=!!keys["shift"];
  if (!S.toggleSprint){ sprintOn=false; shiftWas=shift; return shift||touchSprint; }
  if (shift&&!shiftWas) sprintOn=!sprintOn;
  shiftWas=shift;
  if (!able) sprintOn=false;
  return sprintOn||touchSprint;
}
export function escapeHtml(t){
  return String(t).replace(/[&<>"']/g,function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
  });
}
export function playActive(){
  if (typeof NET!=="undefined"&&NET.mode!=="solo")
    return !!(S.G && S.G.started && !S.G.over && !S.inMenu && !NET.dead);
  return !!(S.G && S.G.started && !S.G.over && !S.paused && !S.leveling && !S.inMenu);
}
/* Pure touch devices aim by dragging and never lock the pointer. */
export function usesMouse(){ return !isTouch || realMouseSeen; }
/* True while the player is in the fight, not in a menu, draft or panel. */
export function aimActive(){
  if (S.shopOpen || S.buyOpen || !playActive() || S.leveling || !usesMouse()) return false;
  if (NET.pauseOverlay) return false;
  if (!$("soundlab").classList.contains("hidden")) return false;
  return $("mixer").classList.contains("hidden");
}
/* Runs every frame: hide the cursor when locked, and ask for a click when
   the game is running but the mouse is not locked yet. */
export function updateCursorState(){
  var active=aimActive();
  document.body.classList.toggle("aiming", active&&locked);
  var h=$("lockhint");
  h.classList.toggle("hidden", !(active&&!locked));
}
export function hideLockHint(){ $("lockhint").classList.add("hidden"); }
/* The browser refused: too soon after Esc, or no click to act on. */
export function onLockFailed(){
  if (NET.mode!=="solo") return; /* co-op keeps running: the on-screen prompt covers it */
  if (!playActive() && !S.paused) return;
  showPause();
  $("pausehint").textContent="The mouse did not lock. Wait a second, then click Resume again.";
}
export function requestLock(){
  if (locked || !usesMouse()) return;
  var canvas=renderer.domElement;
  var plain=function(){
    var pr=canvas.requestPointerLock();
    if (pr&&pr.catch) pr.catch(onLockFailed);
  };
  if (!canvas.requestPointerLock){ onLockFailed(); return; }
  try{
    /* Raw input, like CS2; not every browser supports the option. */
    var pr=canvas.requestPointerLock({unadjustedMovement:true});
    if (pr&&pr.catch) pr.catch(function(e){
      if (e&&e.name==="NotSupportedError") plain(); else onLockFailed();
    });
  }catch(e){ plain(); }
}
export function exitLock(){ if (locked) document.exitPointerLock(); }
export function showPause(){
  if (NET.mode==="solo") S.paused=true; else NET.pauseOverlay=true;
  S.mouseDown=false; S.rmbHeld=false;
  placeSettings("pausesettings");
  $("paused").classList.remove("hidden");
  delete $("exitbtn").dataset.armed; $("exitbtn").textContent=NET.mode==="solo"?"Exit to menu":"Back to lobby";
  $("pausehint").textContent="Click Resume to lock the mouse and keep playing. Esc pauses.";
  hideLockHint();
}
export function hidePause(){
  S.paused=false; NET.pauseOverlay=false;
  $("paused").classList.add("hidden");
  placeSettings("tab-settings");
}
/* With a mouse, play resumes when the lock engages (pointerlockchange). */
export function resumeGame(){
  if (!usesMouse() || locked){ hidePause(); return; }
  if (NET.mode!=="solo") hidePause();
  requestLock();
}
/* Arrow keys turn too. */
export function updateKeyLook(dt){
  if (!playActive()) return;
  var ads=zoomSens()*S.mouseSens/2.5;
  var ax=(keys["arrowright"]?1:0)-(keys["arrowleft"]?1:0);
  var ay=(keys["arrowdown"]?1:0)-(keys["arrowup"]?1:0);
  S.player.yaw-=ax*2.1*ads*dt;
  S.player.pitch=clamp(S.player.pitch-ay*1.5*ads*dt,-1.45,1.45);
}
/* Turning slows with the field of view while aiming. */
function zoomSens(){
  if (!S.G||S.G.ads<0.5) return 1;
  return Math.tan(camera.fov*Math.PI/360)/Math.tan(S.baseFov*Math.PI/360);
}
/* Touch has no held right button, so its aim button toggles. */
export function cycleZoom(){
  if (!playActive()) return;
  S.touchAds=!S.touchAds;
}
export function togglePause(){
  if (!S.G||S.G.over||S.inMenu||S.leveling||S.shopOpen||S.buyOpen) return;
  if (NET.mode!=="solo"){
    $("pausecoopnote").classList.remove("hidden");
    $("leavesquadbtn").classList.remove("hidden");
  }
  if (NET.mode==="solo"?S.paused:NET.pauseOverlay) resumeGame();
  else { showPause(); exitLock(); }
}
export function pauseOnLeave(){
  if (NET.mode!=="solo"){ S.mouseDown=false; S.rmbHeld=false; keys={}; return; }
  if (S.G&&S.G.started&&!S.G.over&&!S.leveling&&!S.inMenu&&!S.paused){
    showPause(); exitLock();
  }
}
export function toggleMute(){
  S.muted=!S.muted;
  applyMute();
  syncMuteButtons();
}
export function enableTouch(){
  if (isTouch) return; isTouch=true;
  document.body.classList.add("touch");
  $("startnote").textContent="Left stick moves, drag right side to aim, hold FIRE to shoot. SPRINT toggles sprint, WEP cycles unlocked weapons, USE interacts, SKILL fires your tech ability.";
}
export function joyMove(e){
  var r=joyEl.getBoundingClientRect(), cx=r.left+r.width/2, cy=r.top+r.height/2;
  var dx=e.clientX-cx, dy=e.clientY-cy, d=Math.hypot(dx,dy), max=r.width/2-8;
  if (d>max){ dx*=max/d; dy*=max/d; d=max; }
  stickEl.style.transform="translate(calc(-50% + "+dx+"px), calc(-50% + "+dy+"px))";
  joyVec.x=dx/max; joyVec.y=dy/max; joyVec.active=d>9;
}
export function joyEnd(e){ if(e.pointerId===joyId){ joyId=null; joyVec.x=joyVec.y=0; joyVec.active=false;
  stickEl.style.transform="translate(-50%,-50%)"; } }
export function lookEnd(e){ if(e.pointerId===lookId) lookId=null; }
export function bindHold(id,down,up){
  var el=$(id);
  el.addEventListener("pointerdown",function(e){ enableTouch(); down(); e.preventDefault(); });
  ["pointerup","pointercancel","pointerleave"].forEach(function(ev){
    el.addEventListener(ev,function(){ if(up)up(); });
  });
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initInputInput() {

/* ============================== input ============================== */
keys = {}; S.mouseDown = false; S.mouseClicked = false; S.rmbHeld = false; S.nadePull = 0; S.nadeCocked = 0;
locked = false; S.paused = false; S.leveling = false; S.inMenu = true;
isTouch = false;
joyVec = {x:0,y:0,active:false}; touchFire = false; S.touchAds = false; touchSprint = false;
S.swayX = 0; S.swayY = 0;
realMouseSeen = false;

document.addEventListener("pointerlockchange", function(){
  var wasLocked=locked;
  locked=!!document.pointerLockElement;
  if (!locked) closeChat();
  /* the lock can arrive a moment late, on top of a menu that needs the mouse */
  if (locked&&(S.buyOpen||S.shopOpen)){ exitLock(); updateCursorState(); return; }
  if (locked) hidePause();
  /* Losing the lock mid-fight (Esc, alt-tab) pauses. */
  else if (wasLocked && S.G && S.G.started && !S.G.over && !S.leveling && !S.inMenu && !S.shopOpen && !S.buyOpen) showPause();
  updateCursorState();
});
window.addEventListener("pointermove", function(e){
  if (e.pointerType==="mouse"||e.pointerType==="pen") realMouseSeen=true;
},{passive:true});
window.addEventListener("pointerdown", function(e){
  if (e.pointerType==="mouse"||e.pointerType==="pen") realMouseSeen=true;
},{passive:true});
document.addEventListener("mousemove", function(e){
  if (!locked || !aimActive()) return;
  /* Guard against the occasional huge jump some browsers report. */
  var dx=clamp(e.movementX,-500,500), dy=clamp(e.movementY,-500,500);
  var sens=S.mouseSens*0.022*Math.PI/180*zoomSens();
  S.player.yaw-=dx*sens;
  /* down the sights, pulling down against recoil uses up the kick before it moves your own aim;
     from the hip the mouse only moves your aim, as in Counter-Strike */
  var down=dy*sens;
  if (down>0&&S.G&&S.G.punchPitch>0){
    var eaten=Math.min(S.G.punchPitch,down*S.G.ads); S.G.punchPitch-=eaten; down-=eaten;
  }
  S.player.pitch=clamp(S.player.pitch-down,-1.45,1.45);
  S.swayX=clamp(S.swayX-dx*0.00035,-0.05,0.05);
  S.swayY=clamp(S.swayY+dy*0.00035,-0.04,0.04);
});
renderer.domElement.addEventListener("mousedown", function(e){
  if (!S.G||S.paused||S.leveling||S.inMenu||NET.pauseOverlay) return;
  /* The click that locks the mouse does not also fire. */
  if (usesMouse()&&!locked){ requestLock(); return; }
  if (NET.dead&&!isPvp()){ S.specTurn=(S.specTurn||0)+(e.button===2?-1:1); return; }     /* watching: next player */
  var c=actionFor("mouse"+e.button);
  if (e.button>2) e.preventDefault();            /* the side buttons would leave the page */
  if (c) press(c,"mouse"+e.button,e);
});
window.addEventListener("mouseup", function(e){
  if (e.button>2&&S.G&&!S.inMenu) e.preventDefault();
  release(actionFor("mouse"+e.button));
});
function trigger(second){
  if (S.paused||S.leveling||NET.pauseOverlay) return;
  var nade=WEAPONS[S.G.weapon].nade;             /* thrown when you let go: see nadeHold */
  if (second){ S.rmbHeld=true; if (nade) S.nadePull|=2; }
  else { S.mouseDown=true; if (nade) S.nadePull|=1; else S.mouseClicked=true; }
}
window.addEventListener("contextmenu", function(e){ e.preventDefault(); });
window.addEventListener("wheel", function(e){
  if (!S.G||S.paused||S.leveling||S.inMenu||S.G.over) return;
  var by=wheelTurn(e), dir=by>0?1:-1, turn=dir>0?"wheeldown":"wheelup";
  if (!by) return;
  if (isBound(turn)){                            /* a turn has no end of its own, so let go a moment later */
    var c=actionFor(turn);
    if (aimActive()&&!keys[c]){ press(c,turn,e); setTimeout(function(){ release(c); },90); }
    return;
  }
  switchWeapon(isPvp()?slotWheel(dir):nextUnlockedWeapon(dir));
},{passive:true});
/* Ctrl and the wheel would zoom the page. */
window.addEventListener("wheel",function(e){ if (e.ctrlKey&&isBound("control")&&S.G&&!S.inMenu) e.preventDefault(); },{passive:false});
window.addEventListener("keydown", function(e){
  var tag=e.target&&e.target.tagName;
  if (tag==="INPUT"||tag==="TEXTAREA"||tag==="SELECT"){
    if (e.key==="Escape") e.target.blur();
    return;
  }
  var raw=physicalKey(e);
  if (S.G&&!S.inMenu&&!S.paused&&!NET.pauseOverlay&&(isBound("control")&&e.ctrlKey||isBound(raw)&&!e.ctrlKey)&&!e.metaKey&&tag!=="BUTTON") e.preventDefault();
  press(actionFor(raw),raw,e);
});
/* k: what the key does, by the name of its default key. raw: the key itself, for the menus. */
function press(k,raw,e){
  if (S.shopOpen){
    keys={};
    if (!e.repeat&&k==="b") shopToBuyMenu();
    if (!e.repeat&&k==="escape") escapeShop();
    if (k==="m") toggleMute();
    return;
  }
  if (k) keys[k]=true;
  if (NET.mode!=="solo"&&!isPvp()&&S.G&&!S.inMenu&&!e.repeat){
    if (k==="h") netCallout("help");
    if (k==="j") netCallout("onme");
    if (k==="k") netCallout("ammo");
    if (k==="l") netCallout("boss");
  }
  if (crosshairOpen()) return;
  if (keybindsOpen()){
    if (k==="escape") closeKeybinds();
    return;
  }
  if (!$("mixer").classList.contains("hidden")){
    if (k==="escape") closeMixer();
    if (k==="m") toggleMute();
    return; /* mixer open: arrows/space belong to the sliders */
  }
  if (!$("soundlab").classList.contains("hidden")){
    if (k==="escape") closeSoundLab();
    return; /* lab open: game keys stay out of it */
  }
  if ([" ","arrowup","arrowdown","arrowleft","arrowright"].indexOf(raw)>=0&&!(raw===" "&&e.target&&e.target.tagName==="BUTTON"&&S.inMenu)) e.preventDefault();
  if (k==="tab"&&S.G&&!S.inMenu){ e.preventDefault(); showTabScreen(true); } /* menu keeps Tab navigation */
  if (raw==="enter"&&S.leveling){ e.preventDefault(); $("confirmup").click(); }
  if (k==="m") toggleMute();
  if (!S.G||S.inMenu) return;
  if (S.buyOpen&&(raw==="f3"||raw==="f4"||raw==="backspace")) e.preventDefault();   /* not the browser's find bar */
  if ((k==="enter"||(k==="u"&&S.gameMode==="defuse"))&&!e.repeat&&!S.buyOpen&&!NET.pauseOverlay&&!S.leveling&&openChat(k==="u")){
    e.preventDefault(); return;
  }
  if (S.buyOpen){ if (!e.repeat) buyMenuKey(/^([1-9]|f3|f4|backspace)$/.test(raw)?raw:k); return; }
  if (k==="mouse0"||k==="mouse2"){ if (!e.repeat) trigger(k==="mouse2"); return; }
  if (k==="b"){ if (!e.repeat) toggleBuyMenu(); return; }
  if (isPvp()){ if (!e.repeat&&slotKey(k)) return; }
  else if (k==="4"){ if (!e.repeat) nadeKey(); }
  else if (k>="1"&&k<="9"){ var gun=gunRack()[k>"4"?k-2:k-1]; if (gun!==undefined) switchWeapon(gun); }
  if (k==="q") switchWeapon(S.G.prevWeapon);
  if (k==="r") startReload();
  if (k==="g"&&!e.repeat) dropHeld();
  if (isPvp()){    /* no shop, building or gadgets in a match */
    if (k==="z"&&!e.repeat) cycleNade();
    if (k==="p"&&!e.repeat) togglePause();
    if (k==="escape"&&!(NET.mode==="solo"?S.paused:NET.pauseOverlay)) togglePause();
    return;
  }
  if (k==="e") tryInteract();
  if (k==="t") redeployTurrets();
  if (k==="v"&&!e.repeat) placeBarricade();
  if (k==="z"&&!e.repeat) cycleNade();
  if (k==="x") deployDecoy();
  if (k==="f") callOrbital();
  /* Esc only ever pauses; resuming needs a click or P. */
  if (k==="p"&&!e.repeat) togglePause();
  if (k==="escape"&&!(NET.mode==="solo"?S.paused:NET.pauseOverlay)) togglePause();
}
function release(k){
  keys[k]=false;
  if (k==="mouse0") S.mouseDown=false;
  if (k==="mouse2") S.rmbHeld=false;
  if (k==="tab") showTabScreen(false);
}
window.addEventListener("keyup", function(e){ release(actionFor(physicalKey(e))); });
/* With Ctrl as a game key, Ctrl + W is one slip away. The browser will not let a page stop it, but it does ask first. */
window.addEventListener("beforeunload",function(e){ if (isBound("control")&&S.G&&!S.inMenu&&!S.G.over){ e.preventDefault(); e.returnValue=""; } });
window.addEventListener("blur",pauseOnLeave);
document.addEventListener("visibilitychange",function(){
  if (document.hidden) pauseOnLeave();
});

/* touch: joystick + drag look + buttons */
joyEl = $("joy"); stickEl = $("stick"); joyId = null; lookId = null; lookLast = {x:0,y:0};
window.addEventListener("touchstart", enableTouch, {once:true,passive:true});
joyEl.addEventListener("pointerdown",function(e){ enableTouch(); joyId=e.pointerId;
  joyEl.setPointerCapture(joyId); joyMove(e); e.preventDefault(); });
joyEl.addEventListener("pointermove",function(e){ if(e.pointerId===joyId) joyMove(e); });
joyEl.addEventListener("pointerup",joyEnd);
joyEl.addEventListener("pointercancel",joyEnd);
renderer.domElement.addEventListener("pointerdown",function(e){
  if (e.pointerType!=="touch") return;
  enableTouch();
  if (lookId===null && e.clientX>window.innerWidth*0.35){
    lookId=e.pointerId; lookLast={x:e.clientX,y:e.clientY};
  }
});
renderer.domElement.addEventListener("pointermove",function(e){
  if (e.pointerId!==lookId) return;
  var dx=e.clientX-lookLast.x, dy=e.clientY-lookLast.y;
  lookLast={x:e.clientX,y:e.clientY};
  var sens=0.0042*(S.G&&S.G.ads>0.5?0.6:1);
  S.player.yaw-=dx*sens;
  S.player.pitch=clamp(S.player.pitch-dy*sens,-1.45,1.45);
});
renderer.domElement.addEventListener("pointerup",lookEnd);
renderer.domElement.addEventListener("pointercancel",lookEnd);
bindHold("firebtn",function(){ touchFire=true; S.mouseClicked=true; },function(){ touchFire=false; });
bindHold("jumpbtn",function(){ keys[" "]=true; },function(){ keys[" "]=false; });
bindHold("adsbtn",cycleZoom);
bindHold("nadebtn",function(){ throwNade(); });
bindHold("rldbtn",function(){ startReload(); });
bindHold("wepbtn",function(){ if(S.G) switchWeapon(isPvp()?slotWheel(1):nextUnlockedWeapon(1)); });
bindHold("sprintbtn",function(){ touchSprint=!touchSprint;
  $("sprintbtn").classList.toggle("on",touchSprint); });
bindHold("shopbtn",function(){ toggleBuyMenu(); });
bindHold("buildbtn",function(){ placeBarricade(); });
bindHold("usebtn",function(){ NET.touchUse=true; tryInteract(); },
  function(){ NET.touchUse=false; });
bindHold("skillbtn",function(){
  if (S.G&&S.G.stats.orbitalLv>0) callOrbital();
  else if (S.G&&S.G.stats.decoyLv>0) deployDecoy();
  else redeployTurrets();
});
}
