/* The song on the title screen. It fades out when a match starts and returns with the menu.
   Two players take turns, so the quiet end of the song runs into its start without a gap. */
import trackUrl from "../assets/audio/restrained-pulse.mp3?url";
import { S } from "../core/state.js";
import { clamp } from "../core/utils";
import { mixerVol } from "./engine.js";

var LEVEL=0.45, INTRO=0.4, OVERLAP=1.6, players=[], now=0, fade=0, previewT=0, waiting=false;

function start(i,from){
  var p=players[i];
  p.currentTime=from;
  waiting=true;
  /* browsers keep quiet until the first click or key press; the next frame after that succeeds */
  p.play().then(function(){ waiting=false; },function(){ waiting=false; });
}
/* Lets the volume mixer be tried in the middle of a match. */
export function previewMenuMusic(){ previewT=4; }
export function menuMusicSeek(t){ players[now].currentTime=t; }
export function menuMusicState(){ return {turn:now,playing:players.some(function(p){ return !p.paused; }),fade:fade,at:players.length?players[now].currentTime:0}; }

export function menuMusicTick(dt){
  if (!players.length) return;
  previewT=Math.max(0,previewT-dt);
  var want=(S.inMenu||previewT>0)&&!document.hidden;
  fade=clamp(fade+(want?dt/1.2:-dt/0.8),0,1);
  var level=S.muted?0:clamp(LEVEL*fade*mixerVol("music")*mixerVol("master"),0,1);
  players.forEach(function(p){ p.volume=level; });
  var p=players[now];
  if (!fade){ players.forEach(function(q){ if (!q.paused) q.pause(); }); return; }
  if (!want||waiting) return;
  if (p.duration&&p.currentTime>p.duration-OVERLAP){ now=1-now; start(now,INTRO); }
  else if (p.paused&&(!navigator.userActivation||navigator.userActivation.hasBeenActive)) start(now,p.currentTime||INTRO);
}
export function initMenuMusic(){
  players=[0,1].map(function(i){ var p=new Audio(); p.preload=i?"none":"auto"; p.src=trackUrl; p.volume=0; return p; });
  /* drawing stops in a hidden tab, so the song has to be stopped from here */
  document.addEventListener("visibilitychange",function(){ if (document.hidden){ fade=0; players.forEach(function(p){ p.pause(); }); } });
}
