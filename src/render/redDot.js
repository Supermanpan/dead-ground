/* The red dot sight: where it sits on each gun, and the dot itself, which stays on the point you aim at
   and is only seen through the glass. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { NET } from "../net/common.js";
import { gunModels, viewmodel } from "./guns.js";
import { partsOf } from "./models.js";
import ANCHORS from "./gunAnchors.json";

var SIZE=1.2, GLASS=0.036*SIZE, HOLE=0.0176*SIZE, EYE=-0.23;
/* [top of the gun, how far back, middle of the glass], clear of the sights each gun already has */
var AT={
  rifle:[0.052,-0.05,0.114], smg:[0.034,-0.02,0.108], shotgun:[0.052,-0.02,0.097], lmg:[0.082,-0.05,0.13], launcher:[0.062,0,0.15],
  pistol:[0.06,0,0.108], p250:[0.06,0,0.108], fiveseven:[0.055,0,0.103], cz75:[0.052,0,0.1], deagle:[0.08,-0.05,0.128], r8:[0.068,-0.03,0.118],
  ump45:[0.043,0,0.103], mp9:[0.0485,-0.02,0.107], mp7:[0.0525,-0.01,0.111], bizon:[0.0425,-0.03,0.115], p90:[0.1,-0.072,0.15],
  mag7:[0.042,-0.02,0.092], xm1014:[0.052,-0.03,0.11], negev:[0.064,-0.03,0.13], famas:[0.104,-0.05,0.156], m4a1s:[0.094,-0.03,0.142], m4a4:[0.043,-0.01,0.132]
};
/* the measured guns say themselves where their rail is; the glass sits just clear of their own sights */
Object.keys(AT).forEach(function(id){ var a=ANCHORS[id]; if (a) AT[id]=[a.top,a.dot,Math.max(a.top+0.048,a.sight+0.036)]; });
export function takesRedDot(w){ return !w.scope&&!!AT[w.id]; }
/* A scope bought for this gun wins, and a second pistol leaves no hand to aim with. */
export function redDotOn(w){
  if (!S.G||!takesRedDot(w)||S.G.scopes[w.id]||(w.id==="pistol"&&S.G.stats.akimbo>0)) return false;
  if (S.ffa&&S.ffa.df) return !!S.ffa.df.dot[NET.myId||"p0"];
  return !!S.G.redDot;
}
var made=new Map(), dot=null, shape=null, metal=null;
function build(gm,id){
  var a=AT[id], g=new THREE.Group(), foot=a[2]-GLASS, parts=partsOf("greddot");
  if (!parts.body) return null;
  if (!shape){ shape=parts.body.geometry; metal=parts.body.material; }
  var m=new THREE.Mesh(shape,metal); m.scale.setScalar(SIZE); g.add(m);
  if (foot-a[0]>0.001){                                   /* a riser down to the gun */
    var h=foot-a[0]+0.004, r=new THREE.Mesh(new THREE.BoxGeometry(0.02,h,0.042),new THREE.MeshStandardMaterial({color:0x17191c,metalness:0.8,roughness:0.5}));
    r.position.y=-h/2+0.002; g.add(r);
  }
  var glass=new THREE.Mesh(new THREE.CircleGeometry(HOLE*1.01,28),new THREE.MeshBasicMaterial({color:0x9fc4ff,transparent:true,opacity:0.05,depthWrite:false,side:THREE.DoubleSide}));
  glass.position.y=GLASS; g.add(glass);
  g.position.set(0,foot,a[1]); gm.group.add(g);
  g.userData.extra=true;      /* left out of pictures and of what others see: see snapshots and bodies */
  g.userData.ads=new THREE.Vector3(0,-a[2],EYE-a[1]);
  return g;
}
/* Shows or hides it on the gun in hand. Returns where that gun goes when you aim through it. */
export function showRedDot(gm,w){
  var on=redDotOn(w), g=made.get(gm);
  if (on&&!g){ g=build(gm,w.id); if (g) made.set(gm,g); }
  if (g) g.visible=on;
  return on&&g?g.userData.ads:null;
}
var at=new THREE.Vector3();
export function placeDot(gm,ads){
  if (!dot){
    dot=new THREE.Mesh(new THREE.CircleGeometry(0.0014,18),new THREE.MeshBasicMaterial({color:0xff2a1a,depthTest:false,transparent:true,toneMapped:false}));
    dot.renderOrder=20; viewmodel.add(dot);
  }
  var g=made.get(gm);
  dot.visible=false;
  if (!g||!g.visible||ads<0.05) return;
  gm.group.updateMatrix(); at.set(0,g.position.y+GLASS,g.position.z).applyMatrix4(gm.group.matrix);
  /* always straight ahead of the eye, so it shows where the bullet goes; hidden once it leaves the glass */
  if (Math.hypot(at.x,at.y)>HOLE) return;
  dot.position.set(0,0,at.z); dot.visible=true;
}
/* For the tests: is it on the gun in hand, and can the dot be seen? */
export function redDotState(){ var g=made.get(gunModels[S.G.weapon]); return {on:!!g&&g.visible,seen:!!dot&&dot.visible}; }
