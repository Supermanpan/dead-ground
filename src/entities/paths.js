/* Zombie Survival: how the dead find their way. A one-metre grid of the city says where a body fits; from
   each living player a flood spreads over it, and a zombie simply walks towards smaller numbers. That
   works everywhere, along the outer walls as well as in the middle, and round any corner or closed door. */
import { obstacles } from "../render/renderer.js";
import { ARENA } from "../world/environment.js";
import { DOORS } from "../world/zones.js";
import { overBox } from "../game/boxes.js";

var N=0, BODY=0.42, FAR=65535;                      /* N is known once the city has been built */
var solid=null, doorKey="", fields={}, queue=null;
var cell=function(v){ return Math.max(0,Math.min(N-1,Math.floor(v+ARENA))); };
var mid=function(i){ return i-ARENA+0.5; };

/* The garage ramp starts at street level but leads up: people on the ground go round it. */
function onRamp(x,z){ return x>45&&x<55&&Math.abs(z)<5.6; }
function build(){
  if (!N){ N=ARENA*2; queue=new Int32Array(N*N); }
  solid=new Uint8Array(N*N);
  obstacles.forEach(function(o){
    if (o.h<=0.55||(o.y0||0)>1.7||o.barricade||o.barrel) return;       /* stepped over, overhead, or torn down */
    if (o.door!==undefined&&o.mover&&isOpenDoor(o)) return;
    var r=Math.hypot(o.hw,o.hd)+BODY+1, x0=cell(o.x-r), x1=cell(o.x+r), z0=cell(o.z-r), z1=cell(o.z+r);
    for (var i=x0;i<=x1;i++) for (var j=z0;j<=z1;j++)
      if (overBox(o,mid(i),mid(j),BODY)) solid[j*N+i]=1;
  });
  for (var a=0;a<N;a++) for (var b=0;b<N;b++) if (onRamp(mid(a),mid(b))) solid[b*N+a]=1;
}
function isOpenDoor(o){ return DOORS.some(function(d){ return d.obstacle===o&&d.open>0.6; }); }
function free(i,j){ return i>=0&&j>=0&&i<N&&j<N&&!solid[j*N+i]; }
/* The free cell nearest to a point: a player may stand on a crate, a zombie may be squeezed against a wall. */
function nearest(x,z,most){
  var ci=cell(x), cj=cell(z);
  for (var r=0;r<=most;r++){
    var best=-1, bd=1e9;
    for (var i=ci-r;i<=ci+r;i++) for (var j=cj-r;j<=cj+r;j++){
      if (Math.max(Math.abs(i-ci),Math.abs(j-cj))!==r||!free(i,j)) continue;
      var d=Math.hypot(mid(i)-x,mid(j)-z);
      if (d<bd){ bd=d; best=j*N+i; }
    }
    if (best>=0) return best;
  }
  return -1;
}
function flood(f,x,z){
  f.dist.fill(FAR);
  var s=nearest(x,z,4), head=0, tail=0;
  if (s<0) return;
  f.dist[s]=0; queue[tail++]=s;
  while (head<tail){
    var c=queue[head++], i=c%N, j=(c-i)/N, d=f.dist[c]+1;
    if (i>0&&!solid[c-1]&&f.dist[c-1]>d){ f.dist[c-1]=d; queue[tail++]=c-1; }
    if (i<N-1&&!solid[c+1]&&f.dist[c+1]>d){ f.dist[c+1]=d; queue[tail++]=c+1; }
    if (j>0&&!solid[c-N]&&f.dist[c-N]>d){ f.dist[c-N]=d; queue[tail++]=c-N; }
    if (j<N-1&&!solid[c+N]&&f.dist[c+N]>d){ f.dist[c+N]=d; queue[tail++]=c+N; }
  }
}
/* Can a body walk straight from here to there? */
function straight(x0,z0,x1,z1){
  var len=Math.hypot(x1-x0,z1-z0), n=Math.ceil(len/0.45);
  for (var k=1;k<n;k++) if (!free(cell(x0+(x1-x0)*k/n),cell(z0+(z1-z0)*k/n))) return false;
  return true;
}
export function resetPaths(){ solid=null; fields={}; }
/* Once a frame, before the zombies move. targets: [{id,x,z}] on street level. */
export function pathTick(now,targets){
  var key=DOORS.map(function(d){ return d.open>0.6?1:0; }).join("");
  if (!solid||key!==doorKey){ doorKey=key; build(); Object.keys(fields).forEach(function(id){ fields[id].at=-9; }); }
  var stale=null;
  targets.forEach(function(t){
    var f=fields[t.id]||(fields[t.id]={dist:new Uint16Array(N*N),at:-9,i:-1,j:-1});
    var i=cell(t.x), j=cell(t.z);
    if ((i!==f.i||j!==f.j||now-f.at>3)&&now-f.at>0.25&&(!stale||f.at<stale.f.at)) stale={f:f,t:t,i:i,j:j};
  });
  if (stale){ stale.f.i=stale.i; stale.f.j=stale.j; stale.f.at=now; flood(stale.f,stale.t.x,stale.t.z); }    /* one flood a frame at most */
}
/* The point to walk to next on the way to a target, or null when there is no way (or no need for one).
   tight: caught on something, so go cell by cell. */
export function pathStep(id,x,z,tx,tz,tight){
  var f=fields[id];
  if (!f||f.at<0||!solid) return null;
  if (!tight&&straight(x,z,tx,tz)&&free(cell(x),cell(z))) return [tx,tz];
  var c=nearest(x,z,3);
  if (c<0||f.dist[c]===FAR) return null;
  var out=[mid(c%N),mid((c-c%N)/N)], here=!free(cell(x),cell(z));
  for (var step=0;step<14&&f.dist[c]>0;step++){
    var i=c%N, j=(c-i)/N, best=c;
    [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]].forEach(function(d){
      if (!free(i+d[0],j+d[1])||(d[0]&&d[1]&&(!free(i+d[0],j)||!free(i,j+d[1])))) return;
      var n=(j+d[1])*N+i+d[0];
      if (f.dist[n]<f.dist[best]) best=n;
    });
    if (best===c) break;
    c=best;
    var px=mid(c%N), pz=mid((c-c%N)/N);
    if (step>0&&(here||tight||!straight(x,z,px,pz))) break;       /* cut corners only where a body fits */
    out=[px,pz];
  }
  return out;
}
/* For checks. */
export function pathInfo(id){ var f=fields[id]; return f?{reach:f.dist.reduce(function(n,d){ return n+(d<FAR?1:0); },0),solid:solid.reduce(function(a,b){ return a+b; },0)}:null; }
