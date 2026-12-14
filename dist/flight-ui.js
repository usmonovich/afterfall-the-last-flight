// Compact, independent flight display. Never use camera yaw or camera roll as aircraft attitude.
const byId=id=>document.getElementById(id)
const write=(id,value)=>{const node=byId(id);if(node.textContent!==value)node.textContent=value}
const {abs,round,PI,atan2,hypot,cos}=Math
const angle=r=>(round(r*180/PI)%360+360)%360
const names={taxi:'Руление',roll:'Взлёт',final:'Посадка',wind:'Боковой ветер'}
export const lesson=k=>names[k]
export function setupPanel(el){
 const meter=(id,label)=>'<div><small>'+label+'</small><b id="'+id+'"></b></div>'
 el.innerHTML='<div id="avCue"></div><div class="avBar">'+
  meter('avSpeed','IAS · км/ч')+meter('avHeight','РВ · м')+
  '<div class="gyro"><i id="avBall"></i><em></em></div>'+
  meter('avRate','V/S · м/с')+meter('avPower','Газ · %')+
  '</div><div class="avStrip"><span id="avFlap"></span><span id="avLoad"></span><span id="avGround"></span></div>'
}
let next=0
export function flightPanel(game,touch){
 const now=performance.now()
 if(now<next)return
 next=now+55
 const fly=game.flight(),f=fly.f,agl=Math.max(0,fly.height())
 const speed=round(f.ias*3.6),hdg=angle(-f.rot)
 const mainland=f.x>1800
 const dir=mainland?1:cos(f.rot)<0?1:-1
 const along=mainland?2560-f.x:dir>0?3-f.z:f.z-319
 const offset=mainland?f.z-100:(201-f.x)*dir
 const bearing=mainland?PI/2:dir>0?PI:0
 const lined=cos(f.rot+bearing)>.86&&abs(offset)<65
 const altitude=f.y-(mainland?1.5:0)
 const onFinal=f.air&&lined&&along<750&&along> -125&&altitude<85&&f.climb<.5
 byId('hud').classList.toggle('canExit',!game.training&&!f.air&&f.gs<.6)
 write('avSpeed',String(speed));write('avHeight',String(round(agl)))
 write('avPower',String(round(f.throttle*100)))
 write('avRate',(f.climb>.05?'+':'')+f.climb.toFixed(1))
 write('avFlap','ЗАКР '+[0,10,25][f.flaps]+'°'+(abs(f.flap-f.flaps)>.01?' …':''))
 write('avLoad',f.braking?'ТОРМОЗ':f.air?f.load.toFixed(1)+' G':'НА ЗЕМЛЕ')
 write('avGround','GS '+round(f.gs*3.6)+' км/ч')
 write('compass','КУРС  '+String(hdg).padStart(3,'0')+'°')
 byId('avBall').style.transform='rotate('+f.roll+'rad) translateY('+Math.max(-17,Math.min(17,f.tilt*62))+'%)'
 const up=touch?'Стик на себя':'↓  Нос вверх',down=touch?'Стик от себя':'↑  Нос вниз'
 let cue='',alarm=false
 if(game.cam.autopilot)cue='Автопилот  ·  Курс 090° на «Маяк»'
 else if(f.warning){cue=(f.stalled?'Сваливание':'Критический угол атаки')+'  ·  '+down;alarm=true}
 else if(f.air&&f.ias>46&&f.flaps){cue=touch?'Убери закрылки':'X  Убери закрылки';alarm=true}
 else if(!f.air){
  if(f.gs<.6&&f.touched)cue=touch?'Нажми E, чтобы выйти':'E  Заглушить двигатель'
  else if(f.touched)cue=touch?'Газ −  ·  Тормоз':'S  Убери газ  ·  Пробел  Тормози'
  else if(speed>=90)cue=up+'  ·  Отпусти при отрыве'
  else if(lined&&abs(offset)<14&&along<5&&along> -315)cue='Полный газ  ·  Подними нос на 90 км/ч'
  else cue=touch?'Газ +  ·  Стик влево и вправо для руления':'W / S  Газ  ·  A / D  Руль  ·  Пробел  Тормоз'
 }else if(onFinal){
  const angle=atan2(altitude,Math.max(1,along+(mainland?115:75)))*180/PI
  const target=mainland?3.3:3.75
  const path=angle>target+.5?'Выше глиссады':angle<target-.5?'Ниже глиссады':'На глиссаде'
  cue=altitude<2.5?'Выравнивай  ·  Немного на себя, газ до нуля':path+'  ·  '+(abs(offset)<1.2?'На оси':'Ось '+(offset>0?'слева ':'справа ')+round(abs(offset))+' м')
 }else if(f.air&&f.climb< -4&&agl<26){cue='Быстрое снижение  ·  '+up;alarm=true}
 else if(f.air&&agl<22&&f.climb>0)cue='Набор  ·  Держи 105–120 км/ч'
 else if(f.air){
  const dx=(mainland?2780:201)-f.x,dz=(mainland?100:161)-f.z
  cue='Аэродром  ·  '+String(angle(atan2(dx,-dz))).padStart(3,'0')+'°  ·  '+round(hypot(dx,dz))+' м'
 }
 write('avCue',cue);byId('avCue').classList.toggle('alarm',alarm)
 write('avName',(game.training?'Тренировка':'Аврора S-2')+'  /  '+(mainland?'Маяк · 09':'Остров · 18 / 36'))
 write('avHelp',f.wind>.1?'Ветер с севера '+f.wind.toFixed(1)+' м/с':touch?'Обзор — справа':'V  Вид   ·   F  По курсу   ·   X  Закрылки')
}
