import { S } from "../core/state.js";
import { clamp, rand } from "../core/utils";
import { decodeAkSample } from "./gunSounds.js";
import { syncMixerUI } from "../ui/mixer.js";

export var AC, noiseBuf, masterGain, gunBus, fxBus, uiBus, ambBus, reverb, reverbLong, pinkBuf, hitBus, groanBus, gunMix, fxMix, zombieMix, uiMix, FX_BUS_LEVEL, MASTER_LEVEL, MIXER_KEYS, mixer, _savedMix, voiceState;

export function mixerVol(key){ return mixer[key] / 100; }
export function saveMixer(){
  try{ localStorage.setItem("deadground-mixer-v1", JSON.stringify(mixer)); }catch(e){}
}
export function makeBus(level, saturate, dest){
  var g = AC.createGain(); g.gain.value = level;
  var out = dest || masterGain;
  if (saturate && AC.createWaveShaper){
    var sh = AC.createWaveShaper(), curve = new Float32Array(256), k = 1.3;
    for (var i=0;i<256;i++){
      var x = i/128 - 1;
      curve[i] = Math.tanh(k*x) / Math.tanh(k);
    }
    sh.curve = curve;
    g.connect(sh); sh.connect(out);
  } else g.connect(out);
  return g;
}
export function makeStrip(key){
  var g = AC.createGain();
  g.gain.value = mixerVol(key);
  g.connect(masterGain);
  return g;
}
/* Push mixer state into the live nodes (short ramp, no zipper noise).
   Safe before the AudioContext exists: levels are baked in at creation. */
