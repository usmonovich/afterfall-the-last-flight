// WebGL 2 renderer: continuous sun and moon, two shadow cascades rendered on the GPU,
// sky visibility from a top-down depth map, a transparent sea with shallows and foam,
// volumetric light, bloom and a filmic grade. The scene geometry comes from land.js batches.
import * as T from './three.js'
import {dashboard} from './instruments.js'
import {splatArea} from './land.js'
import {body,bowParts,bowPlace} from './hero.js'
import {species,creature,animate} from './beasts.js'
const {sin,cos,max,min,abs,PI}=Math
const clamp=(x,l=0,h=1)=>max(l,min(x,h)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const mix3=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)

// Sun, moon and sky light for a fractional hour. Shared by the GPU path and the overlay.
export function sunlight(hour,storm=0,flash=0){
 const angle=(hour-6)*PI/13
 const sun=new T.Vector3(-.57*cos(angle),sin(angle)*1.16,-1).normalize()
 const e=sun.y,up=smooth(-.07,.1,e),noon=smooth(.04,.5,e)
 const moon=new T.Vector3(.42,.62,-.66).normalize()
 const key=e>-.035?new T.Vector3(sun.x,max(.075,sun.y),sun.z).normalize():moon
 const sunColor=mix3([1.25,.5,.2],[1.32,1.24,1.1],noon).map(v=>v*up)
 const moonColor=[.24,.31,.5]
 const color=e>-.035?sunColor:moonColor
 const night=1-smooth(-.16,.06,e)
 let sky=mix3(mix3([.42,.42,.5],[.5,.61,.76],noon),[.085,.11,.2],night)
 let ground=mix3(mix3([.3,.22,.18],[.34,.32,.26],noon),[.05,.058,.08],night)
 // Under storm cloud the sun is gone, the light is flat and grey; lightning lights the sky.
 let tint=color
 if(storm>0){
  tint=color.map(v=>v*(1-.86*storm))
  const g=(sky[0]+sky[1]+sky[2])/3
  sky=mix3(sky,[g*.92,g,g*1.1],storm*.85).map(v=>v*(1-.45*storm))
  ground=ground.map(v=>v*(1-.5*storm))
 }
 if(flash>0){sky=sky.map((v,i)=>v+flash*[.55,.6,.75][i]);ground=ground.map(v=>v+flash*.15)}
 return {sun,key,color:tint,sky,ground,elevation:e,day:smooth(-.14,.16,e),warm:up*(1-noon)*(1-storm),storm,flash}
}

const HEAD=`
uniform vec3 lightDir,sunDir,lightColor,skyAmb,groundAmb,front;
uniform float tick,fire,warm,lamp,day,rays,night,submerged,coast,storm,flash,airView;
uniform sampler2D nearMap,farMap,topMap,skyTex,skyA,skyB;
uniform vec4 skyRot;uniform vec2 skyRange;uniform vec3 skyTint;
uniform mat4 nearMatrix,farMatrix,topMatrix;
uniform vec4 shadowInfo;
varying vec3 pos;
`
const COMMON=HEAD+`
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
float tap(sampler2D map,vec2 uv,float z){return step(z,texture2D(map,uv).r);}
float pcf(sampler2D map,vec3 p,float texel){
 vec2 f=fract(p.xy/texel-.5),base=(floor(p.xy/texel-.5)+.5)*texel;float s=0.;
 for(int i=-1;i<=2;i++)for(int j=-1;j<=2;j++){
  float w=(i==-1?1.-f.x:i==2?f.x:1.)*(j==-1?1.-f.y:j==2?f.y:1.);
  s+=w*tap(map,base+vec2(float(i),float(j))*texel,p.z);
 }
 return s/9.;
}
float shadowAt(vec3 p,vec3 n){
 float facing=dot(n,lightDir);
 vec4 a=nearMatrix*vec4(p+n*.035+lightDir*.02,1.);vec3 c=a.xyz*.5+.5;
 vec4 b=farMatrix*vec4(p+n*.12+lightDir*.1,1.);vec3 d=b.xyz*.5+.5;
 float edge=max(abs(c.x-.5),abs(c.y-.5));
 float far=1.;
 if(max(abs(d.x-.5),abs(d.y-.5))<.5&&d.z<1.)far=pcf(farMap,d-vec3(0.,0.,.0012),shadowInfo.y);
 if(edge<.5&&c.z<1.){
  float near=pcf(nearMap,c-vec3(0.,0.,.0006),shadowInfo.x);
  return mix(near,far,smoothstep(.42,.5,edge));
 }
 return far;
}
float sunOnly(vec3 p){
 vec4 b=farMatrix*vec4(p,1.);vec3 d=b.xyz*.5+.5;
 if(max(abs(d.x-.5),abs(d.y-.5))>.5)return 1.;
 return step(d.z-.0015,texture2D(farMap,d.xy).r);
}
float skyVis(vec3 p){
 float v=0.;
 for(int i=0;i<5;i++){
  float a=float(i)*2.4,r=i==0?0.:1.15;
  vec4 q=topMatrix*vec4(p.x+cos(a)*r,0.,p.z+sin(a)*r,1.);vec2 uv=q.xy*.5+.5;
  float h=shadowInfo.z-texture2D(topMap,uv).r*shadowInfo.w;
  v+=1.-smoothstep(p.y+.25,p.y+2.2,h);
 }
 return v/5.;
}
// Sky radiance from two photographed HDRI skies (Poly Haven, CC0) chosen by sun height.
// Each is rotated so that its own sun sits where the game's sun is; the sun disc itself
// was painted out by tools/fetch-assets.py and is drawn analytically.
vec3 hdri(sampler2D t,vec3 d,float rot){
 float el=asin(clamp(d.y,0.,1.));
 return pow(texture2D(t,vec2(fract(atan(d.x,-d.z)*.159155+rot),min(1.-el*.63662,.996))).rgb,vec3(2.2));
}
float cloudNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
}
// Storm deck: a low, even cloud base drifting east, darker in patches, lit from inside by lightning.
float stormDeck(vec3 d){
 vec2 q=d.xz/(max(d.y,0.)+.09)*.9+vec2(-tick*.06,tick*.017);
 return cloudNoise(q)*.5+cloudNoise(q*2.13+3.1)*.3+cloudNoise(q*4.7-1.7)*.2;
}
vec3 skyColor(vec3 d){
 vec3 lin=mix(hdri(skyA,d,skyRot.x)*skyRange.x,hdri(skyB,d,skyRot.y)*skyRange.y,skyRot.z)*skyTint;
 float s=max(dot(d,sunDir),0.);
 vec3 tint=mix(vec3(1.,.93,.84),vec3(1.,.6,.33),warm);
 lin+=tint*(pow(s,5.)*.05+pow(s,48.)*.16+pow(s,500.)*.9)*day*(.4+warm*.6)*(1.-storm);
 if(storm>0.){
  float c=stormDeck(d),up=smoothstep(-.02,.45,d.y);
  vec3 deck=skyTint*mix(skyRange.x,skyRange.y,skyRot.z)*.115*vec3(.88,.94,1.05)*mix(.55,1.,up)*(.35+.85*c);
  lin=mix(lin,deck,min(1.,storm*1.6)*.96)+flash*vec3(.85,.9,1.15)*(.15+.9*c*c)*mix(.4,1.,up);
 }
 float stars=step(.9988,hash(floor(d.xz/max(.05,d.y)*240.)))*smoothstep(.08,.4,d.y)*(.6+.4*sin(tick*3.+hash(floor(d.xz*400.))*40.));
 vec3 m=normalize(vec3(.42,.62,-.66));float mc=max(dot(d,m),0.);
 lin+=(1.-day)*(1.-storm)*(stars*.45*vec3(.9,.95,1.)+pow(mc,2400.)*vec3(3.4,3.5,3.6)+pow(mc,40.)*vec3(.003,.005,.009));
 return pow(max(lin,0.),vec3(1./2.2));
}
vec3 fogTint(vec3 dir){
 vec3 horizon=skyColor(normalize(vec3(dir.x,.04,dir.z)));
 return mix(horizon,horizon*vec3(1.1,.95,.8)+vec3(.12,.06,0.),pow(max(0.,dot(dir,sunDir)),6.)*warm*day);
}
// Under the sea: light is absorbed red first, scattered blue-green, and the waves above
// focus sunlight into moving shafts.
vec3 waterFog(vec3 dir){
 float up=smoothstep(-.8,.95,dir.y);
 vec3 c=mix(vec3(.008,.05,.07),vec3(.07,.34,.36),up);
 return c*(skyAmb*1.1+lightColor*.5);
}
vec3 underwater(vec3 col,vec3 ray,float dist){
 vec3 dir=ray/dist;
 col*=exp(-dist*vec3(.28,.075,.06));
 col=mix(col,waterFog(dir),1.-exp(-dist*.075));
 if(day>.15){
  float s=0.,len=min(dist,24.);
  for(int i=0;i<6;i++){
   vec3 p=cameraPosition+dir*len*(float(i)+hash(gl_FragCoord.xy+tick))/6.;
   vec2 q=p.xz-sunDir.xz/max(.25,sunDir.y)*(p.y+.48);
   float c=pow(abs(sin(q.x*.85+tick*.35+sin(q.y*.6))*sin(q.y*.75-tick*.28+sin(q.x*.45))),5.);
   s+=c*exp((p.y+.48)*.22)*sunOnly(p);
  }
  col+=lightColor*vec3(.75,1.,.95)*s/6.*.45*len/24.*(.5+.5*max(dot(dir,sunDir),0.))*day;
 }
 return col;
}
vec3 inscatter(vec3 ray,float depth){
 if(rays<.5||day<.2||storm>.6)return vec3(0.);
 vec3 dir=ray/depth;float c=dot(dir,sunDir);
 float g=.55,phase=(1.-g*g)/pow(1.+g*g-2.*g*c,1.5)*.08;
 float len=min(depth,46.),lit=0.;vec3 step=dir*len/10.;vec3 p=cameraPosition+step*hash(gl_FragCoord.xy+tick);
 for(int j=0;j<10;j++){lit+=sunOnly(p);p+=step;}
 return lightColor*lit/10.*phase*len*.028*(.6+warm);
}
`

