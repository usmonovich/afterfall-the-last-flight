import {lens} from './checklist.js'
import * as T from './three.js'
const {sin,cos,PI,atan2,hypot,max,min}=Math
const V=(...a)=>new T.Vector3(...a)
const turn=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const down=V(0,-1,0)
// Fixed working points on the aircraft, using the same world and material pass as free roam.
export function stationCamera(job,cam){
 if(job.kind==='start')return {...cam,service:true,pitch:-.27,yaw:cam.yaw+.038,fov:68,hero:null}
 const [x,y,z,yaw,pitch]=job.kind==='refuel'?[153.04,3.32,89.99,0,-.87]:
   job.index<3?[159.47,1.85,87.07,-1.4,-.37]:
   job.index<5?[157.72,1.93,89.54,0,-.59]:[163.04,3.28,90.12,0,-.87]
 return {...cam,service:true,x,y,z,yaw,pitch,hero:null,roll:0,hour:max(7.25,min(17.8,cam.hour)),fov:lens(),lamp:false,clear:()=>true}
}

export function firstPerson(kit,draw){
 const active=[],euler=new T.Euler(0,0,0,'YXZ'),base=new T.Quaternion(),eye=V()
 const {arms}=kit
 // A piece transform is built from a grip in the camera's basis, never from screen pixels.
 function place(it,point,q){
  it.active=true;active.push(it)
  it.pos.copy(point).applyQuaternion(base).add(eye)
  euler.setFromQuaternion(q?base.clone().multiply(q):base,'YXZ')
  it.rot=euler.y;it.tilt=euler.x;it.roll=euler.z
 }
 function hand(side,x,y,z,roll=side*.4,bend=-.47,twist=0,open=0,elbow=null){
  const {palm,fingers,sleeve}=arms[side>0?1:0],p=V(x,y,z),q=turn(bend,twist,roll)
  place(palm,p,q)
  place(fingers,V(0,.03,.043).applyQuaternion(q).add(p),q.clone().multiply(turn(open)))
  const wrist=V(0,-.094,.02).applyQuaternion(q).add(p)
  const forearm=(elbow||V(side*.36,-.41,.058)).sub(wrist).normalize()
  place(sleeve,wrist,new T.Quaternion().setFromUnitVectors(down,forearm))
 }
 const at=(it,x,y,z=0,a=0,b=0,c=0)=>place(it,V(x,y,z-.66),turn(a,b,c))
 function service(j,t){
  const {code:k,x,y,progress:p}=j,push=j.align?.091*(1-p):0
  const wiggle=.002*sin(t*3)
  if(j.kind==='refuel'){
   const nx=-.078,ny=-.01
   at(kit.neck,nx,ny,0,-.22)
   if(k==='pour'){
    const a=1.05*j.tilt+.017*sin(t*3.4),h=y+.101+wiggle
    at(kit.can,x,h,.029,0,0,a)
    if(j.flow>0)at(kit.stream,nx,h,.028)
    // Support the spout from the side so the wrist never covers the stream.
    hand(-1,x+.006*cos(a)-.077*sin(a),h+.006*sin(a)+.077*cos(a),-.583,-1.17+.38*a,-.58,0,.05,V(-.48,-.135,.04))
    hand(1,x+.249*cos(a)+.108*sin(a),h+.249*sin(a)-.108*cos(a),-.555,a+.19,-.55,0,.05)
    at(kit.cap,-.29,-.095,-.022,-.24)
   }else{
    const lift=(k==='open'?p:1-p),a=lift*2.25
    at(kit.cap,nx,ny,lift*.063,-.22,0,a)
    hand(1,nx+.045-.032*sin(a),ny+.026*sin(a),-.607+.062*lift,.74+a*.33,-.68,.1)
    hand(-1,-.234,-.115+wiggle,-.618,-.4,-.7,.1,.62)
   }
   return
  }
  const moving=['battery','gauge','wing'].includes(k)
  const dx=moving?x:0,dy=moving?y:0,dz=moving?push:0
  if(j.index<3){
   at(kit.tray,0,0)
   for(const [i,wire] of kit.wires.entries())if(j.index>=i+1)at(wire,0,0)
   at(kit.battery,dx,dy,dz,-.09*(1-p)*(k==='battery'))
  }else if(j.index<5){
   at(kit.instrumentPanel,0,0);at(kit.dial,dx,dy,dz,0,0,k==='ring'?-.6+.6*p:-.6)
  }else{
   at(kit.flange,0,0);at(kit.wing,dx,dy,dz)
  }
  if(moving||k==='ring'){
   for(const s of [-1,1]){
    const gauge=j.index>=3&&j.index<5
    const angle=k==='ring'?(p-.5)*.85:0
    const w=gauge?.098:.16
    hand(s,dx+(k==='wing'?.15:0)+s*w*cos(angle),dy+s*w*sin(angle)-.011+wiggle,-.604+dz,s*.25+angle,-.42,s*.22,.12)
   }
  }else{
   const a=-.52+.26*sin(p*PI*7),z=j.index<3?.074:.026
   at(kit.driver,x,y,z,0,0,a)
   hand(1,x+.154*cos(a),y+.154*sin(a),z-.586,a+.23,-.48)
   hand(-1,-.18,-.101+wiggle,-.599,-.59,-.61,-.2,.57)
  }
 }
 let bank=0,pitch=0
 function cockpit(f,control,j,time){
  bank+=(control.bank*.54+control.steer*.25-bank)*.24
  pitch+=(control.pitch*.044-pitch)*.2
  const roll=bank,x=-.073,y=-.246,z=-.537+pitch
  place(kit.yoke,V(x,y,z),turn(0,0,roll))
  hand(-1,x-.18*cos(roll)-.03*sin(roll),y-.18*sin(roll)+.03*cos(roll),z+.012,roll-.16,-.5,-.11)
  const power=f.throttle||0
  place(kit.throttle,V(.222,-.218+power*.034,-.454-power*.103),turn(power*.5))
  if(j&&!j.done){
   const u=j.progress,starter=j.code==='starter'
   hand(1,starter?.144:.247,starter?-.085:-.173,-.61-.043*u,.51+u*.55,-.78,.16,starter?.04:.52)
  }else hand(1,.221,-.208+power*.034,-.446-power*.103,.49,-.87,.13)
 }
 return function render(cam,time,pose={}){
  const {job,flight,controls,held,walking}=pose
  if(cam.hero||!(job||flight||held||walking))return draw(cam,time)
  const view=job?stationCamera(job,cam):cam
  eye.set(view.x,view.y,view.z)
  base.setFromEuler(euler.set(view.pitch,-view.yaw,view.roll||0,'YXZ'))
  try{
   if(job&&job.kind!=='start')service(job,time)
   else if(flight){
    // Follow the airframe as the pilot looks around.
    if(flight.on||job)base.copy(turn(flight.tilt-.08,flight.rot,flight.roll))
    cockpit(flight,controls,job,time)
   }else if(held){
    const p=held.pos.clone().sub(eye).applyQuaternion(base.clone().invert())
    if(p.z<-.18&&p.z> -1.08){
     const width=min(.18,max(.062,held.r*.84))
     hand(1,p.x+width,p.y-.046,p.z+.052,.84,-.53,.08,.24)
     if(held.r>.11||held.type==='log')hand(-1,p.x-width,p.y-.052,p.z+.05,-.84,-.53,-.08,.24)
    }
   }else if(walking){
    for(const s of [-1,1])hand(s,.205*s,-.312+.048*s*sin(walking),-.416-.065*s*sin(walking),s*.5,-.55,.12)
   }
   return draw(view,time)
  }finally{for(const it of active)it.active=false;active.length=0}
 }
}
