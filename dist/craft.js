// Smooth aircraft surfaces: lofted hulls carrying painted liveries, airfoil wings and tail
// surfaces, and lathed nacelles and spinners. Every vertex gets its own normal so the paint
// shades like a curved skin rather than a set of panels. Nothing here draws random numbers,
// so the seeded world streams are not disturbed.
const {sin,cos,PI,sqrt,max,min,abs,acos}=Math,TAU=2*PI
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const unit=a=>{const l=Math.hypot(...a);return l>1e-9?a.map(v=>v/l):[0,1,0]}
const cr=(a,b,c,d,t)=>.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t)

// One quad or triangle with per-vertex normals, colours and texture coordinates. The winding
// is chosen so the face is front-facing on the side its normals point to.
export function skin(face,pt,mat,P,N,C,UV){
 const W=P.map(p=>pt(...p))
 const g0=cross(sub(W[1],W[0]),sub(W[2],W[0])),avg=N.reduce((s,n)=>[s[0]+n[0],s[1]+n[1],s[2]+n[2]],[0,0,0])
 let o=[0,1,2,3].slice(0,P.length)
 if(dot(g0,avg)<0)o=P.length===4?[0,3,2,1]:[0,2,1]
 const w=o.map(i=>W[i]),n=o.map(i=>N[i]),c=o.map(i=>C[i]),uv=o.map(i=>UV[i])
 const g=face(mat,w[0],w[1],w[2],w[3]||null,c,1,1,n)
 const order=w.length===4?[0,1,2,0,2,3]:[0,1,2]
 const at=g.uv.length-order.length*2
 order.forEach((k,j)=>{g.uv[at+2*j]=uv[k][0];g.uv[at+2*j+1]=uv[k][1]})
 return g
}

// Key rings [z, centre y, half width, half height] smoothed into `steps` rings per span.
// Spans shorter than 1.2 m (door frames) stay straight so their edges stay where they were.
export function rings(keys,steps=4){
 const out=[]
 for(let j=0;j<keys.length-1;j++){
  const a=keys[max(0,j-1)],b=keys[j],c=keys[j+1],d=keys[min(keys.length-1,j+2)]
  const n=c[0]-b[0]<1.2?1:steps
  for(let k=0;k<n;k++){const t=k/n;out.push([b[0]+(c[0]-b[0])*t,...[1,2,3].map(i=>i===1?cr(a[i],b[i],c[i],d[i],t):max(0,cr(a[i],b[i],c[i],d[i],t)))])}
 }
 out.push(keys[keys.length-1].slice())
 return out
}
export function ringAt(R,z){
 if(z<=R[0][0])return R[0]
 for(let j=1;j<R.length;j++)if(z<=R[j][0]){const a=R[j-1],b=R[j],t=(z-a[0])/(b[0]-a[0]||1);return a.map((v,i)=>v+(b[i]-v)*t)}
 return R[R.length-1]
}
// Texture position of a hull point at length z, height y, on side s (+1 is +x).
export function hullUV(R,z,y,s){
 const r=ringAt(R,z),a=acos(max(-1,min(1,(y-r[1])/max(.01,r[3]))))
 return [(z-R[0][0])/(R[R.length-1][0]-R[0][0]),s>0?a/TAU:1-a/TAU]
}
// The same with the angle from the top given directly, for marks placed by angle.
export const angleUV=(R,z,a,s)=>[(z-R[0][0])/(R[R.length-1][0]-R[0][0]),s>0?a/TAU:1-a/TAU]

