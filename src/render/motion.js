/* How the soldier and the terrorist move, built the way modern shooters do it, in layers:
     legs    a foot on the ground is locked to that spot until it lifts, and lands where the body will be;
     hips    turn part of the way towards the direction of travel, bob, sway and drop with the steps;
     chest   stays with the aim whatever the legs do, leans into starts, stops and turns;
     arms    are bent back from the gun, which is held at the shoulder;
     extras  recoil, landing, flinching, reloading and changing guns are springs added on top.
   Changes between running, crouching, sliding, jumping and falling are eased, never switched.
   Everything here is in the body's own space: +Z ahead, +X to his left, +Y up. */
import * as THREE from "three";
import { WEAPONS } from "../game/state.js";
import { matchGun } from "../game/arsenal";
import { holdOf } from "./reloadMoves.js";
import { arc, cadence, duty, flow, footPhase, hipTurn, lift, pushOff, smooth, spring, swing } from "./gait";

var V=THREE.Vector3, Q=THREE.Quaternion, PI=Math.PI, X=new V(1,0,0), Z=new V(0,0,1);
function v3(){ return new V(); }
function clamp(v,a,b){ return v<a?a:v>b?b:v; }
function mix(a,b,k){ return a+(b-a)*k; }
function wrap(a){ return Math.atan2(Math.sin(a),Math.cos(a)); }
function near(rate,dt){ return 1-Math.exp(-rate*dt); }

/* ---- working space, so that nothing is made anew every frame ---- */
var m=new THREE.Matrix4(), ax=v3(), ay=v3(), az=v3(), t1=v3(), t2=v3(), t3=v3(), q1=new Q(), q2=new Q(), eul=new THREE.Euler();
var pelvisQ=new Q(), spineQ=new Q(), chestQ=new Q(), neckQ=new Q(), headQ=new Q(), clavQ=new Q(), upQ=new Q(), lowQ=new Q(), aimQ=new Q(), gunQ=new Q(), handQ=new Q();
var pelvisP=v3(), spineP=v3(), chestP=v3(), at=v3(), mid=v3(), goal=v3(), pole=v3(), side=v3(), way=v3(), gunP=v3(), centre=v3(), palm=v3(), hinge=v3();

function euler(out,x,y,z,order){ return out.setFromEuler(eul.set(x,y,z,order||"YXZ")); }
/* A limb along `dir` whose front faces `front`. */
function limb(out,dir,front){
  ay.copy(dir).negate().normalize(); ax.crossVectors(ay,front);
  if (ax.lengthSq()<1e-8) ax.crossVectors(ay,Math.abs(ay.z)<0.9?Z:X);
  ax.normalize(); az.crossVectors(ax,ay);
  return out.setFromRotationMatrix(m.makeBasis(ax,ay,az));
}
/* The same, turned about a known hinge: for knees and elbows, which must never flip over. */
function hinged(out,dir,s){
  ay.copy(dir).negate().normalize(); ax.copy(hinge).multiplyScalar(s).addScaledVector(ay,-s*hinge.dot(ay)).normalize(); az.crossVectors(ax,ay);
  return out.setFromRotationMatrix(m.makeBasis(ax,ay,az));
}
/* Two bones from `from` to `to`, the joint between them pushed towards `out`. Leaves the joint in `mid`, the end in `at`. */
function twoBones(from,to,a,b,out){
  way.copy(to).sub(from); var l=clamp(way.length(),Math.abs(a-b)+0.03,(a+b)*0.9985); way.normalize();
  var c=clamp((a*a+l*l-b*b)/(2*a*l),-1,1);
  side.copy(out).addScaledVector(way,-out.dot(way));
  if (side.lengthSq()<1e-6) side.copy(Z); side.normalize(); hinge.crossVectors(side,way);
  mid.copy(from).addScaledVector(way,a*c).addScaledVector(side,a*Math.sqrt(1-c*c));
  at.copy(from).addScaledVector(way,l);
}
function local(joint,parentQ,q){ joint.quaternion.copy(q1.copy(parentQ).invert()).multiply(q); }

/* ---------------------------------------------------------------- how each gun is held */
var holds={};
export function holdFor(i,parts){
  var w=WEAPONS[i], own=matchGun(w.id), kind=own&&own.kind, id=w.id+(parts?parts.butt.toFixed(3):"");
  if (holds[id]) return holds[id];
  if (w.melee||w.gear) return holds[id]={kind:w.melee?"blade":"gear",grip:new V(0,0,0),fore:null};
  var pistol=w.id==="pistol"||kind==="pistol"||kind==="zeus", h=holdOf(w.id,false)||[], L=h[0], R=h[1];
  var grip=R?new V(-0.024,R.p[1]+0.015,-R.p[2]+0.03):new V(-0.024,-0.06,-0.04);
  var fore=L&&kind!=="zeus"?(pistol?new V(0.03,L.p[1],-L.p[2]):new V(Math.max(0,-L.p[0]*0.6),L.p[1]+0.004,-L.p[2]-0.02)):(pistol?new V(0.03,-0.085,-0.02):new V(0.01,-0.05,0.3));
  return holds[id]={kind:pistol?"pistol":"long",grip:grip,fore:fore,butt:parts?Math.min(parts.butt,grip.z-0.12):-0.35,heavy:kind==="heavy"||w.id==="lmg"};
}
/* Where the gun is from the middle of the shoulders, and how it is turned: [x,y,z, up, left, over]. */
var KEEP={
  aim:{long:[-0.1,0.062,0,0,0,0],pistol:[-0.045,0.1,0.5,0,0,0],blade:[-0.17,-0.13,0.36,0.25,0.35,0],gear:[-0.15,-0.09,0.36,0.1,0.1,0]},
  ready:{long:[-0.12,-0.005,0,-0.015,0.02,0],pistol:[-0.06,0.035,0.45,-0.02,0,0],blade:[-0.19,-0.2,0.33,0.4,0.4,0],gear:[-0.17,-0.19,0.31,0.2,0.15,0]},
  run:{long:[-0.11,-0.25,0.25,0.5,1.0,-0.25],pistol:[-0.21,-0.26,0.2,0.75,0.15,0],blade:[-0.23,-0.3,0.17,0.7,0.1,0],gear:[-0.22,-0.3,0.18,0.5,0.1,0]},
  rest:{long:[-0.13,-0.24,0.2,-0.55,0.62,-0.1],pistol:[-0.06,-0.26,0.33,-0.6,0.35,0],blade:[-0.23,-0.36,0.18,-0.2,0.2,0],gear:[-0.19,-0.27,0.27,0.1,0.2,0]},
  sit:{long:[-0.17,-0.06,0.0,0.03,0.03,0],pistol:[-0.12,0.04,0.42,0,0.02,0],blade:[-0.2,-0.12,0.33,0.4,0.4,0],gear:[-0.18,-0.12,0.32,0.2,0.1,0]}
};

