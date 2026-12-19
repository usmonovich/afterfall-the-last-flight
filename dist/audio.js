export function soundscape(opts){
 let ac,out,buf,wind,water,fire,rain,drum,chirp=0,pop=0,motor,hum
 function noise(freq,gain,secs=0,type='lowpass',q=.53){
  const o=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain()
  o.buffer=buf;o.loop=true;f.type=type;f.frequency.value=freq;f.Q.value=q
  const now=ac.currentTime
  g.gain.value=gain
  o.connect(f).connect(g).connect(out);o.start(now,Math.random()*3)
  if(secs){g.gain.exponentialRampToValueAtTime(.0001,now+secs);o.stop(now+secs)}
  return g.gain
 }
 function tone(hz,end,gain,duration,delay=0){
  const at=ac.currentTime+delay,o=ac.createOscillator(),g=ac.createGain()
  o.frequency.setValueAtTime(hz,at);o.frequency.exponentialRampToValueAtTime(end,at+duration*.78)
  g.gain.setValueAtTime(.00001,at);g.gain.linearRampToValueAtTime(gain,at+duration*.13);g.gain.exponentialRampToValueAtTime(.00001,at+duration)
  o.connect(g).connect(out);o.start(at);o.stop(at+duration)
 }
 function volume(){
  if(out)out.gain.setTargetAtTime(opts.sound?opts.volume:0,ac.currentTime,.12)
 }
 function start(){
  try{
   if(!ac){
    ac=new (window.AudioContext||window.webkitAudioContext)();out=ac.createGain();out.gain.value=0;out.connect(ac.destination)
    buf=ac.createBuffer(1,ac.sampleRate*4,ac.sampleRate)
    const d=buf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1
    motor=ac.createGain();motor.gain.value=0;motor.connect(out)
    hum=[1,2,3.05].map((k,i)=>{
     const osc=ac.createOscillator(),amp=ac.createGain()
     osc.type=i===0?'triangle':'sine';amp.gain.value=[.55,.29,.13][i]
     osc.connect(amp).connect(motor);osc.start();return {osc,k}
    })
    wind=noise(410,.13);noise(1600,.023,0,'bandpass');water=noise(1050,.01);fire=noise(3200,.001,0,'bandpass')
    rain=noise(3400,.0001,0,'highpass',.3);drum=noise(900,.0001,0,'bandpass',.6)
   }
   ac.resume().catch(()=>{});volume()
  }catch{}
 }
 function mix(cam,t){
  if(!ac||!opts.sound)return
  const at=ac.currentTime,k=Math.max(0,Math.min(1,(-cam.z-2)/13))
  if(cam.motor){
   const proximity=cam.flying?1:1/(1+Math.hypot(cam.x-158,cam.z-86)/13)
   for(const {osc,k} of hum)osc.frequency.setTargetAtTime(k*(32+51*cam.motor+1.5*Math.sin(12*t)),at,.044)
   motor.gain.setTargetAtTime(cam.motor*proximity*(.47+.052*Math.sin(t*28)),at,.07)
  }else if(motor.gain.value>.0001)motor.gain.setTargetAtTime(0,at,.06)
  const storm=cam.storm||0,roof=cam.indoor?1:0
  wind.setTargetAtTime(.145+.06*Math.sin(t*.34)+.03*Math.cos(t*1.31)+storm*(.2+.09*Math.sin(t*.53))*(1-.6*roof),at,.24)
  // Rain hisses outside; under a roof it is a softer drumming overhead.
  rain.setTargetAtTime(.0001+storm*.19*(1-.75*roof),at,.3);drum.setTargetAtTime(.0001+storm*.12*roof,at,.3)
  water.setTargetAtTime(.012+k*(.155+.065*Math.sin(t*1.71)+.035*Math.sin(t*2.13)),at,.18)
  let heat=cam.fire?Math.max(0,1-Math.hypot(cam.x+6,cam.z+2)/7):0
  fire.setTargetAtTime(.127*heat,at,.14)
  if(heat&&t>pop){pop=t+.06+.36*Math.random();noise(1500+Math.random()*2400,heat*.32,.024,'bandpass')}
  if(t>chirp&&storm<.4){
   chirp=t+2+Math.random()*6
   const f=1830+Math.random()*1110
   for(let j=0;j<3+Math.random()*3;j++)tone(f*(1+Math.random()*.2),f*(j%2?.81:1.5),.022,.112+Math.random()*.078,.17*j)
  }
 }
 function effect(kind,v){
  if(!ac||!opts.sound)return
  if(kind==='pulse'){tone(78,36,.43,.27);tone(68,32,.28,.21,.31);noise(630,.16,1.44,'bandpass');noise(91,.23,2.5)}
  if(kind==='step'){noise(270+Math.random()*130,v*.75,.195);noise(2200,.16*v,.155,'bandpass',.8)}
  if(kind==='wood'){tone(190,74,.18*v,.16);noise(620,.43*v,.116)}
  if(kind==='ball')tone(157,52,.31*v,.23)
  if(kind==='release')noise(770,.45*v,.28)
  if(kind==='splash'){noise(2600,v*.45,.7);noise(374,v*.85,.76)}
  if(kind==='gull'){tone(1650,980,.06*v,.42);tone(1500,900,.05*v,.38,.45);tone(1420,820,.04*v,.34,.86)}
  if(kind==='crow'){for(let j=0;j<2+Math.random()*2;j++){tone(520,380,.07*v,.22,.32*j);noise(900,.05*v,.2,'bandpass',2)}}
  if(kind==='wings'){for(let j=0;j<6;j++)noise(500+Math.random()*300,.18*v,.05+.02*j,'bandpass',.7)}
  if(kind==='song'){const f=2100+Math.random()*900;for(let j=0;j<5;j++)tone(f*(1+(j%2)*.18),f*(j%3?1.3:.8),.03*v,.1,.13*j)}
  if(kind==='bell'){for(const d of [0,.16])tone(2350,2330,.09*v,.9,d),tone(3180,3160,.04*v,.6,d)}
  if(kind==='ratchet'){noise(4900,.16*v,.052,'highpass');tone(1390,710,.08*v,.045)}
  if(kind==='lock'){tone(870,212,.17*v,.1);noise(1250,.29*v,.14);tone(1540,637,.1*v,.065,.084)}
  if(kind==='pour'){noise(860,.44*v,.46,'bandpass');noise(2890,.12*v,.4,'bandpass');tone(190,345,.12*v,.093)}
  if(kind==='tick'){noise(4200,.05*v,.02,'highpass',1)}
  if(kind==='bump'){tone(140,60,.25*v,.18);noise(700,.25*v,.12,'lowpass',1)}
  if(kind==='plop'){tone(420,180,.2*v,.14);noise(1800,.2*v,.25,'bandpass')}
  if(kind==='thunder'){noise(1900,.28*v,.35,'bandpass',.7);noise(160,.9*v,3.8);noise(70,.7*v,5.2);noise(420,.25*v,2.4,'lowpass',1.2)}
  if(kind==='card')[587,740,880,1175].forEach((hz,i)=>tone(hz,hz,.092,.84,.09*i))
 }
 return {start,volume,effect,mix,quiet(){motor?.gain.setTargetAtTime(0,ac.currentTime,.04)},suspend(){ac?.suspend().catch(()=>{})}}
}