export function hull(face,pt,R,{N=64,mat='paint',col=[1,1,1],cut=()=>false,inset=0}={}){
 // An inset hull is the cabin lining: drawn a few centimetres inside and facing inwards.
 if(inset)R=R.map(r=>[r[0],r[1],max(0,r[2]-inset),max(0,r[3]-inset)])
 const flip=inset?-1:1
 const Z0=R[0][0],L=R[R.length-1][0]-Z0
 const D=R.map((r,j)=>{const p=R[max(0,j-1)],q=R[min(R.length-1,j+1)],dz=q[0]-p[0]||1;return [(q[1]-p[1])/dz,(q[2]-p[2])/dz,(q[3]-p[3])/dz]})
 const P=(j,i)=>{const r=R[j],a=i*TAU/N;return [r[2]*sin(a),r[1]+r[3]*cos(a),r[0]]}
 const nrm=(j,i)=>{
  const r=R[j],[dy,dw,dh]=D[j],a=i*TAU/N
  if(r[2]<.02&&r[3]<.02)return [0,0,(j?1:-1)*flip]
  return unit([flip*r[3]*sin(a),flip*r[2]*cos(a),-flip*(r[2]*cos(a)*(dy+dh*cos(a))+r[3]*sin(a)*dw*sin(a))])
 }
 const tone=typeof col==='function'?col:()=>col
 for(let j=1;j<R.length;j++)for(let i=0;i<N;i++){
  const zm=(R[j-1][0]+R[j][0])/2,am=(i+.5)*TAU/N
  if(cut(zm,am))continue
  const V=[[j-1,i],[j-1,i+1],[j,i+1],[j,i]]
  skin(face,pt,mat,V.map(([a,b])=>P(a,b)),V.map(([a,b])=>nrm(a,b)),V.map(([a,b])=>tone(R[a][0],b*TAU/N)),V.map(([a,b])=>[(R[a][0]-Z0)/L,b/N]))
 }
}

// Surface of revolution round an axis along +z through `o`. prof is [[dz, radius, colour]...];
// the normal of each ring follows the profile, so an inner wall traced forwards faces inwards.
export function lathe(face,pt,o,prof,{N=36,mat='paint'}={}){
 const nr=prof.map((p,j)=>{const a=prof[max(0,j-1)],b=prof[min(prof.length-1,j+1)];return unit([b[0]-a[0],-(b[1]-a[1])])})
 for(let j=1;j<prof.length;j++){
  if(abs(prof[j][0]-prof[j-1][0])<1e-6&&abs(prof[j][1]-prof[j-1][1])<1e-6)continue
  for(let i=0;i<N;i++){
   const V=[[j-1,i],[j-1,i+1],[j,i+1],[j,i]].filter(([a],k,all)=>prof[a][1]>1e-5||k===all.findIndex(([b])=>b===a))
   const pos=([a,b])=>{const t=b*TAU/N;return [o[0]+prof[a][1]*cos(t),o[1]+prof[a][1]*sin(t),o[2]+prof[a][0]]}
   const flat=prof[j][0]===prof[j-1][0]
   const n=([a,b])=>{const t=b*TAU/N,[ax,rd]=flat?[prof[j][1]<prof[j-1][1]?1:-1,0]:[nr[a][1],nr[a][0]];return unit([rd*cos(t),rd*sin(t),ax])}
   skin(face,pt,mat,V.map(pos),V.map(n),V.map(([a])=>prof[a][2]),V.map(([a,b])=>[b/N,a/prof.length]))
  }
 }
}

