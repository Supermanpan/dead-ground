/* Gun, reload and grenade sounds in the manner of CS2, built from noise and
   oscillators. None of Valve's recordings are used. */
import { rand } from "../core/utils";
import { claimVoice, fxBus, gunBus, mechClick, noiseBurst, oscHit } from "./engine.js";

var N=function(o){ o.bus=o.bus||gunBus; noiseBurst(o); };
var O=function(o){ o.bus=o.bus||gunBus; oscHit(o); };

export var cs2Shot={
  rifle:function(){           /* AK-47: hard crack, barking mid, clattering bolt */
    var v=rand(0.94,1.06);
    N({dur:0.008,peak:0.55,type:"highpass",freq:3200*v});
    N({dur:0.04,peak:0.62,type:"highpass",freq:1500*v,send:0.1});
    N({dur:0.16,peak:0.6,buf:"pink",type:"lowpass",freq:3000*v,freqEnd:200,send:0.14});
    N({dur:0.07,peak:0.34,type:"bandpass",freq:880*v,q:1.3});
    O({dur:0.14,peak:0.42,type:"sine",freq:160*v,freqEnd:48});
    mechClick(0.05,0.11,2700); mechClick(0.085,0.07,1900);
  },
  pistol:function(){          /* USP-S: suppressed "thwip" with a sharp slide */
    var v=rand(0.95,1.05);
    N({dur:0.075,peak:0.34,buf:"pink",type:"bandpass",freq:1250*v,freqEnd:420,q:0.8,attack:0.002});
    N({dur:0.02,peak:0.16,type:"highpass",freq:2600*v});
    O({dur:0.06,peak:0.2,type:"sine",freq:190*v,freqEnd:70});
    mechClick(0.028,0.13,3600); mechClick(0.07,0.09,2600);
  },
  smg:function(){             /* MP5-SD: soft muffled chatter */
    var v=rand(0.93,1.07);
    N({dur:0.06,peak:0.3,buf:"pink",type:"lowpass",freq:1700*v,freqEnd:300});
    N({dur:0.03,peak:0.12,type:"bandpass",freq:2300*v,q:1.5});
    O({dur:0.05,peak:0.16,type:"sine",freq:150*v,freqEnd:60});
    mechClick(0.022,0.075,3100); mechClick(0.05,0.05,2300);
  },
  sniper:function(){          /* AWP: huge report, long roll, then the bolt */
    N({dur:0.012,peak:0.8,type:"highpass",freq:2600});
    N({dur:0.07,peak:0.8,type:"highpass",freq:900,send:0.25});
    N({dur:0.5,peak:0.8,buf:"pink",type:"lowpass",freq:2400,freqEnd:100,send:0.4,send2:0.25});
    O({dur:0.45,peak:0.6,type:"sine",freq:120,freqEnd:30});
    N({delay:0.12,dur:0.9,peak:0.16,buf:"pink",type:"lowpass",freq:700,freqEnd:140,send:0.5,send2:0.4});
    mechClick(0.62,0.15,1800); mechClick(0.74,0.12,1300); mechClick(0.98,0.14,2000); mechClick(1.1,0.1,2600);
  },
  shotgun:function(){         /* Nova: fat boom and a pump */
    N({dur:0.05,peak:0.66,type:"highpass",freq:1000,send:0.12});
    N({dur:0.34,peak:0.72,buf:"pink",type:"lowpass",freq:2000,freqEnd:110,send:0.25});
    O({dur:0.3,peak:0.55,type:"sine",freq:105,freqEnd:34});
    mechClick(0.4,0.15,1500); N({delay:0.42,dur:0.07,peak:0.1,type:"bandpass",freq:900,q:1.2});
    mechClick(0.56,0.17,2100);
  },
  lmg:function(){             /* M249: tight heavy thump with belt rattle */
    var v=rand(0.94,1.06);
    N({dur:0.035,peak:0.54,type:"highpass",freq:1300*v,send:0.08});
    N({dur:0.15,peak:0.58,buf:"pink",type:"lowpass",freq:2200*v,freqEnd:180,send:0.14});
    O({dur:0.13,peak:0.46,type:"sine",freq:140*v,freqEnd:42});
    mechClick(0.045,0.1,2200); mechClick(0.07,0.08,4200);
  },
  pop:function(){             /* a pistol with nothing on the muzzle */
    var v=rand(0.95,1.05);
    N({dur:0.007,peak:0.5,type:"highpass",freq:3400*v});
    N({dur:0.03,peak:0.5,type:"highpass",freq:1700*v,send:0.1});
    N({dur:0.11,peak:0.46,buf:"pink",type:"lowpass",freq:3200*v,freqEnd:260,send:0.12});
    O({dur:0.09,peak:0.3,type:"sine",freq:200*v,freqEnd:64});
    mechClick(0.03,0.1,3700); mechClick(0.065,0.07,2700);
  },
  chatter:function(){         /* a submachine gun, not suppressed */
    var v=rand(0.94,1.06);
    N({dur:0.022,peak:0.42,type:"highpass",freq:1900*v});
    N({dur:0.09,peak:0.42,buf:"pink",type:"lowpass",freq:2700*v,freqEnd:260,send:0.1});
    N({dur:0.04,peak:0.2,type:"bandpass",freq:1100*v,q:1.3});
    O({dur:0.07,peak:0.26,type:"sine",freq:170*v,freqEnd:58});
    mechClick(0.024,0.08,3000); mechClick(0.05,0.05,2300);
  },
  heavy:function(){           /* big-bore pistol */
    var v=rand(0.96,1.04);
    N({dur:0.009,peak:0.7,type:"highpass",freq:2800*v});
    N({dur:0.05,peak:0.7,type:"highpass",freq:1150*v,send:0.18});
    N({dur:0.26,peak:0.7,buf:"pink",type:"lowpass",freq:2600*v,freqEnd:130,send:0.25});
    O({dur:0.24,peak:0.52,type:"sine",freq:138*v,freqEnd:38});
    mechClick(0.07,0.12,2500); mechClick(0.12,0.09,1800);
  },
  boom:function(){            /* a shotgun that cycles itself */
    N({dur:0.045,peak:0.62,type:"highpass",freq:1050,send:0.12});
    N({dur:0.28,peak:0.66,buf:"pink",type:"lowpass",freq:2100,freqEnd:120,send:0.22});
    O({dur:0.24,peak:0.5,type:"sine",freq:112,freqEnd:36});
    mechClick(0.08,0.13,2000); mechClick(0.13,0.1,1500);
  },
  zap:function(){             /* taser */
    N({dur:0.03,peak:0.5,type:"highpass",freq:2400});
    for (var i=0;i<9;i++) N({delay:0.02+i*0.045,dur:0.02,peak:0.26*(1-i/12),type:"bandpass",freq:rand(2600,5200),q:2});
    O({dur:0.42,peak:0.12,type:"sawtooth",freq:118,freqEnd:92,filterFreq:1800});
  }
};

