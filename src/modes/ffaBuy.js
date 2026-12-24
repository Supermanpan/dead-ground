/* The Free-for-all side of the buy menu: everything is free, any time, and stays yours after you die. */
import { S } from "../core/state.js";
import { WEAPONS } from "../game/state.js";
import { magSize } from "../game/upgrades.js";
import { ZEUS } from "../game/arsenal";
import { NADE_MAX, NADE_NAMES, nadeCount, startNades } from "../combat/nades";
import { sfx } from "../audio/gunSounds.js";
import { NET, netSend, netSendStats } from "../net/common.js";
import { showKillPop, updateHUD, updateWeaponUI } from "../ui/hud.js";
import { BUY_CATEGORIES, BUY_ITEMS } from "./defuseRules";
import { KNIFE, NADE, bestGun, owns, takeGun } from "./loadout";
import { canHandOver, pickNade, startKit } from "./freeKit";
import { me, wearArmor } from "./ffa.js";
import { registerShop, renderBuyMenu } from "./buyMenu.js";

var kit=startKit(), given=startNades(), told=false;

export function ffaKitStart(){ S.ffa.kit=kit; told=false; S.G.weapon=bestGun(kit.guns); }
function rack(){
  var G=S.G;
  G.unlocked=WEAPONS.map(function(w,i){ return i===KNIFE||(i===NADE?nadeCount(G.nades)>0:owns(kit.guns,i)); });
}
function sendWear(){ if (NET.mode==="guest") netSend({t:"ffaWear",wear:kit.wear}); else wearArmor(me(),kit.wear); }
/* Every spawn: full magazines and a fresh bag of the grenades you picked. */
export function ffaEquip(){
  var G=S.G;
  G.nades=Object.assign({},kit.nades); given=Object.assign({},kit.nades);
  if (!G.nades[G.nadeSel]) G.nadeSel=Object.keys(G.nades).filter(function(k){ return G.nades[k]; })[0]||"he";
  rack();
  if (G.weapon===NADE||!G.unlocked[G.weapon]) G.weapon=bestGun(kit.guns);
  G.prevWeapon=G.weapon===kit.guns.pistol?bestGun(kit.guns):kit.guns.pistol;
}
export function ffaKitSpawned(){
  netSendStats();
  if (told) return;
  told=true; sendWear();                 /* the host starts every match not knowing what you wear */
  showKillPop("Press B to pick any gun — free");
}
function buy(item){
  if (S.ffa.over) return;
  var G=S.G, alive=!NET.dead;
  if (item.gun!==undefined){
    if (owns(kit.guns,item.gun)) return;
    kit.guns=takeGun(kit.guns,item.gun,G.weapon).guns;
    G.ammo[item.gun]=magSize(item.gun); G.reserve[item.gun]=Infinity;
    rack();
    if (alive){ G.prevWeapon=G.unlocked[G.weapon]?G.weapon:kit.guns.pistol; G.weapon=item.gun; G.switchT=0.34; G.reloadT=0; G.ads=0; G.zoom=0; }
    else if (!G.unlocked[G.weapon]) G.weapon=item.gun;
    netSendStats();
  } else if (item.nade){
    var next=pickNade(kit.nades,item.nade);
    if (!next){ showKillPop("Four grenades at most — click one you have to put it back"); return; }
    var more=next[item.nade]>kit.nades[item.nade];
    kit.nades=next;
    if (!more) G.nades[item.nade]=0;
    else if (alive&&canHandOver(given,item.nade)){ given[item.nade]++; G.nades[item.nade]++; G.nadeSel=item.nade; }
    else if (alive) showKillPop(NADE_NAMES[item.nade]+" ready for your next life");
    var held=G.weapon; rack();
    if (held===NADE&&!G.unlocked[NADE]) G.weapon=bestGun(kit.guns);
  } else {
    kit.wear=kit.wear===item.id?"":item.id;
    sendWear();
  }
  sfx.pickup(); updateHUD(); updateWeaponUI(); renderBuyMenu();
}
export function initFfaBuy(){
  registerShop("ffa",{
    categories:function(){ return BUY_CATEGORIES; },
    items:function(){ return BUY_ITEMS.filter(function(i){ return !i.ctOnly; }); },
    card:function(item){
      if (item.gun!==undefined) return owns(kit.guns,item.gun)?{label:"Equipped",owned:true,off:true}:{label:"Free"};
      if (item.nade) return kit.nades[item.nade]?{label:"×"+kit.nades[item.nade]+(NADE_MAX[item.nade]>1?" of "+NADE_MAX[item.nade]:""),owned:true}:{label:"Free"};
      return kit.wear===item.id?{label:"Wearing",owned:true}:{label:"Free"};
    },
    buy:buy,
    money:function(){ return "Everything is free"; },
    clock:function(){ return ["Your picks stay after you die",""]; },
    hint:"Two main guns, one pistol, four grenades. Click armour or grenades again to put them back.",
    color:function(){ return (NET.players[me()]||{}).color||"#e08a2a"; },
    blocked:function(){ return !S.ffa||S.ffa.over||S.paused||NET.pauseOverlay?"":false; }
  });
}
/* The Zeus charges itself, in hand or not. */
export function chargeZeus(dt){
  var G=S.G;
  if (G.ammo[ZEUS]!==0||!G.unlocked[ZEUS]){ G.zeusT=0; return; }
  G.zeusT=(G.zeusT||WEAPONS[ZEUS].recharge)-dt;
  if (G.zeusT<=0){ G.zeusT=0; G.ammo[ZEUS]=1; updateWeaponUI(); }
}
