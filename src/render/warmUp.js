/* Gets a scene ready to draw a little at a time. Asking the graphics card for every shader in one frame
   can hold it up for seconds, and a browser that finds its card frozen shuts 3D graphics down. So nothing
   is drawn until the shaders are there, and they are asked for a few at a time. */
import { camera, renderer, scene } from "./renderer.js";
import { $ } from "../core/utils";

var FEW=4, LONGEST=25000;
var run=0, busy=false;

export function warming(){ return busy; }
function pause(ms){ return new Promise(function(r){ setTimeout(r,ms); }); }

/* one of each kind: the same material on the same sort of mesh needs only one shader */
function kinds(){
  var seen={}, out=[];
  scene.traverseVisible(function(o){
    if (!o.material||!(o.isMesh||o.isPoints||o.isLine||o.isSprite)) return;
    var a=o.geometry&&o.geometry.attributes||{};
    [].concat(o.material).forEach(function(m){
      var k=[m.uuid,!!o.isInstancedMesh,!!o.isSkinnedMesh,!!o.receiveShadow,!!a.color,!!a.uv,!!a.normal].join();
      if (!seen[k]){ seen[k]=true; out.push(o); }
    });
  });
  return out;
}
function pictures(list){
  var out=new Set();
  list.forEach(function(o){
    [].concat(o.material).forEach(function(m){
      for (var k in m){ var t=m[k]; if (t&&t.isTexture&&!t.isRenderTargetTexture&&t.image&&t.image.width) out.add(t); }
    });
  });
  return Array.from(out);
}
/** Prepares whatever is visible now. `warming()` is true until it is done; a newer call takes over. */
export async function warmUp(first){
  var me=++run, end=performance.now()+LONGEST; busy=true;
  $("warming").classList.remove("hidden");
  function go(){ return me===run&&performance.now()<end; }
  if (first){                                              /* a map that has to be fetched before it can be drawn */
    try{ await first(); }
    catch(e){ console.warn("Map not loaded:",e); if (me===run){ busy=false; $("warming").classList.add("hidden"); } throw e; }
    end=performance.now()+LONGEST;
  }
  try{
    await pause(0);
    /* the sky lights everything: shaders made before it arrives would all have to be made again */
    var sky=scene.background;
    if (sky&&sky.isTexture) for (var t=performance.now()+8000;go()&&!(sky.image&&scene.environment&&scene.environment.userData.ready)&&performance.now()<t;) await pause(40);
    var list=kinds();
    for (var i=0;i<list.length&&go();i+=FEW)
      await Promise.race([Promise.all(list.slice(i,i+FEW).map(function(o){ return renderer.compileAsync(o,camera,scene); })),pause(4000)]);
    var pics=pictures(list);
    for (var j=0;j<pics.length&&go();j++){ renderer.initTexture(pics[j]); if (j%4===3) await pause(8); }
  }catch(e){ console.warn("Warm-up stopped:",e); }
  if (me!==run) return;
  busy=false; $("warming").classList.add("hidden");
}
