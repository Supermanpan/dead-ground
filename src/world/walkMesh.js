/* Walking on a map that is one big mesh instead of boxes: floors, walls and ceilings are the very triangles you see.
   Nothing in here draws or needs a browser, so the tests can walk the map too. */
import * as THREE from "three";

var active=null, coming=false, ray=new THREE.Ray(), down=new THREE.Vector3(0,-1,0), above=new THREE.Vector3(0,1,0), box=new THREE.Box3(), nrm=new THREE.Vector3(), last=new WeakMap();
var STEP=0.55, BODY=1.7;
/** `tree`: a MeshBVH in world space, "coming" while it loads, or null for a map made of boxes. `within(x,z)`: optional, where people may be at all. */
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
  var best=null, n=reach?ROUND.length:1;
  for (var i=0;i<n;i++){ var y=floorBelow(x+ROUND[i][0]*(reach||0),z+ROUND[i][1]*(reach||0),curY+0.65); if (y!==null&&(best===null||y>best)) best=y; }
  return best===null?0:best;
}
/** The lowest floor at a spot, under every bridge and roof. */
export function meshBottom(x,z){ if (!active) return 0; var h=cast(x,-1,z,above); return h?h.point.y:0; }
/** The lowest thing over the head of someone standing here. */
export function meshCeiling(pos,radius,head){
  var low=Infinity; if (coming) return low;
  for (var i=0;i<ROUND.length;i++){ var h=cast(pos.x+ROUND[i][0]*radius*0.85,pos.y+head-0.14,pos.z+ROUND[i][1]*radius*0.85,above,30); if (h&&h.point.y<low) low=h.point.y; }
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
  /* fast or thrown: go there in pieces no longer than half the body, so that nothing is ever jumped over */
  if (was&&Math.abs(was.y-footY)<3){
    var dx=pos.x-was.x, dz=pos.z-was.z, far=Math.hypot(dx,dz), n=Math.ceil(far/(radius*0.5));
    if (n>1&&far<6){ pos.x=was.x; pos.z=was.z; for (var i=0;i<n;i++){ pos.x+=dx/n; pos.z+=dz/n; settle(pos,radius,lo,hi); } }
    else settle(pos,radius,lo,hi);
  } else settle(pos,radius,lo,hi);
  /* never out over nothing: the other side of a wall top has no floor */
  if (floorBelow(pos.x,pos.z,footY+0.65)===null||(active.within&&!active.within(pos.x,pos.z,footY))){
    if (was&&Math.hypot(pos.x-was.x,pos.z-was.z)<6){ pos.x=was.x; pos.z=was.z; }
    return;
  }
  if (was){ was.x=pos.x; was.z=pos.z; was.y=footY; } else last.set(pos,{x:pos.x,z:pos.z,y:footY});
}
function settle(pos,radius,lo,hi){
  for (var turn=0;turn<5;turn++){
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
    if (best>=radius-1e-4) return;
    pos.x+=bx*(radius-best); pos.z+=bz*(radius-best);
  }
}
