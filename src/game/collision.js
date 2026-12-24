import { clamp } from "../core/utils";
import { obstacles } from "../render/renderer.js";
import { ARENA } from "../world/environment.js";


/* ============================== collision ============================== */
/* Offset of a point from a box, in the box's own directions when it is turned (o.yaw). */
function localTo(o,dx,dz){
  var c=Math.cos(o.yaw), s=Math.sin(o.yaw);
  return {x:dx*c-dz*s, z:dx*s+dz*c};
}
/* Is this spot over the box's footprint? */
export function overBox(o,x,z){
  var dx=x-o.x, dz=z-o.z;
  if (o.yaw){ var l=localTo(o,dx,dz); dx=l.x; dz=l.z; }
  return Math.abs(dx)<=o.hw&&Math.abs(dz)<=o.hd;
}
/* Same push as the straight case, done in the box's directions and turned back. */
function pushTurned(pos,radius,o){
  var l=localTo(o,pos.x-o.x,pos.z-o.z);
  if (Math.abs(l.x)>o.hw+radius||Math.abs(l.z)>o.hd+radius) return;
  var cx=clamp(l.x,-o.hw,o.hw), cz=clamp(l.z,-o.hd,o.hd);
  var ddx=l.x-cx, ddz=l.z-cz, d2=ddx*ddx+ddz*ddz;
  if (d2>=radius*radius) return;
  if (d2>0.0001){ var d=Math.sqrt(d2); l.x=cx+ddx/d*radius; l.z=cz+ddz/d*radius; }
  else if (o.hw-Math.abs(l.x)<o.hd-Math.abs(l.z)) l.x=(l.x>=0?1:-1)*(o.hw+radius);
  else l.z=(l.z>=0?1:-1)*(o.hd+radius);
  var c=Math.cos(o.yaw), s=Math.sin(o.yaw);
  pos.x=o.x+l.x*c+l.z*s; pos.z=o.z-l.x*s+l.z*c;
}
export function collideCircle(pos,radius,footY){
  footY=(footY===undefined?(pos.y||0):footY);
  pos.x=clamp(pos.x,-ARENA+radius,ARENA-radius);
  pos.z=clamp(pos.z,-ARENA+radius,ARENA-radius);
  for (var i=0;i<obstacles.length;i++){
    var o=obstacles[i];
    if (o.h<=footY+0.55) continue;          /* low enough to step/jump over */
    if ((o.y0||0)>footY+1.7) continue;      /* overhead: deck slab, lintel, roof */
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
export function rayBox(o,d,b){
  if (b.yaw){
    var lo2=localTo(b,o.x-b.x,o.z-b.z), ld=localTo(b,d.x,d.z);
    return rayBox({x:lo2.x,y:o.y,z:lo2.z},{x:ld.x,y:d.y,z:ld.z},{x:0,z:0,hw:b.hw,hd:b.hd,h:b.h,y0:b.y0});
  }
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
