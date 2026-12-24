/* Plays a sound from a place in the world: left or right, near or far, and duller behind you. */
import { S } from "../core/state.js";
import { AC, audio, gunMix, setPlaceNode } from "./engine.js";
import { heardFrom } from "./hearing";

export function placed(x,z,play){
  if (S.muted||!audio()) return;
  var eye=S.spec||{x:S.player.pos.x,z:S.player.pos.z,yaw:S.player.yaw};
  var h=heardFrom(x,z,eye);
  var g=AC.createGain(), f=AC.createBiquadFilter();
  g.gain.value=h.gain;
  f.type="lowpass"; f.frequency.value=Math.max(1400,16000/(1+h.dist/18)*(1-0.6*h.behind));
  f.connect(g);
  if (AC.createStereoPanner){ var p=AC.createStereoPanner(); p.pan.value=h.pan; g.connect(p); p.connect(gunMix); }
  else g.connect(gunMix);
  setPlaceNode(f,h.gain);
  try{ play(); } finally { setPlaceNode(null,1); }
}
