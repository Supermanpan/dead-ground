import * as THREE from "three";
import { S } from "../core/state.js";
import { $, clamp, fmtTime, rand } from "../core/utils";
import { camera } from "../render/renderer.js";
import { nadeLabel } from "../combat/grenades.js";
import { WEAPONS } from "../game/state.js";
import { UPGRADES, magSize } from "../game/upgrades.js";
import { showReloadMsg } from "../combat/weapons.js";
import { LEGENDARY } from "../game/meta.js";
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
  if (nades) chips.push('<span class="abchip">G throw \u00b7 Z switch: '+nades+'</span>');
  if (S.G.stats.turretCount>0){
    var tFire=S.turrets.some(function(t){ return t.firingT>0; });
    var tCount=NET.mode==="guest"?S.G.stats.turretCount:S.turrets.length;
    chips.push('<span class="abchip'+(tFire?" firing":"")+'"><b>T</b> Turrets ×'+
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
    chips.push('<span class="abchip'+(S.G.decoyCd>0?" cd":"")+'"><b>X</b> Decoy'+
      (S.G.decoyCd>0?" "+Math.ceil(S.G.decoyCd)+"s":" ready")+'</span>');
  if (S.G.stats.orbitalLv>0)
    chips.push('<span class="abchip'+(S.G.orbitalCd>0?" cd":"")+'"><b>F</b> Orbital'+
      (S.G.orbitalCd>0?" "+Math.ceil(S.G.orbitalCd)+"s":" ready")+'</span>');
  if (S.G.overdriveT>0)
    chips.push('<span class="abchip">Overdrive '+Math.ceil(S.G.overdriveT)+'s</span>');
  chips.push('<span class="abchip" style="border-color:rgba(255,215,94,.7);color:#ffe9a8">◆ '+S.G.coresRun+' cores</span>');
  if (S.G.sprinting) chips.push('<span class="abchip">SPRINT</span>');
  if (S.G.barricadeStock>0) chips.push('<span class="abchip">V · BARRICADE ×'+S.G.barricadeStock+'</span>');
  ab.innerHTML=chips.join("");
}
export function updateWeaponUI(){
  if (!S.G) return;
  var w=WEAPONS[S.G.weapon];
  $("weaponname").textContent=w.name;
  var reserve=S.G.reserve[S.G.weapon]===Infinity?"∞":S.G.reserve[S.G.weapon];
  var ammoEl=$("ammo");
  ammoEl.innerHTML=w.melee?"∞":S.G.ammo[S.G.weapon]+" <small>/ "+reserve+"</small>";
  ammoEl.classList.toggle("low",!w.melee&&S.G.ammo[S.G.weapon]<=Math.ceil(magSize(S.G.weapon)*0.22));
  var slotsEl=$("slots"), html="";
  WEAPONS.forEach(function(wp,i){
    if (!S.G.unlocked[i]) return;
    html+='<div class="slot'+(i===S.G.weapon?" on":"")+'"><span class="k">'+(i+1)+"</span>"+wp.slot+"</div>";
  });
  if (slotsEl._html!==html){ slotsEl.innerHTML=html; slotsEl._html=html; }
  if (S.G.reloadT>0) showReloadMsg("Reloading");
  else if (S.G.ammo[S.G.weapon]===0&&S.G.reserve[S.G.weapon]<=0) showReloadMsg("No ammo");
  else if (S.G.ammo[S.G.weapon]===0) showReloadMsg("Press R");
  else showReloadMsg("");
}
export function updateBuffBar(){
  var bar=$("buffbar"); bar.innerHTML="";
  if (!S.G) return;
  UPGRADES.forEach(function(u){
    var lv=S.G.buffLv[u.id]||0;
    if (!lv) return;
    var chip=document.createElement("span");
    chip.className="buffchip";
    chip.style.borderColor=CAT_COLORS[u.cat];
    chip.style.color=CAT_COLORS[u.cat];
    chip.textContent=u.icon+" "+u.name+(lv>1?" "+lv:"");
    bar.appendChild(chip);
  });
  LEGENDARY.forEach(function(u){
    var lv=S.G.buffLv[u.id]||0; if (!lv) return;
    var chip=document.createElement("span"); chip.className="buffchip";
    chip.style.borderColor="#ffd75e"; chip.style.color="#ffd75e";
    chip.textContent=u.icon+" "+u.name+(lv>1?" "+lv:""); bar.appendChild(chip);
  });
  [["evoPlasma","☀ PLASMA"],["evoBlackIce","◆ BLACK ICE"],["evoNapalmGas","☣ NAPALM GAS"],["evoNetwork","⬡ TECH NETWORK"]]
  .forEach(function(e){
    if (!S.G.stats[e[0]]) return;
    var chip=document.createElement("span"); chip.className="buffchip";
    chip.style.borderColor="#b46bff"; chip.style.color="#e3ccff";
    chip.textContent=e[1]; bar.appendChild(chip);
  });
}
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
