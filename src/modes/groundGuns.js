/* Dropping guns and picking them up in Zombie Survival. Bomb Defusal keeps its own list with the round, and Free For All
   has no use for it: every gun is free there.
   Everybody knows their own guns, so they ask for what they have room for; the host makes sure only one of them gets it. */
import { S, isPvp } from "../core/state.js";
import { $ } from "../core/utils";
import { WEAPONS } from "../game/state.js";
import { gunRack, magSize, rackKey } from "../game/upgrades.js";
import { sfx } from "../audio/gunSounds.js";
import { keys, playActive } from "../input/input.js";
import { keyName } from "../input/keybinds";
import { groundHeightAt } from "../world/zones.js";
import { restGun } from "../combat/restGun.js";
import { showKillPop, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { NET, netBroadcast, netSend, netSendStats, netSendTo } from "../net/common.js";
import { drawDrops, fairSpot, tossSpot } from "./drops.js";
import { dfDropHeld, isDefuse } from "./defuse.js";
import { me, position } from "./ffa.js";
import { KNIFE, NADE, PISTOL } from "./loadout";

var list=[], nextId=0, stay={}, asked=0, sendT=0, useHeld=false;
var MOST=30;
var authority=function(){ return NET.mode!=="guest"; };
var near=function(p,o,r){ return !!p&&Math.hypot(p.x-o.x,p.z-o.z)<r&&Math.abs((p.y||0)-o.y)<1.8; };
var rounds=function(n){ return typeof n==="number"&&isFinite(n)?Math.max(0,Math.min(999,Math.floor(n))):null; };

export function groundReset(){
  list=[]; stay={}; asked=0; useHeld=false; drawDrops([]); $("gun-prompt").classList.add("hidden");
}
var isGun=function(i){ return i!==KNIFE&&i!==NADE&&!!WEAPONS[i]&&!WEAPONS[i].gear; };
/* The key: let go of the gun in hand. */
export function dropHeld(){
  if (!playActive()||NET.dead||NET.downed) return;
  var i=S.G.weapon;
  if (isPvp()&&!isDefuse()) return;
  if (!isGun(i)){ showKillPop("You can only drop guns"); return; }
  if (isDefuse()){ dfDropHeld(); return; }
  if (gunRack().length<2){ showKillPop("That is your only gun"); return; }       /* there is no knife to fall back on here */
  letGo(i,tossSpot());
  sfx.swap(); netSendStats(); updateHUD(); updateWeaponUI();
}
function letGo(i,at){
  var G=S.G, msg={t:"gunDrop",gun:i,x:at.x,z:at.z,mag:G.ammo[i],spare:rounds(G.reserve[i])};
  G.unlocked[i]=false; G.ammo[i]=0; if (G.reserve[i]!==Infinity) G.reserve[i]=0;
  hold(G.unlocked[G.prevWeapon]&&G.prevWeapon!==NADE?G.prevWeapon:gunRack()[0]);
  if (authority()) put(me(),msg); else netSend(msg);
}
function hold(i){
  var G=S.G;
  G.prevWeapon=G.unlocked[G.weapon]?G.weapon:i; G.weapon=i;
  G.switchT=0.34; G.reloadT=0; G.ads=0; G.zoom=0; restGun();
}
/* ---- host ---- */
function put(id,m){
  var at=position(id), gun=m.gun|0;
  if (!at||!isGun(gun)) return;
  var spot=fairSpot(at,m.x,m.z), y=at.y||0;
  list.push({id:++nextId,gun:gun,x:spot.x,y:groundHeightAt(spot.x,spot.z,y),z:spot.z,o:[at.x,y+1.1,at.z],from:id,mag:rounds(m.mag),spare:rounds(m.spare),t:S.perfNow});
  if (list.length>MOST) list.shift();
  tell();
}
function tell(){ sendT=2; if (NET.mode==="host") netBroadcast({t:"guns",list:list}); }
function take(id,which){
  var o=list.filter(function(x){ return x.id===which; })[0];
  if (!o||!near(position(id),o,2.8)) return;
  list=list.filter(function(x){ return x!==o; });
  var msg={t:"gunGot",gun:o.gun,mag:o.mag,spare:o.spare};
  if (id===me()) got(msg); else netSendTo(id,msg);
  tell();
}
export function groundHostMessage(id,m){
  if (!S.G||S.G.over||isPvp()) return;
  var pl=NET.players[id]; if (!pl||pl.dead) return;
  if (m.t==="gunDrop") put(id,m); else take(id,m.id|0);
}
/* ---- everyone ---- */
export function groundGuestMessage(m){
  if (!S.G||isPvp()) return;
  if (m.t==="guns") list=(Array.isArray(m.list)?m.list:[]).filter(function(o){ return o&&WEAPONS[o.gun]; });
  else got(m);
}
function got(m){
  var G=S.G, i=m.gun;
  if (!WEAPONS[i]) return;
  if (NET.dead||G.unlocked[i]){ letBack(m); return; }     /* too late to use it: leave it for somebody else */
  var full=magSize(i);
  G.unlocked[i]=true;
  if (G.reserve[i]!==Infinity) G.reserve[i]=typeof m.spare==="number"?m.spare:WEAPONS[i].reserve;
  G.ammo[i]=typeof m.mag==="number"?Math.min(full,m.mag):full;
  if (G.weapon===PISTOL) hold(i);
  var key=rackKey(gunRack().indexOf(i));
  showKillPop("Picked up "+WEAPONS[i].name+(key?" — press "+keyName(String(key)):""));
  sfx.pickup(); netSendStats(); updateHUD(); updateWeaponUI();
}
function letBack(m){
  var msg={t:"gunDrop",gun:m.gun,x:S.player.pos.x,z:S.player.pos.z,mag:m.mag,spare:m.spare};
  if (authority()) put(me(),msg); else netSend(msg);
}
export function groundTick(dt){
  if (isPvp()) return;
  sendT-=dt; if (authority()&&sendT<=0&&list.length) tell();          /* for whoever joined since */
  drawDrops(list);
  var p=S.player.pos, free=playActive()&&!NET.dead&&!NET.downed, offer=null, here={};
  list.forEach(function(o){
    here[o.id]=1;
    /* what you dropped yourself is yours again once you have stepped away from it, or with the use key */
    if (o.from===me()&&!stay[o.id]) stay[o.id]={t:S.perfNow,away:false};
    var s=stay[o.id]; if (s&&!near(p,o,1.8)) s.away=true;
    if (!free||S.G.unlocked[o.gun]||!near(p,o,1.9)) return;
    var walk=!s||(s.away&&S.perfNow-s.t>1);
    if (walk&&near(p,o,1.3)) ask(o); else if (!walk&&!offer) offer=o;
  });
  Object.keys(stay).forEach(function(id){ if (!here[id]) delete stay[id]; });
  if (offer&&keys.e&&!useHeld) ask(offer);
  useHeld=!!keys.e;
  var box=$("gun-prompt"), text="";
  if (offer) text="Press "+keyName("e")+" to pick up "+WEAPONS[offer.gun].name;
  if (box.textContent!==text) box.textContent=text;
  box.classList.toggle("hidden",!text);
}
function ask(o){
  if (S.perfNow-asked<0.5) return;
  asked=S.perfNow;
  if (authority()) take(me(),o.id); else netSend({t:"gunTake",id:o.id});
}
export var groundList=function(){ return list; };
