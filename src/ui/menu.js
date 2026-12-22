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
  /* leaving mid-run throws the run away, so ask for a second click */
  var xb=$("exitbtn"), armed=0;
  xb.addEventListener("click",function(){
    if (Date.now()-armed<3000){ armed=0; xb.textContent="Exit to menu"; exitToMenu(); return; }
    armed=Date.now(); xb.textContent="Click again to end run";
    setTimeout(function(){ if (Date.now()-armed>=2900) xb.textContent="Exit to menu"; },3000);
  });
  buildMetaUI();
})();
}
