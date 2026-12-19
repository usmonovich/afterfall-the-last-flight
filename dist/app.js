import {workPanel} from './work-ui.js'
import {groups,groupOf,project,practice,unlocked,missionStart,rehearsal,goalLabel} from './missions.js'
import {setupPanel,flightPanel,lesson} from './flight-ui.js'
import {soundscape} from './audio.js'
const $=id=>document.getElementById(id),icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>'
import {initial,get,latest,put,validate,prefs,readPrefs} from './saves.js'
import {goals,chapter,goalChapter,mission,names,pages,scenes,intro,boundaries,nature,species,flora,side,sidePages,extra,lateEpisodes} from './story.js'
let touch=matchMedia('(pointer:coarse)').matches
const opts=readPrefs({sound:true,volume:.55,q:touch?1:3,rays:true,bob:true,sensitivity:1,timeScale:1,scale:1,adaptive:true,view:'first'})
const sound=soundscape(opts),home=$('home'),modal=$('dialog'),content=$('content'),hud=$('hud'),world=$('world'),film=$('film'),gallery=$('gallery')
let game,active=false,tab='',drag=null,stickID=null,tipTimer,wasLock=false,locking=false,changed=false,lastMessage,chapterTimer,guideTimer,started=false,preview=0,playingIntro=false,token=0,loading=false,menuContext=false,hide=false,previousChapter
const pad=n=>String(n).padStart(2,'0'),clock=h=>pad(Math.floor(h))+':'+pad(Math.floor(h%1*60))
const chapterName=i=>i<3?names[i]:i===3?'Аэродромы':i===4?names[13]:i===5?names[16]:names[19]
const loc=(x,z)=>Math.abs(x-10)<4&&Math.abs(z-7)<4?'Метеостанция':x>182?'Взлётная полоса':x>141&&z>71&&z<115?'Ангар B':z>=96&&z<=256&&x<78&&x> -62?'Ангар A':z<16?'Побережье':z<64?'Посёлок':'Сосновый лес'
const levels=['Исследователь','Выживший','Реализм']
const choice=(cmd,label,sub='')=>'<button class="choice" data-go="'+cmd+'"><span>'+label+(sub?'<small>'+sub+'</small>':'')+'</span><b>›</b></button>'
const line=(a,b)=>'<div class="row"><span>'+a+'</span><span>'+b+'</span></div>'
function settings(){
 $('sound').innerHTML=icon(opts.sound&&opts.volume?'volume':'mute')
 $('sound').setAttribute('aria-pressed',String(opts.sound));prefs(opts);sound.volume()
}
settings()
setupPanel($('avionics'))
const workUI=workPanel(()=>game,()=>pause())
const ui={
 station(j,exercise){
  if(j&&!hud.classList.contains('servicing')){
   wasLock=locking=hide=false;drag=null;stickID=null
   if(active)hud.hidden=false
   if(document.pointerLockElement)document.exitPointerLock()
   $('stick').firstElementChild.style.transform=''
   $('guide').style.opacity=0
  }
  workUI(j,exercise,touch)
 },
 debrief(){queueMicrotask(()=>{if(active&&game.report)pause('result')})},
 tip(msg,held){
  if(game?.flight().f.on)return
  if(msg!==lastMessage){lastMessage=msg;$('tip').textContent=msg;$('tip').hidden=!msg}
  $('toss').hidden=!held
 },
 notice(msg,ms=3700){clearTimeout(tipTimer);$('notice').textContent=msg;$('notice').hidden=false;tipTimer=setTimeout(()=>$('notice').hidden=true,ms)},
 chapter(title){
  const i=names.indexOf(title)
  $('chapter').innerHTML='<small>'+(i>=0&&i<3?'ЭПИЗОД '+['I','II','III'][i]:i===13?'ЭПИЗОД 14':'ИССЛЕДОВАНИЕ')+'</small>'+title
  $('chapter').style.opacity=1;clearTimeout(chapterTimer);chapterTimer=setTimeout(()=>$('chapter').style.opacity=0,3200)
 },
 hud(s,cam,fps,stats,view){
  waypoint(s,view)
  const h=mission(s),i=chapter(s),code=i+'-'+h+pinned
  if(previousChapter!==code){
   previousChapter=code
   const pinGroup=groupOf(pinned)
   $('goal').innerHTML=pinned?'<strong>◇ '+(names[pinGroup]||'Природа острова')+'</strong>'+groups[pinGroup].find(g=>g[0]===pinned)[1]:'<strong>'+(i<3?'Эпизод '+pad(i+1)+' · ':'')+chapterName(i)+'</strong>'+(h===0?'Осмотритесь и найдите источник пресной воды.':h<0?'Все доступные цели выполнены':goals[h][1])
  }
  if(game.exercise&&!cam.flying){
   const label=(s.flags[game.exercise]?'Готово · ':'Практика · ')+goalLabel(game.exercise)
   if($('goal').textContent!==label)$('goal').textContent=label
  }
  let angle=(Math.round(cam.yaw*180/Math.PI)%360+360)%360,txt=['С','СВ','В','ЮВ','Ю','ЮЗ','З','СЗ'][Math.round(angle/45)%8]+'  '+String(angle).padStart(3,'0')+'°  ·  '+clock(cam.hour)
  const piloting=!!cam.flying
  hud.classList.toggle('piloting',piloting)
  if(piloting)flightPanel(game,touch)
  else if($('compass').textContent!==txt)$('compass').textContent=txt
  hud.classList.toggle('flying',!!game?.seated())
  for(const k of ['health','water','food','stamina']){let n=Math.ceil(s[k]);if($(k).style.width!==n+'%'){$(k).style.width=n+'%';$(k+'N').textContent=n}}
  const air=cam.air??1,show=cam.under||air<1,el=$('air')
  if(el.hidden===show)el.hidden=!show
  if(show){const n=Math.ceil(air*10),txt='<i></i>'.repeat(n)+'<i class="pop"></i>'.repeat(10-n);if(el.dataset.n!==String(n)){el.dataset.n=n;el.innerHTML=txt}}
  {const n=Math.round(cam.wet||0),el=$('wet'),show=n>4&&!cam.under;if(el.hidden===show)el.hidden=!show;if(show){const txt='Одежда мокрая · '+n+'%';if(el.textContent!==txt)el.textContent=txt}}
  if(game.cpu)world.classList.toggle('under',!!cam.under)
  if(!$('debug').hidden)$('debug').textContent=(game.cpu?'Canvas':'WebGL 2')+'  '+fps+' FPS\n'+stats[0]+' × '+stats[1]+'   '+stats[2]+' вызовов\n'+loc(cam.x,cam.z)+'\n'+[cam.x,cam.y,cam.z].map(x=>x.toFixed(2)).join('  ')
 },
 read(title,text){
  const summary=(text||'').replace(/<br.*$/,'').split(/(?<=[.!?])\s/)[0]
  const excerpt=summary.startsWith('«')&&!summary.includes('»')?summary.replace(/[.!?]$/,'')+'…»':summary
  ui.notice(title+(excerpt&&excerpt.length<115?' · '+excerpt:'')+'　[J] Дневник',4100)
 },
 credits(text){
  const s=game.snapshot(),f=s.flags,goalsSide=[...Object.values(side).flat(),...extra],done=goalsSide.filter(([k])=>f[k]).length,seen=species.filter(([t])=>f['seen:'+t]).length,mins=Math.floor((s.time||0)/60)
  const roll=[['AFTERFALL','The Last Flight · часть первая'],['Проект и разработка','usmonovich'],['Движок и графика','Three.js, собственные шейдеры воды, неба и погоды'],['Текстуры и небо','Poly Haven, CC0'],['Персонажи','на основе MakeHuman, CC0'],['Животные, рыбы и самолёты','созданы программно для этой игры'],['Звук','синтезируется в браузере'],['Шрифты','Manrope и Oswald, SIL Open Font License']]
  pause('credits','Конец первой части','<p>'+text+'</p><h3>Твоё путешествие</h3>'+line('Дней на острове',s.day)+line('Время в игре',(mins>=60?Math.floor(mins/60)+' ч ':'')+mins%60+' мин')+line('Побочные цели',done+' / '+goalsSide.length)+line('Виды в атласе природы',seen+' / '+species.length)+line('Поймано рыбы',f['caught:fishing']||0)+'<div class="roll">'+roll.map(([a,b])=>'<p><small>'+a+'</small>'+b+'</p>').join('')+'<p><small>Спасибо, что долетел</small><a target="_blank" rel="noopener" href="credits.txt">Материалы и лицензии</a></p></div>'+choice('resume','Остаться на острове','Сюжет пройден, остров остаётся открытым')+choice('home','Главное меню'))
 },
 dead(){pause('death','Силы на исходе','<p>Ты не пережил этот день.</p>'+choice('rebirth','Вернуться на берег','Сохранятся все находки и записи')+choice('load','Загрузить игру'))},
 fade(a){film.hidden=a<=0;film.querySelector('p').textContent='';film.style.background='rgba(0,0,0,'+a+')'},
 blink(f){
  let a=Math.max(0,1-f*3.9,.94-Math.abs(f-.32)*18,.8-Math.abs(f-.49)*19)
  film.style.background='rgba(0,0,0,'+a+')';world.style.filter=f>=1?'':'blur('+(1-f)**2*10+'px)'
  if(f>=1){film.hidden=true;playingIntro=false;hud.hidden=hide;hint()}
 }
}
$('stats').innerHTML=[['health','Здоровье','#f5aa89'],['water','Вода','#8dd7f3'],['food','Еда','#ffd598'],['stamina','Силы','#c1d497']].map(([k,t,c])=>'<label><div>'+t+' <em id="'+k+'N"></em></div><span><b id="'+k+'" style="background:'+c+'"></b></span></label>').join('')

