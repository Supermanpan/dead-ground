import { S } from "../core/state.js";
import { $, clamp } from "../core/utils";
import { applyMute } from "../audio/engine.js";
import { syncMuteButtons } from "../audio/gunSounds.js";
import { renderer } from "../render/renderer.js";
import { tryInteract } from "../world/zones.js";
import { nextUnlockedWeapon } from "../game/upgrades.js";
import { startReload, switchWeapon } from "../combat/weapons.js";
import { callOrbital, deployDecoy, redeployTurrets } from "../entities/companions.js";
import { NET } from "../net/common.js";
import { netCallout } from "../net/players.js";
import { closeSoundLab } from "../ui/soundLab.js";
import { closeMixer } from "../ui/mixer.js";

export var keys, locked, isTouch, joyVec, touchFire, touchSprint, lookDX, lookDY, fallbackLook, realMouseSeen, lastLockTry, mouseX, mouseY, lastMouseX, lastMouseY, lockExitedAt, programmaticExitAt, lockWatchdog, cooldownTimer, lastLockFailAt, lastLockError, lockDeniedEmbed, lockAttempts, aimNoteShown, aimNoteCount, aimToastTimer, lockAttemptHadGesture, lockKnownDenied, edgeVel, steerVel, dragLookHeld, AIM_MODES, aimMode, _savedAim, joyEl, stickEl, joyId, lookId, lookLast;

export function rememberLockDenied(v){
  lockKnownDenied=!!v;
  try{
    if (v) localStorage.setItem("deadground-lockdenied-v1","1");
    else localStorage.removeItem("deadground-lockdenied-v1");
  }catch(e){}
}
export function setAimMode(m, announce){
  if (!AIM_MODES[m]) return;
  aimMode=m; edgeVel.x=edgeVel.y=steerVel.x=steerVel.y=0;
  try{ localStorage.setItem("deadground-aimmode-v1", m); }catch(e){}
  document.querySelectorAll(".aimbtn").forEach(function(b){
    b.classList.toggle("on", b.getAttribute("data-aim")===m);
  });
  var d=$("aimdesc"); if (d) d.innerHTML=AIM_MODES[m].desc;
  if (S.paused && !locked) $("pausehint").innerHTML=
    "Aim mode: <b>"+AIM_MODES[m].label+"</b>. Click <b>Resume</b> to play — "+
    "no mouse lock needed. <kbd>V</kbd> cycles aim modes in game.";
  if (announce && playActive())
    showAimToast(AIM_MODES[m].label, AIM_MODES[m].short, 1700);
}
export function cycleAimMode(){
  var order=["flick","center","drag"];
  setAimMode(order[(order.indexOf(aimMode)+1)%order.length], true);
}
export function escapeHtml(t){
  return String(t).replace(/[&<>"']/g,function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
  });
}
export function policyAllows(feature){
  try{
    var pp=document.permissionsPolicy||document.featurePolicy;
    if (pp&&pp.allowsFeature) return pp.allowsFeature(feature);
  }catch(e){}
  return null;
}
export function setLockStatus(html){
  var el=$("lockstatus"); if (el) el.innerHTML=html;
}
export function playActive(){
  if (typeof NET!=="undefined"&&NET.mode!=="solo")
    return !!(S.G && S.G.started && !S.G.over && !S.inMenu && !NET.dead);
  return !!(S.G && S.G.started && !S.G.over && !S.paused && !S.leveling && !S.inMenu);
}
/* Mouse aim (delta / steer / drag / edge) is live only while actually
   playing: not in menus, pause, the level-up draft, or the sound /
   mixer panels, where the cursor has to click things instead. */
export function aimActive(){
  if (!playActive() || S.leveling) return false;
  if (typeof NET!=="undefined" && NET.pauseOverlay) return false;
  if (!$("soundlab").classList.contains("hidden")) return false;
  if (!$("mixer").classList.contains("hidden")) return false;
  if (isTouch && !realMouseSeen) return false;
  return true;
}
/* Hide the OS cursor while aiming; restore it for pause/menus/drafts.
   Called every frame, so it can never get stuck hidden. */
