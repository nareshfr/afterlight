'use strict';

// Hand-surveyed mid-air stations. Coordinates match the atlas (east, north,
// altitude), in half-metres. Convert north to absolute network depth once.
// Keep site selection and room history separate from the immutable geography.
function site(district,name,x,north,altitude,radius=68){
  return Object.freeze({name,x,depth:12000+north,altitude,radius,district});
}
const midnight=site.bind(null,'midnight'),holo=site.bind(null,'holographic');
const salvage=site.bind(null,'salvage'),east=site.bind(null,'reclaimed');
const ice=site.bind(null,'whiteout'),amber=site.bind(null,'amber');

const sites=Object.freeze([
  // Original crossings and the north-south expressway.
  midnight('Twin Gate',0,-2050,52),
  holo('MIRA',0,1900,52,86),
  holo('West crossing',-1850,0,96,82),
  holo('East crossing',1880,0,35,82),
  midnight('Flood basin',-1060,-740,84,90),
  holo('North arcade',0,1020,58),
  midnight('Interchange',0,-1060,45),
  holo('East viaduct',1100,760,145),

  // A straight run, a shallow climb or a dive below the upper spans.
  midnight('Gate underpass',0,-1804,-38,75),
  midnight('Upper link',0,-1560,107,72),
  midnight('Lower link',0,-1324,43,64),
  midnight('West fork',-125,-1936,98),
  midnight('East fork',125,-1936,-15),

  // Inner loops, side streets and the four diagonal rim saddles.
  midnight('Sluice road',-760,-1760,8,80),
  midnight('Civic terrace',660,-790,70,78),
  midnight('South arcade',880,-1530,124,80),
  midnight('Canal bend',1310,-520,-85,78),
  midnight('Western works',-2320,-2130,180,84),
  midnight('South cut',2080,-2400,-55,75),
  midnight('Dock spur',-2250,-1510,35),
  midnight('East spur',2530,-1600,168),
  midnight('West ridge',-3400,-1890,138,86),
  midnight('East ridge',3400,-1890,-48,86),
  midnight('West shelf',-2160,-3400,245,85),
  midnight('East shelf',2160,-3400,80,85),
  midnight('Southwest saddle',-4130,-4130,124,86),
  midnight('Southeast saddle',4130,-4130,186,86),
  holo('Meridian',0,310,-65,75),
  holo('Pelagia',-720,1220,125,86),
  holo('Canopy',-1800,920,242),
  holo('Nacre',1180,2080,172),
  holo('Prism bend',560,1580,50,83),
  holo('Low arcade',-900,200,-106,78),
  holo('North quay',0,2520,86,85),
  holo('Glass quay',2530,2190,136),
  holo('West gallery',-3400,1860,168,84),
  holo('East gallery',3400,1860,25,84),
  holo('West rise',-2150,3400,205,84),
  holo('East rise',2150,3400,-62,84),
  holo('Northwest saddle',-4130,4130,32,86),
  holo('Northeast saddle',4130,4130,255,86),

  // Salvage Wastes. The overhanging hulls divide the dock channel.
  salvage('Inlet',0,3050,78,82),
  salvage('Furnace',-860,3400,146),
  salvage('Stack yard',1100,3400,96),
  salvage('Breaker dock',0,3810,97,74),
  salvage('Crusher',0,4550,85,82),
  salvage('West gantry',-1460,5520,195,78),
  salvage('East gantry',1520,5520,100,78),
  salvage('Dry berth',0,5590,95,75),
  salvage('Outer dock',0,6060,132,85),

  // Reclaimed. Low water route, falls, roof gardens and regulator.
  east('Locks',3115,0,83,75),
  east('North orchard',3400,1030,146),
  east('South orchard',3400,-1090,80),
  east('Twin falls',3590,0,36,74),
  east('Aqueduct',4345,0,45,74),
  east('North garden',5520,1410,210),
  east('South garden',5520,-1420,105),
  east('Canal mouth',5520,0,86,75),
  east('Flood regulator',5926,0,68,74),

  // Whiteout. Cross-cut saddles and a lower ice channel.
  ice('Meltwater',-3040,0,52,85),
  ice('North pass',-3400,1010,151),
  ice('South pass',-3400,-980,196),
  ice('Ice relay',-3930,0,55,72),
  ice('Glacier',-4420,0,143),
  ice('Barrage',-4870,0,113,76),
  ice('North moraine',-5520,1540,198),
  ice('South moraine',-5520,-1450,130),
  ice('Ice shelf',-5800,0,68,80),

  // Amber. Solar arches, narrow cuts between ruins and the archive.
  amber('Sun vault',0,-3150,85,68),
  amber('West ruins',-1060,-3400,112),
  amber('East ruins',1110,-3400,194),
  amber('Effigies',0,-3990,68,75),
  amber('Solar arch',0,-4540,35,68),
  amber('Archive',175,-5000,125,70),
  amber('West dune',-1500,-5520,186),
  amber('East dune',1560,-5520,84),
  amber('Sunset',0,-5810,67,80)
]);
module.exports={sites};
