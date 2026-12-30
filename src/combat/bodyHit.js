/* Hitboxes made from the models themselves. Every joint of a body (head, chest, upper arm, forearm,
   thigh, shin) is measured once and wrapped in a few stacked elliptical slices. They hang on the same
   joints that move the model, so a hit is where the body is drawn: crouched, reaching or mid-stride. */
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { S } from "../core/state.js";

var BANDS={head:4,torso:5,arm:2,leg:3}, PAD=0.012;
var shapes={}, inv=new THREE.Matrix4(), o=new THREE.Vector3(), d=new THREE.Vector3(), base=new THREE.Vector3();
var a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3(), toJoint=new THREE.Matrix4();

function jointsOf(r){
  var man=r.fighter, list=[["head",r.headG],["torso",r.hips,man&&"stomach"],["torso",r.spineG,"stomach"],["torso",r.torsoG,man&&"body"],["torso",r.neckG,man&&"body"],
    ["torso",r.armL.clav,"body"],["torso",r.armR.clav,"body"],["arm",r.armL.hand],["arm",r.armR.hand],["leg",r.legL.foot],["leg",r.legR.foot],["leg",r.legL.toe],["leg",r.legR.toe],
    ["arm",r.armL.sh],["arm",r.armL.el],["arm",r.armR.sh],["arm",r.armR.el],
    ["leg",r.legL.hip],["leg",r.legL.knee],["leg",r.legR.hip],["leg",r.legR.knee]];
  return list.filter(function(j){ return j[1]; });
}
/* Points spread over the surface of everything on a joint, in the joint's own space. */
function surface(joint,others,skip){
  var out=[];
  joint.updateWorldMatrix(true,true);
  inv.copy(joint.matrixWorld).invert();
  (function walk(n){
    if (n!==joint&&(others.has(n)||skip.indexOf(n)>=0)) return;
    if (n.isMesh&&n.visible&&n.material.depthWrite&&!n.userData.noHit){
      var g=n.geometry, p=g.attributes.position, ix=g.index, count=(ix?ix.count:p.count)/3, step=Math.max(1,Math.floor(count/6000));
      toJoint.multiplyMatrices(inv,n.matrixWorld);
      for (var i=0;i<count;i+=step){
        [a,b,c].forEach(function(v,k){ var at=i*3+k; v.fromBufferAttribute(p,ix?ix.getX(at):at).applyMatrix4(toJoint); });
        var parts=Math.min(12,Math.max(1,Math.ceil(Math.max(a.distanceTo(b),b.distanceTo(c),c.distanceTo(a))/0.05)));
        for (var u=0;u<=parts;u++) for (var w=0;w<=parts-u;w++){
          var s=u/parts, t=w/parts, r=1-s-t;
          out.push([a.x*r+b.x*s+c.x*t,a.y*r+b.y*s+c.y*t,a.z*r+b.z*s+c.z*t]);
        }
      }
    }
    n.children.forEach(walk);
  })(joint);
  return out;
}
/* The middle 97%, so a strap or a claw does not swell the whole slice. */
function span(list,k,cut){
  var v=list.map(function(p){ return p[k]; }).sort(function(x,y){ return x-y; }), n=v.length-1;
  return [v[Math.floor(n*cut)],v[Math.ceil(n*(1-cut))]];
}
function measure(rig,skip){
  var js=jointsOf(rig), set=new Set(js.map(function(j){ return j[1]; }));
  return js.map(function(j){
    var pts=surface(j[1],set,skip), out=[];
    if (pts.length<8) return out;
    var y=span(pts,1,0.004), n=BANDS[j[0]], h=(y[1]-y[0])/n;
    for (var i=0;i<n;i++){
      var lo=y[0]+h*i, hi=lo+h, near=pts.filter(function(p){ return p[1]>=lo-0.004&&p[1]<=hi+0.004; });
      if (near.length<4) continue;
      var x=span(near,0,0.015), z=span(near,2,0.015);
      out.push({y0:lo-(i?0:PAD),y1:hi+(i===n-1?PAD:0),x:(x[0]+x[1])/2,z:(z[0]+z[1])/2,rx:(x[1]-x[0])/2+PAD,rz:(z[1]-z[0])/2+PAD});
    }
    return out;
  });
}
/* Ray against an upright elliptical slice. Returns the distance, or -1. */
function raySlice(o,d,s,pad){
  var rx=s.rx+pad, rz=s.rz+pad, ox=(o.x-s.x)/rx, oz=(o.z-s.z)/rz, dx=d.x/rx, dz=d.z/rz;
  var A=dx*dx+dz*dz, t0=-Infinity, t1=Infinity, C=ox*ox+oz*oz-1;
  if (A<1e-12){ if (C>0) return -1; }
  else {
    var B=ox*dx+oz*dz, D=B*B-A*C;
    if (D<0) return -1;
    D=Math.sqrt(D); t0=(-B-D)/A; t1=(-B+D)/A;
  }
  if (Math.abs(d.y)<1e-9){ if (o.y<s.y0||o.y>s.y1) return -1; }
  else {
    var p=(s.y0-pad-o.y)/d.y, q=(s.y1+pad-o.y)/d.y;
    t0=Math.max(t0,Math.min(p,q)); t1=Math.min(t1,Math.max(p,q));
  }
  return t0>t1||t1<=0?-1:Math.max(t0,1e-4);
}
/* The drawn surface itself. The slices only say which joints are worth testing: a bullet that passes
   between an arm and the ribs, or over a shoulder, misses, and one that touches the skin hits. */
