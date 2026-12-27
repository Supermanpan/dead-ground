/* The buy menu of every mode: a column per category, bought with the mouse or two number keys. */
import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { WEAPONS } from "../game/state.js";
import { NET } from "../net/common.js";
import { netBuildAvatar, netCharacter } from "../net/players.js";
import { gunSilhouette, nadeSilhouette, portrait } from "../render/snapshots.js";
import { clearKeys, exitLock, requestLock } from "../input/input.js";
import { showKillPop } from "../ui/hud.js";

/* drawn here, not taken from anywhere */
var ART={
  kit:'<path d="M12 6l14 17 3-3 3 3-4 4 14 9-3 5-15-11-3 3-3-3 2-3L8 9z"/><path d="M40 9L29 19l3 3L44 13z"/>',
  /* zombie supplies */
  armor:'<path d="M14 8c3 3 5 4 10 4s7-1 10-4l7 4-2 9 2 5v14H7V26l2-5-2-9z"/>',
  barricade:'<path d="M4 14h40v6H4zM4 26h40v6H4zM10 8h5v30h-5zM33 8h5v30h-5z"/>',
  medkit:'<path d="M17 9h14v5h11v24H6V14h11zM20 12v2h8v-2zM21 18v5h-5v6h5v5h6v-5h5v-6h-5v-5z" fill-rule="evenodd"/>',
  ammo:'<path d="M8 38V20l4-9 4 9v18zM20 38V20l4-9 4 9v18zM32 38V20l4-9 4 9v18z"/>',
  maxhp:'<path d="M24 40L7 23c-5-6 0-15 8-14 4 0 7 3 9 6 2-3 5-6 9-6 8-1 13 8 8 14z"/>',
  regen:'<path d="M24 40L7 23c-5-6 0-15 8-14 4 0 7 3 9 6 2-3 5-6 9-6 8-1 13 8 8 14zM21 18v5h-5v5h5v5h6v-5h5v-5h-5v-5z" fill-rule="evenodd"/>',
  stim:'<path d="M32 5l11 11-3 3-3-3-4 4 2 2-17 17-6-1-6 5-2-2 5-6-1-6 17-17 2 2 4-4-2-2z"/>',
  turret:'<path d="M12 12h16v4h16v5H28v5H12zM18 28h6l9 13h-5l-7-9-7 9H9z"/>',
  turretdmg:'<path d="M10 40V18l5-10 5 10v22zM32 10l8 10h-5v18h-6V20h-5z"/>',
  turretrate:'<path d="M8 12l12 12L8 36zM21 12l12 12-12 12zM34 12h5v24h-5z"/>',
  drone:'<path d="M4 12h14v4h-5v4h22v-4h-5v-4h14v4h-5v10h-9v8H18v-8H9V16H4z"/>',
  dmg:'<path d="M18 42V19q0-10 6-15 6 5 6 15v23zM8 42V26l4-6v22zM36 42V20l4 6v16z"/>',
  rate:'<path d="M27 4L10 27h11l-3 17 19-25H25z"/>',
  reload:'<path d="M24 8a16 16 0 1 0 16 16h-6a10 10 0 1 1-10-10v6l11-9-11-9z"/>',
  reddot:'<path d="M24 5a15 15 0 1 1 0 30a15 15 0 0 1 0-30zM24 9.500a10.500 10.500 0 1 0 0 21a10.500 10.500 0 0 0 0-21zM24 17a3 3 0 1 1 0 6a3 3 0 0 1 0-6zM14 36h20v6H14z" fill-rule="evenodd"/>',
  speed:'<path d="M14 8h13v14l13 6q4 2 4 8H12zM4 14h7v4H4zM2 22h8v4H2zM5 30h5v4H5z"/>'
};
var MARKS={
  flash:'<path d="M12 1l2 7 6-4-4 6 7 2-7 2 4 6-6-4-2 7-2-7-6 4 4-6-7-2 7-2-4-6 6 4z"/>',
  smoke:'<circle cx="8" cy="14" r="5"/><circle cx="15" cy="10" r="6"/><circle cx="17" cy="17" r="4"/>',
  decoy:'<path d="M3 9v6h4l5 4V5L7 9zM15 8.500q3 3.500 0 7l1.500 1q4-4.500 0-9zM18.500 5.500q5.500 6.500 0 13l1.500 1q7-7.500 0-15z"/>'
};
var open=false, category=0, shop=null, shops={}, face="", bought=[], previous=[], lastRound=0;

export function buyMenuOpen(){ return open; }
/* One shop per game mode: categories, items, card, buy, money, clock, color, blocked, and optionally
   extras (auto-buy, re-buy and gifts), upgrades, hint, opened and closed. */
export function registerShop(mode,s){ shops[mode]=s; }
function inCategory(cat){ return shop.items().filter(function(i){ return i.cat===cat.id; }); }