export function updateCursorState(){
  var want=aimActive();
  if (document.body.classList.contains("aiming")!==want)
    document.body.classList.toggle("aiming", want);
}
export function showAimToast(title, sub, ms){
  var h=$("lockhint");
  $("lockhinttitle").textContent=title;
  $("lockhintsub").textContent=sub;
  h.classList.remove("hidden");
  h.style.opacity=1;
  if (aimToastTimer) clearTimeout(aimToastTimer);
  aimToastTimer=setTimeout(hideLockHint, ms||5000);
}
/* The one plain note: shown at most once per session, transient and
   non-interactive. After that, delta aim just works silently. */
export function showAimNoteOnce(){
  if (aimNoteShown || locked || !playActive()) return;
  if (isTouch && !realMouseSeen) return;
  aimNoteShown=true; aimNoteCount++;
  showAimToast("Delta aim is on",
    "This view blocks mouse lock, so you aim by moving the mouse — "+
    "cursor hidden, push to a screen edge to keep turning. "+
    "P = settings, V = aim mode.", 5500);
}
export function hideLockHint(){
  var h=$("lockhint");
  h.style.opacity=0;
  h.classList.add("hidden");
  if (aimToastTimer){ clearTimeout(aimToastTimer); aimToastTimer=null; }
  $("steerring").style.display="none";
}
export function resetLockUI(){
  var b=$("lockbtn");
  b.disabled=false; b.textContent="Lock Mouse";
}
export function setLockPendingUI(){
  var b=$("lockbtn");
  b.disabled=true; b.textContent="Locking mouse\u2026";
}
export function clearLockTimers(){
  if (lockWatchdog){ clearTimeout(lockWatchdog); lockWatchdog=null; }
  if (cooldownTimer){ clearInterval(cooldownTimer); cooldownTimer=null; }
}
export function enableFallbackLook(){
  if (locked) return;
  fallbackLook=true;
  showAimNoteOnce();
  updateCursorState();
}
/* Lock was denied. Remember it, default to delta aim, and stop
   asking: no banner during play, no auto-retries on Deploy / Resume /
   clicks / level-up picks. The exact browser reason lives in the
   pause panel for anyone who goes looking. Never a pause trap. */
export function failLock(reason){
  var now=Date.now();
  if (now-lastLockFailAt<300 && !reason) return;
  lastLockFailAt=now;
  clearLockTimers();
  var wasPendingResume=S.pendingLockResume;
  S.lockPending=false; S.pendingLockResume=false;
  if (reason) lastLockError=reason;
  /* Remember the denial only when it proves the view blocks lock: a
     policy block, or a denial despite a real user gesture (Deploy /
     Lock Mouse click). A co-op guest auto-start has no gesture and
     would deny even in a lock-allowing view, so it must not poison
     the remembered flag. Delta aim turns on either way. */
  var provenBlocked=lockDeniedEmbed || lockAttemptHadGesture;
  var firstDenial=provenBlocked && !lockKnownDenied;
  if (provenBlocked) rememberLockDenied(true);
  if (firstDenial && aimMode!=="flick") setAimMode("flick", false);
  /* Lock Mouse from pause means "back into the fight": if the lock is
     denied, resume anyway with delta aim instead of trapping the
     player on the pause screen. */
  if (wasPendingResume&&S.G&&S.G.started&&!S.G.over&&!S.leveling&&!S.inMenu){
    S.paused=false; S.mouseDown=false; S.rmbHeld=false;
    if (typeof NET!=="undefined") NET.pauseOverlay=false;
    $("paused").classList.add("hidden");
  }
  enableFallbackLook();
  resetLockUI();
  var embedNote=lockDeniedEmbed?
    " This view blocks mouse lock at the permission level, so no button inside the game can force it \u2014 that\u2019s the view, not your mouse. Delta aim is the way here, and it plays the same.":"";
  setLockStatus((provenBlocked?
      "<b>Mouse lock is blocked in this view</b>":
      "<b>Mouse lock didn\u2019t engage</b>")+" (browser said: "+
    escapeHtml(lastLockError||"no reason given")+")."+embedNote+
    " "+AIM_MODES[aimMode].desc+" The game won\u2019t keep asking; <b>Lock Mouse</b> retries only if you press it, e.g. after changing views.");
  $("pausehint").innerHTML=
    "Delta aim is on \u2014 move the mouse to aim, no lock needed. <b>Resume</b> plays, <kbd>P</kbd> also resumes, <kbd>V</kbd> cycles aim modes.";
  updateCursorState();
}
export function exitLock(programmatic){
  if (!locked) return;
  if (programmatic) programmaticExitAt=Date.now();
  document.exitPointerLock();
}
export function describeLockError(err){
  var name=(err&&err.name)?err.name:"";
  var msg=(err&&err.message)?err.message:String(err||"no response from browser");
  return (name?name+" \u2014 ":"")+msg;
}
/* Post-Esc cooldown: browsers deny re-lock for ~1.3s, and a timer retry
   has no user gesture so it gets denied too. Count down and ask for a
   fresh click instead of firing a doomed request. */
