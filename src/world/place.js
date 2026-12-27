/* What a Zombie Survival map has where. Two maps: the ruined city and Ashgrove. Whoever needs to know a name,
   an objective spot or a way for the dead asks here, so the rest of the game does not care which map it is. */
function cityZone(x,z,y){
  if (x>44&&z>-32&&z<32) return (y>3)?"Garage Rooftop":"Parking Garage";
  if (x<-44&&z>-32&&z<32) return "Back Alley";
  if (z<-44&&x>-32&&x<32) return "Warehouse";
  if (z>44&&x>-32&&x<32) return "Subway Concourse";
  if (Math.abs(x)<=44&&Math.abs(z)<=44) return "Central Block";
  return "Outer Streets";
}
export var CITY={
  zoneOf:cityZone,
  subs:{"Warehouse":"Armor bench, ammo station, generator","Parking Garage":"Sentry workshop, ramp to the roof",
    "Garage Rooftop":"High ground — loot + ammo station","Subway Concourse":"Clinic, health station, gate",
    "Back Alley":"Storeroom, floodlight switch","Central Block":"The swarm's front yard","Outer Streets":"Corner lots — check for loot crates"},
  holds:[[0,0,"Central Block"],[62,0,"Parking Garage"],[-62,0,"Back Alley"],[0,-62,"Warehouse"],[0,62,"Subway Concourse"]],
  generator:{x:20,z:-80,name:"Warehouse generator"},
  start:{x:0,z:16,yaw:0}, edge:78,
  outline:null,          /* buildings to draw on the minimap */
  nav:null,              /* a pathfinder of its own, for maps with floors above each other */
  indoors:null
};
export var PLACE=CITY;
export function setPlace(p){ PLACE=p||CITY; }
