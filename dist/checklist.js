// Player-controlled service operations. Distances in the work plane are metres.
// A held button cannot advance a second step until it has been released.
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v))
const mount=[
 ['battery','Аккумулятор','Вставить в лоток',.72,-.19,-.108],
 ['positive','Плюсовая клемма','Затянуть гайку +',.84, .126,-.14,-.104,.087],
 ['negative','Минусовая клемма','Затянуть гайку −',.84,-.12,-.15,.104,.087],
 ['gauge','Высотомер','Вставить в гнездо',.72, .166,-.122],
 ['ring','Стопорное кольцо','Повернуть до упора',.95],
 ['wing','Законцовка крыла','Состыковать с лонжероном',1.03,.235,-.103],
 ['forward','Передний узел','Затянуть крепёж',.87,-.15,-.12,.036,.078],
 ['aft','Задний узел','Затянуть крепёж',.87,.18,.12,.036,-.077]
]
const fuel=[
 ['open','Крышка бака','Открыть горловину',.69],
 ...[1,2,3].map(i=>['pour','Канистра '+i+' из 3','Наклонить канистру',1,.144,-.122,-.078,-.01]),
 ['close','Крышка бака','Закрыть до щелчка',.75]
]
const start=[
 ['supply','Питание и топливо','Открыть кран и включить питание',.7],
 ['starter','Запуск двигателя','Удерживать стартер',1.62],
 ['brakes','Двигатель работает','Снять стояночный тормоз',.67]
]
export const steps={repair:mount,refuel:fuel,start}
export const capacity=36
export function checklist(kind,state,click){
 const list=steps[kind],F=state.flags
 const litres=clamp(+state.fuelAdded||0,0,capacity)
 const index=kind==='repair'?clamp(Math.floor(+state.assembly||0),0,mount.length-1)
  :kind==='refuel'&&F.capOpen?1+Math.floor(litres/12):0
 const job={kind,index,litres,tilt:0,flow:0,rpm:0,done:false,locked:false,holding:false,active:false,total:list.length,signal:0}
 function load(){
  const [code,name,verb,seconds,x,y,tx=0,ty=0]=list[job.index]
  Object.assign(job,{code,name,verb,seconds,align:x!==undefined,x:x??tx,y:y??ty,tx,ty,effort:0,progress:code==='pour'?litresInCan():0,angle:0})
 }
 function litresInCan(){return clamp((job.litres-12*(job.index-1))/12)}
 function move(x,y){
  if(job.done||job.locked||!job.align||job.active||job.tilt>.04)return
  job.x=clamp(job.x+x,-.27,.27);job.y=clamp(job.y+y,-.173,.19)
  if(Math.hypot(job.x-job.tx,job.y-job.ty)<.013){job.x=job.tx;job.y=job.ty}
 }
 function press(on){
  if(!on){job.locked=false;job.holding=false;return}
  if(!job.locked&&!job.done)job.holding=true
 }
 function tick(dt,dx=0,dy=0){
  if(job.done)return
  const j=job
  j.signal=Math.max(0,j.signal-dt)
  if(dx||dy){const stride=.285*Math.min(.14,dt);move(dx*stride,dy*stride)}
  j.active=j.holding&&j.ready&&!j.locked
  if(j.active){j.x=j.tx;j.y=j.ty}
  if(j.code==='pour'){
   // A raised can must tip past the lip. Less head pressure as it empties.
   const end=12*j.index
   for(let t=dt;t>0;t-=.01){
    const h=Math.min(.01,t)
    j.tilt=clamp(j.tilt+h*(j.active?1.78:-2.54))
    j.flow=j.active?7.8*clamp((j.tilt-.37)/.63)*Math.sqrt(.18+.82*(1-litresInCan())):0
    j.litres=Math.min(end,j.litres+j.flow*h)
   }
   j.progress=litresInCan();state.fuelAdded=j.litres
   if(j.flow>.1&&j.signal<=0){click('pour');j.signal=.38}
  }else{
   if(j.active)j.effort+=dt
   else if(j.code==='starter')j.effort=Math.max(0,j.effort-dt*1.45)
   j.progress=clamp(j.effort/j.seconds)
   j.angle=j.progress*Math.PI*1.58
   if(j.code==='starter')j.rpm=320*j.progress+660*j.progress**7
   if(j.active&&j.signal<=0){click('ratchet');j.signal=.24}
  }
  if(j.progress<1)return
  if(kind==='repair')state.assembly=j.index+1
  if(j.code==='open')F.capOpen=true
  if(j.code==='close')delete F.capOpen
  click('lock')
  j.locked=true;j.active=j.holding=false;j.flow=j.tilt=0
  if(j.index===list.length-1){j.done=true;return}
  j.index++;load()
 }
 Object.defineProperty(job,'ready',{get:()=>!job.align||Math.hypot(job.x-job.tx,job.y-job.ty)<.032})
 load()
 return Object.assign(job,{move,press,tick})
}

const {PI}=Math
export const lens=()=>Math.min(101,2*Math.atan(.573/Math.min(1,globalThis.innerWidth/globalThis.innerHeight||1))*180/PI)
export function workScale(height){return height/(1.32*Math.tan(lens()*PI/360))}
