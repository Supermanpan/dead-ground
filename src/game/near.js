/* Finds the boxes around a spot without looking at all of them. Small lists are simply handed back. */
var SIZE=4, PAD=1.7, FEW=600, made=new WeakMap(), NONE=[];

function build(list){
  var cells=new Map();
  list.forEach(function(o){
    var r=PAD+(o.yaw?Math.hypot(o.hw,o.hd):0), rx=o.yaw?r:o.hw+PAD, rz=o.yaw?r:o.hd+PAD;
    for (var i=Math.floor((o.x-rx)/SIZE);i<=Math.floor((o.x+rx)/SIZE);i++) for (var j=Math.floor((o.z-rz)/SIZE);j<=Math.floor((o.z+rz)/SIZE);j++){
      var k=i*4096+j, c=cells.get(k); if (c) c.push(o); else cells.set(k,[o]);
    }
  });
  return {n:list.length,last:list[list.length-1],cells:cells};
}
/** Everything in the list whose footprint could touch a circle of up to 1.7 m round this spot, in the list's order. */
export function near(list,x,z){
  if (list.length<FEW) return list;
  var m=made.get(list);
  if (!m||m.n!==list.length||m.last!==list[list.length-1]){ m=build(list); made.set(list,m); }
  return m.cells.get(Math.floor(x/SIZE)*4096+Math.floor(z/SIZE))||NONE;
}
/** The list has been given other contents. */
export function forget(list){ made.delete(list); }
