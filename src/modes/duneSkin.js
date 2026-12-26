/* The desert town of Duneside: sandstone, mud brick, faded plaster, sand and old timber. */
import { copySurface, surface, tinted } from "../render/surfaces.js";

export function duneSkin(){
  var sand=surface("sand",0xffffff,{dirt:0.25,dirtColor:0x8f7a58});
  var brick=[surface("mudbrick",0xffffff,{dirt:0.5}),surface("sandstone",0xf2e2cc,{dirt:0.5})];
  var pale=[tinted("plaster",0xd3c19c,{under:"mudbrick",bare:0.36,dirt:0.6,dirtColor:0x8a7250}),
    tinted("plaster",0xc4a97c,{under:"sandstone",bare:0.42,seed:23,dirt:0.6,dirtColor:0x8a7250}),surface("sandstone",0xfff4e0,{dirt:0.5,seed:5})];
  var dark=surface("sandstone",0x9c8f7d,{dirt:0.8});
  return {sand:sand,cobble:surface("flagstone",0xffffff,{dirt:0.35}),brick:brick,pale:pale,low:surface("sandstone",0xe6d2b2,{dirt:0.4,seed:11}),
    crate:tinted("planks",0x86643e,{dirt:0.3}),door:tinted("planks",0x6b4c2e,{dirt:0.5}),dark:dark,darkFloor:copySurface(sand,0xb9ab98),
    trim:tinted("plaster",0xd3bd92,{dirt:0.4}),
    paint:function(color){ return tinted("plaster",color,{under:"plaster",bare:0.44,seed:7,dirt:0.6,dirtColor:0x8a7250}); }};
}