/* ---------------------------------------------------------------- falling */
/* time, hips: height, back/forward, tip; waist, chest, head; left hip and knee, right hip and knee; arms: up, out, elbow */
var BACK=[
  [0,   0.93,0,   0.05, 0.05,0.05,0,    -0.25,0.35,-0.05,0.4,  -0.7,0.35,-1.1],
  [0.16,0.74,-0.05,-0.2,0.25,0.2,0.3,   -0.75,1.25,-0.5,1.2,   -0.8,0.55,-0.9],
  [0.36,0.38,-0.24,-0.75,0.25,0.12,0.35,-0.85,1.35,-0.35,1.05, -1.25,0.95,-0.5],
  [0.56,0.145,-0.42,-1.42,0.04,-0.06,0.1,-0.42,0.75,-0.05,0.35,-1.0,1.25,-0.3],
  [0.68,0.17,-0.46,-1.5,-0.02,-0.02,-0.12,-0.3,0.62,0.02,0.22, -0.35,1.15,-0.2],
  [0.95,0.13,-0.47,-1.56,0,0,0.02,      -0.22,0.55,0.06,0.14,  0.1,1.0,-0.1]];
var FRONT=[
  [0,   0.93,0,  0.1,  0.1,0.05,0,    -0.25,0.35,0.1,0.4,   -0.7,0.3,-1.1],
  [0.18,0.68,0.1,0.35, 0.3,0.2,0.1,   -0.85,1.5,-0.55,1.5,  -0.9,0.5,-0.9],
  [0.38,0.42,0.32,0.8, 0.2,0.1,-0.25, -0.55,1.55,-0.2,1.35, -1.7,0.6,-0.5],
  [0.58,0.17,0.55,1.42,0.05,0,-0.3,   -0.1,0.6,0.05,0.5,    -2.1,0.7,-0.5],
  [0.7, 0.18,0.6,1.5,  0,-0.03,-0.1,  0,0.35,0.08,0.3,      -2.2,0.75,-0.6],
  [0.95,0.14,0.62,1.55,0,0,-0.12,     0.04,0.18,0.02,0.32,  -2.3,0.75,-0.75]];

/* ---------------------------------------------------------------- one body's memory */
function foot(sign){ return {sign:sign,down:true,x:0,y:0,z:0,yaw:0,fx:0,fy:0,fz:0,fyaw:0,s:1,own:false,pitch:0,sp:0,st:0,was:"",vel:v3(),ex:v3(),out:v3(),qyaw:0,toe:0}; }
function begin(av){
  var g=av.group;
  var st=av.motion={t:Math.random()*20,px:g.position.x,py:g.position.y,pz:g.position.z,root:g.rotation.y,vx:0,vy:0,vz:0,ax:0,az:0,moving:false,backing:false,
    hip:g.rotation.y-0.3,turning:false,ph:0,L:foot(1),R:foot(-1),
    low:0,slide:0,air:0,run:0,ads:0,sit:0,rest:0,lost:0,go:0,drop:0,h:av.kit.at.pelvis.y,hv:0,squash:0,squashV:0,fwd:0,lean:0,bank:0,
    kick:[0,0,0],kickV:[0,0,0],flinch:[0,0,0,0],flinchV:[0,0,0,0],hitAt:-9,gun:null,weapon:-1,swap:1,next:-1,reload:-1,dead:-1,mode:"",blend:0,from:{},steps:0,hp:null,wasAir:false,free:0,fallTo:null,turnRate:0};
  [st.L,st.R].forEach(function(f){ plantHome(av,st,f); });
  return st;
}
/* The spot under the body where a foot likes to stand, in the world. */
function home(av,st,f,out,yaw){
  var fast=clamp(Math.hypot(st.vx,st.vz)/4,0,1), low=st.low, wide=mix(mix(0.135,0.15,low),mix(0.088,0.06,st.run),fast*(1-low*0.6)), ahead=mix(f.sign>0?0.11:-0.13,f.sign>0?0.24:-0.27,low)*(1-fast);
  var x=f.sign*wide, z=ahead, s=Math.sin(yaw), c=Math.cos(yaw);
  return out.set(av.group.position.x+x*c+z*s,0,av.group.position.z-x*s+z*c);
}
function toeOut(st,f){ return f.sign*mix(f.sign>0?0.12:0.42,0.06,clamp(Math.hypot(st.vx,st.vz)/3,0,1)); }
function plantHome(av,st,f){ home(av,st,f,t1,st.hip); f.x=t1.x; f.z=t1.z; f.y=av.group.position.y; f.yaw=st.hip+toeOut(st,f); f.down=true; f.s=1; f.own=false; }
function floorAt(io,x,z,y){ if (!io.floor) return y; var h=io.floor(x,z,y+0.45); return h>y-0.45&&h<y+0.5?h:y; }