// Normalised airfoil thickness (NACA 00xx shape, peak 1 near 30 % chord).
const T=x=>10*(.2969*sqrt(x)-.126*x-.3516*x*x+.2843*x*x*x-.1036*x*x*x*x)
// Lifting surface through sections {o:[x,y,z] leading edge, c: chord along +z, t: thickness},
// thickened along `up` (unit vector). `low` scales the lower side (1 gives a symmetric fin).
// Colours come from col(chord fraction, upper?, section index).
export function foil(face,pt,S,{up=[0,1,0],low=.5,n=12,mat='paint',col=()=>[.8,.82,.84],cap=true}={}){
 const st=[...Array(n+1)].map((_,k)=>(1-cos(PI*k/n))/2)
 const loop=[...st.map(x=>[x,1]),...st.slice(1,-1).reverse().map(x=>[x,-1])]
 const point=(s,[x,u])=>{const h=u>0?T(x):-low*T(x);return [s.o[0]+up[0]*s.t*h,s.o[1]+up[1]*s.t*h,s.o[2]+s.c*x+up[2]*s.t*h]}
 const outline=s=>loop.map(p=>point(s,p))
 const normals=s=>{const P=outline(s);return P.map((p,k)=>{
  const a=P[(k-1+P.length)%P.length],b=P[(k+1)%P.length],dz=b[2]-a[2],du=dot(sub(b,a),up)
  return unit([up[0]*dz,up[1]*dz,-du+up[2]*dz])})}
 for(let j=0;j<S.length-1;j++){
  const A=outline(S[j]),B=outline(S[j+1]),NA=normals(S[j]),NB=normals(S[j+1])
  for(let k=0;k<loop.length;k++){
   const m=(k+1)%loop.length
   const c=(sec,i)=>col(loop[i][0],loop[i][1]>0,sec)
   skin(face,pt,mat,[A[k],A[m],B[m],B[k]],[NA[k],NA[m],NB[m],NB[k]],[c(j,k),c(j,m),c(j+1,m),c(j+1,k)],[[loop[k][0],j],[loop[m][0],j],[loop[m][0],j+1],[loop[k][0],j+1]])
  }
 }
 if(cap){
  const s=S[S.length-1],P=outline(s),mid=point(s,[.35,0]),d=unit(sub(s.o,S[S.length-2].o)),C=col(.5,true,S.length-1)
  for(let k=0;k<P.length;k++)skin(face,pt,mat,[P[k],P[(k+1)%P.length],mid],[d,d,d],[C,C,C],[[0,0],[1,0],[.5,1]])
 }
}

// Painted skins, drawn once into canvases when the textures load.
const noise=seed=>{let s=seed>>>0;return()=>{s=s+0x6d2b79f5>>>0;let t=Math.imul(s^s>>>15,1|s);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296}}
export const airlinerKeys=[[-36.42,5.42,.02,.02],[-36.3,5.4,.55,.5],[-35.95,5.39,1.05,.98],[-35,5.38,1.96,1.67],[-34,5.69,2.5,2.44],[-32,5.96,3.16,3.56],[-30,6.21,3.47,4],[-28.15,6.31,3.57,4.16],[-25.85,6.31,3.57,4.16],
 ...[-24,-20,-16,-12,-8,-4,0,4,8,12,16,20].map(z=>[z,6.31,3.57,4.16]),[24,6.5,3.34,3.89],[28,6.89,2.73,3.26],[31,7.38,1.96,2.27],[34,7.77,1.05,1.21],[36.35,7.95,.22,.28]]
// Flight deck panes: [front z, back z, bottom y and top y at the front, then at the back].
export const flightDeck=[[-35.4,-34.82,6.14,6.78,6.12,6.86],[-34.74,-34.14,6.1,6.86,6.1,6.84],[-34.06,-33.52,6.1,6.8,6.12,6.74],[-33.44,-33.02,6.16,6.68,6.2,6.62]]
// Point on a hull at length z and height y, on side s, pulled in by `inset`.
export function onHull(R,z,y,s,inset=0){const r=ringAt(R,z),w=max(0,r[2]-inset),h=max(.01,r[3]-inset),q=max(-1,min(1,(y-r[1])/h));return [s*w*sqrt(1-q*q),y,z]}
export const auroraKeys=[[-3.98,1.31,.3,.31],[-3.94,1.29,.41,.47],[-3.21,1.35,.59,.55],[-2.1,1.39,.67,.42],[-1.41,1.59,.77,.92],[.44,1.6,.8,.91],[1.33,1.42,.64,.68],[4.51,1.26,.14,.19],[4.96,1.22,.06,.11]]

