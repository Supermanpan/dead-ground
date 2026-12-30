/* A map that is one big mesh: Dust 2 and Mirage, from the map files (tools/csmap made the .glb out of them). It is fetched when a match on it starts. */
import * as THREE from "three";
import { canvasTex, glowSprite } from "../render/textures.js";
import { scene } from "../render/renderer.js";
import { loadModels, rawModel } from "../render/models.js";
import { meshBottom } from "../world/walkMesh.js";
import * as dust2 from "./dust2Layout";
import * as mirage from "./mirageLayout";

/* The baked picture also knows where the sun can never reach (green), so that no light creeps in at the corners of a tunnel. */
var SUNLIGHT="getDirectionalLightInfo( directionalLight, directLight );";
function onlyWhereTheSunIs(shader){
  var chunk=THREE.ShaderChunk.lights_fragment_begin;
  if (chunk.indexOf(SUNLIGHT)<0) return;
  shader.fragmentShader=shader.fragmentShader.replace("#include <lights_fragment_begin>","#ifdef USE_AOMAP\nfloat sunHere=texture2D(aoMap,vAoMapUv).g;\n#else\nfloat sunHere=1.0;\n#endif\n"+chunk.replace(SUNLIGHT,SUNLIGHT+" directLight.color*=sunHere;"));
}
/* `id` is the model, L its plan, `lit` the materials that are lamps. */
function meshMap(id,L,lit){
  var built=null;
  return function(){
    if (built) return built;
    var group=new THREE.Group(), marks=new THREE.Group(), ready=null;
    group.visible=false; scene.add(group); group.add(marks);
    function furnish(){
      var map=rawModel(id); if (!map) throw new Error("The map "+id+" is not here");
      map.traverse(function(o){
        if (!o.isMesh) return;
        var m=o.material; o.castShadow=o.receiveShadow=true;
        m.shadowSide=THREE.DoubleSide; m.aoMapIntensity=1; m.onBeforeCompile=onlyWhereTheSunIs; m.customProgramCacheKey=function(){ return "meshmap"; };
        [m.map,m.normalMap].forEach(function(t){ if (t) t.anisotropy=8; });
        if (lit.indexOf(m.name)<0){ m.emissive.setHex(0); m.emissiveMap=null; }      /* the shade is baked: nothing glows by itself */
        else m.emissiveIntensity=2.2;
        /* a soft warm light round every lamp */
        if (lit.indexOf(m.name)>=0) lamps(o.geometry).forEach(function(p){ var s=glowSprite("rgba(255,214,150,.9)",2.6,0.4); s.position.copy(p); group.add(s); });
      });
      group.add(map);
      ["A","B"].forEach(function(name){                         /* letters over the sites, only in defusal */
        var s=L.SITES[name], x=L.cellX((s[0]+s[2])/2), z=L.cellZ((s[1]+s[3])/2);
        var tex=canvasTex(128,128,function(g){
          g.clearRect(0,0,128,128); g.fillStyle="#e2492c"; g.font="900 104px Arial, sans-serif"; g.textAlign="center"; g.textBaseline="middle"; g.fillText(name,64,70);
        });
        var letter=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true}));
        letter.userData.over=[x,z]; letter.scale.setScalar(2.4); marks.add(letter);
      });
    }
    built={group:group,marks:marks,obstacles:[],platforms:[],ramps:[],mesh:true,
      ready:function(){ if (!ready) ready=loadModels(id).then(furnish).catch(function(e){ ready=null; throw e; }); return ready; },
      /* its floors can be asked for now */
      walkable:function(){ L.useFloors(meshBottom); marks.children.forEach(function(s){ var p=s.userData.over; s.position.set(p[0],L.floorAt(p[0],p[1])+5,p[1]); }); },
      within:L.within};
    return built;
  };
}
export var buildDust2=meshMap("dust2",dust2,["material_33"]);
export var buildMirage=meshMap("mirage",mirage,["0FIFTIES_LGT2","AFIFTS_LGHT5"]);
/* The middle of each lamp: its triangles, gathered by closeness. */
function lamps(geo){
  var p=geo.attributes.position, out=[];
  for (var i=0;i<p.count;i++){
    var v=new THREE.Vector3().fromBufferAttribute(p,i), near=out.filter(function(o){ return o.at.distanceTo(v)<1.4; })[0];
    if (near){ near.sum.add(v); near.n++; } else out.push({at:v.clone(),sum:v,n:1});
  }
  return out.map(function(o){ return o.sum.divideScalar(o.n); });
}