/* which: a shop other than the one this mode opens with B. */
export function openBuyMenu(which){
  shop=shops[which||S.gameMode];
  open=S.buyOpen=true; category=0; clearKeys();
  S.mouseDown=false; S.mouseClicked=false; S.rmbHeld=false;
  if (shop.opened) shop.opened();
  ["buyagain","buyauto"].forEach(function(id){ $(id).classList.toggle("hidden",!shop.extras); });
  $("buyupgrades").classList.toggle("hidden",!shop.upgrades);
  $("buylist").style.setProperty("--cols",shop.categories().length);
  $("buymenu").classList.remove("hidden");
  hint(); renderBuyMenu(); exitLock();
}
export function closeBuyMenu(relock){
  if (!open) return;
  open=S.buyOpen=false; $("buymenu").classList.add("hidden");
  if (shop.closed) shop.closed(relock);
  if (relock) requestLock();
}
export function toggleBuyMenu(which){
  if (open){ closeBuyMenu(true); return; }
  var why=shops[which||S.gameMode].blocked();
  if (why===false) openBuyMenu(which); else if (why) showKillPop(why);
}
/* Called every frame: shuts the menu when the run ends underneath it. */
export function buyMenuTick(){
  if (open&&(S.inMenu||!S.G||S.G.over)) closeBuyMenu(false);
}
export function noteBought(id){ bought.push(id); }
/* A new match: nothing bought yet. Not left to the first tick, because people shop before it. */
export function buyMenuNewMatch(){ bought=[]; previous=[]; lastRound=1; }
/* Remember last round's shopping for Re-buy. */
export function buyMenuRound(round){
  if (round===lastRound) return;
  if (round<=1) previous=[]; else if (bought.length) previous=bought;
  bought=[]; lastRound=round;
}
function rebuy(){ previous.forEach(function(id){ shop.buy(itemById(id),{quiet:true}); }); }
function itemById(id){ return shop.items().filter(function(i){ return i.id===id; })[0]; }

/* While the menu is open it takes every key. Returns true when it did. */
export function buyMenuKey(k){
  if (!open) return false;
  if (k==="b") closeBuyMenu(true);
  else if (k==="escape") closeBuyMenu(false);
  else if (k==="f3"&&shop.extras) shop.auto();
  else if (k==="f4"&&shop.extras) rebuy();
  else if (k==="backspace"){ category=0; renderBuyMenu(); }
  else if (k>="1"&&k<="9"&&k.length===1){
    var n=Number(k), cats=shop.categories();
    if (!category){ if (cats[n-1]) category=n; }
    else {
      var item=inCategory(cats[category-1])[n-1];
      category=0;
      if (item) shop.buy(item,{});
    }
    renderBuyMenu();
  }
  return true;
}
function hint(text){ $("buyhint").textContent=text||shop.hint||""; }
function el(tag,cls,text,parent){
  var e=document.createElement(tag); e.className=cls;
  if (text!==undefined) e.textContent=text;
  parent.appendChild(e); return e;
}
function picture(item,parent){
  if (ART[item.id]){
    var box=el("span","buyart",undefined,parent);
    box.innerHTML='<svg viewBox="0 0 48 48" aria-hidden="true">'+ART[item.id]+"</svg>";
    return;
  }
  var frame=el("span","buyart"+(MARKS[item.nade]?" marked":""),undefined,parent), img=el("img","",undefined,frame);
  img.alt=""; img.draggable=false;
  img.src=item.nade?nadeSilhouette(item.nade):gunSilhouette(item.gun);
  if (item.id==="dualies"){ frame.classList.add("pair"); frame.appendChild(img.cloneNode()); }
  /* three of the grenades are the same can, so each gets its own sign */
  if (MARKS[item.nade]) frame.insertAdjacentHTML("beforeend",'<svg viewBox="0 0 24 24" aria-hidden="true">'+MARKS[item.nade]+"</svg>");
}
export function buyClock(){
  if (!open) return;
  var c=shop.clock();
  if ($("buynote").textContent!==c[0]) $("buynote").textContent=c[0];
  if ($("buytime").textContent!==c[1]) $("buytime").textContent=c[1];
}
export function renderBuyMenu(){
  if (!open) return;
  var list=$("buylist"), rows=1;
  $("buymoney").textContent=shop.money();
  list.textContent="";
  shop.categories().forEach(function(cat,c){
    var col=el("section","buycol"+(category===c+1?" on":category?" dim":""),undefined,list);
    var head=el("h3","",undefined,col), items=inCategory(cat);
    rows=Math.max(rows,items.length);
    el("i","",String(c+1),head); el("span","",cat.name,head);
    items.forEach(function(item,i){
      var card=shop.card(item);
      var b=el("button","buycard"+(card.owned?" owned":""),undefined,col);
      b.type="button"; b.dataset.id=item.id; b.disabled=!!card.off;
      el("i","",String(i+1),b); el("b","",item.name,b);
      picture(item,b);
      el("em","",card.label,b);
      if (item.desc){
        b.title=item.desc;
        b.addEventListener("mouseenter",function(){ hint(item.name+": "+item.desc); });
        b.addEventListener("mouseleave",function(){ hint(); });
      }
      b.addEventListener("click",function(e){ shop.buy(item,{gift:e.ctrlKey||e.metaKey}); });
    });
  });
  list.style.setProperty("--rows",Math.max(7,rows));
  $("buyagain").disabled=!previous.length;
  buyClock(); drawFace();
}
/* Your player, in your colours, holding what you hold. */
function drawFace(){
  var gun=WEAPONS[S.G.weapon].gear?2:S.G.weapon, color=shop.color(), who=netCharacter(NET.myId||"p0"), key=who+color+gun;
  if (face===key) return;
  face=key;
  $("buyface").replaceChildren(portrait(netBuildAvatar({color:color,name:"",hp:100},who),gun,460,860));
}
export function initBuyMenu(){
  $("buyauto").addEventListener("click",function(){ shop.auto(); });
  $("buyagain").addEventListener("click",rebuy);
  $("buyupgrades").addEventListener("click",function(){ shop.upgrades(); });
  $("buyback").addEventListener("click",function(){ closeBuyMenu(true); });
}