function weather(c,W,H,rnd,{streaks=260,belly=.6,soot=0,age=0}){
 // Years outdoors: broad patches where the paint has dulled and chalked, and green-grey algae
 // in the damp underside and along the lower hull, before the finer streaks go on top.
 for(let i=0;i<age*70;i++){
  const x=rnd()*W,y=rnd()*H,rx=80+rnd()*420,ry=20+rnd()*120
  c.fillStyle=rnd()<.5?`rgba(120,112,96,${.03+rnd()*.06})`:`rgba(250,248,240,${.03+rnd()*.05})`
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill()
 }
 for(let i=0;i<age*90;i++){
  const v=.36+rnd()*.28,x=rnd()*W
  c.fillStyle=`rgba(86,98,66,${.03+rnd()*.07})`;c.beginPath();c.ellipse(x,v*H,15+rnd()*90,4+rnd()*26,0,0,TAU);c.fill()
 }
 // Rain streaks under every edge, a dusty belly and darker grime toward the lower sides.
 for(let i=0;i<streaks;i++){
  const x=rnd()*W,side=rnd()<.5,v=side?.12+rnd()*.16:.72+rnd()*.16,y=v*H,len=(.02+rnd()*.07)*H
  const g=c.createLinearGradient(0,y,0,side?y+len:y-len)
  g.addColorStop(0,`rgba(70,62,50,${(.05+rnd()*.07)*(1+age)})`);g.addColorStop(1,'rgba(70,62,50,0)')
  c.fillStyle=g;c.fillRect(x,side?y:y-len,1+rnd()*3*(1+age),len*(1+age*.6))
 }
 const g=c.createLinearGradient(0,0,0,H)
 g.addColorStop(0,'rgba(60,55,45,.05)');g.addColorStop(.32,'rgba(60,55,45,0)');g.addColorStop(.5,`rgba(55,48,38,${.18*belly})`);g.addColorStop(.68,'rgba(60,55,45,0)');g.addColorStop(1,'rgba(60,55,45,.05)')
 c.fillStyle=g;c.fillRect(0,0,W,H)
 for(let i=0;i<soot;i++){c.fillStyle=`rgba(40,35,30,${.03+rnd()*.05})`;c.beginPath();c.ellipse(rnd()*W,rnd()*H,10+rnd()*60,4+rnd()*20,0,0,TAU);c.fill()}
}
// Text that reads the right way on both sides: canvas x runs nose to tail, v runs round the
// hull, so the +x side is mirrored left to right and the -x side upside down.
function sideText(c,text,x,v,H,size,font,fill,s){
 c.save();c.translate(x,v*H);if(s>0)c.scale(-1,1);else c.scale(1,-1)
 c.fillStyle=fill;c.font=`${font} ${size}px Arial`;c.textAlign='center';c.textBaseline='middle';c.fillText(text,0,0);c.restore()
}
function poly(c,pts,W,H,fill,stroke){c.beginPath();pts.forEach(([u,v],i)=>i?c.lineTo(u*W,v*H):c.moveTo(u*W,v*H));c.closePath();if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.stroke()}}