/* ---------------------------------------------------------------- legs */
function liftFoot(f){ f.down=false; f.s=0; f.fx=f.x; f.fz=f.z; f.fy=f.y; f.fyaw=f.yaw; }
function legsOnGround(av,st,io,dt,speed){
  var pos=av.group.position, legs=Math.min(1,(av.kit.thigh+av.kit.shin)/0.888), f=cadence(speed)/legs*(1+st.low*0.25)*(st.backing?1.14:1), d=mix(duty(speed)*legs*legs,0.6,st.low), was=st.moving, feet=[st.L,st.R];
  st.moving=speed>(was?0.35:0.6);
  if (st.moving){
    if (!was){                                                /* set off with the foot that is further behind */
      var back=feet.map(function(o){ return (o.x-pos.x)*st.vx+(o.z-pos.z)*st.vz; }), first=back[0]<=back[1]?0:1;
      st.ph=first?d+0.5:d; if (feet[first].down) liftFoot(feet[first]);
    }
    /* a change of direction leaves a foot far behind: hurry the next step instead of doing the splits */
    var far=0; feet.forEach(function(o){ if (o.down){ home(av,st,o,t1,st.hip); far=Math.max(far,Math.hypot(t1.x-o.x,t1.z-o.z)); } });
    st.ph=(st.ph+dt*f*(1+6*clamp((far/legs-0.67)/0.2,0,1)))%1;
    feet.forEach(function(o,i){
      var p=footPhase(st.ph+i*0.5,d);
      if (p.down){
        if (!o.down){ aimFoot(av,st,io,o,0,d/f); o.down=true; o.x=t1.x; o.z=t1.z; o.y=t1.y; o.yaw=t1.w; st.steps++; st.struck=true; }
        o.stance=p.k; o.own=false;
      } else {
        if (o.down) liftFoot(o);
        o.own=false; o.s=p.k; aimFoot(av,st,io,o,(1-p.k)*(1-d)/f,d/f);
      }
    });
  } else {
    feet.forEach(function(o,i){
      var other=feet[1-i]; o.stance=0;
      home(av,st,o,t1,st.hip); var wantYaw=st.hip+toeOut(st,o), off=Math.hypot(t1.x-o.x,t1.z-o.z), turn=Math.abs(wrap(wantYaw-o.yaw));
      if (o.down){
        var other2=home(av,st,other,t2,st.hip), worse=Math.hypot(other2.x-other.x,other2.z-other.z)+Math.abs(wrap(st.hip+toeOut(st,other)-other.yaw))*0.25;
        if (other.down&&(off>0.09||turn>0.4)&&off+turn*0.25>=worse){ liftFoot(o); o.own=true; }
      } else { o.own=true; }
      if (!o.down){
        o.s=Math.min(1,o.s+dt/(0.17+st.low*0.05)); t1.y=floorAt(io,t1.x,t1.z,pos.y); o.tx=t1.x; o.ty=t1.y; o.tz=t1.z; o.tyaw=wantYaw;
        if (o.s>=1){ o.down=true; o.own=false; o.x=t1.x; o.z=t1.z; o.y=t1.y; o.yaw=wantYaw; }
      }
    });
  }
  feet.forEach(function(o){ footPlace(av,st,o,speed,dt); });
}
/* Where a foot in the air will come down: under the hip as it will be then, and a bit ahead. */
function aimFoot(av,st,io,o,left,stay){
  home(av,st,o,t1,st.hip); var on=left+stay*(st.backing?0.5:mix(0.46,0.36,clamp(Math.hypot(st.vx,st.vz)/5,0,1)));
  var ahead=Math.hypot(st.vx,st.vz)*stay*0.5+0.12, dx=st.vx*(on-left), dz=st.vz*(on-left), l=Math.hypot(dx,dz)/ahead; if (l>1){ dx/=l; dz/=l; }
  t1.x+=st.vx*left+dx; t1.z+=st.vz*left+dz; t1.y=floorAt(io,t1.x,t1.z,av.group.position.y); t1.w=st.hip+toeOut(st,o);
  o.tx=t1.x; o.ty=t1.y; o.tz=t1.z; o.tyaw=t1.w;
}
var ball=v3();
/* The ankle and the tilt of a foot from its cycle, in the body's space. */
function footPlace(av,st,o,speed,dt){
  var k=av.kit, pos=av.group.position, x,y,z,yaw,pitch=0,toe=0, slow=st.low, back=st.backing?0.35:1;
  if (o.down){
    x=o.x; y=o.y; z=o.z; yaw=o.yaw;
    if (st.moving){ pitch=pushOff(speed)*back*(1-slow*0.35)*Math.pow(smooth((o.stance-0.42)/0.58),1.2); toe=pitch; pitch-=0.16*(1-smooth(o.stance/0.18))*clamp(1.4-speed/6,0,1)*back; }
  } else {
    var e=o.own?smooth(o.s):swing(o.s,clamp((speed-1.5)/3,0,1)), h=o.own?0.055:lift(speed)*(1-slow*0.45)*(st.backing?0.6:1);
    x=mix(o.fx,o.tx,e); z=mix(o.fz,o.tz,e); y=mix(o.fy,o.ty,smooth(o.s))+h*(o.own?Math.sin(PI*o.s):arc(o.s)); yaw=o.fyaw+wrap(o.tyaw-o.fyaw)*e;
    if (!o.own){
      var up=pushOff(speed)*back*(1-slow*0.35), reach=0.16*clamp(1.4-speed/6,0,1)*back;
      pitch=flow([[0,up],[0.22,up+clamp(speed*0.045,0,0.45)*back],[0.62,0.12*back],[0.86,-reach*1.15],[1,-reach]],o.s)[0]; toe=up*(1-smooth(o.s/0.3));
    } else pitch=0.22*Math.sin(PI*o.s);
  }
  if (o.sign<0&&slow>0){ var kneel=slow*(1-clamp(speed/1.2,0,1))*0.95; if (kneel>pitch){ pitch=kneel; toe=kneel; } }      /* the back foot of a crouch is up on its toes */
  var c=Math.cos(av.group.rotation.y), s=Math.sin(av.group.rotation.y), dx=x-pos.x, dz=z-pos.z, ry=yaw-av.group.rotation.y;
  o.sp=pitch=mix(o.sp,pitch,near(36,dt)); o.st=toe=mix(o.st,toe,near(36,dt));
  /* the heel comes up around the ball of the foot, not around the ankle */
  euler(q2,Math.max(0,pitch),ry,0); ball.copy(k.at.toeL); ball.x=0; ball.y=-k.ankle; t2.copy(ball).applyQuaternion(euler(q1,0,ry,0)); t3.copy(ball).applyQuaternion(q2);
  t2.set(dx*c-dz*s+t2.x-t3.x,y-pos.y+k.ankle+t2.y-t3.y,dx*s+dz*c+t2.z-t3.z);
  if (!o.down){ var r=Math.hypot(t2.x,t2.z), most=0.56*(k.thigh+k.shin)/0.888; if (r>most){ var keep=(most+0.14*(1-Math.exp(-(r-most)/0.14)))/r; t2.x*=keep; t2.z*=keep; } }      /* nor does one in the air stray */
  var now=(o.down?"d":"u")+(o.own?"o":""); t3.copy(o.out).addScaledVector(o.vel,dt);        /* where it was heading: a change of mind is eased in */
  if (o.was&&o.was!==now) o.ex.add(t3.sub(t2)); else o.vel.copy(t2).sub(o.out).divideScalar(dt);
  o.was=now; o.out.copy(t2);
  o.pitch=pitch; o.qyaw=ry; o.toe=toe;
}
/* Feet that are not standing on anything: `x,y,z` from the body, straight from a pose. */
function loose(o,x,y,z,pitch,yaw){ o.out.set(x,y,z); o.was=""; o.vel.set(0,0,0); o.sp=pitch; o.st=0; o.pitch=pitch; o.qyaw=yaw; o.toe=0; o.down=false; o.own=true; o.s=0; }
function toWorld(av,o,io){                                   /* back on the ground, right where it is */
  var c=Math.cos(av.group.rotation.y), s=Math.sin(av.group.rotation.y), p=av.group.position;
  o.x=p.x+o.out.x*c+o.out.z*s; o.z=p.z-o.out.x*s+o.out.z*c; o.y=floorAt(io,o.x,o.z,p.y); o.yaw=av.group.rotation.y+o.qyaw; o.down=true; o.own=false; o.s=1; o.stance=0;
}
function bendLeg(av,leg,o,sign){
  var k=av.kit;
  way.copy(k.at[sign>0?"thighL":"thighR"]).applyQuaternion(pelvisQ).add(pelvisP); t3.copy(way);                 /* the hip */
  goal.copy(o.out).add(o.ex);
  /* neither the heel nor the toes go into the ground */
  if (av.motion.mode!=="air"){ t1.copy(k.at.toeL); t1.x=0; t1.y=-k.ankle; t1.applyQuaternion(euler(q2,o.pitch,0,0)); goal.y=Math.max(goal.y,Math.max(-t1.y,k.ankle*Math.cos(o.pitch)*0.94)+Math.min(0,(o.down?o.y:o.ty||0)-av.group.position.y)); }
  /* out of reach behind him: further up on the toes, rather than dragging them along */
  if (o.down&&av.motion.mode==="ground"){
    t2.copy(k.at.toeL); t2.x=0; t2.y=-k.ankle; ball.copy(t2).applyQuaternion(euler(q2,o.pitch,o.qyaw,0)).add(goal);
    for (var up=0;up<6&&o.pitch<1.35&&goal.distanceTo(t3)>(k.thigh+k.shin)*0.996;up++){ o.pitch+=0.1; o.toe=Math.min(1.1,o.toe+0.1); goal.copy(ball).sub(t1.copy(t2).applyQuaternion(euler(q2,o.pitch,o.qyaw,0))); }
  }
  pole.set(Math.sin(o.qyaw)+sign*0.1,0.12,Math.cos(o.qyaw)); t1.set(sign*0.12,0,1).applyQuaternion(pelvisQ); pole.multiplyScalar(0.55).add(t1);
  twoBones(t3,goal,k.thigh,k.shin,pole);
  hinged(upQ,t1.copy(mid).sub(t3),1); hinged(lowQ,t1.copy(at).sub(mid),1);
  local(leg.hip,pelvisQ,upQ); local(leg.knee,upQ,lowQ);
  euler(q2,o.pitch,o.qyaw,0); local(leg.foot,lowQ,q2); leg.toe.quaternion.setFromAxisAngle(X,-clamp(o.toe,0,1.1));
}

