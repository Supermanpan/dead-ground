import { ATTACHMENTS, add, fits, has } from "../game/attachments";
/* In-run coin shop (press B). */
import { isPvp } from "../core/state.js";
import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { sfx } from "../audio/gunSounds.js";
import { NADE_KINDS, NADE_NAMES, canCarry } from "../combat/nades";
import { GUN_MAX_LEVEL, GUN_PRICES, NADE_DESC, NADE_PRICES, SCOPE_PRICE, SHOP_ITEMS, gunUpgradePrice, priceOf } from "../game/economy";
import { WEAPONS } from "../game/state.js";
import { UPGRADES, refillMags, unlockWeapon } from "../game/upgrades.js";
import { checkEvolutions } from "../game/meta.js";
import { syncCompanions } from "../entities/companions.js";
import { switchWeapon } from "../combat/weapons.js";
import { exitLock, playActive, requestLock, showPause } from "../input/input.js";
import { NET, netSendStats } from "../net/common.js";
import { showKillPop, updateBuffBar, updateHUD, updateWeaponUI } from "./hud.js";

function upgradeById(id){ return UPGRADES.find(function(u){ return u.id===id; }); }

/* Everything on sale right now, with its price and whether it is still available. */
export function shopOffers(){
  var G=S.G, out=[];
  WEAPONS.forEach(function(w,i){
    if (!G.unlocked[i]&&!w.gear&&!w.match){
      out.push({id:"gun:"+w.id,cat:"Guns",name:w.name,desc:w.slot+". Slot "+(i+1)+".",
        price:GUN_PRICES[w.id],sold:false,apply:function(){ unlockWeapon(i); G.switchT=0; switchWeapon(i); }});
    }
  });
  WEAPONS.forEach(function(w,i){
    if (!G.unlocked[i]) return;
    var lv=G.stats["gun"+i]||0;
    out.push({id:"up:"+w.id,cat:"Gun upgrades",name:w.name+" · tier "+Math.min(lv+1,GUN_MAX_LEVEL),
      desc:w.melee?"+25% damage.":"+25% damage, +20% magazine, 10% faster reload.",
      price:gunUpgradePrice(lv),sold:lv>=GUN_MAX_LEVEL,
      apply:function(){ G.stats["gun"+i]=lv+1; refillMags(); }});
  });
  WEAPONS.forEach(function(w,i){
    if (!G.unlocked[i]||w.scope||w.melee) return;
    out.push({id:"scope:"+w.id,cat:"Scopes",name:w.name+" scope",desc:"Right click to zoom. Tighter aim while zoomed.",
      price:SCOPE_PRICE,sold:!!G.scopes[w.id],apply:function(){ G.scopes[w.id]=true; }});
  });
  WEAPONS.forEach(function(w,i){
    if (!G.unlocked[i]) return;
    ATTACHMENTS.forEach(function(a){
      if (!fits(w.id,a)) return;
      out.push({id:"att:"+w.id+":"+a.id,cat:"Attachments — "+w.name,name:a.name,desc:a.desc,
        price:a.price,sold:has(G.stats["att"+i]||0,a.id),
        apply:function(){ G.stats["att"+i]=add(G.stats["att"+i]||0,a.id); }});
    });
  });
  NADE_KINDS.forEach(function(kind){
    out.push({id:"nade:"+kind,cat:"Grenades",name:NADE_NAMES[kind]+" · have "+G.nades[kind],desc:NADE_DESC[kind],
      price:NADE_PRICES[kind],sold:!canCarry(G.nades,kind),
      apply:function(){ G.nades[kind]++; if (!G.nades[G.nadeSel]) G.nadeSel=kind; }});
  });
  SHOP_ITEMS.forEach(function(item){
    var bought=G.shopBought[item.id]||0;
    var u=item.upgrade?upgradeById(item.upgrade):null;
    var sold=!!(u&&(G.buffLv[u.id]||0)>=u.max);
    if (u&&u.req&&!(G.buffLv[u.req]>0)) return; /* turret upgrades need a turret */
    var apply=function(){
      if (u){ G.buffLv[u.id]=(G.buffLv[u.id]||0)+1; u.apply(G.stats); }
      else if (item.id==="barricade") G.barricadeStock++;
      else if (item.id==="medkit") S.player.hp=Math.min(S.player.maxhp,S.player.hp+60);
      else if (item.id==="stim") G.adrenalineT=30;
      else if (item.id==="ammo"){
        WEAPONS.forEach(function(w,i){
          if (G.unlocked[i]&&G.reserve[i]!==Infinity) G.reserve[i]=Math.max(G.reserve[i],w.reserve);
        });
        refillMags();
      }
    };
    out.push({id:item.id,cat:item.cat,name:item.name,desc:item.desc,
      price:priceOf(item.price,item.growth,bought),sold:sold,
      useless:item.id==="medkit"&&S.player.hp>=S.player.maxhp,apply:apply});
  });
  return out;
}
/* Guns, upgrades and scopes are only sold by the dealer; B sells supplies anywhere. */
var DEALER_ONLY={"Guns":1,"Gun upgrades":1,"Scopes":1};
function onSale(){
  return shopOffers().filter(function(o){ return S.atDealer||(!DEALER_ONLY[o.cat]&&o.cat.indexOf("Attachments")!==0); });
}
export function buyShop(id){
  if (!S.G||S.G.over||NET.downed||NET.dead) return false;
  var offer=onSale().find(function(o){ return o.id===id; });
  if (!offer||offer.sold||offer.useless||S.G.coins<offer.price) return false;
  S.G.coins-=offer.price;
  S.G.shopBought[id]=(S.G.shopBought[id]||0)+1;
  offer.apply();
  syncCompanions(); checkEvolutions(); netSendStats();
  sfx.pickup();
  updateHUD(); updateWeaponUI(); updateBuffBar();
  if (S.shopOpen) renderShop();
  return true;
}
export function renderShop(){
  var root=$("shopitems"), offers=onSale(), cats=[];
  $("shopcoins").textContent=S.G.coins;
  offers.forEach(function(o){ if (cats.indexOf(o.cat)<0) cats.push(o.cat); });
  root.textContent="";
  cats.forEach(function(cat){
    var h=document.createElement("h3"); h.textContent=cat; root.appendChild(h);
    var grid=document.createElement("div"); grid.className="shopgrid"; root.appendChild(grid);
    offers.filter(function(o){ return o.cat===cat; }).forEach(function(o){
      var b=document.createElement("button");
      b.type="button"; b.className="shopitem"; b.dataset.id=o.id;
      b.disabled=o.sold||!!o.useless||S.G.coins<o.price;
      [["nm",o.name],["ds",o.desc],["pr",o.sold?(o.cat==="Scopes"||o.id.indexOf("att:")===0?"FITTED":"MAXED"):(o.useless?"FULL HEALTH":"● "+o.price)]].forEach(function(p){
        var s=document.createElement("span"); s.className=p[0]; s.textContent=p[1]; b.appendChild(s);
      });
      b.addEventListener("click",function(){ buyShop(o.id); });
      grid.appendChild(b);
    });
  });
}
export function openShop(atDealer){
  if (S.shopOpen||isPvp()||!playActive()||S.leveling||NET.pauseOverlay||NET.downed||NET.dead) return;
  S.shopOpen=true; S.atDealer=!!atDealer;
  if (NET.mode==="solo") S.paused=true;
  S.mouseDown=false; S.mouseClicked=false; S.rmbHeld=false;
  $("shopnote").textContent=(S.atDealer?"Welcome to the gun shop. ":"Supplies only. For guns, visit the dealer ($ on the map, west alley). ")+
    (NET.mode==="solo"?"The game is paused while you shop.":"Co-op: the horde does not stop while you shop.");
  renderShop();
  $("shop").classList.remove("hidden");
  exitLock();
}
/* resume: true closes back into the fight; false leaves what happens next to the caller. */
export function closeShop(resume){
  if (!S.shopOpen) return;
  S.shopOpen=false; S.atDealer=false;
  $("shop").classList.add("hidden");
  if (NET.mode==="solo") S.paused=false;
  if (resume) requestLock();
}
export function toggleShop(){ if (S.shopOpen) closeShop(true); else openShop(); }
/* Esc cannot re-lock the mouse, so it lands on the pause menu. */
export function escapeShop(){ closeShop(false); showPause(); }

export function initUiShop(){
  $("shopclose").addEventListener("click",function(){ closeShop(true); });
}
