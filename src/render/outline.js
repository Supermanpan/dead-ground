/* Coloured rim around enemies while aiming. Each body part gets a back-face shell
   pushed out along its normals by a fixed number of screen pixels, so the line
   stays visible at range. It is depth tested: it never shows through walls. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { NET } from "../net/common.js";
import { sameTeam } from "../modes/defuse.js";

export var OUTLINE_COLORS=["#ffee00","#00f0ff","#39ff14","#ff2bd6","#ff3b30","#ffffff"];
var KEY="deadground-outline", PIXELS=3.5;
export var outlineSetting={color:OUTLINE_COLORS[0],on:false};
try{
  var saved=JSON.parse(localStorage.getItem(KEY)||"null");
  if (saved&&/^#[0-9a-f]{6}$/i.test(saved.color)) outlineSetting.color=saved.color;
  if (saved) outlineSetting.on=saved.on!==false;
}catch(e){}

var uniforms={uPx:{value:new THREE.Vector2(PIXELS*2/1280,PIXELS*2/720)}};
var material=new THREE.MeshBasicMaterial({color:outlineSetting.color,side:THREE.BackSide,fog:false,toneMapped:false});
material.onBeforeCompile=function(shader){
  shader.uniforms.uPx=uniforms.uPx;
  shader.vertexShader="uniform vec2 uPx;\n"+shader.vertexShader.replace("#include <project_vertex>",
    "#include <project_vertex>\n"+
    "vec3 rimN=normalize(normalMatrix*normal);\n"+
    "vec2 rimD=(projectionMatrix*vec4(rimN,0.0)).xy;\n"+
    "if (dot(rimD,rimD)>1e-8) gl_Position.xy+=normalize(rimD)*uPx*gl_Position.w;");
};

export function setOutline(color,on){
  if (color) outlineSetting.color=color;
  outlineSetting.on=on!==false;
  material.color.set(outlineSetting.color);
  try{ localStorage.setItem(KEY,JSON.stringify(outlineSetting)); }catch(e){}
}
function shells(root){
  if (root.userData.shells) return root.userData.shells;
  var parts=[];
  root.traverse(function(o){ if (o.isMesh&&o.geometry.attributes.normal) parts.push(o); });
  root.userData.shells=parts.map(function(m){
    var s=new THREE.Mesh(m.geometry,material);
    s.visible=false; m.add(s); return s;
  });
  return root.userData.shells;
}
function show(root,on){
  if (!on&&!root.userData.shells) return;
  if (root.userData.rimOn===on) return;
  root.userData.rimOn=on;
  shells(root).forEach(function(s){ s.visible=on; });
}
export function updateOutlines(){
  if (!S.G) return;
  var aiming=outlineSetting.on&&S.G.ads>0.5;
  uniforms.uPx.value.set(PIXELS*2/window.innerWidth,PIXELS*2/window.innerHeight);
  S.G.zombies.forEach(function(z){ show(z.mesh.group,aiming&&!z.dead); });
  Object.keys(NET.avatars).forEach(function(id){
    var enemy=S.gameMode==="ffa"||(S.gameMode==="defuse"&&!sameTeam(id,NET.myId||"p0"));
    show(NET.avatars[id].group,aiming&&enemy);   /* team-mates get no rim */
  });
}