function menuDust(){
 const canvas=$('dust'),c=canvas.getContext('2d')
 const points=Array.from({length:93},()=>[Math.random(),Math.random(),.25+Math.random(),Math.random()*6.29])
 function tick(t){
  if(home.hidden||document.hidden){setTimeout(()=>requestAnimationFrame(tick),450);return}
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
   if(canvas.width!==innerWidth||canvas.height!==innerHeight){canvas.width=innerWidth;canvas.height=innerHeight}
   c.clearRect(0,0,innerWidth,innerHeight);const u=t*.0004
   for(const [x,y,r,a] of points){
    c.fillStyle='rgba(255,222,143,'+(.3+.26*Math.sin(u*2+a))+')'
    c.beginPath();c.arc((x+.021*Math.sin(a+u))*innerWidth,((y+500-u*r*.018)%1)*innerHeight,r*1.14,0,6.29);c.fill()
   }
  }
  requestAnimationFrame(tick)
 }
 requestAnimationFrame(tick)
}
menuDust()
function pointer(){
 if(touch||!active||game.work||!world.requestPointerLock||document.pointerLockElement||locking)return
 try{
  locking=true
  const result=world.requestPointerLock()
  result?.catch(()=>{locking=false;hint()})
  setTimeout(()=>locking=false,650)
 }catch{locking=false}
}
function hint(){
 $('guide').innerHTML=touch?'Слева — ходьба · Справа — обзор':'<kbd>WASD</kbd> Идти　 '+(document.pointerLockElement?'Мышь — обзор':'Нажми на сцену для обзора мышью')+'　 <kbd>E</kbd> Действие　 <kbd>J</kbd> Подсказка　 <kbd>Esc</kbd> Пауза'
 $('guide').style.opacity=1;clearTimeout(guideTimer);guideTimer=setTimeout(()=>$('guide').style.opacity=0,11000)
}
function front(){
 pinned=pending='';heroWait=null
 if(active)freeze()
 token++;started=false;tab='';menuContext=true;playingIntro=false;film.hidden=modal.hidden=gallery.hidden=hud.hidden=true;home.hidden=$('tools').hidden=false;world.style.filter=''
 sound.suspend()
 const data=latest()
 const actions=[...(data?[['continue','Продолжить']]:[]),['new','Новая игра'],['school','Лётная школа'],['load','Загрузить игру'],['episodes','Эпизоды'],['journal','Дневник'],['achieve','Достижения'],['settings','Настройки'],['about','Об игре'],['exit','Выход']]
 $('nav').innerHTML=actions.map(([k,label],i)=>'<button data-go="'+k+'" class="'+(i?'':'hi')+'">'+label+'</button>').join('')
 const nav=$('nav')
 function mark(el){for(const b of nav.children)b.classList.toggle('hi',b===el)}
 nav.onpointerover=nav.onfocusin=e=>{if(e.target.tagName==='BUTTON')mark(e.target)}
 nav.onpointerleave=()=>mark(nav.firstChild)
}
function freeze(save=true){
 if(!active)return
 active=false;game.pause(save);hud.hidden=true;drag=null;stickID=null;locking=false;wasLock=false
 $('stick').firstElementChild.style.transform=''
 if(document.pointerLockElement)document.exitPointerLock()
}
function resume(){
 if(!game)return
 modal.hidden=home.hidden=$('tools').hidden=true;tab='';active=true;lastMessage=null
 hud.classList.toggle('touch',touch);hud.hidden=playingIntro||hide
 if(changed){game.refresh();changed=false}
 sound.start();game.play();document.activeElement?.blur()
 if(!playingIntro&&!game.work){pointer();hint()}
}
function pause(where='pause',title,html){freeze();menuContext=false;if(title)panel(where,title,html);else open(where)}
async function prepare(){
 if(loading)return false
 if(game){if(changed){game.refresh();changed=false}return true}
 loading=true;$('loading').hidden=false;modal.hidden=true
 try{
  const {create}=await import('./game.js').catch(async error=>{
   // A failed module URL can stay in the browser's module map until reload.
   if(!(error instanceof TypeError))throw error
   await wait(650)
   const retry=new URL('./game.js',import.meta.url)
   retry.searchParams.set('retry','1')
   return import(retry.href)
  })
  game=await create(opts,p=>$('loading').querySelector('progress').value=p,ui,sound)
  return true
 }catch(e){
  console.error(e);const why=String(e&&e.message||e).slice(0,160).replace(/[<>&]/g,'')
  panel('error','Не удалось загрузить мир','<p>Проверь соединение и обнови страницу.</p><p style="opacity:.55;font-size:.8em">'+why+'</p>'+choice('reload','Обновить'))
  return false
 }finally{loading=false;$('loading').hidden=true}
}
const wait=ms=>new Promise(r=>setTimeout(r,ms))
let heroWait=null
async function train(kind){
 pinned=pending=''
 sound.start()
 if(!await prepare())return
 started=true;playingIntro=false;menuContext=false;heroWait=null;hide=false;previousChapter=''
 $('chapter').style.opacity=0;$('notice').hidden=true
 game.train(kind)
 resume()
}
async function begin(data,newGame=false,target=''){
 sound.start()
 if(!await prepare())return
 home.hidden=modal.hidden=$('tools').hidden=gallery.hidden=true;started=true;menuContext=false;hide=false;previousChapter='';$('chapter').style.opacity=0;$('notice').hidden=true;tab=''
 if(!data.hero){pending=target;heroWait=[data,newGame];started=false;open('hero');return}
 pinned=target;pending='';game.restore(data,newGame);playingIntro=newGame
 if(!newGame){game.save();resume();return}
 film.hidden=false;film.style.background='#000';const text=film.querySelector('p')
 const ticket=++token
 for(let sentence of intro){
  if(token!==ticket)return
  text.textContent=sentence;text.style.opacity=1;sound.effect('pulse',1);sound.mix(game.cam,performance.now()/1000)
  await wait(2200);if(token!==ticket)return
  text.style.opacity=0;await wait(510)
 }
 if(token!==ticket)return
 text.textContent='';resume();film.style.background='#000';sound.effect('pulse',1)
 await wait(4100);if(token!==ticket||!playingIntro)return
 text.innerHTML='<span style="font:700 6vw Oswald">AFTERFALL</span><br>THE LAST FLIGHT';text.style.opacity=1
}
function skip(){
 if(!playingIntro)return
 token++;game.skip();film.querySelector('p').innerHTML='';if(!active)resume();else pointer()
}
// Mission viewer. The same canvas is used by both paused previews and the live game.
const viewer=$('viewer'),pin=$('beacon'),reduced=matchMedia('(prefers-reduced-motion:reduce)')
let shot=null,pinned='',pending=''
function marker(id,point){
 const el=$(id)
 el.hidden=!point
 if(!point)return
 el.style.left=point.x+'%';el.style.top=point.y+'%'
 const edge=point.angle!==null
 el.classList.toggle('edge',edge)
 el.style.setProperty('--angle',(point.angle||0)+'rad')
 if(el===pin){
  const txt=point.distance+' м'
  if(el.lastElementChild.textContent!==txt)el.lastElementChild.textContent=txt
 }
}
function waypoint(s,cam){
 if(pinned&&s.flags[pinned]){pinned='';previousChapter=''}
 if(!pinned||cam.flying){if(!pin.hidden)pin.hidden=true;return}
 const dest=game.destination(pinned,s,cam)
 if(!dest){pin.hidden=true;return}
 const point=project(cam,dest,innerWidth/innerHeight)
 marker('beacon',point.distance<2?null:point)
}
function card([key,label,hint],s,detail=false){
 const done=s.flags[key]
 return '<button data-go="spot-'+key+'" class="entry '+(done?'done':'')+'"><b>'+(done?'✓':'◇')+'</b><span>'+label+(detail&&!done&&hint?'<small>'+hint+'</small>':'')+'</span>'+icon('play')+'</button>'
}
function choose(idx){
 const s=shot,group=groups[s.j]
 s.i=(idx+group.length)%group.length
 const [key,label,hint]=group[s.i]
 s.key=key;s.frame=game.scene(key);s.time=0;s.last=0;s.angle=0;s.zoom=1;s.drag=null
 const allowed=unlocked(s.j,s.data),done=s.data.flags[key],demo=s.origin==='school'||rehearsal(key,s.data)
 s.target=!done&&allowed&&key!=='bow'&&pinned!==key
 $('viewChapter').textContent=(s.j<20?pad(s.j+1)+'  /  '+names[s.j]:'Природа острова')+(demo?'   ·   Практика без сохранения':'   ·   Сюжет')
 $('viewName').textContent=label
 $('viewHint').textContent=hint||''
 $('viewPage').textContent=pad(s.i+1)+' / '+pad(group.length)
 $('viewNext').hidden=$('viewPrev').hidden=group.length<2
 $('viewSteps').innerHTML=group.map(([q,t],i)=>'<button aria-label="'+t+'" aria-pressed="'+(i===s.i)+'" data-idx="'+i+'" class="'+(s.data.flags[q]?'done':'')+'"></button>').join('')
 $('viewGo').textContent=key===pinned?'Убрать метку':s.target?'Показать путь':started?'Вернуться в игру':s.fresh?'Начать игру':'Продолжить игру'
 $('viewStart').textContent=demo?'Начать практику':'Начать задание'
 $('viewStart').hidden=!!(started&&game.flight().f.on&&s.origin!=='school')
 if(s.origin==='school')$('viewGo').textContent='К упражнениям'
 else if(started&&game.exercise)$('viewGo').textContent='Вернуться в практику'
 world.classList.toggle('under',game.cpu&&key==='sunken')
 viewer.classList.toggle('sky',!!practice[key])
 drawShot(performance.now())
}
function drawShot(now){
 const s=shot
 if(!s)return
 s.time+=s.last?Math.min(.15,(now-s.last)/1000):0;s.last=now
 const target=s.frame(reduced.matches?.85:s.time,s.angle,s.zoom)
 marker('reticle',practice[s.key]?null:target)
}
function previewTick(now){
 if(!shot)return
 if(!document.hidden&&!reduced.matches&&now-shot.last>=(game.cpu?66:32))drawShot(now)
 shot.raf=requestAnimationFrame(previewTick)
}
async function showMission(id){
 if(shot||loading||playingIntro)return
 const j=groupOf(id)
 if(j<0)return
 const origin=tab,scroll=modal.scrollTop
 if(active)freeze(false)
 if(!await prepare())return
 shot={j,origin,scroll,id,...missionStart(started&&!game.exercise?game.snapshot():latest())}
 tab='';home.hidden=modal.hidden=hud.hidden=$('tools').hidden=true
 viewer.hidden=false
 $('viewBack').textContent='‹　'+({school:'Лётная школа',episodes:'Эпизоды',journal:'Дневник',achieve:'Достижения'}[origin]||'В игру')
 choose(groups[j].findIndex(g=>g[0]===id))
 shot.raf=requestAnimationFrame(previewTick)
 $('viewBack').focus({preventScroll:true})
}
function leaveShot(action=''){
 const s=shot
 if(!s)return
 cancelAnimationFrame(s.raf);shot=null;viewer.hidden=true;world.classList.toggle('under',!!(started&&game.cpu&&game.cam.under))
 if(action==='start')return playMission(s.key,s.data,s.origin==='school')
 if(s.origin==='school')action=''
 if(action==='go'&&started&&game.exercise){resume();return}
 if(action==='go'){
  const target=s.target?s.key:''
  if(!started)return begin(s.data,s.fresh,target)
  pinned=target;previousChapter='';resume();return
 }
 if(s.origin){
  if(!started)home.hidden=$('tools').hidden=false
  open(s.origin)
  modal.scrollTop=s.scroll
  content.querySelector('[data-go="spot-'+s.id+'"]')?.focus({preventScroll:true})
 }else resume()
}
$('viewBack').onclick=()=>leaveShot()
$('viewGo').onclick=()=>leaveShot('go')
$('viewStart').onclick=()=>leaveShot('start')
function playMission(id,data,force=false){
 const demo=force||rehearsal(id,data)
 if(!demo&&!data.hero){
  home.hidden=$('tools').hidden=true
  heroWait=[data,false,id];started=false;open('hero');return
 }
 sound.start()
 started=true;menuContext=false;playingIntro=false;hide=false;heroWait=null;previousChapter=''
 $('chapter').style.opacity=0;$('notice').hidden=true
 pinned=id
 game.launch(id,data,force)
 resume()
 if(!game.work&&!game.training)ui.notice((demo?'Практика · Без сохранения　':'')+goalLabel(id),3300)
}

