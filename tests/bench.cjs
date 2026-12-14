// Optional offline timing harness. Install @napi-rs/canvas for this test only.
const {createCanvas,Image}=require('@napi-rs/canvas')
const {resolve}=require('node:path'),{writeFileSync,readFileSync}=require('node:fs')
const dir=resolve(process.argv[2]||'dist'), shots=process.env.SHOTS
process.chdir(dir)
Object.assign(globalThis,{document:{createElement(){const c=createCanvas(2,2);c.style={};return c}},Image,innerWidth:1280,innerHeight:720,devicePixelRatio:1})
const noop=()=>{},now=()=>performance.now()
;(async()=>{
 const {textures,world}=await import(dir+'/land.js')
 const {renderer}=await import(dir+'/render.js')
 const start=now(),tex=await textures(noop),built=now(),map=world(tex,noop),end=now()
 map.splashes=[]
 const host={replaceChildren(c,f){host.f=f}}
 const opts={q:2,rays:true,scale:process.env.FIXED?.5265:1,adaptive:!process.env.FIXED}
 const r=renderer(map,host,opts)
 if(!r.cpu)throw Error('This benchmark needs the software path')
 console.log('Textures, geometry, renderer (ms)',[built-start,end-built,now()-end].map(Math.round))
 const cam={x:0,y:1.64,z:4,yaw:0,pitch:-.09,fov:68,fire:false,lamp:false,hour:7.5,clear:()=>true}
 const scenes=[['coast',0,1.64,4,0,-.09],['road',0,1.64,18,3.1415,-.04],['hangar',-8,3.2,122,2.69,.14],['cabin',9.14,6.95,156,3.14159,-.14],['aurora',153,1.77,81,2.58,-.06],['shore',0,1.66,-12,.07,-.1]]
 if(process.env.HUT)scenes.splice(0,scenes.length,['room',10.1,2.09,5.3,2.46,-.12],['window',10.1,2.09,5.3,-1.57,-.12])
 const air=!!process.env.FLIGHT
 if(air)scenes.splice(0,scenes.length,['roll',201,5.2,10,Math.PI,-.18],['turn',124,78,85,-.9,-.44],['final',201,23,-300,Math.PI,-.16],['east',2350,17,100,Math.PI/2,-.1])
 const plane=map.crafts[0],tip=map.items.find(it=>it.name==='Законцовка «Авроры»')
 const {flight}=await import(dir+'/flight.js')
 tip.offset=[tip.root.x-plane.root.x,tip.root.y-plane.root.y,tip.root.z-plane.root.z];plane.riders=[tip]
 const fly=flight(plane,{ground:()=>0,boxes:plane.boxes})
 if(air)Object.assign(cam,{flying:true,flags:{repair:true,clear0:true,clear1:true,clear2:true}})
 let avg=0,p95=0
 for(const [name,x,y,z,yaw,pitch] of scenes){
  if(air){
   Object.assign(fly.f,{x:x+Math.sin(yaw)*16,z:z-Math.cos(yaw)*16,y:y-5.2,rot:-yaw,roll:name==='turn'?.37:0})
   fly.pose(0)
  }
  let samples=[]
  const enter=now()
  r.draw({...cam,x,y,z,yaw,pitch},1,true)
  const first=now()-enter
  if(shots){
   const pic=createCanvas(r.canvas.width,r.canvas.height),ctx=pic.getContext('2d')
   ctx.drawImage(r.canvas,0,0);ctx.drawImage(host.f,0,0,pic.width,pic.height)
   writeFileSync(shots+'-'+name+'.jpg',pic.toBuffer('image/jpeg',90))
  }
  for(let i=0;i<Number(process.env.FRAMES||32);i++){
   const t=now()
   r.draw({...cam,x,y,z:z-i*.018,yaw:yaw+Math.sin(i*.1)*.135,pitch},2+i/60)
   if(i>=5)samples.push(now()-t)
  }
  samples.sort((a,b)=>a-b)
  if(samples.length){
   const med=samples[Math.floor(samples.length*.5)]
   avg+=med;p95+=samples[Math.floor(samples.length*.95)]
   console.log(name,r.stats().slice(0,2).join('×'),'first p50 p95 ms', [first,med,samples[Math.floor(samples.length*.95)]].map(x=>x.toFixed(1)).join(' / '))
  }
 }
 console.log('Mean of medians ms', (avg/scenes.length).toFixed(1),'mean p95 ms',(p95/scenes.length).toFixed(1),'RSS MB',Math.round(process.memoryUsage().rss/1e6))
})().catch(e=>{console.error(e);process.exitCode=1})
