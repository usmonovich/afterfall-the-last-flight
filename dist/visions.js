import {flight} from './flight.js'
import {practice,project} from './missions.js'
import {terrain,clamp} from './land.js'
const {sin,cos,atan2,hypot,PI}=Math
// Subject, camera offset and vertical field of view, in the game's metre/Y-up frame.
// For objects the subject is read from the world, including after a pickup.
const camp=[-6,.45,-2,1.2,.98,2.19,51],cockpit=[157.8,1.59,88.77,-.11,.39,.88,65]
const aircraft=[158,1.77,89,-6,1,-9.7,48],map=[171.55,1.65,88.2,-2,.22,.44,49]
const shots={
 water:[0,.075,-4,1.24,1.57,2.06,51],food:[-4.34,.68,-4,1.09,.49,1.76,45],night:[11.41,.73,4.45,-2.34,1.07,1.08,56],
 timber:[1.7,.09,6.82,-.66,.96,.55,45],shelter:[0,.87,13,3.26,1.23,3.55,49],fire:camp,cook:camp,warm:camp,
 road:[0,.59,29,-2,2.57,-9.1,54],van:[2.85,1,36.52,-4,1.07,-3.4,52],
 airbus:[8,10,157,-16.6,-6.8,-35,54],aurora:aircraft,strip:[201,1,76,-2,5.5,-36,46],
 seat:[156.5,1.78,89.4,-2.48,.08,.95,55],repair:[163.46,2.6,89.55,2,-.94,-2.56,54],engine:[158,1.32,85.88,2.5,.54,-4.3,52],
 clear0:[201,.4,45,2.18,1.29,-3.92,46],clear1:[201,.4,76,-2.47,1.79,-4.1,48],clear2:[201,.4,108,2.9,1.55,3.8,49],
 refuel:[152.5,2.29,89.4,-2,.28,-3,50],pack:[158,1.46,94.8,2.3,.33,3.77,51],radio:cockpit,
 reunite:[2718,2.45,214,5,2.2,-6.5,53],survivors:[2718,2.55,214,-4.6,1,-3.1,55],
 upper:[8,9.24,170,.1,.57,-6,60],instruments:cockpit,hangarb:[158,4,78,-4,-1,-12,52],
 workshop:[164.5,.18,81.6,-1.49,1.27,.89,49],windsock:[181,4.55,20,-5,-1.49,5,52],inspect:aircraft,corridor:map,route:map,
 forecast:[7.16,1.85,8,1.32,.12,-.32,43],
 glade:[-44,1.43,44.5,4,2.3,-5.5,57],herbs:[-43,1.34,42.6,.69,.52,1,42],botany:[2.9,.22,12.4,.41,.66,-.95,41],
 tracks:[.6,.044,-.6,-.34,.91,.53,41],predator:[-12,1,20,1.45,.65,-1.46,51],
 mend:[-19.4,1.45,33,5,1.4,3,51],rest:[-22.41,.83,35.55,2.31,1,-.94,54],larder:[-17.35,.78,35.6,-.34,1.16,-1.38,48],
 cover:[7.55,1.68,7,-6,.5,2,53],storm:[10,2,7,-9,1.2,-4.6,52],
 fish:[.2,-.53,-23,1.3,1.55,2.65,48],bow:[0,1,7,.76,.53,-1,52],bike:[3.4,.72,1.3,1.66,1.26,-2.88,49],
}
const offsets={
 archive:[-1.08,.85,-.33,45],guide:[.36,.91,-1.18,47],flight:[-.26,.58,-.44,57],form:[-.48,.96,-1.05,47],
 battery:[-.93,.82,-.75,44],altimeter:[-.26,.5,-.46,47],wingtip:[-.84,.99,-1.12,42],
 fuel0:[1.33,.71,-1.51,45],fuel1:[-1.28,.72,.79,45],fuel2:[.78,.82,1.2,51],
 passenger:[-.35,.83,-.63,45],theory:[-.42,.91,-1.04,44],cargo:[-.76,.37,.6,44],
 sunken:[-.41,.45,.42,56],letter0:[-.91,.86,.48,45],letter1:[.9,.88,-.35,45],letter2:[-.92,.86,.34,45],rod:[1,1.17,1,53]
}
const wildlife={herd:'deer',deer:'deer',lynx:'lynx',hunt:'hare',watch:'deer'}

