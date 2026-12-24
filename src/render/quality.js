/* Keeps the frame rate steady: lowers the render resolution when frames run long, and
   raises it again when there is room. */
import { renderer } from "./renderer.js";

var STEPS=[1,0.85,0.72,0.6];
var step=0, slow=0, count=0, total=0, frameNo=0;

function apply(){
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6)*STEPS[step]);
}
/* Call once a frame with the real frame time in seconds. */
export function tuneQuality(seconds){
  /* the shadow map covers the whole city: redraw it every other frame */
  renderer.shadowMap.autoUpdate=false;
  if (frameNo++%2===0) renderer.shadowMap.needsUpdate=true;
  if (seconds>0.5) return;               /* a tab coming back, not a slow frame */
  count++; total+=seconds;
  if (total<2) return;
  var mean=total/count; count=0; total=0;
  if (mean>1/48&&step<STEPS.length-1){ step++; slow=0; apply(); }
  else if (mean<1/58&&step>0){ if (++slow>=4){ step--; slow=0; apply(); } }
  else slow=0;
}
export function qualityStep(){ return step; }
