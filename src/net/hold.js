/* Zombie Survival with friends: while anybody picks a skill, the whole game stands still. */
import { S, isPvp } from "../core/state.js";
import { $ } from "../core/utils";
import { NET } from "./common.js";

export var HOLD_SECONDS=45;      /* somebody who walked away does not freeze the others for ever */
var since=0, gaveUp=false, shown=null;
/* names: who the squad is waiting for, or null. */
export function setHold(names){
  NET.hold=names&&names.length?names:null;
  var text=NET.hold&&!S.leveling?"Waiting for "+NET.hold.join(" and ")+" to pick a skill":"";
  if (text===shown) return;
  shown=text;
  $("holdnote").textContent=text; $("holdnote").classList.toggle("hidden",!text);
}
/* Host, every frame. */
export function holdTick(){
  if (NET.mode!=="host") return;
  if (isPvp()||!S.G||S.G.over||S.inMenu){ setHold(null); return; }
  var picking=Object.keys(NET.players).filter(function(id){
    var pl=NET.players[id];
    return id===NET.myId?S.leveling:pl.leveling&&!pl.away; });
  if (!picking.length){ since=0; gaveUp=false; setHold(null); return; }
  if (!since) since=S.perfNow;
  if (S.perfNow-since>HOLD_SECONDS) gaveUp=true;
  setHold(gaveUp?null:picking.map(function(id){ return id===NET.myId?NET.myName||"the host":NET.players[id].name; }));
}
/* Is the fight standing still? The one who picks stops at once, without waiting to hear from the host. */
export function onHold(){ return NET.mode!=="solo"&&!isPvp()&&!!(NET.hold||(S.leveling&&NET.mode==="guest")); }