/* ---------------------------------------------------------------- arms */
function bendArm(av,s,wrist,q,out,shrug){
  var k=av.kit, a=s>0?av.armL:av.armR, L=s>0?"L":"R";
  /* the shoulder blade goes along with the arm */
  t1.copy(wrist).sub(centre).applyQuaternion(q1.copy(chestQ).invert());
  var ahead=clamp((t1.z-0.05)*0.55,-0.2,0.34), high=clamp((t1.y+0.18)*0.5,-0.08,0.4)+(shrug||0);
  euler(clavQ,0,-s*ahead,s*high); a.clav.quaternion.copy(clavQ); clavQ.premultiply(chestQ);
  t2.copy(k.at["clav"+L]).applyQuaternion(chestQ).add(chestP); t3.copy(k.at["arm"+L]).applyQuaternion(clavQ).add(t2);      /* the shoulder */
  twoBones(t3,wrist,k.arm,k.fore,out);
  t1.copy(mid).sub(t3); t2.copy(at).sub(mid);
  hinged(upQ,t1,-1);
  palm.copy(Z).applyQuaternion(q); az.copy(Z).applyQuaternion(upQ); palm.multiplyScalar(0.62).addScaledVector(az,0.38);         /* the forearm shares the twist of the hand */
  limb(lowQ,t2,palm);
  local(a.sh,clavQ,upQ); local(a.el,upQ,lowQ); local(a.hand,lowQ,q);
}
/* A hand turned so that its fingers run along `f` and its palm faces `n`, both in the gun's space. */
function handOn(out,fx,fy,fz,nx,ny,nz){ return limb(out,t1.set(fx,fy,fz).applyQuaternion(gunQ),t2.set(nx,ny,nz).applyQuaternion(gunQ)); }
function wristOf(av,point,q,out){ return out.set(0,av.kit.palm,0).applyQuaternion(q).add(point); }

/* The free hand of someone reloading: to the magazine, down to the pouch, back with a full one, home. Returns the point in the body's space. */
var MAGZ=v3(), POUCH=v3(), LOW=v3(), CHARGE=v3();
function reloadHand(av,st,k,rest,out){
  var seat=av.mag?av.mag.userData.seat:t3.set(0,-0.08,0.1);
  LOW.set(0,-0.085,st.hold.kind==="long"?0.035:0);
  MAGZ.copy(seat).add(LOW).applyQuaternion(gunQ).add(gunP);
  POUCH.set(0.13,-0.2,av.kit.chest+0.03).applyQuaternion(chestQ).add(chestP);
  CHARGE.set(0.05,0.03,seat.z-0.1).applyQuaternion(gunQ).add(gunP);
  function go(a,b,u,bow){ out.copy(a).lerp(b,smooth(u)); out.y-=Math.sin(PI*clamp(u,0,1))*bow; }
  if (k<0.16) go(rest,MAGZ,k/0.16,0.03);
  else if (k<0.4) go(MAGZ,POUCH,(k-0.16)/0.24,0.07);
  else if (k<0.66) go(POUCH,MAGZ,(k-0.4)/0.26,0.05);
  else if (k<0.72) out.copy(MAGZ);
  else if (k<0.83) go(MAGZ,CHARGE,(k-0.72)/0.11,0);
  else go(CHARGE,rest,(k-0.83)/0.17,0.02);
  if (av.mag&&k>0.4&&k<0.68){                                 /* carried in the hand until it is home */
    av.mag.visible=true; av.mag.position.copy(out).sub(gunP).applyQuaternion(q1.copy(gunQ).invert()).sub(LOW);
    av.mag.rotation.set(0.35*(1-smooth((k-0.4)/0.24)),PI,0);
  }
}

