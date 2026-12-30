/* Plays the keyframes of reloadMoves.js: the gun's movement, its magazines and two jointed hands. */
import * as THREE from "three";
import { S } from "../core/state.js";
import { gloveMat, gunShine, knuckleMat, sleeveMat, viewmodel } from "./guns.js";
import { MELEE } from "./meleeMoves.js";
import { partsOf } from "./models.js";
import { holdOf } from "./reloadMoves.js";

var V=THREE.Vector3, Q=THREE.Quaternion, M=THREE.Matrix4;
var ZERO=[0,0,0], hands=null, magazines=new Map(), spaces={}, camOffset=[0,0,0];
/* shell-by-shell loading: how far the gun is rolled over, and which gun it is */
var rolled=0, rolledGun=-1, wasLoading=false;

function smooth(t){ return t*t*(3-2*t); }
var EASE={io:smooth,in:function(t){ return t*t*t; },out:function(t){ return 1-Math.pow(1-t,3); }};
function clamp01(v){ return Math.min(1,Math.max(0,v)); }

/* ---------- hands ---------- */
function buildHand(mirror){
  var g=new THREE.Group(), fingers=[];
  function caps(r,l,m,p){ var o=new THREE.Mesh(new THREE.CapsuleGeometry(r,l,3,10),m); o.rotation.x=-Math.PI/2; o.position.z=-l/2; p.add(o); }
  function ball(r,m,p,x,y,z,sx,sy,sz){ var o=new THREE.Mesh(new THREE.SphereGeometry(r,14,10),m); o.position.set(x,y,z); o.scale.set(sx||1,sy||1,sz||1); p.add(o); }
  function joint(p,z){ var j=new THREE.Group(); j.position.z=z; p.add(j); return j; }
  ball(0.04,gloveMat,g,0,0,0.004,1.05,0.52,1.12); ball(0.034,knuckleMat,g,0,0.012,0,0.95,0.42,0.9);
  [[-0.03,0.026,0.019,0.84],[-0.0105,0.031,0.022,0.98],[0.0095,0.032,0.023,1],[0.029,0.029,0.021,0.95]].forEach(function(f,i){
    var a=joint(g,i?-0.036:-0.03); a.position.x=f[0]; a.position.y=0.002; a.rotation.y=-f[0]*4;
    caps(0.0105*f[3],f[1],gloveMat,a); ball(0.0118*f[3],knuckleMat,a,0,0.003,0);
    var b=joint(a,-f[1]); caps(0.0098*f[3],f[2],gloveMat,b);
    var c=joint(b,-f[2]); caps(0.009*f[3],0.015,gloveMat,c);
    fingers.push([a,b,c]);
  });
  var t1=joint(g,0.012); t1.position.x=0.03; t1.position.y=-0.004; caps(0.0135,0.03,gloveMat,t1);
  var t2=joint(t1,-0.03); caps(0.0115,0.022,gloveMat,t2);
  var wrist=new THREE.Mesh(new THREE.CylinderGeometry(0.031,0.028,0.045,16),knuckleMat); wrist.rotation.x=Math.PI/2; wrist.scale.z=0.8; wrist.position.set(0,0.002,0.052); g.add(wrist);
  ball(0.0305,knuckleMat,g,0,0.002,0.07);                    /* fills the joint when the wrist bends */
  var arm=new THREE.Group(), sleeve=new THREE.Mesh(new THREE.CylinderGeometry(0.034,0.05,1,18,1),sleeveMat); arm.add(sleeve);
  var cuff=new THREE.Mesh(new THREE.TorusGeometry(0.0335,0.006,8,20),sleeveMat); cuff.rotation.x=Math.PI/2; cuff.position.y=-0.03; arm.add(cuff);
  if (mirror) g.scale.x=-1;
  viewmodel.add(g); viewmodel.add(arm);
  return {g:g,arm:arm,sleeve:sleeve,length:1,fingers:fingers,thumb:[t1,t2],curl:function(c,th){
    fingers.forEach(function(f,i){ var k=c*(1+(1.5-i)*0.05); f[0].rotation.x=-k*1.05; f[1].rotation.x=-k*1.35; f[2].rotation.x=-k*0.8; });
    t1.rotation.set(-0.15-th*0.75,-0.95+th*0.55,0); t2.rotation.y=th*0.75;
  }};
}
/* Finger sizes as [thickness, first bone, second bone], for stretching the modelled segments. */
var FINGERS=[[0.84,0.026,0.019],[0.98,0.031,0.022],[1,0.032,0.023],[0.95,0.029,0.021]];
var PIECES=["palm","segA","segB","segC","thA","thB","sleeve"];
/* Sets of arms with the same joints: camouflage (fparms.glb) until your character's own have loaded. */
var OWN={soldier:"fpsoldier",terrorist:"fpterrorist"}, worn=[], asWho="", kept="";
function complete(P){ return P&&PIECES.every(function(n){ return P[n]; })?P:null; }
/** Gives you the arms of your character. Cheap to call every frame. `keep` is for tests: these, whoever you are. */
export function wearArms(who,keep){
  if (keep) kept=who;
  asWho=kept||who;
  worn.forEach(function(o){ var set=o.userData[asWho]||o.userData.camo; if (o.material!==set.material){ o.geometry=set.geometry; o.material=set.material; } });
}
export function armsWorn(){ return Object.keys(OWN).filter(function(who){ return worn.length>0&&worn.every(function(o){ return o.material===(o.userData[who]||0).material; }); })[0]||""; }
/* Swaps the ball-and-capsule hands for the modelled gloves and sleeves. The joints, and so every pose, stay the same. */
export function dressHands(){
  var P=complete(partsOf("fparms")), own={}, sets=[P];
  Object.keys(OWN).forEach(function(who){ if ((own[who]=complete(partsOf(OWN[who])))) sets.push(own[who]); });
  if (!hands||!P) return;
  sets.forEach(function(set){ if (set) PIECES.forEach(function(n){ var m=set[n].material; m.emissive.set(0); m.emissiveMap=null; m.envMap=gunShine; m.envMapIntensity=0.35; }); });
  function wear(joint,name,x,y,z){
    joint.children.filter(function(c){ return c.isMesh; }).forEach(function(c){ joint.remove(c); });
    var o=new THREE.Mesh(P[name].geometry,P[name].material); o.scale.set(x||1,y||1,z||1); joint.add(o);
    o.userData.camo=P[name]; Object.keys(OWN).forEach(function(who){ o.userData[who]=own[who]&&own[who][name]; }); worn.push(o); return o;
  }
  worn=[];
  [hands.left,hands.right].forEach(function(h){
    wear(h.g,"palm");
    h.fingers.forEach(function(f,i){
      var s=FINGERS[i];
      wear(f[0],"segA",s[0],s[0],s[1]/0.031); wear(f[1],"segB",s[0],s[0],s[2]/0.022); wear(f[2],"segC",s[0],s[0],1);
    });
    wear(h.thumb[0],"thA"); wear(h.thumb[1],"thB");
    h.sleeve=wear(h.arm,"sleeve"); h.length=0.7;
  });
  wearArms(asWho);
}
export function buildHands(){ hands={left:buildHand(false),right:buildHand(true)}; }

