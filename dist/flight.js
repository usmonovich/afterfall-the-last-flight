// «Аврора» · point-mass flight dynamics, Y up, SI, positive bank turns left.
import * as T from './three.js'
import {clamp,sin,cos,hyp,max,min,abs,TAU} from './land.js'

import {onMainRunway} from './mainland.js'
const G=9.81,wrap=a=>((a+Math.PI)%TAU+TAU)%TAU-Math.PI
// Points on the airframe in the aircraft's own frame (x right, y up, nose towards -z).
const BODY=[[0,1.31,-4.35],[0,2,4.4],[5.9,2.62,-1.1],[-5.9,2.62,-1.1],[0,2.75,-1.3],[1.95,1.56,3.8],[-1.95,1.56,3.8],[0,.95,-3]]
const WHEELS=[[1.16,.03,.26],[-1.16,.03,.26]]
export const RUNWAY={x:201,half:17,z0:3,z1:319}
export const onRunway=(x,z,margin=0)=>abs(x-RUNWAY.x)<RUNWAY.half+margin&&z>RUNWAY.z0-margin&&z<RUNWAY.z1+margin

export function flight(plane,{ground,local,water,boxes}){
 const euler=new T.Euler(0,0,0,'YXZ'),quat=new T.Quaternion(),v=new T.Vector3()
 const home={x:plane.root.x,y:plane.root.y,z:plane.root.z}
 const f={on:false,air:false,x:home.x,y:home.y,z:home.z,rot:0,tilt:0,roll:0,u:0,sink:0,throttle:0,climb:0,
  turned:0,flown:false,touched:false,gear:0,warn:0,last:''}
 const orient=()=>{euler.set(f.tilt,f.rot,f.roll,'YXZ');quat.setFromEuler(euler);return quat}
 function transform(p,out=v){return out.set(p[0],p[1],p[2]).applyQuaternion(quat).add(f)}
 function toWorld(p,out=v){orient();return transform(p,out)}
 // The aircraft's own collision boxes stay with the hangar stand; they are lifted out of reach
 // while it is away so nothing (player or aircraft) bumps into an invisible plane.
 function stow(away){for(const b of boxes){if(b.home===undefined)b.home=[b.lo,b.hi];[b.lo,b.hi]=away?[1e4,1e4]:b.home}}
 function park(){
  Object.assign(f,{on:false,air:false,x:home.x,y:home.y,z:home.z,rot:0,tilt:0,roll:0,u:0,sink:0,throttle:0,climb:0,turned:0,flown:false,touched:false,warn:0})
  configure({last:''});stow(false);pose(0)
 }
 function start(){park();f.on=true;f.throttle=0;stow(true)}
 // Copies the aircraft pose onto the scene items: hull, propeller (spinning) and the refitted wing tip.
 function pose(spin){
  plane.pos.set(f.x,f.y,f.z);plane.rot=f.rot;plane.tilt=f.tilt;plane.roll=f.roll
  const p=plane.rotor
  if(p){toWorld([p.hub[0],p.hub[1],p.hub[2]],p.pos);p.rot=f.rot;p.tilt=f.tilt;p.roll=f.roll+spin}
  for(const it of plane.riders||[]){toWorld(it.offset,it.pos);it.rot=f.rot;it.tilt=f.tilt;it.roll=f.roll}
 }
 function hit(p){
  const w=transform(p),gy=ground(w.x,w.z)
  if(w.y<gy-.04)return 'ground'
  if(w.y<water&&gy<water)return 'water'
  for(const b of local(w.x,w.z))if(w.x>b.x0&&w.x<b.x1&&w.z>b.z0&&w.z<b.z1&&w.y>b.lo&&w.y<b.hi)return 'solid'
  return ''
 }
 // Rates are in radians/s. The player moves the controls, not the trajectory.
 // u is true airspeed aloft, wheel speed on the ground. gamma is the air-relative
 // flight path angle; heading and track differ with sideslip and wind.
 function configure(values={}){
  Object.assign(f,{gamma:0,q:0,p:0,r:0,slip:0,power:0,wind:0,flaps:1,flap:1,
   ias:0,gs:0,alpha:0,load:1,stalled:false,warning:false,braking:false,free:false,
   touchdown:null,compression:0,shake:0,edge:false},values)
  f.power=f.throttle;f.flap=f.flaps;f.ias=f.u;f.gs=f.u;f.climb=f.u*sin(f.gamma)
 }
 function flaps(){
  if(!f.on)return
  const next=f.flaps===1&&f.ias>37?0:(f.flaps+1)%3
  if(next>f.flaps&&f.ias>(next===1?44:37))return false
  f.flaps=next
  return true
 }
 // Aerodynamic coefficients for the fictional 940 kg high-wing. Separation
 // reduces lift past the critical angle, with extra drag on both sides.
 function forces(agl){
  const a=f.tilt-f.gamma,b=f.flap
  const stallAngle=.252-.012*b,excess=max(0,a-stallAngle,-a-.22)
  const attached=clamp(.44+.19*b+4.65*clamp(a,-.22,stallAngle),-1.1,1.95)
  const cl=attached*(1-.74*(1-Math.exp(-excess*6)))
  const h=16*(max(0,agl)+2.55)/12,induced=h*h/(1+h*h)
  const cd=.035+.011*b+.006*b*b+.053*induced*cl*cl+.56*sin(f.slip)**2+
   .82*sin(min(1.5,excess*2.8))**2+.012*(1-f.power)
  const qS=.5*1.225*17.2*f.ias*f.ias/940
  const thrust=3.85*f.power/Math.sqrt(1+(f.ias/32)**2)
  f.alpha=a;f.lift=qS*cl+thrust*sin(a);f.ax=thrust*cos(a)-qS*cd
  f.load=f.lift/G;f.warning=f.air&&a>stallAngle-.035
  f.stalled=f.air&&a>stallAngle
 }
 function step(dt,input){
  if(!f.on)return ''
  const oldX=f.x,oldZ=f.z,oldRot=f.rot
  let event=''
  const pitch=clamp(input.pitch,-1,1),steer=clamp(input.steer,-1,1)
  f.throttle=clamp(f.throttle+input.throttle*dt*.55)
  f.power+=(f.throttle-f.power)*(1-Math.exp(-dt*2.35))
  f.flap+=clamp(f.flaps-f.flap,-dt*.6,dt*.6)
  f.wind+=((input.wind||0)-f.wind)*min(1,dt*3)
  f.braking=!f.air&&input.brake
  f.compression*=Math.exp(-dt*5)
  const density=Math.exp(-max(0,f.y)/8500)
  const gy=ground(f.x,f.z),agl=max(0,f.y-max(gy,water))
  if(!f.air){
   const pavement=onRunway(f.x,f.z)||onMainRunway(f.x,f.z)||
    f.x>=140&&f.x<204&&abs(f.z-64)<4||abs(f.x-158)<14&&f.z>=61&&f.z<=102
   const tail=-f.wind*cos(f.rot)
   f.ias=max(0,f.u-tail)*Math.sqrt(density)
   const authority=clamp((f.ias-15)/10)
   f.q+=(pitch*.31*authority-f.tilt*(1-authority)*3-(pitch===0?f.tilt*1.8:0)-f.q)*min(1,dt*9)
   f.tilt=clamp(f.tilt+f.q*dt,0,.205)
   f.roll*=max(0,1-dt*6)
   forces(0)
   const weight=clamp(1-f.load,.12,1),brake=input.brake?(pavement?5.2:3.2):0
   const resistance=((pavement?.18:.78)+brake)*weight
   f.u=max(0,f.u+(f.ax-resistance)*dt)
   if(f.u<.2&&f.throttle<.01)f.u=0
   // Bicycle model with a 2.6 m wheelbase and limited tyre grip at speed.
   const wheel=steer*.48/(1+(f.u/9)**2)
   const yaw=clamp(f.u*Math.tan(wheel)/2.6,-.68,.68)
   const grip=(pavement?6:3.7)/max(1,f.u)
   f.r+=(clamp(yaw,-grip,grip)-f.r)*min(1,dt*10)
   if(!f.u)f.r=0
   f.rot+=f.r*dt;f.gs=f.u;f.climb=0;f.gamma=0
   f.x-=sin(f.rot)*f.u*dt;f.z-=cos(f.rot)*f.u*dt;f.y=ground(f.x,f.z)
   f.shake=(pavement?.006:.036)*clamp(f.u/12)
   if(f.lift>G*1.015&&f.tilt>.045&&f.ias>20){
    f.u=f.ias/Math.sqrt(density);f.air=true;f.flown=true;f.touched=false;f.touchdown=null
    f.r=0;f.q*=.6;event='liftoff'
   }
  }else{
   f.ias=f.u*Math.sqrt(density)
   const authority=clamp((f.ias-7)/22,.13,1)
   // Light rate damping and automatic pitch trim make short keyboard taps useful.
   const breakOver=clamp((f.alpha-.225)*5)
   const pitchRate=pitch*.37*authority-.68*breakOver-.17*clamp((20-f.ias)/7)
   f.q+=(pitchRate-f.q)*(1-Math.exp(-dt*7.5))
   f.tilt=clamp(f.tilt+f.q*dt,-.88,.65)
   const main=f.x>1800,dx=f.x-(main?2780:66),dz=f.z-(main?100:103)
   const outside=hyp(dx,dz)>(main?840:795)&&!(f.free&&dx>0)
   const error=wrap(Math.atan2(dx,dz)-f.rot)
   f.edge=outside&&abs(error)>.98
   if(f.edge)event='edge'
   let bank=clamp(input.bank,-1,1)
   let want=bank*.99*authority-(bank?0:f.roll*.42)
   if(f.edge)want=clamp((Math.sign(error)*.72-f.roll)*2,-1,1)
   f.p+=(want-f.p)*(1-Math.exp(-dt*6))
   f.roll=clamp(f.roll+f.p*dt,-1.16,1.16)
   f.r+=(steer*.17*authority-f.r)*min(1,dt*6)
   f.slip+=(-f.r-2.2*f.slip)*dt
   forces(agl)
   const horizontal=max(6,f.u*cos(f.gamma))
   const turn=f.lift*sin(f.roll)/horizontal
   f.rot+=(turn+f.r)*dt
   f.turned+=abs(wrap(f.rot-oldRot))*(agl>25?1:0)
   // Resolve lift normal to velocity, gravity and drag along the flight path.
   f.gamma=clamp(f.gamma+(f.lift*cos(f.roll)-G*cos(f.gamma))*dt/max(6,f.u),-1.39,1.1)
   f.u=max(1,f.u+(f.ax-G*sin(f.gamma))*dt)
   const path=f.rot+f.slip,forward=f.u*cos(f.gamma)
   const vx=-sin(path)*forward,vz=-cos(path)*forward+f.wind
   f.gs=hyp(vx,vz);f.climb=f.u*sin(f.gamma)
   f.x+=vx*dt;f.z+=vz*dt;f.y+=f.climb*dt
   f.shake=f.warning?.023:0
   const surface=ground(f.x,f.z)
   if(f.y<=max(surface,water)){
    if(surface<water)return crash('water')
    const descent=max(0,-f.climb),side=abs(vx*cos(f.rot)-vz*sin(f.rot))
    if(descent>4||abs(f.roll)>.24||f.tilt<-.11||side>5||f.gs>47)return crash('hard')
    f.y=surface
    if(descent>2.55&&f.load>.64&&f.compression<.04){
     f.gamma=Math.atan2(descent*.32,max(1,forward));f.compression=.21
     f.q=-.12;f.climb=descent*.32;event='bounce'
    }else{
     f.touchdown={descent,speed:f.gs,side,bank:f.roll,x:f.x,z:f.z}
     f.air=false;f.touched=true;f.compression=min(.18,.045*descent)
     f.u=f.gs;f.tilt=max(0,f.tilt);f.slip=f.gamma=f.climb=f.q=f.p=f.r=0
     f.warning=f.stalled=false;event='touchdown'
    }
   }
  }
  // No island obstacle reaches 64 m. Skip the broad phase entirely above it.
  if(f.y<64||f.x>1800){
   orient()
   for(const p of BODY){
    const k=hit(p)
    if(!k)continue
    if(!f.air&&f.u<7&&k==='solid'){
     f.x=oldX;f.z=oldZ;f.rot=oldRot;f.y=gy;f.u=f.gs=f.power=f.throttle=0;event='blocked';break
    }
    return crash(k)
   }
   if(!f.air)for(const p of WHEELS){const w=transform(p);if(ground(w.x,w.z)<water)return crash('water')}
  }
  return event
 }
 function crash(kind){f.last=kind;f.on=false;return 'crash'}
 const speed=()=>f.u,height=()=>f.y-max(water,ground(f.x,f.z))
 configure()
 return {f,configure,flaps,start,park,step,pose,toWorld,speed,height,orient}
}
