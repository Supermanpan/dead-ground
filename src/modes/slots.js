import { keyName } from "../input/keybinds";
/* Weapon slots for the match modes: 1 main gun, 2 pistol, 3 knife and Zeus, 4 grenades, 5 second main gun. */
import { S, isPvp } from "../core/state.js";
import { WEAPONS } from "../game/state.js";
import { NADE_KINDS, NADE_NAMES, nadeCount } from "../combat/nades";
import { cycleNade } from "../combat/grenades.js";
import { switchWeapon } from "../combat/weapons.js";
import { ZEUS } from "../game/arsenal";
import { showKillPop, updateWeaponUI } from "../ui/hud.js";
import { NET } from "../net/common.js";
import { KNIFE, NADE, bestGun, nextSlot, noGuns, slotWeapon } from "./loadout";

export function myGuns(){
  var f=S.ffa;
  if (f&&f.df) return f.df.guns[NET.myId||"p0"]||noGuns();
  return f&&f.kit?f.kit.guns:noGuns();
}
/* Returns true when the key was a weapon slot. */
export function slotKey(k){
  if (k<"0"||k>"9"||k.length>1) return false;
  if (NET.dead) return true;
  var nades=nadeCount(S.G.nades), to=slotWeapon(myGuns(),k,nades,S.G.weapon);
  if (k==="4"&&S.G.weapon===NADE&&nades){ cycleNade(); updateWeaponUI(); }     /* again: the next kind */
  else if (to!==null){
    if (to===NADE&&!S.G.nades[S.G.nadeSel]) cycleNade();
    switchWeapon(to);
  } else if (k==="4") showKillPop("No grenades");
  return true;
}
export function slotWheel(dir){ return nextSlot(myGuns(),S.G.weapon,dir,nadeCount(S.G.nades)); }
/* 4 in Zombie Survival: take a grenade in hand, and again for the next kind. */
export function nadeKey(){
  if (!nadeCount(S.G.nades)){ showKillPop("No grenades. Buy them with "+keyName("b")); return; }
  if (S.G.weapon===NADE){ cycleNade(); updateWeaponUI(); return; }
  if (!S.G.nades[S.G.nadeSel]) cycleNade();
  S.G.unlocked[NADE]=true; switchWeapon(NADE);
}
/* After a throw: keep the next grenade ready, or go back to a gun when the last one is gone. */
export function afterThrow(){
  var G=S.G;
  if (nadeCount(G.nades)) return;
  if (G.weapon===NADE) G.weapon=G.unlocked[G.prevWeapon]&&G.prevWeapon!==NADE?G.prevWeapon:isPvp()?bestGun(myGuns()):2;
  G.unlocked[NADE]=false; updateWeaponUI();
}
/* The weapon list on the right of the screen: [key, text, in hand]. */
export function slotList(){
  var G=S.G, g=myGuns(), name=function(i){ return i===null?"—":WEAPONS[i].name; };
  var nades=NADE_KINDS.filter(function(k){ return G.nades[k]>0; }).map(function(k){
    var t=NADE_NAMES[k]+(G.nades[k]>1?" ×"+G.nades[k]:"");
    return k===G.nadeSel?"<u>"+t+"</u>":t; }).join(" ");
  return [[keyName("1"),name(g.primary),g.primary!==null&&G.weapon===g.primary],[keyName("2"),name(g.pistol),G.weapon===g.pistol],
    [keyName("3"),g.zeus?(G.weapon===ZEUS?"Knife <u>Zeus</u>":"Knife Zeus"):"Knife",G.weapon===KNIFE||G.weapon===ZEUS],[keyName("4"),nades||"—",G.weapon===NADE],[keyName("5"),name(g.extra),g.extra!==null&&G.weapon===g.extra]];
}
