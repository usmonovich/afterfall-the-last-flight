import assert from 'node:assert/strict'
import {flight} from '../dist/flight.js'
import {terrain} from '../dist/land.js'
const plane={root:{x:201,y:0,z:10},pos:{set(){}}}
const fly=flight(plane,{ground:()=>0,local:()=>[],water:-.48,boxes:[]})
const f=fly.f
function run(t,input={},hz=120){
 let event=''
 for(let i=0;i<Math.round(t*hz)&&f.on;i++){
  event=fly.step(1/hz,{throttle:0,steer:0,bank:0,pitch:0,brake:false,...input})||event
  assert([f.u,f.x,f.y,f.z,f.gamma,f.tilt,f.roll].every(Number.isFinite))
 }
 return event
}
function seed(overrides={}){
 fly.start();fly.configure({air:true,y:130,rot:Math.PI,u:33,tilt:.04,flaps:0,throttle:.65,...overrides})
}
seed()
run(.2,{pitch:1})
assert(f.tilt>.065&&f.tilt>f.gamma+.025,'nose responds before flight path')
const rate=f.q
run(.3)
assert(f.q>0&&f.q<rate*.2,'pitch inertia decays')
seed()
run(1,{bank:1})
assert(f.roll>.5&&f.rot>Math.PI&&f.climb<0,'a bank redirects lift')
seed({u:24,tilt:.32,throttle:0})
run(.1)
assert(f.stalled&&f.warning&&f.climb<0&&f.q<0,'stall breaks the nose down')
run(4,{pitch:-.25})
assert(!f.stalled&&f.u>24,'recover airspeed after unloading')
seed({u:32})
run(.01)
const clean=f.load,ax=f.ax
assert(fly.flaps());run(2)
assert.equal(f.flap,1)
seed({u:32,flaps:2});run(.01)
assert(f.load>clean&&f.ax<ax,'flaps change both lift and drag')
seed({u:50});assert.equal(fly.flaps(),false)
seed({y:.02,tilt:.02,u:29,gamma:-.108})
assert.equal(run(.02),'bounce');assert(f.air&&f.climb>0)
seed({y:.02,tilt:-.02,u:29,gamma:-.25})
assert.equal(run(.02),'crash');assert.equal(f.last,'hard')
seed({y:.02,tilt:.02,u:30,roll:.4,gamma:-.03})
assert.equal(run(.05),'crash');assert.equal(f.last,'hard')
seed({y:.01,tilt:.01,u:28,gamma:-.04})
assert.equal(run(.1),'touchdown')
assert(f.touchdown.descent>0&&f.touchdown.descent<2&&!f.air)
run(13,{brake:true,throttle:-1})
assert.equal(f.u,0,'wheel brakes arrest the rollout')
function trace(hz){
 seed({y:90,tilt:.06,throttle:.72})
 run(1.2,{bank:.55},hz);run(4,{},hz)
 return [f.x,f.y,f.z]
}
const coarse=trace(85),fine=trace(200)
assert(Math.hypot(...fine.map((x,i)=>x-coarse[i]))<1,'consistent trajectories at different rates')
assert(terrain(463,156)<-.48&&terrain(205,525)<-.48,'water beyond the island')
console.log('Flight forces, stall recovery, touchdown limits and timestep stability passed')
