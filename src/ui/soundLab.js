import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { AK_SAMPLE_IDX, GUN_BASE, GUN_PROFILES, gunSoundSel, previewGun, saveGunSoundSel, saveMouseSens, syncMuteButtons } from "../audio/gunSounds.js";
import { toggleMute } from "../input/input.js";

export var labKind;

export function buildSoundLab(){
  var tabs=$("labtabs"); tabs.innerHTML="";
  ["rifle","shotgun","pistol"].forEach(function(kind){
    var b=document.createElement("button"); b.type="button";
    b.className="labtab"+(kind===labKind?" on":"");
    b.textContent=GUN_BASE[kind].label;
    b.addEventListener("click",function(){ labKind=kind; buildSoundLab(); });
    tabs.appendChild(b);
  });
  var list=$("lablist"); list.innerHTML="";
  /* AK tab leads with the uploaded sample; shotgun/pistol keep the
     synthesized set only (the sample is an AK recording). */
  var order = GUN_PROFILES.map(function(_,i){ return i; })
    .filter(function(i){ return labKind==="rifle" || i!==AK_SAMPLE_IDX; });
  if (labKind==="rifle"){
    order.splice(order.indexOf(AK_SAMPLE_IDX),1);
    order.unshift(AK_SAMPLE_IDX);
  }
  order.forEach(function(i,pos){
    var prof=GUN_PROFILES[i];
    var row=document.createElement("div");
    row.className="labrow"+(gunSoundSel[labKind]===i?" sel":"");
    row.innerHTML='<span class="n">'+(pos+1)+'</span><span class="meta">'+
      '<span class="nm">'+prof.names[labKind]+
      ' <span class="selmark">\u25cf In use</span></span>'+
      '<span class="ds">'+prof.desc+'</span></span>';
    var play=document.createElement("button"); play.type="button";
    play.className="playbtn"; play.textContent="\u25b6 Preview";
    play.setAttribute("aria-label","Preview "+prof.names[labKind]);
    play.addEventListener("click",function(){ previewGun(labKind,i); });
    var use=document.createElement("button"); use.type="button";
    use.className="usebtn"+(gunSoundSel[labKind]===i?" on":"");
    use.textContent=gunSoundSel[labKind]===i?"\u2713 Using":"Use This";
    use.addEventListener("click",function(){
      gunSoundSel[labKind]=i; saveGunSoundSel(); buildSoundLab();
      previewGun(labKind,i); /* hear your pick confirm itself */
    });
    row.appendChild(play); row.appendChild(use); list.appendChild(row);
  });
}
export function openSoundLab(){
  buildSoundLab(); syncMuteButtons(); syncSensUI();
  $("soundlab").classList.remove("hidden");
  var panel=$("soundlab").querySelector(".panel");
  if (panel) panel.scrollTop=0;
}
export function closeSoundLab(){ $("soundlab").classList.add("hidden"); }
export function syncSensUI(){
  document.querySelectorAll(".sensslider").forEach(function(sl){ sl.value=S.mouseSens; });
  document.querySelectorAll(".sensnum").forEach(function(el){
    if (el!==document.activeElement) el.value=S.mouseSens.toFixed(2);
  });
}
/* A typed value may go past the slider's ends. */
function typedSens(el){
  var v=parseFloat(el.value);
  if (v>=0.01&&v<=50){ S.mouseSens=v; saveMouseSens(); syncSensUI(); }
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initUiSoundLab() {
/* ============================== sound lab UI ============================== */
labKind = "rifle";
document.querySelectorAll(".sensslider").forEach(function(sl){
  sl.addEventListener("input",function(){
    S.mouseSens=parseFloat(sl.value)||2.5; saveMouseSens(); syncSensUI();
  });
});
document.querySelectorAll(".sensnum").forEach(function(el){
  el.addEventListener("input",function(){ typedSens(el); });
  el.addEventListener("blur",syncSensUI);
  el.addEventListener("keydown",function(e){ if (e.key==="Enter") el.blur(); });
});
syncSensUI();
$("soundbtn1").addEventListener("click",openSoundLab);
$("soundbtn2").addEventListener("click",openSoundLab);
$("labclose").addEventListener("click",closeSoundLab);
$("labmute").addEventListener("click",toggleMute);
}
