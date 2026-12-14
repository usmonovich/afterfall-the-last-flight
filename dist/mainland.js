// The mainland across the ocean (episode 20): a coast about two and a half kilometres east of
// the island, the working airfield «Маяк» with runway 09, a control tower, a hangar and the camp
// of the survivors. Metres, Y up, the same world coordinates as the island.
const {sin,cos,max,min,abs,hypot}=Math
const clamp=(x,l=0,h=1)=>max(l,min(x,h))

export const MAIN={
 west:1800,                                  // anything east of this belongs to the mainland map
 runway:{x0:2560,x1:3000,z:100,w:30,y:1.5},  // runway 09: threshold in the west, landing east
 apron:{x0:2650,x1:2840,z0:138,z1:206},
 tower:{x:2668,z:176},
 hangar:{x:2800,z:186,w:40,d:30,h:10},
 camp:{x:2718,z:214},                       // the survivors' tents and fire, south of the runway, past the apron
 approach:{x:2060,y:36},                     // where the last flight hands the controls back
 centre:{x:2780,z:100}
}
// The coastline runs north and south, bending a little; the sea is to the west of it.
export const coastX=z=>2440+30*sin(z*.012)+10*sin(z*.043+1)
const R=MAIN.runway
// Distance from the flat ground kept around the runway, the apron and the camp.
function clearance(x,z){
 const run=max(x<R.x0-70?R.x0-70-x:x>R.x1+80?x-R.x1-80:0,abs(z-R.z)-48)
 const yard=max(x<2620?2620-x:x>2870?x-2870:0,z<120?120-z:z>240?z-240:0)
 return max(0,min(run,yard))
}
export function mainlandHeight(x,z){
 const d=x-coastX(z)
 if(d<0)return max(-12,-1.5+d*.12)
 const beach=min(R.y,-1.5+d*.1)
 if(d<30)return beach
 const hills=4+3*sin(x*.013+1)*cos(z*.011)+2*sin(x*.031-z*.023)+1.2*sin(x*.07+z*.05)+clamp((x-3150)/300)*14
 return R.y+max(0,hills)*clamp((d-30)/40)*clamp(clearance(x,z)/90)
}
export const onMainRunway=(x,z,slack=0)=>x>R.x0-slack&&x<R.x1+slack&&abs(z-R.z)<R.w/2+slack
// Survivors standing by the fire, for the skinned characters in the WebGL renderer.
export const survivors=[
 {key:'vera#0',name:'Вера',x:2714.5,z:209.2,yaw:2.9},
 {key:'timur#1',name:'Тимур',x:2721.6,z:209.6,yaw:-2.75},
 {key:'oleg#2',name:'Олег',x:2724.4,z:214.8,yaw:-1.85}
]