/* ---------------------------------------------------------------- everything together */
/** A shot left their gun. */
export function kickFighter(av){
  var st=av.motion; if (!st||!st.hold) return;
  var p=st.hold.kind==="pistol", w=WEAPONS[st.weapon]||{}, big=clamp((w.dmg||30)*(w.pellets||1)/60,0.5,2.4), j=Math.sin(st.t*91);
  st.kickV[0]+=(p?1.3:1.9)*Math.sqrt(big); st.kickV[1]+=(p?6.5:2.1)*Math.sqrt(big); st.kickV[2]+=j*(p?1.4:0.9);
}
/** They were hit: the bullet flew along `x`, `z` in the world. `power` is about 1 for a rifle. The chest is thrown the way it flew and
    twists, the head snaps after it (much more for a head shot), the knees give and the gun jumps. */
export var FLINCH=48;
export function flinchFighter(av,x,z,power,head){
  var st=av.motion; if (!st||st.dead>=0) return;
  var l=Math.hypot(x,z)||1, c=Math.cos(av.group.rotation.y), s=Math.sin(av.group.rotation.y), sx=(x*c-z*s)/l, sz=(x*s+z*c)/l, p=clamp(power,0.45,1.5), soft=1/(1+Math.abs(st.flinch[1])*3);     /* a spray does not fold them in half */
  var side=Math.sin(st.t*57+st.steps)>0?1:-1;
  st.flinchV[0]+=side*FLINCH*0.24*p*soft; st.flinchV[1]+=sz*FLINCH*0.27*p*soft; st.flinchV[2]+=-sx*FLINCH*0.25*p*soft; st.flinchV[3]+=(sz<0?-1:1)*FLINCH*(head?0.62:0.2)*p*soft;
  st.squashV-=0.95*p; st.hitAt=st.t;
}

/** Puts the body somewhere else without running there. */
function arrive(av,st){
  var g=av.group; st.px=g.position.x; st.py=g.position.y; st.pz=g.position.z; st.vx=st.vy=st.vz=st.ax=st.az=0; st.hip=g.rotation.y-0.3; st.root=g.rotation.y; st.moving=false; st.lean=st.fwd=st.bank=0;
  [st.L,st.R].forEach(function(f){ f.ex.set(0,0,0); plantHome(av,st,f); });
}
var POSED=["pelvis","spine","chest","neck","head","clavL","armL","foreL","handL","clavR","armR","foreR","handR","thighL","shinL","footL","thighR","shinR","footR"];
/* Remember how they are now, to ease out of it. */
function hold(av,st,time){ st.blend=1; st.blendIn=time; POSED.forEach(function(n){ (st.from[n]=st.from[n]||new Q()).copy(av.joints[n].quaternion); }); (st.fromP=st.fromP||v3()).copy(av.hips.position); }
function easeOut(av,st,dt){
  if (st.blend<=0) return;
  st.blend=Math.max(0,st.blend-dt/st.blendIn); var k=smooth(st.blend);
  POSED.forEach(function(n){ av.joints[n].quaternion.slerp(st.from[n],k); }); av.hips.position.lerp(st.fromP,k);
}

/**
 * Moves one fighter by `dt` seconds. av.group is where they are and which way they look.
 * io: {pitch, crouch, air, run, slide, ads, reload (0 to 1, or -1), weapon, take(av,i), sit, dead, hp, rest, floor(x,z,y)}
 */