export function applyMixer(){
  if (!AC) return;
  var t = AC.currentTime;
  if (masterGain)
    masterGain.gain.setTargetAtTime(S.muted ? 0 : MASTER_LEVEL * mixerVol("master"), t, 0.015);
  if (gunMix) gunMix.gain.setTargetAtTime(mixerVol("guns"), t, 0.015);
  if (fxMix) fxMix.gain.setTargetAtTime(mixerVol("fx"), t, 0.015);
  if (zombieMix) zombieMix.gain.setTargetAtTime(mixerVol("zombies"), t, 0.015);
  if (uiMix) uiMix.gain.setTargetAtTime(mixerVol("ui"), t, 0.015);
}
export function setMixer(key, pct){
  if (MIXER_KEYS.indexOf(key) < 0) return;
  mixer[key] = clamp(Math.round(pct), 0, 150);
  saveMixer();
  applyMixer();
  syncMixerUI();
}
export function resetMixer(){
  MIXER_KEYS.forEach(function(k){ mixer[k] = 100; });
  saveMixer();
  applyMixer();
  syncMixerUI();
}
/* Which mixer channel a trim bus belongs to (for reverb-send scaling). */
export function mixKeyForBus(bus){
  if (bus === gunBus) return "guns";
  if (bus === hitBus || bus === groanBus) return "zombies";
  if (bus === uiBus || bus === ambBus) return "ui";
  return "fx";
}
export function makeImpulse(dur, decay){
  var rate = AC.sampleRate, len = Math.floor(rate*dur);
  var buf = AC.createBuffer(2, len, rate);
  for (var ch=0;ch<2;ch++){
    var d = buf.getChannelData(ch);
    for (var i=0;i<len;i++)
      d[i] = (Math.random()*2-1) * Math.pow(1 - i/len, decay);
  }
  return buf;
}
export function audio(){
  if (!AC){
    try{
      AC = new (window.AudioContext || window.webkitAudioContext)();
      var len = Math.floor(AC.sampleRate * 1.5);
      var buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
      for (var i=0;i<len;i++) d[i] = Math.random()*2-1;
      noiseBuf = buf;
      /* pink-ish noise (Kellet filter) for the body/tail layers: real
         gunshots are not white noise, the energy sits low. */
      var pbuf = AC.createBuffer(1, len, AC.sampleRate), pd = pbuf.getChannelData(0);
      var b0=0,b1=0,b2=0;
      for (var pi=0;pi<len;pi++){
        var w = Math.random()*2-1;
        b0 = 0.997*b0 + 0.029591*w; b1 = 0.985*b1 + 0.032534*w; b2 = 0.95*b2 + 0.048056*w;
        pd[pi] = (b0+b1+b2+w*0.05)*3.2;
      }
      pinkBuf = pbuf;
      masterGain = AC.createGain();
      masterGain.gain.value = S.muted ? 0 : MASTER_LEVEL * mixerVol("master");
      var comp = AC.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 12;
      comp.attack.value = 0.002; comp.release.value = 0.18;
      masterGain.connect(comp); comp.connect(AC.destination);
      gunMix = makeStrip("guns");
      fxMix = makeStrip("fx");
      zombieMix = makeStrip("zombies");
      uiMix = makeStrip("ui");
      gunBus = makeBus(1.0, true, gunMix);
      fxBus = makeBus(FX_BUS_LEVEL, false, fxMix);
      /* zombie hits/deaths keep the 0.55 trim they had on the fx bus and
         groans keep their 0.65 ambient trim, so 100% sounds identical */
      hitBus = makeBus(FX_BUS_LEVEL, false, zombieMix);
      groanBus = makeBus(0.65, false, zombieMix);
      uiBus = makeBus(0.7, false, uiMix);
      ambBus = makeBus(0.65, false, uiMix);
      reverb = AC.createConvolver();
      reverb.buffer = makeImpulse(0.45, 2.6);
      var revGain = AC.createGain(); revGain.gain.value = 0.5;
      reverb.connect(revGain); revGain.connect(masterGain);
      reverbLong = AC.createConvolver();
      reverbLong.buffer = makeImpulse(1.6, 2.1);
      var revGain2 = AC.createGain(); revGain2.gain.value = 0.55;
      reverbLong.connect(revGain2); revGain2.connect(masterGain);
      if (typeof decodeAkSample === "function") decodeAkSample();
    }catch(e){ AC = null; }
  }
  if (AC && AC.state === "suspended") AC.resume();
  return AC;
}
export function applyMute(){
  if (AC && masterGain)
    masterGain.gain.setTargetAtTime(
      S.muted ? 0 : MASTER_LEVEL * mixerVol("master"), AC.currentTime, 0.015);
}
export function claimVoice(key, max, interval, dur){
  if (S.muted || !audio()) return false;
  var now = Date.now();
  var v = voiceState[key] || (voiceState[key] = {n:0, last:0});
  if (v.n >= max || now - v.last < interval) return false;
  v.n++; v.last = now;
  setTimeout(function(){ v.n = Math.max(0, v.n-1); }, dur);
  return true;
}
/* While this is set, new sounds leave through it instead of their usual bus (placed.js). */
export var placeNode = null;
var placeGain = 1;
export function setPlaceNode(node, gain){ placeNode = node; placeGain = gain; }
export function outNode(bus, send, send2){
  var g = AC.createGain();
  g.connect(placeNode || bus || fxBus);
  /* Reverb returns feed the master directly (shared convolvers), so scale
     each send by its channel's mixer level: turning a channel to 0 also
     silences its reverb tail on new sounds instead of leaving it ringing. */
  var mv = mixerVol(mixKeyForBus(bus || fxBus)) * (placeNode ? placeGain : 1);
  if (send && reverb){
    var s = AC.createGain(); s.gain.value = send * mv;
    g.connect(s); s.connect(reverb);
  }
  if (send2 && reverbLong){
    var s2 = AC.createGain(); s2.gain.value = send2 * mv;
    g.connect(s2); s2.connect(reverbLong);
  }
  return g;
}
export function shapeEnv(g, t0, peak, dur, attack){
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + (attack || 0.002));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
}
/* Filtered noise burst starting at a random offset in the buffer, so no
   two shots share the same waveform. */
