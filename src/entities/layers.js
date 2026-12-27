/* How the dead find their way on a map with floors above each other. The ground, every upper floor and every
   flight of stairs become half-metre cells where a body fits; cells that a step apart in height can reach
   each other are joined. From each living player a flood spreads over them, and zombies walk downhill. */
import { overBox } from "../game/boxes";

var CELL=0.5, STEP=0.42, HEAD=1.7, FAR=65535;

/** One for a body of the given radius. map: {obstacles, platforms (only those marked `floor` are walked on), ramps, x0, z0, x1, z1} */
export function makeLayers(map,BODY){
  var NX=Math.ceil((map.x1-map.x0)/CELL), NZ=Math.ceil((map.z1-map.z0)/CELL), N=NX*NZ;
  var col=function(x){ return Math.max(0,Math.min(NX-1,Math.floor((x-map.x0)/CELL))); };
  var row=function(z){ return Math.max(0,Math.min(NZ-1,Math.floor((z-map.z0)/CELL))); };
  var midX=function(i){ return map.x0+(i+0.5)*CELL; }, midZ=function(j){ return map.z0+(j+0.5)*CELL; };
  /* heights to stand on, for every square */
  var levels=[]; for (var n=0;n<N;n++) levels.push([0]);
  function each(x0,z0,x1,z1,visit){ for (var j=row(z0);j<=row(z1);j++) for (var i=col(x0);i<=col(x1);i++) visit(i,j,j*NX+i,midX(i),midZ(j)); }
  map.platforms.forEach(function(p){
    if (p.floor) each(p.x-p.hw,p.z-p.hd,p.x+p.hw,p.z+p.hd,function(i,j,c,x,z){ if (overBox(p,x,z)) levels[c].push(p.y); });
  });
  map.ramps.forEach(function(r){
    each(r.x0,r.z0,r.x1,r.z1,function(i,j,c,x,z){
      if (x<r.x0||x>r.x1||z<r.z0||z>r.z1) return;
      var y=r.axis==="x"?r.y0+(r.y1-r.y0)*(x-r.x0)/(r.x1-r.x0):r.y0+(r.y1-r.y0)*(z-r.z0)/(r.z1-r.z0);
      levels[c]=levels[c].filter(function(f){ return f>y||f<y-HEAD; }).concat(y);           /* nobody stands inside the stairs */
    });
  });
  map.obstacles.forEach(function(o){
    if (o.mover) return;                                              /* barricades get torn down */
    var r=(o.yaw?Math.hypot(o.hw,o.hd):Math.max(o.hw,o.hd))+BODY, under=o.y0||0;
    each(o.x-r,o.z-r,o.x+r,o.z+r,function(i,j,c,x,z){
      var l=levels[c]; if (!l.length||!overBox(o,x,z,BODY)) return;
      levels[c]=l.filter(function(y){ return !(o.h>y+0.55&&under<y+HEAD); });
    });
  });
  /* number the free cells */
  var first=new Int32Array(N+1), count=0;
  for (var c=0;c<N;c++){ first[c]=count; count+=levels[c].length; }
  first[N]=count;
  var H=new Float32Array(count), at=new Int32Array(count);
  for (c=0;c<N;c++) levels[c].forEach(function(y,k){ H[first[c]+k]=y; at[first[c]+k]=c; });
  function find(i,j,y){                                               /* the free cell there that is one step from height y */
    if (i<0||j<0||i>=NX||j>=NZ) return -1;
    var best=-1, bd=STEP;
    for (var c=j*NX+i,k=first[c];k<first[c+1];k++){ var d=Math.abs(H[k]-y); if (d<=bd){ bd=d; best=k; } }
    return best;
  }
  /* the cell somebody stands in, who may be up on a step, a bed or a body */
  function under(x,y,z){
    var i=col(x), j=row(z), best=-1, bd=9;
    for (var c=j*NX+i,k=first[c];k<first[c+1];k++){ var up=y-H[k]; if (up>-STEP-0.05&&up<0.7&&Math.abs(up)<bd){ bd=Math.abs(up); best=k; } }
    return best;
  }
  var DIR=[[1,0],[-1,0],[0,1],[0,-1]], link=new Int32Array(count*4);
  for (var a=0;a<count;a++){ var ai=at[a]%NX, aj=(at[a]-ai)/NX; for (var d=0;d<4;d++) link[a*4+d]=find(ai+DIR[d][0],aj+DIR[d][1],H[a]); }
  var queue=new Int32Array(count), fields={}, home=null;

  function flood(dist,s){
    dist.fill(FAR); if (s<0) return;
    var head=0, tail=0; dist[s]=0; queue[tail++]=s;
    while (head<tail){ var c=queue[head++], d=dist[c]+1; for (var k=c*4;k<c*4+4;k++){ var n=link[k]; if (n>=0&&dist[n]>d){ dist[n]=d; queue[tail++]=n; } } }
  }
  /* the free cell nearest to a point: a player may stand on a crate, a zombie may be squeezed against a wall */
  function nearest(x,y,z,most,within){
    var ci=col(x), cj=row(z), best=-1, bd=1e9;
    for (var r=0;r<=most;r++){
      for (var j=cj-r;j<=cj+r;j++) for (var i=ci-r;i<=ci+r;i++){
        if (Math.max(Math.abs(i-ci),Math.abs(j-cj))!==r||i<0||j<0||i>=NX||j>=NZ) continue;
        for (var c=j*NX+i,k=first[c];k<first[c+1];k++){
          if (within&&within[k]===FAR) continue;
          var up=y-H[k], e=Math.hypot(midX(i)-x,midZ(j)-z)+(up<-0.7?-up*6:Math.max(0,up)*(up<2.3?0.6:4));
          if (e<bd){ bd=e; best=k; }
        }
      }
      if (best>=0&&bd<(r+1)*CELL) break;
    }
    return best;
  }
  /* walks a straight line from a cell; the height it arrives at, or null when something is in the way */
  function walk(x0,y0,z0,x1,z1){
    var len=Math.hypot(x1-x0,z1-z0), n=Math.max(1,Math.ceil(len/0.3)), y=y0;
    for (var k=1;k<=n;k++){ var c=find(col(x0+(x1-x0)*k/n),row(z0+(z1-z0)*k/n),y); if (c<0) return null; y=H[c]; }
    return y;
  }
  var nav={
    count:count,
    /* once a frame: targets [{id,x,y,z}]. One flood a frame at most. */
    tick:function(now,targets){
      var stale=null;
      targets.forEach(function(t){
        var f=fields[t.id]||(fields[t.id]={dist:new Uint16Array(count),at:-9,cell:-1});
        var c=Math.floor(t.x*2)+","+Math.floor(t.z*2)+","+Math.round(t.y);
        if ((c!==f.cell||now-f.at>3)&&now-f.at>0.25&&(!stale||f.at<stale.f.at)) stale={f:f,t:t,c:c};
      });
      if (stale){ stale.f.cell=stale.c; stale.f.at=now; stale.f.end=nearest(stale.t.x,stale.t.y||0,stale.t.z,6,home); flood(stale.f.dist,stale.f.end); }
    },
    reset:function(){ fields={}; },
    /* does it end close enough to the target for a blow? */
    leads:function(id,t){ var f=fields[id]; return !!f&&f.at>=0&&f.end>=0&&Math.abs(H[f.end]-t.y)<1.7&&Math.hypot(midX(at[f.end]%NX)-t.x,midZ((at[f.end]-at[f.end]%NX)/NX)-t.z)<1.3; },
    /* where to walk next, or null when there is no way. tight: caught on something, go cell by cell */
    step:function(id,p,t,tight){
      var f=fields[id]; if (!f||f.at<0) return null;
      var here=under(p.x,p.y,p.z);
      if (!tight&&here>=0&&Math.hypot(t.x-p.x,t.z-p.z)<14){ var end=walk(p.x,H[here],p.z,t.x,t.z); if (end!==null&&Math.abs(end-t.y)<2.2) return [t.x,t.z]; }
      var c=here>=0&&f.dist[here]<FAR?here:nearest(p.x,p.y,p.z,5,f.dist);
      if (c<0) return null;
      var out=[midX(at[c]%NX),midZ((at[c]-at[c]%NX)/NX),H[c]];
      for (var s=0;s<24&&f.dist[c]>0;s++){
        var best=-1, bd=f.dist[c];
        for (var k=c*4;k<c*4+4;k++) if (link[k]>=0&&f.dist[link[k]]<bd){ best=link[k]; bd=f.dist[best]; }
        if (best<0) break;
        c=best;
        var i=at[c]%NX, px=midX(i), pz=midZ((at[c]-i)/NX);
        if (here<0||tight){ if (s>=(tight?1:3)) break; }          /* just off the way: join it further on, not where it was left */
        else { var y=walk(p.x,H[here],p.z,px,pz); if (y===null||Math.abs(y-H[c])>0.3) break; }     /* cut corners only where a body fits */
        out=[px,pz,H[c]];
      }
      return out;
    },
    /* cells that can be walked to from the middle of the map */
    anchor:function(x,y,z){ home=new Uint16Array(count); flood(home,nearest(x,y,z,6)); },
    /* the nearest spot somebody can be put, as [x, z, y] */
    put:function(x,y,z){ var c=nearest(x,y,z,16,home); if (c<0) return null; var i=at[c]%NX; return [midX(i),midZ((at[c]-i)/NX),H[c]]; },
    reaches:function(x,y,z){ var c=nearest(x,y,z,2); return c>=0&&(!home||home[c]<FAR); },
    /* for checks */
    cells:function(){ var out=[]; for (var k=0;k<count;k++){ var i=at[k]%NX; out.push([midX(i),H[k],midZ((at[k]-i)/NX),home?home[k]:0]); } return out; }
  };
  return nav;
}
