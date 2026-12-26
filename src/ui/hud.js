import { keyName } from "../input/keybinds";
import * as THREE from "three";
import { S } from "../core/state.js";
import { $, clamp, fmtTime, rand } from "../core/utils";
import { camera } from "../render/renderer.js";
import { slotList } from "../modes/slots.js";
import { isPvp } from "../core/state.js";
import { gunRack, rackKey } from "../game/upgrades.js";
import { NADE_NAMES, NADE_KINDS } from "../combat/nades";
import { nadeLabel } from "../combat/grenades.js";
import { WEAPONS } from "../game/state.js";
import { UPGRADES, magSize } from "../game/upgrades.js";
import { showReloadMsg } from "../combat/weapons.js";
import { renderTabScreen } from "./tabScreen.js";
import { NET } from "../net/common.js";

export var CAT_COLORS, dmgNums, dmgCursor, _proj;


/* ============================== HUD / UI ============================== */
export function updateHUD(){
  if (!S.G) return;
  var hpEl=$("h-hp");
  hpEl.textContent=Math.ceil(S.player.hp);
  hpEl.classList.toggle("low",S.player.hp/S.player.maxhp<0.3);
  var fill=$("hpfill");
  fill.style.width=clamp(S.player.hp/S.player.maxhp*100,0,100)+"%";
  fill.style.background=S.player.hp/S.player.maxhp>0.3?"#9be33d":"#ff5147";
  $("h-coins").textContent=S.G.coins;
  $("h-armor").textContent=Math.ceil(S.player.armor);
  $("armorstat").style.opacity=S.player.armor>0?1:0.35;
  $("h-wave").textContent=S.G.wave;
  $("h-kills").textContent=S.G.kills;
  $("h-lvl").textContent=S.G.level;
  $("h-time").textContent=fmtTime(S.G.t);
  $("h-horde").textContent=S.G.zombies.filter(function(z){return !z.dead;}).length;
  $("xpfill").style.width=clamp(S.G.xp/S.G.xpNext*100,0,100)+"%";
  var ab=$("abilitybar"), chips=[];
  var nades=nadeLabel();
  if (nades) chips.push('<span class="abchip"><b>'+keyName("4")+'</b> '+nades+'</span>');
  if (S.G.stats.turretCount>0){
    var tFire=S.turrets.some(function(t){ return t.firingT>0; });
    var tCount=NET.mode==="guest"?S.G.stats.turretCount:S.turrets.length;
    chips.push('<span class="abchip'+(tFire?" firing":"")+'"><b>'+keyName("t")+'</b> Turrets ×'+
      tCount+(S.G.generatorOn?" ⚡":"")+(tFire?" ● FIRING":" ○ scanning")+'</span>');
  }
  if (S.G.stats.droneCount>0){
    var dFire=S.drones.some(function(d){ return d.firingT>0; });
    var dCount=NET.mode==="guest"?S.G.stats.droneCount:S.drones.length;
    chips.push('<span class="abchip'+(dFire?" firing":"")+'">Drones ×'+dCount+
      (dFire?" ● FIRING":" ○ scanning")+'</span>');
  }
  if ((S.G.stats.turretCount>0||S.G.stats.droneCount>0)&&(S.G.companionKills||0)>0)
    chips.push('<span class="abchip">Tech kills '+S.G.companionKills+'</span>');
  if (S.G.stats.medCount>0)
    chips.push('<span class="abchip">Med ×'+
      (NET.mode==="guest"?S.G.stats.medCount:S.medDrones.length)+'</span>');
  if (S.G.stats.decoyLv>0)
    chips.push('<span class="abchip'+(S.G.decoyCd>0?" cd":"")+'"><b>'+keyName("x")+'</b> Decoy'+
      (S.G.decoyCd>0?" "+Math.ceil(S.G.decoyCd)+"s":" ready")+'</span>');
  if (S.G.stats.orbitalLv>0)
    chips.push('<span class="abchip'+(S.G.orbitalCd>0?" cd":"")+'"><b>'+keyName("f")+'</b> Orbital'+
      (S.G.orbitalCd>0?" "+Math.ceil(S.G.orbitalCd)+"s":" ready")+'</span>');
  if (S.G.overdriveT>0)
    chips.push('<span class="abchip">Overdrive '+Math.ceil(S.G.overdriveT)+'s</span>');
  chips.push('<span class="abchip" style="border-color:rgba(255,215,94,.7);color:#ffe9a8">◆ '+S.G.coresRun+' cores</span>');
  if (S.G.sprinting) chips.push('<span class="abchip">SPRINT</span>');
  if (S.G.barricadeStock>0) chips.push('<span class="abchip">'+keyName("v")+' · BARRICADE ×'+S.G.barricadeStock+'</span>');
  ab.innerHTML=chips.join("");
}
export function updateWeaponUI(){
  if (!S.G) return;
  var w=WEAPONS[S.G.weapon];
  $("weaponname").textContent=w.nade?NADE_NAMES[S.G.nadeSel]:w.name;
  var reserve=S.G.reserve[S.G.weapon]===Infinity?"∞":S.G.reserve[S.G.weapon];
  var ammoEl=$("ammo");
  ammoEl.innerHTML=w.nade?"×"+S.G.nades[S.G.nadeSel]:w.melee?"∞":S.G.ammo[S.G.weapon]+" <small>/ "+reserve+"</small>";
  ammoEl.classList.toggle("low",!w.melee&&S.G.ammo[S.G.weapon]<=Math.ceil(magSize(S.G.weapon)*0.22));
  var slotsEl=$("slots"), html="";
  if (isPvp()) slotList().forEach(function(s){
    html+='<div class="slot'+(s[2]?" on":"")+'"><span class="k">'+s[0]+"</span>"+s[1]+"</div>";
  });
  else {
    var rack=gunRack();
    var nades=NADE_KINDS.reduce(function(t,k){ return t+S.G.nades[k]; },0), line=function(on,key,text){
      return '<div class="slot'+(on?" on":"")+'"><span class="k">'+key+"</span>"+text+"</div>"; };
    var four=line(w.nade,keyName("4"),nades?NADE_NAMES[S.G.nadeSel]+" ×"+nades:"—");
    rack.forEach(function(i,n){          /* keys reach nine; the wheel reaches the rest */
      if (n===3) html+=four;
      if (rackKey(n)||i===S.G.weapon) html+=line(i===S.G.weapon,rackKey(n)?keyName(String(rackKey(n))):"↕",WEAPONS[i].name);
    });
    if (rack.length<4) html+=four;
    if (rack.length>8) html+='<div class="slot"><span class="k">↕</span>+'+(rack.length-8)+" on the wheel</div>";
  }
  if (slotsEl._html!==html){ slotsEl.innerHTML=html; slotsEl._html=html; }
  if (S.G.reloadT>0) showReloadMsg("Reloading");
  else if (S.G.ammo[S.G.weapon]===0&&S.G.reserve[S.G.weapon]<=0) showReloadMsg("No ammo");
  else if (S.G.ammo[S.G.weapon]===0) showReloadMsg("Press "+keyName("r"));
  else showReloadMsg("");
}
/* The skills you have picked are listed on the Tab screen. */
export function updateBuffBar(){ renderTabScreen(); }
export function showHitmarker(kind){
  var h=$("hitmark");
  h.className=kind||"";
  h.style.opacity=1;
  S.hitmarkT=0.16;
}
export function showKillPop(txt){
  if (!txt) return;
  var k=$("killpop");
  k.textContent=txt;
  k.style.opacity=1;
  S.killpopT=1.5;
}
export function spawnDmgNumber(pt,text,opts){
  opts=opts||{};
  var d=dmgNums[dmgCursor]; dmgCursor=(dmgCursor+1)%dmgNums.length;
  d.x=pt.x+rand(-0.2,0.2); d.y=pt.y+0.25; d.z=pt.z; d.t=0;
  d.el.textContent=text;
  d.el.style.color=opts.head?"#ffd75e":opts.crit?"#ff9a3d":opts.frost?"#8fe6ff":
    opts.voidDmg?"#cf9aff":opts.storm?"#bfe6ff":opts.companion?"#7df0dd":"#ffffff";
  d.el.style.fontSize=(opts.head||opts.crit)?"22px":opts.companion?"17px":"16px";
  d.el.style.display="block";
}
export function updateDmgNumbers(dt){
  dmgNums.forEach(function(d){
    if (d.el.style.display==="none") return;
    d.t+=dt; d.y+=dt*1.15;
    if (d.t>=d.life){ d.el.style.display="none"; return; }
    _proj.set(d.x,d.y,d.z).project(camera);
    if (_proj.z>1||_proj.z<-1){ d.el.style.display="none"; return; }
    d.el.style.left=((_proj.x*0.5+0.5)*window.innerWidth)+"px";
    d.el.style.top=((-_proj.y*0.5+0.5)*window.innerHeight)+"px";
    d.el.style.opacity=1-d.t/d.life;
  });
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initUiHud() {
CAT_COLORS = {fire:"#ff7a2e",storm:"#ffe14d",frost:"#57d7ff",acid:"#8ee63a",
  void:"#b46bff",weapon:"#ffb04e",survival:"#ff5147",tech:"#37e0c8"};
S.hitmarkT = 0; S.killpopT = 0;
/* floating damage numbers */
dmgNums = [];
(function(){
  for (var i=0;i<26;i++){
    var el=document.createElement("div");
    el.className="dmgnum"; el.style.display="none";
    $("wrap").appendChild(el);
    dmgNums.push({el:el,x:0,y:0,z:0,t:0,life:0.75});
  }
})();
dmgCursor = 0;
_proj = new THREE.Vector3();
}