// Change only the frame rendered to the canvas. No visual transform can get into a save.
function poseFrame(){
 const saved=new Map()
 return {
  use(it){
   if(!saved.has(it))saved.set(it,[it.pos.clone(),it.rot,it.tilt,it.roll,it.active])
   it.active=true
   return it
  },
  reset(){for(const [it,[v,rot,tilt,roll,active]] of saved){it.pos.copy(v);Object.assign(it,{rot,tilt,roll,active})}}
 }
}

// A second set of dynamics, sharing meshes only. Never stow the live plane's collision boxes.
function sortie(plane,id){
 const east=id==='arrive'||id==='depart',final=id==='landing'||id==='arrive',taxi=id==='taxi',roll=id==='takeoff'
 const ground=id==='arrive'?1.5:0
 const sim=flight(plane,{ground:()=>ground,water:-.48,local:()=>[],boxes:[]})
 let frame=-1
 const {f}=sim
 const start=()=>{
  sim.configure({on:true,air:!taxi&&!roll,x:east?(final?2506:210):id==='flyover'?0:id==='circuit'?69:taxi?166:201,
   y:ground+(taxi||roll?0:final?6.1:id==='flyover'?44:75),z:east?100:taxi?64:roll?30:final?-54:id==='flyover'?-65:25,
   rot:east||taxi?-PI/2:PI,tilt:final?-.02:0,roll:id==='circuit'?.32:0,gamma:final?-.058:0,
   u:taxi?5:roll?20:final?29:36,throttle:taxi?.17:roll?1:final?.16:.62,flaps:final?2:taxi||roll?1:0,
   turned:0,flown:!taxi&&!roll,touched:false})
  frame=0
 }
 return time=>{
  const target=Math.floor(time*100)%550
  if(frame<0||frame>target)start()
  while(frame<target){
   const pitch=roll&&f.u>25&&!f.air?.67:final&&f.y-ground<1.16&&f.air&&f.tilt<.055?.32:0
   sim.step(.01,{pitch,steer:taxi&&f.x>193?-.57:0,bank:id==='circuit'?.16:0,brake:final&&!f.air,throttle:final&&f.y-ground<2?-1:0})
   frame++
  }
  sim.pose(time*44)
  const a=f.rot+(taxi?.87:final?.32:roll?.52:.45*sin(time*.6)),r=taxi?13:17
  return [f.x,f.y+1.8,f.z,r*sin(a),taxi?3:final?4:roll?3.4:8,r*cos(a),50]
 }
}

