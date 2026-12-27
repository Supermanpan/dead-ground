/* Weathered materials for the world. Each surface is a pair of pictures: colour, and relief with
   roughness in the blue channel. They are laid on in metres straight from the position in the world, so
   walls and floors need no texture coordinates and never stretch. Pictures load when first asked for;
   until then a surface shows its average colour. */
import * as THREE from "three";

var files=import.meta.glob("../assets/surfaces/*.webp",{eager:true,query:"?url",import:"default"});
/* metres covered by one picture, the colour to show before it arrives, and its average brightness */
var INFO={brick:[2.4,0x6f4434,0.082],plaster:[3,0xb4ad9f,0.394],concrete:[3,0x77756e,0.194],asphalt:[4,0x2a2a2c,0.029],rust:[2,0x5a3722,0.057],pavers:[2.4,0x77736a,0.185],
  cobble:[2,0x6b6258,0.098],rooftile:[2,0x8a4830,0.081],sandstone:[3.2,0xb5986a,0.245],mudbrick:[2.4,0xa8835a,0.231],sand:[4,0xbd9b64,0.328],flagstone:[3,0xa18b66,0.220],
  planks:[1.6,0x6b543e,0.088],temple:[4,0x6f6b5e,0.110],slab:[4,0x7d786a,0.143],jungle:[4,0x4a4428,0.044],rock:[3,0x6a665b,0.091],bark:[1.6,0x574632,0.049]};
var pictures={}, wet=[], sky=null, loader=new THREE.TextureLoader(), blank=null;

function picture(file,color){
  if (pictures[file]) return pictures[file];
  if (!blank){ blank=new THREE.DataTexture(new Uint8Array([128,128,230,255]),1,1); blank.needsUpdate=true; }
  var slot=pictures[file]={value:color?fill(color):blank};
  var url=files["../assets/surfaces/"+file+".webp"];
  if (url&&typeof document!=="undefined") loader.load(url,function(t){
    t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8; if (color) t.colorSpace=THREE.SRGBColorSpace;
    slot.value=t;
  });
  return slot;
}
function fill(color){
  var t=new THREE.DataTexture(new Uint8Array([color>>16&255,color>>8&255,color&255,255]),1,1);
  t.colorSpace=THREE.SRGBColorSpace; t.needsUpdate=true; return t;
}

var rand=null;
function randomBlock(){
  if (rand) return rand;
  var n=32*32*32, d=new Uint8Array(n), a=20261225;
  for (var i=0;i<n;i++){ a=(Math.imul(a,1664525)+1013904223)|0; d[i]=a>>>24; }
  var t=new THREE.Data3DTexture(d,32,32,32); t.format=THREE.RedFormat; t.unpackAlignment=1;
  t.minFilter=t.magFilter=THREE.LinearFilter; t.wrapS=t.wrapT=t.wrapR=THREE.RepeatWrapping; t.needsUpdate=true;
  return rand={value:t};
}

