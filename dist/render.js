import {graphics,sunlight} from './gpu.js'
import {kernel} from './software.js'
import * as T from './three.js'
import {cabins,clamp,sin,cos,hyp,abs,min,max,TAU} from './land.js'
const vec=(...v)=>new T.Vector3(...v)
function pixels(img,w=img.width,h=img.height){
 const can=document.createElement('canvas');can.width=w;can.height=h
 const ctx=can.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(img,0,0,w,h)
 const data=new Uint32Array(ctx.getImageData(0,0,w,h).data.buffer)
 can.width=can.height=1
 return {w,h,data}
}
function levels(img,compact=false){
 let w=img.width,h=img.height
 if(compact&&w>=1024&&h>=1024){w>>=1;h>>=1}
 const list=[pixels(img,w,h)]
 while(w>2&&h>2){w>>=1;h>>=1;list.push(pixels(img,w,h))}
 return list
}
const sz=2048,rate=sz/128
function* bake(groups,light,textures,ox,oz,map){
 for(let i=0;i<map.length;i+=262144){map.fill(-12,i,i+262144);yield}
 const dx=light.x/light.y,dz=light.z/light.y
 // The hot inner loop stays out of the generator. Clip each scanline to the
 // three half spaces before stamping, particularly for long hangar trusses.
 function stamp(at,length,e,f,v,t,a,b,i,j,m){
  let left=0,right=length
  if(length>22){
   if(v>0)left=max(left,-e/v);else if(v<0)right=min(right,-e/v);else if(e<0)return
   if(t<0)left=max(left,f/t);else if(t>0)right=min(right,f/t);else if(f<0)return
   if(t>v)left=max(left,(e+f-1)/(t-v));else if(t<v)right=min(right,(e+f-1)/(t-v));else if(e+f>1)return
   left=Math.ceil(left);right=Math.floor(right)
   e+=left*v;f-=left*t
  }
  if(left>right)return
  const a0=a[i+1],a1=a[i+4]-a0,a2=a[i+7]-a0
  let y=a0+a1*e+a2*f,step=a1*v-a2*t
  for(let h=left;h<=right;h++,e+=v,f-=t,y+=step){
   const d=1-e-f
   if(e<-.000001||f<-.000001||d<-.000001||y<=map[at+h])continue
   if(m){
    const xx=Math.floor((b[j]*d+b[j+2]*e+b[j+4]*f)*m.w)&(m.w-1),yy=Math.floor((b[j+1]*d+b[j+3]*e+b[j+5]*f)*m.h)&(m.h-1)
    if(m.data[yy*m.w+xx]>>>24<99)continue
   }
   map[at+h]=y
  }
 }
 for(let g of groups.values()){
  if(g.rotor||g.fine||g.interior||g.dynamic||g.mat==='sand'||g.mat==='soil'||g.mat==='asphalt'||g.mat.startsWith('pine'))continue
  const {center:p,radius:r0}=g.bounds
  if(abs(p.x-p.y*dx+ox-64)>64+r0*Math.sqrt(1+dx*dx)||abs(p.z-p.y*dz+oz-64)>64+r0*Math.sqrt(1+dz*dz))continue
  const a=g.xyz,b=g.uv,alpha=g.leaves||g.mat==='net',m=alpha?textures[g.mat][1]:null
  for(let i=0,j=0;i<a.length;i+=9,j+=6){
   if(i%2304===0)yield
   if(a[i+1]<.08&&a[i+4]<.08&&a[i+7]<.08)continue
   let x=(a[i]-a[i+1]*dx+ox)*rate,y=(a[i+2]-a[i+1]*dz+oz)*rate
   let X=(a[i+3]-a[i+4]*dx+ox)*rate,Y=(a[i+5]-a[i+4]*dz+oz)*rate
   let U=(a[i+6]-a[i+7]*dx+ox)*rate,V=(a[i+8]-a[i+7]*dz+oz)*rate
   const x0=max(0,Math.ceil(min(x,X,U))),x1=min(sz-1,Math.floor(max(x,X,U))),y0=max(0,Math.ceil(min(y,Y,V))),y1=min(sz-1,Math.floor(max(y,Y,V)))
   let l=X-x,t=Y-y,r=U-x,v=V-y,det=l*v-r*t
   if(x0>x1||y0>y1||abs(det)<.01)continue
   l/=det;t/=det;r/=det;v/=det
   for(let k=y0;k<=y1;k++){
    if(x1-x0>160&&(k-y0)%24===0)yield
    let e=(x0-x)*v-(k-y)*r,f=(k-y)*l-(x0-x)*t
    stamp(k*sz+x0,x1-x0,e,f,v,t,a,b,i,j,m)
   }
  }
 }
 return {map,dx,dz,ox,oz,test(x,y,z){
  const u=(x-dx*y+ox)*rate,v=(z-dz*y+oz)*rate
  if(u<0||v<0||u>=sz||v>=sz)return 1
  return map[(v|0)*sz+(u|0)]>y+.067?0:1
 }}
}
function occlusion(land){
 // Soft local contact shadows for the ground, cabin floors and porch.
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1024
 const c=canvas.getContext('2d');c.fillStyle='white';c.fillRect(0,0,1024,1024);c.translate(512,512);c.scale(16,16)
 function blot(x,z,w,h,amount){
  c.save();c.translate(x,z);c.scale(w,h)
  const grd=c.createRadialGradient(0,0,0,0,0,1)
  grd.addColorStop(0,'rgba(0,0,0,'+amount+')');grd.addColorStop(.52,'rgba(0,0,0,'+amount*.52+')');grd.addColorStop(1,'rgba(0,0,0,0)')
  c.fillStyle=grd;c.fillRect(-1,-1,2,2);c.restore()
 }
 for(const b of land.solid){
  if(abs(b.x0)>45||abs(b.z0)>45||b.step||b.lo>1||b.hi<.14)continue
  let w=b.x1-b.x0,h=b.z1-b.z0
  blot(b.x0+w/2,b.z0+h/2,w*.76+.4,h*.76+.4,.49)
 }
 for(const [x,z,r] of land.trees)if(abs(x)<38&&abs(z)<38)blot(x,z,r*4.3,r*4.3,.59)
 blot(-6,-2,2,2,.64)
 return canvas
}
export function renderer(land,host,settings){
 const canvas=document.createElement('canvas'),fx=document.createElement('canvas')
 fx.style.cssText='position:absolute;inset:0;pointer-events:none'
 const ctx=fx.getContext('2d')
 const camera=new T.PerspectiveCamera(68,1,.045,1250)
 camera.rotation.order='YXZ'
 let gl
 try{
  const context=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'})
  if(context)gl=new T.WebGLRenderer({canvas,context,alpha:false,antialias:true})
 }catch{}
 host.replaceChildren(canvas,fx)
 const cpu=!gl
 const ao=occlusion(land)
 const tex={},G={tex,land,canvas,camera,gl,settings,fx,ao}
 if(cpu)G.contact=pixels(ao).data
 for(let [name,img] of Object.entries(land.tex)){
  if(name==='sky'){if(cpu)tex.sky=[pixels(img,3072,816)];continue}
  if(cpu||/^(net|spray|leaf|pine\d|shrub\d)$/.test(name))tex[name]=levels(img,cpu&&settings.q<2)
 }
 // Cabins have openings only on the porch wall. Keep a margin around the
 // door and windows and fall back to the whole world whenever any can be seen.
 const portals=cabins.map(([x,z,sign])=>new T.Box3(vec(x+3*sign-.16,.36,z-3.24),vec(x+3*sign+.16,2.89,z+3.24)))
 const frustum=new T.Frustum(),vp=new T.Matrix4()
 G.room=0
 function roomAt(cam){
  for(let i=0;i<cabins.length;i++){
   const [x,z]=cabins[i]
   if(abs(cam.x-x)>2.75||abs(cam.z-z)>3.21||cam.y<.65||cam.y>3.18)continue
   frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
   if(!frustum.intersectsBox(portals[i]))return i+1
  }
  return 0
 }
 const engine=cpu?software(G):graphics(G)
 // On the fallback path the decoded mip atlas replaces the original DOM images.
 if(cpu)for(const name of Object.keys(land.tex))delete land.tex[name]
 let job,spare,anchorX,anchorZ,anchorHour,serial=0,ratio=1
 G.sun=vec()
 function sunshine(x,z,hour,snap=false){
  const angle=(hour-6)*Math.PI/13
  G.sun.set(-.57*cos(angle),max(.23,sin(angle)*1.16),-1).normalize()
  G.warm=.09+.91*(1-clamp((G.sun.y-.21)*1.85))
  // The WebGL path already owns two shadow maps. Far above the roofs,
  // the CPU map would only test whether the sun is behind a building.
  if(G.shadow&&G.cam?.flying&&G.cam.y>48&&!snap)return
  const moved=max(abs(x-anchorX),abs(z-anchorZ)),jump=abs(hour-anchorHour)
  const immediate=!G.shadow||(!G.cam?.flying&&(moved>59||jump>1.1))
  if(immediate||(!job&&(moved>26||jump>.125))){
   anchorX=x;anchorZ=z;anchorHour=hour
   spare??=new Float32Array(sz*sz)
   job=bake(land.batches,G.sun.clone(),tex,64-Math.round(x),64-Math.round(z),spare)
  }
  if(!job)return
  const deadline=performance.now()+1.55
  do{
   const result=job.next()
   if(result.done){
    spare=G.shadow?.map;G.shadow=result.value;job=null;G.hour=++serial
    break
   }
  }while(immediate||snap||performance.now()<deadline)
 }
 function dimensions(){
  const target=cpu?[350,485,585,670,745,825]:[620,820,1070,1390,1710,2130]
  const scale=min(devicePixelRatio||1.2,target[settings.q]*(settings.scale||1)/Math.sqrt(innerWidth*innerHeight/1.65))
  G.w=max(1,Math.floor(innerWidth*scale*ratio));G.h=max(1,Math.floor(innerHeight*scale*ratio))
 }
 function update(){
  ratio=1;G.limited=false;dimensions()
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
  const overlayScale=cpu?min(1,760/innerWidth,620/innerHeight):1
  fx.width=Math.ceil(innerWidth*overlayScale);fx.height=Math.ceil(innerHeight*overlayScale)
  engine.resize()
 }
 sunshine(0,4,7.5,true);update()
 const dust=Array.from({length:cpu?96:240},()=>[Math.random()*19-9.5,Math.random()*6,Math.random()*19-9.5,Math.random()*TAU])
 const p=vec()
 let flare=0
 function overlay(cam,t){
  let w=fx.width,h=fx.height
  ctx.clearRect(0,0,w,h)
  const show=(x,y,z)=>{
   p.set(x,y,z).applyMatrix4(camera.matrixWorldInverse)
   if(p.z>-.05)return null
   const depth=-p.z
   p.applyMatrix4(camera.projectionMatrix)
   return [(p.x*.5+.5)*w,(.5-.5*p.y)*h,depth]
  }
  function halo(x,y,r,rgb,strength){
   const grd=ctx.createRadialGradient(x,y,0,x,y,r)
   grd.addColorStop(0,'rgba('+rgb+','+strength+')');grd.addColorStop(.24,'rgba('+rgb+','+strength*.46+')');grd.addColorStop(1,'rgba('+rgb+',0)')
   ctx.fillStyle=grd;ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  ctx.globalCompositeOperation='lighter'
  const dir=G.light?.sun||G.sun,eye=camera.position
  let screen=show(eye.x+dir.x,eye.y+dir.y,eye.z+dir.z),exposure=0
  if(!G.room&&screen&&settings.rays&&G.day>.21&&(G.cam?.storm||0)<.3){
   let [x,y]=screen
   for(let i=0;i<13;i++)exposure+=G.shadow.test(eye.x+.14*cos(i*2.4),eye.y+.13*sin(i*2.4),eye.z)/13
   flare=flare*.74+exposure*.26
   const factor=clamp(1.3-hyp((x-w/2)/w,(y-h/2)/h))
   if(factor>.01&&exposure>.02){
    ctx.globalAlpha=factor
    halo(x,y,h*.87,'255,157,56',.069+flare*.17)
    halo(x,y,h*.29,'255,158,68',.13+flare*.38)
    if(flare>.01){
     ctx.globalAlpha=flare*factor
     halo(x,y,h*.115,'255,232,149',1);halo(x,y,h*.037,'255,255,243',1)
     for(let i=0;i<42;i++){
      let angle=TAU*(i*.618),length=h*(.11+.71*(sin(i*78.4)*.5+.5)**5)
      const grd=ctx.createLinearGradient(x,y,x+cos(angle)*length,y+sin(angle)*length)
      grd.addColorStop(0,i%4?'#ffbc4722':'#ffce7499');grd.addColorStop(1,'#faac4700')
      ctx.fillStyle=grd;ctx.beginPath();ctx.moveTo(x,y)
      const width=i%4?.051:.003
      for(let j of [-width,width])ctx.lineTo(x+cos(angle+j)*length,y+sin(angle+j)*length)
      ctx.fill()
     }
     for(let [m,r,rgb] of [[.53,9,'138,255,219'],[1.21,30,'249,130,73'],[1.38,11,'152,220,211'],[1.62,51,'235,176,107']])halo(x+(w/2-x)*m,y+(h/2-y)*m,r,rgb,.094)
    }
   }
  }else flare=0
  ctx.globalAlpha=1
  for(let v of land.lights){let s=show(...v);if(s&&s[2]>.28&&s[2]<15&&cam.clear(...v))halo(s[0],s[1],h*.49/s[2],'255,154,64',.66)}
  for(let it of land.places){
   if(!it.active)continue
   const s=show(...it.pos.toArray())
   if(s&&s[2]<8&&cam.clear(...it.pos.toArray()))halo(s[0],s[1],min(115,h*.43/s[2]),'255,180,61',.37+.13*sin(4*t))
  }
  if(!cam.flying)for(let [x,y,z,a] of dust){
   let wx=cam.x+((x+10+sin(t*.4+a)-cam.x)%19+19)%19-9.5,wz=cam.z+((z+10+cos(t*.2+a)-cam.z)%19+19)%19-9.5
   let s=show(wx,y+sin(t*.7+a)*.32,wz)
   if(!s||s[2]<.5||s[2]>9||s[0]<0||s[0]>w||s[1]<0||s[1]>h||!cam.clear(wx,y,wz))continue
   ctx.globalAlpha=(.5+.46*sin(t*1.4+a))*.76;ctx.fillStyle='#ffda92';ctx.beginPath();ctx.arc(s[0],s[1],clamp(4/s[2],.61,2.8),0,TAU);ctx.fill()
  }
  ctx.globalAlpha=1
  land.splashes=land.splashes.filter(v=>t-v.born<1.8)
  for(const v of land.splashes){
   const plane=v.y??-.48,a=t-v.born,center=show(v.x,plane,v.z)
   if(!center||center[2]<.28||!cam.clear(v.x,plane+.03,v.z))continue
   const [x,y,d]=center,scale=h*.73/d
   for(let k=0;k<3;k++){
    const r=scale*(a-k*.115)*(v.small?.53:.89)
    if(r<=0)continue
    ctx.strokeStyle='rgba(196,235,239,'+(.46*(1-a/1.8))+')'
    ctx.lineWidth=1.4
    ctx.beginPath();ctx.ellipse(x,y,r,r*clamp((cam.y-plane)/d,.04,.94),0,0,TAU);ctx.stroke()
   }
   if(v.small)continue
   for(let j=0;j<32;j++){
    const dy=a*(2.41+1.6*sin(j*4.3))-5.5*a*a
    if(dy<=0)continue
    ctx.fillStyle='rgba(209,244,255,'+(.61-a*.67)+')'
    ctx.beginPath();ctx.ellipse(x+scale*a*1.08*sin(j*2.411),y-scale*dy,1.35,2.8,0,0,TAU);ctx.fill()
   }
  }
  if(cam.fire&&cam.clear(-6,.86,-2)){
   let s=show(-6,.54,-2)
   if(s&&s[2]>.48){
    let [x,y,d]=s,k=h*.62/d
    halo(x,y,k*1.8,'250,101,23',.33+.045*sin(t*14))
    for(let i=0;i<28;i++){
     let f=(i*.371+t*(1.14+.23*sin(i)))%1
     halo(x+k*(sin(18*i)*.45*(1-f)+.105*sin(4*t+i)),y-k*(f+.09*sin(i*5)),k*(.32-f*.25),'255,98,10',.72*(1-f))
    }
    for(let i=0;i<20;i++){let f=(i*.37+t*.51)%1;ctx.fillStyle='rgba(255,166,66,'+(1-f)+')';ctx.fillRect(x+k*.39*sin(i+t*1.7),y-k*2.3*f,2,2)}
   }
  }
  ctx.globalCompositeOperation='source-over'
  if(cam.flying){
   // The two thresholds and the approach lights remain legible beyond
   // the detail radius. Only draw them on the approach side of the field.
   const main=cam.x>1800,dx=main?cam.z-100:cam.x-201,dist=main?2560-cam.x:3-cam.z
   if(dist>8&&dist<890&&abs(dx)<90&&cam.y>3){
    const lamp=(x,z,rgb,scale=1)=>{
     const p=main?show(2560+z,1.97,100+x):show(201+x,.43,3+z)
     if(!p||p[0]<0||p[0]>w||p[1]<0||p[1]>h)return
     const size=clamp(h*1.5/p[2],1.3,5)*scale
     ctx.globalAlpha=clamp((890-dist)/210)*clamp((dist-8)/32)
     halo(p[0],p[1],size*1.6,rgb,.68)
     ctx.fillStyle='rgb('+rgb+')';ctx.fillRect(p[0]-.5,p[1]-.5,1.25,1.25)
    }
    for(let j=-4;j<=4;j++)lamp(j*3.5,0,'102,255,161')
    for(let j=1;j<=(main?14:10);j++)for(let sign of [-1,1])lamp(sign*16.5,j*30,'255,229,164',.84)
    if(main)for(let j=1;j<=5;j++)lamp(0,-30*j,'255,236,202')
    ctx.globalAlpha=1
   }
  }
  if(!cpu)return
  const fade=ctx.createRadialGradient(w*.5,h*.48,h*.27,w*.5,h*.48,hyp(w,h)*.56)
  fade.addColorStop(0,'#130f0800');fade.addColorStop(1,'#0b101363')
  ctx.fillStyle=fade;ctx.fillRect(0,0,w,h)
 }
 function draw(cam,t,snap=false){
  camera.position.set(cam.x,cam.y,cam.z)
  camera.rotation.set(cam.pitch,-cam.yaw,cam.roll||0,'YXZ')
  if(camera.fov!==cam.fov){camera.fov=cam.fov;camera.updateProjectionMatrix()}
  camera.updateMatrixWorld()
  G.cam=cam;G.t=t;G.snap=snap;G.room=roomAt(cam)
  sunshine(cam.x,cam.z,cam.hour,snap)
  G.day=clamp((min(cam.hour-4.7,20.3-cam.hour))/2.75)
  if(!cpu){G.light=sunlight(cam.hour,cam.storm||0,cam.flash||0);G.day=G.light.day}
  if(cpu&&(!G.wasDay||abs(G.wasDay-G.day)>.008)){G.wasDay=G.day;canvas.style.filter=G.day>.99?'none':'brightness('+(.27+G.day*.73)+') saturate('+(.4+.6*G.day)+')'}
  engine.draw()
  overlay(cam,t)
 }
 // Only sample actual play. Ignore tab switches, opening the menu and still photos.
 let sum=0,frames=0,good=0,slow=0
 function timing(ms){
  if(cpu||settings.adaptive===false||ms<2)return
  // Repeated long frames are real load too. A single shader compile will not trigger this.
  slow=ms>=75?slow+1:0
  if(slow>=5&&!G.limited){
   G.limited=true;ratio=.6;sum=frames=good=slow=0
   dimensions();engine.resize();return
  }
  sum+=Math.min(ms,65);frames++
  if(frames<20)return
  let next=ratio
  if(sum/frames>23){good=0;next=max(.6,ratio-.1)}
  else if(sum/frames<17.6){if(++good>=7){next=min(1,ratio+.05);good=0}}
  else good=0
  sum=frames=0
  if(abs(next-ratio)>.01){ratio=next;if(ratio>.8)G.limited=false;dimensions();engine.resize()}
 }
 return {update,draw,timing,cpu,canvas,ready:engine.ready||Promise.resolve(),stats:()=>[canvas.width,canvas.height,gl?.info.render.calls||0,gl?.info.render.triangles||0],photo(cam,t){
  const out=document.createElement('canvas');out.width=innerWidth;out.height=innerHeight
  draw(cam,t,true)
  const a=out.getContext('2d');a.drawImage(canvas,0,0,out.width,out.height);a.drawImage(fx,0,0,out.width,out.height)
  const link=document.createElement('a');link.download='Afterfall-'+Date.now()+'.jpg';link.href=out.toDataURL('image/jpeg',.94);link.click()
 }}
}

function visible(b,cam){
 if(b.interior){
  if(abs(cam.x-8)>5||cam.z<140||cam.z>206||cam.y<4.4)return false
  if(b.interior===1&&cam.y>8.25||b.interior===2&&cam.y<7.6)return false
 }
 if(b.dynamic)return !!cam.flags?.[b.dynamic]===b.powered
 return true
}
// A perspective-correct z-buffer renderer for browsers without hardware acceleration.
function software(g){
 const {camera,canvas,land,tex}=g,ctx=canvas.getContext('2d',{alpha:false})
 let native=kernel(g),pixels32,budget=1,motionTime=0,motionFrames=0
 function blit(){if(native)pixels32.set(data);ctx.putImageData(buf,0,0)}
 let baseWidth,baseHeight,lastPosition,fast=false,movingUntil=0,average=60,lastImage='',nextSky=0,visibleSky=[]
 let w,h,cx,cy,focal,buf,data,depth,cam,sun,ex,ey,ez,v,world,shadow,fogColor
 const mat=new T.Matrix4(),frustum=new T.Frustum()
 function resize(){
  lastImage='';baseWidth=g.w;baseHeight=g.h
  const scale=fast?min(1,Math.sqrt((g.settings.q===0?85000:g.settings.q===1?105000:157000)*(g.settings.adaptive===false?1:budget)/(g.w*g.h))):1
  canvas.width=w=Math.floor(baseWidth*scale);canvas.height=h=Math.floor(baseHeight*scale);cx=w*.5;cy=h*.5
  buf=ctx.createImageData(w,h);pixels32=new Uint32Array(buf.data.buffer)
  const pair=native?.buffers(w*h)
  if(pair){[data,depth]=pair}else{native=null;data=pixels32;depth=new Float32Array(w*h)}
 }
 const attr=()=>new Float64Array(8),verts=[attr(),attr(),attr()],clipped=[attr(),attr(),attr(),attr()]
 let M,shade,foliage
 function raster(a,b,c){
  let iz=1/a[2],jz=1/b[2],kz=1/c[2]
  let ax=cx+a[0]*iz*focal,ay=cy-a[1]*iz*focal,bx=cx+b[0]*jz*focal,by=cy-b[1]*jz*focal,dx=cx+c[0]*kz*focal,dy=cy-c[1]*kz*focal
  let x0=max(0,Math.ceil(min(ax,bx,dx))),x1=min(w-1,Math.floor(max(ax,bx,dx))),y0=max(0,Math.ceil(min(ay,by,dy))),y1=min(h-1,Math.floor(max(ay,by,dy)))
  if(x0>x1||y0>y1)return
  let l=bx-ax,t=by-ay,r=dx-ax,q=dy-ay,det=l*q-r*t
  if(abs(det)<(fast?.52:.075))return
  let ratio=abs(((b[3]-a[3])*(c[4]-a[4])-(b[4]-a[4])*(c[3]-a[3]))*M[0].w*M[0].h/det)
  let level=0
  while(ratio>5&&level<M.length-1){ratio*=.25;level++}
  const m=M[level],tw=m.w,th=m.h,texture=m.data,alpha=foliage?63:94
  l/=det;t/=det;r/=det;q/=det
  const u0=a[3]*iz*tw,u1=b[3]*jz*tw,u2=c[3]*kz*tw,v0=a[4]*iz*th,v1=b[4]*jz*th,v2=c[4]*kz*th
  const SM=shadow.map,sx=shadow.dx,szd=shadow.dz,ao=g.contact
  let dr=(b[5]-a[5])*jz,er=(c[5]-a[5])*kz,dg=(b[6]-a[6])*jz,eg=(c[6]-a[6])*kz,db=(b[7]-a[7])*jz,eb=(c[7]-a[7])*kz
  const rx=world[0]/focal,ry=world[1]/focal,rz=world[2]/focal,lit=cam.lamp,fire=cam.fire
  const kr=1+g.warm*.34,kb=.93-.413*g.warm
  for(let y=y0;y<=y1;y++){
   let e=(x0-ax)*q-(y-ay)*r,f=(y-ay)*l-(x0-ax)*t
   let at=y*w+x0,inside=false
   const sy=(cy-y)/focal,ox=sy*world[4]-world[8],oy=sy*world[5]-world[9],oz=sy*world[6]-world[10]
   for(let x=x0;x<=x1;x++,e+=q,f-=t,at++){
    const d=1-e-f
    if(d<-.00001||e<-.00001||f<-.00001){if(inside)break;continue}
    inside=true
    const z=d*iz+e*jz+f*kz
    if(z<=depth[at])continue
    const dist=1/z
    let u=Math.floor((d*u0+e*u1+f*u2)*dist),v0i=Math.floor((d*v0+e*v1+f*v2)*dist)
    let rgba=texture[((v0i%th+th)%th)*tw+(u%tw+tw)%tw]
    if((rgba>>>24)<alpha)continue
    const X=x-cx,py=ey+(oy+X*ry)*dist
    if(py<-.48&&!cam.under)continue
    const px=ex+(ox+X*rx)*dist,pz=ez+(oz+X*rz)*dist
    const uu=((px-sx*py+shadow.ox)*rate)|0,vv=((pz-szd*py+shadow.oz)*rate)|0,index=vv*sz+uu
    let light=shade
    if(uu>=0&&uu<sz&&vv>=0&&vv<sz){
     const eps=py+.067
     light*=.25*((SM[index]<eps)+(SM[index+1]<eps)+(SM[index+sz]<eps)+(SM[index+sz+1]<eps))
    }
    let flame=fire?3.1/(1+(px+6)*(px+6)+(pz+2)*(pz+2)+(py-.6)*(py-.6)):0
    let torch=lit?6/((1+.15*dist*dist)*(1+13*(X*X/(focal*focal)+sy*sy))**2):0
    let R=(rgba&255)*(a[5]+(e*dr+f*er)*dist)*(.62+kr*light+flame+torch)
    let G=((rgba>>8)&255)*(a[6]+(e*dg+f*eg)*dist)*(.68+.94*light+.39*flame+torch)
    let B=((rgba>>16)&255)*(a[7]+(e*db+f*eb)*dist)*(.76+kb*light+.11*flame+torch)
    if(py<1.15&&abs(px)<31.98&&abs(pz)<31.98){
     const factor=(ao[(((pz+32)*16)|0)*1024+(((px+32)*16)|0)]&255)/255
     const amount=1-(1-factor)*clamp((1.15-py)*1.45)
     R*=amount;G*=amount;B*=amount
    }
    let fog=min(.89,dist*(.003+.000016*dist))
    R+=(fogColor[0]-R)*fog;G+=(fogColor[1]-G)*fog;B+=(fogColor[2]-B)*fog
    data[at]=0xff000000|(min(255,R)|0)|(min(255,G)<<8)|(min(255,B)<<16);depth[at]=z
   }
  }
 }
 function batch(b,item){
  M=tex[b.mat];foliage=b.leaves||b.mat==='net'
  let a=b.xyz,u=b.uv,n=b.norm,k=b.rgb,m=v
  if(b.rotor){
   const a=cam.spin||0
   const model=new T.Matrix4().makeRotationZ(a).setPosition(158,1.31,85.88)
   m=mat.multiplyMatrices(camera.matrixWorldInverse,model).elements
  }else if(item){
   const model=new T.Matrix4().makeRotationFromEuler(new T.Euler(item.tilt||0,item.rot,item.roll||0,'YXZ')).setPosition(item.pos)
   m=mat.multiplyMatrices(camera.matrixWorldInverse,model).elements
  }
  if(native&&!cam.under)return native.draw(b,item||b.rotor?m:null)
  const xScale=cx/focal,yScale=cy/focal,near=.045
  for(let i=0,j=0;i<a.length;i+=9,j+=6){
   if(fast&&!item&&b.fine&&i%36>=18)continue
   let code=31,clip=false
   for(let l=0;l<3;l++){
    const idx=i+l*3,P=verts[l],x=a[idx],y=a[idx+1],z=a[idx+2]
    let X=P[0]=x*m[0]+y*m[4]+z*m[8]+m[12],Y=P[1]=x*m[1]+y*m[5]+z*m[9]+m[13],Z=P[2]=-(x*m[2]+y*m[6]+z*m[10]+m[14])
    code&=(X<-Z*xScale?1:0)|(X>Z*xScale?2:0)|(Y<-Z*yScale?4:0)|(Y>Z*yScale?8:0)|(Z<near?16:0)
    if(Z<near)clip=true
   }
   if(code)continue
   for(let l=0;l<3;l++){
    const P=verts[l];P[3]=u[j+l*2];P[4]=u[j+l*2+1];P[5]=k[i+l*3];P[6]=k[i+l*3+1];P[7]=k[i+l*3+2]
   }
   shade=.3+1.53*max(0,sun.x*n[i]+sun.y*n[i+1]+sun.z*n[i+2])
   if(!clip){raster(verts[0],verts[1],verts[2]);continue}
   let count=0
   for(let l=0;l<3;l++){
    const P=verts[l],Q=verts[(l+1)%3]
    if(P[2]>=near)clipped[count++].set(P)
    if((P[2]>=near)!==(Q[2]>=near)){
     const t=(near-P[2])/(Q[2]-P[2]),R=clipped[count++]
     for(let i=0;i<8;i++)R[i]=P[i]+(Q[i]-P[i])*t
    }
   }
   for(let j=2;j<count;j++)raster(clipped[0],clipped[j-1],clipped[j])
  }
 }
 function background(){
  let img=tex.sky[0],t=g.t
  for(const row of visibleSky){
   const [y,from,to]=row
   const sy=(cy-y)/focal
   const A=sy*world[4]-world[8],baseY=sy*world[5]-world[9],C=sy*world[6]-world[10]
   let step=fast||cam.flying?3:2
   for(let x=from,i=y*w+x;x<=to;x+=step,i+=step){
    if(depth[i]&&(step===1||depth[i+1])&&(step<3||depth[i+2]))continue
    let sx=(x-cx)/focal, mag=1/Math.sqrt(1+sx*sx+sy*sy)
    let X=(sx*world[0]+A)*mag,Y=(sx*world[1]+baseY)*mag,Z=(sx*world[2]+C)*mag
    let water=Y<0,wave=0
    if(water){
     let L=-(ey+.48)/Y,px=ex+X*L,pz=ez+Z*L
     wave=cam.flying&&L>55?.45*sin(.73*pz+t*1.5+sin(px*.21))+.36*sin(1.45*pz-.72*px-t):.47*sin(17*pz+2*t+1.6*sin(px*4.1))+.28*sin(32*pz-t*1.7+4*sin(px*3.9+t*.4))+.21*sin(42*pz+sin(px*13)+3*t)
     wave*=clamp(28/L,cam.flying?.18:.08,1);X+=wave*.024;Y=-Y+.053*wave;mag=1/Math.sqrt(X*X+Y*Y+Z*Z);X*=mag;Y*=mag;Z*=mag
    }
    let a=abs(Y),u=.682+Math.atan2(X,-Z)/TAU
    let px=img.data[Math.floor(clamp(.919-Math.asin(min(1,a))*.89)*img.h)*img.w+Math.floor((u%1)*img.w)]
    let face=max(0,X*sun.x+Y*sun.y+Z*sun.z)
    // Reuse squares for the wide aureole. Away from the sun the remaining
    // highlights contribute less than a fraction of one display value.
    const face2=face*face,face4=face2*face2
    const haze=1/(1+a*4.8),f=face4*face4*face2*.2+(face>.94?face**125*.53:0)+haze*.17,core=face>.997?face**2900:0
    let R=(px&255)*.87+19+255*(f*(.71+.29*g.warm)+core),G=((px>>8)&255)*.87+38+255*(f*(.85-.09*g.warm)+core*.84),B=((px>>16)&255)*.83+48+255*(f*(1-.45*g.warm)+core*.56)
    if(a>.25){
     const blend=clamp((a-.25)*2.86)*.82,patch=1-clamp(Math.sqrt((u-.597)**2*29.16+(a-.65)**2*.64)/.325)

     R+=((.36-.23*a)*255-(px&255))*.87*blend+patch*(56-(px&255))*.87*(1-blend)
     G+=((.51-.23*a)*255-((px>>8)&255))*.87*blend+patch*(102-((px>>8)&255))*.87*(1-blend)
     B+=((.65-.17*a)*255-((px>>16)&255))*.83*blend+patch*(145-((px>>16)&255))*.83*(1-blend)
    }
    if(water){
     let k=(.12+.8/(1+4.4*a))*clamp(a*12+.33),spec=face>.994?face**1600*610:0
     if(wave>.32){
      const sparkle=(X*sun.x+Z*sun.z)/Math.sqrt((X*X+Z*Z)*(1-sun.y*sun.y))
      if(sparkle>.94)spec+=(wave-.32)*510*sparkle**145
     }
     R=33+(R-33)*k+wave*21+spec;G=85+(G-85)*k+wave*21+spec*.77;B=97+(B-97)*k+wave*21+spec*.4
    }
    const rgba=0xff000000|(min(255,R)|0)|(min(255,G)<<8)|(min(255,B)<<16)
    if(!depth[i])data[i]=rgba
    if(step>1&&x+1<=to&&!depth[i+1])data[i+1]=rgba
    if(step>2&&x+2<=to&&!depth[i+2])data[i+2]=rgba
   }
  }
 }
 function draw(){
  cam=g.cam;sun=g.sun;ex=cam.x;ey=cam.y;ez=cam.z;shadow=g.shadow;world=camera.matrixWorld.elements;v=camera.matrixWorldInverse.elements
  const start=performance.now()
  if(cam.service||lastPosition&&(abs(lastPosition.x-ex)+abs(lastPosition.y-ey)+abs(lastPosition.z-ez)+abs(lastPosition.yaw-cam.yaw)+abs(lastPosition.pitch-cam.pitch)>.0009))movingUntil=start+210
  lastPosition={x:ex,y:ey,z:ez,yaw:cam.yaw,pitch:cam.pitch}
  const shouldLower=!g.snap&&g.settings.adaptive!==false&&average>24&&start<movingUntil
  if(fast&&shouldLower&&motionFrames>=10){
   const ms=motionTime/motionFrames,prev=budget
   budget=ms>39?max(.48,budget-(ms>70?.3:.15)):ms<23?min(1,budget+.09):budget
   if(prev!==budget)resize()
   motionTime=motionFrames=0
  }
  if(fast!==shouldLower){fast=shouldLower;resize()}
  // Reuse the opaque layer when the camera and props are still. Sky, water,
  // sparks, dust and light shafts continue animating independently.
  let pose=[ex,ey,ez,cam.yaw,cam.pitch,cam.roll||0,cam.fov].map(n=>Math.round(n*1500)).join(',')+cam.lamp+cam.fire+g.hour+'|'+(cam.revision||0)+'|'+(cam.spin||0)
  const inRange=g.room?80:576
  for(let it of land.items)if(it.active&&it.pos.distanceToSquared(camera.position)<(it.craft?40000:inRange))pose+='|'+[it.pos.x,it.pos.y,it.pos.z,it.rot,it.tilt||0,it.roll||0].map(n=>Math.round(n*550)).join(',')
  if(lastImage===pose&&!g.snap){
    if(visibleSky.length&&start>=nextSky){background();blit();nextSky=start+110}
    return
  }
  lastImage=pose
  focal=cy*camera.projectionMatrix.elements[5];depth.fill(0)
  const gold=g.warm*max(0,-world[8]*sun.x-world[9]*sun.y-world[10]*sun.z)**5
  fogColor=cam.flying?[71+106*gold,97+65*gold,102+53*gold]:[139+95*gold,170+32*gold,184-47*gold]
  native?.setup(w,h,focal,fast,fogColor)
  frustum.setFromProjectionMatrix(mat.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  for(const it of land.items)if(it.active&&it.pos.distanceToSquared(camera.position)<(it.craft?40000:inRange))for(let b of it.map.values())if(visible(b,cam))batch(b,it)
  const groups=[]
  const near=[5,7,8,10,13,16][g.settings.q],far=[96,110,126,140,159,192][g.settings.q]
  // Inside the closed central section of the two-deck cabin, distant exterior
  // meshes are hidden behind opaque walls. Keep the entire stair and door area.
  const cabin=abs(cam.x-8)<3&&cam.y>5.3&&cam.y<10.2&&cam.z>154&&cam.z<196
  const flying=cam.flying
  const range=flying?min(far,ey>48?73:94):far
  for(const b of land.batches.values()){
   if(b.aerial&&!flying)continue
   if(flying&&(b.room||b.interior||b.fine&&ey>12||b.mat==='spray'&&ey>48))continue
   if(g.room&&b.room!==g.room)continue
   if(b.rotor){
    if(hyp(ex-158,ez-85.88)<95)batch(b)
    continue
   }
   if(!visible(b,cam)||!frustum.intersectsSphere(b.bounds))continue
   let d=camera.position.distanceTo(b.bounds.center)
   const limit=flying&&(b.aerial||b.forest&&ey>11||b.mat==='asphalt'||b.mainland)?900:b.fine?near:range
   if(d>b.bounds.radius+limit)continue
   if(flying&&!b.mainland&&d>b.bounds.radius+42&&(b.mat==='log'||b.mat==='spray'||b.mat==='leaf'||b.mat==='rock'))continue
   if(cabin&&(b.leaves||b.mat==='slab'||b.mat==='soil'||b.mat==='asphalt'||b.mat==='log'||d>b.bounds.radius+51))continue
   if(b.mat==="tin"&&d>199)continue
   if(fast&&b.mat==='spray'&&d>43)continue
   if(fast&&b.fine&&d>10+b.bounds.radius*.54)continue
   b.order=b.aerial?1e5:(b.room?-18:0)+d-b.bounds.radius*.75+(b.leaves?3:0)+(b.mat==='soil'?10:0);groups.push(b)
  }
  groups.sort((a,b)=>a.order-b.order)
  for(const group of groups)batch(group)
  visibleSky=[]
  for(let y=0;y<h;y++){
   const start=y*w
   let lo=0,hi=w-1
   while(lo<w&&depth[start+lo])lo++
   if(lo===w)continue
   while(hi>lo&&depth[start+hi])hi--
   visibleSky.push([y,lo,hi])
  }
  background();nextSky=start+110
  blit()
  if(fast){motionFrames++;motionTime+=performance.now()-start}
  if(!fast&&!g.snap)average=average*.78+(performance.now()-start)*.22
 }
 return {resize,draw}
}
