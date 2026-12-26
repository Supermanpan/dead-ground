/* What the player sees when the browser will not draw in 3D, or stops doing so. */
import { $ } from "../core/utils";

export function graphicsHelp(stopped){
  $("nogfxwhy").textContent=stopped?"The graphics stopped working":"Your browser has 3D graphics switched off";
  $("nogfx").classList.remove("hidden");
  if (document.pointerLockElement) document.exitPointerLock();
}
export function initGraphicsHelp(){ $("nogfxreload").addEventListener("click",function(){ location.reload(); }); }