export function airlinerLivery(canvas){
 const W=4096,H=1024,R=rings(airlinerKeys),rnd=noise(380)
 return canvas(W,H,c=>{
  const Z0=R[0][0],U=z=>(z-Z0)/(R[R.length-1][0]-Z0)*W
  c.fillStyle='#e9ebea';c.fillRect(0,0,W,H)
  // Grey belly with a soft edge, then panel seams round and along the hull.
  const g=c.createLinearGradient(0,0,0,H)
  for(const [v,a] of [[0,0],[.29,0],[.315,1],[.685,1],[.71,0],[1,0]])g.addColorStop(v,`rgba(150,156,160,${a})`)
  c.fillStyle=g;c.fillRect(0,0,W,H)
  c.fillStyle='rgba(40,44,46,.13)'
  for(let z=-33;z<35;z+=1.85)c.fillRect(U(z),0,1.5,H)
  for(const v of [.06,.19,.3,.5,.7,.81,.94])c.fillRect(0,v*H,W,1.5)
  // Navy cheatline with a gold pinstripe, sweeping up toward the tail.
  for(const s of [1,-1]){
   const band=(v0,v1,col)=>{
    const pts=[],top=[],bot=[]
    for(let z=-31;z<=33;z+=.5){const r=ringAt(R,z),lift=max(0,(z-18)/15)*.11;top.push([U(z)/W,s>0?v0-lift:1-v0+lift]);bot.push([U(z)/W,s>0?v1-lift:1-v1+lift])}
    poly(c,[...top,...bot.reverse()],W,H,col)
   }
   band(.257,.268,'#14365c');band(.27,.2735,'#c99a3c')
  }
  // Main and upper deck windows, doors outlined with their own small windows.
  const doors=[-25,-13.96,-2.92,8.12,19.16]
  for(const s of [1,-1])for(const [y,a0] of [[6.43,88.3],[8.85,52.4]]){
   const v=(s>0?a0:360-a0)/360
   for(let j=0;j<65;j++){
    const z=-25+j*.69
    if(j%16===0)continue
    const x=U(z),w=.238/72.7*W,h=.31*.0383*H
    const wg=c.createLinearGradient(0,v*H-h/2,0,v*H+h/2);wg.addColorStop(0,'#33454f');wg.addColorStop(1,'#0e161b')
    c.fillStyle='#b9bcbc';c.beginPath();c.roundRect(x-w/2-2,v*H-h/2-2,w+4,h+4,5);c.fill()
    c.fillStyle=wg;c.beginPath();c.roundRect(x-w/2,v*H-h/2,w,h,4);c.fill()
   }
   for(const z of doors){
    const x=U(z),w=1.04/72.7*W,h=2.05*.0383*H,y0=v*H-h*.42
    c.lineWidth=2;c.strokeStyle='rgba(60,64,66,.75)';c.beginPath();c.roundRect(x-w/2,y0,w,h,10);c.stroke()
    c.fillStyle='#16222a';c.beginPath();c.roundRect(x-6,y0+h*.12,12,15,4);c.fill()
    c.fillStyle='rgba(60,64,66,.6)';c.fillRect(x+w/2-14,y0+h*.55,9,3)
   }
  }
  // Flight deck windows, four panes a side, with dark frames.
  for(const s of [1,-1])for(const [z0,z1,b0,t0,b1,t1] of flightDeck){
   const q=(z,y)=>hullUV(R,z,y,s)
   poly(c,[q(z0,b0),q(z1,b1),q(z1-.08,t1),q(z0+.12,t0)],W,H,'#111a20','#454d51')
  }
  // Titles, a fictional emblem near the nose and the registration aft.
  for(const s of [1,-1]){
   sideText(c,'AFTERFALL',U(-9),s>0?.094:1-.094,H,96,'bold','#14365c',s)
   sideText(c,'AF-380',U(27.5),s>0?.2:1-.2,H,40,'bold','#2a2f33',s)
   sideText(c,'THE LAST FLIGHT',U(6),s>0?.122:1-.122,H,24,'bold','#5a6168',s)
  }
  weather(c,W,H,rnd,{streaks:1100,belly:1.5,soot:220,age:1})
  // Exhaust stain round the tail cone.
  const t=c.createLinearGradient(U(30),0,U(36.35),0);t.addColorStop(0,'rgba(40,36,30,0)');t.addColorStop(1,'rgba(40,36,30,.55)');c.fillStyle=t;c.fillRect(U(30),0,W-U(30),H)
 })
}

