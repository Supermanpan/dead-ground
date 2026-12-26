/* Zombie Survival: once you have bled out you see through the eyes of somebody who is still fighting. */
import { S } from "../core/state.js";
import { $ } from "../core/utils";
import { viewmodel } from "../render/guns.js";
import { NET } from "../net/common.js";

var eye=1.62, on=false;
export function spectateTick(){
  if (!NET.dead){
    if (on){ on=false; S.spec=null; S.specTurn=0; Object.keys(NET.avatars).forEach(function(id){ NET.avatars[id].group.visible=true; }); viewmodel.visible=true; }
    return;
  }
  on=true; viewmodel.visible=false;
  var up=Object.keys(NET.avatars).filter(function(id){ var p=NET.players[id]; return p&&!p.dead&&!p.away&&NET.avatars[id].pose; });
  var n=S.specTurn||0, who=up.length?up[((n%up.length)+up.length)%up.length]:null;
  Object.keys(NET.avatars).forEach(function(id){ NET.avatars[id].group.visible=id!==who; });
  $("downedsub").textContent=who?"Watching "+NET.players[who].name+(up.length>1?" · click for the next player":"")+" · you are back next wave":"You are back next wave";
  if (!who){ S.spec=null; return; }
  var p=NET.players[who], pose=NET.avatars[who].pose;
  eye+=((p.downed?0.62:p.crouch?1.08:1.62)-eye)*0.2;
  S.spec={x:pose.x,y:pose.y+eye,z:pose.z,yaw:pose.yaw,pitch:pose.pitch};
}
