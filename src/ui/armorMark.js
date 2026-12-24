/* A shield by the crosshair: your shot hit armour. */
import { $ } from "../core/utils";

var timer;
export function showArmorMark(){
  var m=$("armormark");
  m.classList.remove("on"); void m.offsetWidth; m.classList.add("on");
  clearTimeout(timer);
  timer=setTimeout(function(){ m.classList.remove("on"); },450);
}