export function startCooldownCountdown(leftMs){
  if (cooldownTimer) clearInterval(cooldownTimer);
  var end=Date.now()+leftMs;
  var tick=function(){
    var remain=end-Date.now();
    if (remain<=0){
      clearInterval(cooldownTimer); cooldownTimer=null;
      resetLockUI();
      if (S.paused) $("pausehint").innerHTML="Cooldown over \u2014 click <b>Lock Mouse</b> now and it should engage. Or <b>Resume</b> with delta aim.";
      return;
    }
    if (!S.paused) return; /* delta aim carries play; no in-game nagging */
    var secs=(remain/1000).toFixed(1);
    $("pausehint").innerHTML="The browser enforces a short re-lock cooldown after Esc \u2014 wait <b>"+secs+
      "s</b>, then click <b>Lock Mouse</b> again. <b>Resume</b> plays right now with delta aim.";
  };
  tick();
  cooldownTimer=setInterval(tick, 100);
}
/* One clean lock attempt on the game canvas, raw input where the
   browser supports it. Only two callers ever reach the browser:
   Deploy/Resume while lock is not known-denied, and the explicit
   Lock Mouse button (force). Once denied, delta aim is simply the
   game and nothing auto-asks again. */
export function requestLock(explicit, force){
  if (locked || S.lockPending) return;
  if (isTouch && !realMouseSeen){
    if (explicit){
      if (S.pendingLockResume&&S.G&&S.G.started&&!S.G.over&&!S.leveling&&!S.inMenu){
        S.paused=false; S.mouseDown=false; S.rmbHeld=false;
        if (typeof NET!=="undefined") NET.pauseOverlay=false;
        $("paused").classList.add("hidden");
      }
      S.pendingLockResume=false; resetLockUI();
      $("pausehint").textContent="Mouse lock needs a mouse \u2014 on touch, drag to aim. Resume to keep playing.";
    }
    return; /* pure touch: drag-look already works */
  }
  lockDeniedEmbed=(policyAllows("pointer-lock")===false);
  if (!force && (lockKnownDenied || lockDeniedEmbed)){
    /* Known blocked here: don't ask again, don't banner. Delta aim. */
    if (S.pendingLockResume&&S.G&&S.G.started&&!S.G.over&&!S.leveling&&!S.inMenu){
      S.paused=false; S.mouseDown=false; S.rmbHeld=false;
      if (typeof NET!=="undefined") NET.pauseOverlay=false;
      $("paused").classList.add("hidden");
    }
    S.pendingLockResume=false;
    resetLockUI();
    enableFallbackLook();
    return;
  }
  var canvas=renderer.domElement;
  if (!canvas.requestPointerLock){
    lockDeniedEmbed=false;
    failLock("pointer lock API is not available in this browser/webview");
    return;
  }
  var now=Date.now();
  var cooldownLeft=lockExitedAt+1450-now;
  if (cooldownLeft>0){
    S.lockPending=false;
    if (S.pendingLockResume&&S.G&&S.G.started&&!S.G.over&&!S.leveling&&!S.inMenu){
      S.paused=false; S.mouseDown=false; S.rmbHeld=false;
      if (typeof NET!=="undefined") NET.pauseOverlay=false;
      $("paused").classList.add("hidden");
    }
    S.pendingLockResume=false;
    fallbackLook=true; resetLockUI(); updateCursorState();
    startCooldownCountdown(cooldownLeft);
    return;
  }
  if (!explicit && now-lastLockTry<600) return; /* don't spam attempts */
  lastLockTry=now;
  lockAttemptHadGesture=!(navigator.userActivation) ||
    !!navigator.userActivation.isActive;
  try{ window.focus(); }catch(e){}
  S.lockPending=true;
  fallbackLook=true; /* delta aim works while the attempt is in flight */
  setLockPendingUI();
  if (lockWatchdog) clearTimeout(lockWatchdog);
  lockWatchdog=setTimeout(function(){
    if (S.lockPending && !locked) failLock("no response from browser");
  }, 1600);
  var plain=function(){
    lockAttempts++;
    try{
      var pr=canvas.requestPointerLock();
      if (pr&&pr.catch) pr.catch(function(e){
        if (S.lockPending) failLock(describeLockError(e));
      });
    }catch(e){ if (S.lockPending) failLock(describeLockError(e)); }
  };
  lockAttempts++;
  try{
    var pr=canvas.requestPointerLock({unadjustedMovement:true});
    if (pr&&pr.catch) pr.catch(function(e){
      if (!S.lockPending || locked) return;
      /* Plain retry only when the options form itself is unsupported.
         A permission denial would just deny twice and banner twice. */
      if (e && e.name==="NotSupportedError") plain();
      else failLock(describeLockError(e));
    });
    /* No promise (Firefox/Safari): pointerlockchange = success,
       pointerlockerror / watchdog = failure. */
  }catch(e){
    if (S.lockPending) plain();
  }
}
/* Continuous turning per aim mode, plus arrow-key turning as backup.
   Edge: an unlocked cursor cannot travel past the screen edge, so
   deltas stop there; the edge zone takes over seamlessly (velocity
   ramps from zero, delta aim keeps working alongside) and holds a
   full turn: 3.6 rad/s yaw at sensitivity 1 is 360° in ~1.75s.
   Center: cursor offset sets turn rate, deadzone ring holds aim. */
