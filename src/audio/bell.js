/* The church bell of Ashgrove: five slow strokes, louder the closer you are. */
import { AC, audio, fxMix } from "./engine.js";
import { S } from "../core/state.js";
import { heardFrom } from "./hearing";

/* a bell is a handful of notes that do not quite fit together, the high ones fading first */
var TONES=[[0.5,0.55,7],[1,0.7,5.2],[1.19,0.45,3.6],[1.5,0.3,2.8],[2,0.4,2.4],[2.74,0.2,1.3],[4.1,0.1,0.7]];
export function placedBell(x,z){
  if (S.muted||!audio()) return;
  var p=S.player.pos, h=heardFrom(x,z,{x:p.x,y:p.y,z:p.z,yaw:S.player.yaw}), out=AC.createGain();
  out.gain.value=0.05+0.16*Math.min(1,h.gain*1.4); out.connect(fxMix);
  for (var n=0;n<5;n++) TONES.forEach(function(t){
    var o=AC.createOscillator(), g=AC.createGain(), at=AC.currentTime+0.02+n*2.1;
    o.type="sine"; o.frequency.value=196*t[0]*(1+(n%2)*0.0015); g.gain.setValueAtTime(0,at);
    g.gain.linearRampToValueAtTime(t[1]*(1-n*0.08),at+0.006); g.gain.exponentialRampToValueAtTime(0.0008,at+t[2]);
    o.connect(g); g.connect(out); o.start(at); o.stop(at+t[2]+0.05);
  });
}