var HEAD=[
  "varying vec3 vSurfP; varying vec3 vSurfN;",
  "uniform sampler2D surfC, surfN, underC, underN; uniform vec4 surfA, surfB; uniform vec3 surfDirt; uniform float surfMean;",
  /* a small block of random numbers that repeats: one look-up where working them out would take eight */
  "uniform highp sampler3D surfRand;",
  "float surfNoise(vec3 x){ vec3 i=floor(x), f=fract(x); return textureLod(surfRand,(i+f*f*(3.0-2.0*f)+0.5)/32.0,0.0).r; }",
  "vec3 surfCol, surfNor; float surfRough;"
].join("\n");
var BODY=[
  "{ vec3 N=normalize(vSurfN)*(gl_FrontFacing?1.0:-1.0), P=vSurfP, a=abs(N), T, B; vec2 st;",
  "  if (a.y>0.72){ T=vec3(1,0,0); B=vec3(0,0,-1); st=vec2(P.x,-P.z); }",
  "  else {",
  "#ifdef SURF_ROUND",
  "    float alongX=step(a.z,a.x); T=vec3((1.0-alongX)*(step(0.0,N.z)*2.0-1.0),0.0,alongX*(1.0-step(0.0,N.x)*2.0));",
  "#else",
  "    T=normalize(vec3(N.z,0,-N.x));",
  "#endif",
  "    B=vec3(0,1,0); st=vec2(dot(P,T),P.y); }",
  "  vec2 uvA=st*surfA.x;",
  "#ifdef SURF_TURN",
  "  uvA=uvA.yx;",
  "#endif",
  "  vec3 c=texture2D(surfC,uvA).rgb, n=texture2D(surfN,uvA).rgb;",
  /* a second, much larger copy breaks up the repeats */
  "  const vec3 L=vec3(0.33); float far=dot(texture2D(surfC,uvA*0.137+0.31).rgb,L);",
  "  float big=surfNoise(P*0.31+7.0)*0.6+surfNoise(P*1.13)*0.4;",
  "  c*=mix(1.0,clamp(far/surfMean,0.55,1.6),0.45)*(0.80+0.40*big);",
  "  vec2 rel=n.xy*2.0-1.0; float rough=n.z;",
  "#ifdef SURF_LAP",                                     /* overlapping boards */
  "  float lap=fract(P.y/0.19), up=step(a.y,0.5); c*=1.0-up*(0.55*smoothstep(0.86,1.0,lap)+0.12*lap); rel.y-=up*0.35*smoothstep(0.8,1.0,lap);",
  "#endif",
  "#ifdef SURF_GRID",                                    /* tiles with joints between them */
  "  vec2 cell=abs(fract(st/0.42)-0.5); float joint=smoothstep(0.482,0.494,max(cell.x,cell.y)); vec2 one=floor(st/0.42);",
  "  c*=(1.0-0.5*joint)*(0.9+0.2*surfNoise(vec3(one*0.37,1.0))); rough=mix(rough*0.72,0.95,joint);",
  "#endif",
  "#ifdef SURF_UNDER",
  "  vec2 uvB=st*surfA.y; float fine=surfNoise(P*9.0)*0.07+surfNoise(P*27.0)*0.035;",
  "  float gone=surfNoise(P*vec3(0.42,0.55,0.42)+surfA.w)*0.62+surfNoise(P*1.9+surfA.w)*0.38+fine-surfA.z+0.10*exp(-max(P.y,0.0)*0.9);",
  "  float k=smoothstep(0.0,0.012,gone); vec3 cb=texture2D(underC,uvB).rgb*0.92/max(diffuseColor.rgb,vec3(0.12)), nb=texture2D(underN,uvB).rgb;",
  "  float lip=smoothstep(0.05,0.0,gone)*k; cb*=1.0-0.55*lip; c*=1.0-0.25*smoothstep(-0.035,0.0,gone);",
  "  c=mix(c,cb,k); rel=mix(rel,nb.xy*2.0-1.0,k); rough=mix(rough,nb.z,k);",
  "#endif",
  "  float dirt=surfB.x*smoothstep(0.35,0.75,surfNoise(P*vec3(0.9,0.35,0.9)+3.0)+0.55*exp(-max(P.y-surfB.w,0.0)*1.3)*step(a.y,0.7));",
  "  c=mix(c,c*surfDirt,dirt);",
  /* rain has run down the walls for years */
  "  float run=smoothstep(0.52,0.80,surfNoise(vec3(P.x*2.6,P.y*0.16,P.z*2.6)))*(0.45+0.55*surfNoise(vec3(P.x*11.0,P.y*0.5,P.z*11.0)))*step(a.y,0.5);",
  "  c*=1.0-0.55*surfB.x*run;",
  "#ifdef SURF_WET",
  "  float w=surfNoise(vec3(P.x,0.0,P.z)*0.16+11.0)*0.65+surfNoise(vec3(P.x,0.0,P.z)*0.7)*0.35, pool=smoothstep(surfB.y,surfB.y+0.05,w)*step(0.7,a.y);",
  "  float damp=smoothstep(surfB.y-0.22,surfB.y,w)*step(0.7,a.y); c*=1.0-0.42*damp-0.22*pool; rough=mix(mix(rough,0.55,damp),0.06,pool); rel*=1.0-0.96*pool;",
  "#endif",
  "  rel*=surfB.z; surfNor=normalize(T*rel.x+B*rel.y+N*sqrt(max(1.0-dot(rel,rel),0.05))); surfCol=c; surfRough=clamp(rough,0.05,1.0); }"
].join("\n");