$('viewNext').onclick=()=>choose(shot.i+1)
$('viewPrev').onclick=()=>choose(shot.i-1)
$('viewSteps').onclick=e=>{if(e.target.dataset.idx!==undefined)choose(+e.target.dataset.idx)}
viewer.onpointerdown=e=>{
 if(!shot||e.target.closest('button'))return
 viewer.setPointerCapture(e.pointerId)
 shot.drag={x:e.clientX,y:e.clientY,a:shot.angle,z:shot.zoom}
}
viewer.onpointermove=e=>{
 const d=shot?.drag
 if(!d)return
 shot.angle=Math.max(-.75,Math.min(.75,d.a+(e.clientX-d.x)*.004))
 shot.zoom=Math.max(.6,Math.min(1.36,d.z+(e.clientY-d.y)*.003))
 if(reduced.matches)drawShot(performance.now())
}
viewer.onpointerup=viewer.onlostpointercapture=viewer.onpointercancel=()=>{if(shot)shot.drag=null}
viewer.onwheel=e=>{
 e.preventDefault()
 shot.zoom=Math.max(.6,Math.min(1.36,shot.zoom+e.deltaY*.0006))
 if(reduced.matches)drawShot(performance.now())
}
$('goal').onclick=()=>{
 if(!active||game.training)return
 const id=game.exercise||pinned||goals[mission(game.state)]?.[0]
 if(id)showMission(id)
 else pause('journal')
}


