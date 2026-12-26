import { closeShop } from "../ui/shop.js";
import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { sparkPS, spawnParticles } from "../render/particles.js";
import { UPGRADES } from "./upgrades.js";
import { exitLock, hideLockHint, requestLock } from "../input/input.js";
import { syncCompanions } from "../entities/companions.js";
import { updateBuffBar, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { LEGENDARY, checkEvolutions, feedItem } from "./meta.js";
import { NET, netSend, netSendStats } from "../net/common.js";

/* Share of the original XP that every source now awards. */
export const XP_RATE = 0.25;

export var draftBanishMode;


/* ============================== leveling ============================== */
export function gainXP(v){
  if (!S.G||S.G.over||NET.mode==="guest") return;      /* a squad levels together: the host counts for everyone */
  var mul=S.G.stats.xpMul||1;
  if (NET.mode==="host") Object.keys(NET.players).forEach(function(id){ var st=NET.players[id].stats; if (st) mul=Math.max(mul,st.xpMul||1); });
  S.G.xp+=v*XP_RATE*mul;
  while (S.G.xp>=S.G.xpNext){
    S.G.xp-=S.G.xpNext; S.G.level++; S.G.pendingLevels++;
    S.G.xpNext=Math.round(6+S.G.level*4.6);
  }
  updateHUD();
  if (S.G.pendingLevels>0&&!S.leveling) showLevelUp();
}
/* Guests: the squad's level as the host counts it. */
export function squadLevel(level,xp,next){
  if (!S.G||S.G.over) return;
  S.G.xp=xp; S.G.xpNext=next;
  if (level<=S.G.level) return;
  S.G.pendingLevels+=level-S.G.level; S.G.level=level;
  if (!S.leveling) showLevelUp();
}
export function upgradeRarity(u){
  if (u.rarity) return u.rarity;
  if (u.cat==="tech"&&!(S.G.buffLv[u.id]>0)) return "epic";
  if (u.elemental&&!(S.G.buffLv[u.id]>0)) return "rare";
  if (u.cat==="tech") return "rare";
  return "common";
}
export function showLevelUp(){
  closeShop(false);
  S.leveling=true;
  $("levelup").classList.toggle("coop",NET.mode!=="solo");
  sfx.level();
  hideLockHint();
  exitLock(true);
  draftBanishMode=false;
  var legendary=S.G.legendaryDraft;
  document.querySelector("#levelup .kicker").textContent=
    legendary?"Boss Slain — Legendary Reward":"Upgrade Available";
  $("newlvl").textContent=legendary?"★":S.G.level;
  var pool=(legendary?LEGENDARY:UPGRADES).filter(function(u){
    if ((S.G.buffLv[u.id]||0)>=u.max) return false;
    if (u.req&&!(S.G.buffLv[u.req]>0)) return false;
    if (u.weaponIdx!==undefined&&S.G.unlocked[u.weaponIdx]) return false;
    if (S.G.banished[u.id]) return false;
    return true;
  });
  var elemental=pool.filter(function(u){ return u.elemental; });
  var tech=pool.filter(function(u){ return u.cat==="tech"; });
  var other=pool.filter(function(u){ return !u.elemental&&u.cat!=="tech"; });
  function drawFrom(arr){
    if (!arr.length) return null;
    /* unlock cards (first turret/drone/decoy/orbital/med) draw heavier */
    var weights=arr.map(function(u){
      var unlock=(u.id==="turret"||u.id==="drone"||u.id==="decoy"||
        u.id==="orbital"||u.id==="meddrone")&&!(S.G.buffLv[u.id]>0);
      return unlock?3.2:1;
    });
    var total=weights.reduce(function(a,b){ return a+b; },0);
    var roll=Math.random()*total, idx=0;
    while (idx<arr.length-1&&roll>weights[idx]){ roll-=weights[idx]; idx++; }
    return arr.splice(idx,1)[0];
  }
  var picks=[];
  if (legendary){
    var lp=pool.slice();
    while (picks.length<3&&lp.length) picks.push(lp.splice(Math.floor(Math.random()*lp.length),1)[0]);
  } else {
    var e1=drawFrom(elemental); if (e1) picks.push(e1);
    var t1=drawFrom(tech); if (t1) picks.push(t1);
    var roll3=Math.random();
    var third=roll3<0.34?drawFrom(elemental):(roll3<0.6?drawFrom(tech):drawFrom(other));
    if (!third) third=drawFrom(other)||drawFrom(elemental)||drawFrom(tech);
    if (third) picks.push(third);
    while (picks.length<3){
      var extra=drawFrom(tech)||drawFrom(other)||drawFrom(elemental);
      if (!extra) break;
      picks.push(extra);
    }
  }
  picks.sort(function(){ return Math.random()-0.5; });
  var cards=$("cards"); cards.innerHTML="";
  var picked=null;
  var confirm=document.createElement("button"); confirm.id="confirmup"; confirm.type="button";
  confirm.className="big"; confirm.disabled=true; confirm.textContent="Pick a card";
  confirm.addEventListener("click",function(){ if (picked) applyUpgrade(picked); });
  var catNames={fire:"Fire",storm:"Storm",frost:"Frost",acid:"Acid",void:"Void",
    weapon:"Weapon",survival:"Survival",tech:"Tech"};
  picks.forEach(function(u){
    var rar=legendary?"legendary":upgradeRarity(u);
    var btn=document.createElement("button");
    btn.className="card "+u.cat+" "+rar;
    btn.innerHTML='<span class="ic">'+u.icon+'</span>'+
      '<span class="cat">'+catNames[u.cat]+'</span>'+
      '<span class="rar" style="color:'+({common:"#9fb08c",rare:"#57d7ff",epic:"#cf9aff",legendary:"#ffd75e"}[rar])+'">'+rar+'</span>'+
      '<span class="nm">'+u.name+'</span>'+
      '<span class="ds">'+u.desc+'</span>'+
      '<span class="lv">Level '+((S.G.buffLv[u.id]||0)+1)+(u.max<90?" / "+u.max:"")+'</span>';
    btn.addEventListener("click",function(){
      if (draftBanishMode&&!legendary){
        draftBanishMode=false; S.G.banishes--; S.G.banished[u.id]=true;
        feedItem("Banished: "+u.name); showLevelUp(); return;
      }
      picked=u;
      cards.querySelectorAll(".card").forEach(function(c){ c.classList.toggle("picked",c===btn); });
      confirm.disabled=false; confirm.textContent="Confirm "+u.name;
    });
    cards.appendChild(btn);
  });
  var tools=$("drafttools"); tools.innerHTML="";
  if (!legendary){
    var rb=document.createElement("button"); rb.className="ghost lockbtn"; rb.type="button";
    rb.textContent="⟳ Reroll ("+S.G.rerolls+")";
    rb.disabled=S.G.rerolls<=0; rb.style.opacity=S.G.rerolls>0?1:0.45;
    rb.addEventListener("click",function(){ if(S.G.rerolls>0){ S.G.rerolls--; showLevelUp(); } });
    var bb=document.createElement("button"); bb.className="ghost lockbtn"; bb.type="button";
    bb.textContent="✕ Banish a card ("+S.G.banishes+")";
    bb.disabled=S.G.banishes<=0; bb.style.opacity=S.G.banishes>0?1:0.45;
    bb.addEventListener("click",function(){
      draftBanishMode=true; bb.textContent="Click a card to banish it…";
    });
    tools.appendChild(rb); tools.appendChild(bb);
  }
  tools.appendChild(confirm);
  $("levelup").classList.remove("hidden");
}
export function applyUpgrade(u){
  S.G.buffLv[u.id]=(S.G.buffLv[u.id]||0)+1;
  u.apply(S.G.stats);
  syncCompanions();
  checkEvolutions();
  if (S.G.legendaryDraft){
    S.G.legendaryDraft=false;
    feedItem("Legendary: "+u.name,"boss");
  } else S.G.pendingLevels--;
  spawnParticles(sparkPS,S.player.pos.x,1.4,S.player.pos.z,30,0xffd75e,3,0.7,-1);
  updateHUD(); updateWeaponUI(); updateBuffBar();
  if (S.G.pendingLevels>0) showLevelUp();
  else if (S.G.pendingLegendary){
    S.G.pendingLegendary=false; S.G.legendaryDraft=true; showLevelUp();
  } else{
    S.leveling=false;
    $("levelup").classList.add("hidden");
    if (NET.mode==="guest"){ netSendStats(); netSend({t:"picked"}); }
    requestLock();
  }
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initGameLeveling() {
draftBanishMode = false;
}