/** Turns a standard material into a surface. Its own colour stays as a tint.
    o: under (what shows where it has fallen off), bare (0..1, how much has), size, dirt, dirtColor, wet, relief, round (for
    posts and rocks), turn (grain the other way), lit (self-light), seed, floor (height the grime starts from). */
export function dress(m,name,o){
  o=o||{};
  var info=INFO[name], under=o.under&&INFO[o.under];
  /* the average brightness is listed above: reading it from the smallest copy of the picture, at one fixed
     point for every pixel, is the kind of thing that upsets graphics drivers */
  var uniforms={surfMean:{value:info[2]},surfRand:randomBlock(),surfC:picture(name+"_c",info[1]),surfN:picture(name+"_n"),underC:under?picture(o.under+"_c",under[1]):{value:null},underN:under?picture(o.under+"_n"):{value:null},
    surfA:{value:new THREE.Vector4(1/(o.size||info[0]),under?1/under[0]:1,1-(o.bare===undefined?0.4:o.bare),o.seed||0)},
    surfB:{value:new THREE.Vector4(o.dirt===undefined?0.5:o.dirt,1-(o.wet||0),o.relief===undefined?1:o.relief,o.floor||0)},
    surfDirt:{value:new THREE.Color(o.dirtColor===undefined?0x7d7466:o.dirtColor)}};
  m.map=m.bumpMap=m.emissiveMap=null; m.roughness=1; m.metalness=o.metal||0; m.userData.surface=[name,o];
  if (o.lit!==undefined) m.emissive.setHex(o.lit);
  var defs=(under?"#define SURF_UNDER\n":"")+(o.wet?"#define SURF_WET\n":"")+(o.round?"#define SURF_ROUND\n":"")+(o.turn?"#define SURF_TURN\n":"")+(o.lap?"#define SURF_LAP\n":"")+(o.grid?"#define SURF_GRID\n":"");
  m.onBeforeCompile=function(s){
    Object.assign(s.uniforms,uniforms);
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 vSurfP; varying vec3 vSurfN;")
      .replace("#include <project_vertex>",["#include <project_vertex>","{ vec4 sp=vec4(transformed,1.0); vec3 sn=objectNormal;","#ifdef USE_INSTANCING","sp=instanceMatrix*sp; sn=mat3(instanceMatrix)*sn;","#endif",
        "vSurfP=(modelMatrix*sp).xyz; vSurfN=normalize(mat3(modelMatrix)*sn); }"].join("\n"));
    s.fragmentShader=defs+s.fragmentShader.replace("#include <common>","#include <common>\n"+HEAD)
      .replace("#include <map_fragment>",BODY+"\ndiffuseColor.rgb*=surfCol;")
      .replace("#include <roughnessmap_fragment>","float roughnessFactor=roughness*surfRough;")
      .replace("#include <normal_fragment_maps>","normal=normalize((viewMatrix*vec4(surfNor,0.0)).xyz);")
      .replace("#include <emissivemap_fragment>","totalEmissiveRadiance*=surfCol*2.0;");
  };
  m.customProgramCacheKey=function(){ return "surface"+defs; };
  if (o.wet){ wet.push(m); m.envMap=sky; m.envMapIntensity=0.9; }
  m.needsUpdate=true;
  return m;
}
/** A tint that takes a surface's own colour away, so that vertex colours come out as they were chosen. */
export function neutral(name,k){ var c=new THREE.Color(INFO[name][1]); return new THREE.Color(k/c.r,k/c.g,k/c.b); }
/** A sheet of painted pictures. */
export function atlas(name){
  var t=loader.load(files["../assets/surfaces/"+name+".webp"]); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; t.flipY=false; return t;
}
/** Leaves, fronds and grass: pictures with holes in them ("bough", "fern", "vine", "palm", "grass"). Bullets pass. */
export function foliage(name,o){
  var t=loader.load(files["../assets/surfaces/leaf_"+name+".webp"]);
  t.colorSpace=THREE.SRGBColorSpace; t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8;
  var m=new THREE.MeshStandardMaterial(Object.assign({map:t,alphaTest:0.45,alphaToCoverage:true,side:THREE.DoubleSide,roughness:0.78,emissive:0x24301a,emissiveMap:t},o));
  m.userData.noShot=true;
  /* both sides are lit alike, so a crown shades as one round shape */
  m.onBeforeCompile=function(s){ s.fragmentShader=s.fragmentShader.replace("#include <normal_fragment_begin>",THREE.ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0","1.0")); };
  m.customProgramCacheKey=function(){ return "foliage"; };
  return m;
}
/** Slow water: a dark colour, and ripples that `tick(dt)` moves along. */
export function water(color){
  var t=loader.load(files["../assets/surfaces/water_n.webp"]); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8;
  var m=new THREE.MeshStandardMaterial({color:color,roughness:0.07,metalness:0,normalMap:t,normalScale:new THREE.Vector2(0.55,0.55),transparent:true,opacity:0.87,envMapIntensity:1.3});
  return {mat:m,tick:function(dt){ t.offset.x-=dt*0.035; t.offset.y+=dt*0.008; }};
}
var skies={};
/** A painted sky ("village", "dune", "jungle" or "city") for the background and for reflections. */
export function skyPicture(name){
  if (skies[name]) return skies[name];
  var t=skies[name]=loader.load(files["../assets/surfaces/sky_"+name+".webp"]);
  t.mapping=THREE.EquirectangularReflectionMapping; t.colorSpace=THREE.SRGBColorSpace;
  return t;
}
var glows={};
/** A small copy of a sky for lighting and reflections. three.js blurs a reflection picture on the graphics card with
    hundreds of samples for every point: from the full-size sky that is a very heavy burst of work, from this very little. */
export function skyGlow(sky){
  if (glows[sky.uuid]) return glows[sky.uuid];
  var c=document.createElement("canvas"); c.width=256; c.height=128;
  var t=glows[sky.uuid]=new THREE.CanvasTexture(c);
  t.mapping=THREE.EquirectangularReflectionMapping; t.colorSpace=THREE.SRGBColorSpace;
  (function copy(){
    if (!sky.image||!sky.image.width){ setTimeout(copy,40); return; }
    c.getContext("2d").drawImage(sky.image,0,0,256,128); t.needsUpdate=true; t.userData.ready=true;
  })();
  return t;
}
/** What the puddles mirror from now on. */
export function mirrorSky(t){ sky=t; wet.forEach(function(m){ m.envMap=t; m.needsUpdate=true; }); }
/** A copy that keeps its pictures; three.js leaves them behind when it clones. */
export function copySurface(m,tint){
  var c=m.clone(); if (tint!==undefined) c.color.setHex(tint);
  return dress(c,m.userData.surface[0],m.userData.surface[1]);
}
/** The surface, tinted so that on average it comes out as `color`. */
export function tinted(name,color,o){
  var m=surface(name,color,o), mean=new THREE.Color(INFO[name][1]), c=m.color;
  c.setRGB(Math.min(2.2,c.r/mean.r),Math.min(2.2,c.g/mean.g),Math.min(2.2,c.b/mean.b));
  return m;
}
/** A new surface material. `tint` multiplies the picture; 0xffffff leaves it as painted. */
export function surface(name,tint,o){
  return dress(new THREE.MeshStandardMaterial(Object.assign({color:tint===undefined?0xffffff:tint},o&&o.mat)),name,o);
}
