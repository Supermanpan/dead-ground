/* The bomb on the minimap: a small charge with wires, kept inside the round map.
   Carried it sits beside its carrier, dropped it blinks, planted it sends out red rings. */
export function drawBombIcon(g,x,y,W,how,now){
  if (how==="carried"){ x+=9; y-=8; }
  var C=W/2, dx=x-C, dy=y-C, far=Math.hypot(dx,dy), max=C-11;
  if (far>max){ x=C+dx/far*max; y=C+dy/far*max; }
  g.save(); g.translate(x,y);
  if (how==="planted"){
    var p=(now%1);
    g.strokeStyle="rgba(255,40,25,"+(1-p).toFixed(2)+")"; g.lineWidth=2;
    g.beginPath(); g.arc(0,0,7+p*9,0,7); g.stroke();
  }
  var red=how==="planted"||(how==="dropped"&&now%0.8<0.4);
  g.fillStyle=red?"#ff2a1a":"#ffb326"; g.strokeStyle="#120a05"; g.lineWidth=1.5;
  g.beginPath(); g.rect(-6.5,-4.5,13,9); g.fill(); g.stroke();
  g.lineWidth=1.2;
  g.beginPath(); g.moveTo(-2.4,-4.5); g.lineTo(-2.4,4.5); g.moveTo(2.4,-4.5); g.lineTo(2.4,4.5); g.stroke();   /* three sticks */
  g.beginPath(); g.moveTo(0,-4.5); g.quadraticCurveTo(1,-8.5,5,-8); g.stroke();                               /* the fuse wire */
  g.fillStyle="#fff"; g.beginPath(); g.arc(5,-8,1.4,0,7); g.fill();
  g.restore();
}