// Cabin lining of the airliner, on the same layout as its livery: u along the hull, v round it
// from the crown. Cream panels with seams between window pairs, a dado line under the windows,
// scuffed lower sidewalls, water stains from the window frames and dust years deep.
export function cabinLining(canvas){
 const W=4096,H=1024,R=rings(airlinerKeys),rnd=noise(77)
 return canvas(W,H,c=>{
  const Z0=R[0][0],U=z=>(z-Z0)/(R[R.length-1][0]-Z0)*W
  c.fillStyle='#e2dccd';c.fillRect(0,0,W,H)
  for(const [v0,v1,col] of [[.29,.47,'rgba(150,140,120,.22)'],[.53,.71,'rgba(150,140,120,.22)']]){c.fillStyle=col;c.fillRect(0,v0*H,W,(v1-v0)*H)}
  c.fillStyle='rgba(80,74,64,.35)'
  for(let z=-25+.345;z<23;z+=2.07)c.fillRect(U(z)-1,0,2,H)
  for(const v of [.19,.3,.7,.81,.1,.9])c.fillRect(0,v*H-1,W,2)
  for(let i=0;i<900;i++){
   const side=rnd()<.5,v=(side?.25:.75)+(rnd()-.5)*.02,x=rnd()*W,len=(.03+rnd()*.12)*H
   const g=c.createLinearGradient(0,v*H,0,v*H+(side?len:-len));g.addColorStop(0,`rgba(120,98,64,${.04+rnd()*.1})`);g.addColorStop(1,'rgba(120,98,64,0)')
   c.fillStyle=g;c.fillRect(x,side?v*H:v*H-len,1+rnd()*3,len)
  }
  for(let i=0;i<500;i++){c.fillStyle=rnd()<.7?`rgba(110,100,80,${.03+rnd()*.06})`:`rgba(70,80,60,${.04+rnd()*.06})`;c.beginPath();c.ellipse(rnd()*W,(rnd()<.5?.33+rnd()*.14:.53+rnd()*.14)*H,6+rnd()*40,3+rnd()*16,0,0,TAU);c.fill()}
  for(let i=0;i<160;i++){c.fillStyle=`rgba(60,56,50,${.05+rnd()*.08})`;c.fillRect(rnd()*W,(rnd()<.5?.4+rnd()*.06:.54+rnd()*.06)*H,4+rnd()*30,1+rnd()*3)}
 })
}

export function auroraLivery(canvas){
 const W=2048,H=512,R=rings(auroraKeys),rnd=noise(2)
 return canvas(W,H,c=>{
  const U=z=>(z+3.98)/8.94*W
  c.fillStyle='#e7e1d2';c.fillRect(0,0,W,H)
  // Blue and orange stripes along each side, sweeping up to the fin.
  for(const s of [1,-1]){
   const band=(a0,a1,col)=>{
    const top=[],bot=[]
    for(let z=-3.6;z<=4.9;z+=.1){const lift=max(0,(z-1)/3.9)*30;top.push(angleUV(R,z,(a0-lift)*PI/180,s));bot.push(angleUV(R,z,(a1-lift)*PI/180,s))}
    poly(c,[...top,...bot.reverse()],W,H,col)
   }
   band(100,114,'#2f6b80');band(116,121,'#d07a22')
  }
  c.fillStyle='rgba(40,44,46,.16)'
  for(let z=-3.2;z<4.8;z+=.62)c.fillRect(U(z),0,1.5,H)
  for(const v of [.08,.3,.5,.7,.92])c.fillRect(0,v*H,W,1.5)
  // Cabin side windows behind the windscreen.
  for(const s of [1,-1])for(const [z0,z1] of [[-1.34,-.62],[-.5,.3]]){
   const q=(z,a)=>angleUV(R,z,a*PI/180,s)
   poly(c,[q(z0,62),q(z1,64),q(z1-.06,88),q(z0+.05,86)],W,H,'#16242b','#5d5b55')
  }
  // Engine cowling louvres and an oil streak along the belly.
  c.fillStyle='rgba(30,30,30,.35)'
  for(const s of [1,-1])for(let k=0;k<5;k++){const [u,v]=angleUV(R,-3.4+k*.09,105*PI/180,s);c.fillRect(u*W,v*H-12,4,24)}
  const o=c.createLinearGradient(0,.42*H,0,.58*H);o.addColorStop(0,'rgba(50,40,25,0)');o.addColorStop(.5,'rgba(50,40,25,.45)');o.addColorStop(1,'rgba(50,40,25,0)')
  c.fillStyle=o;c.fillRect(U(-3.5),.42*H,U(1.5)-U(-3.5),.16*H)
  for(const s of [1,-1]){
   sideText(c,'S–2',U(2.3),s>0?.29:1-.29,H,58,'bold','#22343c',s)
   sideText(c,'АВРОРА',U(-2.75),s>0?.215:1-.215,H,34,'bold','#2f6b80',s)
  }
  weather(c,W,H,rnd,{streaks:300,belly:1.4,soot:90})
 })
}
