// «Аврора» in motion: taxiing, take-off, flight and landing for the restored light aircraft.
// A small arcade flight model: the aircraft flies along its nose, thrust and drag set the speed,
// gravity trades speed for height, bank turns it (coordinated turn) and below stall speed the
// wing stops carrying it. On the ground the nose wheel steers and the brakes stop it.
// Collisions use the same boxes the player walks against, plus terrain and the sea.
import * as T from './three.js'
import {clamp,sin,cos,hyp,max,min,abs,TAU} from './land.js'

const G=9.81,STALL=21.5,ROTATE=24,THRUST=3.3,DRAG=.00105,ROLLING=.22,BRAKE=4.2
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
 function toWorld(p,out=v){orient();return out.set(p[0],p[1],p[2]).applyQuaternion(quat).add({x:f.x,y:f.y,z:f.z})}
 // The aircraft's own collision boxes stay with the hangar stand; they are lifted out of reach
 // while it is away so nothing (player or aircraft) bumps into an invisible plane.
 function stow(away){for(const b of boxes){if(b.home===undefined)b.home=[b.lo,b.hi];[b.lo,b.hi]=away?[1e4,1e4]:b.home}}
 function park(){
  Object.assign(f,{on:false,air:false,x:home.x,y:home.y,z:home.z,rot:0,tilt:0,roll:0,u:0,sink:0,throttle:0,climb:0,turned:0,flown:false,touched:false,warn:0})
  stow(false);pose(0)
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
  const w=toWorld(p),gy=ground(w.x,w.z)
  if(w.y<gy-.04)return 'ground'
  if(w.y<water&&gy<water)return 'water'
  for(const b of local(w.x,w.z))if(w.x>b.x0&&w.x<b.x1&&w.z>b.z0&&w.z<b.z1&&w.y>b.lo&&w.y<b.hi)return 'solid'
  return ''
 }
 // One fixed step. input: throttle (-1..1 change), steer (-1..1, left positive), pitch (+ nose up),
 // bank (+ left), brake (bool). Returns an event name or ''.
 function step(dt,input){
  if(!f.on)return ''
  f.throttle=clamp(f.throttle+input.throttle*dt*.55)
  const before={x:f.x,z:f.z,rot:f.rot}
  let event=''
  if(!f.air){
   // Ground roll: the nose wheel steers, the tail stays down until rotation speed.
   const thrust=THRUST*f.throttle-DRAG*f.u*f.u-(f.u>.05?ROLLING:0)-(input.brake?BRAKE:0)
   f.u=max(0,f.u+thrust*dt)
   if(f.throttle<.02&&f.u<.4&&!input.brake)f.u=max(0,f.u-dt)
   const wheel=input.steer*(f.u<1?f.u:1)*(f.u>14?14/f.u:1)
   f.rot+=wheel*.62*dt
   if(f.u>ROTATE&&input.pitch>0)f.tilt=min(.2,f.tilt+.32*dt*input.pitch)
   else f.tilt=max(0,f.tilt-.4*dt)
   f.roll*=max(0,1-dt*4)
   f.x+=-sin(f.rot)*f.u*dt;f.z+=-cos(f.rot)*f.u*dt
   f.y=ground(f.x,f.z)
   if(f.tilt>.07&&f.u>ROTATE){f.air=true;f.flown=true;event='liftoff'}
  }else{
   // Ground effect: within a wingspan of the ground the wing carries a little more.
   const agl=f.y-ground(f.x,f.z),near=agl<6?1-agl/6:0
   const stall=STALL*(1-.12*near)/Math.sqrt(max(.35,cos(f.roll)))
   f.tilt=clamp(f.tilt+input.pitch*.62*dt,-.62,.55)
   if(input.bank)f.roll=clamp(f.roll+input.bank*1.15*dt,-1.05,1.05)
   else f.roll*=max(0,1-dt*.45)
   const lack=max(0,stall-f.u)
   // Without lift the nose falls and the aircraft sinks.
   if(lack>0){f.tilt-=lack*.035*dt;f.sink=min(18,f.sink+lack*.9*(1-.6*near)*dt)}else f.sink=max(0,f.sink-6*dt)
   // Drag: parasite (grows with speed), induced (grows as the wing works harder at low speed)
   // and the windmilling propeller at idle. Speed brakes on the key add a little more.
   const induced=.9*(STALL/max(f.u,8))**2,idle=f.throttle<.25?.5*(1-f.throttle/.25):0
   f.u=max(0,f.u+(THRUST*f.throttle-DRAG*f.u*f.u-induced-idle-G*sin(f.tilt)-(input.brake?.6:0))*dt)
   f.rot+=(G*Math.tan(f.roll)/max(f.u,12)+input.steer*.1)*dt
   const c=cos(f.tilt)
   f.x+=-sin(f.rot)*c*f.u*dt;f.z+=-cos(f.rot)*c*f.u*dt;f.y+=(sin(f.tilt)*f.u-f.sink)*dt
   f.climb=sin(f.tilt)*f.u-f.sink
   if(f.y>230){f.y=230;f.tilt=min(f.tilt,0)}
   const gy=ground(f.x,f.z)
   if(f.y<=gy){
    // Touchdown: firm but survivable only on the wheels, wings level and nose not down.
    const descent=-f.climb
    if(descent>4||abs(f.roll)>.26||f.tilt<-.1)return crash('hard')
    if(gy<water)return crash('water')
    f.y=gy;f.air=false;f.sink=0;f.tilt=max(0,f.tilt);f.touched=true;event='touchdown'
   }
   f.turned+=abs(((f.rot-before.rot+Math.PI)%TAU+TAU)%TAU-Math.PI)*(f.y-gy>25?1:0)
  }
  // Keep within the island's sea: past the edge the aircraft is turned back gently.
  // Over the mainland the same happens round its airfield.
  const main=f.x>1800,dx=f.x-(main?2780:66),dz=f.z-(main?100:103),r=hyp(dx,dz)
  if(main?r>700&&f.air:r>420&&f.air&&!(f.free&&dx>0)){
   const back=Math.atan2(dx,dz),want=((back-f.rot+Math.PI)%TAU+TAU)%TAU-Math.PI
   f.rot+=clamp(want,-1,1)*.5*dt;if(!event)event='edge'
  }
  for(const p of BODY){
   const k=hit(p)
   if(!k)continue
   if(!f.air&&f.u<7&&k==='solid'){f.x=before.x;f.z=before.z;f.u=0;f.throttle=min(f.throttle,.15);event='blocked';break}
   return crash(k)
  }
  if(!f.air)for(const p of WHEELS){const w=toWorld(p);if(ground(w.x,w.z)<water){return crash('water')}}
  return event
 }
 function crash(kind){f.last=kind;f.on=false;return 'crash'}
 const speed=()=>f.u,height=()=>f.y-ground(f.x,f.z)
 return {f,start,park,step,pose,toWorld,speed,height,orient}
}
