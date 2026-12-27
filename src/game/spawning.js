import { difficulty } from "./difficulty";
import * as THREE from "three";
import { S } from "../core/state.js";
import { $, choice, rand } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { groundHeightAt, zoneOf } from "../world/zones.js";
import { buildZombieMesh } from "../entities/zombies.js";
import { WEAPONS } from "./state.js";
import { aliveCap, batchSize, waveSize } from "./waves";
import { waveBonus } from "./economy";
import { addCoins, bankCoins } from "./coins.js";
import { isTouch } from "../input/input.js";
import { collideCircle } from "./collision.js";
import { showKillPop, updateHUD } from "../ui/hud.js";
import { spawnBoss, startObjective, feedItem } from "./meta.js";
import { NET, netAllPlayerPositions, netPlayerCount, netRewardGuests } from "../net/common.js";
import { netOnNewWave } from "../net/session.js";
import { PLACE } from "../world/place.js";
import { wallBetween } from "../world/shotWorld.js";

export var SPAWN_POINTS, spI;

export function squadScale(){
  return NET.mode==="host"?1+0.5*(netPlayerCount()-1):1;
}
export function hordeCap(){
  return Math.min(150,aliveCap(S.G?S.G.wave:1,squadScale(),isTouch?52:100));
}
export function farGates(n){
  var pz=zoneOf(S.player.pos.x,S.player.pos.z,S.player.pos.y);
  var pts=[];
  var ppl=netAllPlayerPositions();
  SPAWN_POINTS.forEach(function(p){
    var d=1e9;
    ppl.forEach(function(pp){
      d=Math.min(d,Math.hypot(p[0]-pp.x,p[1]-pp.z));
    });
    var sameZone=zoneOf(p[0],p[1],p[2]||0)===pz||
      (pz==="Garage Rooftop"&&zoneOf(p[0],p[1],p[2]||0)==="Parking Garage");
    if (d>23||(sameZone&&d>13)){
      pts.push(p);
      if (sameZone){ pts.push(p); pts.push(p); } /* weight the player's zone */
    }
  });
  /* where there is somewhere else to come from, nobody appears in plain sight */
  if (PLACE.nav){
    var hidden=pts.filter(function(p){ return ppl.every(function(pp){ return Math.hypot(p[0]-pp.x,p[1]-pp.z)>50||wallBetween(p[0],(p[2]||0)+1.5,p[1],pp.x,(pp.y||0)+1.6,pp.z); }); });
    if (hidden.length>=n) pts=hidden;
  }
  if (!pts.length) pts=SPAWN_POINTS.slice();
  var out=[], seen={};
  for (var i=0;i<n*4&&out.length<n&&pts.length;i++){
    var p=pts.splice(Math.floor(Math.random()*pts.length),1)[0];
    var key=p[0]+","+p[1];
    if (seen[key]) continue;
    seen[key]=1; out.push(p);
  }
  return out.length?out:[choice(SPAWN_POINTS)];
}
export function spawnCluster(count,gates){
  for (var i=0;i<count;i++){
    var g=gates[i%gates.length];
    spawnZombie(null,g);
  }
}
export function spawnZombie(forceType,gate){
  var p=gate||choice(farGates(1));
  var w=S.G?S.G.wave:1;
  var type=forceType||"walker";
  if (!forceType){
    var roll=Math.random(), acc=0;
    var table=[
      ["runner",  w>=3?Math.min(0.3,0.08+w*0.02):0],
      ["crawler", w>=2?Math.min(0.16,0.08+w*0.008):0],
      ["screamer",w>=3?0.035:0],
      ["spitter", w>=4?Math.min(0.075,0.02+w*0.005):0],
      ["exploder",w>=5?Math.min(0.065,0.02+w*0.004):0],
      ["leaper",  w>=6?Math.min(0.06,0.015+w*0.004):0],
      ["bloater", w>=7?0.035:0],
      ["armored", w>=8?Math.min(0.055,0.015+w*0.0035):0],
      ["stalker", w>=9?Math.min(0.06,0.015+w*0.004):0],
      ["brute",   w>=4?0.038:0]
    ];
    for (var ti=0;ti<table.length;ti++){
      acc+=table[ti][1];
      if (roll<acc){ type=table[ti][0]; break; }
    }
  }
  var hpMul=1+(w-1)*0.30+(S.G?S.G.t:0)/300;
  if (NET.mode==="host") hpMul*=1+0.45*(netPlayerCount()-1);
  var diff=difficulty(S.difficulty);
  hpMul*=diff.hp;
  var m=buildZombieMesh(type);
  var z={
    netId:++NET.zombieSeq,
    type:type, mesh:m,
    pos:new THREE.Vector3(p[0]+rand(-3.4,3.4),p[2]||0,p[1]+rand(-3.4,3.4)),
    hp:0,maxhp:0,speed:0,dmg:0,xp:1,radius:0.42,
    animT:rand(0,9),seed:rand(0,9),headTilt:rand(-0.3,0.3),
    atkT:rand(0.2,0.7),attackAnim:0,flashT:0,currentSpeed:0,
    burnStacks:0,burnT:0,burnDps:0,chillStacks:0,chillT:0,frozenT:0,
    acidStacks:0,acidT:0,acidDps:0,stunT:0,buffT:0,
    spitT:rand(1.2,2.6),fuseT:0,beepT:0,leapT:rand(1.5,3),leapState:"",
    leapVx:0,leapVz:0,leapVy:0,screamT:rand(2,4),screamAnim:0,navPass:0,
    dead:false,deathT:0,deathDir:1,groanT:rand(2,9),stuckT:0,sideSign:Math.random()<0.5?-1:1
  };
  var sp=Math.min(w,14);
  if (type==="walker"){ z.hp=z.maxhp=46*hpMul; z.speed=rand(1.7,2.3)+sp*0.05; z.dmg=10; z.xp=2; }
  if (type==="runner"){ z.hp=z.maxhp=30*hpMul; z.speed=rand(3.8,4.5)+sp*0.07; z.dmg=8; z.xp=3; z.radius=0.38; }
  if (type==="brute"){ z.hp=z.maxhp=430*hpMul; z.speed=1.32+w*0.03; z.dmg=30; z.xp=12; z.radius=0.62; }
  if (type==="spitter"){ z.hp=z.maxhp=72*hpMul; z.speed=2.05+sp*0.04; z.dmg=10; z.xp=6; z.radius=0.46; }
  if (type==="exploder"){ z.hp=z.maxhp=40*hpMul; z.speed=3.35+sp*0.06; z.dmg=8; z.xp=5; z.radius=0.4; }
  if (type==="leaper"){ z.hp=z.maxhp=58*hpMul; z.speed=3.05+sp*0.05; z.dmg=14; z.xp=6; z.radius=0.38; }
  if (type==="screamer"){ z.hp=z.maxhp=88*hpMul; z.speed=2.5+sp*0.04; z.dmg=10; z.xp=9; }
  if (type==="armored"){ z.hp=z.maxhp=310*hpMul; z.speed=1.55+sp*0.03; z.dmg=24; z.xp=11; z.radius=0.56; }
  if (type==="stalker"){ z.hp=z.maxhp=44*hpMul; z.speed=4.65+sp*0.06; z.dmg=13; z.xp=8; z.radius=0.36; }
  if (type==="crawler"){ z.hp=z.maxhp=22*hpMul; z.speed=rand(2.4,3.0)+sp*0.05; z.dmg=6; z.xp=2; z.radius=0.3; }
  if (type==="bloater"){ z.hp=z.maxhp=240*hpMul; z.speed=1.25+sp*0.03; z.dmg=22; z.xp=12; z.radius=0.66; }
  z.speed*=diff.speed; z.dmg*=diff.damage;
  if (punished()){ z.hp=z.maxhp*=HARD.hp; z.speed*=HARD.speed; z.dmg*=HARD.damage; }
  if (PLACE.nav){ var spot=PLACE.nav.put(z.pos.x,z.pos.y,z.pos.z); if (spot) z.pos.set(spot[0],spot[2],spot[1]); }
  z.pos.y=groundHeightAt(z.pos.x,z.pos.z,z.pos.y+0.1);
  collideCircle(z.pos,z.radius,z.pos.y);
  m.group.position.copy(z.pos);
  if (S.G) S.G.zombies.push(z);
  return z;
}
/* The price of a failed objective: the wave after it. */
export var HARD={count:1.4,hp:1.25,speed:1.1,damage:1.2,elites:2};
export function punished(){ return !!S.G&&S.G.hardWave===S.G.wave; }
export function nextWave(first){
  S.G.wave++; S.G.waveT=0;
  if (NET.mode==="host"&&!first) netOnNewWave(S.G.wave);
  var b=$("wavebanner");
  var hard=punished();
  b.innerHTML="Wave "+S.G.wave+(hard?" · Punishment":"")+"<small>"+(hard?"You failed the objective. More of them, faster and tougher":waveFlavor(S.G.wave))+"</small>";
  if (hard){ feedItem("Punishment wave: +"+Math.round(HARD.count*100-100)+"% zombies, faster and tougher","boss"); sfx.scream(); }
  b.style.opacity=1;
  setTimeout(function(){ b.style.opacity=0; },2300);
  if (!first){
    sfx.horn();
    S.G.coresRun+=2+S.G.wave;
    WEAPONS.forEach(function(w,i){
      if (S.G.unlocked[i]&&S.G.reserve[i]!==Infinity)
        S.G.reserve[i]+=Math.round(w.reserve*0.45);
    });
    var bonus=waveBonus(S.G.wave-1);
    bankCoins();
    addCoins(bonus);
    if (NET.mode==="host") netRewardGuests({coins:bonus,bank:true});
    showKillPop("Wave bonus ● "+bonus+" · ammo resupplied");
  }
  /* a few to open with; the rest trickle in (updateZombies) */
  S.G.waveSize=Math.max(1,Math.round(waveSize(S.G.wave,squadScale())*difficulty(S.difficulty).count*(hard?HARD.count:1)));
  S.G.toSpawn=S.G.waveSize;
  S.G.spawnT=first?2.5:1.5; S.G.clearT=0; S.G.surged=false;
  var opening=Math.min(S.G.toSpawn,first?6:2+batchSize(S.G.wave));
  spawnCluster(opening,farGates(3)); S.G.toSpawn-=opening;
  if (hard) for (var hi=0;hi<HARD.elites;hi++) spawnZombie(S.G.wave>=6?"armored":"brute");
  if (S.G.wave%5===0) spawnBoss();
  else if (S.G.wave>=2) startObjective();
  var intro={2:["crawler",3],3:["screamer",1],4:["spitter",2],5:["exploder",2],6:["leaper",2],
    7:["bloater",1],8:["armored",2],9:["stalker",2]}[S.G.wave];
  if (intro){
    for (var si=0;si<intro[1];si++) spawnZombie(intro[0]);
    S.G.toSpawn=Math.max(0,S.G.toSpawn-intro[1]);
    showKillPop("New threat: "+(intro[0]==="crawler"?"baby crawlers":intro[0]+"s"));
  }
  updateHUD();
}
export function waveFlavor(w){
  var intro={1:"They are coming",2:"Something small is crawling",3:"A screamer — cover your ears",
    4:"Spitters — acid at range",5:"Exploders — shoot them early",6:"Leapers — watch them crouch",
    7:"Bloaters — they are carrying young",8:"Armored — flank or headshot",9:"Stalkers in the dark"};
  if (w%5!==0&&intro[w]) return intro[w];
  if (w%5===0) return "BOSS INCOMING";
  return choice(["The swarm is coming","They smell you","No mercy","Keep moving",
    "Check your corners","The ground shakes","More of them","Stand and deliver"]);
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initGameSpawning() {

/* ============================== spawning / waves ============================== */
SPAWN_POINTS = [];
for (spI = -36;spI<=36;spI+=12){
  SPAWN_POINTS.push([spI,-40.5],[spI,40.5],[-40.5,spI],[40.5,spI]);
}
/* zone gates: warehouse, garage (incl. rooftop deck), subway, alley, corners */
[[-20,-78],[20,-78],[0,-57],[-22,-60],[22,-60],
 [80,-18],[80,18],[58,0],[80,0,4.2],[62,-20,4.2],
 [-18,78],[18,78],[0,58],[-20,60],[14,72],
 [-80,0],[-60,-3],[-60,3],[-76,-3],
 [64,-64],[-64,-64],[64,64],[-64,64],[38,-64],[-38,64],[64,-38],[-64,38]
].forEach(function(p){ SPAWN_POINTS.push(p); });
}
