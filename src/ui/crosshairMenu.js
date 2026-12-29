/* The crosshair on the screen, and the window in Settings where you change it. */
import { $ } from "../core/utils";
import { CLASSIC, COLORS, PRESETS, SLIDERS, clean, fromCode, reach, toCode } from "./crosshair";

var look=clean(null), game=null, samples=[];
/* Fills an element with the pieces of a crosshair. */
function pieces(root){
  root.classList.add("xh"); root.textContent="";
  return ["t","b","l","r","ring","dot"].map(function(n){
    var e=document.createElement("div"); e.className="xh-"+n; root.appendChild(e); return e;
  });
}
function dress(p,root){
  var w=look.width, l=look.length, half=-Math.floor(w/2), edge=look.outline?"0 0 0 "+look.outline+"px rgba(0,0,0,.85)":"none";
  root.style.opacity=look.opacity/100;
  p.forEach(function(e,i){
    var s=e.style, side=i<4;
    s.boxShadow=edge;
    if (side){
      s.background=look.color; s.display=!l||(i===0&&!look.top)?"none":"block";
      s.width=(i<2?w:l)+"px"; s.height=(i<2?l:w)+"px"; s[i<2?"left":"top"]=half+"px";
    }
  });
  var ring=p[4].style, dot=p[5].style, d=look.dot, c=look.circle;
  ring.display=c?"block":"none"; ring.width=ring.height=c*2+"px"; ring.left=ring.top=-c-w+"px"; ring.border=w+"px solid "+look.color;
  ring.boxShadow=look.outline?edge+", inset "+edge:"none";
  dot.display=d?"block":"none"; dot.background=look.color; dot.width=dot.height=d+"px"; dot.left=dot.top=-Math.floor(d/2)+"px"; dot.borderRadius=d>3?"50%":"0";
}
function spreadOut(p,spread){
  var px=reach(look,spread), l=look.length;
  p[0].style.transform="translateY("+(-px-l)+"px)"; p[1].style.transform="translateY("+px+"px)";
  p[2].style.transform="translateX("+(-px-l)+"px)"; p[3].style.transform="translateX("+px+"px)";
}
function spreadSamples(spread){ samples.forEach(function(p){ spreadOut(p,spread); }); }
export function showSpread(spread){ if (game) spreadOut(game,spread); }

export function crosshairOpen(){ return !$("crosshairs").classList.contains("hidden"); }
export function closeCrosshairs(){ $("crosshairs").classList.add("hidden"); }
function render(){
  dress(game,$("cross")); spreadOut(game,0);
  samples.forEach(function(p){ dress(p,p[0].parentNode); }); spreadSamples(0);
  SLIDERS.forEach(function(s){ $("xh-"+s.key).value=look[s.key]; $("xh-"+s.key+"-val").textContent=look[s.key]||s.min?look[s.key]+s.unit:"Off"; });
  $("xh-top").checked=look.top; $("xh-moves").checked=look.moves; $("xh-color").value=look.color;
  document.querySelectorAll("#xhcolors .swatch").forEach(function(b){ b.setAttribute("aria-pressed",String(b.dataset.color===look.color)); });
  document.querySelectorAll("#xhpresets .opt").forEach(function(b,i){
    b.setAttribute("aria-pressed",String(toCode(clean(Object.assign({},CLASSIC,PRESETS[i].look,{color:look.color})))===toCode(look))); });
  if (document.activeElement!==$("xhcode")) $("xhcode").value=toCode(look);
  $("xhhint").textContent=look.moves?"Hold the mouse on the picture to see it open up, as it does when you move or shoot.":"It stays the same size when you move or shoot.";
}
function change(part){
  look=clean(Object.assign({},look,part));
  try{ localStorage.setItem("dg_crosshair",JSON.stringify(look)); }catch(e){ /* private mode */ }
  $("xhnote").textContent=""; render();
}
export function initCrosshair(){
  try{ look=clean(JSON.parse(localStorage.getItem("dg_crosshair"))); }catch(e){ look=clean(null); }
  game=pieces($("cross")); document.querySelectorAll("#xhpreview i").forEach(function(i){ samples.push(pieces(i)); });
  PRESETS.forEach(function(p){
    var b=document.createElement("button"); b.type="button"; b.className="opt"; b.textContent=p.name;
    b.addEventListener("click",function(){ change(Object.assign({},CLASSIC,p.look,{color:look.color})); });
    $("xhpresets").appendChild(b);
  });
  COLORS.forEach(function(c){
    var b=document.createElement("button"); b.type="button"; b.className="swatch"; b.dataset.color=c; b.style.background=c;
    b.setAttribute("aria-label","Crosshair color "+c);
    b.addEventListener("click",function(){ change({color:c}); });
    $("xhcolors").appendChild(b);
  });
  SLIDERS.forEach(function(s){
    var row=document.createElement("div"); row.className="xhrow";
    row.innerHTML='<label for="xh-'+s.key+'">'+s.name+'</label><input type="range" id="xh-'+s.key+'" min="'+s.min+'" max="'+s.max+'" step="1"><span id="xh-'+s.key+'-val"></span>';
    $("xhsliders").appendChild(row);
    $("xh-"+s.key).addEventListener("input",function(){ var v={}; v[s.key]=Number(this.value); change(v); });
  });
  $("xh-color").addEventListener("input",function(){ change({color:this.value}); });
  $("xh-top").addEventListener("change",function(){ change({top:this.checked}); });
  $("xh-moves").addEventListener("change",function(){ change({moves:this.checked}); });
  $("xhpreview").addEventListener("pointerdown",function(){ spreadSamples(0.025); });
  ["pointerup","pointercancel"].forEach(function(t){ window.addEventListener(t,function(){ spreadSamples(0); }); });
  $("xhcode").addEventListener("focus",function(){ this.select(); });
  $("xhcode").addEventListener("input",function(){
    var c=fromCode(this.value);
    if (c) change(c);
    $("xhnote").textContent=c?"Crosshair loaded.":"That is not a full crosshair code yet.";
  });
  $("xhcode").addEventListener("blur",render);
  $("xhcopy").addEventListener("click",function(){
    var done=function(ok){ $("xhnote").textContent=ok?"Copied. Send it to a friend.":"Copying is blocked here. Select the code and copy it by hand."; };
    if (!navigator.clipboard){ done(false); return; }
    navigator.clipboard.writeText(toCode(look)).then(function(){ done(true); },function(){ done(false); });
  });
  $("xhreset").addEventListener("click",function(){ change(CLASSIC); });
  $("xhclose").addEventListener("click",closeCrosshairs);
  $("crossbtn").addEventListener("click",function(){ $("xhnote").textContent=""; $("crosshairs").classList.remove("hidden"); $("crosshairs").querySelector(".panel").scrollTop=0; render(); });
  /* one Esc closes it, even with a slider or the code selected */
  window.addEventListener("keydown",function(e){
    if (e.key!=="Escape"||!crosshairOpen()) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (document.activeElement) document.activeElement.blur(); closeCrosshairs();
  },true);
  render();
}