function panel(where,title,html,wide=false){
 tab=where;modal.hidden=false;modal.scrollTop=0;$('title').textContent=title
 modal.firstElementChild.classList.toggle('wide',wide)
 content.innerHTML=html;$('back').hidden=tab==='death'
}
function back(){
 if(tab==='death')return
 if(started&&game.report){if(tab==='result')front();else open('result');return}
 if(tab==='school'&&!started){front();return}
 if(tab==='pause'||tab==='read'||tab==='credits'||tab==='map'||tab==='inventory'||tab==='journal'||tab==='episodes'||tab==='health'||tab==='skills'||tab==='atlas'){if(started){resume();return}}
 if(started&&game.state.health<=0){ui.dead();return}
 if(menuContext||!started)front()
 else open('pause')
}
const actions=[['resume','Вернуться в игру'],['save','Сохранить игру'],['load','Загрузить игру'],['journal','Дневник'],['map','Карта'],['inventory','Рюкзак'],['atlas','Атлас природы'],['build','Поставить укрытие'],['hero','Персонаж и вид'],['episodes','Эпизоды'],['settings','Настройки'],['controls','Управление'],['home','Главное меню']]
function open(k){
 const s=started?game.snapshot():latest()||initial(),i=chapter(s),h=mission(s)
 const p=(title,text,wide)=>panel(k,title,text,wide)
 if(k==='school'){
  p('Лётная школа', '<p>«Аврора» S-2 · Сюжетные сохранения останутся без изменений.</p>'+
   choice('spot-repair','Аврора · От ремонта до взлёта','Установи три детали, заправь самолёт и запусти двигатель. Можно начать с руления или сразу на полосе.')+
   choice('fly-taxi','01　Руление','Выйди из ангара B, у дороги поверни направо. На полосе снова направо, курс 180°.')+
   choice('fly-roll','02　Взлёт и полёт','Дай полный газ. На 90 км/ч плавно подними нос и отпусти управление при отрыве.')+
   choice('fly-final','03　Посадка на острове','Штиль, полоса 18. На высоте 2 м слегка подними нос, убери газ и тормози после касания.')+
   choice('fly-wind','04　Заход на «Маяк»','ВПП 09, дождь. Компенсируй снос вправо небольшим доворотом влево.')+
   '<p>'+(touch?'Стик управляет рулём, тангажом и креном. Газ и тормоз справа.':'W / S — газ, A / D — руль, ↓ / ↑ — нос вверх и вниз, ← / → — крен, X — закрылки, пробел — тормоз, V — вид, Esc — пауза.')+'</p>')
  return
 }
 if(k==='result'&&game?.report){
  const {landing:d,axis,reason}=game.report
  const success=reason==='Посадка на полосу'
  const note=success?(d.descent<1.25&&axis<3?'Мягкое касание у оси':d.descent<2.3?'Уверенное касание':'Жёсткое касание'):'Попробуй ещё раз. Сюжетное сохранение не изменилось.'
  p(reason,'<p>'+note+'</p>'+(d?line('Скорость касания',Math.round(d.speed*3.6)+' км/ч')+line('Вертикальная скорость','−'+d.descent.toFixed(2)+' м/с')+line('Отклонение от оси',axis.toFixed(1)+' м')+line('Крен при касании',Math.abs(d.bank*180/Math.PI).toFixed(1)+'°'):'')+
   choice('fly-'+game.training,'Повторить')+choice('school','Выбрать упражнение')+choice('home','Главное меню'))
  return
 }
 if(k==='pause'&&game.exercise){
  const task=game.training?lesson(game.training):game.work?.kind==='refuel'?'Заправка':game.work?.kind==='start'?'Запуск двигателя':goalLabel(game.exercise)
  p('Практика','<p>'+task+' · Сюжетное сохранение не меняется.</p>'+choice('resume','Продолжить')+choice('retryPractice',game.exercise==='repair'?'Начать с ремонта':'Начать заново')+choice('toScene','К сцене задания')+choice('home','Главное меню'))
  return
 }
 if(k==='pause'&&game.work){
  p('Пауза',choice('resume','Продолжить работу')+choice('stopService','Выйти к самолёту')+choice('home','Главное меню'))
  return
 }
 if(k==='pause'&&game.training){
  p('Пауза','<p>Лётная школа · '+lesson(game.training)+'</p>'+choice('resume','Вернуться в кабину')+choice('fly-'+game.training,'Начать заново')+choice('school','Выбрать упражнение')+choice('settings','Настройки')+choice('controls','Управление')+choice('home','Главное меню'))
  return
 }
 if(k==='pause')p('Пауза','<p>День '+s.day+' · '+clock(s.hour)+'　 '+loc(s.x,s.z)+'</p>'+actions.map(a=>choice(...a)).join(''))
 if(k==='new')p('Новая игра','<p>Выбери сложность. '+(latest()?'Предыдущее автосохранение будет скопировано в отдельную ячейку.':'Сложность влияет на скорость голода, жажды и потери здоровья.')+'</p>'+levels.map((n,j)=>choice('start'+j,n,['Больше времени на исследование','Обычный расход воды и еды','Нехватка припасов быстрее отнимает здоровье'][j])).join(''))
 if(k==='load'||k==='save'){
  let slots=k==='load'?['auto','1','2','3','prev','bak1','bak2']:['1','2','3']
  let rows=''
  for(let slot of slots){
   let a=get(slot);if(!a&&k==='load')continue
   rows+=choice((k==='load'?'read-':'write-')+slot,({auto:'Автосохранение',prev:'Прошлая игра',bak1:'Копия 1',bak2:'Копия 2'})[slot]||'Ячейка '+slot,a?'День '+a.day+' · '+chapterName(chapter(a))+' · '+new Date(a.date).toLocaleString('ru-RU'):'Пусто')
  }
  p(k==='load'?'Загрузить игру':'Сохранить игру',(rows||'<p>Сохранений пока нет.</p>')+((latest()||started)?choice('export','Скачать сохранение'):'')+choice('import','Импортировать из файла'))
 }
 if(k==='episodes'){
  p('Эпизоды','<p>Выбери эпизод, чтобы осмотреть место и пролистать цели. Просмотр не меняет ход игры.</p><div class="episodes">'+names.map((n,j)=>{
   const list=groups[j],count=list.filter(([flag])=>s.flags[flag]).length,locked=!unlocked(j,s)
   const id=(list.find(([key])=>!s.flags[key])||list[0])[0]
   return '<button data-go="spot-'+id+'" class="episode '+(locked?'locked':'')+'"><div class="pic" style="background-position:'+(j%4*100/3)+'% '+Math.floor(j/4)*25+'%"><span>'+icon('play')+'Смотреть</span></div><div class="body"><span class="badge">'+pad(j+1)+'　'+(count===list.length?'Пройден':locked?'Закрыт':count?'В процессе':'Доступен')+'</span><strong>'+n+'</strong><p>'+scenes[j]+'</p><small>'+Math.round(count/list.length*100)+'%　 Цели '+count+' / '+list.length+'　 '+Math.floor((s.times[lateEpisodes[j]?goalChapter(goals.findIndex(g=>g[0]===list[0][0])):j]||0)/60)+' мин</small></div></button>'
  }).join('')+'</div>',true)
 }
 if(k==='journal'||k==='achieve'){
  let list=k==='journal'?goals.slice(boundaries[i],boundaries[i+1]):goals
  let txt=k==='journal'?'<span class="badge">'+chapterName(i)+'</span><p>'+(h<0?'Маршрут завершён. Можно продолжать исследовать мир.':goals[h][2])+'</p>':''
  const rows=arr=>arr.map(g=>card(g,s,k==='journal'&&arr!==list)).join('')
  txt+=rows(list)
  txt+='<h3>Побочные эпизоды</h3>'+Object.entries(side).map(([j,arr])=>'<div class="entry"><em>'+names[j]+'</em></div>'+rows(arr)).join('')
  if(s.flags.strip||i>=4||k==='achieve')txt+='<h3>На аэродроме</h3>'+rows(extra)
  txt+='<h3>Природа острова</h3>'+rows(nature)
  if(k==='journal'&&(s.flags.aurora||s.flags.seat||s.flags.strip)){
   const f=s.flags
   txt+='<h3>Аврора S-2</h3>'+line('Детали',[f.battery,f.altimeter,f.wingtip].filter(Boolean).length+' / 3')+line('Правое крыло',f.repair?'Восстановлено':f.aurora?'Повреждено':'Не осмотрено')+line('Приборная панель',f.repair?'Есть питание':'Отключена')+line('Двигатель',f.engine?'Проверен':'Не проверен')+line('Завалы на полосе',[f.clear0,f.clear1,f.clear2].filter(Boolean).length+' / 3 убрано')
  }
  if(k==='journal')txt+='<h3>Полевые записи</h3>'+Object.entries({...sidePages,...pages}).filter(([q])=>s.flags[q.replace('sign_','sign:')]).map(([,text])=>'<p>'+text+'</p>').join('')+(!s.time?'<p>Первые записи появятся после пробуждения.</p>':'')
  p(k==='journal'?'Дневник':'Достижения',txt)
 }
 if(k==='hero'){
  const cur=started?game.state.hero:''
  p('Персонаж',(started?'<p>Сейчас: '+(cur==='f'?'женщина':cur==='m'?'мужчина':'не выбран')+'. Вид: '+(game.view()==='third'?'от третьего лица':'от первого лица')+'. Переключение вида · V</p>':'<p>Кем ты очнёшься на берегу? Выбор можно поменять позже в меню паузы.</p>')+
   choice('heroF','Женщина','Молодая, спортивная, тёмные волосы собраны в хвост')+choice('heroM','Мужчина','Высокий, атлетичного сложения, короткая стрижка')+
   (started?choice('viewFirst','Вид от первого лица')+choice('viewThird','Вид от третьего лица','Камера за спиной персонажа · нужна видеокарта с WebGL'):''))
 }
 if(k==='inventory')p('Рюкзак',line('Сухие ветки',s.wood)+line('Ягоды',s.berries+' порц.')+line('Рыба',(s.fish||0)+' шт.')+line('Мясо дичи',(s.meat||0)+' порц.')+line('Лук',s.flags.bow?'Есть':'Нет')+line('Стрелы',(s.arrows||0)+' шт.')+line('Удочка',s.flags.rod?'Есть':'Нет')+line('Фонарь',s.flags.van?'Есть':'Нет')+(s.berries?choice('eat','Съесть ягоды'):'')+(s.flags.bow?choice('craftarrows','Смастерить стрелы','Одна ветка · до четырёх стрел'):choice('craftbow','Смастерить лук','Две сухие ветки · лук и шесть стрел'))+choice('build','Поставить укрытие','Нужно три ветки и ровная площадка'))
 if(k==='health')p('Самочувствие',[['Здоровье',s.health],['Сытость',s.food],['Вода',s.water],['Запас сил',s.stamina]].map(([n,v])=>line(n,Math.ceil(v)+' / 100')).join('')+'<p>Еда и вода заканчиваются быстрее во время бега. Сон восстанавливает здоровье.</p>')
 if(k==='skills')p('Навыки',[['Поиск воды','water'],['Собирательство','food'],['Устройство укрытия','shelter'],['Готовка','cook'],['Осмотр самолёта','aurora'],['Ремонт планера','repair']].map(([n,v])=>line(n,s.flags[v]?'Освоено':'Не освоено')).join('')+[['Рыбалка','caught:fishing'],['Охота','caught:game']].map(([n,v])=>{const c=s.flags[v]||0;return line(n,(!c?'Новичок':c<5?'Ученик':c<15?'Умелый':'Мастер')+' · '+c)}).join('')+line('Наблюдение за природой',species.filter(([t])=>s.flags['seen:'+t]).length+' / '+species.length+' видов')+'<p>Каждая пойманная рыба и добыча повышают шанс на успех.</p>')
 if(k==='atlas')p('Атлас природы','<p>Виды, которые ты встретил на острове. Подходи пригнувшись, так звери подпускают ближе.</p>'+species.map(([t,n,d])=>{const seen=s.flags['seen:'+t],c=s.flags['caught:'+t];return '<div class="entry '+(seen?'done':'')+'"><b>'+(seen?'✓':'?')+'</b>'+(seen?n:'Ещё не встречен')+(seen?'<small>'+d+(c?' Добыто: '+c+'.':'')+'</small>':'')+'</div>'}).join('')+'<h3>Растения</h3>'+flora.map(([t,n,d])=>{const seen=s.flags['flora:'+t];return '<div class="entry '+(seen?'done':'')+'"><b>'+(seen?'✓':'?')+'</b>'+(seen?n:'Ещё не описано')+(seen?'<small>'+d+'</small>':'')+'</div>'}).join(''),true)
 if(k==='controls')p('Управление',[['Задание из сцены','Enter · начать'],['Совмещение деталей','Мышь · WASD · стрелки'],['Работать · выйти','Держать E · F'],['Показать цель в мире','I · нажать на цель'],['Листать цели · назад','← → · Esc'],['Ходьба и обзор','WASD · мышь / стрелки'],['Бег · прыжок · присесть','Shift · Пробел · Ctrl'],['В воде: всплыть · нырнуть','Пробел · X или Ctrl'],['Действие · взять предмет','E'],['Собрать ветку в рюкзак','F'],['Запуск S-2 · выйти из кресла','E · F'],['Повторить проверку двигателя','R'],['Полёт: газ · руль на земле','W/S · A/D'],['Полёт: нос вниз / вверх · крен','↑ ↓ · ← →'],['Полёт: тормоз · вид · заглушить','Пробел · V · E'],['Закрылки · взгляд по курсу','X · F'],['Скорость воздушная / путевая','IAS / GS'],['Высота над поверхностью · вертикальная скорость','РВ · V/S'],['Бросить · положить','ЛКМ или Q · G'],['Приблизить взгляд','ПКМ / Z'],['Вращение · расстояние','R · колесо мыши'],['Рюкзак · укрытие','Tab · B'],['Дневник · карта · эпизоды','J · M · P'],['Атлас природы','N'],['Лук: достать · убрать','T'],['Лук: натянуть · выстрелить','Зажать ЛКМ · отпустить'],['Удочка: закинуть · подсечь','E у воды'],['Велосипед: сесть · слезть · звонок','E · E · R'],['Велосипед: педали · тормоз · руль','W · S · A/D или мышь'],['Фонарь · здоровье · навыки','L · H · K'],['Вид от первого / третьего лица','V'],['Скрыть интерфейс · снимок','U · C'],['Показать FPS · пауза','F3 · Esc'],['Геймпад: ходьба · обзор','Левый · правый стик'],['Геймпад: прыжок · присесть · действие','A · B · X'],['Геймпад: вид · ветка в рюкзак · лук','Y · LB · RB'],['Геймпад: бросок или выстрел · прицел','RT · LT'],['Геймпад в кабине: газ + · газ −','RT · LT'],['Закрылки · руль направления','B · крестовина ← →'],['Геймпад: бег · дневник · пауза','Нажать левый стик · Back · Start'],['Геймпад: фонарь · положить · укрытие · R','Крестовина ↑ ↓ ← →']].map(([a,b])=>line(a,b)).join('')+'<p>Если захват мыши недоступен, зажми левую кнопку и веди по сцене. На сенсорном экране в кабине появляются кнопки «Газ +», «Газ −» и «Тормоз».</p>')
 if(k==='settings'){
  const select=(label,id,list,values)=>'<label class="option">'+label+'<select data-opt="'+id+'">'+list.map((l,i)=>'<option value="'+values[i]+'" '+(opts[id]===values[i]?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'
  const range=(label,id,max)=>'<label class="option">'+label+'<input data-opt="'+id+'" type="range" min="'+(id==='volume'?0:.25)+'" max="'+max+'" step=".05" value="'+opts[id]+'"></label>'
  const check=(n,id)=>'<label class="option">'+n+'<input data-opt="'+id+'" type="checkbox" '+(opts[id]?'checked':'')+'></label>'
  p('Настройки',select('Графика','q',['Минимальная','Низкая','Средняя','Высокая','Ультра','Кино'],[0,1,2,3,4,5])+select('Разрешение','scale',['65%','80%','100%','125%'],[.65,.8,1,1.25])+check('Автоподбор разрешения','adaptive')+check('Лучи и блики','rays')+check('Покачивание камеры','bob')+range('Чувствительность','sensitivity',2.5)+select('Ход времени','timeScale',['× 0,5','× 1','× 3','× 10'],[.5,1,3,10])+check('Звуки мира','sound')+range('Громкость','volume',1)+choice('full','Полный экран')+(game?.cpu?'<p>WebGL 2 недоступен. Включена программная графика с пониженным разрешением.</p>':''))
 }
 if(k==='map'){p('Карта побережья','<canvas width="740" height="620" id="chart"></canvas><p>Стрелка показывает твоё положение. За границей схемы она остаётся у края.</p>');chart(s)}
 if(k==='about')p('Об игре','<p>Падение оборвало связь с другими континентами. На море больше нет кораблей. Где-то на другом берегу остались мои друзья.</p><p>AFTERFALL · The Last Flight　'+(document.querySelector('.footer span')?.textContent||'')+'</p><p>Сюжет проходится до конца: пробуждение на берегу, посёлок, два аэродрома, ремонт «Авроры», учебные полёты и последний перелёт на восток. Шесть побочных эпизодов можно проходить в любое время. На острове живут косули, зайцы, белки, птицы, в море рыбы и акулы. Есть рыбалка, охота с луком, атлас природы, велосипед, смена дня и ночи, грозы и мокрая одежда, которую сушат у костра. Можно играть мужчиной или женщиной, от первого или третьего лица. Поддерживаются клавиатура с мышью, сенсорный экран и геймпад. Авиационные сцены и охота вымышлены и упрощены.</p><p><a target="_blank" rel="noopener" href="credits.txt">Материалы и лицензии</a></p>')
 if(k==='exit')p('AFTERFALL','<p>Можно закрыть вкладку. До встречи на побережье.</p>'+choice('home','В главное меню'))
}

function chart(s){
 const c=$('chart').getContext('2d'),X=x=>169+x*2.15,Y=z=>98+z*2.15
 c.fillStyle='#d9c8a2';c.fillRect(0,0,740,620)
 c.fillStyle='#8ba2a2';c.beginPath();c.moveTo(0,0)
 for(let i=0;i<=740;i+=2)c.lineTo(i,58+Math.sin(i*.082)*6)
 c.lineTo(740,0);c.fill()
 c.lineWidth=1;c.strokeStyle='#594e3b27'
 for(let i=0;i<750;i+=36){c.beginPath();c.moveTo(i,0);c.lineTo(i,620);c.moveTo(0,i);c.lineTo(740,i);c.stroke()}
 c.fillStyle='#223c43';c.font='bold 17px Arial';c.fillText('О К Е А Н',340,34);c.fillText('С ↑',673,40)
 c.lineWidth=5;c.strokeStyle='#816a4b';c.beginPath();c.moveTo(X(0),Y(4));c.lineTo(X(0),Y(s.flags.road?96:24))
 if(s.flags.van){c.moveTo(X(0),Y(64));c.lineTo(X(201),Y(64))}
 c.stroke()
 const point=(x,z,title,dx=11,dy=6)=>{c.fillStyle='#3c4236';c.beginPath();c.arc(X(x),Y(z),5,0,7);c.fill();c.fillText(title,X(x)+dx,Y(z)+dy)}
 point(10,7,'Метеостанция')
 if(s.flags.water)point(0,-4,'Родник',-92,-4)
 if(s.flags.food)point(-6,-2,'Костёр',-92,20)
 if(s.flags.van||s.flags.road){point(2,37,'Фургон',-86,0);point(10,53,'Архив')}
 if(s.flags.shelter)point(s.items.shelter[0],s.items.shelter[2],'Укрытие',12,27)
 if(s.flags.van||s.flags.airbus||s.z>94){c.strokeRect(X(-62),Y(96),301,344);point(-30,108,'Книги');point(-7,149,'Трап A380')}
 if(s.flags.van||s.flags.aurora||s.x>130){point(158,89,'Ангар B',-75,21);c.fillRect(X(201),Y(8),13,513);point(201,141,'Полоса',21,3)}
 if(s.flags.repair||s.flags.strip)for(const [j,z] of [45,76,108].entries())if(!s.flags['clear'+j])point(201,z,'Завал '+(j+1),21,5)
 c.translate(Math.max(15,Math.min(725,X(s.x))),Math.max(15,Math.min(605,Y(s.z))));c.rotate(s.yaw);c.beginPath();c.moveTo(0,-14);c.lineTo(-10,10);c.lineTo(0,5);c.lineTo(10,10);c.closePath();c.fillStyle='#af331f';c.fill()
}
async function tour(){
 if(!await prepare())return
 preview=0;home.hidden=modal.hidden=true;gallery.hidden=false
 const v=++token
 let last=-100
 function tick(t){
  if(v!==token||gallery.hidden)return
  if(t-last>40){
   last=t;game.preview(preview,t/1000)
   $('caption').textContent=['Ангар A  /  Airbus A380','Ангар B  /  Аврора S-2','Побережье','Пассажирский салон','Старая полоса','Кабина  /  Аврора S-2'][preview]
  }
  requestAnimationFrame(tick)
 }
 requestAnimationFrame(tick)
}
$('next').onclick=()=>preview=(preview+1)%6;$('prev').onclick=()=>preview=(preview+5)%6
const full=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{ui.notice('Браузер не разрешил полноэкранный режим')}}
$('expand').onclick=full
document.onfullscreenchange=()=>$('expand').innerHTML=icon(document.fullscreenElement?'small':'full')
$('sound').onclick=()=>{opts.sound=!opts.sound;if(opts.sound)sound.start();settings()}
$('back').onclick=back;$('skip').onclick=skip
content.oninput=e=>{
 let id=e.target.dataset.opt;if(!id)return
 opts[id]=e.target.type==='checkbox'?e.target.checked:Number(e.target.value);settings();changed=true
}
document.addEventListener('click',e=>{
 const k=e.target.closest('[data-go]')?.dataset.go;if(!k||loading)return
 if(k.startsWith('spot-'))return showMission(k.slice(5))
 if(k==='retryPractice')return playMission(game.exercise,latest()||initial(),true)
 if(k==='toScene'){const key=game.exercise;front();open('episodes');return showMission(key)}
 if(k==='stopService'){game.key('KeyF',true);game.key('KeyF',false);return resume()}
 if(k==='home')return front()
 if(k.startsWith('fly-'))return train(k.slice(4))
 if(k==='reload')return location.reload()
 if(k==='preview')return tour()
 if(k==='resume')return resume()
 if(k==='full')return full()
 if(k==='rebirth'&&game.exercise)return playMission(game.exercise,latest()||initial(),true)
 if(k==='rebirth'){const s=game.snapshot();return begin({...s,...{x:0,z:4,ground:0,health:90,water:55,food:55,hour:7,day:s.day+1}})}
 if(k==='continue')return begin(latest())
 if(k.startsWith('start')){
  if(latest())put('prev',latest())
  return begin(initial(+k.at(-1)),true)
 }
 if(k==='heroF'||k==='heroM'){
  const h=k==='heroF'?'f':'m'
  if(heroWait){const [d,n,id]=heroWait;heroWait=null;if(id)return playMission(id,{...d,hero:h});return begin({...d,hero:h},n,pending)}
  if(started){game.setHero(h);open('hero');return}
  return
 }
 if(k==='viewFirst'||k==='viewThird'){if(started){game.setView(k==='viewThird'?'third':'first');prefs(opts);resume()}return}
 if(k.startsWith('read-'))return begin(get(k.split('-')[1]))
 if(k.startsWith('write-')){
  const slot=k.at(-1)
  if(get(slot))return panel('overwrite','Заменить сохранение?',choice('confirm'+slot,'Сохранить в ячейку '+slot)+choice('save','Отмена'))
  game.save(slot);open('load');return
 }
 if(k.startsWith('confirm')){game.save(k.at(-1));open('load');return}
 if(k==='export'){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(started?game.snapshot():latest())],{type:'application/json'}));a.download='Afterfall-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2500);return
 }
 if(k==='import')return $('import').click()
 if(k==='craftbow'||k==='craftarrows'){if(started){const m=game.craft(k==='craftbow'?'bow':'arrows');open('inventory');content.insertAdjacentHTML('afterbegin','<p class="note">'+m+'</p>')}return}
 if(k==='eat'){game.eat();open('inventory');return}
 if(k==='build'){resume();game.key('KeyB',true);game.key('KeyB',false);return}
 open(k)
})
$('import').onchange=async e=>{
 try{
  const f=e.target.files[0];if(!f||f.size>500000)throw Error()
  const a=validate(JSON.parse(await f.text()));if(!a)throw Error()
  if(latest())put('prev',latest());put('auto',a);begin(a)
 }catch{panel('error','Файл не распознан',choice('load','К сохранениям'))}
 e.target.value=''
}