export function visions(land,zoo,crowd,engine,clock){
 const {items,shelter}=land,plane=land.crafts[0],tip=plane.riders[0]
 const byId=new Map(items.filter(it=>it.part||it.record).map(it=>[it.part||it.record,it]))
 const find=type=>items.find(it=>it.type===type),fixture=key=>items.find(it=>it.fixture===key)
 const peak=land.domes.find(d=>d.peak)
 const beast=id=>zoo.list.filter(b=>b.type===wildlife[id]).sort((a,b)=>hypot(a.home.x+40,a.home.z-28)-hypot(b.home.x+40,b.home.z-28))[0]
 function subject(id){
  if(id==='ridge')return [peak.x,peak.top,peak.z,-3,1.2,4,54]
  if(wildlife[id]){
   const b=beast(id)
   return [b.home.x,b.home.y+(b.type==='deer'?.74:.31),b.home.z,b.type==='deer'?3:1.8,.4,-1,46]
  }
  if(offsets[id])return [...byId.get(id).root.toArray(),...offsets[id]]
  return shots[id]
 }
 function destination(id,s,cam){
  if(practice[id]||id==='instruments'||id==='engine'||id==='radio')return shots.seat
  if(id==='airbus')return [5.2,5.87,149]
  if(id==='bike')return land.bike.frame.pos.toArray()
  if(id==='bow')return null
  if(id==='shelter'&&shelter.active)return shelter.pos.toArray()
  if(id==='herbs'||id==='timber'||id==='botany'){
   const type={timber:'log',botany:'plant',herbs:'herb'}[id]
   let best=null,d=Infinity
   for(const it of items)if(it.active&&it.type===type&&(!it.study||!s.flags['flora:'+it.study])){
    const p=it.pos,h=hypot(cam.x-p.x,cam.z-p.z)
    if(h<d){d=h;best=p}
   }
   return best?.toArray()
  }
  if(id==='predator'){
   if(!s.flags['sign:claw'])return shots.predator
   return !s.flags['sign:feathers']?[-8.5,.1,47]:[-13.5,.1,33.3]
  }
  if(wildlife[id]){
   const it=beast(id).body
   if(it.active)return it.pos.toArray()
  }
  if(id==='survivors'){
   const c=crowd.find((_,i)=>!s.flags['talk'+i])
   if(c)return [c.x,c.y+1.5,c.z]
  }
  return subject(id)
 }
 let revision=0
 function scene(id){
  const fly=practice[id]?sortie(plane,id):null,storm=id==='storm'||id==='cover'
  const main=['survivors','reunite','arrive'].includes(id),under=id==='sunken'
  const flags={repair:true,clear0:true,clear1:true,clear2:true,windsock:true}
  if(id.startsWith('clear'))flags[id]=false
  if(['aurora','seat','wingtip'].includes(id))flags.repair=false
  const rev=--revision
  return (time,angle=0,zoom=1)=>{
   const {use,reset}=poseFrame(),live=land.splashes
   land.splashes=[]
   try{
    for(const it of [plane,plane.rotor,tip]){use(it);it.pos.copy(it.root);it.rot=it.roll=it.tilt=0}
    tip.active=flags.repair
    const [tx,ty,tz,a,b,c,lens]=fly?fly(time):subject(id)
    const item=byId.get(id)
    if(item){use(item);item.pos.copy(item.root);item.rot=item.tilt=item.roll=0}
    if(id==='shelter'){use(shelter).pos.set(tx,.02,tz);shelter.rot=0}
    if(id==='workshop'){use(fixture('!workshop'));use(fixture('workshop')).active=false}
    if(id==='windsock'){use(fixture('windsock'));use(fixture('!windsock')).active=false}
    if(id==='engine'||id==='radio')plane.rotor.roll=time*38
    if(id==='repair'){tip.pos.y-=1.46*Math.max(0,cos(time*1.32))**2;tip.rot=.2*(2.62-tip.pos.y)}
    if(id==='timber'){
     const it=items.find(it=>it.type==='log'&&it.root.x===tx&&it.root.z===tz)
     use(it).pos.copy(it.root);it.tilt=it.roll=it.rot=0
    }
    if(id==='bow'){const bow=use(find('bow'));bow.pos.set(tx,ty,tz);bow.rot=1.4;bow.tilt=bow.roll=0}
    if(id==='bike'){
     const bike=land.bike,frame=use(bike.frame)
     frame.pos.set(tx,terrain(tx,tz),tz);frame.rot=1.2;frame.tilt=frame.roll=0
     for(const [w,d] of bike.wheels){use(w).pos.set(tx+d*sin(1.2),frame.pos.y+bike.R,tz+d*cos(1.2));w.rot=1.2;w.tilt=w.roll=0}
    }
    if(wildlife[id]){
     const animal=beast(id),body=use(animal.body)
     body.pos.copy(animal.home);body.rot=body.tilt=body.roll=0
     for(const l of animal.limbs){
      use(l.it).pos.copy(body.pos);l.it.pos.x+=l.off[0];l.it.pos.y+=l.off[1];l.it.pos.z+=l.off[2]
      l.it.rot=l.it.roll=0;l.it.tilt=l.off[1]>.4?.09*sin(time*1.8):0
     }
    }
    if(id==='fish'){const v=use(find('fish'));v.pos.set(tx+sin(time)*1.1,ty-.28,tz);v.rot=-PI/2;land.splashes.push({x:v.pos.x,z:tz,born:time-time%1.7})}
    if(id==='cook'){const cup=use(gestures.cup);cup.pos.set(-6,.71+.06*sin(time*2),-2)}
    if(id==='food'){const fruit=use(gestures.fruit);fruit.pos.set(tx+.2,ty+.1+.08*sin(time*2),tz+.49);fruit.rot=time*.8}
    if(id.startsWith('clear')){
     const p=clamp((time%5-2.9)/1.2)
     flags[id]=p>0
     if(p>0&&p<1)debris(use,id,p)
    }
    if(id==='water')land.splashes.push({x:0,y:.044,z:-4,born:time-time%1.64,small:true})
    if(id==='refuel'){const can=use(byId.get('fuel0'));can.pos.set(152.76,2.98,89.35);can.roll=-1.35-.29*sin(time*2)}
    const d=angle+sin(time*.38)*(fly?.033:.118),r=1+.044*(cos(time*.6)-1)
    const x=tx+(a*cos(d)-c*sin(d))*r,z=tz+(a*sin(d)+c*cos(d))*r,y=ty+b*r+.03*sin(time*.74)
    const aspect=globalThis.innerWidth/globalThis.innerHeight||16/9
    const fov=clamp(lens*zoom*(aspect<1?1.32:1),25,85)
    const cam={x,y,z,yaw:atan2(tx-x,z-tz),pitch:atan2(ty-y,hypot(x-tx,z-tz))-fov*.00155,
     fov,flags,revision:rev,hour:id==='night'||id==='rest'?18.75:storm?15:under?12:8.1,
     fire:['warm','fire','cook'].includes(id),lamp:false,under,roll:0,clear:()=>true,spin:plane.rotor.roll,
     storm:storm?1:0,flash:storm?Math.max(0,1-9*Math.abs(time%5-3.4)):0,flying:!!fly,coast:main?1:0,crowd:main?crowd:null}
    engine.draw(cam,time)
    return project(cam,[tx,ty,tz],aspect)
   }finally{reset();land.splashes=live}
  }
 }
 // In-world feedback for accepted interactions. Gameplay commits immediately, while the
 // meshes travel along a short arc. Pose changes exist only during the synchronous draw.
 const gestures=land.gestures
 let action=null
 function showAction(key,it,duration=1.15){
  const t=clock()
  action={key,it,start:t,duration,from:it?.pos.clone()}
  if(key==='water')land.splashes.push({x:0,y:.044,z:-4,born:t,small:true})
 }
 function drawAction(cam,eye,dir,up,right,time){
  if(!action||time>=action.start+action.duration){
   action=null;engine.draw(cam,time);return
  }
  const {use,reset}=poseFrame(),{key,it,from}=action,u=(time-action.start)/action.duration
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x)}
  const lift=smooth(u/.48),fall=smooth((u-.62)/.38),pulse=lift-fall
  try{
   if(key==='repair'){
    const k=1-smooth(u)
    use(tip);tip.pos.y-=1.56*k;tip.pos.x+=.42*k;tip.roll=.39*k
   }else if(key==='windsock'){
    const sock=use(fixture('windsock'))
    sock.pos.y-=4.81*(1-smooth(u));sock.tilt=.09*sin(10*u)
   }else if(key==='shelter'){
    use(shelter);shelter.pos.y-=1.82*(1-smooth(u));shelter.roll=.15*(1-smooth(u))
   }else if(key.startsWith('clear')){
    debris(use,key,u)
   }else if(key==='refuel'){
    const can=use(byId.get('fuel0'))
    can.pos.set(152.34+.27*pulse,1.12+1.88*pulse,89.22);can.roll=-1.52*pulse
   }else if(key==='workshop'){
    const trash=use(fixture('!workshop'))
    trash.pos.x+=2.1*smooth(u);trash.pos.y+=.31*sin(PI*u)-.56*fall;trash.rot=1.6*u
   }else if(it){
    use(it)
    const paper=key==='read',drink=key==='water',reach=drink?.38:paper?.54:Math.max(.55,it.r*3.3)
    const dest=eye.clone().addScaledVector(dir,reach).addScaledVector(right,drink?.09:.16).addScaledVector(up,-.12)
    if(drink)from.set(0,.14,-4)
    if(key==='food')from.set(-4.3,.84,-4)
    if(key==='cook')from.set(-6,.72,-2)
    it.pos.copy(from).lerp(dest,paper?pulse:lift)
    it.pos.y+=.17*sin(PI*lift)
    if(!paper)it.pos.addScaledVector(up,-fall*reach*1.3)
    it.rot=(-cam.yaw+.18)*(paper?pulse:lift)
    it.tilt=paper?(cam.pitch+1.08)*pulse:drink?-.72*pulse:cam.pitch*lift
    it.roll=.14*sin(PI*u)
   }
   engine.draw(cam,time)
  }finally{reset()}
 }
 function debris(use,key,u){
  const z=[45,76,108][+key.at(-1)]
  const board=use(gestures.board)
  board.pos.set(201+4.6*u,.46+1.45*4*u*(1-u)-.34*u,z);board.roll=u*PI;board.rot=.8*u
  gestures.rubble.forEach((it,j)=>{
   const d=sin(j*9.72+ +key.at(-1)),p=clamp((u-j*.026)*1.23)
   use(it).pos.set(201+d*(1.58+3.9*p),.11+(.6+.8*Math.abs(d))*4*p*(1-p),z+cos(j*4.2)*(.78+2*p))
   it.roll=d*p*5;it.rot=d+p*3
  })
 }
 return {scene,destination,showAction,drawAction,resetAction(){action=null}}

}
