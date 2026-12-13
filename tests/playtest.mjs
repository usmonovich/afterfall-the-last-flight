import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const code=readFileSync('dist/game.js','utf8').replace("import {renderer} from './render.js'",'const renderer=()=>({draw(){},update(){},cpu:true,stats:()=>[1,1,0,0]})').replace("const tex=await textures(load)","const tex={}").replaceAll("from './","from '"+pathToFileURL(process.cwd()+'/dist/'))
let cb,now=0,tip='',notice=''
globalThis.requestAnimationFrame=f=>{cb=f;return 1}
globalThis.cancelAnimationFrame=()=>{}
globalThis.document={getElementById(){}}
const {create}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
const game=await create({sensitivity:1,bob:true},()=>{},{tip:t=>tip=t,notice:t=>notice=t,hud(){},guide(){},read(title){console.log(title)},chapter(v){console.log(v)},blink(){},dead(){}},{effect(){},mix(){}})
game.play()
now=performance.now()
let run=(sec=.05)=>{let t=now;while(now<t+sec*1000)cb(now+=1000/60)}
let hold=(key,sec)=>{game.key(key,true);run(sec);game.key(key,false);run(.55)}
let cam=game.cam
function aim(target){let dx=target.x-cam.x,dz=target.z-cam.z;cam.yaw=Math.atan2(dx,-dz);cam.pitch=Math.atan2(target.y-cam.y,Math.hypot(dx,dz));run(.12)}
function move(x,z){let d=Math.hypot(x-cam.x,z-cam.z);cam.yaw=Math.atan2(x-cam.x,cam.z-z);hold('KeyW',d/3.15);console.log('destination',x,z,'reached',cam.x.toFixed(2),cam.z.toFixed(2),'height',cam.y.toFixed(2))}
run()
import {initial,get,put,latest,validate} from '../dist/saves.js'
import {chapter,mission} from '../dist/story.js'
const files=new Map()
globalThis.localStorage={setItem:(k,v)=>files.set(k,v),getItem:k=>files.get(k)}
const warp=(x,z,ground=0)=>{game.restore({...game.snapshot(),x,z,ground});run(.22)}
const action=(key='KeyE')=>{game.key(key,true);game.key(key,false);run(.15)}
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
move(161,72);move(201,72);assert.equal(mission(game.state),16)
move(161,72);move(156,80);move(155.6,89.4);assert.match(tip,/кресло/,tip);action();assert(game.state.flags.seat&&game.seated());run(1);assert(Math.abs(cam.x-157.69)<.01&&cam.y<2)
action();assert(!game.seated())
move(155.6,84);move(161,84);move(163.3,88.6);assert.match(tip,/детали/,tip);action();assert.match(notice,/законцовка/);assert(!game.state.flags.repair)
warp(196,40);move(196.6,31.9);aim(part('Законцовка крыла').pos);assert.match(tip,/Законцовка/,tip);action();assert(game.state.flags.wingtip)
warp(161,84);move(163.3,88.6);action();assert(game.state.flags.repair&&part('Законцовка «Авроры»').active)
assert.equal(mission(game.state),-1)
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
assert(game.save('1'));game.restore(get('1'));assert(game.land.shelter.active&&part('Законцовка «Авроры»').active&&!part('Аккумулятор').active)
assert(!validate({x:5}));assert(put('auto',game.snapshot()));assert(put('bak1',game.snapshot()));files.set('afterfall.the-last-flight.auto','{');assert(latest())
console.log('All routes, physics and persistence passed')
