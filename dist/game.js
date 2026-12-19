import {checklist} from './checklist.js'
import {firstPerson} from './first-person.js'
import {exerciseData,rehearsal} from './missions.js'
import {onFoot} from './entry.js'
import {visions} from './visions.js'
import {initial,put} from './saves.js'
import {chapter,names,pages,sidePages} from './story.js'
import * as T from './three.js'
import {textures,world,terrain,shore,paths,cabins,clamp,sin,cos,hyp,max,min,abs,TAU} from './land.js'
import {renderer} from './render.js'
import {fauna,WATER} from './fauna.js'
import {wild,huntable} from './wild.js'
import {species,flora} from './story.js'
import {flight,onRunway,RUNWAY} from './flight.js'
import {MAIN,onMainRunway,survivors} from './mainland.js'
export async function create(opts,load,ui,audio){
 const tex=await textures(load);await new Promise(r=>setTimeout(r,1))
 const land=world(tex,load),{solid,items,places}=land
 await new Promise(r=>setTimeout(r,10))
 land.splashes=[]
 const engine=renderer(land,document.getElementById('world'),opts)
 load(90);await engine.ready
 load(94)
 const sea=fauna(land),zoo=wild(land)
 land.zoo=zoo.list
 let keys={},stick={x:0,y:0},active=false,t=0,pace=0,vy=0,floor=0,height=0,held=null,focus=null,grounded=true,speedX=0,speedZ=0,zoom=false,lastSound=-1,frame,then=performance.now(),lastSave=0,guide=0,nearLake=false,diving=false,air=1,breath=0,splashed=false,stance={crouch:false,run:false},fishing=null,lastLook=0,standing=null,riding=false,bikeV=0,spin=0,bumped=0,view=opts.view==='third'?'third':'first',lastTurn=0,turnRate=0,back=3.1
 const V=(...args)=>new T.Vector3(...args),dir=V(),eye=V(),diff=V(),right=V(),up=V()
 const grid=new Map(),cell=(x,z)=>Math.floor(x/8)*4096+Math.floor(z/8)
 for(let b of solid)for(let x=Math.floor(b.x0/8)-1;x<=Math.floor(b.x1/8)+1;x++)for(let z=Math.floor(b.z0/8)-1;z<=Math.floor(b.z1/8)+1;z++){
  const k=x*4096+z
  if(!grid.has(k))grid.set(k,[])
  grid.get(k).push(b)
 }
 const local=(x,z)=>grid.get(cell(x,z))||[]
 // Scanned rocks are walked on as flattened domes that match the mesh: low edges can be stepped
 // on, anything taller needs a jump, and the top is a real place to stand.
 const domeGrid=new Map()
 for(const d of land.domes||[]){const r=max(d.a,d.b);for(let x=Math.floor((d.x-r)/8);x<=Math.floor((d.x+r)/8);x++)for(let z=Math.floor((d.z-r)/8);z<=Math.floor((d.z+r)/8);z++){const k=x*4096+z;if(!domeGrid.has(k))domeGrid.set(k,[]);domeGrid.get(k).push(d)}}
 const domesAt=(x,z)=>domeGrid.get(cell(x,z))||[]
 // The bike: placed on the ground by its two axles, pitched to the slope, wheels spinning as it rolls.
 const {bike}=land,bikeAt={x:bike.home[0],z:bike.home[1],yaw:bike.home[2]}
 const groundAt=(x,z)=>{let g=terrain(x,z);for(const d of domesAt(x,z))g=max(g,surf(d,x,z));return g}
 function placeBike(){
  const {x,z,yaw}=bikeAt,S=sin(yaw),C=cos(yaw),r=-yaw,R=bike.R
  const gf=groundAt(x+S*.56,z-C*.56),gb=groundAt(x-S*.56,z+C*.56),tilt=Math.atan2(gf-gb,1.12),y=(gf+gb)/2
  Object.assign(bike.frame,{rot:r,tilt,roll:0,active:true});bike.frame.pos.set(x,y,z)
  for(const [w,off] of bike.wheels){
   const yy=R*cos(tilt)-off*sin(tilt),zz=R*sin(tilt)+off*cos(tilt)
   Object.assign(w,{rot:r,tilt:tilt+spin,roll:0,active:true});w.pos.set(x+zz*sin(r),y+yy,z+zz*cos(r))
  }
 }
 function surf(d,x,z){const dx=x-d.x,dz=z-d.z,u=(dx*d.c-dz*d.s)/d.a,v=(dx*d.s+dz*d.c)/d.b,q=u*u+v*v;return q<1?d.lo+(d.top-d.lo)*Math.sqrt(1-q*q):-99}
 const canSee=(x,y,z)=>{
  const dx=x-cam.x,dy=y-cam.y,dz=z-cam.z
  for(const b of local(cam.x,cam.z)){
   if(b.hi<min(y,cam.y)||b.lo>max(y,cam.y))continue
   const x1=(b.x0-cam.x)/(dx||1e-10),x2=(b.x1-cam.x)/(dx||1e-10),z1=(b.z0-cam.z)/(dz||1e-10),z2=(b.z1-cam.z)/(dz||1e-10),y1=(b.lo-cam.y)/(dy||1e-10),y2=(b.hi-cam.y)/(dy||1e-10)
   if(max(.002,min(x1,x2),min(z1,z2),min(y1,y2))<min(.96,max(x1,x2),max(z1,z2),max(y1,y2)))return false
  }
  return true
 }
 let state=initial(),reach=.74,roll=0,opening=0,failed=false,lastWarn=-99,frames=0,fps=0,lastFrame=0
 const cam={x:0,y:1.64,z:4,pitch:-.09,yaw:0,fov:68,fire:false,lamp:false,hour:7.5,clear:canSee}
 cam.flags=state.flags
 cam.spin=cam.motor=0
 let motorTime=0
 const runway=[45,76,108]
 const {shelter}=land
 const targets=[
 ['water','Напиться из родника',0,-4,2.6],['food','Собрать ягоды',-4.3,-4,2.56],
 ['fire','Развести огонь',-6,-2,2.57],['van','Обыскать фургон',2.85,36.52,2.65],
 ['aurora','Осмотреть «Аврору»',158,85.83,2.88],
 ['seat','Сесть в кресло «Авроры»',156.5,89.4,1.45],['repair','Установить детали',163.3,89.4,1.9],
 ...runway.map((z,i)=>['clear'+i,'Убрать завал',201,z,3.48]),
 ['refuel','Залить бензин в бак',152.5,89.4,1.9],['pack','Уложить припасы в багажник',158,95.2,1.6],
 ['tracks','Осмотреть следы',.6,-.6,1.8],['mend','Заделать щели ветками',-19.4,33,1.8],
 ['sign:claw','Осмотреть сухой ствол',-12,20,1.9],['sign:feathers','Осмотреть перья',-8.5,47,1.7],['sign:paws','Осмотреть отпечатки в грязи',-13.5,33.3,1.7],
 ['larder','Ящик для припасов',-17.35,35.6,1.45],
 ['windsock','Поднять ветроуказатель',181,20,2.2],['workshop','Навести порядок в мастерской',164.5,81.6,2.3],['forecast','Посмотреть на барометр',7.75,8,1.35],['corridor','Изучить карту коридора',170.7,88.2,1.6]
 ]
 const parts=[['battery','аккумулятор'],['altimeter','высотомер'],['wingtip','законцовка крыла']]
 const partOf={'Аккумулятор':'battery','Высотомер':'altimeter','Законцовка крыла':'wingtip','Удочка':'rod'}
 for(const it of items){if(partOf[it.name])it.part=partOf[it.name];if(it.name==='Законцовка «Авроры»')it.fixture='repair';if(it.name==='Ветроуказатель')it.fixture='windsock';if(it.name==='Сложенный ветроуказатель')it.fixture='!windsock';if(it.name==='Хлам в мастерской')it.fixture='!workshop';if(it.name==='Инструменты на стене')it.fixture='workshop';if(it.name==='Карта коридора')it.fixture='!unpinned';if(it.name==='Ветроуказатель «Маяка»')it.fixture='!unpinned';if(it.name==='Поплавок'){it.creature=it.gear=true;it.active=false}}
 const bobber=items.find(it=>it.gear)
 items.filter(it=>it.type==='can').forEach((it,i)=>it.part='fuel'+i)
 // Bow and arrows: eight arrow models reused for the quiver, the nocked arrow and arrows in flight
 // or stuck in the ground; one bow model drawn in front of the camera in the first-person view.
 const quiver=items.filter(it=>it.type==='arrow'),bowView=items.find(it=>it.type==='bow')
 for(const it of [...quiver,bowView]){it.creature=it.gear=true;it.active=false}
 let bowOut=false,drawing=false,draw=0,lastPull=0
 // The restored «Аврора»: one movable aircraft with its propeller and the refitted wing tip.
 const aurora=land.crafts[0],tip=items.find(it=>it.fixture==='repair'),sock=items.find(it=>it.fixture==='windsock')
 tip.offset=[tip.root.x-aurora.root.x,tip.root.y-aurora.root.y,tip.root.z-aurora.root.z];aurora.riders=[tip]
 const fly=flight(aurora,{ground:(x,z)=>groundAt(x,z),local,water:WATER,boxes:aurora.boxes})
 const look={yaw:0,pitch:0},seatAt=[-.31,1.98,-.35],at=V()
 // Survivors standing round the fire of the mainland camp, facing it.
 const crowd=survivors.map(p=>({key:p.key,show:true,x:p.x,y:terrain(p.x,p.z),z:p.z,yaw:Math.atan2(MAIN.camp.x-p.x,-(MAIN.camp.z-p.z)),speed:0,ground:true,swim:0,under:0,ride:0,pedal:0,crouch:0,aim:0,bow:0,pitch:0,turn:0,run:0}))
 let edgeNote=-99,landed=false,training='',report=null,ending=-1
 const allClear=()=>runway.every((z,i)=>state.flags['clear'+i])
 // Episode 05: three signs of a lynx. Episode 06: a larder chest on the porch of «Склад».
 const signs=['claw','feathers','paws'],signTitles={claw:'Сухой ствол',feathers:'Перья в лесу',paws:'Отпечатки в грязи'}
 const portions=n=>n%10===1&&n%100!==11?'порция':[2,3,4].includes(n%10)&&![12,13,14].includes(n%100)?'порции':'порций'
 let swing=0
 const fixed=it=>it.fixture[0]==='!'?!state.flags[it.fixture.slice(1)]:!!state.flags[it.fixture]
 function larder(){
  const st=state.stock&&typeof state.stock==='object'?state.stock:{}
  for(const k of ['berries','fish','meat'])st[k]=Number.isFinite(st[k])?clamp(Math.floor(st[k]),0,999):0
  return state.stock=st
 }
 let seated=false
 const cockpit=()=>pages.seat+'<br><br>'+parts.map(([f,n])=>n[0].toUpperCase()+n.slice(1)+': '+(state.flags.repair?'установлен':state.flags[f]?'в рюкзаке':'нет')).join('<br>').replace('Законцовка крыла: установлен','Законцовка крыла: установлена').replace('Законцовка крыла: нет','Законцовка крыла: не найдена')
 for(const [x,z,d] of cabins)for(let j of [-1,1])targets.push(['bed','Спать до рассвета',x-1.41*d,z+j*2.55,2.05])
 const books=['meteo','warehouse','archive','guide','form','flight']
 items.filter(it=>it.type==='book').forEach((it,i)=>{it.record=books[i]})
 items.filter(it=>it.type==='letter').forEach((it,i)=>{it.record='letter'+i})
 for(const it of items)if(it.type==='case')it.record='sunken';else if(it.type==='note')it.record='passenger';else if(it.type==='logbook')it.record='cargo';else if(it.type==='manual')it.record='theory'
 for(const it of items)if(it.type==='plant')it.study=flora.find(f=>f[1]===it.name)[0]
 // A diary page of the main story, or of a side episode.
 const page=code=>pages[code]??sidePages[code]
 let work=null,exercise='',workAt=0
 const controls={pitch:0,bank:0,steer:0}
 const renderFirst=firstPerson(land.workshop,engine.draw)
 const director=visions(land,zoo,crowd,engine,()=>t),{showAction}=director
 const id=it=>it===shelter?'shelter':it.type+'@'+it.root.toArray().map(n=>n.toFixed(2)).join(',')
 function snapshot(){
  const {yaw,pitch,fire,lamp,hour}=cam,x=seated?156.3:cam.x,z=seated?89.4:cam.z
  let records={}
  for(let it of items){
   if(it.creature||it.craft||it===shelter&&!it.active||it.active&&it.pos.equals(it.root))continue
   records[id(it)]=[...it.pos.toArray(),it.rot,+it.active]
  }
  const arrows=min(8,(state.arrows||0)+quiver.filter(a=>a.flying||a.stuck).length)
  return {...state,arrows,x,z,yaw,pitch,fire,lamp,hour,ground:seated?0:floor,items:records,bike:[bikeAt.x,bikeAt.z,bikeAt.yaw],date:Date.now()}
 }
 function save(slot='auto'){
  if(training||exercise||failed||opening)return false
  const result=put(slot,snapshot())
  if(!result&&t-lastWarn>25){lastWarn=t;ui.notice('Не удалось записать сохранение. Экспортируй игру через меню.')}
  lastSave=t;return result
 }
 function restore(data=initial(),intro=false){
  if(work)ui.station?.(null,'')
  work=null;exercise=''
  director.resetAction();land.splashes=[]
  training='';report=null;ending=-1;view=opts.view==='third'?'third':'first'
  Object.assign(cam,{flying:false,dials:null,coast:0,storm:0,flash:0,under:false,air:1,roll:0,fov:68})
  state=structuredClone(data)
  cam.flags=state.flags;cam.revision=(cam.revision||0)+1
  motorTime=cam.spin=cam.motor=0
  const {x,z,yaw,pitch,ground,hour,fire,lamp}=state
  Object.assign(cam,{x,z,y:ground+1.64,yaw,pitch,hour,fire,lamp})
  bowOut=drawing=false;draw=0
  held=focus=null;seated=false;riding=false;bikeV=0;diving=false;air=1;fishing=null;vy=speedX=speedZ=roll=0;grounded=true;floor=height=ground;failed=false;opening=intro?6.5:0
  for(let it of items){
   it.pos.copy(it.root);it.rot=it.tilt=it.roll=0;it.asleep=true;it.vel.set(0,0,0);it.active=it!==shelter
   const a=it.craft?null:state.items[id(it)]
   if(a){it.pos.fromArray(a);it.active=!!a[4];it.rot=a[3];if(it!==shelter&&it.active)it.asleep=false}
   if(it.fixture){it.pos.copy(it.root);it.active=fixed(it);it.asleep=true}
   if(it.gear||it.creature)it.active=false
   it.flying=it.stuck=false;it.wet=false
  }
  const b=state.bike;if(Array.isArray(b)&&b.length===3&&b.every(Number.isFinite))[bikeAt.x,bikeAt.z,bikeAt.yaw]=b;else [bikeAt.x,bikeAt.z,bikeAt.yaw]=bike.home
  placeBike();fly.park();landed=false
  if(state.flags.arrive&&cam.x>MAIN.west){Object.assign(fly.f,{x:2703,z:MAIN.runway.z,y:MAIN.runway.y,rot:-Math.PI/2});fly.pose(0)}
  move(0);inspect();lastSave=t
 }
 function mark(flag,note){
  if(state.flags[flag])return
  const was=chapter(state)
  state.flags[flag]=true;cam.revision=(cam.revision||0)+1
  if(note&&!training)ui.notice(note)
  if(!training&&!exercise&&was!==chapter(state)){
   audio.effect('card',.65)
   ui.chapter(['Пробуждение',names[1],names[2],'Аэродромы',names[13],names[16],names[19]][chapter(state)])
  }
 }
 function sleep(){
  if(!state.flags.water||!state.flags.food){ui.notice('Сначала найди воду и еду. Подсказки в дневнике · J');return}
  if(state.storm>=0){mark('cover');state.storm=STORM.end}
  cam.hour=6.62;state.day++;state.stamina=100;state.water=max(8,state.water-18);state.food=max(7,state.food-16)
  state.health=min(100,state.health+24);mark('night');ui.notice('Рассвет · День '+state.day);save()
 }
 // Thunderstorms (episode 07). From the second day a storm can roll in from the west in the
 // afternoon: the sky closes, rain and gusts for a few minutes, lightning, then it clears to the
 // east. Outdoors the player gets soaked and slowly loses health (never below 10), and the rain
 // puts the campfire out. Any roof keeps you dry: a cabin, the lean-to, a hangar or the cockpit.
 // state.storm is the time into the current storm, kept in the save; stormDay is when the last ended.
 const STORM={build:45,peak:150,end:240},smoothstep=(a,b,x)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u)}
 let bolt=0,flashAt=-9,thunderAt=0,dryT=0,wetWarn=0
 const covered=()=>seated||cabins.some(([a,b])=>abs(cam.x-a)<2.9&&abs(cam.z-b)<2.9&&cam.y>.6&&cam.y<3.7)||
  shelter.active&&hyp(cam.x-shelter.pos.x,cam.z-shelter.pos.z)<1.8||
  cam.x>-60&&cam.x<76&&cam.z>98&&cam.z<254||cam.x>145&&cam.x<171&&cam.z>79&&cam.z<101
 // The last flight crosses a squall line over the sea, and the final to «Маяк» is flown in light
 // rain with a gusty north wind that drifts the Aurora south of the centre line (+z).
 const crosswind=()=>state.flags.depart&&!state.flags.arrive&&fly.f.on&&fly.f.air&&fly.f.x>MAIN.west
 const gust=()=>1+.6*sin(t*.7)+.3*sin(t*1.9+1)
 function seaWeather(){
  if(ending>=0){
   const level=smoothstep(4,10,ending)*(1-smoothstep(17,23,ending))
   cam.storm=level;cam.indoor=false
   if(level>.5&&t>bolt){bolt=t+2.5+Math.random()*4;flashAt=t;thunderAt=t+.4+Math.random()*1.5}
   const e=t-flashAt
   cam.flash=e<0?0:(e<.07?1:e<.15?.2:e<.22?.75:e<1?.6*Math.exp(-(e-.22)*7):0)*level
   if(thunderAt&&t>thunderAt){thunderAt=0;audio.effect('thunder',.5+.5*level)}
   return true
  }
  if(crosswind()){cam.storm=.3;cam.flash=0;cam.indoor=false;return true}
  return false
 }
 function weather(dt){
  const s=state
  if(seaWeather())return
  if(sock.active){swing+=dt;sock.rot=.22*sin(swing*.6)+.07*sin(swing*1.9)+(cam.storm||0)*.4*sin(swing*3.1)}
  if(!(s.storm>=0)){
   cam.storm=cam.flash=0;cam.indoor=false
   const due=s.flags.storm?s.day>=(s.stormDay||0)+3:s.day>=2
   if(due&&cam.hour>=12.5&&cam.hour<16.5&&!seated&&!opts.calm){s.storm=0;bolt=t+STORM.build*.7;ui.notice('С запада идёт гроза. Найди крышу: домик, укрытие или ангар',4200)}
   return
  }
  s.storm+=dt
  const k=s.storm,level=k<STORM.build?smoothstep(0,STORM.build,k):k<STORM.build+STORM.peak?1:1-smoothstep(STORM.build+STORM.peak,STORM.end,k)
  const under=covered()
  cam.storm=level;cam.indoor=under
  if(k>STORM.build*.7&&k<STORM.end-20&&t>bolt){bolt=t+4+Math.random()*10;flashAt=t;thunderAt=t+.5+Math.random()*2.5}
  const e=t-flashAt
  cam.flash=e<0?0:(e<.07?1:e<.15?.2:e<.22?.75:e<1?.6*Math.exp(-(e-.22)*7):0)*level
  if(thunderAt&&t>thunderAt){thunderAt=0;audio.effect('thunder',.55+.45*level)}
  if(level>.6){
   if(cam.fire){cam.fire=false;ui.notice('Дождь залил костёр')}
   if(under){
    dryT+=dt
    if(dryT>12&&!s.flags.cover){mark('cover','Ты под крышей. Буря бушует снаружи');save();ui.read('Первая буря',sidePages.cover)}
   }else{
    dryT=0
    if(s.health>10)s.health=max(10,s.health-dt*.12)
    if(t>wetWarn){wetWarn=t+30;ui.notice('Ты промок до нитки. Найди крышу: домик, укрытие или ангар',3200)}
   }
  }
  if(k>=STORM.end){
   s.storm=-1;s.stormDay=s.day;cam.storm=cam.flash=0
   if(!s.flags.storm){mark('storm');save();ui.read('Первая буря',sidePages.storm)}
   else ui.notice('Гроза ушла на восток')
  }
 }
 // Wet clothes and cold (episode 07). Rain and a swim soak the clothes; a roof, the sun and above
 // all a campfire dry them. Soaked through, the body is cold: stamina recovers slowly, and at night
 // or in a storm it drains. state.wet is 0..100 and is kept in the save.
 let soaked=0,coldWarn=0
 function warmth(dt){
  const s=state,lvl=cam.storm||0,fire=cam.fire&&hyp(cam.x+6,cam.z+2)<4.2,under=covered()
  let w=clamp(s.wet||0,0,100)
  if(cam.y<WATER+.25)w=100
  else if(lvl>.3&&!under)w=min(100,w+dt*16*lvl)
  else w=max(0,w-dt*(fire?7:under?.9:cam.hour>8&&cam.hour<18&&!lvl?.7:.3))
  if(w>=40)soaked=1
  if(fire&&soaked&&w<=0){soaked=0;mark('warm','Одежда высохла у костра. Тепло вернулось');if(s.flags.storm&&s.flags.cover)save()}
  s.wet=w;cam.wet=w
  if(w>50&&!fire&&cam.y>=WATER+.25){
   const cold=lvl>.3||cam.hour<6||cam.hour>21
   s.stamina=clamp(s.stamina-dt*(cold?11:6),0,100)
   if(t>coldWarn&&!lvl){coldWarn=t+60;ui.notice('Мокрая одежда холодит. Обсохни у костра',3000)}
  }
 }
 function build(){
  if(opening)return
  if(shelter.active)return ui.notice('Укрытие уже стоит. Его положение отмечено на карте.')
  if(state.wood<3)return ui.notice('Собери три ветки клавишей F · '+state.wood+' / 3')
  let x=cam.x+sin(cam.yaw)*2.9,z=cam.z-cos(cam.yaw)*2.9
  if(z<shore(x)+4||abs(terrain(x,z))>.02||z>87||height>.1||hyp(x,z+4)<3||local(x,z).some(b=>x>b.x0-1.84&&x<b.x1+1.84&&z>b.z0-1.84&&z<b.z1+1.84)){
   ui.notice('Нужна ровная свободная поляна. Попробуй на тропе к югу от камня.');return
  }
  state.wood-=3;shelter.active=true;shelter.pos.set(x,.02,z);shelter.rot=-cam.yaw
  showAction('shelter',null,1.35);mark('shelter','Укрытие готово. Внутри можно переночевать.');audio.effect('wood',.81);save()
 }
 function eat(){
  if(!state.berries)return ui.notice('В рюкзаке нет еды')
  state.berries--;state.food=min(100,state.food+28);ui.notice('Съедена порция ягод');save()
 }
 function turn(dx,dy){
  if(work)return
  const scale=.0023*opts.sensitivity*(zoom?.54:1)
  if(seated&&fly.f.on){look.yaw=clamp(look.yaw+dx*scale,-1.7,1.7);look.pitch=clamp(look.pitch-dy*scale,-.9,.6);return}
  cam.yaw+=dx*scale;cam.pitch=clamp(cam.pitch-dy*scale,-1.536,1.536)
 }
 function orient(){
  const S=sin(cam.yaw),C=cos(cam.yaw)
  eye.set(cam.x,cam.y,cam.z);dir.set(S*cos(cam.pitch),sin(cam.pitch),-C*cos(cam.pitch));right.set(C,0,S);up.crossVectors(right,dir)
 }
 function move(dt){
  if(seated&&fly.f.on){pilot(dt);return}
  cam.roll=0
  if(seated){
   cam.fov+=((zoom?38:68)-cam.fov)*min(1,dt*10)
   turn(670*dt*(!!keys.ArrowRight-!!keys.ArrowLeft),540*dt*(!!keys.ArrowDown-!!keys.ArrowUp))
   cam.pitch=clamp(cam.pitch,-1.27,.65);cam.yaw=clamp(cam.yaw,-1.82,1.82)
   speedX=speedZ=vy=0;cam.x=157.69;cam.z=89.65;height=floor=0;grounded=true
   cam.y=1.98+cam.motor*.004*sin(t*39);orient();return
  }
  let f=(+!!keys.KeyW-!!keys.KeyS)-stick.y,s=(+!!keys.KeyD-!!keys.KeyA)+stick.x
  turn(670*dt*(!!keys.ArrowRight-!!keys.ArrowLeft),540*dt*(!!keys.ArrowDown-!!keys.ArrowUp))
  const crouch=keys.ControlLeft||keys.ControlRight||keys.KeyX
  // In the sea: wading, swimming at the surface, or diving and walking on the sea floor.
  const wet=height<WATER-.35,deep=terrain(cam.x,cam.z)<WATER-1.45,swimming=wet&&deep&&(!grounded||diving)
  let run=keys.ShiftLeft||keys.ShiftRight||hyp(stick.x,stick.y)>.95
  run=run&&state.stamina>4&&!crouch
  stance.crouch=!!crouch;stance.run=!!run&&hyp(f,s)>.2
  let rate=(swimming?(run?3.7:2.3):wet?(run?3.3:2.2):crouch?1.45:run?8.4:3.15)/max(1,hyp(f,s)),k=1-Math.exp(-dt*14)
  state.stamina=clamp(state.stamina+dt*(run&&(f||s)?-6.5:swimming?1:10),0,100)
  const S=sin(cam.yaw),C=cos(cam.yaw),under=cam.y<WATER-.05
  const lean=swimming&&under?cos(cam.pitch):1
  if(!riding){speedX+=((C*s+S*f*lean)*rate-speedX)*k;speedZ+=((S*s-C*f*lean)*rate-speedZ)*k}
  if(riding){
   // W pedals, S brakes then rolls back slowly, A/D and the mouse steer, Shift pedals hard.
   const grade=(terrain(cam.x+S*.6,cam.z-C*.6)-terrain(cam.x-S*.6,cam.z+C*.6))/1.2
   const push=f>0?(run?5.2:3.4)*f:f<0?(bikeV>.2?9*f:1.4*f):0
   bikeV+=(push-bikeV*.16-Math.sign(bikeV)*.35-9.8*grade*.55)*dt
   if(abs(bikeV)<.05&&!f)bikeV=0
   bikeV=clamp(bikeV,-2,run?12:8.6)
   cam.yaw+=s*dt*(1.7-min(.9,abs(bikeV)*.07))*(bikeV<-.1?-1:1)
   speedX=sin(cam.yaw)*bikeV;speedZ=-cos(cam.yaw)*bikeV
   if(run&&f>0)state.stamina=clamp(state.stamina-dt*4.5,0,100)
   stance.run=abs(bikeV)>4
  }
  const speed=hyp(speedX,speedZ),h=height
  function allowed(x,z){
   if(x>MAIN.west?x<2380||x>3260||z>420||z<-220:x< -112||x>245||z>329||z<-125)return false
   if(abs(x-201)<2.18&&runway.some((p,i)=>abs(z-p)<1.29&&!state.flags['clear'+i]&&
    (abs(cam.x-201)>=2.18||abs(cam.z-p)>=1.29)))return false
   for(const d of domesAt(x,z)){
    const top=surf(d,x,z),rise=top-h;if(rise<=.005||surf(d,cam.x,cam.z)>h+.05)continue
    // Walk up a gentle part, step onto a low edge, or pull up onto a top just reached in a jump.
    const run=hyp(x-cam.x,z-cam.z)
    if(rise<=.3&&(run>1e-4&&rise/run<=1||(grounded?top-terrain(x,z)<=.36:true)))continue
    return false
   }
   for(let b of local(x,z)){
    if(b.rock)continue
    if(b.hi<=h+.018||b.lo>h+1.67||b.step&&b.hi-h<.24)continue
    if(x>b.x0-.235&&x<b.x1+.235&&z>b.z0-.235&&z<b.z1+.235)return false
   }
   return true
  }
  let x=cam.x+speedX*dt,z=cam.z+speedZ*dt
  if(riding&&terrain(x,z)<WATER-.3){x=cam.x;z=cam.z;if(abs(bikeV)>.5)ui.notice('Дальше вода. Слезь с велосипеда · E');bikeV=0}
  const ox=cam.x,oz=cam.z
  if(allowed(x,cam.z))cam.x=x
  if(allowed(cam.x,z))cam.z=z
  if(riding&&abs(bikeV)>1&&hyp(cam.x-ox,cam.z-oz)<abs(bikeV)*dt*.5){if(t-bumped>.6){audio.effect('bump',min(1,abs(bikeV)*.12));bumped=t}bikeV*=.25}
  x=cam.x;z=cam.z;floor=terrain(x,z)
  standing=null
  for(const d of domesAt(x,z)){const top=surf(d,x,z);if(top<=height+(grounded||vy<1?.32:.06)&&top>floor){floor=top;standing=d}}
  for(const b of local(cam.x,cam.z)){
   if(b.rock)continue
   if(x>b.x0-.22&&x<b.x1+.22&&z>b.z0-.22&&z<b.z1+.22){
    if(b.hi<=height+(b.step?.24:.024))floor=max(floor,b.hi)
    if(b.lo>height+1.63&&b.lo<height+1.71&&vy>0)vy=0
   }
  }
  if(!nearLake&&z<-118){ui.notice('Дальше открытый океан');nearLake=true}
  if(z>-110)nearLake=false
  if(wet&&deep){
   // Space swims up, C or Ctrl dives, looking down while swimming forward dives too.
   if(crouch||under&&f>0&&cam.pitch<-.3)diving=true
   if(keys.Space&&cam.y>WATER-.25||!under&&!crouch&&f>=0&&cam.pitch>-.3)diving=false
   const rest=WATER+.14-1.64
   let target=keys.Space?2.6:crouch?-2.4:under&&f?f*sin(cam.pitch)*rate:diving?-.5:clamp((rest-height)*5,-1.5,1.5)
   if(!diving&&!keys.Space&&height<rest-.05)target=max(target,1.8)
   vy+=(target-vy)*(1-Math.exp(-dt*4))
   height+=vy*dt
   const top=rest+(keys.Space?.3:.05)+max(0,floor-rest)
   if(height>top){height=top;vy=min(vy,0)}
  }else{
   if(wet)vy=max(vy,-4)
   vy-=15.3*dt;height+=vy*dt
   if(grounded&&vy<0&&!wet&&height>floor&&height-floor<.35)height=floor
  }
  if(height<=floor){
   if(vy<-3.6)audio.effect('step',.7)
   height=floor;vy=0;grounded=true
  }else grounded=false
  if(grounded)pace+=speed*dt*2.38
  if(speed>.6&&grounded&&!riding&&pace-lastSound>Math.PI){
   lastSound=pace;audio.effect(floor>.06?'wood':floor<-.31?'splash':'step',.4+speed*.086)
  }
  const bob=wet&&deep&&!diving&&height>WATER-1.8?sin(t*1.7)*.04:0
  cam.y+=(height+(riding?1.7:crouch&&!wet?1.02:1.64)+bob-cam.y)*(1-Math.exp(-dt*27))
  if(riding){spin-=bikeV*dt/bike.R;bikeAt.x=cam.x+.3*sin(cam.yaw);bikeAt.z=cam.z-.3*cos(cam.yaw);bikeAt.yaw=cam.yaw;placeBike();if(abs(bikeV)>.8&&pace-lastSound>Math.PI*.5){lastSound=pace;audio.effect('tick',.4)}}
  if(wet&&!splashed){splashed=true;audio.effect('splash',.5+min(.5,abs(vy)*.1))}
  if(height>WATER-.15)splashed=false
  cam.under=cam.y<WATER-.02;cam.air=air
  if(opts.bob&&grounded&&!wet&&!riding)cam.y+=sin(pace*2)*min(1,speed*.26)*.038*(1-Math.exp(-dt*28))
  const baseFov=typeof innerWidth==='number'&&innerWidth<innerHeight*.85?84:68
  cam.fov+=((zoom?baseFov*.5:baseFov+(speed>4?4:0))-cam.fov)*min(1,dt*10)
  orient()
 }
 function jump(){if(seated||height<WATER-.35)return;if(grounded&&state.stamina>9){state.stamina-=9;vy=5.6;grounded=false;audio.effect('step',.28)}}
 function release(toss){
  if(!held)return
  let it=held;held=null;it.skips=0;it.hunted=false;it.wet=false
  const strength={log:8.4,mug:10,bottle:10,ball:13.4,rock:12.2}[it.type]||10.8
  it.asleep=false;it.vel.copy(dir).multiplyScalar(toss?strength:.48)
  it.vel.y+=(toss?1.32:0)+vy*.65
  it.vel.x+=speedX*.88;it.vel.z+=speedZ*.88
  // Release at the visible hand, shortening the reach only if a wall is in the way.
  for(let i=0;i<7;i++){
   const p=it.pos,r=it.r
   if(canSee(p.x,p.y,p.z)&&!local(p.x,p.z).some(b=>p.x>b.x0-r&&p.x<b.x1+r&&p.z>b.z0-r&&p.z<b.z1+r&&p.y>b.lo-r&&p.y<b.hi+r))break
   p.lerp(eye,.32)
  }
  it.tilt=0;audio.effect('release',toss?.46:.22)
 }
 function mount(){
  if(held)release(false)
  bowOut=drawing=false
  riding=true;bikeV=0;cam.yaw=bikeAt.yaw;cam.pitch=-.14
  cam.x=bikeAt.x-.3*sin(cam.yaw);cam.z=bikeAt.z+.3*cos(cam.yaw)
  audio.effect('tick',.8);mark('bike','В седле. W — крутить педали, A/D — руль');inspect()
 }
 function dismount(){
  riding=false;bikeV=0;speedX=speedZ=0
  const lx=cam.x-cos(cam.yaw)*.75,lz=cam.z-sin(cam.yaw)*.75
  if(terrain(lx,lz)>WATER-.3&&!local(lx,lz).some(b=>!b.rock&&lx>b.x0-.25&&lx<b.x1+.25&&lz>b.z0-.25&&lz<b.z1+.25&&b.hi>height+.3))cam.x=lx,cam.z=lz
  state.bike=[bikeAt.x,bikeAt.z,bikeAt.yaw];placeBike();save();inspect()
 }
 function interact(stash=false){
  if(work||opening||failed||ending>=0||report)return
  const it=held||focus
  if(!it)return
  if(stash&&it.type==='log'){
   showAction('pickup',it,.65);held=focus=null;it.active=false;state.wood++;audio.effect('wood',.62)
   ui.notice('Ветки в рюкзаке · '+state.wood)
   if(state.wood>=3)mark('timber')
  }else if(held)release(false)
  else if(it.part){
   showAction('pickup',it);it.active=false;held=focus=null;mark(it.part,'В рюкзаке: '+it.name.toLowerCase());audio.effect('wood',.5);save();ui.read(it.name,pages[it.part]);return
  }
  else if(it.record){
   const code=it.record;showAction(code==='sunken'?'pickup':'read',it,code==='sunken'?1.2:1.94);mark(code);if(code==='sunken'){it.active=false;held=focus=null}
   if(/^letter/.test(code)&&[0,1,2].every(i=>state.flags['letter'+i]))ui.notice('Все три письма прочитаны · Эпизод «Мёртвый город»',2600)
   save();ui.read(code==='sunken'?'Ящик со дна':it.name,page(code));return
  }
  else if(it.study){
   const f='flora:'+it.study
   if(state.flags[f])return ui.notice(it.name+' уже описан в атласе · N',1800)
   state.flags[f]=true;audio.effect('card',.3)
   const n=flora.filter(([k])=>state.flags['flora:'+k]).length
   if(n>=flora.length){mark('botany');save();ui.read('Растения острова',sidePages.botany);return}
   ui.notice('Атлас природы, растения: '+it.name.toLowerCase()+' · '+n+' / '+flora.length,2400);save();inspect();return
  }
  else if(it.type==='herb'){
   showAction('pickup',it,.88);it.active=false;held=focus=null;state.herbs=(state.herbs||0)+1;state.health=min(100,state.health+8);audio.effect('wood',.25)
   if(state.herbs>=3){mark('herbs');save();ui.read('Зверобой',sidePages.herbs);return}
   ui.notice('Пучок зверобоя · '+state.herbs+' / 3. Здоровье +8',2000);save();inspect();return
  }else if(it.task){
   const q=it.task
   if(q==='ride'){mount();return}
   if(q==='game'){collect(it.beast);inspect();return}
   if(q==='arrow'){it.arrow.stuck=false;it.arrow.active=false;state.arrows=(state.arrows||0)+1;audio.effect('wood',.2);ui.notice('Стрел в колчане · '+state.arrows,1200);inspect();return}
   if(q==='dismount'){dismount();return}
   if(q==='cast'){cast();inspect();return}
   if(q==='reel'){reel();inspect();return}
   if(q==='water'){showAction(q,land.gestures.cup,1.47);state.water=100;mark(q);audio.effect('splash',.52);ui.notice('Жажда утолена')}
   if(q==='food'){
    if(state.harvest===state.day)return ui.notice('Здесь снова будут ягоды завтра')
    showAction('food',land.gestures.fruit);state.harvest=state.day;state.berries+=2;state.food=min(100,state.food+36);mark(q);ui.notice('Две порции ягод в рюкзаке')
   }
   if(q==='bed'){if(state.flags.mend&&hyp(cam.x+21,cam.z-33)<4.6&&state.flags.water&&state.flags.food){mark('rest');sleep();ui.read('Свой дом',sidePages.rest);return}sleep()}
   if(q==='tracks'){for(const b of zoo.list)if(b.type==='deer')b.seen=false;mark('tracks');audio.effect('card',.3);save();ui.read('Следы у родника',sidePages.tracks);return}
   if(q.startsWith('sign:')){
    state.flags[q]=true;audio.effect('card',.3)
    const n=signs.filter(k=>state.flags['sign:'+k]).length,key=q.slice(5)
    if(n>=signs.length){mark('predator');save();ui.read('Рысь',sidePages.predator);return}
    save();ui.read(signTitles[key],sidePages['sign_'+key]);ui.notice('Знаки рыси · '+n+' / '+signs.length,2400);return
   }
   if(q==='windsock'){
    showAction(q,null,1.8);mark('windsock');for(const it of items)if(it.fixture?.endsWith('windsock'))it.active=fixed(it)
    audio.effect('wood',.6);save();ui.read('Ветроуказатель',sidePages.windsock);return
   }
   if(q==='workshop'){
    showAction(q);mark('workshop');for(const it of items)if(it.fixture?.endsWith('workshop'))it.active=fixed(it)
    audio.effect('wood',.8);save();ui.read('Мастерская',sidePages.workshop);return
   }
   if(q==='inspect'){mark('inspect');audio.effect('card',.3);save();ui.read('После посадки',sidePages.inspect);return}
   if(q==='forecast'){mark('forecast');audio.effect('card',.3);save();ui.read('Барометр',sidePages.forecast);return}
   if(q==='corridor'){mark('corridor');audio.effect('card',.3);save();ui.read('Карта коридора',sidePages.corridor);return}
   if(q==='route'){mark('route');audio.effect('card',.4);save();ui.read('Штурманский расчёт',sidePages.route);return}
   if(q==='chartwait'){ui.notice(state.flags.forecast?'Сначала заправь «Аврору»':'Сначала проверь прогноз по барометру в «Метео»',2600);return}
   if(q==='larder'){
    const st=larder(),c=state.berries+state.fish+state.meat
    if(c){
     st.berries+=state.berries;st.fish+=state.fish;st.meat+=state.meat;state.berries=state.fish=state.meat=0
     const n=st.berries+st.fish+st.meat;audio.effect('wood',.5)
     if(n>=5&&!state.flags.larder){mark('larder');save();ui.read('Кладовая',sidePages.larder);return}
     save();return ui.notice('В ящике '+n+' '+portions(n)+' еды'+(state.flags.larder?'':' · для запаса нужно 5'),2400)
    }
    const n=st.berries+st.fish+st.meat
    if(!n)return ui.notice('Ящик пуст. Сложи сюда ягоды, рыбу или мясо',2400)
    const k=st.berries?'berries':st.meat?'meat':'fish';st[k]--;state[k]++;audio.effect('wood',.3);save()
    return ui.notice('Взята порция: '+{berries:'ягоды',meat:'мясо',fish:'рыба'}[k]+' · в ящике '+(n-1),2400)
   }
   if(q==='mend'){
    if(state.wood<3)return ui.notice('Нужно три ветки, в рюкзаке '+state.wood+'. Собирай их клавишей F',2400)
    state.wood-=3;mark('mend');audio.effect('wood',.8);save();ui.read('Домик «Склад»',sidePages.mend);return
   }
   if(q==='seat'){
    if(!grounded)return ui.notice('Встань на землю у открытой двери.')
    seated=true;cam.yaw=.15;cam.pitch=-.41;mark(q);move(0);inspect();save()
    if(!state.flags.repair)ui.read('Кабина «Авроры»',cockpit())
    else if(state.flags.theory&&!state.flags.instruments){mark('instruments');save();ui.read('Урок по приборам',sidePages.instruments)}
    return
   }
   if(q==='talk'){
    const i=it.who;state.flags['talk'+i]=true
    if(survivors.every((p,k)=>state.flags['talk'+k]))mark('survivors')
    audio.effect('card',.25);save();ui.read(survivors[i].name,sidePages['talk'+i]);return
   }
   if(q==='flyback'){stopFlight('Обратный перелёт занял три с лишним часа. «Аврора» снова в ангаре B');return}
   if(q==='unseat'&&fly.f.on){
    if(fly.f.air||fly.speed()>.6)return ui.notice('Сначала останови самолёт: убери газ (S) и держи тормоз (Пробел)',2000)
    if(training){finishTraining('Полёт завершён');return}
    if(fly.f.x>MAIN.west){disembark();return}
    stopFlight('«Аврору» откатили на стоянку в ангаре B');return
   }
   if(q==='unseat'&&!stash&&state.flags.engine&&allClear()&&!motorTime){startFlight();return}
   if(q==='unseat'&&!stash&&state.flags.repair&&!state.flags.engine&&!motorTime){
    testMotor();return
   }
   if(q.startsWith('clear')){
    showAction(q,null,1.2);mark(q);audio.effect('wood',.76)
    const count=runway.filter((z,i)=>state.flags['clear'+i]).length
    ui.notice(count<3?'Убрано завалов · '+count+' / 3':'Все три участка полосы свободны.')
   }
   if(q==='unseat'){seated=false;cam.x=156.3;cam.z=89.4;cam.yaw=-Math.PI/2;cam.pitch=-.05;move(0);inspect();save();return}
   if(q==='refuel'){
    const n=[0,1,2].filter(i=>state.flags['fuel'+i]).length
    if(n<3)return ui.notice('Канистр с бензином · '+n+' / 3. Подсказки в дневнике · J',2400)
    return beginService(q)
   }
   if(q==='pack'){
    const food=state.berries+state.fish+state.meat
    if(food<3)return ui.notice('Нужно три порции еды, сейчас '+food+'. Подойдут ягоды, рыба и мясо',2400)
    for(let k=0;k<3;k++){if(state.berries)state.berries--;else if(state.fish)state.fish--;else state.meat--}
    mark('pack');audio.effect('wood',.5);save();ui.read('Багажный отсек',pages.pack);return
   }
   if(q==='repair'){
    if(state.flags.repair)return ui.notice('Детали уже на месте')
    const miss=parts.filter(([f])=>!state.flags[f]).map(a=>a[1])
    if(miss.length)return ui.notice('Не хватает: '+miss.join(', ')+'. Подсказки в дневнике · J')
    return beginService(q)
   }
   if(q==='van'||q==='aurora'){mark(q);save();ui.read(it.name,pages[q]);return}
   if(q==='fire'){
    if(!cam.fire){
     if(!state.flags.timber&&state.wood<1)return ui.notice('Нужна сухая ветка. Собери её клавишей F.')
     cam.fire=true;mark('fire','Костёр разгорелся')
    }else if(state.meat>0){
     state.meat--;state.food=min(100,state.food+60);state.health=min(100,state.health+6);showAction('cook',land.gestures.cup);mark('cook');ui.notice('Мясо зажарено. Сытость восстановлена.')
    }else if(state.fish>0){
     state.fish--;state.food=min(100,state.food+42);showAction('cook',land.gestures.cup);mark('cook');ui.notice('Рыба зажарена на углях. Сытость восстановлена.')
    }else if(state.berries>0){
     state.berries--;state.food=min(100,state.food+48);showAction('cook',land.gestures.cup);mark('cook');ui.notice('Горячие ягоды готовы. Сытость восстановлена.')
    }else{cam.fire=false;ui.notice('Костёр погас')}
   }
  }else{
   held=it;held.asleep=true;held.vel.set(0,0,0);roll=0;audio.effect('wood',.32)
  }
  focus=null;save();inspect()
 }
 function stepItem(it,dt){
  const p=it.pos,v=it.vel,r=it.r,ball=it.type==='ball',wood=it.type==='log'
  const spring=ball?.69:wood?.21:it.type==='rock'?.32:.16
  let hit=0,touch=false
  const speed=hyp(v.x,v.z)
  v.multiplyScalar(Math.exp(-dt*(ball?.009:.003)*v.length()))
  v.y-=9.81*dt
  if(ball)it.roll+=speed*dt/r
  else it.rot+=speed*dt*(wood?.58:.37)
  function contact(){
   hit=max(hit,-v.y)
   v.y=v.y<-.82?-v.y*spring:0
   const horizontal=hyp(v.x,v.z),drag=(ball?.73:wood?4.15:3.1)*dt+min(2,hit*(ball?.05:.23))
   const factor=max(0,1-drag/max(.0001,horizontal))
   v.x*=factor;v.z*=factor;touch=true
  }
  for(const axis of ['x','z','y']){
   const sign=Math.sign(v[axis])
   if(!sign)continue
   p[axis]+=v[axis]*dt
   for(const b of local(p.x,p.z)){
    if(p.x<=b.x0-r||p.x>=b.x1+r||p.z<=b.z0-r||p.z>=b.z1+r||p.y<=b.lo-r||p.y>=b.hi+r)continue
    const edge=axis==='y'?(sign>0?b.lo-r:b.hi+r):b[axis+(sign>0?'0':'1')]-sign*r
    if(abs(edge-p[axis])>abs(v[axis]*dt)+.004)continue
    p[axis]=edge
    if(axis==='y'&&sign<0)contact()
    else{hit=max(hit,abs(v[axis]));v[axis]*=-spring}
    break
   }
  }
  const h=terrain(p.x,p.z)
  if(p.y-r<=WATER&&h<WATER-.01){
   if(!it.wet){land.splashes.push({x:p.x,z:p.z,born:t});audio.effect('splash',clamp(.13*abs(v.y),.24,.91))}
   if(wood||ball||it.type==='bottle'){
    it.wet=true
    // A damped spring pulls light objects back to their material's waterline.
    const line=WATER+r*(ball?.55:wood?.15:.28)
    v.y+=dt*(9.81+(line-p.y)*96-13*v.y)
    v.x*=Math.exp(-dt*2.4);v.z*=Math.exp(-dt*2.4)
    if(abs(line-p.y)<.013&&v.lengthSq()<.012){p.y=line;v.set(0,0,0);it.asleep=true}
   }else if(it.type==='rock'&&it.skips<3&&v.y<0&&speed>6&&abs(v.y)<speed*.77){
    it.skips++;p.y=WATER+r+.001;v.y=min(2.72,abs(v.y)*.47+speed*.085);v.x*=.84;v.z*=.84;return
   }else{
    ui.notice(it.skips?'Отскоков от воды · '+it.skips:'Всплеск! Предмет вернулся на место.',1900)
    it.pos.copy(it.root);v.set(0,0,0);it.roll=it.rot=0;it.asleep=true;return
   }
  }else it.wet=false
  if(p.y<h+r){
   p.y=h+r
   if(v.y<0)contact()
  }
  if(hit>1.03)audio.effect(ball?'ball':'wood',clamp(hit*.09,.15,.94))
  if(touch&&v.lengthSq()<.012){it.asleep=true;v.set(0,0,0)}
  if(p.x< -112||p.x>245||p.z>329||p.z<-58||p.y<-2){it.asleep=true;it.pos.copy(it.root);v.set(0,0,0);it.rot=it.roll=0}
 }

 // Fishing: look at the sea with the rod in the backpack, cast with E, strike with E when it bites.
 const castPoint=()=>{
  if(!state.flags.rod||seated||riding||held||fishing||height<WATER-.35)return null
  const S=sin(cam.yaw),C=cos(cam.yaw)
  for(const d of [clamp(9+cam.pitch*12,4,13),7,5]){const x=cam.x+S*d,z=cam.z-C*d;if(terrain(x,z)<WATER-.6)return [x,z]}
  return null
 }
 function cast(){
  const p=castPoint();if(!p)return
  const school=land.swimmers.some(f=>f.type!=='shark'&&hyp(f.pos.x-p[0],f.pos.z-p[1])<18),skill=state.flags['caught:fishing']||0,h=cam.hour
  fishing={x:p[0],z:p[1],from:[cam.x,cam.z],bite:0,wait:(4+Math.random()*9)*(school?.55:1)*(h>5&&h<8.5||h>18&&h<21?.7:1)*max(.55,1-skill*.03)}
  bobber.active=true;bobber.pos.set(p[0],WATER,p[1]);audio.effect('splash',.22);ui.notice('Поплавок на воде. Жди поклёвку',1600)
 }
 function reel(){
  if(!fishing)return
  if(fishing.bite>0){
   const skill=state.flags['caught:fishing']||0
   if(Math.random()<.62+min(.3,skill*.03)){
    const deep=terrain(fishing.x,fishing.z)<-2.5,name=deep?(Math.random()<.5?'Пойман окунь':'Поймана камбала'):(Math.random()<.6?'Поймана сельдь':'Пойман бычок')
    state.fish++;state.flags['caught:fishing']=skill+1;mark('fish');audio.effect('splash',.4)
    ui.notice(name+'! Рыбы в рюкзаке · '+state.fish+'. Пожарь её на костре')
   }else ui.notice('Сорвалась. Закинь ещё раз')
  }else ui.notice('Удочка смотана',1200)
  fishing=null;bobber.active=false;save()
 }
 function angle(dt){
  if(!fishing)return
  if(hyp(cam.x-fishing.from[0],cam.z-fishing.from[1])>1.6||height<WATER-.35||seated){fishing=null;bobber.active=false;return}
  if(fishing.bite>0){fishing.bite-=dt;if(fishing.bite<=0){ui.notice('Рыба сорвалась',1400);fishing.wait=3+Math.random()*7}}
  else{fishing.wait-=dt;if(fishing.wait<=0){fishing.bite=1.4;audio.effect('plop',.7);ui.notice('Клюёт! Жми E',1300)}}
  bobber.pos.set(fishing.x,WATER-.005+.012*sin(t*2.1)-(fishing.bite>0?.05*abs(sin(t*16)):0),fishing.z)
 }
 // Hunting: a thrown stone or branch that reaches a hare or a grouse. Skill raises the odds.
 function hunt(it){
  const b=zoo.hit(it.pos,it.r);if(!b)return
  it.hunted=true;it.vel.multiplyScalar(.25)
  const skill=state.flags['caught:game']||0,name=b.type==='hare'?'Заяц':'Рябчик'
  if(Math.random()<.55+min(.35,skill*.05)){
   zoo.remove(b);state.meat++;state.flags['caught:game']=skill+1;state.flags['caught:'+b.type]=(state.flags['caught:'+b.type]||0)+1;state.flags['seen:'+b.type]=true
   mark('hunt');ui.notice(name+' добыт. Мясо в рюкзаке · '+state.meat+'. Приготовь его на костре');save()
  }else{zoo.scare(b,cam);ui.notice('Промах. '+(b.type==='hare'?'Заяц убежал':'Рябчик улетел'),1500)}
 }

 // Hunting with the bow: T takes it out, holding the left button draws, letting go shoots.
 // Crouching keeps animals calm for longer. The arrow flies on a ballistic arc; a hit brings
 // the animal down (the outcome is abstract), and the player walks up to collect it and the arrow.
 function readyBow(){
  if(!state.flags.bow)return ui.notice('Лука пока нет. Смастери его в рюкзаке · Tab: две сухие ветки',2600)
  if(riding||seated||height<WATER-.35)return ui.notice('Здесь лук не достать',1400)
  if(held)release(false)
  bowOut=!bowOut;drawing=false;draw=0;audio.effect('wood',.3)
  ui.notice(bowOut?'Лук в руках. Зажми ЛКМ, чтобы натянуть, отпусти для выстрела. Ctrl — красться':'Лук убран',2600)
  inspect()
 }
 function pull(on){
  if(!bowOut)return false
  if(on){
   if((state.arrows||0)<=0){ui.notice('Стрел нет. Подбери выпущенные или смастери новые в рюкзаке',2200);return true}
   drawing=true;draw=0;audio.effect('tick',.2)
  }else if(drawing){drawing=false;loose()}
  return true
 }
 const nocked=()=>quiver.find(q=>!q.flying&&!q.stuck)
 function loose(){
  const a=nocked(),power=clamp(draw/.85,.12,1)
  draw=0
  if(!a||(state.arrows||0)<=0)return
  state.arrows--;lastPull=t
  a.active=true;a.flying=true;a.stuck=false;a.asleep=true;a.flown=0
  a.pos.copy(eye).addScaledVector(dir,.45).addScaledVector(up,-.03)
  a.vel.copy(dir).multiplyScalar(15+35*power);a.vel.x+=speedX;a.vel.z+=speedZ
  audio.effect('release',.35+.3*power)
 }
 function flyArrows(dt){
  for(const a of quiver){
   if(!a.flying)continue
   const from=a.pos.clone(),v=a.vel
   v.y-=9.8*dt;a.pos.addScaledVector(v,dt);a.flown+=v.length()*dt
   a.rot=-Math.atan2(v.x,-v.z);a.tilt=Math.atan2(v.y,hyp(v.x,v.z));a.roll=0
   const b=zoo.shot(from,a.pos)
   if(b){strike(a,b);continue}
   const p=a.pos,ground=groundAt(p.x,p.z)
   if(p.y<WATER&&terrain(p.x,p.z)<WATER-.05){a.flying=false;a.active=false;land.splashes.push({x:p.x,z:p.z,born:t});audio.effect('plop',.4);ui.notice('Стрела утонула',1400);continue}
   let stop=p.y<ground+.03
   if(!stop)for(const s of local(p.x,p.z))if(p.x>s.x0&&p.x<s.x1&&p.z>s.z0&&p.z<s.z1&&p.y>s.lo&&p.y<s.hi){stop=true;break}
   if(stop){a.flying=false;a.stuck=true;p.lerpVectors(from,p,.7);if(p.y<ground+.03)p.y=ground+.03+.18*max(0,-sin(a.tilt));audio.effect('wood',.18);continue}
   if(a.flown>220||p.x<-112||p.x>245||p.z>329||p.z<-125){a.flying=false;a.active=false}
  }
 }
 function strike(a,b){
  a.flying=false;a.stuck=true;a.pos.copy(b.body.pos);a.pos.y=terrain(a.pos.x,a.pos.z)+.04;a.tilt=0
  const skill=state.flags['caught:game']||0,fem=b.type==='deer'
  if(Math.random()<.72+min(.24,skill*.03)){
   zoo.down(b);audio.effect('wood',.3)
   ui.notice(b.name+(fem?' добыта':' добыт')+'. Подойди и забери добычу · E',2600)
  }else{zoo.scare(b,cam);ui.notice('Стрела прошла вскользь. '+b.name+(fem?' убежала':b.k.bird?' улетел':' убежал'),1800)}
 }
 function collect(b){
  const skill=state.flags['caught:game']||0,meat=b.type==='deer'?3:1
  state.meat+=meat;state.flags['caught:game']=skill+1;state.flags['caught:'+b.type]=(state.flags['caught:'+b.type]||0)+1;state.flags['seen:'+b.type]=true
  for(const a of quiver)if(a.stuck&&hyp(a.pos.x-b.body.pos.x,a.pos.z-b.body.pos.z)<2.5){a.stuck=false;a.active=false;state.arrows=(state.arrows||0)+1}
  zoo.remove(b);mark('hunt');if(b.type==='deer')mark('deer')
  ui.notice('Добыча в рюкзаке · мясо '+state.meat+'. Приготовь его на костре',2400);audio.effect('wood',.4);save()
 }
 function craft(kind){
  if(kind==='bow'){
   if(state.flags.bow)return 'Лук уже есть'
   if(state.wood<2)return 'Нужны две сухие ветки · сейчас '+state.wood
   state.wood-=2;state.flags.bow=true;state.arrows=6;mark('bow');save();return 'Готовы лук и шесть стрел. Достать лук · T'
  }
  if(kind==='arrows'){
   if(!state.flags.bow)return 'Сначала смастери лук'
   const room=8-(state.arrows||0)-quiver.filter(a=>a.flying||a.stuck).length
   if(room<=0)return 'Колчан полон'
   if(state.wood<1)return 'Нужна одна сухая ветка'
   state.wood--;state.arrows=(state.arrows||0)+min(4,room);save();return 'Стрел в колчане · '+state.arrows
  }
 }
 function holdBow(dt){
  if(drawing)draw+=dt
  const third=view==='third'&&hasHero()
  bowView.active=bowOut&&!third
  const a=nocked()
  for(const q of quiver)if(!q.flying&&!q.stuck)q.active=false
  if(!bowOut)return
  const k=clamp(draw/.85),ready=drawing?1:0
  const bx=-.05-.12*(1-ready),by=-.1-.16*(1-ready),bd=.56
  const at=eye.clone().addScaledVector(dir,bd).addScaledVector(right,bx).addScaledVector(up,by+.004*sin(t*1.3))
  if(!third){bowView.pos.copy(at);bowView.rot=-cam.yaw;bowView.tilt=cam.pitch;bowView.roll=drawing?.12:.5}
  if(a&&(state.arrows||0)>0&&!third&&(drawing||t-lastPull>.5)){
   a.active=true;a.pos.copy(at).addScaledVector(dir,.23-.6*k).addScaledVector(right,-.012)
   a.rot=-cam.yaw;a.tilt=cam.pitch;a.roll=0
  }
 }
 function inspect(){
  focus=null;let best=10
  if(seated&&fly.f.on&&ending>=0){ui.tip((state.flags.route?'Коридор «Маяк»    ·    ':'')+'Курс 090    ·    '+Math.round(fly.f.u*3.6)+' км/ч    ·    Высота '+Math.round(fly.f.y)+' м',false);return}
  if(seated&&fly.f.on){
   focus={task:'unseat',name:'Заглушить двигатель'}
   const f=fly.f,kmh=Math.round(f.ias*3.6),alt=Math.round(max(0,fly.height()))
   ui.tip('Газ '+Math.round(f.throttle*100)+'% · '+kmh+' км/ч · Высота '+alt+' м'+(crosswind()?' · Ветер северный '+f.wind.toFixed(1)+' м/с':''),false)
   return
  }
  if(seated){
   focus={task:'unseat',name:'Встать с кресла'}
   if(state.flags.engine){ui.tip((allClear()?'E  Запустить двигатель и вырулить    ·    F  Выйти':'Полоса ещё в завалах    ·    E  Выйти')+(state.flags.landing?'    ·    R  Радио':''),false);return}
   const text=motorTime?'Идёт проверка    ·    E  Выйти':state.flags.repair&&!state.flags.engine?'E  Запустить двигатель    ·    F  Выйти':'E  Выйти    ·    '+(state.flags.repair?'R  Повторить запуск':'Осмотр кабины')
   ui.tip(text,false);return
  }
  if(!seated&&state.flags.reunite&&cam.x>MAIN.west){
   const S=sin(cam.yaw),C=-cos(cam.yaw)
   let who=-1,near=3.1
   survivors.forEach((p,i)=>{const dx=p.x-cam.x,dz=p.z-cam.z,d=hyp(dx,dz);if(d<near&&(dx*S+dz*C)/max(d,.01)>.6){near=d;who=i}})
   if(who>=0){focus={task:'talk',name:'Поговорить: '+survivors[who].name,who};ui.tip('E  '+focus.name,false);return}
  }
  if(!seated&&!fly.f.on&&fly.f.x>MAIN.west&&hyp(cam.x-fly.f.x,cam.z-fly.f.z)<5.5){focus={task:'flyback',name:'Улететь на «Авроре» обратно на остров'};ui.tip('E  '+focus.name,false);return}
  if(riding){focus={task:'dismount',name:'Слезть с велосипеда'};ui.tip('E  Слезть    ·    W/S  Педали и тормоз    ·    A/D  Руль    ·    Shift  Быстрее    ·    R  Звонок',false);return}
  for(let [task,name,x,z,r] of targets){
   const d=hyp(cam.x-x,cam.z-z)
   if(d>r||d>=best||height>1.6)continue
   if((task==='repair'||task.startsWith('clear'))&&state.flags[task])continue
   if((task==='refuel'||task==='pack')&&(state.flags[task]||!state.flags.landing))continue
   if((task==='tracks'||task==='mend')&&state.flags[task])continue
   if((task.startsWith('sign:')||task==='windsock')&&state.flags[task])continue
   if(task==='workshop'&&(state.flags.workshop||!state.flags.aurora))continue
   if(task==='forecast'&&(state.flags.forecast||!state.flags.landing))continue
   if(task==='corridor'){
    if(!state.flags.landing||state.flags.route)continue
    if(state.flags.corridor){if(state.flags.forecast&&state.flags.refuel){task='route';name='Рассчитать маршрут по карте'}else{task='chartwait';name='Карта коридора · для расчёта нужны прогноз и полный бак'}}
   }
   if(task==='aurora'&&state.flags.landing&&!state.flags.inspect){task='inspect';name='Осмотреть «Аврору» после полёта'}
   if(task==='larder'){const st=larder(),n=st.berries+st.fish+st.meat,c=state.berries+state.fish+state.meat;name=c?'Сложить еду в ящик · с собой '+c:n?'Взять порцию из ящика · в ящике '+n:'Ящик для припасов · пусто'}
   if(task==='food'&&state.harvest===state.day)continue
   if(task==='fire'&&cam.fire)name=state.meat?'Пожарить мясо':state.fish?'Пожарить рыбу':state.berries?'Приготовить ужин':'Потушить костёр'
   focus={task,name};best=d
  }
  if(shelter.active&&hyp(cam.x-shelter.pos.x,cam.z-shelter.pos.z)<1.71)focus={task:'bed',name:'Отдохнуть в укрытии'}
  for(const b of zoo.list)if(b.down&&hyp(cam.x-b.body.pos.x,cam.z-b.body.pos.z)<2.4){focus={task:'game',name:'Забрать добычу · '+b.name,beast:b};break}
  if(!focus)for(const a of quiver)if(a.stuck&&hyp(cam.x-a.pos.x,cam.z-a.pos.z)<1.7&&abs(height-a.pos.y)<2){focus={task:'arrow',name:'Подобрать стрелу',arrow:a};break}
  if(fishing)focus={task:'reel',name:fishing.bite>0?'Подсечь!':'Смотать удочку'}
  else if(!held&&hyp(cam.x-bikeAt.x,cam.z-bikeAt.z)<1.8&&height<bike.frame.pos.y+.6)focus={task:'ride',name:'Сесть на велосипед'}
  best=focus?.task ? .38 : 10
  for(const it of items){
   if(it===held||!it.active||it===shelter||it.fixture||it.creature||it.craft)continue
   const d=diff.subVectors(it.pos,eye),dist=d.length(),along=d.dot(dir)
   if(dist>2.9)continue
   const off=Math.sqrt(max(0,dist*dist-along*along))-it.r
   let rank=off+dist*.062
   if(it.record&&dist<2.15&&along>-.7)rank=-1.5+min(max(off,0),1)*.4+dist*.05
   if(it.part&&off<.06&&along>0)rank=-2
   if(it.type==='log'&&dist<1.93&&along>-.18&&cam.pitch<-.09)rank=min(.22,rank)
   if((rank<.27+dist*.075&&along>0||rank<0)&&rank<best&&canSee(it.pos.x,it.pos.y,it.pos.z)){focus=it;best=rank}
  }
  if(!focus&&!held&&castPoint())focus={task:'cast',name:'Закинуть удочку'}
  if(held){
   held.pos.copy(eye).addScaledVector(dir,reach).addScaledVector(right,.246).addScaledVector(up,-.212+.013*sin(t*2.1))
   if(!canSee(held.pos.x,held.pos.y,held.pos.z))held.pos.lerp(eye,.42)
   held.rot=-cam.yaw+.35+roll;held.tilt=cam.pitch;held.roll=0
  }
  const bowTip='ЛКМ  Натянуть и выстрелить    ·    Стрелы '+(state.arrows||0)+'    ·    Ctrl  Красться    ·    T  Убрать лук'
  const msg=bowOut&&!focus?bowTip:held?'G  Положить    ·    ЛКМ  Бросить    ·    R  Повернуть'+(held.type==='log'?'    ·    F  В рюкзак':''):!focus?'':focus.task?'E  '+focus.name:focus.record?'E  Читать · '+focus.name:focus.study?(state.flags['flora:'+focus.study]?'Описано · ':'E  Описать · ')+focus.name:'E  Взять · '+focus.name+(focus.type==='log'?'    ·    F  В рюкзак':'')
  ui.tip(msg,!!held)
 }
 function survive(dt){
  if(training){seaWeather();return}
  const s=state,effort=[.51,1,1.6][s.mode]*(1+hyp(speedX,speedZ)*(riding?.025:.071))
  s.time+=dt;s.times[chapter(s)]+=dt
  cam.hour+=dt*(opts.timeScale||1)/148
  if(cam.hour>=24){cam.hour-=24;s.day++}
  weather(dt);warmth(dt)
  s.water=max(0,s.water-dt*.108*effort);s.food=max(0,s.food-dt*.071*effort)
  if(s.water===0||s.food===0)s.health=max(0,s.health-dt*effort*1.34)
  if(cam.y<WATER-.05){air=max(0,air-dt/20);if(!air)s.health=max(0,s.health-dt*9)}
  else air=min(1,air+dt/2.5)
  if(!air&&t-breath>6){breath=t;ui.notice('Нечем дышать! Всплывай · Пробел')}
  for(const e of sea(dt,cam,t)){
   if(e==='bite'){s.health=max(0,s.health-26);audio.effect('splash',1);ui.notice('Акула укусила! Плыви к берегу')}
   if(e==='shark')ui.notice('Акула рядом. На мелководье она не заплывёт')
  }
  const me={crouch:stance.crouch,run:stance.run,view:p=>{diff.subVectors(p,eye);const d=diff.length();return d>0&&diff.dot(dir)/d>.8&&canSee(p.x,p.y+.15,p.z)}}
  // Episode 05: the lynx shows itself only at dawn or dusk, after the player has found its three signs.
  for(const b of zoo.list)if(b.type==='lynx')b.locked=!s.flags.predator||cam.hour>=9&&cam.hour<17
  for(const [e,d] of zoo.step(dt,cam,t,me)){const v=1-d/60;if(v>0)audio.effect(e,v)}
  angle(dt)
  if(t-lastLook>.5){
   lastLook=t
   const meet=(type,name)=>{if(s.flags['seen:'+type])return;s.flags['seen:'+type]=true;ui.notice('Новая запись в атласе природы: '+name+' · N',2600)}
   for(const b of zoo.list)if(b.seen)meet(b.type,b.name)
   if(cam.under)for(const f of land.swimmers)if(f.active&&hyp(f.pos.x-cam.x,f.pos.y-cam.y,f.pos.z-cam.z)<(f.type==='shark'?18:8))meet(f.type,f.name)
   if(Object.keys(s.flags).filter(k=>k.startsWith('seen:')).length>=5)mark('watch','Пять видов животных в атласе природы')
   if(grounded&&standing?.peak)mark('ridge','Вершина каменной гряды. Отсюда видно лагерь')
   if(!s.flags.hangarb&&!seated&&cam.x>144.6&&cam.x<171.4&&cam.z>78.6&&cam.z<101.4&&height<3){mark('hangarb');save();ui.notice(sidePages.hangarb,4200)}
   if(!s.flags.upper&&floor>7.6&&cam.z>143&&cam.z<200&&abs(cam.x-8)<3.2){mark('upper');save();ui.read('Верхняя палуба',sidePages.upper)}
   if(!s.flags.glade&&hyp(cam.x+44,cam.z-44.5)<7.5&&!seated){mark('glade');save();ui.read('Скрытая поляна',sidePages.glade)}
   if(s.flags.predator&&!s.flags.lynx&&s.flags['seen:lynx']){mark('lynx');save();ui.read('Рысь в сумерках',sidePages.lynx)}
   if(s.flags.tracks&&!s.flags.herd&&zoo.list.some(b=>b.type==='deer'&&b.seen&&!b.down)){mark('herd');save();ui.read('Хозяева леса',sidePages.herd)}
  }
  if(s.health<=0){failed=true;ui.dead();return}
  if(s.day>1&&cam.hour>=6&&s.flags.water&&s.flags.food&&!s.flags.night)mark('night')
  if(cam.z>21&&cam.z<96&&abs(cam.x)<3.5)mark('road')
  if(state.flags.arrive&&!state.flags.reunite&&!seated&&hyp(cam.x-MAIN.camp.x,cam.z-MAIN.camp.z)<9)finale()
  if(cam.z>143&&cam.z<200&&abs(cam.x-8)<3.13&&floor>4.9)mark('airbus')
  if(abs(cam.x-201)<8&&cam.z>3&&cam.z<319)mark('strip','Старая полоса · Запись в дневнике')
 }
 // Taxi, take-off, flight and landing. Physics is in flight.js; here are the controls, the
 // cockpit camera, the chapter goals and what happens after a stop or a crash.
 // Interactive starts. Never grant missing campaign requirements. A separate rehearsal
 // restores its own copy of the world and cannot call the persistence layer.
 function launch(key,data,force=false){
  keys={};stick.x=stick.y=0
  const test=force||rehearsal(key,data),s=test?exerciseData(key,data.hero):structuredClone(data)
  if(['landing','arrive','circuit','flyover','depart'].includes(key)){
   train(key==='landing'?'final':key==='arrive'?'wind':'roll')
   exercise=key;view='first'
   if(['circuit','flyover','depart'].includes(key)){
    const east=key==='depart'
    fly.configure({air:true,flown:true,x:east?198:75,y:key==='flyover'?56:110,z:key==='flyover'?-83:65,
     rot:east?-Math.PI/2:Math.PI,u:35,throttle:.6,flaps:0,free:east})
    state.flags.takeoff=true
    if(east)Object.assign(state.flags,{refuel:true,pack:true,radio:true})
    if(key==='flyover')state.flags.landing=true
    seatEye(0);fly.pose(0)
   }
   return
  }
  restore(s)
  exercise=test?key:''
  const target=director.destination(key,state,cam)
  const at=onFoot(key,target)
  Object.assign(cam,at,{y:at.ground+1.64});height=floor=at.ground
  if(key==='storm'||key==='cover')state.storm=STORM.build
  if(key==='fish'){cam.pitch=-.17;cam.yaw=0}
  if(key==='cook')cam.fire=true
  if(key==='timber'&&target)cam.pitch=-.9
  if(key==='strip'){cam.yaw=Math.PI/2;cam.pitch=-.1}
  if(key==='night'||key==='rest'){cam.yaw=key==='night'?Math.PI/2:-Math.PI/2;cam.pitch=-.54}
  if(key==='upper'){cam.yaw=Math.PI;cam.pitch=.16}
  if(key==='reunite'||key==='survivors'){Object.assign(fly.f,{x:2703,z:100,y:1.5,rot:-Math.PI/2});fly.pose(0)}
  view='first';move(0);inspect()
  if(key==='repair'||key==='refuel')beginService(key)
  else if(key==='takeoff'||key==='taxi')prepareStart(key)
  else if(['radio','engine'].includes(key)){
   seated=true;cam.yaw=.12;cam.pitch=-.35;move(0);inspect()
  }
  if(!test)save()
 }
 function beginService(kind){
  if(held)release(false)
  director.resetAction()
  bowOut=drawing=false;zoom=false;speedX=speedZ=0;keys={};stick.x=stick.y=0
  workAt=performance.now()
  work=checklist(kind,state,kind=>audio.effect(kind,.65))
  ui.station?.(work,exercise);ui.tip('',false)
 }
 function prepareStart(type){
  seated=true;view='first';look.yaw=0;look.pitch=-.065
  if(type==='takeoff')fly.configure({x:201,y:0,z:14,rot:Math.PI,flaps:1})
  else fly.park()
  fly.pose(0);seatEye(0)
  beginService('start')
  work.runway=type==='takeoff'
 }
 function closeService(){
  if(!work)return
  const abort=work.kind==='start'
  work=null;keys={};stick.x=stick.y=0;ui.station?.(null,exercise)
  cam.motor=0
  if(abort){fly.park();seated=false;cam.flying=false;cam.x=156.3;cam.z=89.4;cam.yaw=-Math.PI/2;cam.pitch=-.07;move(0)}
  inspect();save()
 }
 function proceed(taxi=false){
  if(!work||!work.done)return
  const kind=work.kind
  if(!exercise)return closeService()
  if(kind==='repair'){
   Object.assign(state.flags,{fuel0:true,fuel1:true,fuel2:true})
   beginService('refuel')
  }else if(kind==='refuel'){
   Object.assign(state.flags,{engine:true,repair:true,clear0:true,clear1:true,clear2:true})
   tip.active=true
   prepareStart(taxi?'taxi':'takeoff')
  }
 }
 function operate(code,on){
  if(!work)return
  if(code==='KeyF'&&on){closeService();return}
  if(code==='KeyT'&&on&&work.done&&work.kind==='refuel'){proceed(true);return}
  if(code!=='KeyE'&&code!=='Space')return
  if(work.done&&on&&!work.locked){proceed();return}
  // Account for key presses entirely between frames on slow devices.
  const now=performance.now()
  if(!on&&work.holding)advanceService(now)
  if(on&&!work.holding)workAt=now
  work?.press(on)
 }
 function advanceService(now){
  const dt=clamp((now-workAt)/1000,0,3)
  if(!dt)return
  workAt=now
  const j=work,step=j.index
  const input=(a,b)=>+(!!keys[a]||!!keys[b])
  j.tick(dt,input('KeyD','ArrowRight')-input('KeyA','ArrowLeft')+stick.x,input('KeyW','ArrowUp')-input('KeyS','ArrowDown')-stick.y)
  if(step!==j.index&&j.kind!=='start')save()
  if(j.kind==='start'){
   cam.motor=j.rpm/2850;cam.spin=(cam.spin+dt*j.rpm*.10472)%TAU
   fly.pose(cam.spin)
  }
  if(j.done&&!j.committed){
   j.committed=true
   if(j.kind==='start'){
    work=null;keys={};stick.x=stick.y=0
    if(exercise)training=j.runway?'roll':'taxi'
    fly.start();look.yaw=0;look.pitch=-.065;landed=false
    if(j.runway)fly.configure({x:201,z:14,rot:Math.PI,flaps:1})
    seatEye(0);fly.pose(cam.spin);ui.station?.(null,exercise);inspect()
    ui.notice(j.runway?'Полоса 18 · Дай полный газ. На 90 км/ч плавно подними нос.':'Руление · Выведи «Аврору» из ангара и поверни направо.',3600)
    return
   }
   if(j.kind==='repair'){mark('repair');tip.active=true}
   else mark('refuel')
   save()
  }
 }
 function doService(now){
  advanceService(now)
  const j=work
  if(!j)return
  audio.mix(cam,t)
  renderFirst(cam,t,{job:j,flight:fly.f,controls})
  ui.station?.(j,exercise)
 }


 function startFlight(){
  fly.start();landed=false;look.yaw=0;look.pitch=-.06;cam.fov=68
  audio.effect('wood',.5)
  ui.notice('Двигатель запущен. W  газ, A/D  руль. Выведи «Аврору» из ангара на полосу.',3600)
  inspect()
 }
 // Training has the same plane, runway, wind, collision map and controls as the story.
 // It never writes a slot or mutates the previous session's stored flags.
 function train(kind){
  const data=initial()
  Object.assign(data.flags,{engine:true,repair:true,clear0:true,clear1:true,clear2:true,windsock:true})
  if(kind==='wind')data.flags.depart=true
  restore(data);training=kind;seated=true;keys={};stick.x=stick.y=0
  fly.start();look.yaw=0;look.pitch=-.065
  view=kind==='taxi'?'first':'third'
  if(kind==='roll')fly.configure({x:201,z:14,rot:Math.PI})
  if(kind==='final')fly.configure({air:true,flown:true,x:201,y:24,z:-284,rot:Math.PI,tilt:-.02,gamma:-.056,u:30,throttle:.2,flaps:2})
  if(kind==='wind'){cam.coast=1;approach()}
  if(fly.f.air)state.flags.takeoff=true
  seatEye(0);fly.pose(0);inspect()
 }
 function finishTraining(reason){
  if(report)return
  const d=fly.f.touchdown
  const main=d&&d.x>MAIN.west
  const axis=d?abs(main?d.z-MAIN.runway.z:d.x-RUNWAY.x):0
  report={reason,axis,landing:d}
  ui.debrief?.(report)
 }
 // The end of the story: the survivors at the camp of the mainland airfield.
 function finale(){
  ending=-1;ui.fade(0)
  mark('reunite');save();ui.credits?ui.credits(pages.reunite):ui.read('Встреча',pages.reunite)
 }
 // After the ending shot over the ocean the controls come back on a long final to runway 09 of
 // the mainland airfield: the player lands the Aurora there. A crash puts it back on the final.
 function approach(){
  ending=-1;ui.fade(0);mark('depart');save()
  const f=fly.f,A=MAIN.approach,R=MAIN.runway
  fly.configure({on:true,x:A.x,z:R.z,y:R.y+A.y,rot:-Math.PI/2,tilt:-.015,gamma:-.057,roll:0,u:31,wind:3.5,flaps:2,throttle:.2,air:true,flown:true,touched:false,turned:0,last:''})
  landed=false;look.yaw=0;look.pitch=-.06
  ui.notice('ВПП 09 · Ветер северный 3,5 м/с, порывы до 7. Снос вправо, держите ось',3600)
 }
 // Leaving the Aurora on the mainland runway: it stays where it stopped.
 function disembark(){
  const f=fly.f;f.on=false;f.u=f.throttle=0;seated=false;landed=false;cam.roll=0
  cam.x=f.x+1.5;cam.z=f.z+5.5;cam.yaw=Math.PI;cam.pitch=-.05;floor=height=terrain(cam.x,cam.z);grounded=true
  ui.notice('Двигатель затих. К югу, у вышки, горит костёр и стоят палатки',4000)
  move(0);inspect();save()
 }
 // The last minute of the game: the controls let go, the Aurora settles on course 090 over the
 // open sea and the far coast rises out of the haze ahead. Then the screen fades to the last page.
 const ENDING=30
 function glide(dt){
  const f=fly.f
  ending+=dt
  let err=((-Math.PI/2-f.rot+Math.PI)%TAU+TAU)%TAU-Math.PI
  f.rot+=clamp(err,-.18,.18)*dt
  f.roll+=(clamp(err*1.4,-.38,.38)-f.roll)*min(1,dt*1.5)
  const want=clamp((70-f.y)*.02,-.06,.08)
  f.tilt+=(want-f.tilt)*min(1,dt*1.2)
  f.u+=(52-f.u)*min(1,dt*.5);f.throttle+=(.82-f.throttle)*min(1,dt);f.climb=sin(f.tilt)*f.u
  f.x+=-sin(f.rot)*f.u*dt;f.z+=-cos(f.rot)*f.u*dt;f.y+=sin(f.tilt)*f.u*dt
  const rough=cam.storm||0;f.roll+=rough*(.5*sin(ending*2.3)+.35*sin(ending*5.7+1))*dt;f.y+=rough*.9*sin(ending*3.1)*dt
  if(ending-dt<5&&ending>=5)ui.notice('Впереди грозовой фронт. Автопилот держит курс 090, болтанка',3600)
  if(ending-dt<19&&ending>=19)ui.notice('Фронт позади. Над водой проясняется',3000)
  const k=clamp(ending/(ENDING-6),0,1);cam.coast=k*k*(3-2*k)
  if(ending>ENDING-3.2)ui.fade(clamp((ending-(ENDING-3.2))/3,0,1))
  if(ending>=ENDING){approach();return}
  seatEye(dt)
 }
 function seatEye(dt){
  const f=fly.f
  // Cockpit eye: the pilot's seat moves with the aircraft; the head can look around with the mouse.
  fly.toWorld(seatAt,at)
  cam.flying=true;cam.under=false;cam.air=1
  cam.x=at.x;cam.y=at.y+cam.motor*.004*sin(t*39)+f.shake*sin(t*47)-f.compression;cam.z=at.z
  cam.yaw=-f.rot+look.yaw;cam.pitch=f.tilt+look.pitch;cam.roll=f.roll*cos(look.yaw)
  cam.fov+=((zoom?38:68)-cam.fov)*min(1,dt*10)
  speedX=speedZ=vy=0;height=floor=f.y;grounded=!f.air
  orient()
 }
 function stopFlight(note){
  fly.park();landed=false;seated=false;cam.roll=0
  cam.x=156.3;cam.z=89.4;cam.yaw=-Math.PI/2;cam.pitch=-.05;floor=height=0;grounded=true
  if(note)ui.notice(note,3200)
  move(0);inspect();save()
 }
 function pilot(dt){
  const f=fly.f
  if(report)return
  if(ending>=0){glide(dt);return}
  const input={throttle:(+!!keys.KeyW-!!keys.KeyS),steer:(+!!keys.KeyA-!!keys.KeyD),
   pitch:(+!!keys.ArrowDown-!!keys.ArrowUp)+stick.y,bank:(+!!keys.ArrowLeft-!!keys.ArrowRight)-(f.air?stick.x:0),brake:!!keys.Space}
  if(!f.air)input.steer-=stick.x
  Object.assign(controls,input)
  input.wind=crosswind()?3.5*gust():0
  const was=f.air,event=fly.step(dt,input)
  if(event==='crash'){
   const why={hard:'Слишком жёсткое касание.',water:'«Аврора» ушла в воду.',ground:'Удар о землю.',solid:'Столкновение с препятствием.'}[f.last]||'Авария.'
   if(training){
    audio.effect('wood',1);finishTraining(why);return
   }
   if(f.x>MAIN.west&&state.flags.depart){
    state.health=max(5,state.health-15);approach();ui.notice(why+' «Аврора» снова на прямой. Заходи ещё раз',3600);audio.effect('wood',1);return
   }
   state.health=max(5,state.health-30)
   stopFlight(why+' Еле выбрался. «Аврору» пришлось долго чинить, она снова в ангаре B.')
   audio.effect('wood',1);return
  }
  if(event==='blocked'&&t-edgeNote>3){edgeNote=t;ui.notice('Крыло упирается в препятствие. Поверни (A/D) с небольшим газом.',2200)}
  if(event==='edge'&&t-edgeNote>6){edgeNote=t;ui.notice('Дальше только океан. «Аврора» поворачивает к острову.',2400)}
  f.free=!!(state.flags.refuel&&state.flags.pack&&state.flags.radio)
  if(f.air&&state.flags.landing&&hyp(f.x,f.z-4)<45&&fly.height()<80)mark('flyover','Лагерь внизу · Запись в дневнике')
  if(f.free&&f.air&&f.x>480&&f.x<MAIN.west){ending=0;look.yaw=0;audio.effect('card',.4);ui.notice('121,5: «Аврора», слышу вас. Курс девяносто, берег прямо по курсу',4200);return}
  if(!training&&!f.air&&onRunway(f.x,f.z)&&abs(f.x-RUNWAY.x)<6)mark('taxi','На осевой линии полосы. Разверни нос вдоль неё и дай полный газ')
  if(f.air&&fly.height()>15)mark('takeoff','Взлёт! ↓ поднимает нос, ← → дают крен')
  if((!training||exercise==='circuit')&&f.air&&state.flags.takeoff&&f.turned>=TAU)mark('circuit','Круг над островом. Теперь заходи на полосу и садись')
  if(event==='liftoff'){landed=false;if(training)state.flags.takeoff=true}
  if(event==='bounce')ui.notice('Отскок · удерживай небольшой тангаж',1700)
  if(event==='touchdown'){
   landed=(onRunway(f.x,f.z,2)||onMainRunway(f.x,f.z,2))&&state.flags.takeoff
   ui.notice(landed?'Касание · '+f.touchdown.descent.toFixed(1)+' м/с · Убери газ и тормози':'Посадка вне полосы. Осторожно на кочках',2100)
  }
  if(training&&f.touched&&!f.air&&f.u<.6){
   const ok=landed&&(onRunway(f.x,f.z)||onMainRunway(f.x,f.z))
   finishTraining(ok?'Посадка на полосу':landed?'Выкат за полосу':'Посадка вне полосы')
   return
  }
  if(!training&&landed&&!f.air&&f.u<1){
   landed=false
   if(onMainRunway(f.x,f.z,2))mark('arrive','«Аврора» на полосе «Маяка». Нажми E, чтобы заглушить двигатель')
   else if(onRunway(f.x,f.z,2))mark('landing','«Аврора» на земле. Нажми E, чтобы заглушить двигатель')
   save()
  }
  if(was&&!f.air)f.turned=0
  seatEye(dt)
 }
 function tune(){
  audio.effect('card',.4)
  if(state.flags.radio)return ui.notice('121,5: «Курс девяносто. Полоса открыта»',2400)
  mark('radio');save();ui.read('Радио',pages.radio)
 }
 function testMotor(){
  if(fly.f.on)return
  if(!seated||!state.flags.repair||motorTime)return
  motorTime=12;audio.effect('wood',.52)
  ui.notice('Пробный запуск · 12 секунд. Можно выйти и посмотреть снаружи.')
  inspect()
 }
 function motor(dt){
  if(fly.f.on){
   const want=.32+.68*(ending>=0?fly.f.throttle:fly.f.power)
   cam.motor+=(want-cam.motor)*min(1,dt*2.5);cam.spin=(cam.spin+dt*(26+40*cam.motor))%TAU
   return
  }
  if(!motorTime){if(cam.motor>0){cam.motor=max(0,cam.motor-dt*.8);cam.spin=(cam.spin+dt*cam.motor*30)%TAU}return}
  motorTime=max(0,motorTime-dt)
  const elapsed=12-motorTime
  cam.motor=clamp(min(elapsed*.6,motorTime*.57))
  cam.spin=(cam.spin+dt*cam.motor*(21+.52*sin(elapsed*3)))%TAU
  if(!motorTime){
   mark('engine')
   ui.notice('Двигатель проверен. Результат записан в дневник.')
   save()
  }
 }

 // The player's body, seen from behind in the third-person view (V). The world camera pulls back
 // from the eyes along the view direction, stops short of walls, rocks and the ground, and the
 // skinned character (gpu.js) is posed from the same movement state the first-person view uses.
 const hasHero=()=>!engine.cpu&&(state.hero==='f'||state.hero==='m')
 function viewCam(dt){
  if(seated&&fly.f.on&&ending>6&&!opening){
   // The ending shot: from above and behind the left wing, slowly swinging round so that the
   // aircraft and the coast ahead share the frame.
   const f=fly.f,s=clamp((ending-6)/8,0,1),side=.55-.35*s+.08*sin(ending*.21),yaw=-f.rot+side,pitch=-.1+.03*s,d=24-6*s
   const p={x:f.x-sin(yaw)*cos(pitch)*d,y:f.y+3-sin(pitch)*d,z:f.z+cos(yaw)*cos(pitch)*d}
   return {...cam,x:p.x,y:p.y,z:p.z,yaw:-f.rot+side*.35,pitch:-.05,roll:f.roll*.25,under:false}
  }
  if(seated&&fly.f.on&&view==='third'&&!opening){
   // Chase camera behind and above the tail, rolling half as much as the aircraft.
   const f=fly.f,yaw=-f.rot+look.yaw,pitch=clamp(f.tilt*.38-.108+look.pitch,-1.1,.6),d=16
   const p={x:f.x-sin(yaw)*cos(pitch)*d,y:f.y+4.05-sin(pitch)*d,z:f.z+cos(yaw)*cos(pitch)*d}
   const gy=groundAt(p.x,p.z)+.6;if(p.y<gy)p.y=gy
   return {...cam,x:p.x,y:p.y,z:p.z,yaw,pitch,roll:f.roll*.4,under:false}
  }
  if(view!=='third'||!hasHero()||seated||opening)return cam
  const yawNow=cam.yaw,dyaw=((yawNow-lastTurn+Math.PI)%TAU+TAU)%TAU-Math.PI;lastTurn=yawNow
  turnRate+=(clamp(dyaw/max(dt,1e-3),-4,4)-turnRate)*min(1,dt*6)
  const swim=height<WATER-.35&&terrain(cam.x,cam.z)<WATER-1.45&&!grounded||diving,under=cam.y<WATER-.05
  const eyeY=riding?1.7:stance.crouch&&!swim?1.02:1.64,feet=cam.y-eyeY
  const S=sin(cam.yaw),C=cos(cam.yaw),pitch=clamp(cam.pitch,-1.2,1.1)
  const hx=cam.x,hy=cam.y+.18,hz=cam.z,want=riding?3.6:3.1
  let dx=-S*cos(pitch),dy=-sin(pitch),dz=C*cos(pitch),side=.42,d=want
  // March out from the head and stop before anything solid.
  for(let k=.25;k<=want;k+=.12){
   const x=hx+dx*k+C*side*k/want,y=hy+dy*k+.3*k/want,z=hz+dz*k+S*side*k/want
   let block=y<groundAt(x,z)+.22
   if(!block)for(const b of local(x,z))if(!b.rock&&x>b.x0-.15&&x<b.x1+.15&&z>b.z0-.15&&z<b.z1+.15&&y>b.lo-.15&&y<b.hi+.15){block=true;break}
   if(block){d=max(.35,k-.2);break}
  }
  back+=(d-back)*min(1,dt*(d<back?18:3))
  const f=back/want
  const out={...cam,x:hx+dx*back+C*side*f,y:hy+dy*back+.3*f,z:hz+dz*back+S*side*f}
  if(!under&&out.y<WATER+.12&&terrain(out.x,out.z)<WATER)out.y=cam.y>WATER+.1?WATER+.12:out.y
  out.under=out.y<WATER-.02
  const speed=riding?abs(bikeV):hyp(speedX,speedZ)
  out.hero={key:state.hero,show:true,x:cam.x,y:swim?cam.y-.62:feet,z:cam.z,yaw:cam.yaw,speed,ground:grounded&&!swim,swim:swim?1:0,under:under?1:0,ride:riding?1:0,pedal:spin,crouch:stance.crouch&&!swim?1:0,aim:(drawing||zoom&&bowOut)&&!riding&&!swim?1:0,bow:bowOut?1:0,pitch:cam.pitch,turn:turnRate,run:stance.run?1:0}
  return out
 }
 function setView(v){
  if(v==='third'&&!hasHero()&&!(seated&&fly.f.on)){ui.notice(engine.cpu?'Вид от третьего лица доступен только с видеокартой (WebGL)':'Сначала выбери персонажа в меню паузы',2400);return}
  view=v;if(!training)opts.view=v;back=.4;ui.notice(v==='third'?'Вид от третьего лица · V':'Вид от первого лица · V',1300)
 }
 function loop(now){
  if(!active)return
  let dt=clamp((now-then)*.001,0,.26);then=now;t+=dt
  if(opening){
   opening=max(0,opening-dt)
   const f=1-opening/6.5,r=f*f*(3-2*f)
   cam.y=.19+r*1.45+sin(f*Math.PI*4)*.057;cam.pitch=-.09+(1-r)*(.27+.18*sin(f*8.1));cam.yaw=(1-r)*(-1.14+.19*sin(f*5))
   ui.blink(f);audio.mix(cam,t);engine.draw(cam,t)
   if(!opening)ui.chapter('Пробуждение')
   frame=requestAnimationFrame(loop);return
  }
  engine.timing?.(dt*1000)
  if(work){doService(now);frame=requestAnimationFrame(loop);return}
  survive(dt);if(failed)return
  motor(dt)
  for(let i=0,N=max(1,Math.ceil(dt*85));i<N;i++){
   move(dt/N);flyArrows(dt/N);for(let it of items)if(!it.asleep){stepItem(it,dt/N);if(!it.hunted&&(it.type==='rock'||it.type==='log')&&it.vel.lengthSq()>9)hunt(it)}
  }
  if(bowOut&&height<WATER-.35){bowOut=drawing=false}
  cam.autopilot=ending>=0
  if(ending<0)cam.coast=(fly.f.on?fly.f.x:cam.x)>MAIN.west-300?1:0
  cam.crowd=hyp(cam.x-MAIN.camp.x,cam.z-MAIN.camp.z)<420?crowd:null
  if(cam.crowd)for(const c of crowd){
   const close=!seated&&state.flags.reunite&&hyp(cam.x-c.x,cam.z-c.z)<5
   const want=close?Math.atan2(cam.x-c.x,-(cam.z-c.z)):Math.atan2(MAIN.camp.x-c.x,-(MAIN.camp.z-c.z))
   c.yaw+=(((want-c.yaw+Math.PI)%TAU+TAU)%TAU-Math.PI)*min(1,dt*3)
  }
  cam.flying=seated&&fly.f.on;cam.dials=cam.flying&&view!=='third'&&ending<0?fly.f:null;fly.pose(cam.spin);holdBow(dt);inspect();audio.mix(cam,t);const viewNow=viewCam(dt);director.drawAction(viewNow,eye,dir,up,right,t,(obj)=>{
   const first=viewNow===cam&&ending<0
   renderFirst(viewNow,t,{flight:first&&seated?fly.f:null,controls,held:first&&(held||obj),walking:first&&stance.run&&!riding&&!bowOut&&!seated&&grounded?pace:0})
  })
  frames++;if(now-lastFrame>1000){fps=Math.round(1000*frames/(now-lastFrame));lastFrame=now;frames=0}
  ui.hud(state,cam,fps,engine.stats(),viewNow)
  if(!training&&!exercise&&t>lastSave+12)save()
  frame=requestAnimationFrame(loop)
 }
 function pause(persist=true){active=false;work?.press(false);audio.quiet?.();cancelAnimationFrame(frame);keys={};stick.x=stick.y=0;zoom=false;if(persist)save()}
 function play(){if(active)return;active=true;workAt=then=lastFrame=performance.now();frames=0;frame=requestAnimationFrame(loop)}
 function key(code,val){
  keys[code]=val
  if(work){operate(code,val);return}
  if(code==='KeyZ')zoom=val
  if(!val)return
  if(opening){if(code==='Space'||code==='Escape')skip();return}
  if(fly.f.on&&ending<0){
   if(code==='KeyX'){
    if(!fly.flaps())ui.notice('Скорость слишком высокая для выпуска закрылков',1800)
    else ui.notice('Закрылки · '+[0,10,25][fly.f.flaps]+'°',1100)
   }
   if(code==='KeyF'){look.yaw=0;look.pitch=-.065}
   if(!['KeyV','KeyE'].includes(code))return
  }
  if(code==='Space')jump()
  if(code==='KeyE'||code==='KeyF')interact(code==='KeyF')
  if(code==='KeyQ')release(true)
  if(code==='KeyG')release(false)
  if(code==='KeyR'){if(seated&&state.flags.landing&&!fly.f.on)tune();else if(seated)testMotor();else if(riding)audio.effect('bell',.8);else roll+=.55}
  if(code==='KeyT')readyBow()
  if(code==='KeyV')setView(view==='third'?'first':'third')
  if(code==='KeyB'&&!riding&&!seated)build()
  if(code==='KeyL'){
   if(!state.flags.van)return ui.notice('Фонарь остался в фургоне у южной дороги')
   cam.lamp=!cam.lamp;audio.effect('wood',.25);ui.notice(cam.lamp?'Фонарь включён':'Фонарь выключен',1500)
  }
 }
 function skip(){if(!opening)return;opening=0;cam.pitch=-.09;cam.yaw=0;cam.y=1.64;ui.blink(1);ui.chapter('Пробуждение')}
 const preview=(index,time)=>{
  fly.pose(index===5?time*14:cam.spin)
  const [x,y,z,yaw,pitch]=[[-8.6,3.2,122,2.69,.14],[153,1.77,81,2.58,-.06],[1,2.1,5,-.24,-.02],[9.14,6.95,156,Math.PI,-.14],[201,3.6,11,Math.PI,-.01],[157.69,1.98,89.65,.15,-.41]][index]
  engine.draw({...cam,flags:index===5?{repair:true}:cam.flags,spin:index===5?time*14:cam.spin,x:x+(index===5?.018:index===3?.074:.56)*sin(time*.21),y,z,yaw:yaw+.041*sin(time*.17),pitch,hour:index<2?7.5:8.5,lamp:false,fire:false,clear:()=>true},time)
 }
 function refresh(){engine.update();if(!active)engine.draw(viewCam(0),t)}
 move(0);cam.y=height+1.64;inspect();engine.draw(cam,0)
 return {launch,get work(){return work},get exercise(){return exercise},scene:director.scene,destination:director.destination,zoo,train,get training(){return training},get report(){return report},flight:()=>fly,riding:()=>riding,bikeAt,fishing:()=>fishing,seated:()=>seated,restore,snapshot,preview,save,skip,opening:()=>opening,eat,get state(){return state},wheel:delta=>reach=clamp(reach-delta*.00092,.51,1.87),play,pause,turn,stick,interact,release,key,jump,cam,places,land,refresh,photo:()=>engine.photo(viewCam(0),t),view:()=>view,setView,bow:()=>bowOut,drawing:()=>drawing,pull,craft,setHero:k=>{state.hero=k;save()},cpu:engine.cpu,aim:v=>zoom=v,held:()=>!!held}
}