/* ---------- reading keyframes ---------- */
function segment(keys,t){
  var i=0; while (i<keys.length-1&&keys[i+1].t<=t) i++;
  var a=keys[i], b=keys[Math.min(i+1,keys.length-1)];
  return [a,b,a===b?0:EASE[b.e||"io"](clamp01((t-a.t)/(b.t-a.t)))];
}
/* one flowing line through all the keys, for the big movement of the gun */
function flow(keys,t,f){
  var i=0; while (i<keys.length-1&&keys[i+1].t<=t) i++;
  var a=keys[i], b=keys[i+1];
  if (!b) return a[f];
  var p=keys[i-1]||a, n=keys[i+2]||b, h=b.t-a.t, u=(t-a.t)/h, u2=u*u, u3=u2*u;
  return a[f].map(function(v,k){
    var m0=a.stop?0:(b[f][k]-p[f][k])/(b.t-p.t)*h, m1=b.stop?0:(n[f][k]-v)/(n.t-a.t)*h;
    return (2*u3-3*u2+1)*v+(u3-2*u2+u)*m0+(-2*u3+3*u2)*b[f][k]+(u3-u2)*m1;
  });
}
/* a sharp knock that rings out */
function knocks(list,t){
  var o=[0,0,0,0,0,0];
  list.forEach(function(n){
    var s=t-n[0]; if (s<0) return;
    var k=Math.exp(-s*(n[4]||13))*Math.sin(s*(n[3]||34));
    for (var i=0;i<3;i++){ o[i]+=n[1][i]*k; o[i+3]+=n[2][i]*k; }
  });
  return o;
}
var euler=new THREE.Euler();
function turn(r){ return new Q().setFromEuler(euler.set(r[0],r[1],r[2],"YXZ")); }
/* fingers along f, palm facing n */
function facing(k){
  if (k.q) return k.q;
  var z=new V().fromArray(k.f).normalize().negate(), y=new V().fromArray(k.n).negate(), x=new V().crossVectors(y,z).normalize();
  return k.q=new Q().setFromRotationMatrix(new M().makeBasis(x,new V().crossVectors(z,x),z));
}
function place(k,p,q){       /* from the key's own space to the camera's */
  if (k.sp!=="cam"){ var m=spaces[k.sp||"gun"]; p.applyMatrix4(m); q.premultiply(new Q().setFromRotationMatrix(m)); }
  return {p:p,q:q};
}
function mix(a,b,k,arc){
  a.p.lerp(b.p,k); a.q.slerp(b.q,k);
  if (arc) a.p.addScaledVector(new V().fromArray(arc),Math.sin(k*Math.PI));
  return a;
}
function handAt(keys,t){
  var s=segment(keys,t), a=s[0], b=s[1], k=s[2];
  function at(x){ return place(x,new V().fromArray(x.p),facing(x).clone()); }
  function th(x){ return x.th===undefined?x.c:x.th; }
  var out=k?mix(at(a),at(b),k,b.arc):at(a);
  out.c=a.c+(b.c-a.c)*k; out.th=th(a)+(th(b)-th(a))*k;
  return out;
}
function magAt(keys,t,seat){
  var s=segment(keys,t);
  function at(x){ var p=new V().fromArray(x.p); if (x.sp!=="cam") p.add(seat); return place(x,p,turn(x.r||ZERO)); }
  return s[2]?mix(at(s[0]),at(s[1]),s[2],s[1].arc):at(s[0]);
}
var up=new V(0,1,0);
function showHand(h,pose,elbow){
  h.g.visible=h.arm.visible=true;
  h.g.position.copy(pose.p); h.g.quaternion.copy(pose.q); h.curl(pose.c,pose.th);
  var wrist=new V(0,0.002,0.066).applyQuaternion(pose.q).add(pose.p), d=wrist.clone().sub(new V().fromArray(elbow).lerp(wrist,0.18)), len=d.length();
  h.arm.position.copy(wrist); h.arm.quaternion.setFromUnitVectors(up,d.normalize());
  h.sleeve.scale.y=len/h.length; h.sleeve.position.y=h.length===1?-len/2:0;
}

