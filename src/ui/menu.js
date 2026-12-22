import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { buildMetaUI, meta, saveMeta } from "../game/meta.js";
import { exitToMenu } from "../game/flow.js";


/** Runs this module's start-up statements. Called once, in order, by main.js. */
export function initUiMenu() {
/* FOV slider + menu button wiring */
(function(){
  var sl=$("fovslider");
  if (sl){
    sl.value=S.baseFov; $("fovval").textContent=S.baseFov+"°";
    sl.addEventListener("input",function(){
      S.baseFov=parseInt(sl.value,10)||74;
      meta.fov=S.baseFov; saveMeta();
      $("fovval").textContent=S.baseFov+"°";
    });
  }
  var mb=$("menubtn");
  if (mb) mb.addEventListener("click",exitToMenu);
  /* leaving mid-run throws the run away, so ask for a second click;
     opening the pause menu again (showPause) disarms it */
  var xb=$("exitbtn");
  xb.addEventListener("click",function(){
    if (xb.dataset.armed){ exitToMenu(); return; }
    xb.dataset.armed="1"; xb.textContent="Click again to end run";
  });
  buildMetaUI();
})();
}
