import { cs2Shot, reloadSound, shellSound } from "./cs2Sounds.js";
import akSampleUrl from "../assets/audio/ak-shot.mp3?url";
import { S } from "../core/state.js";
import { $, clamp, rand } from "../core/utils";
import { MATCH_GUNS } from "../game/arsenal";
import { AC, ambBus, applyMute, audio, claimVoice, duckFx, fxBus, groanBus, gunBus, gunMix, hitBus, masterGain, mechClick, noiseBurst, oscHit, placeNode, tuned, uiBus } from "./engine.js";

export var GUN_BASE, GUN_PROFILES, AK_SAMPLE_IDX, gunSoundSel, _savedSel, _savedSens, akBuf, akDecodeStarted, akVoices, akBytesPromise, lastPreviewAt, sfx;

export function saveGunSoundSel(){
  try{ localStorage.setItem("deadground-gunsounds-v4", JSON.stringify(gunSoundSel)); }catch(e){}
}
export function saveMouseSens(){
  try{ localStorage.setItem("deadground-sens-cs2", String(S.mouseSens)); }catch(e){}
}
export function decodeAkSample(){
  if (!AC || akBuf || akDecodeStarted || !akBytesPromise) return;
  akDecodeStarted = true;
  akBytesPromise.then(function(bytes){
    if (!bytes || !AC) return null;
    return new Promise(function(resolve){
      var done = false;
      var ok = function(buf){ if (!done){ done = true; akBuf = buf; resolve(buf); } };
      var bad = function(){ if (!done){ done = true; resolve(null); } };
      try{
        var p = AC.decodeAudioData(bytes, ok, bad);
        if (p && p.then) p.then(ok, bad);
      }catch(e){ bad(); }
    });
  }).catch(function(){});
}
export function playAkSample(){
  var now = AC.currentTime;
  var DUR = 1.05; /* trimmed length: body + tail, silence cut */
  /* cap concurrent voices: retire the oldest with a fast fade */
  while (akVoices.length >= 4){
    var old = akVoices.shift();
    try{
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setTargetAtTime(0.0001, now, 0.012);
      old.src.stop(now + 0.05);
    }catch(e){}
  }
  /* duck older tails under the new shot */
  akVoices.forEach(function(vc){
    vc.level *= 0.5;
    var g = vc.gain.gain, endT = vc.t0 + DUR;
    try{
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(vc.level, 0.0001), now);
      if (endT > now + 0.06) g.linearRampToValueAtTime(0.0001, endT);
      else g.linearRampToValueAtTime(0.0001, now + 0.03);
    }catch(e){}
  });
  var src = AC.createBufferSource();
  src.buffer = akBuf;
  src.playbackRate.value = rand(0.985, 1.015); /* barely-there variation */
  var g = AC.createGain();
  var level = 0.92 * rand(0.96, 1.04);
  g.gain.setValueAtTime(level, now);
  g.gain.setValueAtTime(level, now + DUR - 0.23);
  g.gain.linearRampToValueAtTime(0.0001, now + DUR); /* fade the tail */
  /* into the Guns mixer strip (then master + compressor + mute),
     bypassing the gun-bus saturator so the recording plays back as-is
     but still follows the Guns volume slider */
  src.connect(g); g.connect(placeNode || gunMix || masterGain);
  var voice = {src:src, gain:g, level:level, t0:now};
  akVoices.push(voice);
  src.onended = function(){
    var i = akVoices.indexOf(voice);
    if (i >= 0) akVoices.splice(i, 1);
  };
  src.start(now, 0, DUR + 0.03);
}
export function gunshot(kind, variantIdx){
  var base = GUN_BASE[kind] || GUN_BASE.rifle;
  var prof = GUN_PROFILES[(typeof variantIdx === "number") ? variantIdx : gunSoundSel[kind]] || GUN_PROFILES[0];
  if (prof.sample && kind !== "rifle") prof = GUN_PROFILES[0]; /* sample is AK-only */
  if (!claimVoice(kind, base.capN, 0, base.capDur)) return;
  duckFx(base.duck);
  if (prof.sample){
    if (akBuf){ playAkSample(); return; }
    prof = GUN_PROFILES[0]; /* sample not decoded yet: synth fallback */
  }
  if (prof.cs2 && cs2Shot[kind]){ cs2Shot[kind](); return; }
  var v = rand(0.9, 1.1), pv = rand(0.94, 1.06);
  var M = function(key, dflt){ return prof[key] !== undefined ? prof[key] : (dflt !== undefined ? dflt : 1); };
  var send = M("send", 0.18), send2 = M("send2", 0);
  /* transient click: the first 5ms your ear uses to judge realism */
  noiseBurst({dur:0.006, peak:base.crackP*0.7*M("crackP")*v, type:"highpass",
    freq:3000*pv, bus:gunBus});
  /* supersonic crack */
  noiseBurst({dur:base.crackD*M("crackD"), peak:base.crackP*M("crackP")*v,
    type:"highpass", freq:base.crackF*M("crackF")*pv, bus:gunBus, send:send*0.7, send2:send2*0.5});
  /* body: pink noise swept down, like expanding gas losing energy */
  noiseBurst({dur:base.bodyD*M("bodyD"), peak:base.bodyP*M("bodyP")*v, buf:"pink",
    type:"lowpass", freq:base.bodyF*M("bodyF")*pv, freqEnd:base.bodyEnd*M("bodyEnd"),
    bus:gunBus, send:send, send2:send2});
  /* sub thump you feel more than hear */
  oscHit({dur:base.subD*M("subD"), peak:base.subP*M("subP")*v, type:"sine",
    freq:base.subF*M("subF")*pv, freqEnd:base.subEnd, bus:gunBus});
  if (prof.puff) /* suppressor gas puff */
    noiseBurst({delay:0.008, dur:0.10, peak:0.20*v, buf:"pink", type:"bandpass",
      freq:820*pv, freqEnd:340, q:0.9, bus:gunBus, attack:0.006});
  if (prof.grit){ /* midrange bark + a hint of action rattle */
    noiseBurst({dur:base.bodyD*0.9, peak:0.30*v, type:"bandpass",
      freq:(kind==="shotgun"?620:900)*pv, freqEnd:420, q:1.1, bus:gunBus, send:send*0.6});
    oscHit({dur:base.bodyD*0.8, peak:0.07*v, type:"sawtooth",
      freq:base.subF*0.55*pv, freqEnd:base.subEnd*0.8, filterFreq:520, bus:gunBus});
  }
  if (prof.cs2){
    /* CS2 character, synthesized: a hard midrange bark under the crack,
       a short metallic ring from the action, and an extra bolt/slide
       slap so the cycle reads between shots at spray cadence. */
    noiseBurst({dur:base.bodyD*0.7, peak:0.34*v, type:"bandpass",
      freq:(kind==="shotgun"?540:kind==="pistol"?1250:880)*pv,
      freqEnd:kind==="shotgun"?240:420, q:0.9, bus:gunBus, send:send*0.5});
    oscHit({dur:0.065, peak:0.045*v, type:"triangle",
      freq:(kind==="shotgun"?1480:kind==="pistol"?3180:2620)*pv,
      freqEnd:(kind==="shotgun"?1060:kind==="pistol"?2280:1880)*pv, bus:gunBus});
    oscHit({dur:base.subD*0.8, peak:0.16*v, type:"sine",
      freq:base.subF*0.92*pv, freqEnd:base.subEnd*0.9, bus:gunBus});
    if (kind==="rifle"){
      mechClick(0.046, 0.15, 3150); mechClick(0.094, 0.11, 2280);
    } else if (kind==="pistol"){
      mechClick(0.032, 0.13, 3620); mechClick(0.076, 0.10, 2580);
    }
  }
  /* mechanical action: bolt / pump / slide */
  base.mech.forEach(function(m){
    mechClick(m[0], m[1]*M("mechP"), m[2]*M("mechF"));
  });
  if (base.pump){
    noiseBurst({delay:0.30, dur:0.09, peak:0.16*M("mechP"), buf:"pink",
      type:"lowpass", freq:750, freqEnd:320, bus:gunBus});
    noiseBurst({delay:0.46, dur:0.09, peak:0.18*M("mechP"), buf:"pink",
      type:"lowpass", freq:900, freqEnd:380, bus:gunBus});
  }
  /* wall echoes (indoor / alley / movie profiles) */
  if (prof.echo) prof.echo.forEach(function(e){
    noiseBurst({delay:e[0], dur:base.bodyD*1.1, peak:base.bodyP*e[1]*v, buf:"pink",
      type:"lowpass", freq:base.bodyF*0.45, freqEnd:base.bodyEnd,
      bus:gunBus, send:send*0.8, send2:send2});
  });
  /* city-reflection tail */
  noiseBurst({delay:0.02, dur:base.tailD*M("tailD"), peak:base.tailP*M("tailP"),
    buf:"pink", type:"lowpass", freq:base.tailF*M("tailF")*rand(0.9,1.1),
    freqEnd:base.tailEnd, bus:gunBus, send:Math.min(0.7,send*1.8), send2:send2});
}
export function previewGun(kind, idx){
  audio();
  if (S.muted){ S.muted = false; applyMute(); syncMuteButtons(); }
  var now = Date.now();
  if (now - (lastPreviewAt[kind]||0) < 280) return;
  lastPreviewAt[kind] = now;
  var base = GUN_BASE[kind];
  var burst = function(){
    for (var i=0;i<base.previewShots;i++)
      (function(n){ setTimeout(function(){ gunshot(kind, idx); }, n*base.previewGap); })(i);
  };
  /* previewing the uploaded sample before it has decoded: wait for the
     decode (fast, 43KB) so the preview is the real clip, not fallback */
  if (kind === "rifle" && idx === AK_SAMPLE_IDX && !akBuf && akBytesPromise){
    decodeAkSample();
    var waited = 0;
    var poll = setInterval(function(){
      waited += 40;
      if (akBuf || waited > 1200){ clearInterval(poll); burst(); }
    }, 40);
  } else burst();
}
export function syncMuteButtons(){
  var t = "Sound: " + (S.muted ? "off" : "on");
  if ($("mutebtn")) $("mutebtn").textContent = t;
  if ($("labmute")) $("labmute").textContent = t;
  if ($("mixmute")) $("mixmute").textContent = t;
  if ($("mixstatus"))
    $("mixstatus").innerHTML = S.muted
      ? "<b>Muted</b> — sliders still save; unmute to hear them."
      : "Levels save automatically.";
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initAudioGunSounds() {
/* ================= gun sound variants =================
   11 synthesized sounds per gun, CS2 Style first, plus the user's own
   uploaded AK sample (last profile, AK-only, and the AK default).
   Each synthesized profile reshapes the same layered
   synthesis -- transient click, supersonic crack, pink-noise body,
   sub thump, mechanical action, shell tink, wall echoes, reverb tail --
   so variants differ in character, not just volume. The Sound Lab
   previews them; the selected one is what fires in-game. */
GUN_BASE = {
  rifle:  {label:"AK-47", crackF:1500, crackP:0.50, crackD:0.035,
    bodyF:2600, bodyEnd:220, bodyP:0.46, bodyD:0.16,
    subF:165, subEnd:52, subP:0.30, subD:0.13,
    mech:[[0.052,0.10,2900],[0.098,0.07,2100]],
    tailF:850, tailEnd:240, tailP:0.07, tailD:0.32,
    duck:0.09, capN:8, capDur:450, previewShots:5, previewGap:100},
  shotgun:{label:"Nova Shotgun", crackF:950, crackP:0.55, crackD:0.045,
    bodyF:1900, bodyEnd:110, bodyP:0.58, bodyD:0.34,
    subF:112, subEnd:36, subP:0.42, subD:0.30,
    mech:[[0.30,0.12,1700],[0.46,0.14,2100]], pump:true,
    tailF:650, tailEnd:160, tailP:0.09, tailD:0.50,
    duck:0.22, capN:4, capDur:1100, previewShots:2, previewGap:820},
  smg:    {label:"MP5-SD", crackF:2100, crackP:0.36, crackD:0.024,
    bodyF:3400, bodyEnd:420, bodyP:0.30, bodyD:0.085,
    subF:240, subEnd:80, subP:0.16, subD:0.07,
    mech:[[0.028,0.07,3600],[0.062,0.05,2700]],
    tailF:1050, tailEnd:320, tailP:0.04, tailD:0.18,
    duck:0.06, capN:8, capDur:300, previewShots:6, previewGap:75},
  sniper: {label:"AWP Sniper", crackF:1100, crackP:0.72, crackD:0.05,
    bodyF:2100, bodyEnd:130, bodyP:0.62, bodyD:0.30,
    subF:130, subEnd:38, subP:0.46, subD:0.28,
    mech:[[0.42,0.13,1900],[0.62,0.15,1500]],
    tailF:700, tailEnd:170, tailP:0.13, tailD:0.65,
    duck:0.25, capN:3, capDur:1200, previewShots:2, previewGap:900},
  lmg:    {label:"M249 LMG", crackF:1300, crackP:0.48, crackD:0.038,
    bodyF:2300, bodyEnd:200, bodyP:0.48, bodyD:0.18,
    subF:150, subEnd:46, subP:0.34, subD:0.15,
    mech:[[0.06,0.11,2400],[0.11,0.08,1800]],
    tailF:780, tailEnd:210, tailP:0.08, tailD:0.36,
    duck:0.10, capN:8, capDur:480, previewShots:6, previewGap:115},
  launcher:{label:"M79 Launcher", crackF:700, crackP:0.40, crackD:0.05,
    bodyF:1200, bodyEnd:120, bodyP:0.50, bodyD:0.30,
    subF:95, subEnd:34, subP:0.44, subD:0.30,
    mech:[[0.35,0.12,1400]],
    tailF:520, tailEnd:140, tailP:0.08, tailD:0.42,
    duck:0.2, capN:3, capDur:1000, previewShots:2, previewGap:800},
  pistol: {label:"USP-S", crackF:1850, crackP:0.42, crackD:0.030,
    bodyF:3200, bodyEnd:300, bodyP:0.36, bodyD:0.11,
    subF:215, subEnd:68, subP:0.22, subD:0.09,
    mech:[[0.034,0.08,3400],[0.078,0.055,2500]],
    tailF:950, tailEnd:280, tailP:0.05, tailD:0.22,
    duck:0.07, capN:6, capDur:380, previewShots:3, previewGap:190}
};
GUN_PROFILES = [
 {cs2:1, desc:"A separate synthesized voice for each gun, made to sound like its CS2 counterpart. Default for every gun.",
  crackF:1.15, crackP:1.3, crackD:0.85, bodyF:1.1, bodyP:1.18, bodyD:0.82,
  subP:1.3, subD:0.9, tailP:0.55, tailD:0.65, send:0.10, mechP:1.65, mechF:1.12,
  echo:[[0.085,0.16]],
  names:{rifle:"CS2 Style AK-47", shotgun:"CS2 Style Shotgun", pistol:"CS2 Style USP"}},
 {desc:"Balanced crack, body thump and action noise — the all-rounder.",
  names:{rifle:"Classic Kalashnikov", shotgun:"Classic Pump Boom", pistol:"Classic USP Snap"}},
 {desc:"Sharp supersonic snap, short tail. Open-air range sound.",
  crackF:1.5, crackP:1.25, crackD:0.8, bodyF:1.35, bodyD:0.8, subP:0.75,
  tailP:0.5, send:0.06, mechP:0.8,
  names:{rifle:"Outdoor Crack", shotgun:"Outdoor Buckshot Crack", pistol:"Outdoor Crack"}},
 {desc:"Low, chesty boom with the top end rolled off. Heavy.",
  crackF:0.55, crackP:0.7, bodyF:0.55, bodyEnd:0.7, bodyP:1.2, bodyD:1.35,
  subF:0.75, subP:1.45, subD:1.5, tailP:1.2, tailF:0.6, send:0.15,
  names:{rifle:"Deep & Heavy", shotgun:"Chest-Thump Deep", pistol:"Deep .45 Feel"}},
 {desc:"Big room reflections and a long ringing tail.",
  crackP:0.9, bodyD:1.15, tailP:1.6, tailD:1.8, send:0.55, send2:0.5,
  echo:[[0.09,0.35],[0.17,0.22],[0.27,0.13]],
  names:{rifle:"Indoor Echo", shotgun:"Indoor Hall Echo", pistol:"Indoor Echo"}},
 {desc:"Muffled puff, action noise up front. Quiet and sneaky.",
  crackF:0.3, crackP:0.22, bodyF:0.28, bodyP:0.55, bodyD:0.85, subP:0.45,
  tailP:0.25, send:0.04, mechP:1.9, puff:1,
  names:{rifle:"Suppressed AK", shotgun:"Suppressed Thud", pistol:"Suppressed USP"}},
 {desc:"High, snappy and cutting — lots of top-end crack.",
  crackF:1.9, crackP:1.1, bodyF:1.7, bodyP:0.85, bodyD:0.7,
  subP:0.55, subD:0.7, tailP:0.4, send:0.08, mechP:1.3, mechF:1.3,
  names:{rifle:"Bright & Crisp", shotgun:"Bright & Snappy", pistol:"Bright & Crisp"}},
 {desc:"Oversized Hollywood boom with a huge echoing tail.",
  crackP:1.15, bodyP:1.25, bodyD:1.5, subP:1.3, subD:1.6,
  tailP:2.2, tailD:2.4, send:0.5, send2:0.65, echo:[[0.13,0.3],[0.26,0.18]],
  names:{rifle:"War Movie", shotgun:"War Movie Cannon", pistol:"Movie Pistol"}},
 {desc:"Short, punchy, almost no reverb. Dry and direct.",
  crackD:0.7, bodyD:0.55, bodyP:1.05, subD:0.6,
  tailP:0.15, tailD:0.4, send:0.02, mechP:1.1,
  names:{rifle:"Tight & Dry", shotgun:"Tight & Dry", pistol:"Tight & Dry"}},
 {desc:"Hard slapback echoes bouncing off concrete walls.",
  crackP:1.05, bodyF:0.8, tailP:1.3, tailD:1.4, send:0.4, send2:0.35,
  echo:[[0.06,0.45],[0.11,0.3],[0.19,0.16]],
  names:{rifle:"Concrete Alley", shotgun:"Concrete Alley", pistol:"Concrete Alley"}},
 {desc:"Loud mechanical action and a gritty midrange bark.",
  crackF:0.85, crackP:1.05, bodyP:1.1, subP:1.1, send:0.12,
  mechP:2.0, mechF:0.8, grit:1,
  names:{rifle:"Raw & Gritty", shotgun:"Raw & Gritty", pistol:"Slide-Heavy Mechanical"}},
 {sample:1, desc:"Your uploaded AK clip, played as-is — the real recording, not a recreation. Pick it for the AK if you prefer it.",
  names:{rifle:"My AK Sample", shotgun:"My AK Sample", pistol:"My AK Sample"}}
];
AK_SAMPLE_IDX = GUN_PROFILES.length - 1;
gunSoundSel = {rifle:0, shotgun:0, pistol:0, smg:0, sniper:0, lmg:0, launcher:0};
S.mouseSens = 2.5;   /* same scale as CS2: 0.022 degrees per mouse count */
try{
  /* v4 key: every gun, the AK included, starts on the CS2-style set. The
     uploaded AK sample is still selectable in the Sound Lab. */
  _savedSel = JSON.parse(localStorage.getItem("deadground-gunsounds-v4") || "null");
  if (_savedSel) ["rifle","shotgun","pistol"].forEach(function(k){
    var v = _savedSel[k];
    if (typeof v === "number" && v >= 0 && v < GUN_PROFILES.length) gunSoundSel[k] = Math.floor(v);
  });
  if (gunSoundSel.shotgun === AK_SAMPLE_IDX) gunSoundSel.shotgun = 0;
  if (gunSoundSel.pistol === AK_SAMPLE_IDX) gunSoundSel.pistol = 0;
  _savedSens = parseFloat(localStorage.getItem("deadground-sens-cs2"));
  if (_savedSens >= 0.01 && _savedSens <= 50) S.mouseSens = _savedSens;
}catch(e){}
/* ---- user's uploaded AK sample ----
   Bytes are fetched up front; decoding waits for the AudioContext
   (created on first user gesture). Playback trims the clip to its
   first ~1.05s -- shot body plus reverb tail, trailing silence cut --
   with a short fade-out. Full-auto overlap is voice-managed: at most
   4 sample voices at once, and every new shot ducks the older tails
   so they cannot stack into clipping. If the sample cannot load or
   decode, the AK falls back to the synthesized CS2 Style profile. */
akBuf = null; akDecodeStarted = false; akVoices = [];
akBytesPromise = null;
try{
  akBytesPromise = fetch(akSampleUrl).then(function(r){
    if (!r.ok) throw new Error("ak sample " + r.status);
    return r.arrayBuffer();
  }).catch(function(){ return null; });
}catch(e){ akBytesPromise = null; }
lastPreviewAt = {};
sfx = {
  rifle:   function(){ gunshot("rifle"); },
  smg:     function(){ gunshot("smg"); },
  sniper:  function(){ gunshot("sniper"); },
  lmg:     function(){ gunshot("lmg"); },
  launcher:function(){ gunshot("launcher"); },
  katana:  function(){
    if (!claimVoice("katana", 2, 90, 320)) return;
    noiseBurst({dur:0.16, peak:0.16, type:"bandpass", freq:3400, freqEnd:900, q:2.4, bus:gunBus, attack:0.015});
    noiseBurst({delay:0.02, dur:0.10, peak:0.08, type:"highpass", freq:5200, bus:gunBus});
  },
  announce: function(){
    if (!claimVoice("announce", 1, 600, 900)) return;
    [196,262,392].forEach(function(f,i){
      oscHit({delay:i*0.09, dur:0.4, peak:0.06, type:"triangle", freq:f, bus:uiBus, send:0.25});
    });
  },
  shotgun: function(){ gunshot("shotgun"); },
  pistol:  function(){ gunshot("pistol"); },
  dry: function(){
    if (!claimVoice("dry", 1, 160, 200)) return;
    mechClick(0, 0.09, 3200); mechClick(0.035, 0.05, 2100);
  },
  reload: function(steps,dur){
    if (!claimVoice("reload", 1, 300, 800)) return;
    reloadSound(steps,dur);
  },
  shell: function(){ shellSound(); },
  swap: function(){
    if (!claimVoice("swap", 1, 250, 500)) return;
    noiseBurst({dur:0.14, peak:0.05, type:"bandpass", freq:700, q:1.2, bus:gunBus, attack:0.02});
    mechClick(0.02, 0.06, 2600); mechClick(0.11, 0.07, 2000);
  },
  /* Fleshy thud, capped hard: damage ticks call this constantly. */
  hit: function(){
    if (!claimVoice("hit", 3, 45, 180)) return;
    noiseBurst({dur:0.055, peak:0.10, type:"lowpass", freq:650*rand(0.85,1.15), freqEnd:220, bus:hitBus});
    oscHit({dur:0.07, peak:0.07, type:"sine", freq:135*rand(0.9,1.1), freqEnd:75, bus:hitBus});
  },
  headshot: function(){
    if (!claimVoice("headshot", 2, 80, 250)) return;
    /* a bright metal ping on top of a crack: nothing like the dull thud of a body hit */
    noiseBurst({dur:0.03, peak:0.20, type:"highpass", freq:3200, bus:hitBus});
    oscHit({dur:0.30, peak:0.13, type:"sine", freq:2350*rand(0.98,1.02), bus:hitBus, send:0.12});
    oscHit({dur:0.20, peak:0.07, type:"sine", freq:3720, bus:hitBus});
    oscHit({dur:0.05, peak:0.14, type:"triangle", freq:900, freqEnd:380, bus:hitBus});
  },
  kill: function(){
    if (!claimVoice("kill", 2, 90, 320)) return;
    oscHit({dur:0.14, peak:0.10, type:"sine", freq:150*rand(0.92,1.08), freqEnd:70, bus:hitBus});
    noiseBurst({delay:0.01, dur:0.04, peak:0.04, type:"bandpass", freq:1800, q:4, bus:hitBus});
  },
  hurt: function(){
    if (!claimVoice("hurt", 1, 260, 520)) return;
    oscHit({dur:0.22, peak:0.22, type:"sine", freq:120, freqEnd:55, bus:uiBus});
    noiseBurst({dur:0.18, peak:0.12, type:"lowpass", freq:500, freqEnd:180, bus:uiBus, attack:0.01});
  },
  groan: function(vol){
    if (!claimVoice("groan", 2, 650, 1500)) return;
    var f = rand(58, 92), peak = clamp(vol || 0.08, 0.01, 0.16) * 0.55;
    var dur = rand(0.8, 1.25);
    oscHit({dur:dur, peak:peak, type:"sawtooth", freq:f, freqEnd:f*rand(0.68,0.85),
      filterFreq:420, attack:0.14, vib:rand(4.5,6.5), bus:groanBus, send:0.25});
    oscHit({dur:dur*0.9, peak:peak*0.35, type:"sine", freq:f*2.02, freqEnd:f*1.6,
      filterFreq:700, attack:0.18, bus:groanBus, send:0.25});
  },
  zap: function(){
    if (!claimVoice("zap", 2, 110, 450)) return;
    for (var i=0;i<4;i++)
      noiseBurst({delay:rand(0,0.07), dur:0.025, peak:0.07, type:"highpass",
        freq:5200*rand(0.85,1.2), bus:fxBus, send:0.15});
    oscHit({dur:0.16, peak:0.035, type:"sine", freq:rand(1500,2100), freqEnd:420, bus:fxBus});
  },
  ignite: function(){
    if (!claimVoice("ignite", 2, 140, 650)) return;
    noiseBurst({dur:0.38, peak:0.11, type:"bandpass", freq:500, freqEnd:1500,
      q:1.2, bus:fxBus, attack:0.03, send:0.15});
    for (var i=0;i<3;i++)
      noiseBurst({delay:rand(0.05,0.25), dur:0.03, peak:0.03, type:"bandpass",
        freq:2400*rand(0.8,1.3), q:3, bus:fxBus});
  },
  freeze: function(){
    if (!claimVoice("freeze", 2, 160, 700)) return;
    [1750, 2480, 3310].forEach(function(f, i){
      oscHit({dur:0.45, peak:[0.05,0.035,0.02][i], type:"sine",
        freq:f*rand(0.97,1.03), freqEnd:f*0.82, attack:0.004, bus:fxBus, send:0.2});
    });
    noiseBurst({dur:0.18, peak:0.035, type:"highpass", freq:6800, bus:fxBus});
  },
  acid: function(){
    if (!claimVoice("acid", 2, 220, 600)) return;
    noiseBurst({dur:0.30, peak:0.045, type:"highpass", freq:3800, bus:fxBus, attack:0.02});
    for (var i=0;i<3;i++)
      oscHit({delay:rand(0,0.18), dur:0.09, peak:0.018, type:"sine",
        freq:rand(420,620), freqEnd:rand(760,980), bus:fxBus});
  },
  /* Void: one soft implosion at a time, twice a second at most, well
     under the guns. The pull/damage still proc every time. */
  voidProc: function(){
    if (!claimVoice("void", 1, 500, 700)) return;
    var pv = rand(0.92, 1.08);
    oscHit({dur:0.42, peak:0.11, type:"sine", freq:230*pv, freqEnd:46,
      attack:0.035, bus:fxBus, send:0.30});
    noiseBurst({dur:0.38, peak:0.05, type:"bandpass", freq:1400*pv, freqEnd:180,
      q:2, bus:fxBus, attack:0.05, send:0.20});
    oscHit({delay:0.30, dur:0.22, peak:0.13, type:"sine", freq:72, freqEnd:34, bus:fxBus});
  },
  splash: function(){
    if (!claimVoice("splash", 2, 150, 650)) return;
    noiseBurst({dur:0.03, peak:0.16, type:"highpass", freq:1000, bus:fxBus, send:0.15});
    noiseBurst({dur:0.28, peak:0.22, type:"lowpass", freq:1500, freqEnd:160, bus:fxBus, send:0.30});
    oscHit({dur:0.25, peak:0.16, type:"sine", freq:95, freqEnd:40, bus:fxBus});
  },
  boom: function(){
    if (!claimVoice("boom", 2, 160, 1300)) return;
    noiseBurst({dur:0.05, peak:0.30, type:"highpass", freq:700, bus:fxBus, send:0.20});
    noiseBurst({dur:0.95, peak:0.55, type:"lowpass", freq:2600, freqEnd:90,
      bus:fxBus, attack:0.004, send:0.45});
    oscHit({dur:0.85, peak:0.42, type:"sine", freq:68, freqEnd:27, bus:fxBus});
    noiseBurst({delay:0.08, dur:0.80, peak:0.14, type:"lowpass", freq:420, freqEnd:90,
      bus:fxBus, send:0.40});
  },
  pickup: function(){
    if (!claimVoice("pickup", 1, 200, 500)) return;
    oscHit({dur:0.16, peak:0.06, type:"sine", freq:660, bus:uiBus, attack:0.008});
    oscHit({delay:0.07, dur:0.20, peak:0.06, type:"sine", freq:880, bus:uiBus, attack:0.008});
  },
  coin: function(){
    if (!claimVoice("coin", 2, 80, 260)) return;
    oscHit({dur:0.09, peak:0.04, type:"square", freq:1568, bus:uiBus});
    oscHit({delay:0.05, dur:0.16, peak:0.035, type:"square", freq:2093, bus:uiBus});
  },
  xp: function(){
    if (!claimVoice("xp", 2, 70, 220)) return;
    oscHit({dur:0.07, peak:0.016, type:"sine", freq:rand(1150,1450), freqEnd:1600, bus:uiBus});
  },
  level: function(){
    if (!claimVoice("level", 1, 500, 1100)) return;
    [392, 523, 659, 784].forEach(function(f, i){
      oscHit({delay:i*0.085, dur:0.38, peak:0.07, type:"triangle", freq:f,
        attack:0.01, bus:uiBus, send:0.20});
      oscHit({delay:i*0.085, dur:0.30, peak:0.025, type:"sine", freq:f*2,
        attack:0.01, bus:uiBus});
    });
  },
  horn: function(){
    if (!claimVoice("horn", 1, 1000, 2400)) return;
    [0, 0.55].forEach(function(delay){
      oscHit({delay:delay, dur:0.75, peak:0.10, type:"sawtooth", freq:92, freqEnd:88,
        filterFreq:520, attack:0.09, bus:ambBus, send:0.40});
      oscHit({delay:delay, dur:0.75, peak:0.05, type:"sawtooth", freq:138, freqEnd:132,
        filterFreq:520, attack:0.09, bus:ambBus, send:0.40});
    });
  },
  step: function(run){
    if (!claimVoice("step", 1, 90, 240)) return;
    noiseBurst({dur:0.07, peak:run ? 0.055 : 0.032, type:"lowpass",
      freq:420*rand(0.85,1.15), freqEnd:160, bus:ambBus, attack:0.008});
    oscHit({dur:0.06, peak:0.025, type:"sine", freq:72, freqEnd:48, bus:ambBus});
  },
  /* an empty case on the floor: brass rings, a shotgun shell clacks */
  casing: function(shell,bounce){
    if (!claimVoice("casing", 4, 25, 160)) return;
    var v=bounce>1?0.5:1;
    if (shell){ noiseBurst({dur:0.04, peak:0.05*v, type:"bandpass", freq:1500*rand(0.9,1.1), q:2, bus:gunBus}); return; }
    var f=rand(4300,5600);
    oscHit({dur:0.09, peak:0.022*v, type:"sine", freq:f, bus:gunBus});
    oscHit({dur:0.05, peak:0.014*v, type:"sine", freq:f*1.53, bus:gunBus});
  },
  /* somebody else walking: heel, then grit. Heard from where they are (placed.js). */
  stepOther: function(run){
    if (!claimVoice("stepother", 6, 30, 260)) return;
    var v=run?1:0.62;
    noiseBurst({dur:0.085, peak:0.34*v, type:"lowpass", freq:620*rand(0.85,1.15), freqEnd:170, bus:ambBus, attack:0.004});
    noiseBurst({delay:0.02, dur:0.05, peak:0.10*v, type:"bandpass", freq:2400*rand(0.85,1.15), q:0.9, bus:ambBus});
    oscHit({dur:0.08, peak:0.20*v, type:"sine", freq:92, freqEnd:50, bus:ambBus});
  },
  turret: function(vol){
    if (!claimVoice("turret", 4, 45, 220)) return;
    vol=(vol===undefined?1:vol);
    noiseBurst({dur:0.035, peak:0.17*vol, type:"highpass", freq:1900*rand(0.9,1.1), bus:gunBus});
    noiseBurst({dur:0.11, peak:0.23*vol, buf:"pink", type:"lowpass", freq:2600, freqEnd:300, bus:gunBus});
    oscHit({dur:0.09, peak:0.13*vol, type:"sine", freq:190, freqEnd:65, bus:gunBus});
    mechClick(0.04, 0.06*vol, 2900);
  },
  droneShot: function(vol){
    if (!claimVoice("droneshot", 4, 50, 200)) return;
    vol=(vol===undefined?1:vol);
    noiseBurst({dur:0.03, peak:0.13*vol, type:"highpass", freq:2600*rand(0.9,1.1), bus:gunBus});
    noiseBurst({dur:0.08, peak:0.15*vol, buf:"pink", type:"lowpass", freq:3200, freqEnd:500, bus:gunBus});
    oscHit({dur:0.10, peak:0.09*vol, type:"square", freq:880*rand(0.95,1.05), freqEnd:330,
      filterFreq:2400, bus:gunBus});
    oscHit({dur:0.07, peak:0.08*vol, type:"sine", freq:240, freqEnd:90, bus:gunBus});
  },
  decoy: function(){
    if (!claimVoice("decoy", 1, 300, 700)) return;
    [523,784,1046].forEach(function(f,i){
      oscHit({delay:i*0.06, dur:0.22, peak:0.045, type:"sine", freq:f, bus:uiBus, send:0.2});
    });
  },
  orbitalWarn: function(){
    if (!claimVoice("orbwarn", 1, 200, 900)) return;
    [0,0.22,0.44].forEach(function(d){
      oscHit({delay:d, dur:0.12, peak:0.07, type:"square", freq:1320, filterFreq:2600, bus:uiBus});
    });
    oscHit({delay:0.55, dur:0.5, peak:0.05, type:"sawtooth", freq:2400, freqEnd:500,
      filterFreq:3200, bus:fxBus, send:0.3});
  },
  med: function(){
    if (!claimVoice("med", 1, 700, 500)) return;
    oscHit({dur:0.3, peak:0.03, type:"sine", freq:587, freqEnd:880, attack:0.05, bus:uiBus});
  },
  spit: function(){
    if (!claimVoice("spit", 2, 240, 500)) return;
    noiseBurst({dur:0.22, peak:0.09, type:"bandpass", freq:900, freqEnd:2600, q:2.2,
      bus:groanBus, attack:0.02, send:0.2});
    oscHit({dur:0.18, peak:0.05, type:"sine", freq:320, freqEnd:90, bus:groanBus});
  },
  scream: function(){
    if (!claimVoice("scream", 1, 900, 1400)) return;
    oscHit({dur:0.95, peak:0.13, type:"sawtooth", freq:620, freqEnd:1180,
      filterFreq:1900, attack:0.06, vib:11, bus:groanBus, send:0.45});
    oscHit({dur:0.9, peak:0.07, type:"sawtooth", freq:934, freqEnd:1560,
      filterFreq:2400, attack:0.08, vib:13, bus:groanBus, send:0.45});
    noiseBurst({dur:0.7, peak:0.05, type:"bandpass", freq:2100, q:1.4, bus:groanBus, attack:0.05});
  },
  beep: function(fast){
    if (!claimVoice("beep", 2, fast?70:150, 160)) return;
    oscHit({dur:0.07, peak:0.055, type:"square", freq:fast?1760:1320, filterFreq:3200, bus:groanBus});
  },
  clank: function(){
    if (!claimVoice("clank", 2, 90, 260)) return;
    oscHit({dur:0.16, peak:0.07, type:"triangle", freq:rand(1150,1450), freqEnd:640, bus:hitBus});
    noiseBurst({dur:0.035, peak:0.07, type:"highpass", freq:3400, bus:hitBus});
  },
  leap: function(){
    if (!claimVoice("leap", 2, 300, 600)) return;
    oscHit({dur:0.4, peak:0.09, type:"sawtooth", freq:140, freqEnd:330,
      filterFreq:700, attack:0.03, vib:7, bus:groanBus, send:0.25});
  },
  door: function(){
    if (!claimVoice("door", 1, 250, 700)) return;
    noiseBurst({dur:0.5, peak:0.07, buf:"pink", type:"lowpass", freq:520, freqEnd:190,
      bus:ambBus, attack:0.04});
    mechClick(0.02, 0.07, 1500); mechClick(0.44, 0.09, 1100);
  },
  genStart: function(){
    if (!claimVoice("gen", 1, 600, 1600)) return;
    oscHit({dur:1.3, peak:0.10, type:"sawtooth", freq:42, freqEnd:96,
      filterFreq:340, attack:0.12, bus:ambBus, send:0.3});
    oscHit({delay:0.5, dur:0.9, peak:0.06, type:"sine", freq:120, freqEnd:120, bus:ambBus});
    mechClick(0.05, 0.1, 900);
  },
  switchOn: function(){
    if (!claimVoice("switch", 1, 250, 600)) return;
    mechClick(0, 0.12, 1800);
    oscHit({delay:0.08, dur:0.4, peak:0.05, type:"sine", freq:100, freqEnd:100, bus:ambBus});
    noiseBurst({delay:0.08, dur:0.25, peak:0.03, type:"highpass", freq:4200, bus:ambBus});
  },
  land: function(){
    if (!claimVoice("land", 1, 200, 450)) return;
    noiseBurst({dur:0.16, peak:0.14, type:"lowpass", freq:360, freqEnd:120, bus:ambBus});
    oscHit({dur:0.16, peak:0.12, type:"sine", freq:82, freqEnd:42, bus:ambBus});
  }
};
MATCH_GUNS.forEach(function(g){
  sfx[g.id]=function(){
    if (!claimVoice(g.id,6,0,260)) return;
    duckFx(0.07);
    tuned(g.sound.pitch,g.sound.vol,cs2Shot[g.sound.base]);
  };
});
}
