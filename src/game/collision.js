import { clamp } from "../core/utils";
import { obstacles } from "../render/renderer.js";
import { ARENA } from "../world/environment.js";


/* ============================== collision ============================== */
export function collideCircle(pos,radius,footY){
  footY=(footY===undefined?(pos.y||0):footY);
  pos.x=clamp(pos.x,-ARENA+radius,ARENA-radius);
  pos.z=clamp(pos.z,-ARENA+radius,ARENA-radius);
  for (var i=0;i<obstacles.length;i++){
    var o=obstacles[i];
    if (o.h<=footY+0.55) continue;          /* low enough to step/jump over */
    if ((o.y0||0)>footY+1.7) continue;      /* overhead: deck slab, lintel, roof */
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
export function rayBox(o,d,b){
  var tmin=0,tmax=Infinity;
  var axes=[["x",b.x-b.hw,b.x+b.hw],["z",b.z-b.hd,b.z+b.hd],["y",b.y0||0,b.h]];
  for (var i=0;i<3;i++){
    var ax=axes[i][0], lo=axes[i][1], hi=axes[i][2];
    if (Math.abs(d[ax])<1e-8){ if (o[ax]<lo||o[ax]>hi) return -1; }
    else{
      var t1=(lo-o[ax])/d[ax], t2=(hi-o[ax])/d[ax];
      if (t1>t2){ var tmp=t1;t1=t2;t2=tmp; }
      tmin=Math.max(tmin,t1); tmax=Math.min(tmax,t2);
      if (tmin>tmax) return -1;
    }
  }
  return tmin;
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
