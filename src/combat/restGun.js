import { S } from "../core/state.js";

/* No kick left over, on the view or on the bullets. */
export function restGun(){
  var G=S.G; G.recoilIdx=0; G.punchYaw=0; G.punchPitch=0; G.sprayIdx=0; G.sprayYaw=0; G.sprayPitch=0;
}
