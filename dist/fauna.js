// Sea life: schools of fish that circle their reef and scatter from the player,
// and sharks that patrol beyond the drop-off and attack a swimmer who comes too far out.
import {terrain,shore,reef,clamp,hyp,sin,cos,max,min,abs,TAU} from './land.js'
export const WATER=-.48
const turnTo=(a,b,k)=>{let d=((b-a+Math.PI)%TAU+TAU)%TAU-Math.PI;return a+clamp(d,-k,k)}
export function fauna(land){
 let seed=7121
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const list=land.swimmers.map(it=>({it,home:it.root.clone(),heading:rnd()*TAU,speed:0,pitch:0,phase:rnd()*TAU,orbit:2+rnd()*3,cool:0,hunt:false,shark:it.type==='shark'}))
 let warned=0
 return function step(dt,cam,t){
  const events=[]
  const swimmer=cam.y<WATER+.35&&terrain(cam.x,cam.z)<WATER-1.3
  const offshore=cam.z-shore(cam.x)<reef-4
  for(const a of list){
   const {it,home}=a,p=it.pos
   const dist=hyp(p.x-cam.x,p.y-cam.y,p.z-cam.z)
   it.active=dist<(a.shark?95:55)
   if(!it.active&&!a.hunt)continue
   a.cool=max(0,a.cool-dt)
   let goal,speed,lift=0
   if(a.shark){
    a.hunt=swimmer&&offshore&&dist<34&&a.cool<=0||a.hunt&&swimmer&&cam.z-shore(cam.x)<reef-1&&dist<45
    if(a.hunt){
     goal=Math.atan2(cam.x-p.x,-(cam.z-p.z));speed=4.4;lift=clamp((cam.y-.5-p.y)*.8,-2,2)
     if(dist<1.9&&a.cool<=0){a.cool=2.6;a.hunt=false;events.push('bite');a.heading+=Math.PI*.8}
     if(t-warned>20){warned=t;events.push('shark')}
    }else{
     const ang=t*.05*(a.phase>Math.PI?1:-1)+a.phase
     const tx=home.x+cos(ang)*14,tz=home.z+sin(ang)*14
     goal=Math.atan2(tx-p.x,-(tz-p.z));speed=a.cool>0?5:1.6;lift=clamp((home.y-p.y)*.4,-1,1)
    }
   }else{
    const flee=dist<3.2&&cam.y<WATER+.2
    if(flee){goal=Math.atan2(p.x-cam.x,-(p.z-cam.z));speed=3.8;lift=clamp(p.y-cam.y,-1,1)}
    else{
     const ang=t*.35*(a.orbit>3.5?1:-1)+a.phase
     const tx=home.x+cos(ang)*a.orbit,tz=home.z+sin(ang)*a.orbit
     goal=Math.atan2(tx-p.x,-(tz-p.z));speed=.9+.3*sin(t*.7+a.phase);lift=clamp((home.y+.3*sin(t*.5+a.phase)-p.y)*.6,-.6,.6)
    }
   }
   a.heading=turnTo(a.heading,goal,dt*(a.shark?1.4:3.5))
   a.speed+=(speed-a.speed)*min(1,dt*(a.shark?1.5:4))
   let nx=p.x+sin(a.heading)*a.speed*dt,nz=p.z-cos(a.heading)*a.speed*dt,ny=p.y+lift*dt
   // Sharks keep to deep water; fish stay in the sea.
   const d=nz-shore(nx)
   if(a.shark&&d>reef-3||!a.shark&&d>-6.5){nz=p.z;a.heading=turnTo(a.heading,Math.PI,dt*3)}
   const bed=terrain(nx,nz)
   ny=clamp(ny,bed+(a.shark?1.2:.25),WATER-(a.shark?.6:.25))
   a.pitch+=(clamp(lift/max(.4,a.speed),-.5,.5)-a.pitch)*min(1,dt*3)
   p.set(nx,ny,nz)
   const wag=sin(t*(a.shark?3:11)*(.6+a.speed*.25)+a.phase)
   it.rot=-a.heading+wag*(a.shark?.04:.07);it.tilt=a.pitch;it.roll=0;it.speed=a.speed;it.phase=a.phase
  }
  return events
 }
}
