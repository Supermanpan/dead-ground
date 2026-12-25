/* Plays a sound from a place in the world: left or right, near or far, and duller behind you. */
import { S } from "../core/state.js";
import { AC, audio, fxMix, gunMix, setPlaceNode } from "./engine.js";
import { heardFrom } from "./hearing";

function ears(){ return S.spec||{x:S.player.pos.x,y:S.player.pos.y+S.player.eyeH,z:S.player.pos.z,yaw:S.player.yaw}; }
export function placed(x,z,play){
  if (S.muted||!audio()) return;
  var h=heardFrom(x,z,ears());
  var g=AC.createGain(), f=AC.createBiquadFilter();
  g.gain.value=h.gain;
  f.type="lowpass"; f.frequency.value=Math.max(1400,16000/(1+h.dist/18)*(1-0.6*h.behind));
  f.connect(g);
  if (AC.createStereoPanner){ var p=AC.createStereoPanner(); p.pan.value=h.pan; g.connect(p); p.connect(gunMix); }
  else g.connect(gunMix);
  setPlaceNode(f,h.gain);
  try{ play(); } finally { setPlaceNode(null,1); }
}
/* Footsteps have to tell you exactly where somebody is, so they go through the browser's 3D
   sound: with headphones you hear front from back and above from below, not only left and right. */
export var STEP_RANGE=32;
export function placedStep(x,y,z,play){
  if (S.muted||!audio()) return false;
  var ear=ears(), h=heardFrom(x,z,ear);
  if (h.dist>STEP_RANGE) return false;
  if (!AC.createPanner){ placed(x,z,play); return true; }
  var dx=x-ear.x, dz=z-ear.z, c=Math.cos(ear.yaw), s=Math.sin(ear.yaw);
  var p=AC.createPanner(), g=AC.createGain(), f=AC.createBiquadFilter();
  p.panningModel="HRTF"; p.distanceModel="linear"; p.rolloffFactor=0;       /* loudness is set below */
  /* the listener sits at the origin looking along -z, so turn the world round them */
  p.positionX.value=dx*c-dz*s; p.positionY.value=y-ear.y; p.positionZ.value=dx*s+dz*c;
  var near=1-h.dist/STEP_RANGE;
  g.gain.value=near*near*1.5;
  f.type="lowpass"; f.frequency.value=(2200+9000*near)*(1-0.35*h.behind);
  f.connect(g); g.connect(p);
  /* low thuds come out almost equal in both ears, so lean them towards their own side a little more */
  if (AC.createStereoPanner){ var lean=AC.createStereoPanner(); lean.pan.value=h.pan*0.7; p.connect(lean); lean.connect(fxMix); }
  else p.connect(fxMix);
  setPlaceNode(f,g.gain.value);
  try{ play(); } finally { setPlaceNode(null,1); }
  return true;
}
