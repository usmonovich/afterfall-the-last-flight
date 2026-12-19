import {workScale,capacity} from './checklist.js'
const $=id=>document.getElementById(id)
const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
const titles={repair:'Монтаж',refuel:'Заправка',start:'Перед взлётом'}
const clamp=v=>Math.min(1,Math.max(0,v))
const pad=v=>String(v).padStart(2,'0')
export function workPanel(getGame,pause){
 const panel=$('station'),hold=$('applyPart'),aim=$('aimPart'),tool=$('toolPart'),line=$('fitLine')
 let drag=null,press=null
 const move=(e,down)=>{
  const j=getGame()?.work
  if(!j||!j.align||j.done||j.locked)return
  const k=workScale(innerHeight)
  const x=(e.clientX-innerWidth/2)/k,y=(innerHeight/2-e.clientY)/k
  if(down){
   const near=Math.hypot(x-j.x,y-j.y)<.073
   drag={id:e.pointerId,dx:near?j.x-x:0,dy:near?j.y-y:0}
   panel.setPointerCapture(e.pointerId)
  }
  if(drag?.id===e.pointerId)j.move(x+drag.dx-j.x,y+drag.dy-j.y)
 }
 panel.onpointerdown=e=>{if(!e.target.closest('button')&&e.button===0)move(e,true)}
 panel.onpointermove=e=>{if(drag)move(e,false)}
 panel.onlostpointercapture=panel.onpointercancel=panel.onpointerup=e=>{if(drag?.id===e.pointerId)drag=null}
 panel.oncontextmenu=e=>e.preventDefault()
 hold.onpointerdown=e=>{
  if(e.button!==0||press!==null)return
  e.preventDefault();press=e.pointerId;hold.setPointerCapture(press)
  getGame().key('KeyE',true)
 }
 hold.onlostpointercapture=hold.onpointercancel=hold.onpointerup=e=>{
  if(press===e.pointerId){press=null;getGame().key('KeyE',false)}
 }
 hold.onclick=e=>{if(e.detail===0&&getGame()?.work?.done){getGame().key('KeyE',true);getGame().key('KeyE',false)}}
 const trigger=k=>{getGame().key(k,true);getGame().key(k,false)}
 $('stopTask').onclick=()=>trigger('KeyF')
 $('viaTaxi').onclick=()=>trigger('KeyT')
 $('workPause').onclick=pause
 return function update(j,exercise,touch){
  $('hud').classList.toggle('servicing',!!j);panel.hidden=!j
  if(!j){drag=null;press=null;return}
  const matched=j.ready,align=j.align&&!j.done
  const next=j.kind==='repair'?'К заправке':'На полосу'
  text('jobKind',(exercise?'Практика':'Сюжет')+'   /   Аврора S-2')
  text('jobName',j.done?(j.kind==='repair'?'Детали установлены':'Бак заправлен'):j.name)
  text('jobStep',titles[j.kind]+'   '+pad(j.index+1)+' / '+pad(j.total))
  text('jobGauge',j.kind==='refuel'?j.litres.toFixed(1).replace('.',',')+' / '+capacity+' л':j.kind==='start'?Math.round(j.rpm)+' об/мин':Math.round(100*clamp((j.index+j.progress)/j.total))+'%')
  text('jobInfo',j.done?(exercise?'Продолжи подготовку или выйди к самолёту.':'Работа завершена. Можно выйти к самолёту.'):
   j.locked?'Отпусти кнопку перед следующим действием.':
   !matched?(touch?'Перетащи белый круг в золотое кольцо.':'Перетащи белый круг в кольцо мышью или совмести их клавишами WASD.'):
   (align?'Совмещено. ':'')+(touch?'Удерживай кнопку действия.':'Удерживай E или кнопку действия.')+(j.code==='pour'?' Отпусти, чтобы остановить поток.':''))
  text('applyPart',j.done?(exercise?next:'Закончить'):j.verb)
  text('stopTask',touch?'Выйти':'F  Выйти')
  $('viaTaxi').hidden=!(exercise&&j.done&&j.kind==='refuel')
  $('jobProgress').style.transform='scaleX('+clamp(j.progress)+')'
  $('jobTotal').style.transform='scaleX('+clamp((j.index+j.progress)/j.total)+')'
  hold.classList.toggle('unready',!matched||j.locked)
  hold.classList.toggle('holding',j.active)
  aim.hidden=tool.hidden=line.hidden=!align||j.active
  if(align){
   const k=workScale(innerHeight),dx=(j.tx-j.x)*k,dy=(j.y-j.ty)*k
   const at=(el,x,y)=>{el.style.left=innerWidth/2+x*k+'px';el.style.top=innerHeight/2-y*k+'px'}
   at(aim,j.tx,j.ty);at(tool,j.x,j.y);at(line,j.x,j.y)
   aim.classList.toggle('fit',matched)
   line.style.width=Math.hypot(dx,dy)+'px';line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
  }
 }
}
