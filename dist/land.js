import {buildWorkshop} from './workshop.js'
import {dashboard} from './instruments.js'
import {airport} from './airport.js'
import {airlinerLivery,auroraLivery,cabinLining,foil} from './craft.js'
import * as T from './three.js'
import {MAIN,coastX,mainlandHeight,survivors} from './mainland.js'
export const TAU=2*Math.PI,sin=Math.sin,cos=Math.cos,max=Math.max,min=Math.min,abs=Math.abs,hyp=Math.hypot,clamp=(x,l=0,h=1)=>max(l,min(x,h))
let seed=625
const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
const range=(a,b)=>a+(b-a)*rand(),pick=a=>a[Math.floor(rand()*a.length)]
export const shore=x=>-18-3.2*sin(x*.128)-1.4*sin(x*.38)
export const waters=-.48,cabins=[[10,7,-1],[-21,33,1],[10,53,-1]]
export const paths=[[0,-12,0,25,1.35],[0,21,0,96,2.9],[0,7,9,7,1.1],[0,33,-19,33,1],[0,53,10,53,1],[0,64,202,64,3.25],[158,64,158,87,3],[-6,-2,-3,-4,.95]]
export const airportArea=(x,z)=>x>-66&&x<82&&z>90&&z<260||x>140&&x<224&&z>0&&z<324
// The sea floor: a sandy shelf you can walk on under water, then a drop-off into deep water.
export const reef=-30
export function seabed(x,z){
 const d=z-shore(x),y=-1.5+(d+6)*.1-max(0,reef-d)*.42
 return max(-15,y+(.13*sin(x*.9+z*.35)+.07*sin(x*2.3-z*1.7))*clamp(-(d+6)/6)+.6*sin(x*.07)*sin(z*.11)*clamp(-(d+10)/10))
}
export function terrain(x,z){
 if(x>MAIN.west)return mainlandHeight(x,z)
 // Beyond the walkable area, taper the island to the sea instead of leaving
 // invisible land under the aircraft and a vertical rectangular cut-off.
 const rim=max(-150-x,x-270,z-360)
 if(rim>0){
  const coast=32+8*sin(x*.072+z*.039)+5*cos(z*.15-x*.031)
  if(rim>coast+20)return -15
  const h=terrain(clamp(x,-150,270),min(360,z))
  return min(h>0?h*(1-clamp(rim/coast)):h,(coast-rim)*.34)
 }
 if(z-shore(x)<-6)return seabed(x,z)
 const sand=max(-1.5,min(0,(z-shore(x)-1.6)*.28))
 if(airportArea(x,z))return 0
 let hill=clamp(min(abs(x)-24,abs(z-64)-6,max(86-z,-x-68,x-85,z-265),max(137-x,x-226))/18)
 return sand+hill*clamp((z-shore(x)-6)/8)*(1.1+sin(x*.25)*cos(z*.14)+.37*sin(x*.9+sin(z))+.3*cos(z*.51)+clamp((-x-72)/44)*19)
}
function distance(x,z,[a,b,c,d]){
 const t=clamp(((x-a)*(c-a)+(z-b)*(d-b))/((c-a)**2+(d-b)**2))
 return hyp(x-a-t*(c-a),z-b-t*(d-b))
}
export function grassAt(x,z){
 let d=min(hyp(x+6,z+2)-2.2,hyp(x,z+4)-1.55,z-shore(x)-2.3)
 if(airportArea(x,z))return -1
 for(const path of paths)d=min(d,distance(x,z,path)-path[4])
 for(const [a,b] of cabins)d=min(d,max(abs(x-a)-4.9,abs(z-b)-3.9))
 return d+.16*sin(x*4.2+sin(z*8))+.09*sin(z*6.1+x)
}
function canvas(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);return c
}
export async function textures(progress){
 const tex={},files={asphalt:'asphalt_02',tin:'metal_plate_02',rust:'rusty_metal_sheet',slab:'concrete_floor_02',sand:'coast_sand_01',sky:'sky',log:'pine_bark',wood:'rough_wood',planks:'brown_planks_03',roof:'grey_roof_01',soil:'forest_ground_04',rock:'mossy_rock',fern:'fern',grass:'grass',branch:'branch',spray:'spray',pine0:'pine0',pine1:'pine1',pine2:'pine2',leaf:'leaf',shrub0:'shrub0',shrub1:'shrub1',cloth:'../models/cloth-twill'}
 let count=0
 await Promise.all(Object.keys(files).map(async k=>{
  const image=new Image();image.src='art/'+files[k]+'.webp';await image.decode()
  tex[k]=image;progress(5+Math.round(++count*50/Object.keys(files).length))
 }))
 tex.dashOn=canvas(1536,512,c=>dashboard(c,true))
 tex.dashOff=canvas(1536,512,c=>dashboard(c,false))
 tex.white=canvas(2,2,c=>{c.fillStyle='white';c.fillRect(0,0,2,2)});tex.pool=canvas(2,2,c=>{c.fillStyle='#24302d';c.fillRect(0,0,2,2)});tex.fur=tex.white;tex.paint=tex.white
 tex.livery=airlinerLivery(canvas);tex.livery2=auroraLivery(canvas);tex.cabin=cabinLining(canvas)
 // Corrugated steel cladding for hangar walls: one tile is 1.2 m square, six ribs across it.
 // Paint in a chalky grey-green, darker in the valleys, with dirt running down the sheet.
 {
  const N=512,P=N/6,seed=(()=>{let s=91;return()=>(s=(s*16807)%2147483647)/2147483647})()
  tex.clad=canvas(N,N,c=>{
   for(let x=0;x<N;x++){const f=.5+.5*cos(TAU*x/P),l=Math.round(150+44*f);c.fillStyle=`rgb(${l+6},${l+4},${l-6})`;c.fillRect(x,0,1,N)}
   for(let i=0;i<260;i++){const x=seed()*N,y=seed()*N,len=(.1+seed()*.5)*N,g=c.createLinearGradient(0,y,0,y+len);g.addColorStop(0,`rgba(70,62,48,${.05+seed()*.12})`);g.addColorStop(1,'rgba(70,62,48,0)');c.fillStyle=g;c.fillRect(x,y,1+seed()*4,len);c.fillRect(x,y-N,1+seed()*4,len)}
   for(let i=0;i<40;i++){c.fillStyle=seed()<.6?`rgba(120,96,64,${.04+seed()*.07})`:`rgba(240,240,230,${.04+seed()*.06})`;c.beginPath();c.ellipse(seed()*N,seed()*N,20+seed()*90,10+seed()*50,0,0,TAU);c.fill()}
   for(let i=0;i<22;i++){c.fillStyle=`rgba(130,70,35,${.15+seed()*.25})`;c.beginPath();c.ellipse(seed()*N,seed()*N,2+seed()*7,2+seed()*12,0,0,TAU);c.fill()}
  })
  tex.cladN=canvas(N,N,c=>{for(let x=0;x<N;x++){const sl=sin(TAU*x/P),r=Math.round(128+105*sl),b=Math.round(128+127*Math.sqrt(max(0,1-(.82*sl)**2)));c.fillStyle=`rgb(${r},128,${b})`;c.fillRect(x,0,1,N)}})
 }
 for(let [k,w,h] of [['fern',128,512],['branch',256,256]])tex[k]=canvas(w,h,c=>c.drawImage(tex[k],0,0,w,h))
 // Needle sprays, distant firs, broadleaf clusters, shrubs and grass are cards rendered
 // from full-detail Poly Haven scans by tools/bake.py.
 tex.flower=canvas(256,256,c=>{
  for(let i=0;i<13;i++){let x=range(18,238),y=range(19,174)
   c.strokeStyle='#737839';c.lineWidth=3;c.beginPath();c.moveTo(128,257);c.lineTo(x,y);c.stroke()
   for(let a=0;a<6;a++){c.fillStyle=i%4?'#fff8df':'#ffbd32';c.beginPath();c.arc(x+cos(a*1.05)*7,y+sin(a*1.05)*7,5,0,TAU);c.fill()}
   c.fillStyle='#e29524';c.beginPath();c.arc(x,y,4,0,TAU);c.fill()}
 })
 for(const name of ['МЕТЕО','СКЛАД','АРХИВ','A  /  01','B  /  02','27','09','ПОЛОСА','АЭРОПОРТ','РОДНИК','ТАБЛО','A380','S–2','ВЫХОД','МАЯК'])tex[name]=canvas(512,128,(c,w,h)=>{
  c.drawImage(tex.rust,0,0,w,h);c.fillStyle='#142221ce';c.fillRect(0,0,w,h)
  c.strokeStyle='#e8debd';c.lineWidth=3;c.strokeRect(8,8,w-16,h-16)
  c.fillStyle='#ffe8b0';c.textAlign='center';c.font='bold 86px Arial';c.fillText(name,256,94,454)
 })
 tex.panel=canvas(768,256,(c,w,h)=>{
  c.fillStyle='#293139';c.fillRect(0,0,w,h)
  for(let k=0;k<8;k++)for(let j=0;j<2;j++){
   c.save();c.translate(48+96*k,60+128*j)
   if(k===3||k===4){c.fillStyle='#111b1e';c.fillRect(-46,-57,92,114);c.fillStyle='#19434b';c.fillRect(-38,-45,76,36);c.fillStyle='#654b32';c.fillRect(-38,-9,76,36)}
   else{c.fillStyle='#10151a';c.beginPath();c.arc(0,0,42,0,TAU);c.fill();for(let a=0;a<30;a++){c.rotate(.21);c.fillStyle='#cedeaa';c.fillRect(0,30,1,a%5?4:9)}c.rotate(rand()*5);c.fillRect(-1,-30,2,45)}
   c.restore()
  }
 })
 tex.rug=canvas(256,512,c=>{
  c.fillStyle='#893c32';c.fillRect(0,0,256,512)
  for(let i=0;i<4;i++){c.lineWidth=3;c.strokeStyle=i%2?'#cb9255':'#e3ca93';c.strokeRect(6+i*6,6+i*6,244-12*i,500-12*i)}
  for(let i=0;i<3;i++)for(let j=0;j<4;j++){
   const a=74+i*53,b=78+j*118
   for(let u of [27,18,9]){c.fillStyle=u===27?'#cf9b65':u===18?'#334945':'#e6d89c';c.beginPath();c.moveTo(a-u,b);c.lineTo(a,b-u*1.86);c.lineTo(a+u,b);c.lineTo(a,b+u*1.86);c.fill()}
  }
  for(let i=0;i<512;i+=2){c.fillStyle='#00000018';c.fillRect(0,i,256,1)}
 })
 tex.blanket=canvas(128,128,c=>{
  c.fillStyle='#ded6c9';c.fillRect(0,0,128,128)
  for(let i of [6,19,34,41,105,110,117]){c.fillStyle='#fff6e44a';c.fillRect(i,0,4,128);c.fillRect(0,i,128,4)}
  c.fillStyle='#35292938';c.fillRect(0,62,128,28);c.fillRect(64,0,28,128)
 })
 tex.ball=canvas(256,256,c=>{
  c.fillStyle='#ff923b';c.fillRect(0,0,256,256)
  for(let i=0;i<256;i+=8)for(let j=0;j<256;j+=8){c.fillStyle='#b15021';c.beginPath();c.arc(i+j%16/2,j,3.3,0,7);c.fill();c.fillStyle='#ffb068';c.beginPath();c.arc(i+j%16/2,j+1,2.4,0,7);c.fill()}
 })
 // Wall charts in the three huts: a contour map of the pass, a weather log and an airfield plan.
 for(let k=0;k<3;k++)tex['poster'+k]=canvas(512,320,(c,w,h)=>{
  c.fillStyle='#e9dcb8';c.fillRect(0,0,w,h)
  for(let i=0;i<900;i++){c.fillStyle=`rgba(${90+rand()*60|0},${70+rand()*40|0},40,${rand()*.08})`;c.fillRect(rand()*w,rand()*h,range(1,9),range(1,9))}
  c.strokeStyle='#5e5a48';c.lineWidth=1
  if(k===0){
   for(let r=0;r<11;r++){c.strokeStyle=r%5?'#8b7653':'#5a4630';c.lineWidth=r%5?1:2;c.beginPath()
    for(let a=0;a<=64;a++){const t=a/64*TAU,q=150-r*12+9*sin(t*3+r*.7)+6*cos(t*5);c[a?'lineTo':'moveTo'](300+cos(t)*q*1.25,130+sin(t)*q*.72)}c.stroke()}
   c.strokeStyle='#4f7f9e';c.lineWidth=5;c.beginPath();c.moveTo(0,250);c.bezierCurveTo(140,230,260,290,512,262);c.stroke()
   c.setLineDash([7,6]);c.strokeStyle='#a33a2a';c.lineWidth=2.5;c.beginPath();c.moveTo(60,236);c.bezierCurveTo(150,170,250,190,300,130);c.stroke();c.setLineDash([])
   c.fillStyle='#a33a2a';c.beginPath();c.arc(300,130,6,0,TAU);c.fill()
  }else if(k===1){
   c.strokeStyle='#7d755d';for(let i=0;i<9;i++){c.beginPath();c.moveTo(24,40+i*26);c.lineTo(488,40+i*26);c.stroke()}
   for(let j=0;j<8;j++){c.beginPath();c.moveTo(24+j*58,40);c.lineTo(24+j*58,248);c.stroke()}
   c.strokeStyle='#2f4d6b';c.lineWidth=2.5;c.beginPath();for(let j=0;j<=24;j++)c[j?'lineTo':'moveTo'](24+j*19.3,150+40*sin(j*.5)+range(-9,9));c.stroke()
   c.strokeStyle='#9b3d2c';c.beginPath();for(let j=0;j<=24;j++)c[j?'lineTo':'moveTo'](24+j*19.3,110-30*sin(j*.4+1)+range(-6,6));c.stroke()
  }else{
   c.fillStyle='#bdb39a';c.fillRect(60,120,400,36);c.fillStyle='#e9dcb8';for(let j=0;j<12;j++)c.fillRect(80+j*32,136,16,4)
   c.strokeStyle='#4a4537';c.lineWidth=2;c.strokeRect(120,40,90,60);c.strokeRect(300,46,64,46);c.beginPath();c.moveTo(165,100);c.lineTo(165,120);c.moveTo(332,92);c.lineTo(332,120);c.stroke()
   c.fillStyle='#4a4537';c.font='bold 18px Arial';c.fillText('A',158,77);c.fillText('B',326,76);c.fillText('18',70,144);c.fillText('36',430,144)
  }
  c.fillStyle='#3a3a30';c.font='bold 27px Arial';c.textAlign='center';c.fillText(['К А Р Т А   П Е Р Е В А Л А','М Е Т Е О Ж У Р Н А Л','С Х Е М А   А Э Р О Д Р О М А'][k],256,298)
 })
 // Birch bark.
 tex.birch=canvas(256,512,c=>{
  // Chalk-white bark with a faint warm tint, horizontal lenticels of every length that taper at
  // both ends, grey-black scars where branches fell, and thin curls of peeling bark.
  c.fillStyle='#e6e1d3';c.fillRect(0,0,256,512)
  for(let i=0;i<900;i++){c.fillStyle=`rgba(${150+rand()*60|0},${140+rand()*55|0},${115+rand()*50|0},.12)`;c.fillRect(rand()*256,rand()*512,range(2,20),range(1,3))}
  const dash=(x,y,l,t,a)=>{c.fillStyle=`rgba(${18+rand()*25|0},${16+rand()*20|0},${14+rand()*14|0},${a})`;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+l/2,y-t,x+l,y+range(-1,1));c.quadraticCurveTo(x+l/2,y+t,x,y);c.fill()}
  for(let i=0;i<260;i++){const x=range(-20,250),y=range(0,512);dash(x,y,range(3,18),range(.6,1.6),range(.35,.8))}
  for(let i=0;i<26;i++){const x=range(-30,240),y=range(0,512),l=range(18,60);dash(x,y,l,range(2,5),range(.7,.95));if(x+l>256)dash(x-256,y,l,range(2,5),.85)}
  for(let i=0;i<7;i++){const x=range(20,230),y=range(20,490);c.fillStyle='rgba(25,22,18,.9)';c.beginPath();c.moveTo(x,y);c.lineTo(x-range(12,26),y+range(8,16));c.lineTo(x+range(12,26),y+range(8,16));c.closePath();c.fill()}
  for(let i=0;i<14;i++){c.fillStyle='rgba(200,170,130,.35)';c.fillRect(range(0,240),range(0,512),range(8,30),range(2,5))}
 })
 tex.book=canvas(128,192,c=>{c.fillStyle='#33635e';c.fillRect(0,0,128,192);c.strokeStyle='#ffe6ae';c.strokeRect(8,8,112,176);c.font='bold 21px Arial';c.fillStyle='#ffe6ae';c.fillText('ДНЕВНИК',10,64,108)})
 return tex
}
const V=(x,y,z)=>new T.Vector3(x,y,z)
const up=V(0,1,0)
export function world(tex,progress){
 seed=75391
 const batches=new Map(),solid=[],items=[],places=[],trees=[],lights=[],scans=[]
 // Geometry made while proxy is set belongs to a batch flagged with that name. The WebGL
 // renderer hides 'scan' batches once the photoscanned models in land.scans are loaded and
 // 'ground' batches get the blended terrain material; the software renderer draws all.
 let proxy=''
 const hash=(x,z,k=0)=>{const v=sin(x*127.1+z*311.7+k*74.7)*43758.5453;return v-Math.floor(v)}
 const scan=(model,x,y,z,s,rot,v,extra={})=>scans.push({model,x,y,z,s,rot,v,...extra})
 // A moss-covered rock about as wide as a dodecahedron stone of radii w,d.
 // Each scanned rock variant as [half width, half depth, lowest y, highest y] in model units
 // (rocks1 then rocks2, as models.json lists them), so the walkable top matches the mesh.
 const shapes=[[1.12,1.68,-.66,.82],[1.33,1.63,-.47,.8],[1.05,1.04,-.41,.69],[1.06,.98,-.66,1.11],[.91,1.5,-.57,.63],[1.06,1.38,-.53,.73],[.6,.49,-.01,.52],[.81,.51,-.04,.57],[.79,.72,-.03,.7],[1.05,.57,-.32,.94],[1.1,.78,-.02,.74],[.98,.76,-.26,1.05],[.85,.61,-.09,.65]]
 const domes=[]
 function rock(x,y,z,w,d,tall=1){
  const s=1.9*max(w,d),rot=hash(x,z)*TAU,v=Math.floor(hash(z,x,1)*13),[a,b,lo,hi]=shapes[v],k=s/(2*max(a,b)),sy=k*(.8+.4*hash(x,z,2))*tall
  scan('rock',x,y,z,s,rot,v,{sy})
  const top=y+hi*sy
  if(top-terrain(x,z)>.18)domes.push({x,z,c:cos(rot),s:sin(rot),a:a*k*.9,b:b*k*.9,lo:y+lo*sy,top})
 }
 let room=0,interior=0,dynamic='',powered=false
 const section=n=>interior=n
 const variant=(key='',active=false)=>{dynamic=key;powered=active}
 const forest=new Map()
 let map=batches,ox=0,oz=0,s=0,c=1
 const set=(x=0,z=0,a=0)=>{ox=x;oz=z;s=sin(a);c=cos(a)}
 const pt=(x,y,z)=>[ox+c*x+s*z,y,oz+c*z-s*x]
 const color=(n,k=1)=>[((n>>16)&255)/255*k,((n>>8)&255)/255*k,(n&255)/255*k]
 const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
 const mul=(a,f)=>a.map(v=>v*f)
 const deadwood=[.5,.47,.43],white=[1,1,1],trim=color(0xffcf93,1.65),timber=color(0xffbf85,1.4),dark=color(0x915532,1.4),iron=color(0x46514b)
 function face(mat,p,q,r,t,col=white,u=1,v=1,normal,flip=false,u0=0,v0=0){
  let id=mat+(proxy?'#'+proxy:'')
  if(map===batches||map===forest){
   const tile=map===forest?54:/grass|flower|fern/.test(mat)?6:18
   id+='/'+Math.floor(p[0]/tile)+'/'+Math.floor(p[2]/tile)
  }
  if(room)id+='/hut'+room
  if(interior)id+='/deck'+interior
  if(dynamic)id+='/'+dynamic+powered

  let g=map.get(id)
  if(!g){g={mat,room,interior,dynamic,powered,rotor:dynamic==="rotor",xyz:[],uv:[],rgb:[],norm:[],leaves:/spray|grass|pine|fern|flower|leaf|shrub/.test(mat),fine:/grass|fern|flower/.test(mat)};if(proxy)g[proxy]=true;map.set(id,g)}
  if(typeof col==='number')col=color(col)
  let n=normal||V(...q).sub(V(...p)).cross(V(...r).sub(V(...p))).normalize().toArray()
  const each=Array.isArray(n[0])
  if(!each&&!Number.isFinite(n[0]))n=[0,1,0]
  const vert=(pos,a,b,i)=>{g.xyz.push(...pos);g.uv.push(flip?b*u:u0+a*u,flip?u0+a*v:v0+b*v);g.rgb.push(...(Array.isArray(col[0])?col[i]:col));g.norm.push(...(each?n[i]:n))}
  vert(p,0,1,0);vert(q,1,1,1);vert(r,.5+!!t*.5,0,2);if(t){vert(p,0,1,0);vert(r,1,0,2);vert(t,0,0,3)}
  return g
 }
 function collide(x,y,z,w,h,d,step=false){
  let [a,,b]=pt(x,y,z),hw=(abs(c)*w+abs(s)*d)/2,hd=(abs(s)*w+abs(c)*d)/2
  solid.push({x0:a-hw,x1:a+hw,z0:b-hd,z1:b+hd,lo:y-h/2,hi:y+h/2,step})
 }
 function box(x,y,z,w,h,d,col=timber,mat='wood',block=false){
  const a=x-w/2,b=x+w/2,l=y-h/2,r=y+h/2,f=z+d/2,k=z-d/2
  const p=pt(a,l,f),q=pt(b,l,f),o=pt(b,r,f),n=pt(a,r,f),P=pt(a,l,k),Q=pt(b,l,k),O=pt(b,r,k),N=pt(a,r,k)
  // Cladding keeps its ribs upright on every wall: u runs across the face, v up it, 1.2 m a tile.
  const panel=(p,q,o,n,W,H)=>mat==='clad'?face(mat,p,q,o,n,col,W/1.2,H/1.2):face(mat,p,q,o,n,col,min(W,H)*.6,max(W,H)*.48,null,W>H&&mat!=='planks')
  panel(p,q,o,n,w,h);panel(Q,P,N,O,w,h);panel(q,Q,O,o,d,h);panel(P,p,n,N,d,h);panel(n,o,O,N,w,d);panel(P,Q,q,p,w,d)
  if(block)collide(x,y,z,w,h,d,block===2)
 }
 const plain=(x,y,z,w,h,d,col,block=false)=>box(x,y,z,w,h,d,col,'white',block)
 function beam(a,b,r,col,mat='wood',N=5,r2=r){
  const start=V(...pt(...a)),end=V(...pt(...b)),dir=end.clone().sub(start).normalize()
  let X=V().crossVectors(dir,abs(dir.y)>.96?V(0,0,1):up).normalize(),Y=V().crossVectors(dir,X)
  const ring=(j,k)=>(k?end:start).clone().addScaledVector(X,cos(j*TAU/N)*(k?r2:r)).addScaledVector(Y,sin(j*TAU/N)*(k?r2:r)).toArray()
  const h=start.distanceTo(end)
  // Round stems get smooth normals, and bark runs on round the stem without a seam at every facet.
  const round=N>=6,bark=mat==='log'||mat==='birch',U=bark?max(1,Math.round(TAU*r*(mat==='log'?1.9:1)))/N:0
  const dn=j=>{const a=j*TAU/N,slope=(r-r2)/max(h,.01);return V().addScaledVector(X,cos(a)).addScaledVector(Y,sin(a)).addScaledVector(dir,slope).normalize().toArray()}
  for(let i=0;i<N;i++){
   const p=ring(i,false),q=ring(i+1,false),o=ring(i+1,true),n=ring(i,true)
   const nrm=round?[dn(i),dn(i+1),dn(i+1),dn(i)]:null
   // Bark tiles as square as round the stem, so the plates are not drawn out into long streaks.
   // A colour pair {lo,hi} shades the stem from its foot to its top.
   const cc=col.lo?[col.lo,col.lo,col.hi,col.hi]:col
   if(bark)face(mat,p,q,o,n,cc,U,h*(mat==='log'?1.55:.46),nrm,false,i*U)
   else face(mat,p,q,o,n,col,.23,h*.46,nrm)
   if(mat!=='log'||h<5){face(mat,n,o,end.toArray(),null,col.hi||col);face(mat,q,p,start.toArray(),null,col.lo||col)}
  }
 }
 const rod=(a,b,r,col)=>beam(a,b,r,col,'white',6)
 function stone(x,y,z,w,h,d,col,mat='rock',detail=0){
  const geo=new T.DodecahedronGeometry(1,detail),a=geo.attributes.position
  const P=i=>pt(x+a.getX(i)*w,y+a.getY(i)*h,z+a.getZ(i)*d)
  for(let i=0;i<a.count;i+=3)face(mat,P(i),P(i+1),P(i+2),null,col,.6,.6)
 }
 function label(text,x,y,z,w,h){face(text,pt(x-w/2,y-h/2,z),pt(x+w/2,y-h/2,z),pt(x+w/2,y+h/2,z),pt(x-w/2,y+h/2,z))}
 // A building block that can later move as a whole: built in world space like the rest, then
 // re-centred on its home spot and kept as an item. The propeller becomes its own item, centred
 // on the hub, so it can spin and follow the airframe.
 const crafts=[]
 function craft(name,x,z,hub,build){
  const m=new Map(),keep=map,n0=solid.length;map=m;build();map=keep;set()
  const rotor=new Map()
  for(const [k,g] of m){
   if(g.rotor){g.rotor=false;g.dynamic='';for(let j=0;j<g.xyz.length;j+=3){g.xyz[j]-=x;g.xyz[j+1]-=hub[1];g.xyz[j+2]-=z+hub[2]}rotor.set(k,g);m.delete(k);continue}
   for(let j=0;j<g.xyz.length;j+=3){g.xyz[j]-=x;g.xyz[j+2]-=z}
  }
  const base={type:'craft',r:5,rot:0,tilt:0,roll:0,vel:V(),asleep:true,active:true,craft:true}
  const it={...base,name,root:V(x,0,z),pos:V(x,0,z),map:m,boxes:solid.slice(n0)}
  const prop={...base,name:name+': винт',r:1,root:V(x,hub[1],z+hub[2]),pos:V(x,hub[1],z+hub[2]),map:rotor,hub}
  it.rotor=prop;items.push(it,prop);crafts.push(it);return it
 }
 function prop(name,x,y,z,type='ball',tint=0xe9a536){
  const root=pt(x,y,z),s0=s,c0=c,X=ox,Z=oz;map=new Map();set()
  let radius=.12
  if(type==='ball'){
   radius=.155
   const sphere=new T.SphereGeometry(.155,28,18).toNonIndexed(),a=sphere.attributes.position,uv=sphere.attributes.uv
   for(let i=0;i<a.count;i+=3){
    const pos=j=>[a.getX(j),a.getY(j),a.getZ(j)], shade=j=>mul(tint===0xf28b40?white:color(tint),.93+a.getY(j)*1.55)
    let b=face(tint===0xf28b40?'ball':'white',pos(i),pos(i+1),pos(i+2),null,[shade(i),shade(i+1),shade(i+2)])
    for(let j=0;j<3;j++){b.uv[b.uv.length-6+2*j]=uv.getX(i+j)*4;b.uv[b.uv.length-5+2*j]=uv.getY(i+j)*2}
   }
   for(let i=0;i<3;i++){const circle=a=>[i===0?0:cos(a)*.157,i===1?0:sin(a)*.157,i===2?0:(i?sin(a):cos(a))*.157];for(let j=0;j<18;j++)rod(circle(j*TAU/18),circle((j+1)*TAU/18),.005,0x50352a)}
  }else if(type==='bottle'){
   radius=.145;rod([0,-.144,0],[0,.099,0],.066,tint);rod([0,.10,0],[0,.14,0],.055,iron);rod([0,-.092,0],[0,-.044,0],.068,0xffe4b5)
  }else if(type==='mug'){
   radius=.073;rod([0,-.073,0],[0,.07,0],.083,tint);rod([0,.067,0],[0,.073,0],.086,0x3f4845);rod([0,.073,0],[0,.074,0],.077,0x261c17)
   for(let i=0;i<8;i++){const handle=j=>[.078+.048*sin(j*Math.PI/8),.046*cos(j*Math.PI/8),0];rod(handle(i),handle(i+1),.01,tint)}
  }else if(type==='log'){radius=.086;beam([-.27,0,0],[.27,0,0],.085,white,'log',8)}
  else if(type==='rock'){radius=.093;stone(0,0,0,.127,.092,.12,white)}
  else if(type==='card'){radius=.14;label('post',0,0,0,.375,.235)}
  else if(type==='battery'){radius=.14;plain(0,0,0,.34,.2,.19,0x2b2f31);for(const k of [-1,1])rod([k*.1,.1,0],[k*.1,.135,0],.022,0xb0874a)}
  else if(type==='gauge'){radius=.08;rod([0,-.03,0],[0,.03,0],.075,0x22272a);plain(0,.032,0,.1,.004,.1,0xe6e0cf)}
  else if(type==='sock'){
   // An airfield windsock: a striped fabric cone on a swivel hoop, hanging a little in a light wind.
   radius=.3
   for(let i=0;i<5;i++){
    const r0=.27-i*.03,r1=.25-(i+1)*.03,a=[0,-.06*i*i*.25,.12+i*.3],b=[0,-.06*(i+1)*(i+1)*.25,.12+(i+1)*.3]
    beam(a,b,r0,i%2?[1.25,1.24,1.18]:[1.35,.42,.12],'white',12,r1)
   }
   beam([0,0,.06],[0,0,.14],.285,[.3,.31,.3],'white',12,.285)
   rod([0,0,-.02],[0,0,.1],.025,[.3,.31,.3])
  }else if(type==='sockdown'){
   radius=.3
   for(let i=0;i<5;i++)beam([.09*sin(i*.9),.09-.012*i,.12+i*.28],[.09*sin((i+1)*.9),.09-.012*(i+1),.12+(i+1)*.28],.1-.012*i,i%2?[1.2,1.19,1.13]:[1.3,.42,.13],'white',9,.1-.012*(i+1))
   plain(.32,.03,-.12,.5,.04,.05,0x4b4e4a)
  }else if(type==='tip'){radius=.35;foil(face,pt,[{o:[-.42,.01,-.728],c:1.43,t:.1},{o:[.41,.01,-.6],c:1.23,t:.09}],{col:(x,up)=>up?(x>.76?[.74,.71,.65]:[.9,.87,.8]):[.72,.72,.7]});plain(.42,.01,-.5,.035,.05,.13,[.2,.75,.35])}
  else if(type==='rod'){radius=.1;rod([-.82,0,0],[.6,0,0],.009,0x3a3f36);rod([.6,0,0],[.86,0,0],.017,0x8a6a44);rod([.5,-.03,0],[.5,-.03,.05],.032,0x5c6366);rod([-.82,0,0],[.86,0,0],.0015,0xd9d4c4)}
  else if(type==='float'){radius=.03;rod([0,-.035,0],[0,0,0],.022,0xd8392b);rod([0,0,0],[0,.025,0],.02,0xf2efe6);rod([0,.025,0],[0,.07,0],.003,0xd8392b)}
  else if(type==='arrow'){
   // Shaft along -z: a dark steel point, birch shaft, three grey fletchings at the back.
   radius=.05;rod([0,0,-.33],[0,0,.36],.0045,0xb89a6a);rod([0,0,-.4],[0,0,-.33],.0075,0x3a3d40);rod([0,0,.355],[0,0,.37],.006,0x2b2320)
   for(let i=0;i<3;i++){const a=i*TAU/3,x=cos(a)*.022,y=sin(a)*.022,g=[.62,.6,.56];face('white',[0,0,.22],[x,y,.27],[x,y,.35],[0,0,.35],g);face('white',[0,0,.35],[x,y,.35],[x,y,.27],[0,0,.22],g)}
  }else if(type==='bow'){
   // A simple recurve bow, grip at the origin, limbs bending away from the archer (-z), string at +z.
   radius=.2;const P=y=>[0,y,.13*(y/.72)**2-.02*(abs(y)>.62?(abs(y)-.62)*10:0)]
   for(let i=-8;i<8;i++){const a=i*.09,b=(i+1)*.09,w=.017-abs(a+.045)*.012;rod(P(a),P(b),max(.006,w),abs(a)<.1?0x2c2420:0x6e4a2c)}
   rod(P(-.72),P(.72),.0012,0xd9d4c4);rod([0,-.06,-.004],[0,.06,-.004],.021,0x2c2420)
  }
  else if(type==='can'){
   // A 20-litre steel jerrycan: pressed body, three-bar handle and a capped spout.
   radius=.24;const red=0x7a2a20
   plain(0,0,0,.165,.45,.34,red);plain(0,.0,0,.172,.38,.27,0x5f2219)
   for(const k of [-.07,0,.07])rod([0,.226,k-.012],[0,.226,k+.012],.018,red)
   rod([0,.23,-.11],[0,.23,.11],.012,red);rod([0,.225,.13],[0,.29,.16],.024,0x5a5f5c);rod([0,.29,.16],[0,.31,.17],.028,0x2c3033)
  }
  else if(type==='herb'){
   // A clump of St John's wort: thin stems with small yellow flower heads.
   radius=.16
   for(let i=0;i<7;i++){const a=i*2.4,r=.03+.05*(i%3),x=cos(a)*r,z=sin(a)*r,h=.26+.07*((i*5)%3);rod([x*.4,-.14,z*.4],[x,h-.14,z],.006,0x4f6a33);plain(x,h-.13,z,.05,.03,.05,0xe2b62a);plain(x*.7,h*.6-.14,z*.7,.07,.008,.025,0x5d7a3a)}
  }
  else if(type==='plant'){
   // Specimens for the atlas of plants (episode 04): bracken, broadleaf plantain, haircap moss and
   // fireweed. Leaves are two-sided quads, stems thin rods; the base sits at y -.14.
   radius=.22;const leaf=(a,b,q,d,hex)=>{const k=color(hex);face('white',a,b,q,d,k);face('white',d,q,b,a,k)}
   if(name==='Папоротник'){
    radius=.3
    for(let i=0;i<6;i++){
     const a=i*1.05+.3,ca=cos(a),sa=sin(a);let prev=[0,-.14,0]
     for(let j=1;j<=7;j++){
      const f=j/7,r=.48*f,y=-.14+.42*f-.34*f*f,pnt=[ca*r,y,sa*r]
      rod(prev,pnt,.006,0x5b6b2c)
      const w=.09*(1-f*.75),nx=-sa*w,nz=ca*w,c=j%2?0x4e7a2a:0x5b8a31
      leaf([pnt[0],pnt[1],pnt[2]],[pnt[0]+nx,pnt[1]-.02,pnt[2]+nz],[prev[0]+nx*.8,prev[1]-.02,prev[2]+nz*.8],[prev[0],prev[1],prev[2]],c)
      leaf([prev[0],prev[1],prev[2]],[prev[0]-nx*.8,prev[1]-.02,prev[2]-nz*.8],[pnt[0]-nx,pnt[1]-.02,pnt[2]-nz],[pnt[0],pnt[1],pnt[2]],c)
      prev=pnt
     }
    }
   }else if(name==='Подорожник'){
    for(let i=0;i<7;i++){
     const a=i*.9,ca=cos(a),sa=sin(a),l=.23+.04*(i%3),w=.075,y=-.13+.01*(i%2)
     leaf([0,-.135,0],[ca*l*.5-sa*w,y+.02,sa*l*.5+ca*w],[ca*l,y+.035,sa*l],[ca*l*.5+sa*w,y+.02,sa*l*.5-ca*w],i%2?0x2b4a22:0x335427)
    }
    for(let i=0;i<3;i++){const a=i*2.1+.4,x=cos(a)*.03,z=sin(a)*.03;rod([x,-.13,z],[x*2.4,.14,z*2.4],.004,0x6c7a3b);rod([x*2.3,.05,z*2.3],[x*2.4,.15,z*2.4],.011,0x7d7046)}
   }else if(name==='Мох кукушкин лён'){
    for(let i=0;i<26;i++){const a=i*2.4,r=.015+.0075*i,x=cos(a)*r,z=sin(a)*r,h=.03+.02*((i*7)%3)/2;plain(x,-.14+h/2,z,.04,h,.04,i%3?0x2a4719:0x34561f)}
    for(let i=0;i<9;i++){const a=i*2.1,r=.03+.014*i,x=cos(a)*r,z=sin(a)*r;rod([x,-.1,z],[x*1.1,.02,z*1.1],.0025,0x8a4a24);plain(x*1.1,.025,z*1.1,.012,.022,.012,0x9b6a2e)}
   }else{
    // Fireweed: tall stems, narrow leaves, a pink raceme in the upper third.
    radius=.2
    for(let i=0;i<4;i++){
     const a=i*1.6,bx=cos(a)*.05,bz=sin(a)*.05,h=.78+.1*(i%2),top=[bx*1.6,h-.14,bz*1.6]
     rod([bx,-.14,bz],top,.007,0x6a5a3a)
     for(let j=1;j<6;j++){const y=-.14+h*j*.12,la=a+j*2.2,lx=cos(la)*.11,lz=sin(la)*.11,mx=bx*(1+j*.12),mz=bz*(1+j*.12);leaf([mx,y,mz],[mx+lx*.5-lz*.12,y+.03,mz+lz*.5+lx*.12],[mx+lx,y+.05,mz+lz],[mx+lx*.5+lz*.12,y+.03,mz+lz*.5-lx*.12],0x4d6e34)}
     for(let j=0;j<11;j++){const f=j/11,y=h-.14-.3*f,x=top[0]*(1-.1*f),z=top[2]*(1-.1*f),oa=j*2.4,r=.018+.02*f;plain(x+cos(oa)*r,y,z+sin(oa)*r,.02,.016,.02,j<3?0x8a466c:0xb04880)}
    }
   }
  }
  else if(type==='case'){
   // A waterproof orange case with two black latches, grown over a little on the sea floor.
   // Body and lid in sun-faded orange plastic with a darker seam, raised ribs at the corners,
   // patches of green-brown growth and silt on top, latches and a carry handle.
   radius=.2;plain(0,0,0,.46,.18,.3,0xa4511d);plain(0,.092,0,.42,.014,.26,0x8a4419);plain(0,.04,0,.47,.012,.31,0x6e3614)
   for(const x of [-.215,.215])for(const z of [-.135,.135])plain(x,0,z,.035,.185,.035,0x8f4719)
   for(const [x,z,w,d,c] of [[-.1,.04,.14,.1,0x5f6a36],[.08,-.06,.12,.08,0x6b6a45],[.13,.07,.07,.06,0x55603a],[-.02,-.09,.2,.05,0x7d765a]])plain(x,.1,z,w,.006,d,c)
   for(const k of [-.12,.12])plain(k,.03,.152,.05,.07,.012,0x23262a);rod([-.08,.1,0],[.08,.1,0],.012,0x23262a)
  }
  else if(type==='note'){radius=.03;plain(0,0,0,.15,.006,.2,0xf0ead8);for(let j=0;j<5;j++)plain(-.01,.004,-.06+j*.03,.11,.001,.005,0x2f3d6a)}
  else if(type==='clutter'){
   // Scattered planks, a tipped toolbox, rags and a coil of hose on the hangar floor.
   radius=.5
   for(const [x,z,a,l,y] of [[-.9,.2,.3,2.1,.03],[-.5,-.4,-.5,1.6,.06],[.6,.5,1.2,1.8,.03],[1.4,-.6,.1,1.2,.03],[-1.6,-.9,.9,1.5,.03],[-.2,1.1,-.2,2.2,.03]]){
    const c=Math.cos(a),n=Math.sin(a),w=.11,P=(u,v,h)=>[x+c*u-n*v,h,z+n*u+c*v]
    face('wood',P(-l/2,-w,y+.03),P(l/2,-w,y+.03),P(l/2,w,y+.03),P(-l/2,w,y+.03),[.95,.8,.62])
    for(const v of [-w,w])face('wood',P(-l/2,v,y-.03),P(l/2,v,y-.03),P(l/2,v,y+.03),P(-l/2,v,y+.03),[.7,.58,.45])
   }
   box(-1.1,.22,-.35,.6,.44,.5,[.55,.42,.3],'wood');box(-1.05,.5,-.3,.5,.12,.42,[.5,.38,.27],'wood')
   // Steel toolbox in chipped red enamel, with a seam under the lid, a black handle and two latches.
   box(.1,.16,-.15,.62,.3,.3,[.56,.17,.13],'paint');box(.1,.24,-.15,.63,.012,.31,[.25,.12,.1],'rust');box(.1,.34,-.15,.36,.035,.05,[.12,.12,.12],'rust');for(const k of [-.2,.2])box(.1+k,.25,-.3,.05,.06,.012,[.6,.6,.58],'tin');box(.42,.04,.15,.28,.05,.12,[.3,.31,.33],'white')
   for(let j=0;j<3;j++)plain(-1.3+j*.5,.015,.9-j*.3,.4,.02,.3,[0x6b6358,0x4f5a5c,0x7a6a55][j])
   for(let j=0;j<8;j++){const a=j*TAU/8,b=(j+1)*TAU/8;beam([1.9+.35*cos(a),.04,.6+.35*sin(a)],[1.9+.35*cos(b),.04,.6+.35*sin(b)],.035,[.15,.15,.14],'white',5)}
  }else if(type==='toolboard'){
   // A pegboard with the tools hung back in their places.
   radius=.5
   plain(0,0,0,.04,1.1,1.8,0x8a7a5e)
   for(const [y,z,h,w,c] of [[.25,-.6,.5,.05,0x5c6066],[.2,-.3,.42,.06,0x6a6e72],[.18,0,.36,.04,0x9a3a28],[.22,.3,.46,.05,0x5c6066],[.15,.6,.3,.09,0x2d4f7a],[-.3,-.45,.25,.4,0x4a4c4e],[-.32,.3,.2,.55,0x7a5a36]])plain(-.05,y,z,.04,h,w,c)
  }
  else if(type==='chart'){
   // The corridor chart pinned to the east wall of hangar B (episode 19): the island on the left,
   // two blue lines of the corridor and a dashed course east across the sea to a far coast.
   radius=.5
   plain(0,0,0,.03,1.05,1.5,0xd8d0b4);plain(-.016,-.03,0,.002,.9,1.4,0x9fb5bb)
   plain(-.019,.04,-.5,.002,.26,.2,0x8e9a6c);plain(-.019,-.05,-.53,.002,.14,.28,0x8e9a6c)
   plain(-.019,-.03,.6,.002,.9,.2,0x9a9670);plain(-.02,.2,.5,.002,.3,.08,0x9a9670);plain(-.02,-.28,.52,.002,.22,.06,0x9a9670)
   for(const y of [.09,-.05])plain(-.021,y,.04,.002,.007,.82,0x2d4f7a)
   for(let j=0;j<8;j++)plain(-.022,.02,-.34+j*.105,.002,.016,.055,0xb0281c)
   plain(-.024,.02,.56,.002,.05,.05,0x1c1c1c);plain(-.02,.44,-.4,.002,.03,.5,0x3a3a36);plain(-.02,.39,-.48,.002,.018,.34,0x5a5a56)
   for(const [y,z] of [[.49,-.71],[.49,.71],[-.49,-.71],[-.49,.71]])plain(-.025,y,z,.012,.03,.03,0xa82a1e)
  }
  else if(type==='letter'){radius=.03;plain(0,0,0,.21,.006,.15,0xe8dcc0);plain(.03,.004,.01,.12,.001,.006,0x6b6a66);plain(.02,.004,-.02,.14,.001,.006,0x6b6a66)}
  else if(type==='manual'){radius=.05;plain(0,-.012,0,.5,.014,.35,0x223a58);for(const s of [-1,1]){plain(s*.12,.004,0,.23,.02,.32,0xeae3cc);for(let j=0;j<6;j++)plain(s*.12,.0145,-.12+j*.045,.17,.001,.006,0x6a6a66)}}
  else if(type==='logbook'){radius=.04;plain(0,0,0,.25,.05,.33,0x2c4a3a);plain(-.1,.026,0,.03,.004,.3,0x8a8f8c);plain(.01,.027,.06,.14,.002,.05,0xe8e0c8)}
  else if(type==='book'){radius=.034;plain(0,0,0,.23,.068,.32,0xecd7ad);face('book',[-.12,.035,.163],[.12,.035,.163],[.12,.035,-.163],[-.12,.035,-.163])}
  let item={name,type,r:radius,root:V(...root),pos:V(...root),rot:0,vel:V(),map,asleep:true,active:true}
  items.push(item);if(type==='card')places.push(item)
  map=batches;ox=X;oz=Z;s=s0;c=c0
 }
 const card=(name,x,y,z)=>prop(name,x,y,z,'card')
 const terrainColor=(x,z)=>{
  let f=clamp((grassAt(x,z)+.34)*1.15)
  let v=1+.06*sin(x*3+sin(z*3))+.085*sin(.92*z-x*1.6)+.06*sin(z*5+x*5)
  for(const [a,b] of cabins)if(abs(a-x)<5.5&&abs(b-z)<4.4)v*=.62
  return mul(blend([1.29,1.22,1.04],[.76,1.03,.53],f),v)
 }
 for(let z=-130;z<360;){
  const d=z<-28?3:z<24?1:z<96?3:6
  for(let x=-150;x<270;){
   const w=z<-28?3:abs(x)<27&&z<24?1:z<96?3:6
   const pts=[[x,z+d],[x+w,z+d],[x+w,z],[x,z]]
   {
    // Where the beach meets the turf the cell is cut along the edge of the sand, so the edge
    // follows the shore in a wavering line instead of stepping from cell to cell.
    const edge=a=>shore(a)+4+.45*sin(a*.83)+.3*sin(a*2.1+1.3)
    const e0=edge(x),e1=edge(x+w),side=([a,b])=>b-(e0+(e1-e0)*(a-x)/w)
    const kinds=pts.map(side)
    if(kinds.every(v=>v<0)||kinds.every(v=>v>=0)){
     const sand=kinds[0]<0
     proxy=sand?'':'ground'
     const g=face(sand?'sand':'soil',...pts.map(([a,b])=>[a,terrain(a,b),b]),pts.map(a=>sand?white:terrainColor(...a)),w/4,d/4,[0,1,0])
     for(let i=g.uv.length-12;i<g.uv.length;i+=2){g.uv[i]+=x/4;g.uv[i+1]+=z/4}
    }else for(const sand of [true,false]){
     const poly=[]
     for(let i=0;i<4;i++){
      const A=pts[i],B=pts[(i+1)%4],fa=side(A),fb=side(B),inA=sand?fa<0:fa>=0,inB=sand?fb<0:fb>=0
      if(inA)poly.push(A)
      if(inA!==inB){const t=fa/(fa-fb);poly.push([A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t])}
     }
     proxy=sand?'':'ground'
     for(let i=1;i+1<poly.length;i++){
      const tri=[poly[0],poly[i],poly[i+1]]
      const g=face(sand?'sand':'soil',...tri.map(([a,b])=>[a,terrain(a,b),b]),null,tri.map(a=>sand?white:terrainColor(...a)),1,1,[0,1,0])
      for(let k=0;k<3;k++){g.uv[g.uv.length-6+2*k]=tri[k][0]/4;g.uv[g.uv.length-5+2*k]=tri[k][1]/4}
     }
    }
   }
   x+=w
  }
  z+=d
 }
 proxy=''
 progress(60)
 function bed(x,z,col){
  box(x,.73,z,1.22,.18,2.2,dark,'wood',true)
  for(let i of [-1,1])for(let j of [-1,1])box(x+i*.55,.69,z+j*1.03,.09,.74,.09)
  plain(x,.87,z,1.13,.19,2.12,0xffefcf,true)
  box(x,1,z+.3,1.16,.12,1.46,col,'blanket')
  plain(x,1.07,z-.34,1.15,.035,.18,0xe6b882)
  stone(x,1.04,z-.73,.49,.135,.25,0xf7e9cc,'white',1)
 }
 function desk(x,y,z,w,d){
  box(x,y+.775,z,w,.09,d,trim,'wood',true)
  for(let i of [-1,1])for(let j of [-1,1])box(x+i*(w*.5-.095),y+.37,z+j*(d*.5-.1),.085,.74,.085,dark,'wood',true)
 }
 function bench(x,z,w,back=true){
  for(let i of [-1,1]){
   box(x+i*(w/2-.16),.23,z,.105,.46,.44,dark)
   if(back)box(x+i*(w/2-.16),.6,z-.21,.095,.87,.095,dark)
   box(x,.48,z+i*.118,w,.085,.221)
   if(back)box(x,.84+i*.117,z-.18,w,.2,.08,trim)
  }
  collide(x,.26,z,w,.52,.48)
  if(back)collide(x,.8,z-.2,w,.6,.1)
 }
 function windowAt(x,z){
  for(let i of [-1,1]){
   box(x+.81*i,1.96,z,.12,1.5,.21,trim);box(x,1.96+.7*i,z,1.86,.13,.24,trim);box(x+.27*i,1.96,z,.043,1.32,.1,trim)
  }
  box(x,1.96,z,1.56,.05,.12,trim);collide(x,1.96,z,1.7,1.4,.09)
 }
 function house(x,z,dir,index){
  room=index+1
  set(x,z,dir*Math.PI/2)
  const side=[color(0x748878,1.41),color(0x774a36,1.61),color(0x667578,1.8)][index],h=.45
  box(0,.19,.7,7.16,.43,7.45,dark,'wood',2)
  face('planks',pt(-3.58,h,4.44),pt(3.58,h,4.44),pt(3.58,h,-3.03),pt(-3.58,h,-3.03),trim,3.1,2.4)
  collide(0,.415,.7,7.16,.07,7.45,2)
  for(let i=0;i<2;i++)box(0,.07+i*.075,4.97-i*.364,2.16,.15+i*.15,.365,trim,'wood',2)
  const wall=(x,y,z,w,h,d)=>box(x,y,z,w,h,d,side,'planks',true)
  for(let i of [-1,1]){
   wall(i*3.44,1.91,0,.16,2.92,6.15)
   for(let j of [-1,1])box(i*3.47,1.91,j*3,.23,3,.22,trim)
   wall(2*i,.85,3,2.86,.81,.15);wall(2*i,3.02,3,2.86,.71,.15)
   wall(i,1.96,3,.86,1.41,.15);wall(3.24*i,1.96,3,.49,1.41,.15)
   windowAt(2.21*i,3);box(i*.61,1.63,3,.125,2.39,.23,trim)
   box(i*3.36,1.89,4.33,.17,2.92,.17,trim,'wood',true)
   for(let j=0;j<10;j++)box(i*(1.22+j*.231),.881,4.35,.057,.815,.059,timber)
   for(let y of [.565,1.33])box(i*2.25,y,4.35,2.34,.094,.14,trim)
   box(3.37*i,1.33,3.64,.15,.1,1.44,trim)
   collide(2.26*i,.9,4.36,2.34,.94,.16);collide(3.37*i,.9,3.66,.16,.94,1.48)
   beam([i*3.34,2.4,4.32],[i*2.59,3.3,4.32],.097,trim)
   const e=4.05*i
   face('roof',pt(0,5.4,4.86),pt(e,3.08,4.86),pt(e,3.08,-3.54),pt(0,5.4,-3.54),color(0x879396),1.55,3.9,[i*.5*c,.86,-i*.5*s],true)
   for(let v of [-3.54,4.88])beam([0,5.4,v],[e,3.08,v],.135,trim,'wood',5)
   box(4*i,3.05,.67,.19,.18,8.49,dark)
  }
  wall(0,1.91,-3,6.9,2.92,.15);wall(0,3,3,1.17,.76,.15)
  for(let j of [3,-3])face('planks',pt(-3.5,3.33,j),pt(3.5,3.33,j),pt(0,5.35,j),null,side,3,1)
  box(0,3.32,4.35,7.38,.2,.16,trim);box(0,4.25,4.36,.17,1.91,.17,trim)
  for(let i of [-1,1])beam([0,3.4,4.33],[1.76*i,4.26,4.33],.095,timber)
  box(0,2.8,3.1,1.32,.16,.2,trim);label(['МЕТЕО','СКЛАД','АРХИВ'][index],0,3.39,4.45,2.2,.48);beam([-3,1.37,3.27],[-1.38,2.14,3.27],.12,dark,'wood',4)
  rod([0,3.3,3.68],[0,3.05,3.68],.03,iron);beam([0,2.98,3.68],[0,3.13,3.68],.22,iron,'white',10,.045)
  stone(0,2.955,3.68,.09,.105,.09,[3,2.6,1.6],'white');lights.push(pt(0,2.93,3.68))
  bed(-2.55,-1.41,0x608582);bed(2.55,-1.41,0xb46444)
  desk(0,h,-2.34,2.45,.91)
  // Furnishings and timber framing inside each cabin.
  face('rug',pt(-1.06,.457,1.66),pt(1.06,.457,1.66),pt(1.06,.457,-1.45),pt(-1.06,.457,-1.45),[1.23,1.18,1.1])
  box(0,2.64,-2.865,1.96,1.25,.09,dark)
  label('poster'+index,0,2.64,-2.814,1.84,1.139)
  for(let i of [-1,1]){
   box(i*3.33,.552,0,.088,.14,5.85,dark)
   box(i*3.31,2.04,-2.85,.13,3.12,.13,timber)
   box(i*2.59,1.93,-2.895,1.23,.105,.16,timber)
   for(let j=0;j<4;j++)box(i*2.55+j*.128,2.172,-2.87,.109,range(.33,.47),.16,[0x537567,0x794537,0xcfaa75,0xaeb5a3][(j+index)%4],'white')
   box(i*2.58,1.21,-2.65,1.24,.87,.091,dark)
   for(let j=0;j<3;j++)box(i*2.58,1+j*.24,-2.59,1.19,.195,.045,timber)
  }
  box(0,3.46,-2.82,6.9,.18,.24,timber)
  for(let j of [-2.61,-.32,1.91]){
   box(0,3.37,j,6.88,.14,.14,timber)
   for(let i of [-1,1])beam([i*3.43,3.37,j],[0,5.29,j],.11,timber,'wood',4)
  }
  rod([0,4.89,0],[0,3.03,0],.014,iron)
  beam([0,2.85,0],[0,3.09,0],.34,0x385855,'white',12,.065)
  stone(0,2.818,0,.12,.15,.12,[2.3,1.96,1.31],'white');lights.push(pt(0,2.8,0))
  for(let j of [-1,1]){
   box(j*.32,.858,-2.295,.085,.86,.06,dark)
   box(j*.32,.846,-1.016,.072,.81,.085,timber)
  }
  box(0,.916,-1.14,.71,.088,.48,trim,'wood',true);box(0,1.215,-1.016,.7,.138,.075,trim,'wood',true)
  prop('Эмалированная кружка',-.75,1.343,-2.25,'mug',0xffeeca);prop('Дневник',.63,1.305,-2.22,'book')
  prop('Письмо',-.55,.463,-.9,'letter')
  if(index===0){
   beam([1,1.85,2.925],[1,1.85,2.86],.17,0x8a6a2e,'white',16);beam([1,1.85,2.86],[1,1.85,2.845],.145,[1.25,1.2,1.05],'white',16)
   rod([1,1.85,2.84],[.94,1.94,2.84],.006,0x1c1c1c);rod([1,1.85,2.84],[1.08,1.86,2.84],.006,0xb03020)
  }
  for(let j=0;j<5;j++)plain(.15*j-2.3,1.04,1.7,.13,.5,.36,[0xb37855,0xb6ab83,0x465e53,0x885345,0xbf7832][j])
  box(-2,.624,1.7,1.2,.36,.53,dark,'wood',true)
  for(let j of [-1,1])box(2.59+j*.53,1.46,1.38,.067,2,.62,timber)
  for(let j=0;j<5;j++)box(2.59,.49+j*.49,1.38,1.1,.067,.62)
  collide(2.59,1.47,1.38,1.1,2,.62);prop('Термос',2.5,1.65,1.43,'bottle',0x488d78)
  // A plank larder chest on the porch of «Склад» (episode 06): food stored here stays at home.
  if(index===1){
   box(-2.6,.73,3.66,1.04,.52,.58,dark,'wood',true)
   for(let j of [-1,1]){box(-2.6+j*.5,.73,3.66,.06,.54,.62,timber);box(-2.6,.73,3.66+j*.28,1.08,.06,.04,timber)}
   for(let j=0;j<4;j++)box(-2.6,1.006,3.45+j*.14,1.07,.035,.13,j%2?trim:timber)
   box(-2.6,.86,3.37,.09,.12,.03,iron);box(-2.6,.75,3.36,.16,.03,.02,iron)
  }
  room=0;set()
 }
 cabins.forEach((v,i)=>house(...v,i));progress(65)
 // Fire ring and picnic tables
 proxy='scan'
 for(let j=0;j<17;j++){let a=j*TAU/17;stone(-6+cos(a),.13,-2+sin(a),.25,.25,.24,white);rock(-6+cos(a),.02,-2+sin(a),.21,.21)}
 proxy=''
 for(let i=0;i<6;i++){let a=i*1.9;beam([-6+cos(a)*.72,.16,-2+sin(a)*.72],[-6-cos(a)*.45,.47,-2-sin(a)*.45],.125,color(0x563426),'log',7)}
 solid.push({x0:-6.75,x1:-5.25,z0:-2.75,z1:-1.25,lo:0,hi:.5})
 for(let j of [0,1,2]){let a=j*Math.PI*.5;set(-6+sin(a)*2.5,-2-cos(a)*2.5,-a);bench(0,0,2.2,false)}
 set()
 prop('Полено',-5.6,.09,-.38,'log');prop('Полено',-5.7,.09,-.14,'log')
 // Freshwater spring, blueberry thicket, eroded granite and salvaged timber.
 proxy='scan';stone(-3.93,1.15,4.52,2.91,2.94,2.59,[.6,.6,.54],'rock',1);proxy=''
 scan('rock',-3.9,.25,4.6,5.1,.4,11,{sy:2.7})
 collide(-4,1.36,4.52,4.95,3.62,4.43)
 for(let j=0;j<12;j++){
  let a=j*TAU/12
  proxy='scan';stone(1.28*cos(a),.05,-4+.87*sin(a),.37,range(.08,.38),.33,white);proxy=''
  rock(1.28*cos(a),0,-4+.87*sin(a),.3,.27)
 }
 // The spring itself: still, clear water over a dark bed (shaded as water by the renderer).
 for(let j=0;j<28;j++){const a=j*TAU/28,b=(j+1)*TAU/28;face('pool',[0,.035,-4],[1.22*cos(b),.035,-4+.86*sin(b)],[1.22*cos(a),.035,-4+.86*sin(a)],null,white,1,1,[0,1,0])}
 for(let x of [-3.1,-4.35,-5.6]){
   for(let j=0;j<9;j++){
    const a=j*2.4, y=range(.51,1.15),X=x+.48*cos(a),Z=-4+.5*sin(a)
    beam([x,0,-4],[X,y*.8,Z],.011,[.34,.28,.22],'log',3)
    // Leafy shrub cards round each stem instead of a green faceted blob, with small dark-red
    // berries hanging in the outer leaves.
    for(let i=0;i<3;i++){const g=a+i*1.05,w=.95,hh=.78,dx=cos(g)*w/2,dz=sin(g)*w/2,b=max(0,y*.73-.42),c=[.62,.74,.48]
     face('shrub'+(j%2),[X-dx,b,Z-dz],[X+dx,b,Z+dz],[X+dx,b+hh,Z+dz],[X-dx,b+hh,Z-dz],[mul(c,.55),mul(c,.55),c,c],1,1,[.05,1,.1])}
    for(let i=0;i<7;i++){const g=i*2.3+j,r=.17+.06*(i%3);stone(X+r*cos(g),y*.73-.05+.07*sin(i*1.7),Z+r*sin(g),.02,.022,.02,0x7e1c26,'white')}
   }
 }
 for(let j=0;j<16;j++){let x=j%2?1.7:-1.53,z=4+j*.94;prop('Сухая ветка',x,.09,z,'log')}
 for(let j=0;j<9;j++)prop('Галька',-4+j,.096,-12,'rock')
 set(2.85,39)
 // An abandoned box van, nose to -z: black chassis, a cab in faded blue paint with a raked
 // windscreen, and a cargo box in chalky white with ribs and rust running from its seams.
 const cabC=[.56,.66,.72],boxC=[.86,.85,.79],chassis=[.13,.13,.13]
 box(0,.62,0,1.9,.24,4.9,chassis,'rust',true)
 box(0,1.32,-1.72,2.24,1.16,1.5,cabC,'paint',true)
 box(0,2.12,-1.55,2.2,.46,1.16,cabC,'paint',true)
 face('white',pt(-1.04,1.92,-2.48),pt(1.04,1.92,-2.48),pt(1.04,2.32,-2.15),pt(-1.04,2.32,-2.15),[.1,.13,.15]);face('white',pt(1.04,1.92,-2.48),pt(-1.04,1.92,-2.48),pt(-1.04,2.32,-2.15),pt(1.04,2.32,-2.15),[.1,.13,.15])
 for(const i of [-1,1]){face('white',pt(i*1.125,1.55,-2.2),pt(i*1.125,1.55,-1.25),pt(i*1.125,2.25,-1.25),pt(i*1.125,2.25,-2.05),[.12,.15,.17]);face('white',pt(i*1.125,1.55,-1.25),pt(i*1.125,1.55,-2.2),pt(i*1.125,2.25,-2.05),pt(i*1.125,2.25,-1.25),[.12,.15,.17])}
 box(0,.98,-2.5,2.3,.24,.14,chassis,'rust')
 box(0,1.38,-2.48,1.3,.4,.04,[.2,.21,.21],'rust');for(let j=0;j<5;j++)box(0,1.22+j*.08,-2.5,1.24,.025,.03,[.4,.41,.4],'tin')
 for(const i of [-1,1])plain(i*.82,1.38,-2.49,.3,.18,.04,[1.6,1.55,1.4])
 box(0,1.92,.82,2.3,2.36,3.26,boxC,'paint',true)
 for(const z of [-.7,0,.75,1.55,2.4])for(const i of [-1,1])box(i*1.16,1.92,z,.04,2.36,.08,mul(boxC,.82),'paint')
 for(const i of [-1,1])box(i*1.17,.86,.82,.03,.12,3.2,[.55,.42,.32],'rust')
 box(0,1.92,2.46,2.2,2.2,.04,mul(boxC,.9),'paint');box(0,1.92,2.49,.04,2.2,.04,[.3,.3,.3],'rust')
 for(let i of [-1,1]){
  for(let z of [-1.54,1.49]){
   beam([i*.83,.47,z],[i*1.2,.47,z],.47,0x212224,'white',14)
   beam([i*1.2,.47,z],[i*1.23,.47,z],.22,[.55,.55,.53],'rust',10)
  }
  beam([1.14*i,1.9,-2.2],[1.3*i,1.95,-2.25],.025,chassis,'rust');plain(1.32*i,1.9,-2.25,.05,.22,.14,[.12,.13,.13])
 }
 set()
 for(const [x,z,n] of [[-1.79,-1,'РОДНИК'],[-3.5,28,'АЭРОПОРТ'],[5,60,'ПОЛОСА']]){
   set(x,z,n==='РОДНИК'?0:Math.PI);box(0,1,0,.12,2,.15,dark,'wood',true);label(n,0,1.73,.12,2,.42);set(x,z,n==='РОДНИК'?Math.PI:0);label(n,0,1.73,.12,2,.42);set()
 }
 const shelter=mapShelter()
 function mapShelter(){
  let group=new Map();map=group
  for(const i of [-1,1]){
   for(let j of [-1,1])beam([1.24*i,0,1.48*j],[0,1.98,1.48*j],.084,dark,'log')
   face('blanket',pt(i*1.19,.08,1.46),pt(0,1.94,1.46),pt(0,1.94,-1.46),pt(i*1.19,.08,-1.46),[.54,.59,.36],3,2)
  }
  box(0,.04,0,1.36,.08,2.47,[.66,.37,.21],'rug')
  let it={type:'shelter',name:'Укрытие',active:false,pos:V(),root:V(),vel:V(),r:1,asleep:true,rot:0,map:group}
  map=batches;items.push(it);return it
 }
 airport({section,variant,pt,box,plain,beam,rod,face,collide,stone,prop,set,label,lights,color,rand,range,white,craft})
 progress(71)
 const sprout=(mat,x,y,z,w,h,a,col,tilt=0)=>{
  const dx=cos(a)*w/2,dz=sin(a)*w/2
  const ex=-sin(a)*tilt,ez=cos(a)*tilt
  // Darker at the foot for shade, but less so on distant pines, whose bare trunks would turn black.
  const k=/^pine/.test(mat)?.84:.5
  face(mat,[x-dx,y,z-dz],[x+dx,y,z+dz],[x+dx+ex,y+h,z+dz+ez],[x-dx+ex,y+h,z-dz+ez],[mul(col,k),mul(col,k),col,col],1,1,[.05,1,.1])
 }
 // The foot of an old pine: the trunk swells into low buttresses that run out and sink into the
 // soil, with a few surface roots beyond them. Shaped from the position alone, so the random
 // stream that places everything else stays the same.
 const pineLo=[.8,.76,.72],pineHi=[1.12,.98,.86]
 function flare(x,y,z,r,h){
  const seedOf=k=>{const v=sin(x*12.9898+z*78.233+k*37.719)*43758.5453;return v-Math.floor(v)}
  const lobes=4+(seedOf(1)*3|0),ph=seedOf(2)*TAU,N=24,U=max(1,Math.round(TAU*r*1.9))
  const lift=[-.14,.1,.34,.7,1.15,1.6],spread=[1,.78,.46,.2,.06,0]
  const P=[]
  for(let k=0;k<lift.length;k++){
   const row=[]
   for(let i=0;i<=N;i++){
    const a=i*TAU/N,f=Math.pow(.5+.5*cos(lobes*a+ph),3),R=r*(1.02+spread[k]*(.45+1.85*f))
    const px=x+cos(a)*R,pz=z-sin(a)*R,g=terrain(px,pz)
    row.push([px,k===0?g-.16-.06*f:k===1?max(y+lift[k],g+.05):y+lift[k],pz])
   }
   P.push(row)
  }
  const at=(k,i)=>P[max(0,min(P.length-1,k))][(i+N)%N]
  const normal=(k,i)=>{
   const a=at(k,i-1),b=at(k,i+1),c=at(k-1,i),d=at(k+1,i)
   const n=V(b[0]-a[0],b[1]-a[1],b[2]-a[2]).cross(V(d[0]-c[0],d[1]-c[1],d[2]-c[2])).normalize()
   const o=at(k,i);if(n.x*(o[0]-x)+n.z*(o[2]-z)<0)n.negate()
   return n.toArray()
  }
  const bark=(k,h)=>blend(pineLo,pineHi,clamp((lift[k]+.33)/(h+.33)))
  for(let k=0;k<lift.length-1;k++)for(let i=0;i<N;i++){
   const p=P[k][i],q=P[k][i+1],o=P[k+1][i+1],n=P[k+1][i]
   // Same bark colour and tiling as the stem above, so there is no line where the flare meets it.
   const c0=bark(k,h),c1=bark(k+1,h)
   face('log',p,q,o,n,[c0,c0,c1,c1],U/N,(lift[k+1]-lift[k])*1.55,[normal(k,i),normal(k,i+1),normal(k+1,i+1),normal(k+1,i)],false,i*U/N,(h-lift[k+1])*1.55)
  }
  for(let j=0;j<lobes;j++){
   if(seedOf(10+j)<.35)continue
   const a=-(TAU*j-ph)/lobes,R=r*3.1,len=r*(2.2+2.4*seedOf(20+j)),bend=(seedOf(30+j)-.5)*.5
   const ex=x+cos(a+bend)*(R+len),ez=z+sin(a+bend)*(R+len)
   beam([x+cos(a)*r*2.2,y+.02,z+sin(a)*r*2.2],[ex,terrain(ex,ez)-.1,ez],r*.24,pineLo,'log',7,r*.05)
  }
 }
 function pine(x,z,h,r,young=false,ghost=false){
  let y=terrain(x,z),k=range(.86,1.2)
  if(ghost){rand();rand();for(let i=0;i<196;i++)rand();trees.push([x,z,0]);return}
  // Scots pine: grey-brown furrowed bark low down, thin orange bark towards the crown.
  beam([x,y-.33,z],[x,y+h,z],r,{lo:pineLo,hi:pineHi},'log',young?5:9,.05)
  collide(x,y+h*.5,z,r*1.67,h,r*1.67)
  trees.push([x,z,r])
  const start=young?.11:range(.34,.51)
  const needles=blend(white,color(pick([0xa2bd7e,0x86b7a2,0xc2cc99])),.18)
  for(let i=0;i<(young?25:49);i++){
   let f=start+(1-start)*i/(young?25:49),a=i*2.4+rand(),l=(.44+min(1,(1-f)*2.6))*range(1.25,2.27)*k*(young?.61:1)
   let d=sin(a),e=cos(a),b=y+f*h,u=range(-.43,.24)*l
   const p=(length,lateral,rise)=>[x+d*length*l+e*lateral*l,b+u*length+rise*l,z+e*length*l-d*lateral*l]
   // Lower whorls: dead, grey, thin twigs that kink and droop, not straight orange sticks.
   if(i<9&&!young){const m=p(.3,0,-.012),t=p(.6,.035,-.085);beam([x,b,z],m,.042,deadwood,'log',5,.026);beam(m,t,.026,deadwood,'log',4,.008)}
   let col=mul(needles,.52+.22*rand()+.16*f)
   face('spray',p(-.07,0,-.12),p(1.15,0,-.12),p(1.15,.05,.5),p(-.07,0,.5),col,1,1,[0,.94,0])
   face('spray',p(0,-.38,0),p(1.15,-.38,0),p(1.15,.38,.07),p(0,.38,.07),col,1,1,[0,.84,0])
  }
  if(!young)flare(x,y,z,r,h)
 }
 for(let q of [[-2.7,1.8,16,.37],[4.22,-6.67,15,.34],[-3.9,-7.7,16,.44],[4,4,14,.32],[2.85,13.2,12,.27],[-4.5,15.3,13,.31],[-8.52,3,15,.44],[-9.7,-6.8,13,.4],[7.65,-8.2,14,.4],[11,-9.17,12,.39],[12,-8,10,.27],[-7.6,-8.4,12,.3],[-8,20.5,13,.32]])pine(...q)
 for(let j=0;j<470;j++){
  let x=range(-32,32),z=range(-17,96)
  if(grassAt(x,z)<1.1||trees.some(t=>hyp(x-t[0],z-t[1])<3.8)||abs(x)<3||hyp(x+4,z-5)<3)continue
  // Nothing mature grows through the concrete apron in front of hangar A: those pines are left
  // out, but their share of the random stream is still used so the rest of the wood stays put.
  const young=rand()<.29;pine(x,z,young?range(3.1,5.4):range(11,20),young?.128:range(.24,.46),young,z>74.5&&!young)
 }
 // Keep the same two crossed crowns per tree, grouped for drawing from the air.
 for(let j=0;j<4700;j++){
  let x=range(-141,263),z=range(-22,354)
  if(abs(x)<22&&z<86||grassAt(x,z)<2.35||z<shore(x)+4)continue
  let h=range(9,23),a=rand()*TAU,y=terrain(x,z)
  map=forest
  for(let i=0;i<2;i++)sprout('pine'+(j%3),x,y-.4,z,h*.49,h,a+i*1.57,blend(white,color(pick([0x8db28c,0x9bada1,0x7c997e])),.22))
  map=batches
  if(x>-112&&x<245&&z<329)collide(x,y+h*.5,z,.44,h,.44)
 }
 for(const [k,g] of forest){g.forest=true;batches.set('forest:'+k,g)}
 // Birches, undergrowth, fallen trunks and stumps. A separate random stream keeps
 // every later stone, grass tuft and collectible exactly where it was.
 const keep=seed;seed=40213
 const clear=(x,z,d)=>grassAt(x,z)>d&&!trees.some(t=>hyp(x-t[0],z-t[1])<2.6)
 function birch(x,z,h){
  const y=terrain(x,z),lean=[range(-.5,.5),range(-.5,.5)],top=[x+lean[0],y+h,z+lean[1]]
  beam([x,y-.2,z],top,.17,[1,1,1],'birch',7,.07)
  // Older birches go black and deeply furrowed for the first metre or so above the ground.
  {const f=(.7+.9*hash(x,z,3))/h;beam([x,y-.2,z],[x+lean[0]*f,y+f*h,z+lean[1]*f],.188,[.42,.4,.37],'log',9,.172-.1*f)}
  collide(x,y+h*.4,z,.45,h*.8,.45);trees.push([x,z,.17])
  const leaves=blend(white,color(pick([0xb9d27a,0xa6c86c,0xd2d47e])),.2)
  for(let i=0;i<30;i++){
   const f=range(.45,1),a=i*2.4,r=(1.15-f)*range(1.6,2.8)+.5,cx=x+lean[0]*f+cos(a)*r*.7,cz=z+lean[1]*f+sin(a)*r*.7,cy=y+f*h
   const s=range(1.3,2.1),col=mul(leaves,.78+.26*f)
   if(i<10)beam([x+lean[0]*f,cy-.3,z+lean[1]*f],[cx,cy,cz],.035,[.85,.8,.74],'birch',3,.012)
   for(let j=0;j<2;j++)sprout('leaf',cx,cy-s*.45,cz,s,s,a+j*1.57,col,range(-.3,.3))
  }
 }
 function bush(x,z){
  const y=terrain(x,z),col=mul(blend(white,color(pick([0x8fb062,0x7fa25a,0xa3b86b])),.2),.55+.35*range(1,1.35)),n=3+(rand()*3|0)
  for(let i=0;i<n;i++){const s=range(.8,1.5),dx=range(-.5,.5),dz=range(-.5,.5);for(let j=0;j<2;j++)sprout('shrub'+(i%2),x+dx,y-.1,z+dz,s*1.15,s*1.15,rand()*TAU+j*1.57,col,range(-.2,.2))}
 }
 for(let j=0;j<560;j++){
  const x=range(-46,46),z=range(-10,124)
  if(!clear(x,z,1.6)||terrain(x,z)<.05)continue
  if(j%5<2)birch(x,z,range(8,13));else bush(x,z)
 }
 for(let j=0;j<70;j++){
  const x=range(-40,40),z=range(-6,110)
  if(!clear(x,z,2.4))continue
  const y=terrain(x,z)
  if(j%2){
   const a=rand()*TAU,l=range(3.5,7.5),r=range(.18,.32),b=[x+cos(a)*l,terrain(x+cos(a)*l,z+sin(a)*l)+r*.6,z+sin(a)*l]
   if(grassAt(b[0],b[2])<2)continue
   proxy='scan'
   beam([x,y+r*.6,z],b,r,color(0xb89a7c,1.05),'log',7,r*.8)
   stone(x+cos(a)*l*.5,y+r*1.2,z+sin(a)*l*.5,r*1.4,r*.5,r*1.6,[.5,.75,.38],'soil')
   proxy=''
   const mx=(x+b[0])/2,mz=(z+b[2])/2,long=l>5
   scan(long?'trunk2':'trunk1',mx,(y+terrain(mx,mz)+b[1]-r*.6)/3-.04,mz,long?l/4.05:l/3.05,-a,0,{sy:long?r/.42:r/.14,sz:long?r/.5:r/.14})
   collide((x+b[0])/2,y+r*.6,(z+b[2])/2,abs(b[0]-x)+r*2,r*1.6,abs(b[2]-z)+r*2,true)
  }else{
   const r=range(.25,.42),h=range(.3,.6)
   beam([x,y-.1,z],[x,y+h,z],r,color(0xd9b590,1.1),'log',8,r*.92)
   stone(x,y+h,z,r*.9,.02,r*.9,color(0xd9b58a,1.2),'wood')
   collide(x,y+h/2,z,r*2,h,r*2,true)
  }
 }
 seed=keep
 progress(76)
 for(let i=0;i<275;i++){
  let x=range(-23,23),z=range(-15,25),y=terrain(x,z)
  if(hyp(x+3,z+4)<2||grassAt(x,z)<.46||hyp(x-3.5,z-9)<2.7||hyp(x+2.3,z-5)<2)continue
  let r=range(.15,.84)
  proxy='scan';stone(x,y+r*.1,z,r,r*.82,r*.88,color(0xebe3c7,1.21));proxy=''
  rock(x,y-.03*r,z,r,r*.88)
  if(r>.45){collide(x,y+.32*r,z,r*1.49,.69*r,r*1.34);solid[solid.length-1].rock=true}
 }
 for(let i=0;i<650;i++){
  let z=range(-10,23),x=range(-22,22)
  if(grassAt(x,z)>.52||max(abs(x+15)-4,abs(z+2)-6)<0)continue
  let w=range(.017,.082),l=range(.018,.07)
  face('rock',[x-w,.004,z+l],[x+w,.004,z+l],[x+w*.5,.03,z-l],[x-w,.012,z-l],color(0xeab884,range(.63,1.56)),.13,.13,[0,1,0])
 }
 for(let x of [-1,1])for(let j=0;j<28;j++){
  const a=range(8,23)*x,b=shore(a)+range(.02,2.3)
  let r=range(.4,1.45);proxy='scan';stone(a,terrain(a,b)-.08,b,r,r*.66,r,white);proxy=''
  rock(a,terrain(a,b)-.12,b,r,r)
  if(r>.68){collide(a,terrain(a,b)+r*.19,b,1.52*r,r*.48,1.43*r);solid[solid.length-1].rock=true}
 }
 for(let j=0;j<21700;j++){
  const x=range(-25,25),z=range(-14.5,j%2?24:87),d=grassAt(x,z)
  if(d<-.13||d<rand()*.25||abs(x+2.3)<1.23&&abs(z-5)<.38||abs(x-3.5)<1.33&&abs(z-9)<1.29)continue
  const h=range(.17,.47)*clamp(1+.36*sin(2*x+z)+d*.05,.55,1.28)
  const y=terrain(x,z)-.032,a=TAU*rand(),col=mul(blend(white,color(pick([0xbec365,0xd9cb6b,0xd9ed96,0x9dc780])),.25),.06*range(1.6,2.9)+.72+.12*sin(x*.7+z*.45))
  if(j%39===1){
   proxy='scan';for(let i=0;i<9;i++)sprout('fern',x,y,z,.196,range(.29,.68),i*.7,col,range(.27,.63));proxy=''
   scan('fern',x,y+.03,z,.75+.5*hash(x,z),hash(z,x)*TAU,Math.floor(hash(x,z,2)*4))
  }else{
   for(let i=0;i<2;i++)sprout('grass',x,y,z,h*1.97,h,a+i*1.57,col,.065)
  }
 }
 // Extra detail drawn only by the WebGL renderer: ferns in the shade, dry branches and
 // pebble-sized rocks. None of it blocks movement, so the software renderer can omit it.
 seed=91711
 for(let j=0;j<2600;j++){
  const x=range(-60,60),z=range(-12,140),d=grassAt(x,z)
  if(d<1.2||terrain(x,z)<.05||hyp(x+4,z-5)<4||cabins.some(([a,b])=>abs(x-a)<7&&abs(z-b)<6))continue
  const near=trees.some(t=>hyp(x-t[0],z-t[1])<5),y=terrain(x,z),k=rand()
  if(near&&k<.45)scan('fern',x,y+.02,z,range(.6,1.25),rand()*TAU,Math.floor(rand()*4))
  else if(k<.7)scan('twigs',x,y+.01,z,range(.7,1.3),rand()*TAU,Math.floor(rand()*3))
  else if(k<.84)scan('rock',x,y-.04,z,range(.18,.5),rand()*TAU,Math.floor(rand()*13))
 }
 progress(82)
 // Soft shading for animals: average the normals of vertices that share a position and face the same way.
 function smooth(map){
  for(const g of map.values()){
   const at=new Map(),n=g.norm,x=g.xyz
   for(let i=0;i<x.length;i+=3){const k=Math.round(x[i]*2e3)+','+Math.round(x[i+1]*2e3)+','+Math.round(x[i+2]*2e3);if(!at.has(k))at.set(k,[]);at.get(k).push(i)}
   const out=n.slice()
   for(const list of at.values())for(const i of list){
    let a=0,b=0,c=0
    for(const j of list)if(n[i]*n[j]+n[i+1]*n[j+1]+n[i+2]*n[j+2]>.2){a+=n[j];b+=n[j+1];c+=n[j+2]}
    const l=hyp(a,b,c)||1;out[i]=a/l;out[i+1]=b/l;out[i+2]=c/l
   }
   g.norm=out
  }
 }
 function finish(map){
  for(let g of map.values()){
   if(g.rotor){
    g.dynamic=''
    for(let j=0;j<g.xyz.length;j+=3){g.xyz[j]-=158;g.xyz[j+1]-=1.31;g.xyz[j+2]-=85.88}
   }
   const geo=new T.BufferGeometry()
   for(let [key,attr,count] of [['xyz','position',3],['norm','normal',3],['uv','uv',2],['rgb','tint',3]]){
    g[key]=new Float32Array(g[key]);geo.setAttribute(attr,new T.BufferAttribute(g[key],count))
   }
   geo.computeBoundingSphere();g.geo=geo;g.bounds=geo.boundingSphere
  }
 }
 // The sea: rocks and kelp on the shelf, fish and sharks. Own random stream, so the land stays the same.
 seed=52817
 for(let j=0;j<160;j++){
  const x=range(-120,240),z=shore(x)+range(-58,-7),y=terrain(x,z),r=range(.35,1.9)
  proxy='scan';stone(x,y-.1,z,r,r*.7,r*range(.8,1.2),[.62,.7,.66]);proxy=''
  rock(x,y-.15,z,r,r)
  if(r>.6){collide(x,y+r*.2,z,1.45*r,r*.5,1.4*r);solid[solid.length-1].rock=true}
 }
 for(let j=0;j<900;j++){
  const x=range(-80,200),z=shore(x)+range(-40,-6.5),y=terrain(x,z)-.05,h=min(range(.7,2.6),-.48-y-.35),col=mul(pick([[.42,.46,.2],[.36,.4,.17],[.5,.44,.22]]),range(.75,1.1)*2.4),a=rand()*TAU
  for(let i=0;i<3;i++)sprout('grass',x+range(-.2,.2),y,z+range(-.2,.2),range(.25,.45),max(.2,h)*range(.7,1),a+i*1.05,col,range(-.3,.3))
 }
 const swimmers=[]
 for(let k=0;k<8;k++){
  const cx=range(-70,190),cz=shore(cx)+range(-34,-10),n=6+Math.floor(rand()*7),big=rand()<.4
  for(let i=0;i<n;i++){const x=cx+range(-3,3),z=cz+range(-3,3);swimmers.push(creature(big?'Окунь':'Сельдь',big?'fish':'herring',x,max(terrain(x,z)+.6,-1.4)-rand()*.5,z))}
 }
 for(let k=0;k<4;k++){const x=range(-60,180),z=shore(x)-range(48,80);swimmers.push(creature('Акула','shark',x,-6-rand()*4,z))}
 function creature(name,type,x,y,z){
  const s0=s,c0=c,X=ox,Z=oz;map=new Map();set()
  // Bodies point along -z. Vertex colours: dark back, pale belly.
  const body=(L,W,H,back,belly,tail)=>{
   const ring=t=>{const k=max(.08,Math.sin(Math.PI*min(1,t*1.08))**.8),zz=-L/2+t*L;return [...Array(8)].map((_,i)=>{const a=i*TAU/8;return [cos(a)*W*k,sin(a)*H*k,zz]})}
   const col=p=>p[1]>0?back:p[1]<-H*.3?belly:blend(back,belly,.5)
   for(let t=0;t<6;t++){const A=ring(t/6),B=ring((t+1)/6);for(let i=0;i<8;i++){const j=(i+1)%8;face('white',A[i],A[j],B[j],B[i],[col(A[i]),col(A[j]),col(B[j]),col(B[i])])}}
   face('white',[0,0,L*.47],[0,tail,L*.5+tail*.9],[0,-tail,L*.5+tail*.9],null,back)
  }
  let r=.1
  if(type==='herring'){r=.08;body(.26,.03,.045,[.26,.36,.4],[.85,.88,.86],.05)}
  else if(type==='fish'){r=.14;body(.46,.06,.1,[.3,.34,.18],[.78,.74,.55],.09);face('white',[0,.08,-.05],[0,.16,.04],[0,.09,.12],null,[.25,.28,.15])}
  else{r=1.1;body(2.9,.32,.38,[.34,.38,.42],[.86,.86,.84],.5);face('white',[0,.3,-.25],[0,.95,.25],[0,.33,.45],null,[.3,.34,.38]);for(const k of [-1,1])face('white',[k*.28,-.15,-.55],[k*1.05,-.42,-.05],[k*.26,-.18,-.05],null,[.32,.36,.4])}
  const it={name,type,r,root:V(x,y,z),pos:V(x,y,z),rot:0,vel:V(),map,asleep:true,active:true,creature:true}
  items.push(it);map=batches;ox=X;oz=Z;s=s0;c=c0;return it
 }
 // Land animals and birds, built from swept rings and moved by wild.js. Each animal is a
 // body item plus jointed parts (legs, neck, tail, wings) that wild.js poses every frame.
 seed=63421
 const beasts=[]
 function sweep(path,rad,col,sides=10,mat='fur'){
  const P=path.map(p=>V(...p)),rings=[],n=P.length,C=p=>mul(typeof col==='function'?col(p):col,.9+.2*hash(p[0]*53+p[1]*17,p[2]*41))
  for(let i=0;i<n;i++){
   const d=P[min(i+1,n-1)].clone().sub(P[max(i-1,0)]).normalize()
   const X=V().crossVectors(abs(d.y)>.95?V(0,0,1):up,d).normalize(),Y=V().crossVectors(d,X),[rx,ry]=rad[i]
   rings.push([...Array(sides)].map((_,j)=>{const a=j*TAU/sides;return P[i].clone().addScaledVector(X,cos(a)*rx).addScaledVector(Y,sin(a)*ry).toArray()}))
  }
  for(let i=0;i<n-1;i++)for(let j=0;j<sides;j++){const k=(j+1)%sides,A=rings[i],B=rings[i+1];face(mat,A[j],A[k],B[k],B[j],[C(A[j]),C(A[k]),C(B[k]),C(B[j])])}
  const a=P[0].toArray(),b=P[n-1].toArray()
  for(let j=0;j<sides;j++){const k=(j+1)%sides;face(mat,rings[0][k],rings[0][j],a,null,C(a));face(mat,rings[n-1][j],rings[n-1][k],b,null,C(b))}
 }
 const leaf=(p,q,r,col)=>{face('white',p,q,r,null,col);face('white',q,p,r,null,col)}
 const piece=(build,extra={})=>{
  const s0=s,c0=c,X=ox,Z=oz;map=new Map();set();build()
  const it={name:'',type:'beast',r:.2,root:V(),pos:V(),rot:0,tilt:0,roll:0,vel:V(),map,asleep:true,active:false,creature:true,...extra}
  items.push(it);map=batches;ox=X;oz=Z;s=s0;c=c0;return it
 }
 // Render-only interaction props. They never enter the inventory or the collision grid.
 const workshop=buildWorkshop({piece,box,plain,rod,beam,stone,color,sweep,face})
 const gestures={}
 gestures.cup=piece(()=>{
  beam([0,-.08,0],[0,.071,0],.082,0xeee5cc,'white',16,.091)
  beam([0,.071,0],[0,.075,0],.092,0x304646,'white',16)
  beam([0,.075,0],[0,.076,0],.082,0x6099a3,'white',16)
  for(let i=0;i<9;i++){
   const p=k=>[.079+.056*sin(k*Math.PI/9),.048*cos(k*Math.PI/9),0]
   rod(p(i),p(i+1),.008,0xefe7cb)
  }
 })
 gestures.fruit=piece(()=>{
  rod([-.09,-.045,0],[.083,.038,0],.004,0x56672c)
  for(let j=0;j<9;j++){
   const x=j*.016-.07,y=.036*sin(j*2.5),z=.027*cos(j*2.5)
   stone(x,y,z,.027,.029,.027,j%3?0xb1242b:0x8e0e19,'white')
   stone(x,y+.026,z,.008,.006,.008,0x5f5221,'white')
  }
  for(const s of [-1,1])leaf([.04,0,0],[.12,.035,s*.013],[.064,.076,s*.027],0x638338)
 })
 gestures.board=piece(()=>{
  box(0,0,0,2.28,.17,.82,[.98,.76,.63],'wood')
  for(const s of [-1,1])plain(s*.75,.13,0,.18,.11,.82,0xc09549)
 })
 gestures.rubble=Array.from({length:8},(_,i)=>piece(()=>stone(0,0,0,.43,.18+.09*(i%3),.4,[1,.95,.87])))

 const shade=(back,belly,line,patch)=>p=>p[1]>line?back:patch&&patch(p)||blend(back,belly,clamp((line-p[1])*12))
 function animal(name,type,x,z,y=terrain(x,z)){
  const limbs=[],L=(off,build,extra)=>{const it=piece(build,{name});limbs.push({it,off,...extra});return it}
  let body,size=.3
  if(type==='deer'){
   size=.6
   const back=[.43,.27,.15],belly=[.74,.64,.5],rump=p=>p[2]>.36&&p[1]<.98&&p[1]>.7?[.9,.86,.78]:null,dark=[.17,.13,.1]
   body=piece(()=>{
    sweep([[0,.84,.62],[0,.88,.42],[0,.88,.12],[0,.88,-.2],[0,.92,-.46],[0,.96,-.56]],[[.05,.06],[.15,.19],[.18,.23],[.17,.22],[.13,.19],[.07,.1]],shade(back,belly,.84,rump))
    sweep([[0,.9,.6],[0,.88,.66],[0,.85,.68]],[[.03,.03],[.035,.03],[.01,.01]],[.9,.86,.8],6)
   })
   L([0,.98,-.5],()=>{
    sweep([[0,-.05,.04],[0,.16,-.08],[0,.33,-.17]],[[.08,.11],[.065,.08],[.055,.065]],shade(back,belly,.14))
    sweep([[0,.36,-.1],[0,.4,-.2],[0,.39,-.33],[0,.35,-.44]],[[.065,.075],[.07,.075],[.05,.055],[.022,.028]],p=>p[2]<-.4?dark:p[1]>.36?back:belly)
    for(const k of [-1,1]){
     leaf([k*.04,.45,-.16],[k*.15,.58,-.1],[k*.07,.48,-.08],[.36,.24,.15])
     face('white',[k*.052,.42,-.29],[k*.055,.425,-.27],[k*.054,.405,-.27],null,dark)
    }
   },{neck:true})
   for(const [lx,lz] of [[-.09,-.4],[.09,-.4],[-.09,.42],[.09,.42]])L([lx,.82,lz],()=>{
    const knee=lz<0?.02:-.06
    sweep([[0,.06,0],[0,-.3,lz<0?0:.06],[0,-.56,knee],[0,-.79,0],[0,-.81,-.02]],[[.06,.075],[.034,.04],[.022,.026],[.02,.022],[.012,.012]],p=>p[1]<-.74?dark:p[1]>-.2?back:blend(back,[.3,.22,.16],.5),6)
   },{leg:lz<0?1:-1,side:lx>0?1:-1})
  }else if(type==='lynx'){
   // Stand-in for the software renderer; the WebGL view draws the skinned lynx from beasts.bin.
   size=.45
   const back=[.58,.46,.33],belly=[.86,.82,.74],dark=[.12,.1,.08],spot=p=>(Math.floor(p[0]*40)+Math.floor(p[2]*30))%4===0&&p[1]>.5?[.36,.27,.19]:null
   body=piece(()=>{
    sweep([[0,.5,.42],[0,.56,.3],[0,.58,.05],[0,.6,-.2],[0,.64,-.36]],[[.05,.06],[.12,.14],[.12,.14],[.12,.15],[.09,.11]],shade(back,belly,.54,spot))
    sweep([[0,.56,.42],[0,.57,.5],[0,.55,.56]],[[.03,.03],[.032,.03],[.02,.02]],p=>p[2]>.52?dark:back,6)
   })
   L([0,.66,-.38],()=>{
    sweep([[0,-.04,.04],[0,.06,-.04],[0,.12,-.1]],[[.07,.09],[.075,.085],[.07,.075]],shade(back,belly,.08))
    sweep([[0,.12,-.08],[0,.15,-.15],[0,.14,-.22],[0,.11,-.26]],[[.07,.065],[.075,.07],[.055,.05],[.03,.03]],p=>p[1]>.12?back:belly)
    for(const k of [-1,1]){
     leaf([k*.03,.2,-.13],[k*.065,.27,-.12],[k*.06,.19,-.1],back)
     sweep([[k*.062,.27,-.12],[k*.064,.31,-.12]],[[.004,.004],[.002,.002]],dark,4)
     face('white',[k*.038,.17,-.23],[k*.04,.175,-.215],[k*.04,.16,-.215],null,dark)
    }
   },{neck:true})
   for(const [lx,lz] of [[-.08,-.26],[.08,-.26],[-.08,.3],[.08,.3]])L([lx,.52,lz],()=>{
    sweep([[0,.04,0],[0,-.22,lz<0?0:.05],[0,-.4,0],[0,-.5,-.02],[0,-.52,-.05]],[[.05,.06],[.032,.036],[.026,.028],[.032,.034],[.03,.03]],p=>p[1]>-.15?back:blend(back,belly,.3),6)
   },{leg:lz<0?1:-1,side:lx>0?1:-1})
  }else if(type==='hare'){
   size=.22
   const back=[.48,.4,.3],belly=[.84,.8,.72],dark=[.1,.08,.07]
   body=piece(()=>{
    sweep([[0,.12,.22],[0,.17,.15],[0,.185,.05],[0,.175,-.04],[0,.18,-.1],[0,.2,-.14]],[[.045,.05],[.1,.11],[.095,.105],[.075,.09],[.06,.075],[.045,.055]],shade(back,belly,.15),12)
    sweep([[0,.21,-.12],[0,.245,-.17],[0,.26,-.22],[0,.25,-.28],[0,.225,-.32],[0,.21,-.335]],[[.045,.05],[.05,.056],[.052,.056],[.04,.042],[.02,.024],[.006,.008]],shade(back,belly,.23),10)
    sweep([[0,.19,.21],[0,.2,.245],[0,.19,.27]],[[.025,.025],[.035,.035],[.012,.012]],[.95,.94,.92],6)
    for(const k of [-1,1]){
     sweep([[k*.025,.28,-.19],[k*.035,.38,-.15],[k*.045,.48,-.11],[k*.05,.53,-.095]],[[.018,.009],[.026,.009],[.018,.007],[.004,.003]],p=>p[1]>.47?dark:[.55,.46,.36],6)
     sweep([[k*.055,.17,.15],[k*.07,.11,.13],[k*.07,.06,.1]],[[.05,.07],[.045,.05],[.03,.03]],back,8)
     sweep([[k*.06,.025,.17],[k*.065,.018,.08],[k*.06,.014,-.01]],[[.026,.028],[.022,.018],[.012,.01]],back,6)
     sweep([[k*.035,.14,-.1],[k*.038,.07,-.11],[k*.04,.012,-.13]],[[.019,.021],[.013,.013],[.011,.009]],back,6)
     face('white',[k*.042,.265,-.24],[k*.044,.27,-.22],[k*.044,.252,-.22],null,dark)
    }
   })
  }else if(type==='squirrel'){
   size=.12
   const back=[.46,.24,.11],belly=[.88,.78,.6]
   body=piece(()=>{
    sweep([[0,.06,.09],[0,.09,.04],[0,.1,-.03],[0,.11,-.07]],[[.025,.03],[.045,.05],[.04,.045],[.025,.03]],shade(back,belly,.08))
    sweep([[0,.12,-.07],[0,.135,-.11],[0,.13,-.15],[0,.12,-.17]],[[.026,.028],[.031,.032],[.02,.022],[.006,.007]],shade(back,belly,.12))
    for(const k of [-1,1]){
     leaf([k*.014,.155,-.1],[k*.03,.195,-.09],[k*.024,.15,-.085],[.45,.2,.08])
     sweep([[k*.025,.06,.06],[k*.03,.015,.05],[k*.028,.005,.02]],[[.02,.022],[.012,.012],[.008,.008]],back,5)
     sweep([[k*.02,.08,-.05],[k*.022,.03,-.07],[k*.022,.005,-.08]],[[.01,.01],[.008,.008],[.006,.006]],back,5)
     face('white',[k*.026,.14,-.13],[k*.027,.143,-.12],[k*.027,.133,-.12],null,[.05,.04,.03])
    }
   })
   L([0,.07,.09],()=>sweep([[0,0,0],[0,.05,.07],[0,.14,.1],[0,.23,.07],[0,.27,0],[0,.25,-.04]],[[.025,.025],[.05,.045],[.058,.05],[.052,.046],[.036,.032],[.01,.01]],back,8),{tail:true})
  }else{
   // Birds: size L and wing span S per side.
   const kind={gull:[.44,.56,[.95,.95,.94],[.97,.97,.96],[.62,.66,.7],[.12,.12,.13],[.95,.78,.2],.08],
    crow:[.4,.44,[.36,.37,.38],[.4,.4,.41],[.12,.12,.13],[.06,.06,.07],[.08,.08,.08],.07],
    thrush:[.21,.17,[.42,.32,.21],[.88,.8,.62],[.38,.28,.18],[.3,.22,.15],[.25,.2,.12],.05],
    grouse:[.36,.25,[.42,.36,.3],[.66,.6,.52],[.38,.32,.26],[.3,.26,.22],[.15,.12,.1],.06]}[type]
   const [S0,W,back,belly,wing,tip,beak,leg]=kind;size=S0
   const k=S0,spot=type==='thrush'||type==='grouse'
   body=piece(()=>{
    sweep([[0,-.02*k,.5*k],[0,0,.28*k],[0,.02*k,-.05*k],[0,.08*k,-.32*k],[0,.13*k,-.44*k],[0,.13*k,-.55*k]],[[.04*k,.02*k],[.13*k,.12*k],[.16*k,.15*k],[.12*k,.12*k],[.1*k,.1*k],[.06*k,.06*k]],p=>{
     const v=p[1]>.02*k?back:belly
     return spot&&p[1]<0&&(Math.floor(p[0]*90)+Math.floor(p[2]*70))%3===0?mul(back,.7):type==='crow'&&p[2]<-.25*k?[.08,.08,.09]:v})
    sweep([[0,.12*k,-.56*k],[0,.11*k,-.66*k],[0,.1*k,-.75*k]],[[.035*k,.03*k],[.02*k,.017*k],[.003,.003]],beak,6)
    leaf([-.1*k,.01*k,.42*k],[.1*k,.01*k,.42*k],[0,.03*k,.85*k],type==='gull'?[.92,.92,.92]:mul(back,.8))
    for(const s of [-1,1]){
     face('white',[s*.08*k,.15*k,-.5*k],[s*.085*k,.16*k,-.48*k],[s*.084*k,.14*k,-.48*k],null,[.03,.03,.03])
     sweep([[s*.05*k,-.08*k,0],[s*.05*k,-.08*k-leg*.6,.01*k],[s*.05*k,-.08*k-leg,.0]],[[.012*k,.012*k],[.006,.006],[.005,.005]],type==="crow"?beak:[.55,.42,.3],5)
    }
   })
   for(const s of [-1,1])L([s*.1*k,.07*k,-.12*k],()=>{
    const P=(x,z)=>[s*x,0,z],c0=wing,c1=blend(wing,tip,.5)
    face('white',P(0,-.12*k),P(.5*W,-.1*k),P(.5*W,.2*k),P(0,.22*k),[c0,c0,c0,c0])
    face('white',P(.5*W,-.1*k),P(W,.04*k),P(.8*W,.18*k),P(.5*W,.2*k),[c0,tip,c1,c0])
    face('white',P(0,.22*k),P(.5*W,.2*k),P(.5*W,-.1*k),P(0,-.12*k),[c0,c0,c0,c0])
    face('white',P(.5*W,.2*k),P(.8*W,.18*k),P(W,.04*k),P(.5*W,-.1*k),[c0,c1,tip,c0])
   },{wing:s})
  }
  body.name=name;body.type=type;body.r=size;body.root.set(x,y,z);body.pos.set(x,y,z)
  for(const l of limbs)l.it.root.set(x,y,z)
  const b={name,type,body,limbs,home:V(x,y,z),size};beasts.push(b);return b
 }
 const open=(x,z)=>terrain(x,z)>.03&&z-shore(x)>4&&!airportArea(x,z)&&!cabins.some(([a,b])=>abs(x-a)<7&&abs(z-b)<6)&&!solid.some(b=>x>b.x0-.8&&x<b.x1+.8&&z>b.z0-.8&&z<b.z1+.8)
 const find=(x0,x1,z0,z1,test=()=>true)=>{for(let i=0;i<60;i++){const x=range(x0,x1),z=range(z0,z1);if(open(x,z)&&test(x,z))return [x,z]}return null}
 const spawn=(name,type,n,area,test)=>{for(let i=0;i<n;i++){const p=find(...area,test);if(p)animal(name,type,...p)}}
 spawn('Косуля','deer',3,[86,136,100,300],(x,z)=>grassAt(x,z)>3)
 spawn('Косуля','deer',3,[-55,60,20,88],(x,z)=>grassAt(x,z)>2.5)
 spawn('Заяц-беляк','hare',10,[-60,136,-4,300],(x,z)=>grassAt(x,z)>1.5)
 // Episode 05: the lynx keeps to the wood around the clawed snag west of the road (no random draw, so
 // the rest of the island stays as it was).
 for(const [x,z] of [[-40,20],[-38,14],[-44,28],[-36,8],[-30,22]])if(open(x,z)){animal('Рысь','lynx',x,z);break}
 const pines=trees.filter(t=>t[2]>.3)
 for(let i=0,n=0;i<80&&n<10;i++){const [tx,tz]=pick(pines),a=rand()*TAU,x=tx+cos(a)*1.5,z=tz+sin(a)*1.5;if(open(x,z)||terrain(x,z)>.03&&z-shore(x)>4&&!solid.some(b=>x>b.x0-.2&&x<b.x1+.2&&z>b.z0-.2&&z<b.z1+.2)){animal('Белка','squirrel',x,z);n++}}
 spawn('Рябчик','grouse',5,[-32,32,-5,90],(x,z)=>grassAt(x,z)>1.5)
 spawn('Певчий дрозд','thrush',12,[-32,32,-10,92],(x,z)=>grassAt(x,z)>.6)
 spawn('Серая ворона','crow',6,[60,140,62,100])
 for(let i=0;i<10;i++){const x=range(-100,230),z=shore(x)+range(-6,8);animal('Серебристая чайка','gull',x,z,max(terrain(x,z),-.48)+range(5,14))}
 // The boulder ridge: big scanned rocks in a curving line, low at both ends and
 // highest in the middle, a jump apart. It follows the beach east of the camp. Own random stream, so nothing else on the island moves.
 seed=70117
 const ridge=[]
 function boulder(x,z,r,H){
  const g=terrain(x,z),v=Math.floor(hash(z,x,1)*13),[a,b,lo,hi]=shapes[v],rot=hash(x,z)*TAU,s=2*r,k=s/(2*max(a,b)),sy=(H+.3)/(hi-lo),y=g-.3-lo*sy
  scan('rock',x,y,z,s,rot,v,{sy})
  proxy='scan';stone(x,g+H/2-.15,z,r*.92,H/2+.15,r*.8,white);proxy=''
  collide(x,g+H*.45,z,r*1.4,H*.9,r*1.3);solid[solid.length-1].rock=true
  const d={x,z,c:cos(rot),s:sin(rot),a:a*k*.9,b:b*k*.9,lo:y+lo*sy,top:y+hi*sy,ridge:true};domes.push(d);ridge.push(d)
 }
 {
  let x=14,z=26,heading=1.3,n=0
  for(let i=0;i<90&&n<16;i++){
   const r=range(.85,1.25),H=.5+.8*sin(Math.PI*min(1,n/15))+range(-.1,.1)
   const free=!solid.some(b=>!b.rock&&x>b.x0-r-.3&&x<b.x1+r+.3&&z>b.z0-r-.3&&z<b.z1+r+.3)&&z-shore(x)>6&&!airportArea(x,z)
   if(free){boulder(x,z,r,H);n++}
   heading=1.3+.45*sin(i*.37)+range(-.15,.15)
   const step=free?r+range(1.35,1.75)+1:.9
   x+=sin(heading)*step;z+=cos(heading)*step
  }
 }
 if(ridge.length){const top=ridge.reduce((m,d)=>d.top-terrain(d.x,d.z)>m.top-terrain(m.x,m.z)?d:m);top.peak=true}
 // A mountain bike left by the camp: frame, two wheels that spin and a crank. Forward is -z, the
 // origin is on the ground midway between the axles; the wheels' origins are their axles.
 const bike=(()=>{
  const paint=[.13,.36,.42],dark=[.06,.06,.065],steel=[.55,.56,.57],tyre=[.09,.085,.08],R=.355
  const tube=(a,b,r,col=paint)=>sweep([a,b],[[r,r],[r,r]],col,10,'paint')
  const frame=piece(()=>{
   const bb=[0,.3,.08],seat=[0,.84,.3],head=[0,.9,-.36],low=[0,.7,-.4]
   tube(bb,seat,.018);tube(seat,head,.017);tube(bb,low,.021);tube(low,head,.024)
   for(const k of [-1,1]){tube([k*.012,.3,.1],[k*.06,R,.56],.011);tube([k*.012,.82,.3],[k*.06,R,.56],.009)}
   for(const k of [-1,1])tube([k*.02,.7,-.4],[k*.055,R,-.56],.013,dark)
   tube([0,.84,.3],[0,.98,.34],.014,steel);sweep([[0,1.0,.42],[0,1.01,.33],[0,1.0,.22],[0,.99,.16]],[[.025,.02],[.07,.025],[.05,.022],[.02,.018]],dark,10,'white')
   tube([0,.9,-.36],[0,.97,-.39],.017,dark);tube([0,.97,-.39],[0,.99,-.44],.016,dark);tube([-.34,1.0,-.44],[.34,1.0,-.44],.012,dark)
   for(const k of [-1,1])tube([k*.26,1.0,-.44],[k*.34,1.0,-.44],.018,[.18,.17,.16])
   sweep([[0,.3,.0],[0,.3,.16]],[[.05,.05],[.05,.05]],steel,16,'paint')
   for(const k of [-1,1]){tube([k*.035,.3,.08],[k*.035,.15,.06],.009,steel);sweep([[k*.06,.15,.0],[k*.06,.15,.1]],[[.012,.03],[.012,.03]],dark,4,'white')}
   tube([.055,.3,.1],[.06,R,.56],.004,[.3,.3,.3])
  },{name:'Велосипед',type:'bike',r:.9,bike:true})
  const wheel=()=>piece(()=>{
   const ring=(r,w,col,n=40,sides=8)=>{const P=[],W=[];for(let i=0;i<=n;i++){const a=i*TAU/n;P.push([0,sin(a)*r,cos(a)*r]);W.push([w,w])}sweep(P,W,col,sides,'white')}
   ring(R-.025,.03,tyre,48,10);ring(R-.058,.012,steel,40,6)
   tube([-.05,0,0],[.05,0,0],.022,steel)
   for(let i=0;i<16;i++){const a=i*TAU/16,k=i%2?-1:1;rod([k*.04,0,0],[0,sin(a)*(R-.062),cos(a)*(R-.062)],.0025,steel)}
  },{name:'Велосипед',type:'wheel',r:.36,bike:true})
  const back=wheel(),front=wheel()
  return {frame,wheels:[[back,.56],[front,-.56]],R,home:[3.4,1.3,-1.2]}
 })()
 // Parts for the repair of the Aurora, and her new wing tip (shown once fitted).
 set()
 prop('Аккумулятор',1.2,.1,37.3,'battery');prop('Высотомер',8.62,6.33,144.05,'gauge');prop('Законцовка крыла',196.6,.05,31,'tip')
 prop('Законцовка «Авроры»',163.46,2.62,89.55,'tip')
 // Fuel for the last flight: by the old road, in hangar A's store room and in the western cabin.
 for(const [x,y,z] of [[-1.3,.225,39.5],[-26,.225,104.5],[-20.5,.625,31.5]])prop('Канистра с бензином',x,y,z,'can')
 // Side episodes: St John's wort on the hidden glade, hoof prints on the path by the spring, and the
 // pilings of the old pier off the beach with a case on the sea floor between them.
 for(const [x,z] of [[-43,42.6],[-45.4,45.1],[-42.2,46.3]])prop('Зверобой',x,terrain(x,z)+.15,z,'herb')
 // Four plants to describe for the atlas: bracken by the spring trail, plantain on the road verge,
 // haircap moss behind the western cabin «Склад», fireweed on the clearing by the eastern cabin.
 for(const [n,x,z] of [['Папоротник',2.9,12.4],['Подорожник',-3.75,29],['Мох кукушкин лён',-24.6,37.2],['Иван-чай',13.6,46.5]])prop(n,x,terrain(x,z)+.15,z,'plant')
  // Episode 16: a windsock mast beyond the west edge of the strip, near its northern end.
 {
  const x=181,z=20,y=terrain(x,z)
  beam([x,y-.1,z],[x,y+5.2,z],.075,[.62,.64,.6],'white',8,.05);collide(x,y+2.6,z,.2,5.3,.2)
  for(let i=0;i<4;i++){const a=i*TAU/4+.4;rod([x,y+1.6,z],[x+cos(a)*1.4,y,z+sin(a)*1.4],.012,0x5c5f5a)}
  box(x,y+.06,z,.5,.12,.5,[.55,.56,.53],'white')
  prop('Ветроуказатель',x,y+5.15,z,'sock');prop('Сложенный ветроуказатель',x+.55,y+.02,z-.9,'sockdown')
 }
  // Episode 05: signs of a lynx. Claw gouges on a dead snag west of the main road, grouse feathers
 // under the birches, and a line of round four-toed paw prints in a mud patch beyond «Склад».
 {
  const x=-12,z=20,y=terrain(x,z)-.1
  beam([x,y,z],[x+.05,y+2.75,z-.03],.23,[1.05,1,.92],'log',9,.17)
  beam([x+.03,y+1.9,z],[x+.5,y+2.35,z+.18],.05,[.7,.66,.6],'log',5)
  beam([x,y+2.4,z],[x-.42,y+2.62,z-.22],.04,[.7,.66,.6],'log',5)
  for(let j=0;j<4;j++)rod([x+.2,y+1.58+.04*sin(j*2.1),z-.11+j*.06],[x+.214,y+1.12+.03*(j%2),z-.07+j*.06],.013,0x9c8162)
  for(let j=0;j<3;j++)rod([x+.07,y+1.42+.05*j,z+.196],[x+.09,y+1.08+.05*j,z+.205],.011,0x8f7558)
  collide(x,y+1.4,z,.46,2.8,.46)
 }
 {
  const fx=-8.5,fz=47
  for(let i=0;i<14;i++){
   const a=i*2.39,d=.12+.45*((i*.37)%1),cx=fx+cos(a)*d,cz=fz+sin(a)*d,y=terrain(cx,cz)+.012+i*.0015
   const b=a*1.7+i,L=.19+.06*(i%3),W=.028+.012*(i%2),ux=cos(b),uz=sin(b),vx=-uz,vz=ux
   const col=i%3?[.62,.48,.33]:[.86,.8,.7]
   face('white',[cx-vx*W,y,cz-vz*W],[cx+vx*W,y,cz+vz*W],[cx+ux*L+vx*W*.4,y+.01,cz+uz*L+vz*W*.4],[cx+ux*L-vx*W*.4,y+.01,cz+uz*L-vz*W*.4],col)
   if(i%2)face('white',[cx+ux*L*.3-vx*W*.9,y+.002,cz+uz*L*.3-vz*W*.9],[cx+ux*L*.3+vx*W*.9,y+.002,cz+uz*L*.3+vz*W*.9],[cx+ux*L*.38+vx*W*.9,y+.005,cz+uz*L*.38+vz*W*.9],[cx+ux*L*.38-vx*W*.9,y+.005,cz+uz*L*.38-vz*W*.9],[.13,.1,.08])
  }
 }
 {
  const mx=-13.5,mz=33.3,t=(x,z)=>terrain(x,z)+.016
  const blob=(rx,rz,h,col,k)=>{
   const P=j=>{const a=j*TAU/14,r=1+.16*sin(j*2.7+k)+.1*sin(j*5.3+k*2),x=mx+cos(a)*rx*r,z=mz+sin(a)*rz*r;return [x,t(x,z)+h,z]}
   for(let j=0;j<14;j++)face('white',[mx,t(mx,mz)+h,mz],P(j+1),P(j),null,col)
  }
  blob(.62,1.05,0,[.3,.24,.17],1);blob(.42,.8,.002,[.24,.19,.14],4)
  const q=(x,z,r,col,h=.006)=>{const y=t(x,z)+h;face('white',[x-r,y,z+r],[x+r,y,z+r],[x+r,y,z-r],[x-r,y,z-r],col)}
  for(let i=0;i<5;i++){
   const z=mz-.72+i*.36,x=mx+(i%2?.1:-.1),pad=[.11,.085,.065]
   q(x,z,.048,pad);q(x,z+.012,.03,[.08,.06,.045],.008)
   for(const [dx,dz] of [[-.058,-.066],[-.02,-.084],[.02,-.084],[.058,-.066]])q(x+dx,z+dz,.02,pad,.007)
  }
 }
 for(let i=0;i<9;i++){
  const x=.5+.08*sin(i*1.7),z=-2.9+i*.55,a=.12*sin(i*1.3),y=terrain(x,z)+.012,k=i%2?.07:-.07
  // A roe deer's slot: two pointed halves of the cloven hoof pressed into the damp path, darker
  // and wetter at the bottom of the print than at its rim.
  for(const side of [-1,1]){
   const cx=x+cos(a)*(k+side*.004),cz=z-sin(a)*(k+side*.004),rim=[.56,.49,.42],pit=[.24,.2,.16]
   const shape=t=>{const u=t*TAU,w=.024*Math.pow(abs(sin(u/2)),.7)*(1-.35*cos(u/2)),l=.042*cos(u/2);return [w*side,l]}
   const rot=([dx,dz])=>[cx+cos(a)*dx+sin(a)*dz,y,cz-sin(a)*dx+cos(a)*dz]
   for(let j=0;j<10;j++){let A=rot(shape(j/10)),B=rot(shape((j+1)/10));const C=rot([.006*side,.004]);if((A[2]-C[2])*(B[0]-C[0])-(A[0]-C[0])*(B[2]-C[2])<0)[A,B]=[B,A];face('white',C,A,B,null,[pit,rim,rim],1,1,[0,1,0])}
  }
 }
 for(const [x,z,h] of [[3.5,-35,.5],[8.5,-35.4,.9],[3.3,-40.6,.2],[8.8,-41,.7],[3.6,-46,-.4],[8.6,-46.3,.4]]){
  // Old pier pilings: sun-bleached grey timber above the water, a dark slimy band of weed
  // and barnacles round the waterline, and each post leaning a little where the sea pushed it.
  const y=terrain(x,z),lx=.06*sin(x*3.1+z),lz=.06*cos(x*1.7-z*2.3),top=[x+lx,h,z+lz],at=f=>[x+lx*f,y+(h-y)*f,z+lz*f]
  beam([x,y,z],top,.17,[.86,.82,.74],'wood',9,.16);collide(x,(y+h)/2,z,.34,h-y,.34)
  const w0=(-.36-y)/(h-y),w1=(.03-y)/(h-y)
  if(w1>0)beam(at(max(0,w0)),at(min(1,w1)),.182,[.34,.38,.27],'wood',9,.176)
  if(h>0)beam(at(min(1,w1)),at(min(1,(.09-y)/(h-y))),.178,[.6,.6,.52],'wood',9,.172)
 }
 prop('Ящик',6.1,terrain(6.1,-40.8)+.09,-40.8,'case')
 prop('Мяч',1.71,.156,2.34,'ball',0xf28b40)
 prop('Удочка',.9,terrain(.9,-6.6)+.03,-6.6,'rod');prop('Поплавок',0,-.4,0,'float')
 for(let i=0;i<8;i++)prop('Стрела',0,-.4,0,'arrow');prop('Лук',0,-.4,0,'bow')
 mainland()
 // Smooth terrain normals from the height function, so hills are lit by their real slope.
 for(const g of batches.values()){
  if(!g.ground&&g.mat!=='sand'&&!g.mainland)continue
  for(let i=0;i<g.xyz.length;i+=3){
   const x=g.xyz[i],z=g.xyz[i+2],e=.5,dx=terrain(x+e,z)-terrain(x-e,z),dz=terrain(x,z+e)-terrain(x,z-e),l=hyp(dx,2*e,dz)
   g.norm[i]=-dx/l;g.norm[i+1]=2*e/l;g.norm[i+2]=-dz/l
  }
 }
 // The mainland across the ocean (episode 20): ground, runway 09 of the working airfield
 // «Маяк», the control tower, a hangar and the survivors' camp. It is built into one batch per
 // material, since nobody sees it from the island, and uses its own random stream.
 function mainland(){
  const keep=seed;seed=90817;set(0,0,0)
  const own=new Map();map=own
  const R=MAIN.runway,Y=R.y,h=mainlandHeight
  const at=(x,z)=>[x,h(x,z),z]
  const paint=(a,b,c,d,col=[.92,.92,.88],y=Y+.03)=>{const x0=min(a,c),x1=max(a,c),z0=min(b,d),z1=max(b,d);face('white',[x0,y,z1],[x1,y,z1],[x1,y,z0],[x0,y,z0],col,1,1,[0,1,0])}
  // Ground: sand along the beach, grass and soil inland, 10 m cells.
  for(let z=-320;z<520;z+=10)for(let x=2360;x<3260;x+=10){
   const pts=[[x,z+10],[x+10,z+10],[x+10,z],[x,z]],sand=x<coastX(z)+26
   if(x+10<coastX(z)-60||x+10<coastX(z+10)-60)continue
   const col=pts.map(([a,b])=>sand?white:mul(blend([1.02,.96,.8],[.6,.75,.45],clamp(.7+.35*sin(a*.05+b*.031)*cos(b*.07))),1+.08*sin(a*.3+b*.2)))
   const g=face(sand?'sand':'soil',...pts.map(([a,b])=>at(a,b)),col,2.5,2.5,[0,1,0])
   for(let i=g.uv.length-12;i<g.uv.length;i+=2){g.uv[i]+=x/4;g.uv[i+1]+=z/4}
  }
  // Runway 09 with its paint: edge lines, centre line, threshold bars, the number and the
  // touchdown zone. Edge lights every 30 m, green across the threshold, red at the far end.
  face('asphalt',[R.x0,Y+.02,R.z+R.w/2],[R.x1,Y+.02,R.z+R.w/2],[R.x1,Y+.02,R.z-R.w/2],[R.x0,Y+.02,R.z-R.w/2],[.72,.72,.74],(R.x1-R.x0)/8,R.w/8,[0,1,0])
  for(const e of [-1,1])paint(R.x0,R.z+e*(R.w/2-1.2),R.x1,R.z+e*(R.w/2-.4))
  for(let x=R.x0+70;x<R.x1-30;x+=30)paint(x,R.z-.45,x+15,R.z+.45)
  for(let j=0;j<8;j++)for(const e of [-1,1]){const z=R.z+e*(2.6+j*1.5);paint(R.x0+6,z-.6,R.x0+36,z+.6)}
  const digit=(segs,x,z)=>{
   // Seven-segment numerals painted on the runway, read from the approach (from the west).
   const L=9,W=4.4,t=.9,bar={a:[x+2*L-t,z-W/2,x+2*L,z+W/2],g:[x+L-t/2,z-W/2,x+L+t/2,z+W/2],d:[x,z-W/2,x+t,z+W/2],
    f:[x+L,z-W/2,x+2*L,z-W/2+t],b:[x+L,z+W/2-t,x+2*L,z+W/2],e:[x,z-W/2,x+L,z-W/2+t],c:[x,z+W/2-t,x+L,z+W/2]}
   for(const k of segs)paint(...bar[k])
  }
  digit('abcdef',R.x0+44,R.z-3.6);digit('abcdfg',R.x0+44,R.z+3.6)
  for(const e of [-1,1])for(const x of [R.x0+150,R.x0+300])paint(x,R.z+e*4.5,x+22,R.z+e*8.5)
  const lamp=(x,z,col)=>{plain(x,Y+.18,z,.14,.36,.14,0x3a3c3e);plain(x,Y+.42,z,.22,.14,.22,col)}
  for(let x=R.x0;x<=R.x1;x+=30)for(const e of [-1,1])lamp(x,R.z+e*(R.w/2+1.5),[2.6,2.45,1.9])
  for(let z=R.z-R.w/2;z<=R.z+R.w/2;z+=3){lamp(R.x0-1.5,z,[.5,2.4,.9]);lamp(R.x1+1.5,z,[2.6,.45,.35])}
  for(let k=1;k<=5;k++)for(let j=-2;j<=2;j++)lamp(R.x0-30*k,R.z+j*2.5,[2.6,2.45,1.9])
  // The glide slope lights to the left of the touchdown zone: two white over two red on a good approach.
  for(let j=0;j<4;j++){const z=R.z-R.w/2-12-j*9;plain(R.x0+120,Y+.5,z,1.2,1,1.6,0x4a4c4e);plain(R.x0+119.3,Y+.6,z,.08,.4,.4,j<2?[2.7,2.6,2.3]:[2.6,.4,.32])}
  // Taxiway and apron.
  face('slab',[2690,Y+.025,MAIN.apron.z0],[2716,Y+.025,MAIN.apron.z0],[2716,Y+.025,R.z+R.w/2],[2690,Y+.025,R.z+R.w/2],white,26/4,(MAIN.apron.z0-R.z-R.w/2)/4,[0,1,0])
  paint(2702.6,R.z+R.w/2,2703.4,MAIN.apron.z0,[.95,.72,.18],Y+.04)
  const A=MAIN.apron
  face('slab',[A.x0,Y+.025,A.z1],[A.x1,Y+.025,A.z1],[A.x1,Y+.025,A.z0],[A.x0,Y+.025,A.z0],white,(A.x1-A.x0)/4,(A.z1-A.z0)/4,[0,1,0])
  // Control tower: a concrete shaft, a glazed cab with a walkway, antennas and a beacon.
  const T0=MAIN.tower,concrete=[1.08,1.05,1],glass=[.32,.42,.46]
  box(T0.x,Y+7,T0.z,5.5,14,5.5,concrete,'slab',true)
  box(T0.x,Y+14.3,T0.z,8.4,.6,8.4,concrete,'slab',true)
  for(const [dx,dz,w,d] of [[0,4,8,.12],[0,-4,8,.12],[4,0,.12,8],[-4,0,.12,8]])box(T0.x+dx,Y+16.3,T0.z+dz,w,3.4,d,glass,'white')
  for(const dx of [-4,4])for(const dz of [-4,4])plain(T0.x+dx,Y+16.3,T0.z+dz,.25,3.4,.25,0x2b2d2f)
  box(T0.x,Y+18.15,T0.z,9,.35,9,[.9,.9,.88],'slab')
  for(const dx of [-4.5,4.5])plain(T0.x+dx,Y+15.1,T0.z,.06,1,9,0x6a6c6e);for(const dz of [-4.5,4.5])plain(T0.x,Y+15.1,T0.z+dz,9,1,.06,0x6a6c6e)
  rod([T0.x+2.5,Y+18.3,T0.z+2.5],[T0.x+2.5,Y+24,T0.z+2.5],.06,[.7,.7,.7]);rod([T0.x-2.6,Y+18.3,T0.z-2],[T0.x-2.6,Y+21.5,T0.z-2],.05,[.7,.7,.7])
  plain(T0.x,Y+18.75,T0.z,.7,.8,.7,[2.4,2.6,2.2])
  box(T0.x,Y+1.3,T0.z-2.8,1.6,2.6,.15,[.35,.3,.26],'wood')
  // Hangar: steel frame, corrugated walls, an open door to the south. Inside, crates and a work bench.
  const H=MAIN.hangar,hx0=H.x-H.w/2,hx1=H.x+H.w/2,hz0=H.z-H.d/2,hz1=H.z+H.d/2,wall=[.86,.86,.8]
  box(H.x,Y+H.h/2,hz1,H.w,H.h,.3,wall,'clad',true)
  for(const x of [hx0,hx1])box(x,Y+H.h/2,H.z,.3,H.h,H.d,wall,'clad',true)
  // Steel columns at the corners and along the sides, rust streaks where the paint has gone.
  for(const x of [hx0+.25,hx1-.25])for(let z=hz0;z<=hz1+.01;z+=H.d/4)box(x,Y+H.h/2,z,.35,H.h,.35,[.7,.66,.6],'rust')
  for(let i=1;i<H.w/4;i++)for(const z of [hz1-.17,hz1+.17])plain(hx0+i*4,Y+H.h/2,z,.12,H.h,.04,[.62,.66,.66])
  const ry=Y+H.h+.05;face('roof',[hx0,ry,hz1],[hx1,ry,hz1],[hx1,ry,hz0],[hx0,ry,hz0],[1.1,1.1,1.1],H.w/4,H.d/4,[0,1,0]);face('roof',[hx0,ry,hz0],[hx1,ry,hz0],[hx1,ry,hz1],[hx0,ry,hz1],[.7,.7,.7],H.w/4,H.d/4,[0,-1,0])
  box(H.x,Y+H.h-1,hz0,H.w,2,.3,wall,'clad',true)
  for(const x of [hx0+3,hx1-3])box(x,Y+(H.h-2)/2,hz0-.2,6,H.h-2,.25,[.86,.9,.9],'clad',true)
  for(let i=0;i<6;i++)plain(hx0+5+i*6,Y+H.h-.4,H.z,.3,.4,H.d-1,[.45,.47,.48])
  for(let i=0;i<3;i++)box(hx1-4-i*1.6,Y+.6,hz1-2.5,1.4,1.2,1.4,[.58,.48,.34],'wood',true)
  box(hx0+5,Y+.45,hz1-1.4,4,.9,1.1,[.78,.8,.82],'tin',true)
  face('МАЯК',[H.x+4,Y+H.h-2,hz0-.17],[H.x-4,Y+H.h-2,hz0-.17],[H.x-4,Y+H.h,hz0-.17],[H.x+4,Y+H.h,hz0-.17])
  // The camp: canvas tents round a fire ring, a table, a flag pole, a fuel truck by the apron.
  const C=MAIN.camp
  const tent=(x,z,a,col)=>{
   // A ridge tent in weathered canvas: two sloping sides and closed back, an open front flap,
   // a ridge pole on two uprights, and guy lines out to pegs at each corner.
   const w=2.2,l=3.4,ht=2,dx=cos(a),dz=sin(a),P=(u,v,y)=>[x+dx*u-dz*v,Y+y,z+dz*u+dx*v],k=1.6
   for(const e of [-1,1]){
    const n=[-dz*e*ht,w,dx*e*ht],m=Math.hypot(...n),nn=n.map(q=>q/m),ni=nn.map(q=>-q)
    face('cloth',P(-l/2,e*w,0),P(l/2,e*w,0),P(l/2,0,ht),P(-l/2,0,ht),col,l*k,3*k,[nn,nn,nn,nn])
    face('cloth',P(l/2,e*w,0),P(-l/2,e*w,0),P(-l/2,0,ht),P(l/2,0,ht),mul(col,.8),l*k,3*k,[ni,ni,ni,ni])
   }
   const back=mul(col,.9)
   face('cloth',P(-l/2,-w,0),P(-l/2,w,0),P(-l/2,0,ht),null,back,w*2*k,ht*k);face('cloth',P(-l/2,w,0),P(-l/2,-w,0),P(-l/2,0,ht),null,back,w*2*k,ht*k)
   // Front: one flap tied back, the other half closed, so the dark inside shows.
   face('cloth',P(l/2,-w,0),P(l/2,0,0),P(l/2,0,ht),null,back,w*k,ht*k);face('cloth',P(l/2,0,0),P(l/2,-w,0),P(l/2,0,ht),null,back,w*k,ht*k)
   face('white',P(l/2-.05,w*.96,.02),P(l/2-.05,0,.02),P(l/2-.05,0,ht*.97),null,[.07,.07,.06])
   face('cloth',P(l/2,w,0),P(l/2+.35,w*.55,.05),P(l/2,0,ht),null,mul(col,.85),w*k,ht*k);face('cloth',P(l/2+.35,w*.55,.05),P(l/2,w,0),P(l/2,0,ht),null,mul(col,.85),w*k,ht*k)
   for(const u of [-l/2-.02,l/2+.02])beam(P(u,0,0),P(u,0,ht+.08),.025,[.55,.45,.33],'wood',5)
   beam(P(-l/2-.05,0,ht+.02),P(l/2+.05,0,ht+.02),.022,[.55,.45,.33],'wood',5)
   for(const u of [-1,1])for(const e of [-1,1]){
    const peg=P(u*(l/2+.6),e*(w+.7),0);rod(P(u*l/2,e*w*.55,ht*.45),peg,.005,[.8,.76,.66]);plain(peg[0],Y+.06,peg[2],.04,.14,.04,0x5a4a36)
   }
   for(const u of [-1,1])rod(P(u*(l/2+.02),0,ht+.06),P(u*(l/2+1.4),0,0),.005,[.8,.76,.66])
   collide(x,Y+1,z,3.6,2,3.6)
  }
  for(const p of survivors)collide(p.x,Y+.9,p.z,.6,1.8,.6)
  tent(C.x-10,C.z+7,.3,[.95,.92,.72]);tent(C.x+1,C.z+11,-.1,[.78,.82,.64]);tent(C.x+11,C.z+6,-.5,[1,.94,.76])
  // Fire ring of scanned field stones, the same kind as the camp on the island, half sunk in the ground.
  proxy='scan'
  for(let j=0;j<13;j++){const a=j*TAU/13+.2*hash(j,C.x),r=.95+.08*hash(C.z,j);stone(C.x+cos(a)*r,Y+.12,C.z+sin(a)*r,.22,.2,.2,[.6,.58,.53],'rock');rock(C.x+cos(a)*r,Y+.01,C.z+sin(a)*r,.2,.18)}
  proxy=''
  for(let j=0;j<4;j++){const a=j*1.6;beam([C.x+cos(a)*.6,Y+.1,C.z+sin(a)*.6],[C.x-cos(a)*.15,Y+.35,C.z-sin(a)*.15],.07,[.3,.22,.16],'log',5)}
  plain(C.x,Y+.3,C.z,.5,.28,.5,[2.8,1.35,.35]);plain(C.x,Y+.55,C.z,.28,.3,.28,[3,1.8,.6])
  // Two felled pine logs to sit on, round and barked, not square planks.
  for(const [x,z] of [[C.x-3.2,C.z-2.5],[C.x+3.4,C.z-2.2]]){beam([x-.95,Y+.21,z],[x+.95,Y+.23,z],.21,[.66,.56,.46],'log',9,.19);collide(x,Y+.22,z,1.9,.42,.42)}
  box(C.x-6,Y+.75,C.z-1,2,.08,1,[.62,.5,.36],'wood',true);for(const dx of [-.9,.9])for(const dz of [-.4,.4])plain(C.x-6+dx,Y+.37,C.z-1+dz,.06,.74,.06,0x4a3a2a)
  rod([C.x+6,Y,C.z-6],[C.x+6,Y+8,C.z-6],.06,[.75,.75,.75]);face('white',[C.x+6,Y+7.9,C.z-6],[C.x+8.4,Y+7.8,C.z-6.3],[C.x+8.4,Y+6.4,C.z-6.3],[C.x+6,Y+6.5,C.z-6],[.9,.4,.16]);face('white',[C.x+8.4,Y+7.8,C.z-6.3],[C.x+6,Y+7.9,C.z-6],[C.x+6,Y+6.5,C.z-6],[C.x+8.4,Y+6.4,C.z-6.3],[.9,.4,.16])
  // Fuel truck: cab and tank.
  const fx=2760,fz=160
  // Tank in dull aluminium with ribs, chassis and bumper in black, cab in faded orange paint.
  box(fx,Y+1.35,fz,2.3,1.75,6.4,[.84,.86,.84],'paint',true);for(const dz of [-2.6,-.9,.8,2.5])box(fx,Y+1.35,fz+dz,2.36,1.81,.12,[.66,.68,.67],'paint')
  box(fx,Y+2.27,fz,.5,.08,5.6,[.3,.3,.3],'rust');for(const dz of [-2,1.8])beam([fx,Y+2.23,fz+dz],[fx,Y+2.42,fz+dz],.28,[.6,.62,.6],'paint',10)
  for(let y=.6;y<2.2;y+=.32)box(fx+1.2,Y+y,fz+3.1,.04,.04,.5,[.3,.3,.3],'rust')
  box(fx,Y+.48,fz-1,1.9,.3,9,[.16,.16,.16],'rust');box(fx,Y+.55,fz-5.55,2.4,.22,.18,[.2,.2,.2],'rust')
  box(fx,Y+1.3,fz-4.4,2.4,1.6,2.2,[.85,.38,.16],'paint',true);box(fx,Y+2.4,fz-4.25,2.3,.65,1.9,[.85,.38,.16],'paint')
  box(fx,Y+2.38,fz-5.21,2.1,.55,.04,[.2,.26,.3],'paint');for(const e of [-1,1])box(fx+e*1.21,Y+2.4,fz-4.3,.03,.5,1.2,[.2,.26,.3],'paint')
  for(const e of [-1,1])plain(fx+e*.85,Y+1.05,fz-5.52,.3,.18,.04,[2.2,2.1,1.8])
  for(const dz of [-4.2,-.8,2.2])for(const e of [-1,1])beam([fx+e*1.05,Y+.48,fz+dz],[fx+e*1.32,Y+.48,fz+dz],.48,[.12,.12,.13],'white',12)
  // A woodland belt behind the airfield and dunes of grass along the coast, kept clear of the approach.
  for(let j=0;j<1700;j++){
   const x=range(2470,3250),z=range(-300,500)
   if(x<coastX(z)+45)continue
   if(abs(z-R.z)<95&&x<R.x1+120||x>2600&&x<2900&&z>110&&z<250)continue
   const y=h(x,z),ht=range(9,21),a=rand()*TAU
   for(let i=0;i<2;i++)sprout('pine'+(j%3),x,y-.4,z,ht*.49,ht,a+i*1.57,blend(white,color(pick([0x8db28c,0x9bada1,0x7c997e])),.22))
   if(hyp(x-C.x,z-C.z)<260)collide(x,y+ht*.5,z,.44,ht,.44)
  }
  for(let j=0;j<900;j++){
   const x=range(2470,2950),z=range(-200,400)
   if(x<coastX(z)+12||onMain(x,z))continue
   const y=h(x,z),a=rand()*TAU,w=range(.5,1),hh=range(.35,.75)
   for(let i=0;i<2;i++)sprout('grass',x,y-.03,z,w,hh,a+i*1.57,mul([.86,1.02,.6],range(.8,1.1)))
  }
  // Around the camp: denser grass, bushes along the edge of the clearing, and field stones half
  // sunk in the turf, so the last stop of the story is not a bare lawn.
  const clear=(x,z)=>onMain(x,z)||x<coastX(z)+14||abs(x-MAIN.hangar.x)<MAIN.hangar.w/2+4&&abs(z-MAIN.hangar.z)<MAIN.hangar.d/2+4||hyp(x-2760,z-160)<7
  for(let j=0;j<700;j++){const a=rand()*TAU,r=14+rand()*70,x=C.x+cos(a)*r,z=C.z+sin(a)*r;if(clear(x,z))continue;const y=h(x,z),w=range(.4,.9),hh=range(.3,.8);for(let i=0;i<2;i++)sprout('grass',x,y-.03,z,w,hh,a+i*1.57,mul([.95,1.08,.66],range(.85,1.1)))}
  for(let j=0;j<70;j++){const a=rand()*TAU,r=22+rand()*80,x=C.x+cos(a)*r,z=C.z+sin(a)*r;if(clear(x,z))continue;bush(x,z)}
  for(let j=0;j<40;j++){const a=rand()*TAU,r=12+rand()*70,x=C.x+cos(a)*r,z=C.z+sin(a)*r;if(clear(x,z))continue;const s=range(.2,.7),y=h(x,z);proxy='scan';stone(x,y+s*.2,z,s,s*.6,s*.8,[.6,.58,.53],'rock');proxy='';rock(x,y-s*.1,z,s,s*.9)}
  map=batches
  for(const [k,g] of own){g.mainland=true;batches.set('mainland:'+k,g)}
  prop('Ветроуказатель «Маяка»',R.x0+80,Y+5.15,R.z+R.w/2+22,'sock')
  rod([R.x0+80,Y,R.z+R.w/2+22],[R.x0+80,Y+5.1,R.z+R.w/2+22],.07,[.8,.8,.8])
  seed=keep
 }
 function onMain(x,z){
  const R=MAIN.runway,A=MAIN.apron
  return x>R.x0-8&&x<R.x1+8&&abs(z-R.z)<R.w/2+6||x>A.x0-4&&x<A.x1+4&&z>A.z0-4&&z<A.z1+4||x>2686&&x<2720&&z>R.z&&z<A.z0
 }
 // Coarse, continuous ground underneath the detailed tiles. One draw for
 // the island, independent of the budget for small ground objects.
 {
  const base=new Map();map=base
  const point=(x,z)=>[x,max(-1.5,terrain(x,z)-.34),z]
  for(let z=-30;z<420;z+=10)for(let x=-204;x<324;x+=12){
   const a=point(x,z+10),b=point(x+12,z+10),c=point(x+12,z),d=point(x,z)
   if(max(a[1],b[1],c[1],d[1])<waters)continue
   const tint=[a,b,c,d].map(([x,y,z])=>mul(airportArea(x,z)?[1.12,1.11,.98]:[.69,.89,.54],.9+.12*cos(z*.049+x*.113)+.08*sin(x*.14-z*.15)))
   face('soil',a,b,c,d,tint,2,2,[0,1,0])
  }
  for(const [k,g] of base){g.aerial=true;batches.set('air:'+k,g)}
  map=batches
 }
 finish(batches);items.forEach(v=>{if(v.creature)smooth(v.map);finish(v.map)})
 for(let i=trees.length-1;i>=0;i--)if(!trees[i][2])trees.splice(i,1)
 return {tex,workshop,gestures,batches,solid,items,places,trees,lights,shelter,scans,swimmers,beasts,domes,bike,crafts,splat:splat(trees)}
}

