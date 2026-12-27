import { S } from "../core/state.js";
import { rand } from "../core/utils";
import { scene } from "../render/renderer.js";
import { baseFog, feedItem, rain, rainGeo } from "../game/meta.js";
import { NET } from "../net/common.js";
import { PLACE } from "./place.js";

function raining(){ var p=S.player.pos; return S.G.weather==="rain"&&!S.inMenu&&!(PLACE.indoors&&PLACE.indoors(p.x,p.y,p.z)); }


/* weather */
export function updateWeather(dt){
  if (NET.mode==="guest"){
    rain.visible=raining();
    if (rain.visible){
      var pos2=rainGeo.attributes.position.array;
      for (var i2=0;i2<pos2.length;i2+=3){
        pos2[i2+1]-=dt*17; pos2[i2]+=dt*2.2;
        if (pos2[i2+1]<0){ pos2[i2+1]=24; pos2[i2]=rand(-34,34); pos2[i2+2]=rand(-34,34); }
      }
      rainGeo.attributes.position.needsUpdate=true;
      rain.position.set(S.player.pos.x,S.player.pos.y,S.player.pos.z);
    }
    return;
  }
  S.G.weatherT-=dt;
  if (S.G.weatherT<=0){
    S.G.weatherT=rand(55,85);
    var roll=Math.random();
    S.G.weather=roll<0.4?"clear":(roll<0.72?"rain":"fog");
    if (S.G.weather==="rain") feedItem("Rain rolling in");
    if (S.G.weather==="fog") feedItem("Fog thickening");
    if (!S.G.blackout) scene.fog.density=S.G.weather==="fog"?0.0135:baseFog;
  }
  rain.visible=raining();
  if (rain.visible){
    var pos=rainGeo.attributes.position.array;
    for (var i=0;i<pos.length;i+=3){
      pos[i+1]-=dt*17; pos[i]+=dt*2.2;
      if (pos[i+1]<0){ pos[i+1]=24; pos[i]=rand(-34,34); pos[i+2]=rand(-34,34); }
    }
    rainGeo.attributes.position.needsUpdate=true;
    rain.position.set(S.player.pos.x,S.player.pos.y,S.player.pos.z);
  }
}