/* Each step plays at a fraction of the gun's reload time. */
var reloadSteps={
  rifle:  [[0.12,1700,0.14],[0.5,1100,0.16],[0.56,2300,0.12],[0.78,2600,0.15],[0.84,1800,0.16]],
  pistol: [[0.14,2900,0.12],[0.55,1700,0.14],[0.6,3000,0.09],[0.84,3400,0.14]],
  smg:    [[0.08,2400,0.13],[0.34,1500,0.14],[0.6,2000,0.14],[0.82,3100,0.15],[0.86,2200,0.13]],
  sniper: [[0.1,1500,0.13],[0.42,1000,0.16],[0.62,1900,0.13],[0.82,1400,0.15],[0.92,2300,0.14]],
  lmg:    [[0.05,1800,0.13],[0.16,900,0.16],[0.34,2600,0.08],[0.52,700,0.18],[0.66,3800,0.08],[0.8,1600,0.15],[0.92,2400,0.15]],
  launcher:[[0.15,1200,0.15],[0.55,800,0.14],[0.88,1500,0.16]]
};
export function reloadSound(kind,dur){
  (reloadSteps[kind]||reloadSteps.rifle).forEach(function(s){
    mechClick(s[0]*dur,s[2],s[1]);
    N({delay:s[0]*dur,dur:0.05,peak:s[2]*0.35,type:"bandpass",freq:s[1]*0.45,q:1.3});
  });
}
export function shellSound(){       /* one shell thumbed into the tube */
  mechClick(0.04,0.12,1500); mechClick(0.11,0.09,2700);
  N({delay:0.05,dur:0.06,peak:0.06,type:"bandpass",freq:800,q:1.4});
}

var near=function(d){ return Math.max(0,1-d/40); };
export var nadeSfx={
  pin:function(){ mechClick(0,0.1,4200); mechClick(0.07,0.07,3000);
    N({delay:0.1,dur:0.18,peak:0.07,type:"bandpass",freq:700,freqEnd:2000,q:1.1,attack:0.05}); },
  bounce:function(d){ if (near(d)<=0||!claimVoice("nadebounce",3,60,200)) return;
    O({dur:0.09,peak:0.14*near(d),type:"triangle",freq:rand(1500,2100),freqEnd:900,bus:fxBus});
    N({dur:0.03,peak:0.08*near(d),type:"highpass",freq:3000,bus:fxBus}); },
  he:function(){ N({dur:0.06,peak:0.5,type:"highpass",freq:600,bus:fxBus,send:0.2});
    N({dur:1.1,peak:0.75,type:"lowpass",freq:2200,freqEnd:70,bus:fxBus,send:0.45});
    O({dur:0.9,peak:0.55,type:"sine",freq:74,freqEnd:25,bus:fxBus}); },
  flash:function(){ N({dur:0.03,peak:0.7,type:"highpass",freq:2000,bus:fxBus,send:0.3});
    N({dur:0.25,peak:0.4,type:"lowpass",freq:4000,freqEnd:300,bus:fxBus,send:0.3});
    O({delay:0.02,dur:1.8,peak:0.05,type:"sine",freq:4600,freqEnd:4300,bus:fxBus}); },
  smoke:function(){ mechClick(0,0.1,1200);
    N({dur:1.8,peak:0.2,type:"bandpass",freq:3200,freqEnd:900,q:0.7,bus:fxBus,attack:0.08,send:0.2}); },
  glass:function(){ for (var i=0;i<7;i++)
      O({delay:rand(0,0.09),dur:rand(0.05,0.16),peak:0.07,type:"triangle",freq:rand(2500,6500),bus:fxBus});
    N({delay:0.04,dur:0.8,peak:0.4,buf:"pink",type:"lowpass",freq:400,freqEnd:1600,bus:fxBus,attack:0.12,send:0.2}); },
  crackle:function(d){ if (near(d)<=0||!claimVoice("fire",1,220,300)) return;
    N({dur:0.3,peak:0.1*near(d),buf:"pink",type:"lowpass",freq:700,bus:fxBus,attack:0.05});
    for (var i=0;i<3;i++) N({delay:rand(0,0.22),dur:0.015,peak:0.12*near(d),type:"highpass",freq:rand(2000,5000),bus:fxBus}); },
  decoyShot:function(){ if (claimVoice("decoyshot",2,80,200)) cs2Shot.rifle(); }
};