export function moveFighter(av,dt,io){
  var st=av.motion||begin(av), k=av.kit, pos=av.group.position, yaw=av.group.rotation.y, j=av.joints, i;
  dt=clamp(dt,0,0.12); if (dt<1e-5) return;
  st.t+=dt; st.struck=false;
  if (Math.hypot(pos.x-st.px,pos.z-st.pz)>Math.max(2.5,30*dt)||Math.abs(pos.y-st.py)>4) arrive(av,st);

  /* how fast, and how much faster than a moment ago */
  var vx=(pos.x-st.px)/dt, vz=(pos.z-st.pz)/dt, vy=(pos.y-st.py)/dt, kv=near(26,dt), ox=st.vx, oz=st.vz;
  st.px=pos.x; st.py=pos.y; st.pz=pos.z;
  st.vx=mix(st.vx,vx,kv); st.vz=mix(st.vz,vz,kv); st.vy=mix(st.vy,vy,near(22,dt));
  st.ax=mix(st.ax,(st.vx-ox)/dt,near(13,dt)); st.az=mix(st.az,(st.vz-oz)/dt,near(13,dt));
  st.turnRate=mix(st.turnRate,wrap(yaw-st.root)/dt,near(10,dt)); st.root=yaw;
  var c=Math.cos(yaw), s=Math.sin(yaw), lx=st.vx*c-st.vz*s, lz=st.vx*s+st.vz*c, gx=st.ax*c-st.az*s, gz=st.ax*s+st.az*c, speed=Math.hypot(lx,lz);

  /* what they are holding; a change goes down and comes back up with the other one */
  if (io.weapon!==undefined&&io.weapon!==st.next){
    var first=st.weapon<0; st.next=io.weapon;
    if (first){ io.take(av,io.weapon); st.weapon=io.weapon; } else st.swap=st.swap<1&&st.swap<0.5?st.swap:st.swap<1?1-st.swap:0;
  }
  if (st.swap<1){ st.swap=Math.min(1,st.swap+dt/0.42); if (st.swap>=0.42&&st.weapon!==st.next){ io.take(av,st.next); st.weapon=st.next; st.kick=[0,0,0]; } }
  var hd=st.hold=holdFor(Math.max(0,st.weapon),av.held&&av.parts);

  /* dead: fall, and lie there */
  if (io.dead){
    if (st.dead<0){ hold(av,st,0.16); st.dead=0; st.fall=lz>2.2||(lz>-1&&(st.steps&1))?FRONT:BACK; st.fallYaw=(st.steps%5-2)*0.16; st.fallV=clamp(speed,0,5); st.gunV=0.6; st.gunQ=av.gunG.quaternion.clone(); st.gunL=0; }
    st.dead+=dt; fall(av,st,dt); easeOut(av,st,dt); return;
  }
  if (st.dead>=0){ st.dead=-1; st.blend=0; arrive(av,st); st.gun=null; av.gunG.visible=true; st.low=st.slide=st.air=st.run=st.sit=0; st.squash=st.squashV=0; }
  if (io.hp!==undefined){ if (st.hp!==null&&io.hp<st.hp-4){ 
      if (st.t-st.hitAt>0.45) flinchFighter(av,-s+Math.sin(st.t*31)*0.5,-c,(st.hp-io.hp)/34,st.hp-io.hp>90); }          /* unless we saw the bullet land ourselves */
     st.hp=io.hp; }

  /* the state of things, each easing in and out by itself */
  var slide=!!io.slide&&!io.air, air=!!io.air, low=!!io.crouch&&!air&&!slide, run=!!io.run&&!air&&!low&&!slide&&lz>2.5;
  st.low=mix(st.low,low?1:0,near(11,dt)); st.slide=mix(st.slide,slide?1:0,near(slide?15:9,dt)); st.air=mix(st.air,air?1:0,near(air?14:11,dt));
  st.run=mix(st.run,run?1:0,near(run?8:13,dt)); st.ads=mix(st.ads,io.ads?1:0,near(13,dt)); st.sit=mix(st.sit,io.sit?1:0,near(8,dt)); st.rest=mix(st.rest,io.rest?1:0,near(9,dt));
  st.go=mix(st.go,speed>0.5?1:0,near(speed>0.5?15:11,dt));

  /* landing: the knees take it */
  if (st.wasAir&&!air) st.squashV-=clamp(-st.vy,1.2,9)*0.36;
  if (!st.wasAir&&air&&st.vy>1) st.squashV+=0.35;
  [st.squash,st.squashV]=spring(st.squash,st.squashV,0,11,dt);

  /* hips: turned towards the legs when moving, left behind by the aim when standing, until it is time to step round */
  var heading=Math.atan2(lx,lz); if (speed>0.8) st.backing=Math.abs(heading)>(st.backing?1.4:1.95);
  if (speed>0.5||air||slide||io.sit){ st.hip+=wrap(yaw+(slide?hipTurn(heading,st.backing,1.1)-0.35:io.sit?0:hipTurn(heading,st.backing)*clamp(speed/2.5,0,1)-0.3*(1-clamp(speed/3,0,1)))-st.hip)*near(io.sit?12:17,dt); st.turning=false; }
  else {
    var off=wrap(yaw-0.3-st.hip); if (Math.abs(off)>0.85) st.turning=true; if (Math.abs(off)<0.04) st.turning=false;
    if (st.turning) st.hip+=off*near(15,dt);
    off=wrap(yaw-0.3-st.hip); if (Math.abs(off)>1.02) st.hip+=off-Math.sign(off)*1.02;
  }
  var hipR=wrap(st.hip-yaw);

  /* feet */
  var mode=io.sit?"sit":slide?"slide":air?"air":"ground", changed=mode!==st.mode&&st.mode!=="", feet=[st.L,st.R], seen=changed?feet.map(function(o){ return o.out.clone().add(o.ex); }):null;
  if (mode==="ground"){
    if (changed){ feet.forEach(function(o){ toWorld(av,o,io); }); st.moving=false; }
    legsOnGround(av,st,io,dt,speed);
  } else if (mode==="air"){
    var up=smooth((st.vy+1.5)/4.5), sh=Math.sin(hipR), ch=Math.cos(hipR), stride=clamp(speed/5,0.25,1), base=k.at.pelvis.y;
    [[st.L,0.1,mix(0.17,0.34,up),mix(0.16,0.3,up)*stride,mix(-0.1,0.25,up)],[st.R,-0.1,mix(0.13,0.24,up),mix(-0.02,-0.34,up)*stride,mix(0.25,0.85,up)]].forEach(function(p){
      loose(p[0],p[1]*ch+p[3]*sh,base-k.thigh-k.shin+0.02+p[2],-p[1]*sh+p[3]*ch,p[4],hipR); });
    st.moving=false;
  } else if (mode==="slide"){
    var sy=wrap(Math.atan2(lx,lz)), ss=Math.sin(sy), sc=Math.cos(sy);
    [[st.L,0.06,0.13,0.72,-0.35,0.15],[st.R,-0.13,0.12,0.02,0.75,-0.75]].forEach(function(p){ loose(p[0],p[1]*sc+p[3]*ss,p[2],-p[1]*ss+p[3]*sc,p[4],sy+p[5]); });
    st.moving=false;
  } else {                                                    /* sat on the ground, pushing along with one leg */
    var push=Math.sin(st.t*5)*clamp(speed/1.2,0,1);
    loose(st.L,0.15,k.ankle*0.75,0.78+push*0.05,-0.5,0.25); loose(st.R,-0.17,k.ankle,0.36+push*0.13,0,-0.25); st.moving=false;
  }
  if (changed) feet.forEach(function(o,n){ o.ex.copy(seen[n]).sub(o.out); });
  else feet.forEach(function(o){ o.ex.multiplyScalar(Math.exp(-13*dt)); });
  st.mode=mode; st.wasAir=air;

  /* the hips ride on the steps */
  var share=mix(duty(speed)*Math.pow(Math.min(1,(k.thigh+k.shin)/0.888),2),0.6,st.low), w=st.moving?st.go:0, beat=2*PI*(st.ph-share/2), fast=smooth((speed-2.2)/2), amt=clamp(speed/6,0,1);
  var stand=(k.thigh+k.shin)*mix(0.982,mix(0.895,0.93,st.run),amt)+k.ankle-k.at.thighL.y;
  var tall=mix(mix(mix(stand,0.52,st.low),0.31,st.slide),0.17,st.sit);
  tall=mix(tall,k.at.pelvis.y,st.air*(1-st.slide)); [st.h,st.hv]=spring(st.h,st.hv,tall,17,dt);
  var bob=w*(1-st.air)*Math.cos(2*beat)*mix(0.014,mix(-0.02,-0.034,st.run),fast)*(1-st.low*0.5), sway=w*Math.cos(beat)*mix(0.022,0.012,fast);
  pelvisP.set(sway*Math.cos(hipR),st.h+bob+st.squash,-sway*Math.sin(hipR));

  /* lean into where they are going, against where they came from, and into turns */
  st.fwd=mix(st.fwd,clamp(lz*0.024+gz*0.0075,-0.2,0.27)+st.run*0.1+st.low*0.2,near(14,dt));
  st.lean=mix(st.lean,clamp(lx*0.014+gx*0.0075+st.turnRate*speed*0.006,-0.19,0.19),near(14,dt));
  var twist=-Math.cos(2*PI*st.ph)*w*mix(0.07,0.15,amt), breath=Math.sin(st.t*1.7)*(1-amt*0.5);
  euler(pelvisQ,st.fwd*0.5+st.low*0.08-st.slide*0.62-st.sit*0.42-st.air*0.02+w*0.03,hipR+twist,-st.lean*0.55+w*Math.cos(beat)*mix(0.045,0.03,fast)-st.slide*0.16);
  pelvisP.z+=st.flinch[1]*0.2; pelvisP.x-=st.flinch[2]*0.2;
  pelvisP.z-=st.fwd*0.09+st.low*0.05*(1-amt)+st.slide*0.03;

  /* a foot on the ground must be able to reach it */
  var need=0; if (mode==="ground") feet.forEach(function(o,n){
    var part=o.down?1:o.own?0.6:smooth((o.s-0.6)/0.4); if (!part) return;      /* the one about to land counts already */
    t1.copy(k.at[n?"thighR":"thighL"]).applyQuaternion(pelvisQ).add(pelvisP); goal.copy(o.out).add(o.ex);
    var flat=(goal.x-t1.x)*(goal.x-t1.x)+(goal.z-t1.z)*(goal.z-t1.z), most=(k.thigh+k.shin)*0.992, h=Math.sqrt(Math.max(0.02,most*most-flat));
    need=Math.max(need,(t1.y-goal.y-h)*part);
  });
  st.drop=mix(st.drop,clamp(need,0,0.13),near(need>st.drop?22:9,dt)); pelvisP.y-=st.drop;

  /* chest: square to the aim, right shoulder a little back behind a long gun */
  for (i=0;i<4;i++) [st.flinch[i],st.flinchV[i]]=spring(st.flinch[i],st.flinchV[i],0,i===3?14:12.5,dt);
  for (i=0;i<3;i++) [st.kick[i],st.kickV[i]]=spring(st.kick[i],st.kickV[i],0,i?21:25,dt);
  var long=hd.kind==="long", R=st.reload=io.reload===undefined?-1:io.reload, busy=R>=0&&R<1?smooth(Math.min(R/0.12,(1-R)/0.14)):0;
  var blade=(long?-0.36:hd.kind==="pistol"?-0.08:-0.2)*(1-st.run*0.75), pitch=io.pitch||0;
  euler(chestQ,st.fwd+st.low*0.12-st.slide*0.12-st.sit*0.2-pitch*0.42+0.05+breath*0.008-st.kick[0]*0.35+st.flinch[1]+st.air*0.06+busy*0.06,
    blade+hipR*0.2*w+st.kick[2]*0.05+st.flinch[0]+w*Math.cos(2*PI*st.ph)*mix(0.03,0.16,st.run),-st.lean+st.flinch[2]+st.slide*0.05-(long?0.03*st.ads:0));
  spineQ.copy(pelvisQ).slerp(chestQ,0.5);
  spineP.copy(k.at.spine).applyQuaternion(pelvisQ).add(pelvisP); chestP.copy(k.at.chest).applyQuaternion(spineQ).add(spineP);
  centre.copy(k.at.armL).add(k.at.clavL); centre.x=0; centre.applyQuaternion(chestQ).add(chestP);

  /* head: eyes on the target, cheek to the stock */
  var cheek=long?st.ads*(1-busy)*(1-st.run):0;
  euler(headQ,-pitch*0.88+0.04+cheek*0.13+busy*0.24+st.run*0.03+st.low*0.02-st.kick[0]*0.2+st.flinch[1]*0.4+st.flinch[3],-cheek*0.05+busy*0.1-st.rest*0.12+st.flinch[0]*0.6,cheek*0.16+(long?0.04:0)+st.flinch[2]*0.8);
  neckQ.copy(chestQ).slerp(headQ,0.5);

  /* the gun */
  var kind=hd.kind, a=KEEP.ready[kind], b=KEEP.aim[kind], want=st.want||(st.want=[0,0,0,0,0,0]), rk=st.run*(1-busy);
  for (i=0;i<6;i++){ var n=mix(a[i],b[i],Math.max(st.ads,st.low*0.6)); n=mix(n,KEEP.sit[kind][i],st.sit); n=mix(n,KEEP.run[kind][i],smooth(rk)); want[i]=mix(n,KEEP.rest[kind][i],st.rest); }
  if (long){                                                  /* the butt in the shoulder, however long the gun is */
    var pocket=k.chest-0.035-hd.butt, over=pocket+hd.grip.z-0.36, shouldered=(1-smooth(rk))*(1-st.rest);
    want[2]+=(pocket-Math.max(0,over))*shouldered+(1-shouldered)*(0.1-hd.grip.z);
  } else if (kind==="pistol") want[2]-=hd.grip.z;
  var dip=st.swap<1?Math.sin(PI*st.swap):0;
  if (dip){ want[1]-=0.2*dip; want[3]-=0.85*dip; want[0]+=0.03*dip; }
  if (busy&&hd.fore){ want[1]-=(long?0.055:0.03)*busy; want[2]-=0.03*busy; want[3]+=(long?0.2:0.3)*busy; want[4]+=0.16*busy; want[5]+=(long?0.4:0.3)*busy; }
  var beat2=2*PI*st.ph, pump=w*Math.cos(beat2)*amt;
  aimQ.setFromAxisAngle(X,-pitch*(1-rk*0.7)*(1-st.rest));
  gunP.set(want[0]+pump*0.012+rk*pump*(long?0.03:0),want[1]+breath*0.003+w*Math.cos(2*beat+0.6)*0.007*(1+st.run)+rk*(long?0:Math.max(0,-pump)*0.07),want[2]-st.kick[0]*(long?1:0.7)+rk*(long?0:-pump*0.2));
  gunP.applyQuaternion(aimQ).add(centre);
  if (rk>0.01||st.rest>0.01) gunP.sub(centre).applyQuaternion(q2.identity().slerp(q1.copy(chestQ),Math.max(smooth(rk),st.rest)*0.8)).add(centre);
  euler(gunQ,-(want[3]+Math.abs(st.flinch[1])*0.5+st.flinch[0]*0.3+st.kick[1]*0.1+breath*0.004)+rk*pump*0.06,want[4]+st.kick[2]*0.06+rk*pump*0.1,want[5]+st.kick[2]*0.05+st.lean*0.3);
  gunQ.premultiply(aimQ);
  if (rk>0.01) gunQ.premultiply(q2.identity().slerp(chestQ,smooth(rk)*0.7));
  if (kind!=="blade"&&kind!=="gear"&&!st.sit&&long){          /* never through the chest */
    t1.copy(hd.grip).applyQuaternion(gunQ).add(gunP).sub(centre).applyQuaternion(q1.copy(chestQ).invert()); var inside=k.chest+0.045-t1.z; if (inside>0) gunP.add(t2.set(0,0,inside).applyQuaternion(chestQ)); }

  /* the right hand has the grip, the left the fore-end, unless it has something else to do */
  t3.copy(hd.grip).applyQuaternion(gunQ).add(gunP);
  if (kind==="blade") handOn(handQ,0.35,-0.2,0.9,0.55,0.75,-0.1); else if (kind==="gear") handOn(handQ,0.2,0.1,1,0.6,0.8,0); else handOn(handQ,0.1,-0.22,1,1,0.1,-0.1);
  pole.set(mix(-0.62,-0.8,st.run),mix(-1,-0.55,st.run),mix(-0.35,-1,st.run)).applyQuaternion(chestQ);
  bendArm(av,-1,wristOf(av,t3,handQ,way).clone(),handQ,pole,st.kick[0]*0.6);
  if (av.mag) av.mag.visible=false;
  var hands=hd.fore&&!(kind==="pistol"&&(rk>0.5))&&!st.sit?1:0; st.free=mix(st.free,1-hands,near(11,dt));
  if (!st.lh) st.lh={q:new Q(),p:v3()};
  var lp=t3, lq=st.lh.q;
  if (hd.fore){
    lp.copy(hd.fore).applyQuaternion(gunQ).add(gunP);
    if (kind==="pistol") handOn(lq,-0.55,-0.3,0.8,-0.8,0.25,-0.35);
    else {
      handOn(lq,-0.5,0.12,0.86,-0.3,0.95,0);
      /* a short arm takes hold a little further back */
      var most2=(k.arm+k.fore)*0.985+k.palm*0.72; t1.set(0.17,0.02,0).applyQuaternion(chestQ).add(centre); t2.set(0,0,1).applyQuaternion(gunQ);
      for (i=0;i<6&&lp.distanceTo(t1)>most2;i++) lp.addScaledVector(t2,-(lp.distanceTo(t1)-most2)*1.05);
    }
    if (R>=0&&R<1){ st.lh.p.copy(lp); reloadHand(av,st,R,st.lh.p,mid); lp.copy(mid); var turned=smooth(Math.min(R/0.16,(1-R)/0.17)); lq.slerp(handOn(q2,-0.35,0.55,0.75,-0.75,0.4,0.2),turned); }
  }
  if (st.free>0.01){                                          /* swinging, guarding, or holding him up */
    var sit=st.sit;
    MAGZ.set(mix(0.2+Math.abs(pump)*0.02,0.31,sit),mix(mix(-0.24,-0.27+Math.max(0,pump)*0.13,st.go),0,sit),mix(mix(0.3,0.2+pump*0.26,st.go),0,sit)).applyQuaternion(chestQ).add(centre);
    if (sit>0) MAGZ.lerp(t1.set(0.36,0.07,-0.3),sit);
    limb(q2,t1.set(mix(-0.25,0.2,sit),mix(0.25+st.go*0.3,-0.25,sit),mix(0.9,-0.6,sit)).applyQuaternion(chestQ),t2.set(mix(-1,0,sit),mix(0,-1,sit),0));
    lp.lerp(MAGZ,hd.fore?st.free:1); if (hd.fore) lq.slerp(q2,st.free); else lq.copy(q2);
  }
  pole.set(mix(0.5,0.75,st.run),-1,mix(0.05,-0.9,st.free*st.go*(1-st.sit))).applyQuaternion(chestQ);
  bendArm(av,1,wristOf(av,lp,lq,way).clone(),lq,pole,0);

  /* legs last, now that the hips are where they will be */
  bendLeg(av,av.legL,st.L,1); bendLeg(av,av.legR,st.R,-1);
  av.hips.position.copy(pelvisP); av.hips.quaternion.copy(pelvisQ);
  local(j.spine,pelvisQ,spineQ); local(j.chest,spineQ,chestQ); local(j.neck,chestQ,neckQ); local(j.head,neckQ,headQ);
  av.gunG.position.copy(gunP); av.gunG.quaternion.copy(gunQ);
  easeOut(av,st,dt);
}
function fall(av,st,dt){
  var p=flow(st.fall,st.dead), front=st.fall===FRONT, j=av.joints, roll=smooth(st.dead/0.6);
  av.hips.position.set(0,Math.max(0.1,p[0]),p[1]+Math.sign(p[1])*st.fallV*0.09*smooth(st.dead/0.7)); euler(av.hips.quaternion,p[2],st.fallYaw*roll,(front?0.12:-0.14)*roll);
  euler(j.spine.quaternion,p[3],0.08*roll,0); euler(j.chest.quaternion,p[4],0.1*roll,0.05*roll); euler(j.neck.quaternion,p[5]*0.5,0.2*roll,0); euler(j.head.quaternion,p[5]*0.5,0.3*roll,0.1*roll);
  euler(j.thighL.quaternion,p[6],0,0.1*roll); euler(j.shinL.quaternion,p[7],0,0); euler(j.thighR.quaternion,p[8],0,-0.16*roll); euler(j.shinR.quaternion,p[9],0,0);
  euler(j.footL.quaternion,0.45*roll,0.35*roll,0); euler(j.footR.quaternion,0.45*roll,-0.5*roll,0); j.toeL.quaternion.identity(); j.toeR.quaternion.identity();
  j.clavL.quaternion.identity(); j.clavR.quaternion.identity();
  euler(j.armL.quaternion,p[10],0,p[11]); euler(j.foreL.quaternion,p[12],0.4,0); euler(j.armR.quaternion,p[10]*0.7,0,-p[11]*0.8); euler(j.foreR.quaternion,p[12]*1.3,-0.4,0);
  euler(j.handL.quaternion,-0.2*roll,0,0); euler(j.handR.quaternion,-0.2*roll,0,0);
  /* the gun leaves his hands */
  var g=av.gunG; if (av.mag) av.mag.visible=false;
  if (g.position.y>0.045){ st.gunV-=11*dt; g.position.y=Math.max(0.045,g.position.y+st.gunV*dt); g.position.x-=0.35*dt; g.position.z+=0.5*dt; }
  st.gunL=Math.min(1,st.gunL+dt/0.5); g.quaternion.copy(st.gunQ).slerp(euler(q2,0,0.7,PI/2),smooth(st.gunL));
}
/** Straight to a pose, for pictures: as if they had been doing this for a while. */
export function settleFighter(av,io,seconds){ for (var t=0;t<(seconds||1.2);t+=0.03) moveFighter(av,0.03,io); av.group.updateMatrixWorld(true); }
