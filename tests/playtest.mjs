import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const code=readFileSync('dist/game.js','utf8').replace("import {renderer} from './render.js'",'const renderer=()=>({draw(cam){globalThis.inspectDraw?.(cam)},update(){},cpu:true,stats:()=>[1,1,0,0]})').replace("const tex=await textures(load)","const tex={}").replaceAll("from './","from '"+pathToFileURL(process.cwd()+'/dist/'))
let cb,now=1000,tip='',notice=''
// Fixed clock: frame times start at the same value on every machine, so the wildlife and
// archery checks run exactly the same way locally and on CI.
performance.now=()=>now
{let a=20261214;Math.random=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
globalThis.requestAnimationFrame=f=>{cb=f;return 1}
globalThis.cancelAnimationFrame=()=>{}
globalThis.document={getElementById(){}}
const {create}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
let credits=0
const game=await create({sensitivity:1,bob:true},()=>{},{tip:t=>tip=t,notice:t=>notice=t,hud(){},guide(){},read(title){console.log(title)},credits(){credits++},chapter(v){console.log(v)},blink(){},fade(){},dead(){}},{effect(){},mix(){}})
game.play()
now=1000
let run=(sec=.05)=>{let t=now;while(now<t+sec*1000)cb(now+=1000/60)}
let hold=(key,sec)=>{game.key(key,true);run(sec);game.key(key,false);run(.55)}
let cam=game.cam
function aim(target){let dx=target.x-cam.x,dz=target.z-cam.z;cam.yaw=Math.atan2(dx,-dz);cam.pitch=Math.atan2(target.y-cam.y,Math.hypot(dx,dz));run(.12)}
function move(x,z){let d=Math.hypot(x-cam.x,z-cam.z);cam.yaw=Math.atan2(x-cam.x,cam.z-z);hold('KeyW',d/3.15);console.log('destination',x,z,'reached',cam.x.toFixed(2),cam.z.toFixed(2),'height',cam.y.toFixed(2))}
run()
import {initial,get,put,latest,validate} from '../dist/saves.js'
import {chapter,mission} from '../dist/story.js'
import {survivors} from '../dist/mainland.js'
const files=new Map()
globalThis.localStorage={setItem:(k,v)=>files.set(k,v),getItem:k=>files.get(k)}
const warp=(x,z,ground=0)=>{game.restore({...game.snapshot(),x,z,ground});run(.22)}
const action=(key='KeyE')=>{game.key(key,true);game.key(key,false);run(.15)}
function performService(kind){
 assert.equal(game.work?.kind,kind)
 for(let n=0;n<12&&game.work&&!game.work.done;n++){
  const j=game.work,i=j.index
  if(j.align)j.move(j.tx-j.x,j.ty-j.y)
  game.key('KeyE',true)
  for(let t=0;t<330&&game.work&&game.work.index===i&&!j.done;t++)cb(now+=1000/60)
  game.key('KeyE',false)
  assert(!game.work||game.work.index!==i||j.done,'Service stalled at '+j.code)
 }
 if(game.work?.done)action()
}
game.restore(initial(1),true);run(.55);game.skip();run(.35)
assert(game.cam.y>1.5)
move(0,-3.2);assert.match(tip,/Напиться/);action()
move(-2.85,-3.86);assert.match(tip,/ягоды/);action()
move(0,-3.8);move(0,7);move(9.9,7);move(10.35,5.23)
assert.match(tip,/Спать/);action();assert.equal(chapter(game.state),1)
move(10,7);move(0,7)
for(let [i,x] of [[0,-1.53],[1,1.7],[2,-1.53]]){
 const it=game.land.items.filter(a=>a.type==='log'&&a.name==='Сухая ветка')[i]
 move(0,it.pos.z);aim(it.pos);assert.match(tip,/ветка/);action('KeyF')
}
assert.equal(game.state.wood,3);cam.yaw=Math.PI;action('KeyB')
assert(game.land.shelter.active,notice)
move(0,-3.9);move(-4.72,-3.48);action();action();action()
assert.equal(chapter(game.state),2)
move(0,-4);move(0,35.65);move(1.36,35.89);action()
assert(game.state.flags.van)
const part=name=>game.land.items.find(a=>a.name===name)
console.log('battery',part('Аккумулятор').pos)
move(1.2,36.7);aim(part('Аккумулятор').pos);assert.match(tip,/Аккумулятор/,tip);action();assert(game.state.flags.battery&&!part('Аккумулятор').active)
move(0,35);move(0,53);move(10.32,53)
const book=game.land.items.find(a=>a.record==='archive');aim(book.pos)
assert.match(tip,/Читать/);action();assert.equal(chapter(game.state),3)
move(0,53);move(0,97);move(-30,98);move(-30,107)
aim(game.land.items.find(a=>a.record==='guide').pos);action();assert(game.state.flags.guide)
move(-30,99);move(-8,99);move(-8,149);move(8,149)
assert(game.state.flags.airbus&&cam.y>6.8)
move(8,142);aim(game.land.items.find(a=>a.record==='flight').pos);action();assert(game.state.flags.flight)
aim(part('Высотомер').pos);assert.match(tip,/Высотомер/,tip);action();assert(game.state.flags.altimeter)
move(8,158.4);assert(cam.y>9.4)
assert(game.save('1'));assert(get('1').flags.airbus)
warp(158,72);move(158,84.21);action();assert(game.state.flags.aurora)
move(163.7,84);aim(game.land.items.find(a=>a.record==='form').pos);action();assert(game.state.flags.form)
move(166,84.1);aim(game.land.items.find(a=>a.record==='theory').pos);assert.match(tip,/Учебник/,tip);action();assert(game.state.flags.theory)
move(161,72);move(201,72);assert.equal(mission(game.state),16)
move(161,72);move(156,80);move(155.6,89.4);assert.match(tip,/кресло/,tip);action();assert(game.state.flags.seat&&game.seated());run(1);assert(Math.abs(cam.x-157.69)<.01&&cam.y<2)
action();assert(!game.seated())
move(155.6,84);move(161,84);move(163.3,88.6);assert.match(tip,/детали/,tip);action();assert.match(notice,/законцовка/);assert(!game.state.flags.repair)
warp(196,40);move(196.6,31.9);aim(part('Законцовка крыла').pos);assert.match(tip,/Законцовка/,tip);action();assert(game.state.flags.wingtip)
warp(161,84);move(163.3,88.6);action();assert(!game.state.flags.repair);performService('repair');assert(game.state.flags.repair&&part('Законцовка «Авроры»').active)
// The last 0.7.0 milestone is a valid entry point after an update.
const previous=validate(JSON.parse(JSON.stringify(game.snapshot())))
assert.equal(mission(previous),21)
game.restore(previous)
move(161,84);move(156,84);move(156,89.55);action()
assert(game.seated());assert.match(tip,/двигатель/)
action();run(2);assert(cam.spin&&cam.motor>.8&&!game.state.flags.engine)
assert(game.save('2'));game.restore(get('2'));run()
assert(!game.seated()&&cam.x===156.3&&!cam.motor&&!game.state.flags.engine)
action();action();run(2);action('KeyF');assert(!game.seated());run(11)
assert(game.state.flags.engine&&!cam.motor)
move(156,64);move(201,64);assert(Math.abs(cam.x-201)<.3)
move(201,45);assert(cam.z>46);action();assert(game.state.flags.clear0)
move(201,76);assert(cam.z<75);action();assert(game.state.flags.clear1)
move(201,108);assert(cam.z<107);action();assert(game.state.flags.clear2)
assert.equal(mission(game.state),25)
assert(game.save('3'));game.restore(get('3'));move(201,111)
assert(cam.z>110);assert.equal(mission(game.state),25);assert(!previous.flags.engine)
// Flight: taxi out of hangar B, take off along the runway, circle the island and land.
{
 const fly=game.flight(),F=fly.f,keysUsed=['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space']
 const wrap=a=>((a+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI
 const drive=(done,ctl,max=90)=>{let i=0;for(;i<max*60&&!done();i++){const k=ctl();for(const c of keysUsed)game.key(c,!!k[c]);cb(now+=1000/60)}for(const c of keysUsed)game.key(c,false);return i<max*60}
 const head=(want,k={})=>{const e=wrap(want-F.rot);if(e>.02)k.KeyA=true;else if(e< -.02)k.KeyD=true;return k}
 const pace=(v,k)=>{if(F.u<v-1&&F.throttle<.6)k.KeyW=true;if(F.u>v+1){k.KeyS=true;k.Space=true};return k}
 warp(156,84);move(156,89.55);action();assert(game.seated());assert.match(tip,/вырулить/,tip);assert(game.state.flags.instruments,'instrument lesson on the first seat after the repair')
 action();assert(F.on,'engine started for taxi');assert.match(tip,/Газ/,tip)
 assert(drive(()=>F.z<68,()=>pace(5,head(0)),40),'out of the hangar '+F.x.toFixed(1)+' '+F.z.toFixed(1))
 assert(drive(()=>F.x>198,()=>pace(6,head(-Math.PI/2)),60),'to the runway '+F.x.toFixed(1)+' '+F.z.toFixed(1))
 assert(game.state.flags.taxi,'taxi goal at the centre line')
 assert(drive(()=>Math.abs(wrap(Math.PI-F.rot))<.03,()=>pace(3,head(Math.PI)),30),'lined up '+F.rot)
 console.log('lined up at',F.x.toFixed(1),F.z.toFixed(1))
 // Take-off: full throttle, rotate at 90 km/h, climb to 60 m.
 assert(drive(()=>F.air&&fly.height()>40,()=>{const k=head(Math.PI);k.KeyW=true;if(F.u>25&&F.tilt<.17)k.ArrowDown=true;if(F.air&&F.tilt>.2)k.ArrowUp=true;return k},40),'took off '+F.u.toFixed(1)+' '+F.z.toFixed(1))
 assert(game.state.flags.takeoff);console.log('airborne at',F.z.toFixed(1),'speed',(F.u*3.6).toFixed(0),'km/h')
 // A full left turn at about 60 m.
 assert(drive(()=>game.state.flags.circuit,()=>{const k={};if(F.roll<.4)k.ArrowLeft=true;if(F.roll>.5)k.ArrowRight=true;const alt=fly.height();if(alt<60&&F.tilt<.12||F.tilt< -.05)k.ArrowDown=true;if(alt>75&&F.tilt>-.05||F.tilt>.2)k.ArrowUp=true;if(F.throttle<.8)k.KeyW=true;return k},120),'circuit, turned '+F.turned.toFixed(2)+' alt '+fly.height().toFixed(0))
 console.log('circuit done at',F.x.toFixed(0),F.z.toFixed(0),'alt',fly.height().toFixed(0))
 assert(game.save('4')&&get('4').x===156.3&&get('4').ground===0,'mid-flight save puts the pilot at the stand')
 // Landing: short final over the runway, idle power, wings level, then brakes.
 Object.assign(F,{x:201,z:40,y:10,rot:Math.PI,tilt:-.07,roll:0,u:28,sink:0,throttle:.1,air:true})
 assert(drive(()=>!F.air,()=>{const k={},want=fly.height()<2.5?.0:-.07;if(F.tilt<want-.01)k.ArrowDown=true;if(F.tilt>want+.01)k.ArrowUp=true;return k},20),'touchdown');console.log('touchdown at',F.z.toFixed(0));assert(F.on,'survived touchdown '+F.last)
 assert(drive(()=>F.u<.5,()=>({Space:true,KeyS:true}),30));run(.3)
 assert(game.state.flags.landing,'landing goal');assert.equal(mission(game.state),29);assert.equal(chapter(game.state),6)
 action();assert(!game.seated()&&!F.on&&cam.x===156.3,'parked');assert(game.land.crafts[0].pos.equals(game.land.crafts[0].root))
 // A dive into the ground ends the flight and returns the aircraft to the hangar.
 move(156,89.55);action();action();Object.assign(F,{x:201,z:200,y:30,rot:Math.PI,tilt:-.5,u:40,air:true});const hp0=game.state.health
 drive(()=>!F.on,()=>({}),10);assert(!game.seated()&&game.state.health<hp0&&game.land.crafts[0].pos.equals(game.land.crafts[0].root),'crash resets')
 // Saves from before the flight chapters still load.
 const old=JSON.parse(JSON.stringify(game.snapshot()));old.times=old.times.slice(0,5)
 assert.equal(validate(old).times.length,7)
 // The last chapter: look at the camp from the air, fuel, supplies, the radio and the flight east.
 game.restore({...game.snapshot(),health:100});warp(156,84);move(156,89.55);action();action();assert(F.on)
 Object.assign(F,{x:0,z:70,y:45,rot:0,tilt:0,roll:0,u:34,sink:0,throttle:.6,air:true});run(2.5)
 assert(game.state.flags.flyover,'flyover '+F.z.toFixed(0)+' '+fly.height().toFixed(0));assert(F.on,'still flying '+F.last)
 Object.assign(F,{x:201,z:100,y:0,tilt:0,roll:0,u:0,air:false,throttle:0});run(.2);action();assert(!game.seated())
 const cans=game.land.items.filter(a=>a.type==='can');assert.equal(cans.length,3)
 for(const c of cans){warp(c.pos.x+1.3,c.pos.z,c.pos.y>.5?.4:0);aim(c.pos);assert.match(tip,/Канистра/,tip+' at '+c.pos.toArray());action()}
 assert(game.state.flags.fuel0&&game.state.flags.fuel1&&game.state.flags.fuel2)
 warp(152.5,87.6);move(152.5,89.3);assert.match(tip,/бензин/,tip);action();assert(!game.state.flags.refuel);performService('refuel');assert(game.state.flags.refuel)
 game.state.berries=2;game.state.fish=1;move(156,93);move(158,95.1);assert.match(tip,/припасы/,tip);action();assert(game.state.flags.pack&&!game.state.berries&&!game.state.fish)
 move(156,93);move(156,89.55);action();assert(game.seated());assert.match(tip,/Радио/,tip);action('KeyR');assert(game.state.flags.radio)
 action();assert(F.on);Object.assign(F,{x:300,z:100,y:80,rot:-Math.PI/2,tilt:0,roll:0,u:40,throttle:.8,air:true})
 drive(()=>(cam.coast||0)>.5,()=>({}),30);assert(!game.state.flags.depart&&game.seated(),'ending scene runs first');action();assert(game.seated(),'controls let go')
 assert(F.y>40&&Math.abs(F.rot+Math.PI/2)<.2,'on course 090 '+F.y.toFixed(0)+' '+F.rot.toFixed(2))
 let squall=0;drive(()=>game.state.flags.depart,()=>{squall=Math.max(squall,cam.storm||0);return {}},30);assert(game.state.flags.depart,'flew east '+F.x.toFixed(0));assert(squall>.9,'the squall line over the sea '+squall);assert(game.seated()&&F.on&&F.air,'controls back on the final')
 assert(F.x>1900&&F.x<2200&&Math.abs(F.z-100)<1,'on the final to runway 09 '+F.x.toFixed(0));assert.equal(cam.coast,1);assert.equal(credits,0)
 run(2);assert(F.z>101,'the north wind drifts the Aurora south '+F.z.toFixed(1));assert.match(tip,/Ветер северный/,tip);assert(cam.storm>0,'rain on the final')
 // A crash on the mainland puts the Aurora back on the final, a little hurt.
 {const hp=game.state.health;Object.assign(F,{x:2600,z:100,y:30,rot:-Math.PI/2,tilt:-.5,roll:0,u:40,sink:0,air:true});drive(()=>F.x<2100,()=>({}),10)
 assert(F.on&&F.air&&game.seated()&&game.state.health<hp,'crash on the mainland puts the Aurora back on the final')}
 // Episode 20: land on runway 09 of the mainland airfield, step out and walk to the survivors' fire.
 // Fly the entire approach after the failed attempt. Correct drift with a crab, flare over the runway.
 assert(drive(()=>!F.air,()=>{
  const k=head(-Math.PI/2+.11+(F.z-100)*.018)
  if(F.y<3.6&&F.tilt<.015)k.ArrowDown=true
  return k
 },23),'mainland touchdown '+[F.x,F.z,F.y,F.tilt,F.last])
 assert(F.on,'survived the mainland touchdown '+F.last)
 console.log('mainland touchdown at',F.x.toFixed(0),F.z.toFixed(1),F.touchdown.descent.toFixed(2))
 assert(F.x>=2560&&F.x<2880&&Math.abs(F.z-100)<12,'on runway 09')
 drive(()=>game.state.flags.arrive,()=>head(-Math.PI/2,{Space:true,KeyS:true}),40);assert(game.state.flags.arrive,'landed on the mainland '+[F.x,F.y,F.u,F.air,F.last].join());drive(()=>F.u<.3,()=>({Space:true}),10)
 action();assert(!game.seated()&&!F.on,'out of the Aurora');assert(Math.abs(cam.x-F.x)<3,'next to the Aurora')
 move(2718,206);run(.5);assert(game.state.flags.reunite,'met the survivors '+cam.x.toFixed(0)+' '+cam.z.toFixed(0));assert.equal(credits,1,'credits shown')
 assert.equal(mission(game.state),-1);assert.equal(chapter(game.state),6)
 // Talk to each of the three survivors round the fire.
 for(const p of survivors){
  const dx=2718-p.x,dz=206-p.z,d=Math.hypot(dx,dz);move(p.x+dx/d*1.7,p.z+dz/d*1.7);cam.yaw=Math.atan2(p.x-cam.x,cam.z-p.z);run(.1)
  assert.match(tip,new RegExp('Поговорить: '+p.name),tip);action();run(.6)
 }
 assert(game.state.flags.survivors,'talked to everyone')
 game.restore(game.snapshot());run(.2);assert(F.x>2600&&!F.on,'the Aurora waits on the mainland after loading')
 // The Aurora takes the player back to the island.
 move(F.x,F.z+4.5);assert.match(tip,/обратно на остров/,tip);action();assert(cam.x<200&&!game.seated(),'back in hangar B')
}
// Sea: wade in, float, dive, walk on the sea floor, run out of air, swim up.
warp(0,-14);move(0,-26);assert(cam.z<-24,'wades in');warp(0,-38);run(2);console.log('swim',cam.y.toFixed(2),game.state.health)
assert(cam.y>-.6&&cam.y<0,'floats at the surface')
const h0=game.state.health
game.key('KeyX',true);run(2.5);game.key('KeyX',false);run(3);console.log('dive',cam.y.toFixed(2),cam.air.toFixed(2))
assert(cam.under&&cam.y<-1,'dived')
const z0=cam.z;cam.yaw=0;cam.pitch=0;hold('KeyW',2);console.log('walk',z0.toFixed(1),cam.z.toFixed(1),cam.y.toFixed(2));assert(cam.z<z0-2.5&&cam.under,'walks under water')
run(17);console.log('air',cam.air,game.state.health.toFixed(1));assert(cam.air===0&&game.state.health<h0,'drowning')
game.key('Space',true);run(3);game.key('Space',false);run(1);assert(!cam.under&&cam.air>0,'surfaced')
game.restore({...game.snapshot(),health:100});run(.2)
const shark=game.land.items.filter(a=>a.type==='shark').sort((a,b)=>a.pos.distanceTo(cam)-b.pos.distanceTo(cam))[0]
warp(shark.pos.x,shark.pos.z+12);run(.1);const hp=game.state.health;run(14);console.log('shark',hp,game.state.health)
assert(game.state.health<hp,'shark attacks offshore')
assert(game.save('1')&&get('1').z<-40,'save at sea')
warp(0,-11);const stone=game.land.items.find(a=>a.type==='rock'&&a.pos.x===0)
aim(stone.pos);action();assert(game.held());cam.pitch=.3;run();game.release(true);assert(!game.held());run(4)
assert(stone.asleep)
warp(0,4);move(-6,4);assert(cam.x> -1.7)
warp(0,4);action('Space');assert(cam.y>1.85);run(1)
// Rocks: a waist-high boulder blocks a walk, a running jump lands on top, and the ridge has a peak.
{
 const {terrain}=await import('../dist/land.js')
 const ridge=game.land.domes.filter(d=>d.ridge),above=d=>d.top-terrain(d.x,d.z)
 assert(ridge.length>=10,'ridge boulders '+ridge.length)
 const surf=(d,x,z)=>{const dx=x-d.x,dz=z-d.z,u=(dx*d.c-dz*d.s)/d.a,v=(dx*d.s+dz*d.c)/d.b,q=u*u+v*v;return q<1?d.lo+(d.top-d.lo)*Math.sqrt(1-q*q):-99}
 const clear=(x,z)=>game.land.domes.every(d=>surf(d,x,z)<terrain(x,z))
 const i=ridge.findIndex(d=>above(d)>.75&&above(d)<1.05),R=ridge[i]
 let start=null
 for(let k=0;k<24&&!start;k++){const a=k*Math.PI/12,x=R.x+Math.sin(a)*(Math.max(R.a,R.b)+1.4),z=R.z-Math.cos(a)*(Math.max(R.a,R.b)+1.4);if(clear(x,z))start=[x,z]}
 assert(start,'free spot next to the boulder')
 warp(...start);const face=()=>{cam.yaw=Math.atan2(R.x-cam.x,cam.z-R.z);cam.pitch=0}
 face();hold('KeyW',1.6);const feet=()=>cam.y-1.64-terrain(cam.x,cam.z)
 console.log('walk into boulder: feet',feet().toFixed(2),'top',above(R).toFixed(2));assert(feet()<above(R)*.6,'boulder blocks walking')
 warp(...start);face();game.key('KeyW',true);run(.2);game.key('Space',true);game.key('Space',false);let best=0;for(let k=0;k<40;k++){run(1/40);best=Math.max(best,feet());if(Math.hypot(cam.x-R.x,cam.z-R.z)<.3)break}game.key('KeyW',false);run(.6)
 console.log('jump onto boulder: feet',feet().toFixed(2),'peak of jump',best.toFixed(2),'to centre',Math.hypot(cam.x-R.x,cam.z-R.z).toFixed(2));assert(feet()>above(R)*.6,'standing on the boulder')
 const peak=ridge.find(d=>d.peak);warp(peak.x,peak.z,peak.top);run(.5)
 assert(game.state.flags.ridge,'ridge peak reached')
}
// The bike: E mounts it, W rides fast, the wheels turn, the sea stops it, E leaves it where it is.
{
 const b=game.land.bike,at=game.bikeAt
 warp(at.x-1.2*Math.sin(at.yaw)+.9*Math.cos(at.yaw),at.z+1.2*Math.cos(at.yaw)+.9*Math.sin(at.yaw))
 cam.yaw=Math.atan2(at.x-cam.x,cam.z-at.z);run(.1);assert.match(tip,/велосипед/);action();assert(game.riding(),'mounted')
 const x0=cam.x,z0=cam.z,s0=b.wheels[0][0].tilt
 cam.yaw=Math.PI/2;game.key('KeyW',true);game.key('ShiftLeft',true);run(4);game.key('ShiftLeft',false);game.key('KeyW',false)
 const went=Math.hypot(cam.x-x0,cam.z-z0);console.log('bike went',went.toFixed(1),'m in 4 s, wheel turned',(s0-b.wheels[0][0].tilt).toFixed(1))
 assert(went>18,'bike is fast');assert(Math.abs(b.wheels[0][0].tilt-s0)>20,'wheels spin')
 assert(Math.hypot(b.frame.pos.x-cam.x,b.frame.pos.z-cam.z)<.5,'bike under the rider')
 run(3);cam.yaw=0;game.key('KeyW',true);run(8);game.key('KeyW',false);run(1)
 console.log('ride to the sea stops at z',cam.z.toFixed(1));assert(cam.z>-22,'bike stays out of the sea')
 action();assert(!game.riding(),'dismounted');const keep=[at.x,at.z]
 const saved=game.snapshot();assert(validate(saved).bike,'bike saved')
 game.restore(saved);run(.2);assert(Math.hypot(at.x-keep[0],at.z-keep[1])<.01&&b.frame.active,'bike restored where it was left')
 const old={...saved};delete old.bike;assert(validate(old),'old save without a bike');game.restore(validate(old));run(.2)
 assert(Math.hypot(at.x-b.home[0],at.z-b.home[1])<.01,'bike back at the camp for old saves')
}
// Wildlife: models are sound, animals flee, the squirrel climbs, birds take off.
for(const it of game.land.items)if(it.creature)for(const g of it.map.values())assert(g.norm.every(Number.isFinite)&&g.xyz.every(Number.isFinite),'animal geometry')
const zoo=game.zoo.list,kinds=new Set(zoo.map(b=>b.type));console.log('animals',zoo.length,[...kinds].join(','))
for(const t of ['deer','hare','squirrel','grouse','thrush','crow','gull'])assert(kinds.has(t),t)
const nearest=(type,x=cam.x,z=cam.z)=>zoo.filter(b=>b.type===type&&!b.gone).sort((a,b)=>Math.hypot(a.body.pos.x-x,a.body.pos.z-z)-Math.hypot(b.body.pos.x-x,b.body.pos.z-z))[0]
let hare=nearest('hare',0,20);warp(hare.body.pos.x,hare.body.pos.z+5);aim(hare.body.pos);const h1=hare.body.pos.clone();run(2)
console.log('hare fled',h1.distanceTo(hare.body.pos).toFixed(1));assert(h1.distanceTo(hare.body.pos)>4,'hare flees')
let deer=nearest('deer',100,200);warp(deer.body.pos.x+40,deer.body.pos.z);run(1);const d1=deer.body.pos.clone();warp(deer.body.pos.x+12,deer.body.pos.z);run(2.5)
console.log('deer fled',d1.distanceTo(deer.body.pos).toFixed(1));assert(d1.distanceTo(deer.body.pos)>6,'deer bolts');assert(deer.limbs.some(l=>Math.abs(l.swing||0)>.2),'legs move')
const {terrain:ground}=await import('../dist/land.js'),sq=nearest('squirrel',0,40);warp(sq.body.pos.x+2.2,sq.body.pos.z+2.2);run(4);for(let k=0;k<8&&sq.body.pos.y-ground(sq.body.pos.x,sq.body.pos.z)<2;k++)run(.5)
const {terrain}=await import('../dist/land.js')
console.log('squirrel',sq.state,(sq.body.pos.y-terrain(sq.body.pos.x,sq.body.pos.z)).toFixed(1));assert(sq.state==='up'||sq.state==='climb','squirrel climbs');assert(sq.body.pos.y-terrain(sq.body.pos.x,sq.body.pos.z)>2,'up the trunk')
const bird=nearest('thrush',0,40);warp(bird.home.x+1.5,bird.home.z+1.5);run(.6);const by=bird.body.pos.y;run(.6);console.log('thrush',bird.state,(bird.body.pos.y-by).toFixed(2));assert(bird.state==='fly','bird takes off')
assert(zoo.some(b=>b.type==='gull'&&b.body.active),'gulls over the shore')
// Hunting: a thrown stone that reaches a hare.
const rnd=Math.random;Math.random=()=>.05
hare=nearest('hare',60,150);warp(hare.home.x+30,hare.home.z);run(.3)
const rock=game.land.items.find(a=>a.type==='rock');rock.pos.set(hare.body.pos.x+.4,hare.body.pos.y+.2,hare.body.pos.z);rock.asleep=false;rock.hunted=false;rock.vel.set(-8,0,0);run(.2)
console.log('hunt',game.state.meat,notice);assert(game.state.meat===1&&game.state.flags.hunt&&!hare.body.active,'hare caught')
// Fishing: pick up the rod, cast, strike when it bites, cook the catch.
const rodItem=part('Удочка');warp(.9,-4.2);move(.9,-5.3);aim(rodItem.pos);assert.match(tip,/Удочка/,tip);action();assert(game.state.flags.rod)
warp(0,-16);cam.yaw=0;cam.pitch=-.15;run(.3);assert.match(tip,/Закинуть/,tip);action();assert(game.fishing(),'cast')
let waited=0;while(!(game.fishing()?.bite>0)&&waited<30){run(.25);waited+=.25}
console.log('bite after',waited);assert.match(tip,/Подсечь/,tip);action();console.log(notice);assert(game.state.fish===1&&game.state.flags.fish,'fish caught')
Math.random=rnd
warp(-3.9,-2.2);move(-4.72,-3.48);console.log(tip);if(!/Пожарить/.test(tip)){action()}
assert.match(tip,/Пожарить мясо/,tip);action();assert.equal(game.state.meat,0);assert.match(tip,/Пожарить рыбу/,tip);action();assert.equal(game.state.fish,0)
// Bow hunting: craft the bow, creep up crouched, draw, shoot a roe deer, collect it and the arrow.
game.state.wood=2;console.log(game.craft('bow'));assert(game.state.flags.bow&&game.state.arrows===6)
Math.random=()=>.05
let roe=zoo.filter(b=>b.type==='deer'&&!b.alarm&&b.home.z<100)[0];roe.body.pos.copy(roe.home)
const clear=(x0,z0,x1,z1)=>{for(let i=0;i<=40;i++){const x=x0+(x1-x0)*i/40,z=z0+(z1-z0)*i/40;if(game.land.solid.some(b=>x>b.x0-.1&&x<b.x1+.1&&z>b.z0-.1&&z<b.z1+.1&&b.lo<2&&b.hi>.3))return false}return true}
let side=[0,1,2,3,4,5,6,7].map(k=>k*Math.PI/4).find(a=>clear(roe.home.x,roe.home.z,roe.home.x+15*Math.cos(a),roe.home.z+15*Math.sin(a)))
game.key('ControlLeft',true);warp(roe.home.x+15*Math.cos(side),roe.home.z+15*Math.sin(side));roe.body.pos.copy(roe.home);roe.goal=null;roe.timer=30;run(.4)
game.key('KeyT',true);game.key('KeyT',false);run(.2);assert(game.bow(),'bow out');assert.match(tip,/Натянуть/,tip)
game.pull(true);run(.9);aim({x:roe.body.pos.x,y:roe.body.pos.y+1.15,z:roe.body.pos.z});game.pull(false);run(1)
run(1)
game.key('ControlLeft',false)
console.log('bow',notice,roe.down);assert(roe.down,'deer brought down');assert.equal(game.state.arrows,5)
warp(roe.body.pos.x+1.2,roe.body.pos.z);run(.3);assert.match(tip,/Забрать добычу/,tip);action()
assert.equal(game.state.meat,3);assert(game.state.flags.deer&&!roe.body.active);assert.equal(game.state.arrows,6)
assert.equal(validate(game.snapshot()).arrows,6)
assert(!game.bow(),'warp puts the bow away');game.key('KeyT',true);game.key('KeyT',false);run(.1);assert(game.bow());game.key('KeyT',true);game.key('KeyT',false);run(.1);assert(!game.bow())
Math.random=rnd
assert(Object.keys(game.state.flags).some(k=>k.startsWith('seen:')),'atlas')
console.log('atlas',Object.keys(game.state.flags).filter(k=>k.startsWith('seen:')).join(' '))
const old={...game.snapshot()};delete old.fish;delete old.meat;assert(validate(old)?.fish===0,'older saves still load')
assert(game.save('1'));game.restore(get('1'));assert(game.land.shelter.active&&part('Законцовка «Авроры»').active&&!part('Аккумулятор').active)
assert(!validate({x:5}));assert(put('auto',game.snapshot()));assert(put('bak1',game.snapshot()));files.set('afterfall.the-last-flight.auto','{');assert(latest())
// Side episodes: the glade and its herbs, tracks and the herd, the mended cabin, the case on the sea floor, three letters.
{
 const sideOf=k=>game.state.flags[k]
 game.restore({...game.snapshot(),health:60,hour:10},false);run(.3)
 warp(-38,44);move(-43,44.4);assert(sideOf('glade'),'glade '+cam.x.toFixed(1)+' '+cam.z.toFixed(1))
 for(const h of game.land.items.filter(a=>a.type==='herb')){warp(h.pos.x+1.2,h.pos.z,0);aim(h.pos);assert.match(tip,/Зверобой/,tip);action()}
 assert(sideOf('herbs')&&game.state.herbs===3&&game.state.health>=80,'herbs '+game.state.health)
 for(const h of game.land.items.filter(a=>a.type==='plant')){
  let ok=false
  for(const [dx,dz] of [[1.2,0],[-1.2,0],[0,1.2],[0,-1.2],[.9,.9],[-.9,-.9]]){warp(h.pos.x+dx,h.pos.z+dz,0);aim(h.pos);if(/Описать/.test(tip)){ok=true;break}}
  assert(ok,'plant reachable '+h.name+' '+tip);action();assert(game.state.flags['flora:'+h.study],h.name)
  aim(h.pos);assert.match(tip,/Описано/,tip)
 }
 assert(sideOf('botany'),'four plants described')
 warp(.6,2.6);move(.6,-.4);assert.match(tip,/следы/,tip);action();assert(sideOf('tracks'))
 const deer=game.zoo.list.find(b=>b.type==='deer'&&!b.down);assert(deer,'a deer to find');deer.seen=true;run(.7);assert(sideOf('herd'),'herd')
 game.state.wood=2;warp(-17.6,33,.45);move(-19.4,33);assert.match(tip,/щели/,tip);action();assert(!sideOf('mend'),'needs three branches')
 game.state.wood=3;action();assert(sideOf('mend')&&game.state.wood===0)
 move(-20.6,31);move(-21.6,29.7);assert.match(tip,/Спать/,tip);action();assert(sideOf('rest'),'rest')
 warp(-17.3,34.5,.45);run(.3);Object.assign(game.state,{berries:2,fish:1,meat:0});run(.2);assert.match(tip,/Сложить еду в ящик/,tip);action()
 assert.deepEqual(game.state.stock,{berries:2,fish:1,meat:0});assert(!sideOf('larder')&&game.state.berries===0&&game.state.fish===0)
 game.state.meat=2;run(.2);action();assert(sideOf('larder'),'larder of five');run(.2);assert.match(tip,/Взять порцию/,tip);action()
 assert.equal(game.state.berries,1);assert.equal(game.state.stock.berries,1);assert.equal(validate(game.snapshot()).stock.meat,2)
 for(const [k,x,z] of [['claw',-12,20],['feathers',-8.5,47],['paws',-13.5,33.3]]){
  warp(x+1.3,z+.4,0);run(.3);assert.match(tip,/Осмотреть/,k+' '+tip);action();assert(sideOf('sign:'+k),k)
  run(.2);assert.doesNotMatch(tip,/Осмотреть (сухой|перья|отпечатки)/i,tip)
 }
 assert(sideOf('predator'),'three lynx signs')
 // The lynx hides by day and comes out at dusk once the signs are found.
 const lynx=game.zoo.list.find(b=>b.type==='lynx'),hour0=game.state.hour;assert(lynx,'a lynx on the island')
 game.restore({...game.snapshot(),hour:12},false);warp(lynx.body.pos.x+14,lynx.body.pos.z,0);run(.5);lynx.seen=false;delete game.state.flags.lynx;delete game.state.flags['seen:lynx'];run(.6);assert(!lynx.body.active&&!lynx.seen,'lynx hidden by day '+JSON.stringify([game.state.hour,lynx.body.active,lynx.seen,lynx.locked,lynx.gone]))
 game.restore({...game.snapshot(),hour:18.6},false);run(.3)
 {let ok=false;for(const [dx,dz] of [[14,0],[-14,0],[0,14],[0,-14],[10,10],[-10,-10],[10,-10],[-10,10]]){const l=lynx.body.pos;warp(l.x+dx,l.z+dz,0);aim({x:l.x,y:l.y+.5,z:l.z});run(.7);if(sideOf('lynx')){ok=true;break}}
  assert(ok&&lynx.body.active!==undefined,'lynx seen at dusk')}
 assert(game.state.flags['seen:lynx'],'lynx in the nature atlas')
 game.restore({...game.snapshot(),hour:hour0},false);run(.3)
 // Airfield extras: the windsock, the check after the first landing, the barometer.
 const sock=game.land.items.find(a=>a.name==='Ветроуказатель'),folded=game.land.items.find(a=>a.name==='Сложенный ветроуказатель')
 assert(!sock.active&&folded.active,'windsock folded at first')
 warp(182.4,20.5,0);run(.3);assert.match(tip,/ветроуказатель/,tip);action();assert(sideOf('windsock')&&sock.active&&!folded.active)
 run(1);assert(Math.abs(sock.rot)>0,'windsock swings')
 game.restore(game.snapshot(),false);run(.2);assert(sock.active&&!folded.active,'windsock stays up after loading')
 warp(7.6,7.8,.45);run(.3);assert.match(tip,/барометр/,tip);action();assert(sideOf('forecast'))
 // Episode 19: the corridor chart on the hangar wall, then the route once the forecast and fuel are done.
 const chart=game.land.items.find(a=>a.name==='Карта коридора');assert(chart&&chart.active,'chart on the wall')
 warp(167,88.2,0);move(170.4,88.2);run(.3);assert.match(tip,/карту коридора/,tip);action();assert(sideOf('corridor'))
 run(.3);assert.match(tip,/маршрут/,tip);action();assert(sideOf('route'))
 run(.3);assert(!/маршрут|коридор/i.test(tip),'chart done '+tip)
 warp(159.6,84.6,0);run(.3);assert.match(tip,/после полёта/,tip);action();assert(sideOf('inspect'))
 assert(sideOf('upper')&&sideOf('hangarb'),'upper deck and hangar B visited on the main route')
 const note=game.land.items.find(a=>a.record==='passenger');warp(9.1,197.2,5.28);run(.3);aim(note.pos);assert.match(tip,/Записка/,tip+' cam '+[cam.x,cam.y,cam.z].map(v=>v.toFixed(2))+' note '+[note.pos.x,note.pos.y,note.pos.z,note.active].join());action();assert(sideOf('passenger'))
 // The upper deck ends at a bulkhead in front of the fin; the lower deck has a galley at the back.
 warp(8.85,189.6,7.88);move(8.85,195);assert(cam.z<192.1&&cam.y>7.8,'upper deck bulkhead stops at '+cam.z.toFixed(2))
 warp(9.1,196.6,5.28);move(9.1,200);assert(cam.z<198.75,'lower galley stops at '+cam.z.toFixed(2))
 // The aft cargo hold: up the belt loader on the right side and read the technical log.
 warp(17.6,189.5,0);move(9.6,189.5);move(9.6,189.5);assert(cam.y>4.2&&cam.x<10.3,'climbed the belt into the hold')
 move(9.3,186.9);const logbook=game.land.items.find(a=>a.record==='cargo');aim(logbook.pos);assert.match(tip,/журнал/i,tip);action();assert(sideOf('cargo'))
 warp(8,186.5,3.02);move(8,197);assert(cam.z>192&&cam.z<194.8,'hold rear bulkhead stops at '+cam.z.toFixed(2))
 const junk=game.land.items.find(a=>a.name==='Хлам в мастерской'),tools=game.land.items.find(a=>a.name==='Инструменты на стене')
 assert(junk.active&&!tools.active);warp(163,83,0);run(.3);assert.match(tip,/порядок/,tip);action();assert(sideOf('workshop')&&!junk.active&&tools.active)
 const box=game.land.items.find(a=>a.type==='case');warp(6.1,-38.6);run(1);game.key('KeyX',true);run(2);game.key('KeyX',false)
 aim(box.pos);console.log('case',cam.y.toFixed(2),box.pos.y.toFixed(2),tip);assert.match(tip,/Ящик/,tip);action();assert(sideOf('sunken')&&!box.active)
 for(const l of game.land.items.filter(a=>a.type==='letter')){
  const book=game.land.items.filter(a=>a.type==='book').sort((a,b)=>a.pos.distanceTo(l.pos)-b.pos.distanceTo(l.pos))[0],dx=l.pos.x-book.pos.x,dz=l.pos.z-book.pos.z,d=Math.hypot(dx,dz)
  warp(l.pos.x+dx/d*.9,l.pos.z+dz/d*.9,.45);aim(l.pos);assert.match(tip,/Письмо/,tip+' letter at '+l.pos.toArray().map(v=>v.toFixed(1)));action()}
 assert(['letter0','letter1','letter2'].every(sideOf),'letters')
 assert.equal(mission(game.state),-1,'side goals leave the route alone')
}
// Episode 07: from day two a storm rolls in on an afternoon. Outdoors it soaks the player and
// puts the campfire out; under a cabin roof it is only noise. Then it clears to the east.
{
 game.restore({...game.snapshot(),day:2,hour:12.6,health:80,fire:true,storm:-1,stormDay:0},false);run(.3)
 assert(game.state.storm>=0&&/гроза/.test(notice),'storm begins: '+notice)
 warp(0,6);run(50)
 assert(cam.storm>.95&&!cam.fire&&game.state.health<80&&!cam.indoor&&game.state.wet>95,'outdoors in the storm '+cam.storm+' '+game.state.health+' wet '+game.state.wet)
 warp(10,7,.45);run(14);assert(cam.indoor&&game.state.flags.cover,'sheltered in a cabin')
 assert(game.save('1'));game.restore(get('1'));run(.2);assert(cam.storm>.95,'the storm survives a reload')
 game.state.storm=236;run(5);assert(game.state.flags.storm&&game.state.storm===-1&&cam.storm===0&&game.state.stormDay===game.state.day,'storm passed')
 game.restore({...game.snapshot(),hour:13},false);run(.3);assert(game.state.storm===-1,'no second storm the same day')
 // Soaked clothes dry by the campfire: episode 07's third goal.
 const wet0=game.state.wet;assert(wet0>60,'still wet after the storm '+wet0)
 game.restore({...game.snapshot(),fire:true,wet:wet0},false);warp(-4.4,-2.6);run(20)
 assert(game.state.flags.warm&&game.state.wet===0,'dried at the fire '+game.state.wet)
}
// Training is disposable. Test three kinds of flight plus taxi, including
// a complete landing with normal controls rather than teleporting to touchdown.
{
 const prior=new Map(files),campaign=get('auto'),fly=game.flight(),f=fly.f
 const tickUntil=(condition,secs)=>{for(let i=0;i<60*secs&&!condition();i++)cb(now+=1000/60);assert(condition(),JSON.stringify(f))}
 game.train('taxi');assert(game.training==='taxi'&&f.on&&!f.air&&game.view()==='first')
 game.key('KeyW',true);run(1.15);game.key('KeyW',false);assert(f.power<f.throttle)
 run(4);assert(f.z<80&&f.on)
 assert(!game.save('1'));game.pause();game.play()
 game.train('roll');assert(game.view()==='third')
 game.key('KeyW',true);tickUntil(()=>f.ias>=25,15)
 assert(!f.air&&f.z<180)
 game.stick.y=1;tickUntil(()=>f.air,3);game.stick.y=0
 const liftoff=f.z
 assert(liftoff>105&&liftoff<220)
 assert(f.climb<.8&&f.tilt>.07,'pitch and velocity are distinct at rotation')
 tickUntil(()=>fly.height()>12,12)
 game.key('KeyW',false);game.stick.x=-.7;run(.6);game.stick.x=0
 assert(f.air&&f.roll>.15&&f.rot>Math.PI&&f.on)
 game.key('KeyV',true);assert.equal(game.view(),'first')
 game.train('final');assert.equal(f.flaps,2)
 tickUntil(()=>f.y<=2,18);game.key('ArrowDown',true);run(.1);game.key('ArrowDown',false)
 game.key('KeyS',true);tickUntil(()=>!!f.touchdown,7)
 game.key('Space',true);tickUntil(()=>!!game.report,15)
 assert.equal(game.report.reason,'Посадка на полосу')
 assert(game.report.landing.descent<2.5&&game.report.axis<.5)
 console.log('Training, liftoff station',liftoff.toFixed(0),'touchdown',f.touchdown.z.toFixed(0),'sink',f.touchdown.descent.toFixed(2),'stop',f.z.toFixed(0))
 game.train('wind');assert(!game.report&&f.on&&f.air&&f.wind>0)
 run(2);assert(f.z>102);game.key('ArrowUp',true)
 tickUntil(()=>!!game.report,9)
 assert(!f.on,'missed landing should allow retry')
 game.pause();assert.deepEqual(files,prior,'no writes to campaign in training')
 game.restore(campaign);assert(!game.training&&game.save('auto'),'campaign saves resume')
}
// Test visual guidance even while the actual player is airborne. The render callback
// also lets us assert that visual poses are applied at draw time only.
{
 const {groups,project,unlocked,missionStart}=await import('../dist/missions.js')
 const {goals,side,extra,nature}=await import('../dist/story.js')
 const archived={...initial(),x:10,z:7,day:2,flags:{water:true,food:true,night:true}}
 delete archived.hero
 const priorGame=missionStart(validate(archived))
 assert(!priorGame.fresh&&!priorGame.data.hero&&priorGame.data.flags.night)
 game.restore(priorGame.data,priorGame.fresh)
 assert(!game.opening()&&game.cam.x===10&&game.cam.z===7,'legacy mission resume keeps the player at the cabin')
 assert(missionStart(null).fresh)
 const ids=groups.flat().map(([k])=>k)
 const canonical=[...goals,...Object.values(side).flat(),...extra,...nature].map(([k])=>k)
 assert.equal(groups.length,21)
 assert.deepEqual([...ids].sort(),canonical.sort())
 assert.equal(new Set(ids).size,ids.length)
 assert(unlocked(0,initial())&&!unlocked(19,initial()))
 const sight={x:0,y:1,z:0,yaw:0,pitch:0,fov:66}
 assert.deepEqual(project(sight,[0,1,-5],1.5),{x:50,y:50,distance:5,angle:null})
 assert(project(sight,[-4,1,1],1.5).x<15)
 assert(project(sight,[4,1,1],1.5).x>85)
 game.train('final')
 game.land.splashes.push({born:0,x:0,z:0})
 const flight=game.flight(),plane=game.land.crafts[0]
 const state=()=>JSON.stringify([{...game.snapshot(),date:0},game.cam,flight.f,game.land.splashes,
  game.land.items.map(i=>[i.active,...i.pos.toArray(),i.rot,i.tilt,i.roll,i.asleep])])
 const before=state(),prior=new Map(files)
 let detail
 globalThis.inspectDraw=c=>{detail=[c.x,c.y,c.z,c.yaw,c.pitch,c.fov,...plane.pos.toArray()]}
 for(const id of ids){
  const render=game.scene(id)
  const dest=game.destination(id,game.state,game.cam)
  assert(id==='bow'||dest.slice(0,3).every(Number.isFinite),id)
  for(const seconds of [0,3.3,5.41,5.7]){
   const m=render(seconds,.11,1)
   assert(detail.every(Number.isFinite)&&Number.isFinite(m.x+m.y),id)
   if(seconds===5.41&&id==='takeoff')assert(detail[7]>1,'preview must lift off')
   if(seconds===5.41&&id==='landing')assert(detail[7]<.25,'preview must touch down')
  }
 }
 assert.equal(state(),before,'previews cannot change campaign, aircraft or objects')
 assert.deepEqual(files,prior,'previews made no save writes')
 globalThis.inspectDraw=()=>{throw Error('draw interrupted')}
 assert.throws(()=>game.scene('arrive')(1),/interrupted/)
 delete globalThis.inspectDraw
 assert.equal(state(),before,'even failed previews restore scene transforms')
 console.log(ids.length,'animated objectives, guidance, reads and pose isolation passed')
}
{
 game.restore(initial())
 game.play();run(.06)
 const wood=game.land.items.find(i=>i.type==='log'),ball=game.land.items.find(i=>i.type==='ball')
 for(const [i,obj] of [wood,ball].entries()){
  obj.pos.set(i,1,-32);obj.vel.set(0,-1,0);obj.asleep=false
 }
 run(4)
 for(const obj of [wood,ball]){
  assert(obj.asleep&&obj.pos.y>-.49&&obj.pos.y<-.35,'buoyancy settles on the water')
  assert.equal(obj.pos.z,-32)
 }
 const old=game.snapshot()
 assert(validate(old));game.restore(old);run(1)
 assert.equal(wood.pos.z,-32,'floating wood survives saves')
 const thrown=game.land.items.find(i=>i.type==='rock')
 thrown.pos.set(0,2.2,11);thrown.asleep=false;thrown.vel.set(0,0,0)
 run(.31)
 assert(thrown.pos.y>1.64&&thrown.pos.y<1.78,'ballistic drop near 9.81 m/s²')
 let frame
 const mug=game.land.gestures.cup
 globalThis.inspectDraw=()=>{if(mug.active)frame=mug.pos.toArray()}
 warp(0,-3.25);action();run(.66)
 assert(frame&&frame[1]>.6,'cup rises from the spring during the live action')
 assert(!mug.active&&game.state.flags.water,'gesture is absent from authoritative state')
 delete globalThis.inspectDraw
 console.log('Floating props, gravity and in-world interaction passed')
}


// Entry points use the same simulation, draw calls and controls as the main route.
{
 const {groups}=await import('../dist/missions.js')
 const {goals}=await import('../dist/story.js')
 const prior=new Map(files),kit=game.land.workshop
 const checkTip={water:/Напиться/,food:/Собрать ягоды/,night:/Спать/,rest:/Спать/,battery:/Аккумулятор/,altimeter:/Высотомер/,wingtip:/Законцовка/,fuel0:/Канистра/,fuel1:/Канистра/,fuel2:/Канистра/}
 game.play()
 for(const [id] of groups.flat()){
  game.launch(id,initial(),true);run(.06)
  assert.equal(game.exercise,id)
  assert([cam.x,cam.y,cam.z,cam.pitch,cam.yaw].every(Number.isFinite),id)
  if(checkTip[id])assert.match(tip,checkTip[id],id+' · '+tip)
 }
 const align=()=>{let j=game.work;j.move(j.tx-j.x,j.ty-j.y);assert(j.ready)}
 game.launch('repair',initial())
 assert.equal(game.work.code,'battery')
 let drawn=false
 globalThis.inspectDraw=()=>{drawn=kit.arms.every(a=>a.palm.active&&a.fingers.active&&a.sleeve.active)&&kit.battery.active}
 hold('KeyE',1.4)
 delete globalThis.inspectDraw
 assert(drawn&&kit.arms.every(a=>!a.palm.active)&&!kit.battery.active)
 assert.equal(game.work.progress,0,'cannot install away from socket')
 // A press can start and finish between two slow renders. Never count time spent paused.
 align();game.key('KeyE',true);now+=760;game.key('KeyE',false)
 assert.equal(game.work.index,1)
 game.pause();now+=4500;game.play();run(.08)
 assert.equal(game.work.progress,0)
 game.launch('repair',initial())
 align();game.key('KeyE',true);run(2.3)
 assert.equal(game.work.index,1)
 assert(game.work.locked&&!game.state.flags.repair)
 game.key('KeyE',false)
 performService('repair')
 assert.equal(game.work.kind,'refuel')
 assert(game.state.flags.repair&&game.state.assembly===8)
 const partialPour=()=>{
  hold('KeyE',1);align()
  game.key('KeyE',true);run(.12);assert.equal(game.work.litres,0)
  run(.91);assert(game.work.flow>0)
  game.key('KeyE',false);run(.1)
  const n=game.work.litres
  assert(n>0&&n<12&&!game.state.flags.refuel&&game.work.flow===0)
  run(.7);assert.equal(game.work.litres,n)
  return n
 }
 partialPour();performService('refuel')
 assert(game.state.flags.refuel&&game.state.fuelAdded===36&&!game.state.flags.capOpen)
 assert.equal(game.work.kind,'start')
 assert(game.work.runway)
 performService('start')
 const fly=game.flight(),f=fly.f
 assert(f.on&&game.view()==='first'&&game.training==='roll'&&Math.abs(f.z-14)<1)
 game.key('KeyW',true)
 for(let i=0;i<1500&&fly.height()<16;i++){
  game.key('ArrowDown',f.ias>25&&f.tilt<.16)
  cb(now+=1000/60)
 }
 game.key('ArrowDown',false);game.key('KeyW',false)
 assert(f.air&&fly.height()>=16,'manual takeoff from the workshop')
 game.launch('refuel',initial(),true)
 for(let i=0;i<5;i++){if(game.work.align)align();hold('KeyE',3.8)}
 assert(game.work.done);action('KeyT')
 assert(!game.work.runway);performService('start')
 assert(game.training==='taxi'&&f.on&&Math.abs(f.x-158)<3)
 assert(!game.save())
 const data=initial()
 data.hero='f';data.items.shelter=[0,.02,13,0,1]
 for(const [key] of goals.slice(0,goals.findIndex(g=>g[0]==='refuel')))data.flags[key]=true
 game.launch('refuel',data,true);assert.equal(game.exercise,'refuel')
 assert.deepEqual(files,prior,'no campaign writes from practice, even with eligible progress')
 game.launch('refuel',data);assert(!game.exercise)
 const litres=partialPour()
 action('KeyF')
 assert(get().flags.capOpen&&!get().flags.refuel&&get().fuelAdded===litres)
 game.launch('refuel',get())
 assert.equal(game.work.code,'pour')
 assert.equal(game.work.litres,litres)
 performService('refuel')
 assert(get().flags.refuel&&!game.work&&!game.exercise)
 console.log('Interactive mission entries, hand poses, interrupted refuelling, engine start, taxi and takeoff passed')
}

console.log('All routes, physics and persistence passed')