/* ---------- blades ---------- */
var blade={gun:"",move:null,t:0,last:0,second:false,now:null,from:null,seen:0};
function mixPose(a,b,k){
  var o={};
  ["p","r","e"].forEach(function(f){ o[f]=a[f].map(function(v,i){ return v+(b[f][i]-v)*k; }); });
  return o;
}
/* Where a knife or katana is this frame. A rise of meleeT is a new attack; taking the blade out draws it. */
export function bladePose(id,dt){
  var set=MELEE[id], swing=S.G.meleeT||0;
  if (!set){ blade.gun=""; blade.last=swing; return null; }
  function begin(m,from){ blade.move=m; blade.t=0; blade.from=from; }
  if (blade.gun!==id){ blade.gun=id; blade.second=false; blade.now=set.draw.keys[0]; begin(set.draw,null); }
  else if (swing>blade.last){
    var chained=S.perfNow-blade.seen<1.1;
    blade.second=chained&&!blade.second; blade.seen=S.perfNow;
    begin(S.G.meleeStab&&set.stab?set.stab:blade.second?set.slash2:set.slash1,blade.now);
  }
  blade.last=swing;
  var m=blade.move, at=set.idle;
  if (m){
    blade.t+=dt;
    if (blade.t>=m.dur) blade.move=null;
    else at={p:flow(m.keys,blade.t,"p"),r:flow(m.keys,blade.t,"r"),e:flow(m.keys,blade.t,"e")};
    if (blade.from&&blade.t<0.06) at=mixPose(blade.from,at,smooth(blade.t/0.06));
  }
  var b=S.perfNow;                                           /* breathing */
  blade.now=at;
  return {p:[at.p[0]+Math.sin(b*1.3)*0.0015,at.p[1]+Math.sin(b*1.9)*0.0025,at.p[2]],r:[at.r[0]+Math.sin(b*1.9+0.6)*0.008,at.r[1],at.r[2]],e:at.e};
}