export function graphics(g){
 const {camera,gl,land,settings}=g
 const scene=new T.Scene(),water=new T.Scene()
 const loader=new T.TextureLoader(),maps={},normalMaps={},materials={},depthMats={},meshes=[]
 gl.autoClear=true;gl.info.autoReset=false
 for(let [name,path] of Object.entries({log:'pine_bark',soil:'forest_ground_04',rock:'mossy_rock',sand:'coast_sand_01',tin:'metal_plate_02',rust:'rusty_metal_sheet',slab:'concrete_floor_02',asphalt:'asphalt_02',planks:'brown_planks_03',cloth:'../models/cloth-twill'})){
  const t=loader.load('art/'+path+'-n.webp');t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;normalMaps[name]=t
 }
 for(const [name,img] of Object.entries(land.tex)){
  const t=new T.Texture(img);t.flipY=false;t.wrapS=T.RepeatWrapping;t.wrapT=name==='sky'?T.ClampToEdgeWrapping:T.RepeatWrapping
  t.anisotropy=min(8,gl.capabilities.getMaxAnisotropy());t.needsUpdate=true;maps[name]=t
 }
 if(maps.cladN)normalMaps.clad=maps.cladN
 const contact=new T.CanvasTexture(g.ao);contact.flipY=false
 const blank=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);blank.needsUpdate=true
 // Photoscanned ground layers and HDRI skies (tools/fetch-assets.py), loaded in the background.
 const pending=[],skies={}
 const image=(path,setup)=>{const t=new T.Texture();t.flipY=false;setup(t);pending.push(new Promise(ok=>{const i=new Image();i.onload=()=>{t.image=i;t.needsUpdate=true;ok()};i.onerror=()=>{console.warn('missing',path);ok()};i.src=path}));return t}
 const repeat=t=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=min(8,gl.capabilities.getMaxAnisotropy())}
 const layers={splatMap:{value:new T.DataTexture(land.splat.data,land.splat.width,land.splat.height)},splatArea:{value:new T.Vector4(...splatArea)}}
 layers.splatMap.value.magFilter=layers.splatMap.value.minFilter=T.LinearFilter;layers.splatMap.value.needsUpdate=true
 for(const [key,file] of [['Meadow','meadow'],['Trail','trail'],['Needles','needles'],['Mud','mud']]){
  layers['g'+key]={value:image('art/'+file+'.webp',repeat)};layers['n'+key]={value:image('art/'+file+'-n.webp',repeat)}
 }
 const skyInfo=fetch('art/sky/skies.json').then(r=>r.json()).then(list=>{for(const k of list){
  k.tex=image('art/sky/'+k.name+'.webp',t=>{t.wrapS=T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping;t.generateMipmaps=false;t.minFilter=T.LinearFilter});skies[k.name]=k
 }}).catch(e=>console.warn('skies',e))
 const depthTarget=size=>{const d=new T.DepthTexture(size,size);d.type=T.UnsignedIntType;return new T.WebGLRenderTarget(size,size,{depthTexture:d,depthBuffer:true,generateMipmaps:false})}
 const sizes=[1024,1536,2048,2048,3072,4096]
 let q=settings.q,shadowSize=sizes[q]||2048
 const near=depthTarget(shadowSize),far=depthTarget(shadowSize),top=depthTarget(2048)
 const uni={lightDir:{value:new T.Vector3()},sunDir:{value:new T.Vector3()},lightColor:{value:new T.Vector3()},skyAmb:{value:new T.Vector3()},groundAmb:{value:new T.Vector3()},front:{value:new T.Vector3()},
  tick:{value:0},airView:{value:0},coast:{value:0},storm:{value:0},flash:{value:0},fire:{value:0},warm:{value:0},lamp:{value:0},day:{value:1},rays:{value:1},night:{value:0},submerged:{value:0},
  nearMap:{value:near.depthTexture},farMap:{value:far.depthTexture},topMap:{value:top.depthTexture},skyTex:{value:maps.sky},skyA:{value:blank},skyB:{value:blank},skyRot:{value:new T.Vector4()},skyRange:{value:new T.Vector2(1,1)},skyTint:{value:new T.Vector3(.3,.35,.4)},aoMap:{value:contact},
  nearMatrix:{value:new T.Matrix4()},farMatrix:{value:new T.Matrix4()},topMatrix:{value:new T.Matrix4()},shadowInfo:{value:new T.Vector4(1/shadowSize,1/shadowSize,200,260)}}

 const skymat=new T.ShaderMaterial({uniforms:uni,side:T.BackSide,depthWrite:false,
  vertexShader:HEAD+`void main(){pos=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w*.99999;}`,
  fragmentShader:COMMON+`
  // The far coast to the east, seen only on the last flight: a hazy band of hills that rises
  // out of the horizon as the aircraft comes closer (coast goes from 0 to 1).
  vec4 farCoast(vec3 d){
   float a=atan(d.z,d.x),w=(1.-smoothstep(.55,1.25,abs(a)))*coast;
   if(w<=0.)return vec4(0.);
   float ridge=.005+.012*(.5+.5*sin(a*6.3+1.1))*(.7+.3*sin(a*21.+.4))+.0022*sin(a*57.)+.0012*sin(a*131.+2.);
   ridge+=.026*exp(-pow((a-.22)/.11,2.))+.014*exp(-pow((a+.38)/.09,2.));
   float top=ridge*w*w,base=-.0016*w,h=clamp((d.y-base)/max(top-base,1e-5),0.,1.);
   float m=(1.-smoothstep(top-.0004,top+.0006,d.y))*step(base,d.y)*smoothstep(0.,.08,w);
   vec3 rock=mix(vec3(.11,.15,.11),vec3(.2,.23,.25),h);
   vec3 lit=rock*(skyAmb*1.4+lightColor*.32*(.6+.4*max(0.,-sunDir.x)));
   float sand=(1.-smoothstep(0.,.12,h))*smoothstep(.55,.9,coast);
   lit=mix(lit,(skyAmb+lightColor*.5)*vec3(.62,.58,.48),sand*.6);
   vec3 col=mix(lit,fogTint(d),.82-.38*coast);
   return vec4(col,m);
  }
  void main(){
   vec3 d=normalize(pos);
   if(submerged>.5){gl_FragColor=vec4(waterFog(d),1.);return;}
   vec4 shore=coast>0.?farCoast(d):vec4(0.);
   if(d.y>=0.){
    vec3 col=skyColor(d);
    float s=max(dot(d,sunDir),0.);
    col+=smoothstep(.99965,.99985,s)*vec3(9.,7.,4.5)*day*(1.-warm*.4)*(1.-storm);
    gl_FragColor=vec4(mix(col,shore.rgb,shore.a),1.);return;
   }
   float len=-(.48+cameraPosition.y)/min(-.0001,d.y);
   vec2 xy=cameraPosition.xz+len*d.xz;
   float wave=.43*sin(17.*xy.y+2.*tick+1.6*sin(xy.x*4.1))+.23*sin(32.*xy.y-tick*1.7+4.*sin(xy.x*3.9+tick*.4));
   wave*=clamp(28./len,.05,1.)*(1.+1.3*storm);
   vec3 r=normalize(vec3(d.x+wave*.02,-d.y+.05*wave,d.z));
   float fres=.02+.98*pow(1.-max(-d.y,0.),5.);
   vec3 deep=mix(vec3(.01,.025,.04),vec3(.03,.11,.14),day);
   vec3 col=mix(deep,skyColor(r),clamp(fres*.9+.08,0.,1.));
   col+=lightColor*pow(max(dot(r,sunDir),0.),900.)*3.5;
   gl_FragColor=vec4(mix(mix(col,fogTint(d),.35),shore.rgb,shore.a),1.);
  }`})
 const sky=new T.Mesh(new T.SphereGeometry(460,48,24),skymat);sky.frustumCulled=false;sky.renderOrder=-1;scene.add(sky)

 const surface=(group,o={})=>{
  const mat=group.mat,leaves=group.leaves?1:0,metal=/tin|rust|clad|asphalt|slab|paint|livery/.test(mat)?1:0,coat=/paint|livery/.test(mat)?1:0,bump=o.normal||normalMaps[mat]
  const defines={...(/slab|asphalt/.test(mat)?{PAVEMENT:1}:{}),...(mat==='pool'?{POOL:1}:{}),...(mat==='dashOn'?{PANEL:1}:{}),...(group.ground?{GROUND:1}:{}),...(o.defines||{})}
  return new T.ShaderMaterial({defines,uniforms:{...uni,...layers,bumpMap:{value:bump||blank},strength:{value:bump?1:0},albedo:{value:o.map||maps[mat]||blank},plant:{value:group.fine&&!o.map?1:0},leaf:{value:leaves},metal:{value:metal},coat:{value:coat},soil:{value:/soil|sand/.test(mat)?1:0},fur:{value:mat==='fur'?1:0},cutoff:{value:o.cutoff||.32}},side:T.DoubleSide,
  vertexShader:HEAD+`
  attribute vec3 tint; varying vec3 al,nn; varying vec2 texUV; uniform float plant;
  #ifdef USE_SKINNING
  #include <skinning_pars_vertex>
  #endif
  void main(){
   mat4 m=modelMatrix;
   #ifdef USE_INSTANCING
   m=m*instanceMatrix;
   #endif
   vec3 transformed=position,objectNormal=normal;
   #ifdef USE_SKINNING
   #include <skinbase_vertex>
   #include <skinnormal_vertex>
   #include <skinning_vertex>
   #endif
   pos=(m*vec4(transformed,1.)).xyz;
   pos.x+=plant*(1.-uv.y)*(.034+.09*storm)*sin(pos.x*2.+pos.z*1.3+tick*(1.8+2.2*storm));
   #ifdef SCAN
   al=vec3(1.);
   #else
   al=tint;
   #endif
   texUV=uv;nn=mat3(m)*(objectNormal/vec3(dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz)));
   gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
  }`,fragmentShader:COMMON+`
  varying vec3 al,nn; varying vec2 texUV;
  uniform sampler2D albedo,aoMap,bumpMap; uniform float strength,leaf,metal,coat,soil,cutoff,fur;
  #ifdef GROUND
  uniform sampler2D splatMap,gMeadow,gTrail,gNeedles,gMud,nMeadow,nTrail,nNeedles,nMud;uniform vec4 splatArea;
  float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(fract(sin(dot(i,vec2(127.1,311.7)))*43758.5),fract(sin(dot(i+vec2(1.,0.),vec2(127.1,311.7)))*43758.5),f.x),
    mix(fract(sin(dot(i+vec2(0.,1.),vec2(127.1,311.7)))*43758.5),fract(sin(dot(i+vec2(1.,1.),vec2(127.1,311.7)))*43758.5),f.x),f.y);}
  // Two scales of each scanned texture, mixed by noise, hide the repeat.
  vec3 layer(sampler2D t,vec2 uv,float k){return mix(texture2D(t,uv).rgb,texture2D(t,uv*.29+vec2(.37,.71)).rgb,k);}
  void ground(inout vec3 base,inout vec3 n){
   vec4 w=texture2D(splatMap,(pos.xz-splatArea.xy)/splatArea.zw);
   vec2 uv=pos.xz*.42;
   float k=smoothstep(.3,.7,vnoise(pos.xz*.07)),br=vnoise(pos.xz*.55)*.5+vnoise(pos.xz*.13)*.5;
   vec3 m=layer(gMeadow,uv,k),t=layer(gTrail,uv*1.15,k),e=layer(gNeedles,uv*1.5,k)*vec3(.6,.55,.5),u=layer(gMud,uv,k);
   e=mix(e,u*.8,smoothstep(.45,.7,vnoise(pos.xz*.3))*.6);
   m*=vec3(.8,.95,.72);m*=mix(vec3(1.),vec3(1.14,1.02,.72),clamp((w.a-.5)*1.5+(br-.5)*1.2,0.,1.)*.75);
   float hm=dot(m,vec3(.33));
   float a1=smoothstep(.42,.62,w.r+(dot(t,vec3(.33))-hm)*.9+(br-.5)*.3);
   float a2=smoothstep(.38,.62,w.g*1.25+(dot(e,vec3(.33))-hm)*.6+(br-.5)*.35);
   float a3=smoothstep(.38,.62,w.b+(dot(u,vec3(.33))-hm)*.6+(br-.5)*.4);
   vec3 c=mix(m,e,a2);c=mix(c,t,a1);c=mix(c,u,a3);
   vec3 sn=texture2D(nMeadow,uv).xyz;sn=mix(sn,texture2D(nNeedles,uv*1.5).xyz,a2);sn=mix(sn,texture2D(nTrail,uv*1.15).xyz,a1);sn=mix(sn,texture2D(nMud,uv).xyz,a3);
   sn=sn*2.-1.;
   vec3 X=normalize(vec3(n.y,-n.x,0.)),Z=cross(X,n);
   n=normalize(n*max(sn.z,.2)+X*sn.x-Z*sn.y);
   base=c*.74;
  }
  #endif
  void main(){
   #ifdef GROUND
   vec3 base=vec3(1.);
   #else
   vec4 sampleColor=texture2D(albedo,texUV);if(sampleColor.a<cutoff)discard;
   vec3 base=al*sampleColor.rgb;
   #endif
   vec3 ray=pos-cameraPosition;float depth=length(ray);vec3 dir=ray/depth;
   vec3 n=normalize(nn);
   if(!gl_FrontFacing&&leaf<.5)n=-n;
   #ifdef GROUND
   ground(base,n);
   #else
   if(strength>.5){
    vec3 a=dFdx(pos),b=dFdy(pos);vec2 da=dFdx(texUV),db=dFdy(texUV);
    vec3 tx=cross(b,n)*da.x+cross(n,a)*db.x,ty=cross(b,n)*da.y+cross(n,a)*db.y;
    vec3 sampleN=texture2D(bumpMap,texUV).xyz*2.-1.;
    n=normalize(n+.8*(tx*sampleN.x-ty*sampleN.y)*inversesqrt(max(1e-12,max(dot(tx,tx),dot(ty,ty)))));
   }
   #endif
   // Fur: fine strand noise in the colour and soft light that wraps round the body.
   if(fur>.5){vec3 q=floor(pos*vec3(160.,260.,160.));base*=.82+.36*fract(sin(dot(q,vec3(12.9898,78.233,37.719)))*43758.5453);}
   float under=smoothstep(-.42,-.6,pos.y);
   if(soil>.5){
    float wet=smoothstep(.25,-.35,pos.y);base*=1.-wet*.42;
    base=mix(base,base*vec3(.62,.86,.86),under);
   }
   float vis=shadowAt(pos,leaf>.5?vec3(0.,1.,0.):n);
   float sky=skyVis(pos);
   float occl=max(step(31.9,max(abs(pos.x),abs(pos.z))),texture2D(aoMap,pos.xz/64.+.5).r);
   occl=mix(occl,1.,smoothstep(.46,1.15,pos.y));
   if(pos.y<.24&&pos.z>70.){
    vec2 p=pos.xz-vec2(8.,176.);
    float contact=.42*exp(-dot(p*p,vec2(.018,.001)))+.2*exp(-dot(p*p,vec2(.001,.027)));
    p=pos.xz-vec2(158.,90.);
    contact+=.51*exp(-dot(p*p,vec2(.28,.12)))+.21*exp(-dot(p*p,vec2(.04,.96)));
    occl*=1.-contact;
   }
   float ndl=leaf>.5?.35+.65*abs(dot(n,lightDir)):fur>.5?max(0.,(dot(lightDir,n)+.4)/1.4):max(0.,dot(lightDir,n));
   vec3 amb=mix(groundAmb,skyAmb,n.y*.5+.5)*(.36+.64*sky)*occl;
   amb+=(groundAmb*.55+skyAmb*.25)*(1.-sky)*occl;
   amb+=lightColor*vec3(.11,.1,.09)*(1.-sky)*occl;
   // Under a roof, daylight bounced off the sunlit floor and through open doors reaches walls
   // and ceilings far more than the sky's own light, so interiors do not sink to black.
   amb+=lightColor*vec3(.1,.095,.085)*(1.-sky)*(1.-max(n.y,0.))*occl;
   // Outdoors, walls facing away from the sun still get light bounced off the sunlit ground and
   // the walls around them, so a shaded side reads as a grey wall in shade, not a black cutout.
   amb+=lightColor*vec3(.075,.07,.06)*sky*(1.-abs(n.y))*occl;
   vec3 direct=lightColor*ndl*vis;
   if(leaf>.5)direct+=lightColor*vis*pow(max(dot(dir,lightDir),0.),3.)*.45*vec3(.9,1.,.6);
   vec3 col=base*(amb*1.05+direct*1.12);
   if(fur>.5)col+=base*lightColor*vis*pow(1.-abs(dot(n,dir)),3.)*.45;
   vec3 hv=normalize(lightDir-dir);
   float gloss=metal>.5?60.:soil>.5?18.+70.*smoothstep(.2,-.4,pos.y):24.;
   col+=lightColor*pow(max(dot(n,hv),0.),gloss)*vis*(metal>.5?.5:.12)*(1.-leaf)*(1.-fur);
   // Clear coat on painted skins: a sharp highlight and the sky reflected at grazing angles.
   #ifdef PANEL
   col+=base*vec3(.45,.91,.73);
   #endif
   #ifdef PAVEMENT
   if(pos.y<.14&&abs(n.y)>.69&&depth<55.){
    vec2 uv=pos.xz*.14;
    float patchiness=texture2D(albedo,uv).r*.72+texture2D(albedo,uv*.41).g*.28;
    vec2 pt=pos.xz;
    float pools=sin(pt.x*.49+sin(pt.y*1.27)*.87)+sin(pt.y*.75+sin(pt.x*1.82)*.42);
    float wet=smoothstep(1.26,1.66,pools+.92*(patchiness-.4))*(1.-smoothstep(33.,55.,depth));
    vec3 lake=reflect(dir,normalize(mix(n,vec3(0.,1.,0.),.9)));
    float fres=.036+.96*pow(1.-clamp(-dir.y,0.,1.),5.);
    vec3 glint=lightColor*pow(max(0.,dot(lake,lightDir)),128.)*vis;
    col=mix(col,col*.67+(fogTint(lake)*(.15+.72*sky)+glint)*fres,wet);
   }
   #endif
   #ifdef POOL
   // Still spring water: a dark bed seen through the surface, the sky and the canopy above
   // reflected more at grazing angles, slow rings from the inflow, and a sharp sun glint.
   {
    vec2 q=(pos.xz-vec2(0.,-4.))*7.;float rr=length(q);
    vec2 g=.012*vec2(sin(q.x*.9+tick*.8+sin(q.y*.7)),cos(q.y*.8-tick*.7+sin(q.x*.6)))+.01*normalize(q+1e-4)*sin(rr*2.2-tick*2.1)*exp(-rr*.08);
    vec3 wn=normalize(vec3(g.x,1.,g.y));
    vec3 r=reflect(dir,wn);r.y=abs(r.y);
    float f=.02+.98*pow(1.-max(dot(-dir,wn),0.),5.);
    float edge=smoothstep(1.,.55,length((pos.xz-vec2(0.,-4.))/vec2(1.22,.86)));
    vec3 bed=mix(vec3(.2,.17,.12),vec3(.05,.06,.05),edge)*(amb*1.05+direct*.75);
    vec3 env=fogTint(r)*mix(.18,1.,sky)*mix(.55,1.,occl);
    col=mix(bed,env,f)+lightColor*pow(max(dot(r,lightDir),0.),300.)*vis*3.;
   }
   #endif
   if(coat>.5){
    vec3 r=reflect(dir,n);float f=.04+.96*pow(1.-max(dot(-dir,n),0.),5.);
    vec3 env=mix(groundAmb*.7,fogTint(r),smoothstep(-.15,.2,r.y))*mix(.22,1.,sky)*mix(.5,1.,occl);
    col=mix(col,env,f*.55)+lightColor*pow(max(dot(n,hv),0.),220.)*vis*.9;
   }
   if(under>0.){
    vec2 c=pos.xz*1.7;
    float caustic=pow(abs(sin(c.x+tick*1.1+sin(c.y*1.3+tick))*sin(c.y*1.1-tick*.8+sin(c.x*.9))),3.);
    col+=base*lightColor*caustic*vis*.9*under;
    col*=mix(vec3(1.),vec3(.55,.8,.82),under);
   }
   float flame=fire*(3.1+.12*sin(tick*25.))/(1.+dot(pos-vec3(-6.,.6,-2.),pos-vec3(-6.,.6,-2.)));
   // The survivors' fire on the mainland airfield always burns.
   vec3 mc=pos-vec3(2718.,2.1,214.);flame+=(3.4+.14*sin(tick*23.+1.))/(1.+.8*dot(mc,mc));
   col+=vec3(1.,.42,.13)*base*flame;
   col+=base*lamp*6.*pow(max(dot(front,dir),0.),26.)/(1.+.15*depth*depth);
   if(storm>0.&&leaf<.5&&fur<.5){
    // Rain-soaked: darker, with the grey sky glancing off upward-facing surfaces.
    float w=storm*sky*smoothstep(.35,.85,n.y);
    vec3 rr=reflect(dir,n);float f=.04+.96*pow(1.-max(dot(-dir,n),0.),5.);
    col=mix(col,col*.6+fogTint(rr)*f*.7,w*.85);
   }
   if(submerged>.5)col=underwater(col,ray,depth);
   else{
    float path=depth*mix(1.,.36,airView);
    float haze=1.-exp(-(.0024+.006*storm)*max(0.,path-3.)-.000014*path*path);
    haze*=1.-.55*smoothstep(8.,40.,pos.y);
    col=mix(col,fogTint(dir),haze);
    col+=inscatter(ray,depth)*sky;
   }
   gl_FragColor=vec4(col,1.);
  }`})
 }
 const depthMat=(group,o={})=>new T.ShaderMaterial({uniforms:{albedo:{value:o.map||maps[group.mat]||blank},plant:{value:group.fine&&!o.map?1:0},tick:uni.tick,cut:{value:group.leaves?1:0}},side:T.DoubleSide,
  vertexShader:`uniform float plant,tick;varying vec2 texUV;
  #ifdef USE_SKINNING
  #include <skinning_pars_vertex>
  #endif
  void main(){mat4 m=modelMatrix;
  #ifdef USE_INSTANCING
  m=m*instanceMatrix;
  #endif
  vec3 transformed=position;
  #ifdef USE_SKINNING
  #include <skinbase_vertex>
  #include <skinning_vertex>
  #endif
  vec3 p=(m*vec4(transformed,1.)).xyz;p.x+=plant*(1.-uv.y)*.034*sin(p.x*2.+p.z*1.3+tick*1.8);texUV=uv;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader:`uniform sampler2D albedo;uniform float cut;varying vec2 texUV;
  void main(){if(cut>.5&&texture2D(albedo,texUV).a<.4)discard;gl_FragColor=vec4(1.);}`})
 const add=(group,item)=>{
  const key=group.mat+(group.fine?'/fine':'')+(group.ground?'/ground':'')
  if(!materials[key]){materials[key]=surface(group);depthMats[key]=depthMat(group)}
  const mesh=new T.Mesh(group.geo,materials[key]);mesh.userData={group,item,depth:depthMats[key],main:materials[key]}
  if(group.rotor)mesh.position.set(158,1.31,85.88)
  else if(!item){mesh.matrixAutoUpdate=false;mesh.matrixWorldAutoUpdate=false}
  group.mesh=mesh;scene.add(mesh);meshes.push(mesh)
 }
 land.batches.forEach(group=>add(group));land.items.forEach(it=>it.map.forEach(group=>add(group,it)))

 // Photoscanned rocks, fallen trunks, ferns and dry branches drawn as instances. Until they
 // load (or if they fail to), the hand-built stand-ins tagged 'scan' in land.js stay visible.
 const scanned=fetch('models/models.json').then(r=>r.json()).then(async info=>{
  const mats={},bins={}
  const material=name=>mats[name]||=(info.materials?.[name]?{map:image('models/'+info.materials[name].map,repeat),normal:info.materials[name].normal?image('models/'+info.materials[name].normal,repeat):null,alpha:info.materials[name].alpha}
   :{map:image('models/'+name+'.webp',repeat),normal:image('models/'+name+'-n.webp',repeat),alpha:/fern/.test(name)})
  let made=0
  const want={rock:['rocks1','rocks2'],trunk1:['trunk1'],trunk2:['trunk2'],fern:['fern'],twigs:['twigs']}
  for(const set of Object.values(want))for(const k of set)if(info[k]&&!bins[k])bins[k]=fetch('models/'+info[k].file).then(r=>r.arrayBuffer())
  for(const k in bins)bins[k]=await bins[k]
  const variants={},cells=new Map()
  for(const [model,sets] of Object.entries(want))variants[model]=sets.flatMap(k=>info[k]?info[k].variants.map(v=>({...v,bin:bins[k]})):[])
  for(const sc of land.scans){
   const list=variants[sc.model];if(!list?.length)continue
   const v=list[sc.v%list.length],key=sc.model+'|'+(sc.v%list.length)+'|'+Math.floor(sc.x/24)+'|'+Math.floor(sc.z/24)
   if(!cells.has(key))cells.set(key,{model:sc.model,v,list:[]})
   cells.get(key).list.push(sc)
  }
  const geos=new Map(),m4=new T.Matrix4(),qt=new T.Quaternion(),yAxis=new T.Vector3(0,1,0),p3=new T.Vector3(),s3=new T.Vector3()
  const view=(buf,Type,off,n)=>off%Type.BYTES_PER_ELEMENT?new Type(buf.slice(off,off+n*Type.BYTES_PER_ELEMENT)):new Type(buf,off,n)
  const partGeo=(v,i)=>{
   const id=v.name+'/'+i;if(geos.has(id))return geos.get(id)
   const pt=v.parts[i],geo=new T.BufferGeometry(),b=v.bin
   geo.setAttribute('position',new T.BufferAttribute(view(b,Float32Array,pt.pos,pt.verts*3),3))
   geo.setAttribute('normal',new T.BufferAttribute(view(b,Int8Array,pt.nrm,pt.verts*4),4,true))
   geo.setAttribute('uv',new T.BufferAttribute(view(b,Float32Array,pt.uv,pt.verts*2),2))
   geo.setIndex(new T.BufferAttribute(pt.wide?view(b,Uint32Array,pt.idx,pt.count):view(b,Uint16Array,pt.idx,pt.count),1))
   geos.set(id,geo);return geo
  }
  const range={fern:[16,22,30,38,48,60],twigs:[11,15,20,26,32,42]}
  for(const {model,v,list} of cells.values())v.parts.forEach((pt,i)=>{
   const mat=material(pt.mat);made++
   const small=model==='fern'||model==='twigs',group={mat:pt.mat,leaves:model==='fern',fine:small,scanned:true,range:range[model]}
   const key='scan/'+pt.mat
   if(!materials[key]){
    materials[key]=surface(group,{map:mat.map,normal:mat.normal,defines:{SCAN:1},cutoff:mat.alpha?.5:-1})
    depthMats[key]=depthMat(group,{map:mat.map})
   }
   const mesh=new T.InstancedMesh(partGeo(v,i),materials[key],list.length)
   const w=v.max[0]-v.min[0],d=v.max[2]-v.min[2]
   list.forEach((sc,j)=>{
    const k=model==='rock'?sc.s/max(w,d):sc.s
    s3.set(k,sc.sy??k,sc.sz??k);if(model==='rock'&&sc.sy==null)s3.y*=.8+.4*((j*.618)%1)
    m4.compose(p3.set(sc.x,sc.y,sc.z),qt.setFromAxisAngle(yAxis,sc.rot),s3);mesh.setMatrixAt(j,m4)
   })
   mesh.computeBoundingSphere();group.bounds=mesh.boundingSphere
   mesh.frustumCulled=true;mesh.userData={group,depth:depthMats[key],main:materials[key]}
   scene.add(mesh);meshes.push(mesh)
  })
  if(made)for(const m of meshes)if(m.userData.group.scan)m.userData.group.hide=true
 }).catch(e=>console.warn('scans',e))
 // The player's body for the third-person view: one of two skinned characters
 // (tools/human.py), fetched when first shown.
 const people={},heroInfo=fetch('models/hero.json').then(r=>r.ok?r.json():null).catch(()=>null)
 function person(key){
  if(people[key])return people[key]
  const slot=people[key]={ready:false}
  // Survivors on the mainland load their own characters under keys like 'oleg#2'. A key built on
  // the two player characters ('m#2') gets them with other clothes.
  const base=key.split('#')[0],npc=key.includes('#')
  heroInfo.then(async info=>{
   const I=info?.people?.[base];if(!I)return
   const buf=await fetch('models/'+I.file).then(r=>r.arrayBuffer())
   const cloth={top:'knit',pants:'twill',boots:'leather'}
   const tex={skin:'hero-'+base+'-skin',hair:'hero-'+base+'-hair',strands:'hero-'+base+'-strands',eye:'hero-'+base+'-eye'}
   const made=body(T,I,buf,pt=>{
    const c=cloth[pt.mat],group={mat:'hero-'+pt.mat,leaves:pt.mat==='strands'||pt.mat==='hair'}
    const map=c?image('models/cloth-'+c+'.webp',repeat):tex[pt.mat]?image('models/'+tex[pt.mat]+'.webp',t=>{t.anisotropy=4}):blank
    const normal=c?image('models/cloth-'+c+'-n.webp',repeat):null
    const main=surface(group,{map,normal,cutoff:group.leaves?.45:-1,defines:{HERO:1}})
    if(pt.mat==='eye')main.uniforms.coat.value=1
    if(pt.mat==='skin')main.uniforms.fur.value=0
    return [main,depthMat(group,{map})]
   })
   const bowGroup={mat:'hero-bow'},bow=new T.Group()
   for(const g of bowParts(T)){const main=surface(bowGroup,{map:blank}),m=new T.Mesh(g,main);m.userData={main,depth:depthMat(bowGroup),part:'bow'};m.frustumCulled=false;bow.add(m);made.parts.push(m)}
   bow.visible=false;scene.add(bow)
   if(npc&&(base==='f'||base==='m')){
    const n=+key.split('#')[1]||0,wear={top:[[.5,.68,1],[1.05,.55,.4],[.62,.82,.55]][n%3],pants:[[.7,.72,.8],[.55,.5,.45],[.9,.85,.7]][n%3]}
    for(const m of made.parts){const k=wear[m.userData.part],a=m.geometry.attributes.tint;if(!k||!a)continue;for(let i=0;i<a.count*3;i++)a.array[i]*=k[i%3];a.needsUpdate=true}
   }
   Object.assign(slot,made,{bow,ready:true});made.root.visible=false;scene.add(made.root)
  }).catch(e=>console.warn('hero',e))
  return slot
 }
 const heroParts=()=>Object.values(people).filter(p=>p.ready).flatMap(p=>p.parts)
 // The survivors at the camp: idle standing characters, loaded only when the player is near.
 function placeCrowd(list,dt){
  for(const [k,p] of Object.entries(people))if(p.ready&&k.includes('#'))p.root.visible=false
  if(!list)return
  for(const h of list){
   const p=person(h.key);if(!p.ready)continue
   p.root.visible=true;p.root.position.set(h.x,h.y,h.z);p.root.rotation.set(0,-h.yaw,0)
   p.pose(h,dt);p.root.updateMatrixWorld(true)
  }
 }
 function placeHero(h,dt){
  for(const [k,p] of Object.entries(people))if(p.ready&&!k.includes('#')){p.root.visible=!!h?.show&&k===h.key;p.bow.visible=p.root.visible&&!!h.bow}
  if(!h)return
  const p=person(h.key);if(!p.ready||!h.show)return
  p.root.position.set(h.x,h.y,h.z);p.root.rotation.set(0,-h.yaw,0)
  p.pose(h,dt);p.root.updateMatrixWorld(true)
  if(h.bow){bowPlace(T,p.bones,h.yaw,p.bow);p.bow.updateMatrixWorld(true)}
 }
 // Skinned animals (tools/beasts.py). Until they load, or if they fail to, the jointed stand-ins
 // from land.js stay in place.
 const herd=[],chains={shark:['snout','head','chest','mid','hips','tail','fluke'],fish:['head','body','tail'],herring:['head','body','tail']}
 let herdInfo=null,herdBuilt=false
 const loadTex=path=>new Promise(ok=>{const t=new T.Texture();t.flipY=false;repeat(t);const i=new Image();i.onload=()=>{t.image=i;t.needsUpdate=true;ok(t)};i.onerror=()=>ok(null);i.src=path})
 fetch('models/beasts.json').then(r=>r.ok?r.json():null).then(async info=>{
  if(!info)return
  const [buf,fur,furN]=await Promise.all([fetch('models/beasts.bin').then(r=>r.arrayBuffer()),loadTex('models/fur.webp'),loadTex('models/fur-n.webp')])
  const geos={};for(const [k,a] of Object.entries(info.animals))geos[k]=species(T,a,buf)
  const mats={}
  const material=kind=>mat=>{
   const sea=!!chains[kind],key=mat==='eye'?'eye':sea&&mat!=='eye'?'hide':'fur'
   if(!mats[key]){
    const group={mat:key==='fur'?'fur':'beast-'+key}
    const main=surface(group,key==='fur'?{map:fur||blank,normal:furN}:{map:blank})
    if(key==='eye')main.uniforms.coat.value=1
    mats[key]=[main,depthMat(group)]
   }
   return mats[key]
  }
  herdInfo={info,geos,material}
 }).catch(e=>console.warn('beasts',e))
 function buildHerd(){
  const {info,geos,material}=herdInfo
  const add=(kind,item,z,extra)=>{
   if(!info.animals[kind])return
   const c=creature(T,info.animals[kind],geos[kind],material(kind))
   c.root.visible=false;scene.add(c.root);herd.push({kind,item,z,c,...extra})
   item.skinned=true;for(const L of z?.limbs||[])L.it.skinned=true
  }
  for(const z of land.zoo)add(z.type,z.body,z)
  land.swimmers.forEach((it,i)=>add(it.type,it,null,{phase:i*1.7}))
 }
 const herdParts=()=>herd.flatMap(h=>h.c.parts)
 function placeHerd(t){
  if(!herdBuilt){if(!herdInfo||!land.zoo)return;herdBuilt=true;buildHerd()}
  for(const h of herd){
   const it=h.item,r=h.c.root
   r.visible=!!it.active;if(!it.active)continue
   r.position.copy(it.pos);r.rotation.set(it.tilt||0,it.rot,it.roll||0,'YXZ')
   if(camera.position.distanceToSquared(it.pos)>90*90)continue
   if(h.z)(animate[h.kind]||animate.bird)(h.c.by,h.z,t)
   else animate.swim(h.c.by,it,t,chains[h.kind],it.speed||0,it.phase??h.phase,h.kind==='shark')
  }
 }
 let lastHero=0
 const ready=Promise.all([skyInfo,scanned]).then(()=>Promise.all(pending))

 // Sea surface with refraction tint from the analytic sea floor, foam and reflections.
 const sea=new T.Mesh(new T.CircleGeometry(1150,96).rotateX(-PI/2),new T.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,side:T.DoubleSide,
  vertexShader:HEAD+`void main(){pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
  fragmentShader:COMMON+`
  float shore(float x){return -18.-3.2*sin(x*.128)-1.4*sin(x*.38);}
  // Outside the island's ground (x -150..270, z up to 360) there is only open sea.
  float floorAt(vec2 p){if(p.x>1800.){float d=p.x-(2440.+30.*sin(p.y*.012)+10.*sin(p.y*.043+1.));return d<0.?max(-12.,-1.5+d*.12):min(1.5,-1.5+d*.1);}if(p.x>270.||p.x<-150.||p.y>360.)return -15.;float s=shore(p.x),d=p.y-s;return d>-6.?max(-1.5,min(0.,(d-1.6)*.28)):max(-15.,-1.5+(d+6.)*.1-max(0.,-30.-d)*.42);}
  vec2 waves(vec2 p,float t){
   vec2 g=vec2(0.);
   for(int i=0;i<6;i++){
    float fi=float(i),a=fi*1.7+.4,k=1.3*pow(1.55,fi);vec2 d=vec2(sin(a),cos(a)*.7-.3);
    float ph=dot(d,p)*k+t*sqrt(9.8*k)*.55+fi*2.1;
    g+=d*k*cos(ph)*.045/pow(1.8,fi);
   }
   return g;
  }
  void main(){
   vec3 ray=pos-cameraPosition;float dist=length(ray);vec3 dir=ray/dist;
   float bed=floorAt(pos.xz),depth=-.48-bed;
   if(depth<.005)discard;
   vec2 g=waves(pos.xz,tick)*clamp(30./dist,.15,1.)*(1.+1.4*storm);
   // Long, low swells keep the ocean moving even after the ripples
   // fall below a pixel. No additional textures or reflection pass.
   if(airView>.0){
    vec2 phase=vec2(dot(pos.xz,vec2(.19,.074)),dot(pos.xz,vec2(-.042,.37)));
    g+=airView*vec2(.024,.013)*cos(phase+tick*vec2(.82,1.05)+.45*sin(phase.yx));
   }
   vec3 n=normalize(vec3(-g.x,1.,-g.y));
   if(submerged>.5){
    // From below: the sky shows through a bright window overhead, elsewhere the surface mirrors the sea.
    vec3 m=normalize(vec3(g.x*.35,-1.,g.y*.35)),tr=refract(dir,m,1.33);
    vec3 col=dot(tr,tr)<.01?waterFog(vec3(0.,.35,0.))*.85:skyColor(normalize(tr))*.9+lightColor*pow(max(dot(normalize(tr),sunDir),0.),180.)*5.;
    col=mix(col,waterFog(dir),smoothstep(.62,.5,dir.y)*.6);
    gl_FragColor=vec4(underwater(col,ray,dist),1.);return;
   }
   vec3 r=reflect(dir,n);r.y=abs(r.y);
   float fres=.02+.98*pow(1.-max(dot(-dir,n),0.),5.);
   vec3 refl=skyColor(r);
   float vis=shadowAt(pos,vec3(0.,1.,0.));
   float thick=depth/max(.12,-dir.y);
   vec3 deep=mix(vec3(.004,.02,.032),vec3(.02,.12,.15),day);
   vec3 tint=mix(vec3(.05,.3,.3),deep,1.-exp(-thick*.35));
   vec3 body=tint*(skyAmb*.7+lightColor*.45*vis);
   float alpha=1.-exp(-thick*1.25);
   vec3 col=mix(body,refl,fres);
   col+=lightColor*pow(max(dot(r,sunDir),0.),220.)*4.*vis;
   float foam=smoothstep(.32,.05,depth)*(.55+.45*sin(pos.z*3.1-tick*1.6+sin(pos.x*1.3)*2.));
   foam*=smoothstep(.2,.75,hash(floor(pos.xz*9.))*.4+.6*sin(pos.x*7.+tick)*sin(pos.z*6.3-tick*1.3)*.5+.5);
   col=mix(col,(skyAmb+lightColor*vis)*.92,foam*.85);
   alpha=clamp(max(alpha,foam*.9)+fres*.4,0.,1.);
   float viewDist=dist*mix(1.,.36,airView);
   float haze=1.-exp(-(.0024+.006*storm)*max(0.,viewDist-3.)-.000014*viewDist*viewDist);
   col=mix(col,fogTint(dir),haze);
   col+=inscatter(ray,dist);
   gl_FragColor=vec4(col,alpha*(1.-smoothstep(mix(330.,820.,airView),mix(430.,1100.,airView),dist)));
  }`}))
 sea.position.y=-.48;sea.frustumCulled=false;sea.renderOrder=5;scene.add(sea)
 // Rain: streaks falling with the wind in a box that travels with the camera. A drop is hidden
 // below the highest surface above it (the top-down depth map), so roofs and canopies keep it dry.
 const DROPS=7000,drop=new Float32Array(DROPS*6),tip=new Float32Array(DROPS*2)
 for(let i=0;i<DROPS;i++){const r=[Math.random(),Math.random(),Math.random()];drop.set([...r,...r],i*6);tip[i*2+1]=1}
 const rainGeo=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(drop,3)).setAttribute('tip',new T.BufferAttribute(tip,1))
 const rain=new T.LineSegments(rainGeo,new T.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,
  vertexShader:HEAD+`attribute float tip;varying float fade;
  void main(){
   vec3 box=vec3(28.,16.,28.),vel=vec3(2.2,-10.5,.7),lo=cameraPosition-box*vec3(.5,.42,.5);
   vec3 p=mod(position*box+vel*tick*(.85+.3*position.y)-lo,box)+lo;
   p-=normalize(vel)*.62*tip;
   vec4 q=topMatrix*vec4(p.x,0.,p.z,1.);vec2 uv=q.xy*.5+.5;
   float roof=shadowInfo.z-texture2D(topMap,uv).r*shadowInfo.w;
   bool dry=!(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.||p.y>roof+.05);
   float d=length(p.xz-cameraPosition.xz);
   fade=!dry&&fract(position.x*91.7+position.z*37.3)<storm?(1.-smoothstep(9.,14.,d))*storm:0.;
   pos=p;gl_Position=fade>0.?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.);
  }`,
  fragmentShader:HEAD+`varying float fade;
  void main(){gl_FragColor=vec4((skyAmb*.9+lightColor*.25+vec3(flash*.8))*vec3(.85,.9,.95),fade*.32);}`}))
 rain.frustumCulled=false;rain.renderOrder=6;rain.visible=false;scene.add(rain)
 // Specks drifting in the water around the swimmer.
 const specks=new Float32Array(2400);for(let i=0;i<2400;i++)specks[i]=Math.random()*20
 const motes=new T.Points(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(specks,3)),new T.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:HEAD+`void main(){vec3 p=position+vec3(sin(tick*.3+position.y)*.4,tick*.06,cos(tick*.25+position.x)*.4);
   p=mod(p-cameraPosition+10.,20.)-10.+cameraPosition;pos=p;
   vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(60./-v.z,1.,6.);}`,
  fragmentShader:COMMON+`void main(){if(pos.y>-.5)discard;vec2 c=gl_PointCoord-.5;float a=smoothstep(.5,.1,length(c));
   float d=length(pos-cameraPosition);gl_FragColor=vec4(waterFog(vec3(0.,1.,0.))*2.2*a*exp(-d*.12),1.);}`}))
 motes.frustumCulled=false;motes.renderOrder=6;motes.visible=false;scene.add(motes)

 // Shadow and sky-visibility cameras.
 const lightCam=new T.OrthographicCamera(-1,1,1,-1,.5,700),topCam=new T.OrthographicCamera(-256,256,256,-256,0,260)
 topCam.position.set(60,200,166);topCam.up.set(0,0,-1);topCam.lookAt(60,0,166);topCam.updateMatrixWorld()
 const tmp=new T.Vector3(),right=new T.Vector3(),upv=new T.Vector3()
 function renderDepth(target,cam,filter){
  sky.visible=sea.visible=motes.visible=false
  for(const m of meshes){
   const it=m.userData.item
   m.material=m.userData.depth
   const group=m.userData.group
   m.visible=it?it.active&&!it.skinned&&!group.dynamic&&(!g.cam?.flying||target===near||!it.craft):!group.aerial&&!group.hide&&!group.dynamic&&!group.interior&&!group.rotor&&filter(group)
   if(it){m.position.copy(it.pos);m.rotation.set(it.tilt||0,it.rot,it.roll||0,'YXZ')}
  }
  for(const m of heroParts())m.material=m.userData.depth
  for(const m of herdParts())m.material=m.userData.depth
  const shown=Object.values(people).filter(p=>p.ready&&p.root.visible)
  if(target!==near)for(const p of shown)p.root.visible=false
  gl.setRenderTarget(target);gl.clear();gl.render(scene,cam);gl.setRenderTarget(null)
  for(const m of meshes)m.material=m.userData.main
  for(const m of heroParts())m.material=m.userData.main
  for(const m of herdParts())m.material=m.userData.main
  for(const p of shown)p.root.visible=true
  sky.visible=sea.visible=true;motes.visible=uni.submerged.value>.5
 }
 function aim(center,radius,size){
  const L=uni.lightDir.value
  right.crossVectors(L,Math.abs(L.y)>.99?new T.Vector3(0,0,1):new T.Vector3(0,1,0)).normalize();upv.crossVectors(right,L).normalize()
  const texel=radius*2/size
  const a=Math.round(center.dot(right)/texel)*texel,b=Math.round(center.dot(upv)/texel)*texel,c=center.dot(L)
  tmp.copy(right).multiplyScalar(a).addScaledVector(upv,b).addScaledVector(L,c)
  lightCam.left=-radius;lightCam.right=radius;lightCam.top=radius;lightCam.bottom=-radius;lightCam.updateProjectionMatrix()
  lightCam.position.copy(tmp).addScaledVector(L,320);lightCam.up.copy(upv);lightCam.lookAt(tmp);lightCam.updateMatrixWorld()
  return new T.Matrix4().multiplyMatrices(lightCam.projectionMatrix,lightCam.matrixWorldInverse)
 }
 renderDepth(top,topCam,gr=>!gr.fine)
 uni.topMatrix.value.multiplyMatrices(topCam.projectionMatrix,topCam.matrixWorldInverse)

 // Post-processing targets.
 const half=gl.extensions.has('EXT_color_buffer_float')||gl.extensions.has('EXT_color_buffer_half_float')
 const fmt={type:half?T.HalfFloatType:T.UnsignedByteType,depthBuffer:false,generateMipmaps:false}
 let hdr,bloomA,bloomB,bloomC,bloomD
 const quad=new T.Mesh(new T.PlaneGeometry(2,2)),post=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,0,1);post.add(quad);quad.frustumCulled=false
 const pass=(frag,extra={})=>new T.ShaderMaterial({uniforms:{src:{value:null},texel:{value:new T.Vector2()},...extra},depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D src;uniform vec2 texel;varying vec2 uv0;'+frag})
 const bright=pass(`void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,mod(float(i),2.)<1.?-1.:1.)*texel;c+=texture2D(src,uv0+o).rgb;}c*=.25;
  float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.3,3.,l),1.);}`)
 const blur=pass(`uniform vec2 axis;void main(){vec3 c=texture2D(src,uv0).rgb*.227;
  c+=(texture2D(src,uv0+axis*texel*1.385).rgb+texture2D(src,uv0-axis*texel*1.385).rgb)*.316;
  c+=(texture2D(src,uv0+axis*texel*3.23).rgb+texture2D(src,uv0-axis*texel*3.23).rgb)*.07;gl_FragColor=vec4(c,1.);}`,{axis:{value:new T.Vector2(1,0)}})
 const copy=pass(`void main(){gl_FragColor=texture2D(src,uv0);}`)
 const grade=pass(`uniform sampler2D glowA,glowB;uniform float glow,grain,tick,night,exposure;
  vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
  uniform float under,clock;
  void main(){
   vec2 uv=uv0+under*vec2(sin(uv0.y*23.+clock*1.9),cos(uv0.x*19.+clock*1.6))*.0022;
   vec3 c=texture2D(src,uv).rgb;
   c+=(texture2D(glowA,uv0).rgb*.55+texture2D(glowB,uv0).rgb*.75)*glow;
   c=pow(max(c,0.),vec3(2.2))*exposure;c+=.004;
   c=aces(c);
   c=pow(c,vec3(1./2.2));
   float l=dot(c,vec3(.2126,.7152,.0722));
   c=mix(vec3(l),c,.88-night*.22);
   c=mix(c,c*vec3(1.015,1.,.975),smoothstep(.45,1.,l));
   c=mix(c,c*vec3(.97,.99,1.03),smoothstep(.45,0.,l));
   vec2 v=uv0-.5;c*=1.-dot(v,v)*.38;
   c+=(fract(sin(dot(uv0*vec2(1371.,977.)+tick,vec2(12.9898,78.233)))*43758.5)-.5)*grain;
   gl_FragColor=vec4(c,1.);}`,{glowA:{value:null},glowB:{value:null},glow:{value:1},grain:{value:.018},tick:{value:0},night:{value:0},exposure:{value:1.22},under:{value:0},clock:{value:0}})
 function run(material,src,target,w,h,setup){
  quad.material=material;material.uniforms.src.value=src;material.uniforms.texel.value.set(1/w,1/h);setup&&setup(material.uniforms)
  gl.setRenderTarget(target);gl.render(post,flat)
 }
 function resize(){
  const next=settings.q,desired=g.limited?1024:sizes[next]||2048
  if(q!==next||shadowSize!==desired){
   q=next;shadowSize=desired
   near.setSize(shadowSize,shadowSize);far.setSize(shadowSize,shadowSize)
   uni.shadowInfo.value.x=uni.shadowInfo.value.y=1/shadowSize
   farCenter=null
  }
  const samples=q>=2&&!g.limited?4:0
  if(hdr&&hdr.width===g.w&&hdr.height===g.h&&hdr.samples===samples)return
  gl.setSize(g.w,g.h,false)
  for(const t of [hdr,bloomA,bloomB,bloomC,bloomD])t?.dispose()
  hdr=new T.WebGLRenderTarget(g.w,g.h,{...fmt,depthBuffer:true,samples})
  const w4=max(1,g.w>>2),h4=max(1,g.h>>2),w8=max(1,g.w>>3),h8=max(1,g.h>>3)
  bloomA=new T.WebGLRenderTarget(w4,h4,fmt);bloomB=new T.WebGLRenderTarget(w4,h4,fmt)
  bloomC=new T.WebGLRenderTarget(w8,h8,fmt);bloomD=new T.WebGLRenderTarget(w8,h8,fmt)
  for(const t of [bloomA,bloomB,bloomC,bloomD])t.texture.minFilter=t.texture.magFilter=T.LinearFilter
 }
 // Sky keyframes by sun height: the night sky is a dimmed daytime scan, aligned to the moon.
 const keys=[['night',-.1],['golden',.2],['day',.55],['noon',.74]],moonDir=new T.Vector3(.42,.62,-.66).normalize()
 function setSky(L){
  const e=L.elevation,list=keys.filter(k=>skies[k[0]]?.tex?.image)
  if(!list.length)return
  let i=0;while(i<list.length-2&&e>list[i+1][1])i++
  const a=list[i],b=list[min(i+1,list.length-1)],t=a===b?0:smooth(a[1],b[1],e)
  const rot=(k,name)=>{const d=name==='night'?moonDir:L.sun;return k.sunAz/(2*PI)-Math.atan2(d.x,-d.z)/(2*PI)}
  const A=skies[a[0]],B=skies[b[0]]
  uni.skyA.value=A.tex;uni.skyB.value=B.tex;uni.skyRot.value.set(rot(A,a[0]),rot(B,b[0]),t,1);uni.skyRange.value.set(A.range,B.range)
  const lit=smooth(-.12,.28,e),bright=.0045+.3*lit*lit+.06*smooth(.3,.74,e)
  uni.skyTint.value.set(...mix3([.55,.72,1.25],[1,1,1],smooth(-.1,.1,e)).map(v=>v*bright))
 }
 let farCenter=null,farSun=null,farFront=null,frame=0,nextPanel=0,lastAir=false
 // Refresh the cockpit texture only when it can actually be seen.
 const gauge=maps.dashOn.image.getContext('2d')
 const center=new T.Vector3()
 function absDeck(cam){
  if(Math.abs(cam.x-8)>5||cam.z<140||cam.z>206||cam.y<4.4)return 0
  return cam.y<7.62?1:cam.y>8.25?2:3
 }
 function draw(){gl.info.reset();
  const L=g.light,cam=g.cam
  const airborne=cam.flying&&cam.y>8
  if(cam.dials&&g.t>=nextPanel){
   dashboard(gauge,true,cam.dials);maps.dashOn.needsUpdate=true;nextPanel=g.t+.105
  }
  uni.airView.value=cam.flying?smooth(3,26,cam.y):0
  if(lastAir!==airborne){farCenter=null;lastAir=airborne}
  const step=min(.1,max(0,g.t-lastHero));placeHero(cam.hero,step);placeCrowd(cam.crowd,step);lastHero=g.t
  placeHerd(g.t)
  uni.lightDir.value.copy(L.key);uni.sunDir.value.copy(L.sun);uni.lightColor.value.fromArray(L.color)
  uni.skyAmb.value.fromArray(L.sky);uni.groundAmb.value.fromArray(L.ground)
  setSky(L)
  uni.day.value=L.day;uni.warm.value=L.warm;uni.night.value=1-L.day
  const sub=camera.position.y< -.48;uni.submerged.value=+sub;motes.visible=sub;rain.visible=!sub&&!g.room&&(L.storm||0)>.02
  uni.rays.value=+settings.rays;uni.tick.value=g.t;uni.coast.value=cam.coast||0;uni.storm.value=L.storm||0;uni.flash.value=L.flash||0;uni.fire.value=+cam.fire;uni.lamp.value=+cam.lamp
  camera.getWorldDirection(uni.front.value)
  const ahead=uni.front.value.clone().setY(0)
  if(ahead.lengthSq()<1e-6)ahead.set(0,0,-1)
  ahead.normalize()
  center.set(cam.x,cam.y,cam.z).addScaledVector(ahead,12)
  // Distant cascade follows the player in steps; near cascade every frame.
  if(!farCenter||farFront.dot(ahead)<.48||farCenter.distanceToSquared(camera.position)>(airborne?1156:196)||farSun.angleTo(L.key)>.004||g.snap){
   farCenter=camera.position.clone();farSun=L.key.clone();farFront=ahead.clone()
   const c2=camera.position.clone().addScaledVector(ahead,70)
   if(airborne)c2.y=10
   uni.farMatrix.value.copy(aim(c2,airborne?190:130,shadowSize))
   renderDepth(far,lightCam,gr=>!gr.fine&&(!airborne||!gr.room&&gr.mat!=='spray'&&!gr.scanned))
  }
  const reach=q<2?22:30
  uni.nearMatrix.value.copy(aim(center,reach,shadowSize))
  renderDepth(near,lightCam,gr=>gr.bounds.center.distanceToSquared(center)<(gr.bounds.radius+reach*1.5)**2&&(!gr.fine||gr.bounds.center.distanceToSquared(camera.position)<(gr.bounds.radius+14)**2))
  const deck=absDeck(cam)
  const nearRange=[9,13,19,25,31,42][q],farRange=[110,140,170,210,260,340][q]
  for(const m of meshes){
   const {item,group}=m.userData
   if(item){m.visible=item.active&&!item.skinned&&(!group.dynamic||!!cam.flags?.[group.dynamic]===group.powered);m.position.copy(item.pos);m.rotation.set(item.tilt||0,item.rot,item.roll||0,'YXZ');continue}
   if(group.aerial&&!cam.flying||airborne&&(group.room||group.interior||group.fine&&cam.y>42)){m.visible=false;continue}
   if(g.room&&group.room!==g.room){m.visible=false;continue}
   if(group.rotor){m.visible=true;m.rotation.z=cam.spin||0;continue}
   if(group.hide||group.interior&&!(deck&group.interior)||group.dynamic&&!!cam.flags?.[group.dynamic]!==group.powered){m.visible=false;continue}
   const landmark=cam.flying&&(group.forest&&airborne||group.aerial||group.mat==='asphalt'||group.mainland&&!group.fine)
   const range=group.range?.[q]??(group.fine?nearRange:farRange)
   const limit=group.bounds.radius+(landmark?945:sub?min(60,range):airborne&&group.scanned?min(85,range):range)
   m.visible=group.bounds.center.distanceToSquared(camera.position)<limit*limit
  }
  // Centre the sea ahead of the camera: an object exactly under a level camera projects to w=0.

  sea.position.x=camera.position.x+ahead.x*40;sea.position.z=camera.position.z+ahead.z*40
  sea.visible=!g.room
  gl.setRenderTarget(hdr);gl.clear();gl.render(scene,camera)
  const w4=bloomA.width,h4=bloomA.height
  const bloom=q>0&&!g.limited
  if(bloom){
  run(bright,hdr.texture,bloomA,g.w,g.h)
  run(blur,bloomA.texture,bloomB,w4,h4,u=>u.axis.value.set(1,0))
  run(blur,bloomB.texture,bloomA,w4,h4,u=>u.axis.value.set(0,1))
  run(copy,bloomA.texture,bloomC,w4,h4)
  run(blur,bloomC.texture,bloomD,bloomC.width,bloomC.height,u=>u.axis.value.set(1.6,0))
  run(blur,bloomD.texture,bloomC,bloomC.width,bloomC.height,u=>u.axis.value.set(0,1.6))
  }
  run(grade,hdr.texture,null,g.w,g.h,u=>{u.glowA.value=bloom?bloomA.texture:blank;u.glowB.value=bloom?bloomC.texture:blank;u.glow.value=bloom?1:0;u.tick.value=frame++%97;u.night.value=1-L.day;u.under.value=+sub;u.clock.value=g.t})
 }
 return {resize,draw,ready}
}
