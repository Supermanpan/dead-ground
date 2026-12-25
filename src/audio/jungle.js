/* The sounds of Jungle Temple: rain, the river, insects, birds, and splashing in the water. */
import { AC, ambBus, audio, claimVoice, noiseBurst, noiseBuf, oscHit, pinkBuf } from "./engine.js";
import { rand } from "../core/utils";

var on=null, birdT=3;
function loop(buf,type,freq,q,level){
  var s=AC.createBufferSource(), f=AC.createBiquadFilter(), g=AC.createGain();
  s.buffer=buf; s.loop=true; s.playbackRate.value=rand(0.9,1.05);
  f.type=type; f.frequency.value=freq; f.Q.value=q; g.gain.value=0;
  s.connect(f); f.connect(g); g.connect(ambBus); s.start();
  return {src:s,gain:g.gain,level:level};
}
function bird(){
  var base=rand(1500,3200), notes=2+Math.floor(rand(0,4)), up=Math.random()<0.5;
  for (var i=0;i<notes;i++) oscHit({dur:rand(0.06,0.14),peak:rand(0.012,0.03),type:"sine",
    freq:base*(1+i*0.06),freqEnd:base*(up?1.35:0.75),delay:i*rand(0.11,0.17),bus:ambBus});
}
/* Every frame. `river` is how far the water is, `indoors` whether there is a roof above you. */
export function jungleTick(dt,river,indoors){
  if (!audio()||!noiseBuf) return;
  if (!on) on={rain:loop(noiseBuf,"highpass",3800,0.4,0.03),drip:loop(pinkBuf,"bandpass",900,0.6,0.02),
    river:loop(pinkBuf,"lowpass",620,0.5,0.2),bugs:loop(noiseBuf,"bandpass",5200,22,0.035)};
  var t=AC.currentTime, near=1/(1+Math.pow(river/7,2));
  on.rain.gain.setTargetAtTime(on.rain.level*(indoors?0.25:1),t,0.35);
  on.drip.gain.setTargetAtTime(on.drip.level*(indoors?1.6:1),t,0.35);
  on.river.gain.setTargetAtTime(on.river.level*near*(indoors?0.5:1),t,0.35);
  on.bugs.gain.setTargetAtTime(on.bugs.level*(indoors?0.2:0.6+0.4*Math.sin(t*0.7)),t,0.35);
  birdT-=dt;
  if (birdT<=0){ birdT=rand(3,9); if (!indoors) bird(); }
}
export function jungleStop(){
  if (!on) return;
  Object.keys(on).forEach(function(k){ on[k].gain.setTargetAtTime(0,AC.currentTime,0.1); on[k].src.stop(AC.currentTime+0.6); });
  on=null;
}
export function splash(big){
  if (!claimVoice("splash",4,70,320)) return;
  noiseBurst({dur:big?0.34:0.2,peak:big?0.2:0.13,type:"bandpass",freq:rand(900,1300),freqEnd:420,bus:ambBus,attack:0.012});
  noiseBurst({dur:0.12,peak:0.07,type:"highpass",freq:2600*rand(0.9,1.1),bus:ambBus,attack:0.02});
  oscHit({dur:0.1,peak:0.05,type:"sine",freq:rand(260,360),freqEnd:620,bus:ambBus});
}
