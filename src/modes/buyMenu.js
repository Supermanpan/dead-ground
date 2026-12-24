/* The Bomb Defusal buy menu: a column per category, bought with the mouse or two number keys. */
import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { WEAPONS } from "../game/state.js";
import { netBuildAvatar } from "../net/players.js";
import { gunSilhouette, nadeSilhouette, portrait } from "../render/snapshots.js";
import { clearKeys, exitLock, requestLock } from "../input/input.js";
import { BUY_CATEGORIES, BUY_ITEMS, autoBuy } from "./defuseRules";

/* drawn here, not taken from anywhere */
var ART={
  vest:'<path d="M14 8c3 3 5 4 10 4s7-1 10-4l7 4-2 9 2 5v14H7V26l2-5-2-9z"/>',
  helmet:'<path d="M14 24c3 2 5 3 10 3s7-1 10-3l7 3-2 6 2 4v6H7v-6l2-4-2-6z"/><path d="M12 19C12 9 17 4 25 4s12 6 12 13v3h-7l-2-3H12z"/>',
  kit:'<path d="M12 6l14 17 3-3 3 3-4 4 14 9-3 5-15-11-3 3-3-3 2-3L8 9z"/><path d="M40 9L29 19l3 3L44 13z"/>'
};
var MARKS={
  flash:'<path d="M12 1l2 7 6-4-4 6 7 2-7 2 4 6-6-4-2 7-2-7-6 4 4-6-7-2 7-2-4-6 6 4z"/>',
  smoke:'<circle cx="8" cy="14" r="5"/><circle cx="15" cy="10" r="6"/><circle cx="17" cy="17" r="4"/>',
  decoy:'<path d="M3 9v6h4l5 4V5L7 9zM15 8.500q3 3.500 0 7l1.500 1q4-4.500 0-9zM18.500 5.500q5.500 6.500 0 13l1.500 1q7-7.500 0-15z"/>'
};
var open=false, category=0, api=null, face="", bought=[], previous=[], lastRound=0;

export function buyMenuOpen(){ return open; }
/* `a` is how the menu reaches the match: canBuy, seconds, money, side, owned, buy. */
export function initBuyMenu(a){ api=a; }
function inCategory(cat){ return BUY_ITEMS.filter(function(i){ return i.cat===cat.id&&(!i.ctOnly||api.side()==="ct"); }); }

export function openBuyMenu(){
  open=S.buyOpen=true; category=0; clearKeys();
  S.mouseDown=false; S.rmbHeld=false;
  $("buymenu").classList.remove("hidden");
  renderBuyMenu(); exitLock();
}
export function closeBuyMenu(relock){
  if (!open) return;
  open=S.buyOpen=false; $("buymenu").classList.add("hidden");
  if (relock) requestLock();
}
export function noteBought(id){ bought.push(id); }
/* Remember last round's shopping for Re-buy. */
export function buyMenuRound(round){
  if (round===lastRound) return;
  if (round<=1) previous=[]; else if (bought.length) previous=bought;
  bought=[]; lastRound=round;
}
function rebuy(){ previous.forEach(function(id){ api.buy(id,{quiet:true}); }); }
function auto(){ autoBuy(api.money(),api.side(),api.owned).forEach(function(id){ api.buy(id,{quiet:true}); }); }

/* Returns true when the key belonged to the menu. */
export function buyMenuKey(k){
  if (!open) return false;
  if (k==="escape"){ closeBuyMenu(false); return true; }
  if (k==="f3"){ auto(); return true; }
  if (k==="f4"){ rebuy(); return true; }
  if (k==="backspace"){ category=0; renderBuyMenu(); return true; }
  if (k<"0"||k>"9"||k.length>1) return false;
  var n=Number(k);
  if (!category){ if (BUY_CATEGORIES[n-1]) category=n; }
  else {
    var item=inCategory(BUY_CATEGORIES[category-1])[n-1];
    if (item) api.buy(item.id,{});
    category=0;
  }
  renderBuyMenu();
  return true;
}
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
  var t=Math.max(0,Math.ceil(api.seconds()));
  $("buytime").textContent=Math.floor(t/60)+":"+("0"+t%60).slice(-2);
}
export function renderBuyMenu(){
  if (!open) return;
  var money=api.money(), list=$("buylist");
  $("buymoney").textContent="$"+money;
  list.textContent="";
  BUY_CATEGORIES.forEach(function(cat,c){
    var col=el("section","buycol"+(category===c+1?" on":category?" dim":""),undefined,list);
    var head=el("h3","",undefined,col);
    el("i","",String(c+1),head); el("span","",cat.name,head);
    inCategory(cat).forEach(function(item,i){
      var owned=api.owned(item.id), price=api.price(item);
      var b=el("button","buycard"+(owned?" owned":""),undefined,col);
      b.type="button"; b.dataset.id=item.id; b.disabled=owned||money<price;
      el("i","",String(i+1),b); el("b","",item.name,b);
      picture(item,b);
      el("em","",owned?"Owned":"$"+price,b);
      b.addEventListener("click",function(e){ api.buy(item.id,{gift:e.ctrlKey||e.metaKey}); });
    });
  });
  $("buyagain").disabled=!previous.length;
  buyClock(); drawFace();
}
/* Your player, in team colours, holding what you hold. */
function drawFace(){
  var gun=WEAPONS[S.G.weapon].gear?2:S.G.weapon, key=api.side()+gun;
  if (face===key) return;
  face=key;
  var av=netBuildAvatar({color:api.side()==="ct"?"#2f6fe0":"#e08a2a",name:"",hp:100});
  var cv=portrait(av,gun,460,860);
  $("buyface").replaceChildren(cv);
}
export function wireBuyMenu(){
  $("buyauto").addEventListener("click",auto);
  $("buyagain").addEventListener("click",rebuy);
  $("buyback").addEventListener("click",function(){ closeBuyMenu(true); });
}
