import { clamp } from "../core/utils";
import { obstacles } from "../render/renderer.js";
import { overBox, pushTurned } from "./boxes.js";
import { near } from "./near.js";
import { meshCeiling, meshCollide, onMesh } from "../world/walkMesh.js";
import { ARENA } from "../world/environment.js";


export { overBox, rayBox } from "./boxes.js";

/* ============================== collision ============================== */
export const HEAD=1.71;        /* how much room a standing player takes up */
/* The lowest thing over the head of someone standing here: a bridge, a lintel, a roof. Infinity in the open. */
export function ceilingAt(pos,radius){
  if (onMesh()) return meshCeiling(pos,radius,HEAD);
  var low=Infinity, list=near(obstacles,pos.x,pos.z);
  for (var i=0;i<list.length;i++){
    var o=list[i], under=o.y0||0;
    if (under<low&&under>=pos.y+HEAD-0.12&&(!o.group||o.group.visible)&&overBox(o,pos.x,pos.z,radius*0.85)) low=under;
  }
  return low;
}
export function collideCircle(pos,radius,footY){
  footY=(footY===undefined?(pos.y||0):footY);
  if (onMesh()){ meshCollide(pos,radius,footY); return; }
  pos.x=clamp(pos.x,-ARENA+radius,ARENA-radius);
  pos.z=clamp(pos.z,-ARENA+radius,ARENA-radius);
  var list=near(obstacles,pos.x,pos.z);
  for (var i=0;i<list.length;i++){
    var o=list[i];
    if (o.group&&!o.group.visible) continue;  /* a barrel that blew up */
    if (o.h<=footY+0.55) continue;          /* low enough to step/jump over */
    if ((o.y0||0)>footY+1.7) continue;      /* overhead: deck slab, lintel, roof */
    /* your head is in it already: pushing you out to the far side would throw you across the map */
    if ((o.y0||0)>footY+1.1&&overBox(o,pos.x,pos.z,-0.3)) continue;
    if (o.yaw){ pushTurned(pos,radius,o); continue; }
    var dx=pos.x-o.x, dz=pos.z-o.z;
    if (Math.abs(dx)>o.hw+radius||Math.abs(dz)>o.hd+radius) continue;
    var cx=clamp(pos.x,o.x-o.hw,o.x+o.hw), cz=clamp(pos.z,o.z-o.hd,o.z+o.hd);
    var ddx=pos.x-cx, ddz=pos.z-cz, d2=ddx*ddx+ddz*ddz;
    if (d2<radius*radius){
      if (d2>0.0001){
        var d=Math.sqrt(d2);
        pos.x=cx+ddx/d*radius; pos.z=cz+ddz/d*radius;
      } else {
        var px=o.hw+radius-Math.abs(dx), pz=o.hd+radius-Math.abs(dz);
        if (px<pz) pos.x=o.x+(dx>=0?1:-1)*(o.hw+radius);
        else pos.z=o.z+(dz>=0?1:-1)*(o.hd+radius);
      }
    }
  }
}
export function raySphere(o,d,c,r){
  var ox=o.x-c.x, oy=o.y-c.y, oz=o.z-c.z;
  var b=ox*d.x+oy*d.y+oz*d.z;
  var cc=ox*ox+oy*oy+oz*oz-r*r;
  var disc=b*b-cc;
  if (disc<0) return -1;
  var t=-b-Math.sqrt(disc);
  return t>0?t:-1;
}
export function raySegment(o,d,ax,az,y0,y1,r){
  /* vertical capsule approximated by sampling closest approach in XZ + height clamp */
  var t=(ax-o.x)*d.x+(az-o.z)*d.z;
  if (t<0) return -1;
  var px=o.x+d.x*t, py=o.y+d.y*t, pz=o.z+d.z*t;
  var dx=px-ax, dz=pz-az;
  var horiz=Math.sqrt(dx*dx+dz*dz);
  if (horiz>r) return -1;
  var cy=clamp(py,y0,y1);
  var dy=py-cy;
  if (Math.sqrt(horiz*horiz+dy*dy)>r) return -1;
  return t-Math.sqrt(Math.max(0,r*r-horiz*horiz));
}