/** Two hands at work on something that is no gun. thing: its matrix in front of the camera; keys as in a reload. */
export function workHands(thing,left,right,t,elbows){
  spaces.gun=thing;
  showHand(hands.left,handAt(left,t),elbows&&elbows[0]||[-0.32,-0.62,0.12]);
  var r=handAt(right,t); showHand(hands.right,r,elbows&&elbows[1]||[0.42,-0.6,0.22]);
  return r;
}
export function hideHands(){ [hands.left,hands.right].forEach(function(h){ h.g.visible=h.arm.visible=false; }); }

/* ---------- each frame ---------- */
/* Where the reload carries the gun: call before placing it. rp and cp: progress of the reload and of
   working the bolt or pump, 0 when idle. lead: the part of a first shell spent rolling the gun over. */
export function reloadOffset(move,gun,rp,cp,lead,dt){
  var out={t:0,p:ZERO,r:ZERO,kick:[0,0,0,0,0,0]};
  camOffset=ZERO;
  if (rolledGun!==gun){ rolled=0; rolledGun=gun; wasLoading=false; }
  if (!move) return out;
  if (move.shells){
    var loading=rp>0;
    rolled=clamp01(rolled+(loading?dt/0.28:-dt/0.24));
    /* full, or enough: close up with a stroke of the pump */
    if (wasLoading&&!loading&&move.pump&&S.G.cycleT<=0&&S.G.switchT<=0) S.G.cycleT=S.G.cycleDur=0.75;
    wasLoading=loading;
    var k=smooth(rolled);
    out.t=loading?(rp<lead?-1+rp/lead:(rp-lead)/(1-lead)*move.dur):move.dur;
    out.p=move.roll.p.map(function(v){ return v*k; }); out.r=move.roll.r.map(function(v){ return v*k; });
    if (loading) out.kick=knocks(move.knock,out.t);
    return out;
  }
  if (rp>0){
    out.t=rp*move.dur; out.p=flow(move.path,out.t,"p"); out.r=flow(move.path,out.t,"r");
    out.kick=knocks(move.knock,out.t); camOffset=knocks(move.cam,out.t).slice(3);
  } else if (cp>0&&move.cycle){
    out.t=move.cycle[0]+cp*(move.cycle[1]-move.cycle[0]);
    var w=Math.sin(cp*Math.PI)*0.55;
    out.p=flow(move.path,out.t,"p").map(function(v){ return v*w; }); out.r=flow(move.path,out.t,"r").map(function(v){ return v*w; });
    out.kick=knocks(move.knock.slice(1),out.t);
  }
  return out;
}
export function cameraKnock(){ return camOffset; }

function moveAction(a,part,move,t,pumped){
  var seat=part.userData.seat||a.action.userData.seat, k=pumped, w=0;
  if (t!==null){ var s=segment(move.action,t); k=s[0].k+(s[1].k-s[0].k)*s[2]; w=(s[0].w||0)+((s[1].w||0)-(s[0].w||0))*s[2]; }
  part.position.set(seat.x+a.travel[0]*k,seat.y+a.travel[1]*k,seat.z+a.travel[2]*k);
  part.rotation.set(a.swing?a.swing*k:0,0,w);
}
/* The old and the new box, if this gun has been reloaded before. */
export function sparesNow(gun){ return magazines.get(gun); }
function sparesOf(gm,gun){
  if (!magazines.has(gun)) magazines.set(gun,[0,1].map(function(){ var m=gm.anim.mag.clone(true); m.visible=false; viewmodel.add(m); return m; }));
  return magazines.get(gun);
}
/* The gun has a new look, so its spare magazines are copied again. */
export function forgetMagazine(gun){
  (magazines.get(gun)||[]).forEach(function(m){ viewmodel.remove(m); });
  magazines.delete(gun);
}
/* The parts and hands: call once the gun, and the second pistol if there is one, are where they belong.
   o: {id, gun, t, rp, cp, pump, two, second: {group, mag, action}, show, left} */