var trees=new WeakMap(), ray=new THREE.Ray();
function skin(joint,k){
  var best=-1;
  joint.children.forEach(function(m){
    if (!m.isMesh||!m.visible||!m.material.depthWrite||m.userData.noHit) return;
    var tree=trees.get(m.geometry);
    if (!tree) trees.set(m.geometry,tree=new MeshBVH(m.geometry.clone()));
    m.updateMatrix(); toJoint.copy(m.matrix).invert();
    ray.origin.copy(o).applyMatrix4(toJoint); ray.direction.copy(d).transformDirection(toJoint);
    var hit=tree.raycastFirst(ray,THREE.DoubleSide);
    if (hit&&(best<0||hit.distance*k<best)) best=hit.distance*k;
  });
  return best;
}
/* Where a shot meets a body: {t, head, part} or null. exact: test the drawn skin, not only the slices.
   key: bodies with the same key share one set of slices. tall: rough height, to skip far ones quickly.
   pad widens everything, for blades. skip: parts that are not flesh, such as a riot shield. */
export function hitBody(key,rig,origin,dir,opts){
  opts=opts||{};
  var g=rig.group, pad=opts.pad||0, size=g.scale.x;
  base.copy(g.position); base.y+=0.9*size;
  var along=(base.x-origin.x)*dir.x+(base.y-origin.y)*dir.y+(base.z-origin.z)*dir.z, reach=1.75*size+pad;
  if (along<-reach) return null;
  var ex=origin.x+dir.x*along-base.x, ey=origin.y+dir.y*along-base.y, ez=origin.z+dir.z*along-base.z;
  if (ex*ex+ey*ey+ez*ez>reach*reach) return null;
  var shape=shapes[key]||(shapes[key]=measure(rig,opts.skip||[]));
  if (rig.posedAt!==S.perfNow||!rig.posedAt){ g.updateWorldMatrix(true,true); rig.posedAt=S.perfNow; }
  var head=-1, body=-1, arm=-1, part="body", exact=opts.exact&&!pad, seen=exact?0.03:pad;
  jointsOf(rig).forEach(function(j,i){
    if (!shape[i].length) return;
    inv.copy(j[1].matrixWorld).invert();
    o.copy(origin).applyMatrix4(inv);
    d.copy(dir).transformDirection(inv);                    /* unit length, so distances need the scale back */
    var k=j[1].matrixWorld.getMaxScaleOnAxis();
    var near=-1, low=false;
    shape[i].forEach(function(s,n){
      var t=raySlice(o,d,s,seen/k);
      if (t>=0&&(near<0||t*k<near)){ near=t*k; low=n<2; }
    });
    if (near<0) return;
    if (exact&&(near=skin(j[1],k))<0) return;
    if (j[0]==="head"){ if (head<0||near<head) head=near; }
    else if (j[0]==="arm"){ if (arm<0||near<arm) arm=near; }
    else if (body<0||near<body){ body=near; part=j[0]==="leg"?"leg":j[2]||(low?"stomach":"body"); }
  });
  /* raised arms do not protect the head; a chest in front of it does */
  if (head>0&&(body<0||head<body+0.08)) return {t:head,head:true,part:"head"};
  if (body<0||(arm>0&&arm<body)){ body=arm; part="body"; }
  return body>0?{t:body,head:false,part:part}:null;
}
/* Measures a body ahead of time, so the first shot does not have to wait for it. */
/* A new body for this kind has arrived: measure it afresh. */
export function forgetHit(key){ delete shapes[key]; }
export function warmHit(key,rig,skip){ if (!shapes[key]) shapes[key]=measure(rig,skip||[]); }
/* For looking at them: every slice as a mesh in world space. */
export function hitMeshes(key,rig,skip){
  var shape=shapes[key]||(shapes[key]=measure(rig,skip||[])), out=new THREE.Group();
  rig.group.updateWorldMatrix(true,true);
  jointsOf(rig).forEach(function(j,i){
    shape[i].forEach(function(s){
      var m=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,16),new THREE.MeshBasicMaterial({color:j[0]==="head"?0xff3030:j[0]==="torso"?0x30ff60:0x40a0ff,wireframe:true}));
      m.matrixAutoUpdate=false;
      m.matrix.multiplyMatrices(j[1].matrixWorld,new THREE.Matrix4().compose(new THREE.Vector3(s.x,(s.y0+s.y1)/2,s.z),new THREE.Quaternion(),new THREE.Vector3(s.rx,s.y1-s.y0,s.rz)));
      out.add(m);
    });
  });
  return out;
}
