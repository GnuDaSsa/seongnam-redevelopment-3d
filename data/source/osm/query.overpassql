[out:json][timeout:120];
area["boundary"="administrative"]["admin_level"="6"]["name"="성남시"]->.a;
(way["landuse"="residential"]["name"](area.a);relation["landuse"="residential"]["name"](area.a);
 way["landuse"="construction"](area.a);relation["landuse"="construction"](area.a);
 way["building"="apartments"](area.a););
out tags geom;
