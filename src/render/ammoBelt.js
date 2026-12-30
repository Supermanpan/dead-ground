/* The belt of a machine gun: rounds that climb out of the box, over the edge and under the cover, one place further with every shot.
   The Blender models have a few rounds fixed to the box; those are cut away and this takes their place. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { gunShine } from "./guns.js";

/* The way the belt takes, seen from behind the gun: [to the right, up], from under the cover down into the box. `z` is where the
   middle of a round lies, `lid` the top of the box: whatever stands above it goes. In metres, from the middle of the gun. */
var BELTS={
  negev:{z:-0.2012,lid:-0.034,path:[[0.006,0.0327],[-0.012,0.0333],[-0.03,0.0315],[-0.0435,0.0205],[-0.0485,0.003],[-0.0465,-0.0145],[-0.039,-0.03],[-0.03,-0.044]]},
  lmg:{z:-0.2196,lid:-0.0294,path:[[0.006,0.035],[-0.012,0.0356],[-0.029,0.0335],[-0.0425,0.0225],[-0.0475,0.005],[-0.0455,-0.012],[-0.038,-0.027],[-0.029,-0.04]]},
};
var PITCH=0.0128, belts={}, at=new THREE.Vector3(), way=new THREE.Vector3(), m4=new THREE.Matrix4(), q=new THREE.Quaternion(), one=new THREE.Vector3(1,1,1), Z=new THREE.Vector3(0,0,1);
var round=null, metal=null;
function lathe(points,color,sides){
  var g=new THREE.LatheGeometry(points.map(function(p){ return new THREE.Vector2(p[0],p[1]); }),sides||10), c=new THREE.Color(color), n=g.attributes.position.count, col=new Float32Array(n*3);
  for (var i=0;i<n;i++) c.toArray(col,i*3);
  g.setAttribute("color",new THREE.BufferAttribute(col,3)); return g.rotateX(-Math.PI/2);          /* nose towards the muzzle */
}
function makeRound(){
  round=mergeGeometries([
    lathe([[0,-0.03],[0.0055,-0.03],[0.0055,-0.0285],[0.0045,-0.028],[0.0053,-0.0265],[0.0051,0.0125],[0.0034,0.0185],[0.0033,0.0215]],0xc9973c),
    lathe([[0.0033,0.0215],[0.0029,0.0295],[0.0016,0.0355],[0,0.0378]],0xb4663a),
    lathe([[0.0061,-0.009],[0.0061,0.003]],0x3a3c40)]);
  /* the link reaches over to the next round */
  metal=new THREE.MeshStandardMaterial({vertexColors:true,metalness:0.85,roughness:0.34,envMap:gunShine,envMapIntensity:0.9,side:THREE.DoubleSide});
}
/* Every loose piece of the mesh that stands on the box and is as thin as a round. */
function withoutRounds(geo,lid){
  var p=geo.attributes.position, n=p.count, root=[], seen=new Map(), i, find=function(a){ while (root[a]!==a) a=root[a]=root[root[a]]; return a; };
  for (i=0;i<n;i++){ var key=Math.round(p.getX(i)*2e4)+","+Math.round(p.getY(i)*2e4)+","+Math.round(p.getZ(i)*2e4); if (seen.has(key)) root[i]=seen.get(key); else { seen.set(key,i); root[i]=i; } }
  var idx=geo.index, count=idx?idx.count:n, get=function(k){ return idx?idx.getX(k):k; };
  for (i=0;i<count;i+=3){ var a=find(get(i)); root[find(get(i+1))]=a; root[find(get(i+2))]=a; }
  var box=new Map();
  for (i=0;i<n;i++){ var r=find(i), b=box.get(r); if (!b) box.set(r,b=[1,-1,-1]); b[0]=Math.min(b[0],p.getX(i)); b[1]=Math.max(b[1],p.getX(i)); b[2]=Math.max(b[2],p.getY(i)); }
  var keep=[];
  for (i=0;i<count;i+=3){ var c=box.get(find(get(i))); if (c[1]-c[0]>0.017||c[2]<lid+0.002) keep.push(get(i),get(i+1),get(i+2)); }
  var out=geo.clone(); out.setIndex(keep); return {geo:out,cut:count-keep.length};
}
/** Puts a moving belt on the box of `id`, if that gun has one. */
export function fitBelt(id,gm){
  var o=BELTS[id]; if (!o||!gm||!gm.anim||!gm.anim.mag) return;
  if (!round) makeRound();
  var mag=gm.anim.mag, seat=mag.userData.seat||mag.position, box=mag.children.filter(function(c){ return c.isMesh&&!c.isInstancedMesh; })[0];
  if (!box) return;
  mag.children.filter(function(c){ return c.isInstancedMesh; }).forEach(function(c){ mag.remove(c); });
  var bare=withoutRounds(box.geometry,o.lid-seat.y); box.geometry=bare.geo;
  var curve=new THREE.CatmullRomCurve3(o.path.map(function(p){ return new THREE.Vector3(p[0]-seat.x,p[1]-seat.y,0); })), len=curve.getLength(), n=Math.floor(len/PITCH)+1;
  var mesh=new THREE.InstancedMesh(round,metal,n); mesh.position.z=o.z-seat.z; mesh.frustumCulled=false; mesh.userData.belt=true; mag.add(mesh);
  belts[id]={curve:curve,len:len,n:n,mesh:mesh,ammo:null,step:0,cut:bare.cut};
  lay(belts[id],mesh,0,1e9);
}
/* `step` is how far the belt still has to come after a shot, in rounds. The first `left` rounds are there. */
function lay(b,mesh,step,left,shake){
  for (var i=0;i<b.n;i++){
    var u=(i+step)*PITCH/b.len;
    if (i>=left||u>1){ m4.makeScale(0,0,0); mesh.setMatrixAt(i,m4); continue; }
    b.curve.getPointAt(u,at); b.curve.getTangentAt(u,way);
    at.x+=(shake||0)*Math.sin(u*Math.PI)*0.0035*Math.sin(i*2.1+b.ammo);
    mesh.setMatrixAt(i,m4.compose(at,q.setFromAxisAngle(Z,Math.atan2(way.y,way.x)),one));
  }
  mesh.instanceMatrix.needsUpdate=true;
}
/** Once a frame for the gun in your hands. `ammo` rounds are left; `spares` are the old and the new box during a reload. */
export function runBelt(id,ammo,dt,fresh,spares){
  var b=belts[id]; if (!b) return;
  if (b.ammo!==null&&ammo<b.ammo) b.step=Math.min(1.6,b.step+(b.ammo-ammo)); else if (ammo!==b.ammo) b.step=0;
  b.ammo=ammo; var moving=b.step>0.001;
  b.step*=Math.exp(-28*dt); if (b.step<0.004) b.step=0;
  lay(b,b.mesh,b.step,fresh?1e9:ammo,moving?b.step:0);
  if (spares) spares.forEach(function(s,k){ var own=s.children.filter(function(c){ return c.userData.belt; })[0]; if (own) lay(b,own,0,k?1e9:ammo,0); });
}
export function beltState(id){ var b=belts[id]; if (!b) return null; var out=[]; for (var i=0;i<b.n;i++){ b.mesh.getMatrixAt(i,m4); out.push([m4.elements[12],m4.elements[13],m4.elements[0]||m4.elements[1]?1:0]); } return {cut:b.cut,rounds:out}; }
