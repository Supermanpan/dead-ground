/* Box geometry for collision and shots. Pure maths, so the tests can use it too. */
function clamp(v,lo,hi){ return Math.max(lo,Math.min(hi,v)); }
/* Offset of a point from a box, in the box's own directions when it is turned (o.yaw). */
function localTo(o,dx,dz){
  var c=Math.cos(o.yaw), s=Math.sin(o.yaw);
  return {x:dx*c-dz*s, z:dx*s+dz*c};
}
/* Is this spot over the box's footprint, or within `pad` of it? */
export function overBox(o,x,z,pad){
  pad=pad||0;
  var dx=x-o.x, dz=z-o.z;
  if (o.yaw){ var l=localTo(o,dx,dz); dx=l.x; dz=l.z; }
  return Math.abs(dx)<=o.hw+pad&&Math.abs(dz)<=o.hd+pad;
}
/* Same push as the straight case, done in the box's directions and turned back. */
export function pushTurned(pos,radius,o){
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
/* Which way the face nearest to a point on the box looks, as [x, y, z]. */
export function boxNormal(b,x,y,z){
  var yaw=b.yaw||0, l=yaw?localTo(b,x-b.x,z-b.z):{x:x-b.x,z:z-b.z};
  var ex=b.hw-Math.abs(l.x), ez=b.hd-Math.abs(l.z), up=b.h-y, down=y-(b.y0||0), least=Math.min(ex,ez,up,down);
  if (least===up) return [0,1,0];
  if (least===down) return [0,-1,0];
  var nx=least===ex?Math.sign(l.x):0, nz=least===ex?0:Math.sign(l.z), c=Math.cos(yaw), s=Math.sin(yaw);
  return [nx*c+nz*s,0,-nx*s+nz*c];
}
