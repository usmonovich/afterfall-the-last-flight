import * as T from './three.js'
import {clamp,sin,cos,hyp,abs,min,max,TAU} from './land.js'
const vec=(...v)=>new T.Vector3(...v)
function pixels(img,w=img.width,h=img.height){
 const can=document.createElement('canvas');can.width=w;can.height=h
 const ctx=can.getContext('2d')
 ctx.drawImage(img,0,0,w,h)
 return {w,h,data:new Uint32Array(ctx.getImageData(0,0,w,h).data.buffer)}
}
function levels(img){
 let w=img.width,h=img.height
 const list=[pixels(img)]
 while(w>2&&h>2){w>>=1;h>>=1;list.push(pixels(img,w,h))}
 return list
}
const sz=2048,rate=sz/128
function bake(groups,light,textures,ox,oz){
 const map=new Float32Array(sz*sz).fill(-12),dx=light.x/light.y,dz=light.z/light.y
 const project=(x,y,z)=>[(x-y*dx+ox)*rate,(z-y*dz+oz)*rate]
 for(let g of groups.values()){
  if(g.fine||g.mat==='sand'||g.mat==='soil'||g.mat.startsWith('pine'))continue
  const a=g.xyz,b=g.uv,alpha=g.leaves||g.mat==='net',m=alpha?textures[g.mat][1]:null
  for(let i=0,j=0;i<a.length;i+=9,j+=6){
   let [x,y]=project(a[i],a[i+1],a[i+2]),[X,Y]=project(a[i+3],a[i+4],a[i+5]),[U,V]=project(a[i+6],a[i+7],a[i+8])
   const x0=max(0,Math.ceil(min(x,X,U))),x1=min(sz-1,Math.floor(max(x,X,U))),y0=max(0,Math.ceil(min(y,Y,V))),y1=min(sz-1,Math.floor(max(y,Y,V)))
   let l=X-x,t=Y-y,r=U-x,v=V-y,det=l*v-r*t
   if(x0>x1||y0>y1||abs(det)<.01)continue
   l/=det;t/=det;r/=det;v/=det
   for(let k=y0;k<=y1;k++){
    let e=(x0-x)*v-(k-y)*r,f=(k-y)*l-(x0-x)*t
    for(let h=x0;h<=x1;h++,e+=v,f-=t){
     const d=1-e-f
     if(e<0||f<0||d<0)continue
     if(alpha){
      const xx=Math.floor((b[j]*d+b[j+2]*e+b[j+4]*f)*m.w)&(m.w-1),yy=Math.floor((b[j+1]*d+b[j+3]*e+b[j+5]*f)*m.h)&(m.h-1)
      if(m.data[yy*m.w+xx]>>>24<99)continue
     }
     const at=k*sz+h
     map[at]=max(map[at],a[i+1]*d+a[i+4]*e+a[i+7]*f)
    }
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
 const camera=new T.PerspectiveCamera(68,1,.045,510)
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
  if(cpu||name==='net'||name==='spray'||name==='pine0'||name==='pine1'||name==='pine2')tex[name]=levels(img)
 }
 const engine=cpu?software(G):graphics(G)
 function update(){
  const {x,z,hour}=G.cam||{x:0,z:4,hour:7.5}
  const a=Math.floor(hour),b=Math.round(x/68),c=Math.round(z/68),id=a+'/'+b+'/'+c
  if(G.hour!==id){
   G.hour=id
   const angle=(a+0.5-6)*Math.PI/13
   G.sun=vec(-.57*cos(angle),max(.23,sin(angle)*1.16),-1).normalize()
   G.shadow=bake(land.batches,G.sun,tex,64-68*b,64-68*c)
   G.warm=.09+.91*(1-clamp((G.sun.y-.21)*1.85))
  }
  const target=cpu?[350,485,585,670,745,825]:[620,820,1070,1390,1710,2130]
  const scale=min(devicePixelRatio||1.2,target[settings.q]*(settings.scale||1)/Math.sqrt(innerWidth*innerHeight/1.65))
  G.w=Math.floor(innerWidth*scale);G.h=Math.floor(innerHeight*scale)
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
  fx.width=innerWidth;fx.height=innerHeight
  engine.resize()
 }
 update()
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
  const dir=G.sun,eye=camera.position
  let screen=show(eye.x+dir.x,eye.y+dir.y,eye.z+dir.z),exposure=0
  if(screen&&settings.rays&&G.day>.21){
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
  for(let [x,y,z,a] of dust){
   let wx=cam.x+((x+10+sin(t*.4+a)-cam.x)%19+19)%19-9.5,wz=cam.z+((z+10+cos(t*.2+a)-cam.z)%19+19)%19-9.5
   let s=show(wx,y+sin(t*.7+a)*.32,wz)
   if(!s||s[2]<.5||s[2]>9||s[0]<0||s[0]>w||s[1]<0||s[1]>h||!cam.clear(wx,y,wz))continue
   ctx.globalAlpha=(.5+.46*sin(t*1.4+a))*.76;ctx.fillStyle='#ffda92';ctx.beginPath();ctx.arc(s[0],s[1],clamp(4/s[2],.61,2.8),0,TAU);ctx.fill()
  }
  ctx.globalAlpha=1
  land.splashes=land.splashes.filter(v=>t-v.born<1.8)
  for(const v of land.splashes){
   const a=t-v.born,center=show(v.x,-.48,v.z)
   if(!center||center[2]<.28||!cam.clear(v.x,-.45,v.z))continue
   const [x,y,d]=center,scale=h*.73/d
   for(let k=0;k<3;k++){
    const r=scale*(a-k*.115)*.89
    if(r<=0)continue
    ctx.strokeStyle='rgba(196,235,239,'+(.46*(1-a/1.8))+')'
    ctx.lineWidth=1.4
    ctx.beginPath();ctx.ellipse(x,y,r,r*min(.94,(cam.y+.48)/d),0,0,TAU);ctx.stroke()
   }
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
  const fade=ctx.createRadialGradient(w*.5,h*.48,h*.27,w*.5,h*.48,hyp(w,h)*.56)
  fade.addColorStop(0,'#130f0800');fade.addColorStop(1,'#0b101363')
  ctx.fillStyle=fade;ctx.fillRect(0,0,w,h)
 }
 function draw(cam,t,snap=false){
  camera.position.set(cam.x,cam.y,cam.z)
  camera.rotation.set(cam.pitch,-cam.yaw,0,'YXZ')
  if(camera.fov!==cam.fov){camera.fov=cam.fov;camera.updateProjectionMatrix()}
  camera.updateMatrixWorld()
  G.cam=cam;G.t=t;G.snap=snap
  if(G.hour!==Math.floor(cam.hour)+'/'+Math.round(cam.x/68)+'/'+Math.round(cam.z/68))update()
  G.day=clamp((min(cam.hour-4.7,20.3-cam.hour))/2.75)
  if(cpu&&(!G.wasDay||abs(G.wasDay-G.day)>.008)){G.wasDay=G.day;canvas.style.filter=G.day>.99?'none':'brightness('+(.27+G.day*.73)+') saturate('+(.4+.6*G.day)+')'}
  engine.draw()
  overlay(cam,t)
 }
 return {update,draw,cpu,canvas,stats:()=>[canvas.width,canvas.height,gl?.info.render.calls||0,gl?.info.render.triangles||0],photo(cam,t){
  const out=document.createElement('canvas');out.width=fx.width;out.height=fx.height
  draw(cam,t,true)
  const a=out.getContext('2d');a.drawImage(canvas,0,0,out.width,out.height);a.drawImage(fx,0,0)
  const link=document.createElement('a');link.download='Afterfall-'+Date.now()+'.jpg';link.href=out.toDataURL('image/jpeg',.94);link.click()
 }}
}

function graphics(g){
 const {camera,gl,land}=g,scene=new T.Scene(),uni={lightDir:{value:vec()},shadows:{value:null},warm:{value:1},tick:{value:0},fire:{value:1},timeShift:{value:0},lamp:{value:0},front:{value:vec()}}
 const maps={},materials={},normalMaps={}
 uni.day={value:1};uni.shift={value:new T.Vector2()}
 const loader=new T.TextureLoader()
 for(let [name,path] of Object.entries({log:'pine_bark',soil:'forest_ground_04',rock:'mossy_rock',sand:'coast_sand_01'})){
  let t=loader.load('art/'+path+'-n.webp')
  t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;normalMaps[name]=t
 }
 const contact=new T.CanvasTexture(g.ao);contact.flipY=false;uni.aoMap={value:contact}
 for(const [name,img] of Object.entries(land.tex)){
  let t=new T.Texture(img);t.flipY=false;t.wrapS=T.RepeatWrapping;t.wrapT=name==='sky'?T.ClampToEdgeWrapping:T.RepeatWrapping
  t.anisotropy=min(4,gl.capabilities.getMaxAnisotropy());t.needsUpdate=true;maps[name]=t
 }
 const common=`
 uniform vec3 lightDir,front;
 uniform float tick,fire,warm,lamp,timeShift,day; uniform vec2 shift;
 varying vec3 pos;
 float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
 `
 const skymat=new T.ShaderMaterial({uniforms:{...uni,sky:{value:maps.sky}},side:T.DoubleSide,depthWrite:false,
 vertexShader:common+`void main(){pos=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}`,
 fragmentShader:common+`
 uniform sampler2D sky;
 void main(){
  vec3 d=normalize(pos);
  vec3 dir=d;
  float wave=0., len=0.;
  if(d.y<0.){
    len=-(.48+cameraPosition.y)/min(-.0001,d.y);
    vec2 xy=(cameraPosition.xz+len*d.xz);
    wave=.43*sin(17.*xy.y+2.*tick+1.6*sin(xy.x*4.1))+.23*sin(32.*xy.y-tick*1.7+4.*sin(xy.x*3.9+tick*.4))+.21*sin(42.*xy.y+sin(xy.x*13.)+tick*3.);
    wave+=.15*hash(floor(xy*vec2(7.,80.)));wave*=clamp(28./len,.08,1.);
    dir=normalize(vec3(d.x+wave*.024,-d.y+.053*wave,d.z));
  }
  float alt=abs(dir.y),u=.682+atan(dir.x,-dir.z)*.159155;
  vec3 src=texture2D(sky,vec2(u,.919-asin(alt)*.89)).rgb;
  float h=exp(-alt*3.7);
  src=mix(src,mix(vec3(.36,.51,.65),vec3(.13,.28,.48),alt),smoothstep(.25,.6,alt)*.82);
  float cloud=length(vec2((u-.597)*5.4,(alt-.65)*.8));
  src=mix(src,vec3(.22,.4,.57),1.-smoothstep(.0,.325,cloud));
  float sun=max(dot(dir,lightDir),0.);
  vec3 tint=mix(vec3(.71,.85,1.),vec3(1.0,.76,.55),warm);
  vec3 col=src*vec3(.87,.87,.83)+vec3(.075,.15,.19)+tint*h*.17;
  col+=pow(sun,10.)*tint*.2+pow(sun,125.)*tint*.53+pow(sun,2900.)*vec3(1.,.84,.56);
  if(d.y<0.){
    float k=clamp(exp(d.y*2.9),0.,1.);
    col=mix(vec3(.128,.334,.379),col,(k*.8+.12)*clamp(alt*12.+.33,0.,1.))+wave*.081;
    float spec=pow(max(0.,dot(dir,lightDir)),1600.);
    col+=vec3(1.,.8,.4)*spec*2.9;
    col+=vec3(1.,.71,.33)*pow(max(dot(normalize(dir.xz),normalize(lightDir.xz)),.0),145.)*max(0.,wave-.34)*2.2;
  }
  float stars=step(.99927,hash(floor(dir.xy*672.)))*smoothstep(.05,.38,d.y);
  col=mix(col*vec3(.09,.155,.28)+stars*.57, col,day);
  gl_FragColor=vec4(col,1.);
 }`})
 const sky=new T.Mesh(new T.SphereGeometry(460,48,24),skymat);sky.frustumCulled=false;sky.renderOrder=10000;scene.add(sky)
 const add=(group,item)=>{
  const mat=group.mat
  if(!materials[mat])materials[mat]=new T.ShaderMaterial({uniforms:{...uni,bumpMap:{value:normalMaps[mat]||maps.white},strength:{value:normalMaps[mat]?1:0},albedo:{value:maps[mat]},plant:{value:group.fine?1:0}},side:T.DoubleSide,
   vertexShader:common+`
   attribute vec3 tint; varying vec3 al,nn; varying vec2 texUV; uniform float plant;
   void main(){
    pos=(modelMatrix*vec4(position,1.)).xyz;
    pos.x+=plant*(1.-uv.y)*.034*sin(pos.x*2.+pos.z*1.3+tick*1.8);
    al=tint;texUV=uv;nn=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
   }`,fragmentShader:common+`
   varying vec3 al,nn; varying vec2 texUV;
   uniform sampler2D albedo,shadows,aoMap,bumpMap; uniform float strength;
   void main(){
    if(pos.y<-.48)discard;
    vec4 sampleColor=texture2D(albedo,texUV);if(sampleColor.a<.32)discard;
    vec3 base=al*sampleColor.rgb;
    vec2 sc=(pos.xz-pos.y*lightDir.xz/lightDir.y+shift)/128.;
    float vis=0.;
    if(min(sc.x,sc.y)<0.||max(sc.x,sc.y)>1.)vis=1.;
    else{
     for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)
      vis+=step(texture2D(shadows,sc+vec2(float(a),float(b))*.00055).r,pos.y+.067)/9.;
    }
    vec3 n=normalize(nn);
    if(strength>.5){
     vec3 a=dFdx(pos),b=dFdy(pos);vec2 da=dFdx(texUV),db=dFdy(texUV);
     vec3 tx=cross(b,n)*da.x+cross(n,a)*db.x;
     vec3 ty=cross(b,n)*da.y+cross(n,a)*db.y;
     vec3 sampleN=texture2D(bumpMap,texUV).xyz*2.-1.;
     n=normalize(n+.72*(tx*sampleN.x-ty*sampleN.y)*inversesqrt(max(1e-12,max(dot(tx,tx),dot(ty,ty)))));
    }
    float sun=vis*(.26+1.32*max(0.,dot(lightDir,n)));
    vec3 col=base*(vec3(.61,.68,.76)+sun*mix(vec3(.98,.98,.92),vec3(1.32,.93,.51),warm));
    vec3 ray=pos-cameraPosition;float depth=length(ray);vec3 dir=ray/depth;
    vec3 hv=normalize(lightDir-dir);
    col+=vec3(.22,.2,.17)*pow(max(dot(n,hv),0.),36.)*vis;
    col*=mix(vec3(.12,.2,.32),vec3(1.),day);
    float light=fire*(3.1+.12*sin(tick*25.))/(1.+dot(pos-vec3(-6.,.6,-2.),pos-vec3(-6.,.6,-2.)));
    col+=vec3(1.,.39,.11)*base*light;
    float floorShade=max(step(31.9,max(abs(pos.x),abs(pos.z))),texture2D(aoMap,pos.xz/64.+.5).r);
    col*=mix(floorShade,1.,smoothstep(.46,1.15,pos.y));
    col+=base*lamp*6.*pow(max(dot(front,dir),0.),26.)/(1.+.15*depth*depth);
    float haze=1.-exp(-.0028*max(0.,depth-2.)-.000018*depth*depth);
    vec3 mist=mix(vec3(.54,.67,.72),vec3(1.,.77,.5),pow(max(0.,dot(dir,lightDir)),7.)*warm);
    col=mix(col,mist*(.17+.83*day),haze);
    float facing=max(dot(dir,lightDir),0.);
    if(day>.3&&facing>.60&&warm>.4&&timeShift>.5){
      float rays=0.;
      vec3 delta=ray/11.;
      vec3 p=cameraPosition+delta*hash(gl_FragCoord.xy);
      for(int j=0;j<11;j++){
       vec2 sunUV=(p.xz-p.y*lightDir.xz/lightDir.y+shift)/128.;
       rays+=step(texture2D(shadows,sunUV).r,p.y+.02);
       p+=delta;
      }
      col+=vec3(1.,.71,.33)*rays*.027*pow(facing,7.)*clamp(depth*.07,0.,1.);
    }
    gl_FragColor=vec4(col,1.);
   }`})
  group.mesh=new T.Mesh(group.geo,materials[mat]);scene.add(group.mesh)
 }
 land.batches.forEach(group=>add(group));land.items.forEach(it=>it.map.forEach(group=>add(group,it)))
 let last
 function resize(){
  gl.setSize(g.w,g.h,false)
  if(last!==g.shadow){
   uni.shadows.value?.dispose()
   const tex=new T.DataTexture(g.shadow.map,sz,sz,T.RedFormat,T.FloatType);tex.needsUpdate=true;uni.shadows.value=tex;last=g.shadow
   uni.shift.value.set(g.shadow.ox,g.shadow.oz);uni.warm.value=g.warm;uni.lightDir.value.copy(g.sun)
  }
 }
 function draw(){
  uni.day.value=g.day;uni.timeShift.value=+g.settings.rays;uni.tick.value=g.t;uni.fire.value=+g.cam.fire;uni.lamp.value=+g.cam.lamp
  camera.getWorldDirection(uni.front.value)
  for(let it of land.items)for(let group of it.map.values()){
   const m=group.mesh;m.position.copy(it.pos);m.visible=it.active;m.rotation.set(it.tilt||0,it.rot,it.roll||0,'YXZ')
  }
  for(let b of land.batches.values())b.mesh.visible=b.bounds.center.distanceTo(camera.position)<b.bounds.radius+(b.fine?[9,13,19,25,31,42]:[98,122,145,183,235,330])[g.settings.q]
  gl.render(scene,camera)
 }
 return {resize,draw}
}

// A perspective-correct z-buffer renderer for browsers without hardware acceleration.
function software(g){
 const {camera,canvas,land,tex}=g,ctx=canvas.getContext('2d',{alpha:false})
 let baseWidth,baseHeight,lastPosition,fast=false,movingUntil=0,average=60,lastImage='',nextSky=0,visibleSky=[]
 let w,h,cx,cy,focal,buf,data,depth,cam,sun,ex,ey,ez,v,world,shadow,fogColor
 const mat=new T.Matrix4(),frustum=new T.Frustum()
 function resize(){
  lastImage='';baseWidth=g.w;baseHeight=g.h
  const scale=fast?min(1,Math.sqrt((g.settings.q===0?85000:g.settings.q===1?105000:157000)/(g.w*g.h))):1
  canvas.width=w=Math.floor(baseWidth*scale);canvas.height=h=Math.floor(baseHeight*scale);cx=w*.5;cy=h*.5
  buf=ctx.createImageData(w,h);data=new Uint32Array(buf.data.buffer);depth=new Float32Array(w*h)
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
    if(py<-.48)continue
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
  if(item){
   const model=new T.Matrix4().makeRotationFromEuler(new T.Euler(item.tilt||0,item.rot,item.roll||0,'YXZ')).setPosition(item.pos)
   m=mat.multiplyMatrices(camera.matrixWorldInverse,model).elements
  }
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
   let step=fast?3:2
   for(let x=from,i=y*w+x;x<=to;x+=step,i+=step){
    if(depth[i]&&(step===1||depth[i+1])&&(step<3||depth[i+2]))continue
    let sx=(x-cx)/focal, mag=1/Math.sqrt(1+sx*sx+sy*sy)
    let X=(sx*world[0]+A)*mag,Y=(sx*world[1]+baseY)*mag,Z=(sx*world[2]+C)*mag
    let water=Y<0,wave=0
    if(water){
     let L=-(ey+.48)/Y,px=ex+X*L,pz=ez+Z*L
     wave=.47*sin(17*pz+2*t+1.6*sin(px*4.1))+.28*sin(32*pz-t*1.7+4*sin(px*3.9+t*.4))+.21*sin(42*pz+sin(px*13)+3*t)
     wave*=clamp(28/L,.08,1);X+=wave*.024;Y=-Y+.053*wave;mag=1/Math.sqrt(X*X+Y*Y+Z*Z);X*=mag;Y*=mag;Z*=mag
    }
    let a=abs(Y),u=.682+Math.atan2(X,-Z)/TAU
    let px=img.data[Math.floor(clamp(.919-Math.asin(min(1,a))*.89)*img.h)*img.w+Math.floor((u%1)*img.w)]
    let face=max(0,X*sun.x+Y*sun.y+Z*sun.z)
    const haze=1/(1+a*4.8),f=face**10*.2+face**125*.53+haze*.17,core=face**2900
    let R=(px&255)*.87+19+255*(f*(.71+.29*g.warm)+core),G=((px>>8)&255)*.87+38+255*(f*(.85-.09*g.warm)+core*.84),B=((px>>16)&255)*.83+48+255*(f*(1-.45*g.warm)+core*.56)
    if(a>.25){
     const blend=clamp((a-.25)*2.86)*.82,patch=1-clamp(hyp((u-.597)*5.4,(a-.65)*.8)/.325)
     
     R+=((.36-.23*a)*255-(px&255))*.87*blend+patch*(56-(px&255))*.87*(1-blend)
     G+=((.51-.23*a)*255-((px>>8)&255))*.87*blend+patch*(102-((px>>8)&255))*.87*(1-blend)
     B+=((.65-.17*a)*255-((px>>16)&255))*.83*blend+patch*(145-((px>>16)&255))*.83*(1-blend)
    }
    if(water){
     let k=(.12+.8/(1+4.4*a))*clamp(a*12+.33),spec=face**1600*610+max(0,wave-.32)*510*max(0,(X*sun.x+Z*sun.z)/Math.sqrt((X*X+Z*Z)*(1-sun.y*sun.y)))**145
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
  if(lastPosition&&(abs(lastPosition.x-ex)+abs(lastPosition.y-ey)+abs(lastPosition.z-ez)+abs(lastPosition.yaw-cam.yaw)+abs(lastPosition.pitch-cam.pitch)>.0009))movingUntil=start+210
  lastPosition={x:ex,y:ey,z:ez,yaw:cam.yaw,pitch:cam.pitch}
  const shouldLower=!g.snap&&g.settings.q<5&&average>40&&start<movingUntil
  if(fast!==shouldLower){fast=shouldLower;resize()}
  // Reuse the opaque layer when the camera and props are still. Sky, water,
  // sparks, dust and light shafts continue animating independently.
  let pose=[ex,ey,ez,cam.yaw,cam.pitch,cam.fov].map(n=>Math.round(n*1500)).join(',')+cam.lamp+cam.fire+g.hour
  for(let it of land.items)if(it.active)pose+='|'+[it.pos.x,it.pos.y,it.pos.z,it.rot].map(n=>Math.round(n*550)).join(',')
  if(lastImage===pose&&!g.snap){
    if(visibleSky.length&&start>=nextSky){background();ctx.putImageData(buf,0,0);nextSky=start+110}
    return
  }
  lastImage=pose
  focal=cy*camera.projectionMatrix.elements[5];depth.fill(0)
  const gold=g.warm*max(0,-world[8]*sun.x-world[9]*sun.y-world[10]*sun.z)**5
  fogColor=[139+95*gold,170+32*gold,184-47*gold]
  frustum.setFromProjectionMatrix(mat.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  for(const it of land.items)if(it.active&&it.pos.distanceTo(camera.position)<24)for(let b of it.map.values())batch(b,it)
  const groups=[]
  for(const b of land.batches.values()){
   if(!frustum.intersectsSphere(b.bounds))continue
   let d=camera.position.distanceTo(b.bounds.center)
   if(d>b.bounds.radius+(b.fine?[5,7,8,10,13,16]:[96,110,126,140,159,192])[g.settings.q])continue
   if(b.mat==="tin"&&d>199)continue
   if(fast&&b.mat==='spray'&&d>43)continue
   if(fast&&b.fine&&d>10+b.bounds.radius*.54)continue
   b.order=d+(b.leaves?1:0);groups.push(b)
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
  ctx.putImageData(buf,0,0)
  if(!fast)average=average*.78+(performance.now()-start)*.22
 }
 return {resize,draw}
}