export function updateFallbackLook(dt){
  var ring=$("steerring");
  if (!playActive()){ edgeVel.x=edgeVel.y=steerVel.x=steerVel.y=0; ring.style.display="none"; return; }
  var ads=S.G&&S.G.ads>0.5?0.55:1;
  /* Arrow keys turn in every mode, locked or not. */
  var ax=(keys["arrowright"]?1:0)-(keys["arrowleft"]?1:0);
  var ay=(keys["arrowdown"]?1:0)-(keys["arrowup"]?1:0);
  if (ax||ay){
    S.player.yaw-=ax*2.1*S.mouseSens*ads*dt;
    S.player.pitch=clamp(S.player.pitch-ay*1.5*S.mouseSens*ads*dt,-1.45,1.45);
  }
  if (locked || !aimActive() || mouseX<-9000){
    edgeVel.x=edgeVel.y=steerVel.x=steerVel.y=0; ring.style.display="none"; return;
  }
  var w=window.innerWidth, h=window.innerHeight;
  var smooth=function(t){ var a=Math.abs(t); return (t<0?-1:1)*a*a*(3-2*a); };
  var tx=0, ty=0, vel=edgeVel;
  if (aimMode==="flick"){
    ring.style.display="none";
    var m=36; /* narrow zone: no double-turning while deltas still flow */
    var rawX=mouseX<m?-(1-mouseX/m):(mouseX>w-m?(1-(w-mouseX)/m):0);
    var rawY=mouseY<m?-(1-mouseY/m):(mouseY>h-m?(1-(h-mouseY)/m):0);
    tx=smooth(rawX)*3.6*S.mouseSens*ads;
    ty=smooth(rawY)*2.4*S.mouseSens*ads;
  } else if (aimMode==="center"){
    ring.style.display="block";
    vel=steerVel;
    var nx=clamp((mouseX-w/2)/(w/2),-1,1), ny=clamp((mouseY-h/2)/(h/2),-1,1);
    var dz=0.07; /* deadzone: inside the ring, aim holds still */
    var curve=function(n){
      var a=Math.abs(n);
      if (a<dz) return 0;
      var t=(a-dz)/(1-dz);
      return (n<0?-1:1)*Math.pow(t,1.35);
    };
    tx=curve(nx)*3.4*S.mouseSens*ads;
    ty=curve(ny)*2.2*S.mouseSens*ads;
  } else { /* drag: delta look only, no continuous turning */
    ring.style.display="none";
    edgeVel.x=edgeVel.y=steerVel.x=steerVel.y=0;
    return;
  }
  /* Velocity ramp: seamless delta-to-edge handoff, fast stop, and an
     exact zero snap so a still mouse never drifts. */
  vel.x+=(tx-vel.x)*Math.min(1,dt*(tx===0?20:14));
  vel.y+=(ty-vel.y)*Math.min(1,dt*(ty===0?20:14));
  if (tx===0 && Math.abs(vel.x)<0.01) vel.x=0;
  if (ty===0 && Math.abs(vel.y)<0.01) vel.y=0;
  if (vel.x===0 && vel.y===0) return;
  S.player.yaw-=vel.x*dt;
  S.player.pitch=clamp(S.player.pitch-vel.y*dt,-1.45,1.45);
}
export function togglePause(fromEsc){
  if (!S.G||S.G.over||S.inMenu) return;
  if (NET.mode!=="solo"){
    if (S.leveling) return;
    NET.pauseOverlay=!NET.pauseOverlay;
    $("paused").classList.toggle("hidden",!NET.pauseOverlay);
    $("pausecoopnote").classList.remove("hidden");
    $("leavesquadbtn").classList.remove("hidden");
    if (NET.pauseOverlay){ hideLockHint(); exitLock(!fromEsc);
      S.mouseDown=false; S.rmbHeld=false; }
    else requestLock();
    return;
  }
  if (S.leveling) return;
  S.paused=!S.paused;
  $("paused").classList.toggle("hidden",!S.paused);
  if (S.paused){ hideLockHint(); exitLock(!fromEsc); }
  else { S.pendingLockResume=false; requestLock(); }
}
export function pauseOnLeave(){
  if (NET.mode!=="solo"){ S.mouseDown=false; S.rmbHeld=false; keys={}; return; }
  if (S.G&&S.G.started&&!S.G.over&&!S.leveling&&!S.inMenu&&!S.paused){
    S.paused=true; S.mouseDown=false; S.rmbHeld=false;
    $("paused").classList.remove("hidden");
    hideLockHint();
    exitLock(true);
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
keys = {}; S.mouseDown = false; S.mouseClicked = false; S.rmbHeld = false;
locked = false; S.paused = false; S.leveling = false; S.inMenu = true;
isTouch = false;
joyVec = {x:0,y:0,active:false}; touchFire = false; S.touchAds = false; touchSprint = false;
lookDX = 0; lookDY = 0; S.swayX = 0; S.swayY = 0;

/* Delta aim is the PRIMARY aim, not a fallback. The serving frame
   (in-app view and public-link shell alike) does not grant pointer
   lock, and no in-game code can override that, so the game aims from
   ordinary mousemove movementX/movementY deltas with the exact same
   sensitivity curve as locked look, hides the OS cursor in play, and
   edge-turns when the cursor pins to a screen edge. Real pointer
   lock is still used where a view grants it. Once a lock attempt is
   denied we remember it and stop auto-retrying: no denied banners,
   no eaten shots, one plain note per session. Only the explicit
   Lock Mouse button in pause retries after a denial. */
fallbackLook = false; realMouseSeen = false; lastLockTry = 0;
mouseX = -9999; mouseY = -9999; lastMouseX = null; lastMouseY = null;
lockExitedAt = 0; programmaticExitAt = 0;
S.lockPending = false; S.pendingLockResume = false;
lockWatchdog = null; cooldownTimer = null; lastLockFailAt = 0;
lastLockError = ""; lockDeniedEmbed = false;
lockAttempts = 0; aimNoteShown = false; aimNoteCount = 0; aimToastTimer = null;
lockAttemptHadGesture = true;
lockKnownDenied = false;
try{ lockKnownDenied=localStorage.getItem("deadground-lockdenied-v1")==="1"; }catch(e){}
edgeVel = {x:0,y:0}; steerVel = {x:0,y:0}; dragLookHeld = false;
AIM_MODES = {
  flick:{label:"Delta + Edge",
    short:"Move the mouse to aim — push to a screen edge to keep turning.",
    desc:"<b>Delta + Edge (default):</b> move the mouse to aim, exactly like locked aim — same sensitivity, cursor hidden, stop moving and your aim stops. Push to a screen edge to keep turning that way. No mouse lock needed. Arrow keys turn too."},
  center:{label:"Center Steer",
    short:"Cursor distance from center sets turn speed — park in the ring to hold aim.",
    desc:"<b>Center Steer:</b> your cursor's distance from screen center sets turn speed — park it inside the dashed ring to hold aim, push it out to turn continuously, further = faster. Arrow keys turn too."},
  drag:{label:"Drag Look",
    short:"Hold middle-mouse (or Alt) and drag to look; drag while firing to track spray.",
    desc:"<b>Drag Look:</b> hold middle-mouse (or Alt) and drag to look around without firing; dragging while firing tracks your spray. Arrow keys turn too."}
};
aimMode = "flick";
try{
  _savedAim = localStorage.getItem("deadground-aimmode-v1");
  if (_savedAim && AIM_MODES[_savedAim]) aimMode=_savedAim;
}catch(e){}
document.addEventListener("pointerlockchange", function(){
  var wasLocked=locked;
  locked=!!document.pointerLockElement;
  if (locked){
    fallbackLook=false;
    clearLockTimers();
    S.lockPending=false; S.pendingLockResume=false;
    lastLockError=""; edgeVel.x=edgeVel.y=steerVel.x=steerVel.y=0;
    rememberLockDenied(false); /* this view grants lock after all */
    hideLockHint();
    resetLockUI();
    setLockStatus("<b>Mouse locked.</b> Esc releases it; Lock Mouse re-engages it.");
    $("pausehint").innerHTML="Mouse locked. <b>Resume</b> plays either way; "+
      "if lock is denied later, delta aim takes over. <kbd>P</kbd> also resumes.";
    /* Locking from the pause screen means "back into the fight". */
    if (S.paused && S.G && S.G.started && !S.G.over && !S.leveling && !S.inMenu){
      S.paused=false; S.mouseDown=false; S.rmbHeld=false;
      $("paused").classList.add("hidden");
    }
    return;
  }
  if (wasLocked){
    /* Chrome refuses re-lock for ~1.3s after an Esc exit; exits we asked
       for (pause key, level-up, game over) carry no such cooldown. */
    if (Date.now()-programmaticExitAt>1000) lockExitedAt=Date.now();
    programmaticExitAt=0;
    hideLockHint();
    if (!S.lockPending) resetLockUI();
  }
  /* Only a lock we actually held being released (Esc) pauses the game.
     A lock that never engaged must not. */
  if (wasLocked && S.G && S.G.started && !S.G.over && !S.leveling && !S.inMenu && !S.paused){
    S.paused=true; S.mouseDown=false; S.rmbHeld=false;
    $("paused").classList.remove("hidden");
  }
  updateCursorState();
});
document.addEventListener("pointerlockerror", function(){
  if (!S.lockPending) return;
  /* The promise rejection (when there is one) carries the real reason;
     give it a beat to win before failing on the bare error event. */
  setTimeout(function(){
    if (S.lockPending && !locked)
      failLock("pointerlockerror (browser gave no detail)");
  }, 70);
});
/* Returning player in a lock-blocking view: pause panel explains it
   once, in place, instead of the game re-asking and re-denying. */
if (lockKnownDenied || policyAllows("pointer-lock")===false){
  setLockStatus("<b>Mouse lock is blocked in this view</b>, so delta aim is on by default \u2014 "+
    "move the mouse to aim, cursor hidden, push to a screen edge to keep turning. "+
    "The game won\u2019t keep asking; <b>Lock Mouse</b> retries only if you press it, e.g. after changing views.");
}
window.addEventListener("pointermove", function(e){
  if (e.pointerType==="mouse"||e.pointerType==="pen") realMouseSeen=true;
},{passive:true});
window.addEventListener("pointerdown", function(e){
  if (e.pointerType==="mouse"||e.pointerType==="pen") realMouseSeen=true;
},{passive:true});
document.addEventListener("mouseleave", function(){ mouseX=mouseY=-9999; });
document.addEventListener("mousemove", function(e){
  var dx=(typeof e.movementX==="number")?e.movementX:
    (lastMouseX===null?0:e.clientX-lastMouseX);
  var dy=(typeof e.movementY==="number")?e.movementY:
    (lastMouseY===null?0:e.clientY-lastMouseY);
  lastMouseX=e.clientX; lastMouseY=e.clientY;
  mouseX=e.clientX; mouseY=e.clientY;
  if (!aimActive()) return;
  if (!locked && aimMode==="center") return; /* steering runs in the frame loop */
  if (!locked && aimMode==="drag" && !(S.mouseDown||dragLookHeld||keys["alt"])) return;
  /* Delta aim is locked aim: identical cap, identical sensitivity
     curve, ADS scaling included. movementX=100 turns the same
     amount locked or not. No acceleration, no drift. */
  dx=clamp(dx,-280,280); dy=clamp(dy,-280,280);
  var sens=0.0021*S.mouseSens*(S.G&&S.G.ads>0.5?0.55:1);
  S.player.yaw-=dx*sens;
  S.player.pitch=clamp(S.player.pitch-dy*sens,-1.45,1.45);
  S.swayX=clamp(S.swayX-dx*0.00035,-0.05,0.05);
  S.swayY=clamp(S.swayY+dy*0.00035,-0.04,0.04);
});
renderer.domElement.addEventListener("mousedown", function(e){
  realMouseSeen=true;
  if (!S.G||S.paused||S.leveling||S.inMenu) return;
  if (typeof NET!=="undefined" && NET.pauseOverlay) return;
  /* Clicks shoot. They never re-ask for pointer lock (that was the
     repeated "denied" loop) and never get eaten by a lock attempt.
     Delta aim tracking is untouched by firing / ADS / reload. */
  if (e.button===1){ dragLookHeld=true; e.preventDefault(); return; }
  if (e.button===0){ S.mouseDown=true; S.mouseClicked=true; }
  if (e.button===2) S.rmbHeld=true;
});
window.addEventListener("mouseup", function(e){
  if (e.button===1) dragLookHeld=false;
  if (e.button===0) S.mouseDown=false;
  if (e.button===2) S.rmbHeld=false;
});
window.addEventListener("contextmenu", function(e){ e.preventDefault(); });
window.addEventListener("wheel", function(e){
  if (!S.G||S.paused||S.leveling||S.inMenu||S.G.over) return;
  switchWeapon(nextUnlockedWeapon(e.deltaY>0?1:-1));
},{passive:true});
window.addEventListener("keydown", function(e){
  var tag=e.target&&e.target.tagName;
  if (tag==="INPUT"||tag==="TEXTAREA"||tag==="SELECT"){
    if (e.key==="Escape") e.target.blur();
    return;
  }
  var k=e.key.toLowerCase();
  keys[k]=true;
  if (NET.mode!=="solo"&&S.G&&!S.inMenu&&!e.repeat){
    if (k==="h") netCallout("help");
    if (k==="j") netCallout("onme");
    if (k==="k") netCallout("ammo");
    if (k==="l") netCallout("boss");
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
  if ([" ","arrowup","arrowdown","arrowleft","arrowright"].indexOf(k)>=0) e.preventDefault();
  if (k==="tab"&&S.G&&!S.inMenu) e.preventDefault(); /* menu keeps Tab navigation */
  if (k==="alt") e.preventDefault();
  if (k==="m") toggleMute();
  if (k==="v" && S.G && S.G.started && !S.inMenu) cycleAimMode();
  if (!S.G||S.inMenu) return;
  if (k>="1"&&k<="8") switchWeapon(parseInt(k,10)-1);
  if (k==="q") switchWeapon(S.G.prevWeapon);
  if (k==="r") startReload();
  if (k==="e") tryInteract();
  if (k==="t") redeployTurrets();
  if (k==="g") deployDecoy();
  if (k==="f") callOrbital();
  if ((k==="p"||k==="escape")&&!S.leveling) togglePause(k==="escape");
});
window.addEventListener("keyup", function(e){ keys[e.key.toLowerCase()]=false; });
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
bindHold("adsbtn",function(){ S.touchAds=!S.touchAds; });
bindHold("rldbtn",function(){ startReload(); });
bindHold("wepbtn",function(){ if(S.G) switchWeapon(nextUnlockedWeapon(1)); });
bindHold("sprintbtn",function(){ touchSprint=!touchSprint;
  $("sprintbtn").classList.toggle("on",touchSprint); });
bindHold("usebtn",function(){ NET.touchUse=true; tryInteract(); },
  function(){ NET.touchUse=false; });
bindHold("skillbtn",function(){
  if (S.G&&S.G.stats.orbitalLv>0) callOrbital();
  else if (S.G&&S.G.stats.decoyLv>0) deployDecoy();
  else redeployTurrets();
});
}