export function poseParts(gm,move,o){
  var a=gm.anim, t=o.t, busy=o.rp>0, cycling=!busy&&o.cp>0&&move&&move.cycle;
  gm.group.updateMatrix(); spaces.gun=gm.group.matrix;
  if (o.second){ o.second.group.updateMatrix(); spaces.two=o.second.group.matrix; }
  magazines.forEach(function(list){ list[0].visible=list[1].visible=false; });
  var hold=holdOf(o.id,!!o.two), carried=null;
  if (a){
    var act=busy&&!move.shells||cycling?t:null;
    moveAction(a,a.action,move,act,o.pump);
    var out=busy&&!move.shells&&t>=move.magOut&&t<move.magIn;
    a.mag.visible=!a.loose&&!out;
    if (o.second&&o.second.mag){ o.second.mag.visible=!out; moveAction(a,o.second.action,move,act,o.pump2||0); }
    if (busy){
      var spare=sparesOf(gm,o.gun), old=spare[0], fresh=spare[1], seat=a.mag.userData.seat;
      old.visible=o.show&&move.old.length>0&&t>=move.magOut&&t<move.magGone;
      fresh.visible=o.show&&move.fresh.some(function(w){ return t>=w[0]&&t<w[1]; });
      if (old.visible){
        var free=move.let===undefined?0:Math.max(0,t-move.let), op=magAt(move.old,t,seat);
        if (free>0){
          var v=move.throw; op.p.add(new V(v[0]*free,v[1]*free-4.4*free*free,v[2]*free)); op.q.premultiply(turn([free*3,free*1.5,free*5]));
        }
        old.position.copy(op.p); old.quaternion.copy(op.q); carried=old;
      }
      if (fresh.visible){ var np=magAt(move.new,t,seat); fresh.position.copy(np.p); fresh.quaternion.copy(np.q); carried=fresh; }
    }
    var s=a.mag.userData.seat;
    spaces.mag=carried?new M().compose(carried.position,carried.quaternion,new V(1,1,1)):gm.group.matrix.clone().multiply(new M().makeTranslation(s.x,s.y,s.z));
    spaces.act=gm.group.matrix.clone().multiply(new M().compose(a.action.position,a.action.quaternion,new V(1,1,1)));
  }
  [hands.left,hands.right].forEach(function(h){ h.g.visible=h.arm.visible=false; });
  if (!o.show) return;
  var left=hold[0]&&o.left?handAt([hold[0]],0):null, right=handAt([hold[1]],0);
  if (busy&&!move.shells){ if (left) left=handAt(move.left,t); right=handAt(move.right,t); }
  else if (cycling) right=handAt(move.right,t);
  else if (move&&move.shells&&rolled>0&&left){
    /* between the fore-end and the shells: reach down, thumb them in one by one, come back */
    var away=move.left[move.left.length-1], shell;
    if (busy&&t<0) shell=mix(left,handAt([away],0),smooth(clamp01(1+t)));
    else if (busy){ shell=handAt(move.left,t); if (t<0.06) shell=mix(handAt([away],0),shell,t/0.06); }
    else { shell=handAt([away],0); shell=mix(left,shell,smooth(rolled)*0.45); }
    shell.c=shell.c===undefined?0.6:shell.c; shell.th=shell.th===undefined?0.7:shell.th; left=shell;
  }
  if (left) showHand(hands.left,left,o.two?[-0.42,-0.6,0.22]:[-0.32,-0.62,0.12]);
  showHand(hands.right,right,o.elbow||[0.42,-0.6,0.22]);
}
