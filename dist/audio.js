export function soundscape(opts){
 let ac,out,buf,wind,water,fire,chirp=0,pop=0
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
    wind=noise(410,.13);noise(1600,.023,0,'bandpass');water=noise(1050,.01);fire=noise(3200,.001,0,'bandpass')
   }
   ac.resume().catch(()=>{});volume()
  }catch{}
 }
 function mix(cam,t){
  if(!ac||!opts.sound)return
  const at=ac.currentTime,k=Math.max(0,Math.min(1,(-cam.z-2)/13))
  wind.setTargetAtTime(.145+.06*Math.sin(t*.34)+.03*Math.cos(t*1.31),at,.24)
  water.setTargetAtTime(.012+k*(.155+.065*Math.sin(t*1.71)+.035*Math.sin(t*2.13)),at,.18)
  let heat=cam.fire?Math.max(0,1-Math.hypot(cam.x+6,cam.z+2)/7):0
  fire.setTargetAtTime(.127*heat,at,.14)
  if(heat&&t>pop){pop=t+.06+.36*Math.random();noise(1500+Math.random()*2400,heat*.32,.024,'bandpass')}
  if(t>chirp){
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
  if(kind==='tick'){noise(4200,.05*v,.02,'highpass',1)}
  if(kind==='bump'){tone(140,60,.25*v,.18);noise(700,.25*v,.12,'lowpass',1)}
  if(kind==='plop'){tone(420,180,.2*v,.14);noise(1800,.2*v,.25,'bandpass')}
  if(kind==='card')[587,740,880,1175].forEach((hz,i)=>tone(hz,hz,.092,.84,.09*i))
 }
 return {start,volume,effect,mix,suspend(){ac?.suspend().catch(()=>{})}}
}
