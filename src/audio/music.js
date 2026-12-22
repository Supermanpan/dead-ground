import { S } from "../core/state.js";
import { clamp } from "../core/utils";
import { AC, ambBus, claimVoice, noiseBurst, oscHit } from "./engine.js";
import { hordeCap } from "../game/spawning.js";


/* dynamic music: quiet synthesized pulse, intensity follows horde pressure */
export function updateMusic(dt){
  if (!AC||S.muted||!S.G||S.G.over) return;
  S.G.musicT-=dt;
  if (S.G.musicT>0) return;
  var alive=S.G.zombies.filter(function(z){return !z.dead;}).length;
  var pressure=clamp(alive/Math.max(12,hordeCap())+(S.G.boss?0.45:0),0,1.25);
  var bpm=72+pressure*58;
  S.G.musicT=60/bpm/2;
  S.G.musicStep++;
  var step=S.G.musicStep%16;
  var root=S.G.boss?41.2:49;
  var scale=[1,1,1.189,1,1.335,1,1.498,1.189];
  if (step%2===0&&claimVoice("musicbass",1,60,300)){
    oscHit({dur:0.24,peak:0.045+pressure*0.05,type:"sawtooth",
      freq:root*scale[(step/2)%8],filterFreq:300+pressure*500,bus:ambBus});
  }
  if (pressure>0.35&&step%2===1&&claimVoice("musichat",1,60,120)){
    noiseBurst({dur:0.03,peak:0.012+pressure*0.02,type:"highpass",freq:7000,bus:ambBus});
  }
  if (pressure>0.65&&step%4===2&&claimVoice("musicstab",1,120,400)){
    oscHit({dur:0.3,peak:0.028,type:"triangle",freq:root*4*scale[step%8],
      filterFreq:1600,bus:ambBus,send:0.3});
  }
  if (step===0&&claimVoice("musickick",1,200,300)){
    oscHit({dur:0.18,peak:0.07+pressure*0.06,type:"sine",freq:110,freqEnd:42,bus:ambBus});
  }
}
