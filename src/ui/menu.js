import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { buildMetaUI, meta, saveMeta } from "../game/meta.js";
import { NET } from "../net/common.js";
import { netLeaveSession } from "../net/session.js";
import { menuZombies, spawnMenuZombies } from "../game/flow.js";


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
  if (mb) mb.addEventListener("click",function(){
    if (NET.mode!=="solo") netLeaveSession(true);
    $("gameover").classList.add("hidden");
    $("start").classList.remove("hidden");
    S.inMenu=true; buildMetaUI();
    if (!menuZombies.length) spawnMenuZombies();
  });
  buildMetaUI();
})();
}
