import {terrain} from './land.js'

// Walkable start points, separate from the cinematic camera (which may be inside a wing,
// over a lake, or facing a cabin through a window). Optional third coordinate is floor height.
const entry={
 water:[0,-2.38],food:[-3.56,-3.04],night:[10.63,4.33,.45],timber:[0,4],shelter:[0,10.1],
 fire:[-5.15,-2.94],cook:[-5.15,-2.94],warm:[-5.15,-2.94],road:[0,18.2],van:[1.36,35.89],
 archive:[11.25,53.45,.45],guide:[-29.85,107],airbus:[-6.9,149],flight:[8,145.16,5.28],
 aurora:[158,84.21],form:[164.3,84],strip:[191.4,64],seat:[156,89.55],
 battery:[1.2,36.7],altimeter:[8.5,145,5.28],wingtip:[196.6,31.9],repair:[163.3,88.6],
 clear0:[201,42.8],clear1:[201,73.8],clear2:[201,105.7],engine:[156,89.55],
 taxi:[156,89.55],takeoff:[156,89.55],fuel0:[0,39.5],fuel1:[-24.7,104.5],fuel2:[-19.2,31.5,.45],
 refuel:[152.5,89.3],pack:[158,95.1],radio:[156,89.55],reunite:[2718,204,1.5],survivors:[2718,212,1.5],
 upper:[8,146,5.28],passenger:[9.1,197.2,5.28],theory:[166,84.1],instruments:[156,89.55],
 cargo:[9.3,186.9,4.64],hangarb:[158,76.4],workshop:[164.5,80.24],windsock:[182.4,20.5],
 inspect:[159.6,84.6],corridor:[170.4,88.2],route:[170.4,88.2],forecast:[7.6,7.8,.45],
 glade:[-35,44],herbs:[-41.8,42.6],botany:[3.95,12.4],tracks:[.6,-.13],herd:[-30,28],predator:[-10.7,20],
 lynx:[-28,20],mend:[-19.4,33,.45],rest:[-21.6,29.7,.45],larder:[-17.3,34.5,.45],
 storm:[9.83,7,.45],cover:[4,7],sunken:[6.1,-39,-1.98],letter0:[10,6.45,.45],letter1:[-21,33.55,.45],letter2:[10,52.45,.45],
 rod:[.9,-5.3],fish:[0,-19.1],bow:[0,8],hunt:[-33,29],deer:[-29,28],watch:[-30,33],bike:[2.5,1.3],ridge:[46,30]
}
export function onFoot(key,target){
 let [x,z,floor]=entry[key]||entry.seat
 if(target&&['bike','botany','herbs','timber','predator'].includes(key)){
  x=target[0]+(target[0]<0?1.15:-1.15);z=target[2]
 }
 const ground=floor??terrain(x,z),[tx,ty,tz]=target||[x,ground,z+4]
 const yaw=Math.atan2(tx-x,z-tz)
 const pitch=Math.max(-1.18,Math.min(.6,Math.atan2(ty-ground-1.64,Math.hypot(tx-x,tz-z))))
 return {x,z,ground,yaw,pitch}
}
