import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { MIXER_KEYS, applyMixer, applyMute, audio, mixer, resetMixer, setMixer } from "../audio/engine.js";
import { gunSoundSel, previewGun, sfx, syncMuteButtons } from "../audio/gunSounds.js";
import { previewMenuMusic } from "../audio/menuMusic.js";
import { toggleMute } from "../input/input.js";


/* ============================== volume mixer UI ============================== */
export function syncMixerUI(){
  MIXER_KEYS.forEach(function(key){
    var sl = $("mix-" + key), val = $("mixval-" + key);
    if (!sl || !val) return;
    sl.value = mixer[key];
    val.textContent = mixer[key] + "%";
    /* filled portion + white tick at 100% (two-thirds along a 0-150 track) */
    var fill = (mixer[key] / 150 * 100).toFixed(1);
    sl.style.setProperty("--track",
      "linear-gradient(90deg, transparent calc(66.67% - 1px), " +
        "rgba(255,255,255,.65) calc(66.67% - 1px), rgba(255,255,255,.65) calc(66.67% + 1px), " +
        "transparent calc(66.67% + 1px)), " +
      "linear-gradient(90deg, #c92e22 0%, #ffb04e " + fill + "%, " +
        "rgba(255,255,255,.16) " + fill + "%)");
  });
}
export function openMixer(){
  audio(); /* click is a gesture: build/resume the graph so tests are live */
  applyMixer();
  syncMixerUI(); syncMuteButtons();
  $("mixer").classList.remove("hidden");
  var panel = $("mixer").querySelector(".panel");
  if (panel) panel.scrollTop = 0;
}
export function closeMixer(){ $("mixer").classList.add("hidden"); }
export function mixerTest(key){
  audio();
  if (S.muted){ S.muted = false; applyMute(); syncMuteButtons(); }
  if (key === "guns") previewGun("rifle", gunSoundSel.rifle);
  else if (key === "fx"){
    sfx.zap();
    setTimeout(function(){ sfx.ignite(); }, 160);
    setTimeout(function(){ sfx.voidProc(); }, 380);
  } else if (key === "zombies"){
    sfx.groan(0.16);
    setTimeout(function(){ sfx.hit(); }, 280);
  } else if (key === "music") previewMenuMusic();
  else if (key === "ui"){
    sfx.pickup();
    setTimeout(function(){ sfx.xp(); }, 240);
  }
}

/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initUiMixer() {
document.querySelectorAll(".mixslider").forEach(function(sl){
  sl.addEventListener("input", function(){
    setMixer(sl.getAttribute("data-mix"), parseFloat(sl.value) || 0);
  });
});
document.querySelectorAll("[data-mixtest]").forEach(function(b){
  b.addEventListener("click", function(){
    mixerTest(b.getAttribute("data-mixtest"));
    b.blur();
  });
});
$("mixbtn1").addEventListener("click", openMixer);
$("mixbtn3").addEventListener("click", openMixer);
$("mixclose").addEventListener("click", closeMixer);
$("mixmute").addEventListener("click", toggleMute);
$("mixreset").addEventListener("click", function(e){
  resetMixer();
  if ($("mixstatus") && !S.muted)
    $("mixstatus").innerHTML = "<b>Reset</b> — all channels back to 100%.";
  if (e.currentTarget) e.currentTarget.blur();
});
syncMixerUI();
}