$('pauseBtn').onclick=()=>pause();$('atlas').onclick=()=>pause('map')
$('use').onclick=()=>game.interact();$('toss').onclick=()=>{if(!game.bow())game.release(true)};$('toss').onpointerdown=()=>{if(game.bow())game.pull(true)};$('toss').onpointerup=$('toss').onpointercancel=()=>{if(game.drawing())game.pull(false)};$('leap').onclick=()=>game.jump()
document.addEventListener('pointerlockchange',()=>{
 locking=false
 if(document.pointerLockElement){wasLock=true;if(active)hint();else document.exitPointerLock()}
 else if(wasLock){wasLock=false;if(active)pause()}
})
document.addEventListener('pointerlockerror',()=>{locking=false;if(active)hint()})
document.addEventListener('mousemove',e=>{if(active&&document.pointerLockElement&&!touch)game.turn(e.movementX,e.movementY)})
world.oncontextmenu=e=>e.preventDefault()
let zoomFinger=null
world.onpointerdown=e=>{
 if(!active)return
 if(e.pointerType==='touch'){touch=true;hud.classList.add('touch');if(drag){zoomFinger=e.pointerId;game.aim(true);return}}
 if(e.button===2){game.aim(true);return}
 if(e.button!==0)return
 if(game.bow()){game.pull(true);if(!document.pointerLockElement){world.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,total:0,bow:true}}return}
 if(document.pointerLockElement){if(game.held())game.release(true);else game.interact();return}
 world.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,total:0}
}
world.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId||!active||document.pointerLockElement)return
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y,k=touch?2.14:1.4
 game.turn(dx*k,dy*k);drag.total+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY
}
window.addEventListener('pointerup',e=>{
 if(!active)return
 if(e.button===2||e.pointerId===zoomFinger){game.aim(false);zoomFinger=null}
 if(e.button===0&&game.drawing())game.pull(false)
 if(drag?.id===e.pointerId){
  if(drag.total<6&&!touch&&!drag.bow){if(game.held())game.release(true);else game.interact();pointer()}
  drag=null
 }
})
world.onpointercancel=()=>{drag=null;game?.aim(false)}
const stick=$('stick')
stick.onpointerdown=e=>{stickID=e.pointerId;stick.setPointerCapture(e.pointerId);stick.onpointermove(e)}
stick.onpointermove=e=>{
 if(stickID!==e.pointerId)return
 const r=stick.getBoundingClientRect(),x=e.clientX-r.left-61,y=e.clientY-r.top-61,m=Math.max(41,Math.hypot(x,y))
 game.stick.x=x/m;game.stick.y=y/m;stick.firstElementChild.style.transform='translate('+x*36/m+'px,'+y*36/m+'px)'
}
stick.onpointerup=stick.onpointercancel=()=>{stickID=null;game.stick.x=game.stick.y=0;stick.firstElementChild.style.transform=''}
$('pack').onclick=()=>game.interact(true)
world.onwheel=e=>{if(active)game.wheel(e.deltaY)}
window.onkeydown=e=>{
 if(e.metaKey||e.altKey||loading||e.repeat)return
 const key=e.code
 if(shot){
  if(key==='Enter'&&!$('viewStart').hidden&&(e.target===$('viewBack')||e.target===document.body))leaveShot('start')
  else if(key==='Escape'||key==='KeyI')leaveShot()
  else if(key==='ArrowLeft'||key==='ArrowRight')choose(shot.i+(key==='ArrowRight'?1:-1))
  else if(key==='Space'&&e.target===document.body)leaveShot('go')
  else return
  e.preventDefault();return
 }
 if(playingIntro){if(['Escape','Space','Enter'].includes(key)){e.preventDefault();skip()}return}
 if(!gallery.hidden){
  if(key==='Escape')front()
  if(key==='ArrowLeft')$('prev').click()
  if(key==='ArrowRight')$('next').click()
  return
 }
 const tabs={KeyM:'map',KeyJ:'journal',KeyH:'health',KeyK:'skills',Tab:'inventory',KeyP:'episodes',KeyN:'atlas'}
 if(!active){
  if(tab&&(key==='Escape'||tabs[key]===tab)){e.preventDefault();back();return}
  if(!tab&&['ArrowDown','ArrowUp'].includes(key)){
   const list=[...$('nav').children],cur=list.indexOf(document.activeElement)
   list[(cur+(key==='ArrowDown'?1:-1)+list.length)%list.length].focus()
  }
  return
 }
 e.preventDefault()
 if(game.work){
  if(key==='Escape')return pause()
  game.key(key,true);return
 }
 if(key==='KeyI')return $('goal').click()
 if(key==='Escape')return pause()
 if(tabs[key]&&!game.training)return pause(tabs[key])
 if(key==='F3')$('debug').hidden=!$('debug').hidden
 if(key==='KeyU')hud.hidden=hide=!hide
 if(key==='KeyC')game.photo()
 game.key(key,true)
 if(key==='KeyV'&&!game.training)prefs(opts)
}
window.onkeyup=e=>{if(active)game.key(e.code,false)}
window.onresize=()=>{game?.refresh();if(shot)drawShot(performance.now())}
window.onblur=()=>{if(active&&!playingIntro)pause()}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active&&!playingIntro)pause()})
window.onpagehide=()=>{if(active)game.save()}
// Gamepad (standard mapping). Buttons are fed through the keyboard handlers, so the pause menu,
// journal and every game key behave exactly as on a keyboard. Left stick walks or flies, right
// stick looks around, the triggers throw or shoot on foot and set the throttle in the cockpit.
{
 const fake=code=>({code,repeat:false,preventDefault(){}})
 const pad={0:'Space',1:'ControlLeft',2:'KeyE',3:'KeyV',4:'KeyF',5:'KeyT',8:'KeyJ',9:'Escape',10:'ShiftLeft',12:'KeyL',13:'KeyG',14:'KeyB',15:'KeyR'}
 let was=[],moved=false,polling=false,last=0
 const dead=v=>Math.abs(v)<.16?0:(v-Math.sign(v)*.16)/.84
 function poll(now){
  const g=[...(navigator.getGamepads?.()||[])].find(p=>p&&p.connected)
  if(!g){polling=false;was=[];return}
  const dt=Math.min(.05,(now-(last||now))/1000);last=now
  const down=g.buttons.map(b=>b.pressed||b.value>.5)
  const press=i=>down[i]&&!was[i],lift=i=>!down[i]&&was[i]
  if(!active){
   if(shot){if(press(1)||press(9))leaveShot();else if(press(0))leaveShot($('viewStart').hidden?'go':'start');else if(press(14))choose(shot.i-1);else if(press(15))choose(shot.i+1)}
   else if(!gallery.hidden){if(press(1)||press(9))window.onkeydown(fake('Escape'));if(press(14))window.onkeydown(fake('ArrowLeft'));if(press(15))window.onkeydown(fake('ArrowRight'))}
   else if(tab){if(press(1)||press(9))window.onkeydown(fake('Escape'))}
   else{
    if(press(12))window.onkeydown(fake('ArrowUp'));if(press(13))window.onkeydown(fake('ArrowDown'))
    if(press(0)&&document.activeElement?.tagName==='BUTTON')document.activeElement.click()
    if(press(9))$('nav').firstElementChild?.click()
   }
  }else if(game){
   for(const [i,code] of Object.entries(pad)){if(press(i))window.onkeydown(fake(code));if(lift(i))window.onkeyup(fake(code))}
   const flying=game.seated()
   if(flying){
    if(game.flight().f.on){
     if(press(1))game.key('KeyX',true)
     if(press(14)||lift(14))game.key('KeyA',!!down[14])
     if(press(15)||lift(15))game.key('KeyD',!!down[15])
    }
    if(press(7))game.key('KeyW',true);if(lift(7))game.key('KeyW',false)
    if(press(6))game.key('KeyS',true);if(lift(6))game.key('KeyS',false)
   }else{
    if(press(6))game.aim(true);if(lift(6))game.aim(false)
    if(press(7)){if(game.bow())game.pull(true);else if(game.held())game.release(true);else game.interact()}
    if(lift(7)&&game.drawing())game.pull(false)
   }
   const x=dead(g.axes[0]||0),y=dead(g.axes[1]||0)
   if(stickID===null&&(x||y||moved)){game.stick.x=x;game.stick.y=y;moved=!!(x||y)}
   const lx=dead(g.axes[2]||0),ly=dead(g.axes[3]||0)
   if(lx||ly)game.turn(lx*Math.abs(lx)*720*dt,ly*Math.abs(ly)*560*dt)
  }
  was=down;requestAnimationFrame(poll)
 }
 window.addEventListener('gamepadconnected',()=>{if(!polling){polling=true;last=0;requestAnimationFrame(poll)}})
}
// Cockpit buttons on touch screens: throttle up and down, wheel brake.
for(const [id,code] of [['flapBtn','KeyX'],['viewBtn','KeyV'],['leftPedal','KeyA'],['rightPedal','KeyD'],['gasUp','KeyW'],['gasDown','KeyS'],['brake','Space']]){
 const b=$(id),up=()=>game?.key(code,false)
 b.onpointerdown=e=>{e.preventDefault();game?.key(code,true)};b.onpointerup=b.onpointercancel=b.onpointerleave=up
}
front()
