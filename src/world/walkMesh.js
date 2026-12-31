/* Walking on a map that is one big mesh instead of boxes: floors, walls and ceilings are the very triangles you see.
   Nothing in here draws or needs a browser, so the tests can walk the map too. */
import * as THREE from "three";

var active=null, coming=false, ray=new THREE.Ray(), down=new THREE.Vector3(0,-1,0), above=new THREE.Vector3(0,1,0), box=new THREE.Box3(), nrm=new THREE.Vector3(), last=new WeakMap();
var STEP=0.55, BODY=1.7, WAIST=0.6, LEAP=1.5, SHOULDER=1.35, HEADWIDE=0.22, LEVELS=[0.6,1,1.35,1.6], dir=new THREE.Vector3(), spot={x:0,y:0,z:0};
/** `tree`: a MeshBVH in world space, "coming" while it loads, or null for a map made of boxes. `within(x,z,floor)`: optional, whether people may be over that floor (no to rooftops). */
export function useWalkMesh(tree,within){ coming=tree==="coming"; active=tree&&!coming?{tree:tree,within:within||null}:null; last=new WeakMap(); }
/** Also true while it is still loading: until then nobody moves or falls. */
export function onMesh(){ return coming||!!active; }

function cast(x,y,z,dir,far){ ray.origin.set(x,y,z); ray.direction.copy(dir); return active.tree.raycastFirst(ray,THREE.DoubleSide,0,far===undefined?200:far); }
/* The first floor below a height at one spot, or null over nothing. */
function floorBelow(x,z,y){ var h=cast(x,y,z,down); return h?h.point.y:null; }
var ROUND=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[0.7,0.7],[-0.7,0.7],[0.7,-0.7],[-0.7,-0.7]];
/** Same promise as groundHeightAt: the highest floor no more than a step above `curY`, under any part of a body `reach` wide. */
export function meshGround(x,z,curY,reach){
  if (coming) return curY;
  var best=null, n=reach?ROUND.length:1, fits=null;
  for (var i=0;i<n;i++){ var y=floorBelow(x+ROUND[i][0]*(reach||0),z+ROUND[i][1]*(reach||0),curY+0.65); if (y!==null&&(best===null||y>best)) best=y; }
  /* no stepping or landing on what has no room for you: then only on what is under your middle, or lower */
  if (n>1&&best!==null&&best>curY+0.02&&headroom(x,z,best)<best+BODY-0.1){
    for (i=0;i<n;i++){ y=floorBelow(x+ROUND[i][0]*reach,z+ROUND[i][1]*reach,curY+0.02); if (y!==null&&(fits===null||y>fits)) fits=y; }
    if (fits!==null) return fits;
  }
  return best===null?0:best;
}
/** The lowest floor at a spot, under every bridge and roof. */
export function meshBottom(x,z){ if (!active) return 0; var h=cast(x,-1,z,above); return h?h.point.y:0; }
/** The lowest thing over the head of someone standing here. Looks up from the waist, so a beam the head is already in counts too. */
export function meshCeiling(pos,radius,head){
  var low=Infinity; if (coming) return low;
  for (var i=0;i<ROUND.length;i++){ var h=cast(pos.x+ROUND[i][0]*radius*0.85,pos.y+WAIST,pos.z+ROUND[i][1]*radius*0.85,above,30); if (h&&h.point.y<low) low=h.point.y; }
  return low;
}
/* The part of a triangle between two heights, seen from above, as [x,z,x,z,...] */
var poly=[], cut=[];
function slice(t,lo,hi){
  poly.length=0; poly.push(t.a.x,t.a.y,t.a.z,t.b.x,t.b.y,t.b.z,t.c.x,t.c.y,t.c.z);
  for (var side=0;side<2;side++){
    cut.length=0; var n=poly.length/3;
    for (var i=0;i<n;i++){
      var a=i*3, b=((i+1)%n)*3, da=side?hi-poly[a+1]:poly[a+1]-lo, db=side?hi-poly[b+1]:poly[b+1]-lo;
      if (da>=0) cut.push(poly[a],poly[a+1],poly[a+2]);
      if (da>=0!==db>=0){ var k=da/(da-db); cut.push(poly[a]+(poly[b]-poly[a])*k,poly[a+1]+(poly[b+1]-poly[a+1])*k,poly[a+2]+(poly[b+2]-poly[a+2])*k); }
    }
    var swap=poly; poly=cut; cut=swap;
  }
  return poly;
}
/** Pushes a round body out of the walls. What is lower than a step, or over the head, is no wall. */
export function meshCollide(pos,radius,footY){
  var was=last.get(pos);
  if (coming){ if (was){ pos.x=was.x; pos.z=was.z; } else last.set(pos,{x:pos.x,z:pos.z,y:footY}); return; }
  var lo=footY+STEP, hi=footY+BODY;
  /* Put somewhere else (a new round, a teleport): start afresh there. */
  if (was&&(Math.abs(was.y-footY)>=3||Math.hypot(pos.x-was.x,pos.z-was.z)>LEAP)) was=null;
  if (!was){ settle(pos,radius,lo,hi); last.set(pos,{x:pos.x,z:pos.z,y:footY}); return; }
  /* fast or thrown: go there in pieces no longer than half the body, so that nothing is ever jumped over */
  var dx=pos.x-was.x, dz=pos.z-was.z, n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/(radius*0.5)));
  for (var i=0;i<n;i++){
    var x=was.x+dx/n, z=was.z+dz/n;
    pos.x=x; pos.z=z; settle(pos,radius,lo,hi);
    if (!open(was,pos.x,pos.z,radius,footY)){
      /* slide along what is in the way, if there is room to */
      if (open(was,x,was.z,radius*0.98,footY,true)){ pos.x=x; pos.z=was.z; }
      else if (open(was,was.x,z,radius*0.98,footY,true)){ pos.x=was.x; pos.z=z; }
      else { pos.x=was.x; pos.z=was.z; break; }
    }
    was.x=pos.x; was.z=pos.z;
  }
  was.x=pos.x; was.z=pos.z; was.y=footY;
}
/* May someone go from `was` to here? Not through anything drawn, not out over nothing or onto a roof, and not with the head into a beam. */
function open(was,x,z,radius,footY,walls){
  if (walls){ spot.x=x; spot.z=z; settle(spot,radius,footY+STEP,footY+BODY); if (Math.hypot(spot.x-x,spot.z-z)>0.01) return false; }
  var dx=x-was.x, dz=z-was.z, far=Math.hypot(dx,dz);
  if (far>1e-6){ dir.set(dx/far,0,dz/far); for (var i=0;i<LEVELS.length;i++) if (cast(was.x,footY+LEVELS[i],was.z,dir,far+0.02)) return false; }
  var floor=floorBelow(x,z,footY+0.65);
  if (floor===null||(active.within&&!active.within(x,z,floor))) return false;
  /* nor up onto something there is no room to stand on */
  var up=meshGround(x,z,footY,radius*0.86);
  if (up>footY+0.02&&headroom(x,z,up)<up+BODY-0.08&&up>meshGround(was.x,was.z,footY,radius*0.86)+0.02) return false;
  var top=headroom(x,z,footY);
  return top>=footY+BODY-0.03||top>=headroom(was.x,was.z,footY)-1e-3;
}
function headroom(x,z,footY){
  var low=Infinity;
  for (var i=0;i<ROUND.length;i++){ var h=cast(x+ROUND[i][0]*HEADWIDE*0.85,footY+WAIST,z+ROUND[i][1]*HEADWIDE*0.85,above,BODY); if (h&&h.point.y<low) low=h.point.y; }
  return low;
}
/* The body up to the shoulders, then the head, which is narrower: arches are lower at the sides. */
function settle(pos,radius,lo,hi){
  var neck=lo-STEP+SHOULDER;
  for (var turn=0;turn<5;turn++) if (!push(pos,radius,lo,neck)&!push(pos,Math.min(radius,HEADWIDE),neck,hi)) return;
}
/* One push out of the nearest wall. Tells whether there was one. */
function push(pos,radius,lo,hi){
  var best=radius-1e-4, bx=0, bz=0;
  box.min.set(pos.x-radius,lo,pos.z-radius); box.max.set(pos.x+radius,hi,pos.z+radius);
  active.tree.shapecast({
    intersectsBounds:function(b){ return b.intersectsBox(box); },
    intersectsTriangle:function(t){
      if (Math.abs(t.getNormal(nrm).y)>0.7) return false;          /* floors and ceilings are not walls; their sides are */
      var p=slice(t,lo,hi), n=p.length/3; if (n<2) return false;
      for (var i=0;i<n;i++){
        var a=i*3, b=((i+1)%n)*3, ex=p[b]-p[a], ez=p[b+2]-p[a+2], px=pos.x-p[a], pz=pos.z-p[a+2], l=ex*ex+ez*ez;
        var k=l>1e-10?Math.max(0,Math.min(1,(px*ex+pz*ez)/l)):0, qx=pos.x-p[a]-ex*k, qz=pos.z-p[a+2]-ez*k, d=Math.hypot(qx,qz);
        if (d<best&&d>1e-6){ best=d; bx=qx/d; bz=qz/d; }
      }
      return false;
    }
  });
  if (best>=radius-1e-4) return false;
  pos.x+=bx*(radius-best); pos.z+=bz*(radius-best);
  return true;
}