// Ground layer weights for the WebGL terrain: R worn trail, G needles under trees,
// B wet mud along the shore, A dry patches. Half a metre per texel over the island.
export const splatArea=[-150,-28,420,388]
export function splat(trees){
 const [x0,z0,W,D]=splatArea,w=W*2,h=D*2,data=new Uint8Array(w*h*4)
 const canopy=new Float32Array(w*h)
 for(const [tx,tz,r] of trees){
  const R=r>.3?5.2:2.6,cx=(tx-x0)*2,cz=(tz-z0)*2,k=Math.ceil(R*2)
  for(let j=Math.max(0,Math.floor(cz-k));j<Math.min(h,cz+k);j++)for(let i=Math.max(0,Math.floor(cx-k));i<Math.min(w,cx+k);i++){
   const d=hyp(i-cx,j-cz)/2/R;if(d<1)canopy[j*w+i]+=(1-d*d)*(r>.3?.9:.45)
  }
 }
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const x=x0+i/2,z=z0+j/2,o=(j*w+i)*4
  const air=airportArea(x,z),g=air?2:grassAt(x,z)
  const trail=1-clamp((g+.3)/.75),sh=z-shore(x)
  const mud=clamp(1-abs(sh-4.2)/3.2)*(.55+.45*sin(x*.31+sin(z*.7)*2))
  const dry=.5+.25*sin(x*.071+z*.033)+.25*sin(x*.19-z*.13+1.7)
  data[o]=trail*255;data[o+1]=clamp(canopy[j*w+i])*255;data[o+2]=clamp(mud)*255;data[o+3]=clamp(dry)*255
 }
 return {data,width:w,height:h}
}