/* While set, every noise and tone is shifted by it: one recipe can voice several guns. */
var tone=null;
export function tuned(pitch, vol, play){ tone={pitch:pitch,vol:vol}; try{ play(); } finally { tone=null; } }
function tune(o){
  if (!tone) return o;
  return Object.assign({},o,{peak:o.peak*tone.vol,freq:(o.freq||1200)*tone.pitch,
    freqEnd:o.freqEnd&&o.freqEnd*tone.pitch,dur:o.dur/Math.sqrt(tone.pitch)});
}
export function noiseBurst(o){
  o=tune(o);
  var t0 = AC.currentTime + (o.delay || 0);
  var src = AC.createBufferSource();
  src.buffer = (o.buf === "pink" && pinkBuf) ? pinkBuf : noiseBuf; src.loop = true;
  src.playbackRate.value = o.rate || rand(0.92, 1.08);
  var f = AC.createBiquadFilter();
  f.type = o.type || "lowpass";
  f.frequency.setValueAtTime(o.freq || 1200, t0);
  if (o.freqEnd)
    f.frequency.exponentialRampToValueAtTime(Math.max(30, o.freqEnd), t0 + o.dur);
  f.Q.value = o.q || 0.7;
  var g = outNode(o.bus, o.send, o.send2);
  shapeEnv(g, t0, o.peak, o.dur, o.attack);
  src.connect(f); f.connect(g);
  src.start(t0, rand(0, 1.2));
  src.stop(t0 + o.dur + 0.03);
}
export function oscHit(o){
  o=tune(o);
  var t0 = AC.currentTime + (o.delay || 0);
  var osc = AC.createOscillator();
  osc.type = o.type || "sine";
  osc.frequency.setValueAtTime(o.freq, t0);
  if (o.freqEnd)
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, o.freqEnd), t0 + o.dur);
  if (o.vib){
    var lfo = AC.createOscillator(), lfoGain = AC.createGain();
    lfo.frequency.value = o.vib;
    lfoGain.gain.value = o.freq * 0.05;
    lfo.connect(lfoGain); lfoGain.connect(osc.frequency);
    lfo.start(t0); lfo.stop(t0 + o.dur + 0.03);
  }
  var g = outNode(o.bus, o.send);
  shapeEnv(g, t0, o.peak, o.dur, o.attack);
  if (o.filterFreq){
    var f = AC.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = o.filterFreq; f.Q.value = 0.6;
    osc.connect(f); f.connect(g);
  } else osc.connect(g);
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.03);
}
export function mechClick(delay, peak, freq, bus){
  noiseBurst({delay:delay, dur:0.035, peak:peak, type:"bandpass",
    freq:freq * rand(0.9, 1.1), q:7, bus:bus || gunBus});
}
/* Gunfire briefly ducks the elemental bus so procs never bury the guns. */
export function duckFx(hold){
  if (!fxBus) return;
  var now = AC.currentTime, p = fxBus.gain;
  if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(now);
  else p.cancelScheduledValues(now);
  p.setTargetAtTime(0.30, now, 0.008);
  p.setTargetAtTime(FX_BUS_LEVEL, now + hold, 0.07);
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initAudioEngine() {

/* ============================== audio ==============================
   Fully synthesized, but voice-managed: every effect type has a cap on
   concurrent instances and a minimum retrigger interval, elemental procs
   sit on a quieter bus that ducks under gunfire, and everything runs
   through a master compressor so stacked procs cannot clip or bury the
   guns. Void is the strictest: one at a time, at most twice a second. */
AC = null; S.muted = false; noiseBuf = null;
masterGain = null; gunBus = null; fxBus = null; uiBus = null; ambBus = null; reverb = null; reverbLong = null; pinkBuf = null;
hitBus = null; groanBus = null;
gunMix = null; fxMix = null; zombieMix = null; uiMix = null;
FX_BUS_LEVEL = 0.55;
MASTER_LEVEL = 0.85;
/* ---- volume mixer ----
   Five user levels, in percent. 100% everywhere reproduces the exact
   balanced mix the game shipped with: each category keeps its original
   trim bus (gun 1.0, elemental 0.55, zombie hits 0.55, groans 0.65,
   UI 0.7, ambient 0.65, master 0.85) and the mixer strip after it just
   multiplies. Sliders run 0-150% so a channel can be pushed past stock
   on purpose; everything still ends at the master compressor and the
   per-effect voice caps, so boosting cannot stack into clipping.
   Mute (M) overrides the master strip; unmuting restores mixer levels. */
MIXER_KEYS = ["master","guns","fx","zombies","ui","music"];
mixer = {master:100, guns:100, fx:100, zombies:100, ui:100, music:100};
try{
  _savedMix = JSON.parse(localStorage.getItem("deadground-mixer-v1") || "null");
  if (_savedMix) MIXER_KEYS.forEach(function(k){
    var v = _savedMix[k];
    if (typeof v === "number" && isFinite(v)) mixer[k] = clamp(Math.round(v), 0, 150);
  });
}catch(e){}
/* Voice cap: at most `max` overlapping instances of a type, retriggered
   no more often than every `interval` ms. Returns false when the sound
   should be swallowed -- gameplay effects still happen, only the audio
   instance is dropped. */
voiceState = {};
}
