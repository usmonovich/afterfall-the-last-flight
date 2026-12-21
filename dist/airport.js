// Metres, Y up. The two hangars share structural bays and corrugated roof panels.
import {hull,rings,foil,lathe,skin,airlinerKeys,auroraKeys,flightDeck,onHull} from './craft.js'
export function airport({section,variant,pt,box,plain,beam,rod,face,collide,stone,prop,set,label,lights,color,rand,range,white,craft}){
 const {sin,cos,PI}=Math, paint=[1.28,1.33,1.35],steel=[.56,.72,.79],black=0x161d20,amber=0xc09549
 const mul=(a,f)=>a.map(v=>v*f)
 const tube=(a,b,r=.085,mat='rust')=>beam(a,b,r,white,mat,5)
 const plane=(mat,x,z,w,d,y,tint=white,scale=4)=>face(mat,pt(x-w/2,y,z+d/2),pt(x+w/2,y,z+d/2),pt(x+w/2,y,z-d/2),pt(x-w/2,y,z-d/2),tint,w/scale,d/scale,[0,1,0])
 const plate=(x,y,z,w,h,d,c=steel,block=false)=>box(x,y,z,w,h,d,c,'tin',block)
 const stripe=(x,z,w,d,c=amber)=>plane('white',x,z,w,d,.065,c)
 // A padded block with rounded edges and smooth normals (seat cushions, backs, armrests).
 // tilt leans it back about its bottom edge; the fabric runs on across the quads without seams.
 function cushion(x,y,z,w,h,d,col,R=.05,tilt=0,mat='cloth',sides=[1,1,1,1,1,1]){
  const H=[w/2,h/2,d/2],o=pt(0,0,0),ct=cos(tilt),st=sin(tilt)
  const place=([a,b,c])=>{const yy=b+h/2,Y=yy*ct-c*st,Z=yy*st+c*ct;return pt(x+a,y-h/2+Y,z+Z)}
  const turn=([a,b,c])=>{const Y=b*ct-c*st,Z=b*st+c*ct,q=pt(a,Y,Z);return [q[0]-o[0],q[1]-o[1],q[2]-o[2]]}
  const stops=k=>{const e=H[k],r=Math.min(R,e*.9);return [-e,-(e-r),e-r,e]}
  const surf=c=>{
   const inner=c.map((v,k)=>Math.max(-(H[k]-R),Math.min(H[k]-R,v))),dv=c.map((v,k)=>v-inner[k]),l=Math.hypot(...dv)||1
   const n=dv.map(v=>v/l);return [inner.map((v,k)=>v+n[k]*R),n]
  }
  // Each face: the fixed axis, its sign, and the two axes that run across it.
  const faces=[[2,1,0,1],[2,-1,1,0],[0,1,1,2],[0,-1,2,1],[1,1,2,0],[1,-1,0,2]]
  faces.forEach(([k,sg,i,j],f)=>{
   if(!sides[f])return
   const A=stops(i),B=stops(j)
   for(let a=0;a<3;a++)for(let b=0;b<3;b++){
    const corner=(da,db)=>{const c=[0,0,0];c[k]=sg*H[k];c[i]=A[a+da];c[j]=B[b+db];return surf(c)}
    const P=[corner(0,0),corner(1,0),corner(1,1),corner(0,1)]
    face(mat,place(P[0][0]),place(P[1][0]),place(P[2][0]),place(P[3][0]),col,(A[a+1]-A[a])*3.5,(B[b+1]-B[b])*3.5,P.map(p=>turn(p[1])),false,(A[a]+H[i])*3.5,(B[b]+H[j])*3.5)
   }
  })
 }
 function signage(n,x,y,z,w,h){face(n,pt(x+w/2,y-h/2,z),pt(x-w/2,y-h/2,z),pt(x-w/2,y+h/2,z),pt(x+w/2,y+h/2,z))}
 function hangar(x,z,W,D,H,opening,n){
  set(x,z)
  // Walls in a lighter weathered grey-green than bare steel, as old painted cladding looks inside.
  const wall=[.82,.88,.86],half=W/2,len=D/2,h=H*.79,k=H/40,bays=H>20?16:6,r=H>20?.24:.11,panels=H>20?12:4
  plane('slab',0,-7,W+5,D+25,.04,[.88,.91,.93],6)
  for(let i=0;i<bays;i++){
   const b=-len+i*D/bays,d=D/bays
   for(const s of [-1,1]){
    box(s*half,h/2,b+d/2,.35,h,d,wall,'clad',true)
    box(s*(half-.42),h*.5,b,.58,h,.55,white,'rust')
    tube([s*(half-.66),.2,b],[s*(half-.66),h,b+d],r*.54)
    for(let j=0;j<panels/2;j++){
     const p=(j,t,dy=0)=>[s*j*W/panels,H-(H-h)*j/(panels*.5)+dy,b+t*d]
     if(rand()>.055)face('roof',pt(...p(j,0)),pt(...p(j+1,0)),pt(...p(j+1,1)),pt(...p(j,1)),[1.09,1.03,.9],3,3)
     tube(p(j,0),p(j+1,0),r)
     tube(p(j,0,-k*3),p(j+1,0,-k*3),r)
     tube(p(j,0),p(j+1,0,-k*3),r*.48)
     tube(p(j,0,-k*3),p(j+1,0),r*.48)
     tube(p(j,0),p(j,1),r*.44)
    }
    if(i%2===0){
     const a=s*half*.46
     tube([a,H*.9,b],[a,h*.87,b],r*.15)
     beam([a,h*.87,b],[a,h*.87-.55*k,b],.14,0x455257,'white',10,.69*k)
     plain(a,h*.87-.55*k,b,1.22*k,.12,.76*k,0xc1b691)
    }
   }
  }
  for(const s of [-1,1]){
   for(let j=0;j<panels;j++){
    let a=W/panels,X=-half+a*(j+.5),y=H-(H-h)*Math.abs(X)/half
    box(X,(y+h)/2,s*len,a,y-h+.4,.42,wall,'clad')
   }
   box(s*(W+opening)/4,h/2,-len,(W-opening)/2,h,.65,[.78,.8,.76],'clad',true)
   const edge=s*opening*.5
   box(edge,h/2,-len-.33,.58,h,.58,white,'rust',true)
   for(let j=0;j<9;j++)plain(edge,.69+j*.79,-len-.65,.55,.36,.06,j%2?black:amber)
   stripe(s*opening*.49,-2,.16,D+21)
   for(let j=0;j<8;j++)box(s*(half-(j+.5)*(W-opening)/32),h/2,-len-.41,.14,h,.14,white,'rust')
  }
  box(0,h/2,len,W,h,.42,wall,'clad',true)
  box(0,h-1,-len,W,2,.91,white,'rust',true)
  signage(n,0,h-.93,-len-.51,H*.31,H*.069)
  for(let j=0;j<(W>60?70:11);j++){
   const X=range(half*.7,half*.91)*(j%2?1:-1),Z=range(-len+1,len-1)
   box(X,.64,Z,1.6,1.2,1.74,white,j%3?'wood':'rust',true)
   for(let u of [-.53,.53])plate(X+u,.64,Z,.06,1.24,1.78)
  }
  for(let i=0;i<(W>60?170:24);i++){
   let X=range(-half,half),Z=range(-len-12,len)
   let w=range(.1,.63)
   if(Math.abs(X)<5)continue
   stone(X,.04,Z,w,w*.26,w*.8,[.69,.65,.54],'slab')
   if(i%7===0)plane('rust',X,Z,range(1,3),range(.5,1.3),.052,[.32,.36,.42])
  }
  set()
 }
 plane('asphalt',0,58,5.8,76,.022);plane('asphalt',100,64,202,6.5,.029)
 for(let i=0;i<12;i++)stripe(0,24+i*6,.1,2.6,0xaaa898)
 for(let i=0;i<31;i++)stripe(6+i*6,64,2.8,.1,0xaaa898)
 for(let z=35;z<94;z+=16){tube([-4,0,z],[-4,7,z],.14);collide(-4,3.5,z,.31,7,.31);rod([-4,7,z],[-2.24,7.5,z],.07,black);plate(-2.14,7.5,z,.93,.15,.36)}
 hangar(8,176,140,160,40,64,'A  /  01')
 hangar(158,90,28,24,10.5,17,'B  /  02')
 // Abandoned strip, chevrons, centreline and crumbling edges.
 plane('asphalt',201,161,34,316,.042,[.81,.84,.83],6)
 for(let s of [-1,1]){
  for(let j=0;j<33;j++){
   const z=6+j*9.6
   stripe(201+s*15,z,.18,9.34,0xc8bfa5)
   plain(201+s*16.5,.22,z,.16,.39,.16,amber)
   for(let i=0;i<4;i++){
    let x=201+s*range(10,18)
    stone(x,.05,z+range(-2,3),.8,range(.1,.34),.52,white,'rock')
   }
  }
  for(let j=0;j<6;j++)for(let k=0;k<5;k++){const v=sin(j*12.9+k*7.3+s*3.1),w=sin(j*4.1+k*9.7+s);stripe(201+s*(2.2+j*2.2),7.7+k*2.8+v*.25,1.26*(.9+.1*w),2.05+.65*v,color(0x8f8c83,.9+.14*w))}
 }
 for(let j=0;j<24;j++){stripe(201,30+j*12,.39,6,0xd1ccbb)
  let x=range(188,214),z=range(27,312)
  for(let a=0;a<9;a++){let b=x+range(-.3,.9),d=z+range(-.7,.3);rod([x,.053,z],[b,.053,d],.043,0x242520);x=b;z=d}
 }
 // Painted aiming point, return threshold and rubber traces. No random
 // draws here, so IDs of the existing mission props do not move.
 for(const s of [-1,1]){
  for(let j=0;j<6;j++)stripe(201+s*(2.2+j*2.2),307,1.22,12,0xaba793)
  for(const z of [65,257])stripe(201+s*6.4,z,2.4,13,0xd5d1be)
  for(let j=0;j<13;j++){
   const x=201+s*(1.23+.88*sin(j*37)),d=11+9*cos(j*.41)
   plane('white',x,62+22*cos(j*7),.039+.05*cos(j*2.1)**2,d,.059,0x373435)
  }
 }
 // Yellow taxi line, including the arc onto the southbound centre line.
 plane('white',158,76,.15,10,.076,0xd5a837)
 plane('white',179.5,64,29,.15,.077,0xd5a837)
 for(let i=0;i<14;i++){
  const bend=(x,s,a,r)=>[x+s*r*cos(a),.078,71-r*sin(a)]
  for(const [x,s] of [[165,-1],[194,1]]){
   const a=i*PI/28,b=(i+1)*PI/28
   face('white',bend(x,s,a,6.91),bend(x,s,a,7.09),bend(x,s,b,7.09),bend(x,s,b,6.91),0xd5a837,1,1,[0,1,0])
  }
 }
 // Hangar office, movable cart, guide and fuel drums.
 for(let i of [-1,1]){
  plate(-30+i*5.5,1.9,107,.15,3.75,8,steel,true)
  plate(-30+i*3.1,1.9,103,4.75,3.75,.15,steel,true)
 }
 plate(-30,1.9,111,11,3.75,.15,steel,true)
 plate(-30,3.81,107,11,.14,8,steel,true);signage('ВЫХОД',-30,3,102.88,2,.58)
 for(const [x,z,name] of [[-30,108.32,'Полевое руководство'],[165,85,'Формуляр «Аврора»']]){
  box(x,.87,z,3,.13,1.25,white,'wood',true);prop(name,x,.97,z,'book')
  for(let i of [-1,1])plate(x+i*1.25,.49,z,.17,.92,1.2,steel,true)
  for(let i=0;i<3;i++){beam([x+2.5,.04,z+i],[x+2.5,1.16,z+i],.44,white,'rust',14);collide(x+2.5,.6,z+i,.87,1.15,.87)}
 }
 // Hangar B workshop (episode 13): clutter on the floor until it is cleared, then tools on the wall.
 // Episode 17: the pilot's handbook lies open on the same bench as the form.
 prop('Учебник пилота',166.05,.97,85.25,'manual')
 prop('Хлам в мастерской',164.5,.02,81.6,'clutter');prop('Инструменты на стене',171.55,1.55,84.5,'toolboard')
 // Episode 19: the chart of the air corridor east, pinned to the same wall.
 prop('Карта коридора',171.55,1.65,88.2,'chart')
 function wheel(x,y,z,r,w){
  beam([x-w/2,y,z],[x+w/2,y,z],r,0x141517,'white',18)
  beam([x-w*.53,y,z],[x+w*.53,y,z],r*.58,paint,'tin',12)
  beam([x-w*.56,y,z],[x+w*.56,y,z],r*.27,0x424043,'white',9)
 }
 function airliner(){
  set(8,176)
  // Openings in the skin: the forward passenger door on the left, the aft cargo door on the right.
  const hatch=(z,a)=>z>-28.15&&z<-25.85&&a>252*PI/180&&a<297*PI/180||z>12&&z<15&&a>110*PI/180&&a<145*PI/180
  const sky=[.8,.81,.8],flap=[.66,.67,.67],edge=[.76,.76,.76],under=[.68,.69,.68],navy=[.13,.21,.31]
  // Smooth painted hull: the livery carries the windows, doors, cheatline and titles.
  hull(face,pt,rings(airlinerKeys,4),{N:72,mat:'livery',cut:hatch})
  hull(face,pt,rings(airlinerKeys,4),{N:72,mat:'cabin',col:[.86,.85,.82],inset:.05,cut:hatch})
  // Glass seen from the flight deck, just inside the lining.
  const AR=rings(airlinerKeys,4)
  for(const s of [-1,1])for(const [z0,z1,b0,t0,b1,t1] of flightDeck){
   const q=(z,y)=>pt(...onHull(AR,z,y,s,.07))
   face('white',q(z0,b0),q(z1,b1),q(z1-.08,t1),q(z0+.12,t0),[.42,.52,.58])
  }
  const wingCol=(x,up)=>up?(x<.05?edge:x>.8?flap:sky):under
  foil(face,pt,[{o:[0,8.7,16.3],c:16.9,t:.9},{o:[0,24.1,29],c:5.9,t:.26}],{up:[1,0,0],low:1,col:x=>x>.7?mul(navy,1.25):navy})
  for(let s of [-1,1]){
   for(let k=0;k<2;k++)for(let j=0;j<65;j++){
    if(j%16===0||j%4)continue
    // Faint rust runs under some window frames, a shade darker than the paint, not orange bars.
    box(s*(k?2.91:3.58)-s*.065,(k?8.85:6.43)-.6,-25+j*.69,.04,.75,.08,[.6,.52,.44],'rust')
   }
   const sec=(x,y,z,c,t)=>({o:[s*x,y,z],c,t})
   foil(face,pt,[sec(2.72,4,-10,19,1.35),sec(13.5,4.65,-5,12.4,.98),sec(26,5.98,3.56,7,.57),sec(39.9,8.46,13.8,2.25,.15)],{col:wingCol})
   foil(face,pt,[sec(1.26,8,24.3,9.56,.7),sec(15.2,10,33.07,2.16,.15)],{col:wingCol})
   // Wing-tip fence above and below the tip.
   foil(face,pt,[{o:[s*39.95,7.6,13.95],c:2.1,t:.07},{o:[s*39.95,10.1,15.05],c:1.1,t:.05}],{up:[1,0,0],low:1,col:x=>x<.05?edge:sky})
   for(const [x,y,z,wy,wz] of [[13.74,2.74,-7.26,4.6,-5],[25.86,3.96,.74,5.93,3.56]]){
    const X=x*s,cowl=[.92,.93,.94],lip=[.8,.82,.84],dark=[.1,.11,.12],core=[.46,.47,.48],hot=[.27,.24,.21],spin=[.62,.64,.66]
    lathe(face,pt,[X,y,z],[[.7,1.28,dark],[.3,1.33,dark],[.04,1.4,dark],[-.04,1.48,lip],[.03,1.56,lip],[.22,1.6,cowl],[.9,1.62,cowl],[2.4,1.61,cowl],[3.9,1.52,cowl],[5,1.36,cowl],[5.7,1.2,cowl],[5.7,.98,dark],[6,.95,core],[6.9,.8,core],[7.4,.64,core],[7.4,.42,hot],[7.95,.18,hot],[8.15,0,hot]],{N:40})
    lathe(face,pt,[X,y,z],[[.7,.45,dark],[.7,1.28,dark]],{N:40})
    lathe(face,pt,[X,y,z],[[.1,0,spin],[.28,.25,spin],[.5,.4,spin],[.7,.45,spin]],{N:24})
    for(let j=0;j<24;j++){
     const p=(a,r)=>pt(X+r*cos(a*PI/12),y+r*sin(a*PI/12),z+.66-r*.03)
     face('white',p(j,.45),p(j+.45,.45),p(j+1.9,1.27),p(j+1.2,1.27),0x3a4246)
    }
    foil(face,pt,[{o:[X,y+1.35,z+1],c:5.6,t:.3},{o:[X,wy-y>1.9?wy:y+1.9,wz+.15],c:5,t:.34}],{up:[1,0,0],low:1,col:x=>x<.05?edge:sky})
    collide(X,y,z+2.82,3.28,3.51,6.4)
   }
   for(let [x,z,n] of [[2.27,4,3],[5.74,1.15,2]]){
    rod([s*x,.71,z],[s*x,4.76,z-1.09],.219,0x9ca9ac)
    plate(s*x,.72,z,.39,.29,n*1.36)
    for(let j=0;j<n;j++)for(let i of [-1,1])wheel(s*x+i*.39,.715,z+(j-(n-1)/2)*1.39,.69,.51)
    collide(s*x,1.95,z,1.37,3.85,n*1.39)
   }
   wheel(.36*s,.64,-24.75,.6,.45)
   for(let [a,b] of [[-31.7,-28.15],[-25.85,22]])collide(s*3.29,7.49,(a+b)/2,.39,4.97,b-a)
   // Overhead bins in cream plastic with a seam between the doors, and the ceiling lining.
   box(s*2.37,7.36,0,1.28,.43,42,[.88,.87,.83],'white')
   box(s*2.09,9.67,0,1.02,.37,42,[.88,.87,.83],'white')
   for(let j=0;j<28;j++){plain(s*1.728,7.36,-20.77+j*1.54,.012,.4,.012,0x8e8d88);plain(s*1.578,9.67,-20.77+j*1.54,.012,.34,.012,0x8e8d88)}
   for(let j=0;j<28;j++)plain(s*1.47,7.57,-20+j*1.54,.11,.06,1.36,0xe0dec6)
  }
  collide(3.29,7.42,-27,.42,4.88,2.3)
  rod([0,.64,-24.75],[0,2.94,-25.04],.19,0xc3ced2);collide(0,1.36,-24.75,1.27,2.62,1.4)
  collide(0,3.68,-12.5,6.4,3.19,41);collide(0,3.68,22.65,6.4,3.19,7.3);cargoHold();plate(0,5.19,-4.76,5.8,.17,54.92,steel)
  plane('blanket',0,-4.26,6.58,56.61,5.282,[.35,.39,.42],2)
  plate(0,7.82,2.89,5.95,.16,44.22,[.69,.67,.62],true);plain(0,7.735,2.89,5.9,.012,44.2,[.84,.83,.79])
  // Lower-deck ceiling: panels with seams every 1.54 m, a dark light strip down each side of the
  // centre, air outlets, and water stains and dust where the roof has leaked for years.
  for(let j=0;j<=28;j++)plain(0,7.727,-19.2+j*1.54,5.9,.006,.03,0x86837a)
  for(let j=0;j<28;j++){
   const z=-18.43+j*1.54,h=Math.abs(Math.sin(j*12.9898)*43758.5453)%1
   for(const s of [-1,1]){plain(s*.95,7.725,z,.14,.008,1.3,0xc9c6ba);plain(s*.95,7.722,z,.1,.004,1.24,0x9a978d)}
   if(j%2===0)for(const s of [-1,1])plain(s*2.05,7.725,z,.22,.008,.12,0x55554f)
   if(h<.45)plain((h-.22)*8,7.726,z+(h-.2)*2,.6+h*1.4,.004,.4+h,h<.2?0xa79e86:0xb3ad9a)
  }
  for(let s of [-1,1])plate(s*1.94,7.82,-24,2.01,.16,9.85,paint,true)
  for(let j=0;j<15;j++)plate(0,5.28+.1746*(j+.5),-23.925+j*.3333,1.64,.175,.335,steel,2)
  for(let j=0;j<30;j++){
   const x=-14.47+j*.331
   plate(x,.174*(j+1)-.05,-27, .334,.18,2,steel,2)
   plain(x-.141,.174*(j+1)+.044,-27,.048,.012,1.98,amber)
   if(j%3===0)for(let s of [-1,1])tube([x,.04,-27+s],[x,1.11+.174*j,-27+s],.039)
  }
  plate(-3.69,5.19,-27,1.97,.18,2,steel,2)
  for(let s of [-1,1]){
   tube([-14.59,1.05,-27+s],[-4.65,6.29,-27+s],.055)
   tube([-4.65,6.29,-27+s],[-3.47,6.29,-27+s],.055)
   for(let i=0;i<10;i++)collide(-14+i,.72+i*.525,-27+s,.98,2,.07)
   for(const x of [-4.94,-10.3])wheel(x,.38,-27+s,.361,.17)
   plain(s*.92,5.72,-31,.72,.82,.63,0x394548,true)
  }
  plate(0,5.8,-32.2,3.98,.98,.61,steel,true)
  label('panel',0,6.22,-31.85,3.63,1.04);prop('Бортовой журнал',.14,6.324,-31.9,'book')
  prop('Записка пассажира',.35,5.285,22.1,'note')
  collide(0,7.2,-32.58,6.4,4,.29);collide(0,7.38,23.76,6.6,5,.48)
  for(let k=0;k<2;k++){
   let y=k?7.9:5.29
   section(k+1)
   const seats=k?[-1.92,-1.42,-.27,.27,1.42,1.92]:[-2.76,-2.22,-1.68,-.55,0,.55,1.68,2.22,2.76]
   for(let j=0;j<36;j++){
    let z=-16+j*1.04
    if(j===13||j===26||k&&j>29)continue
    for(let x of seats){
     // Economy seat: padded cushion and back in woven fabric, a linen headrest cover, plastic
     // armrests, and a steel frame with two legs to the seat track.
     const col=j%7===0?[.56,.33,.31]:[.4,.46,.54],shell=0x4a4d50
     cushion(x,y+.47,z-.02,.46,.13,.5,col,.05,0,'cloth',[0,1,1,1,1,0])
     cushion(x,y+.56,z+.22,.45,.72,.11,col,.045,.16,'cloth',[1,1,1,1,1,0])
     cushion(x,y+1.06,z+.34,.4,.2,.13,j%6?[.92,.9,.85]:[.7,.72,.75],.04,.16,'cloth',[1,1,1,1,1,0])
     plain(x,y+.38,z,.44,.05,.46,shell)
     cushion(x,y+.5,z+.29,.45,.62,.03,[.62,.62,.6],.012,.16,'white',[1,0,1,1,1,0])
     cushion(x+.235,y+.66,z-.04,.05,.05,.44,0x3b3936,.022,0,'white',[1,1,1,1,1,0])
     for(const k of [-.17,.17]){plain(x+k,y+.19,z-.16,.035,.38,.035,0x8e9193);plain(x+k,y+.19,z+.18,.035,.38,.035,0x8e9193)}
     if(j%2===1)plain(x,y+.8,z+.33,.37,.27,.02,0x6f7470)
    }
   }
   section(0)
   // The upper deck ends at a bulkhead in front of the fin root.
   const zc=k?-.95:2.19,dz=k?30.9:37.23
   for(let s of [-1,1])collide(s*(k?1.67:2.22),y+.57,zc,k?.98:1.56,1.15,dz)
   collide(0,y+.58,zc,k?.99:1.56,1.16,dz)
  }
  // Rear galley and lavatories behind the last row, on both decks.
  for(let k=0;k<2;k++){
   const y=k?7.9:5.29,W=k?2:2.6,n=k?3:4,steelC=0x9aa0a2,Z=k?-7.37:0
   section(k+1)
   plain(0,y+.5,Z+23.15,W,1,.7,0xb6b9b8,true)
   plain(0,y+1.02,Z+23.1,W+.04,.04,.78,0xd4d0c5)
   for(let i=0;i<n;i++){
    const x=-W/2+W/n*(i+.5)
    plain(x,y+.47,Z+22.79,W/n-.05,.86,.02,steelC)
    plain(x,y+.84,Z+22.775,W/n*.6,.03,.03,0x3a3f42)
    plain(x,y+.2,Z+22.775,.05,.12,.03,0xb58a3c)
   }
   plain(0,y+1.78,Z+23.3,W,.5,.4,0xc6c4bd)
   for(let i=1;i<n;i++)plain(-W/2+W/n*i,y+1.78,Z+23.095,.012,.46,.01,0x6f7173)
   plain(-W/4,y+1.17,Z+23.3,.26,.28,.3,0x2f3335)
   plain(W/4,y+1.12,Z+23.25,.18,.16,.2,0x7b5b3a)
   for(const s of [-1,1]){
    const x=s*(k?1.65:2.35),w=k?.65:.95,h=k?1.75:2.1,d=k?1:1.3,zl=Z+23.5-d/2
    plain(x,y+h/2,zl,w,h,d,0xd9d6cc,true)
    plain(x-s*(w/2+.01),y+h*.47,zl,.02,h*.86,.62,0xbdb8ab)
    plain(x-s*(w/2+.02),y+h*.47,zl-.25,.02,.05,.08,0x4b4f52)
    plain(x-s*(w/2+.02),y+h*.78,zl,.02,.07,.16,0x6a8f6a)
   }
   if(k){
    // Bulkhead across the upper deck, following the inside of the hull.
    const zb=16.13,q=(y,s)=>pt(...onHull(AR,zb,y,s,.07))
    for(let i=0;i<13;i++){
     const a=7.82+i*.2,b=a+.2
     face('white',q(a,-1),q(a,1),q(b,1),q(b,-1),[.8,.78,.72])
     face('white',q(a,1),q(a,-1),q(b,-1),q(b,1),[.8,.78,.72])
    }
    collide(0,9.1,zb+.15,6,2.6,.3)
   }
   if(!k){
    plain(-.6,y+.5,22.15,.3,1,.8,steelC,true)
    plain(-.6,y+.84,21.74,.2,.03,.03,0x3a3f42)
    for(const [x,z] of [[.9,21.5],[-.15,22.55],[1.25,22.3]])plain(x,y+.03,z,.07,.06,.07,0xe8e4d8)
   }
  }
  section(0)
  for(let s of [-1,1]){
   section(1)
   for(let j=0;j<28;j++){
    let z=-19+j*1.47
    plate(s*1.87,7.39,z,.11,.4,1.42,[1.64,1.58,1.41])
    plain(s*1.8,7.38,z,.03,.07,.3,0x424849)
    plain(s*3.29,6.38,z,.037,.53,.35,0x343942)
    plain(s*3.25,6.38,z,.05,.39,.26,0xb5d0d9)
   }
   for(let j=0;j<14;j++)tube([s*1.6,5.32,-16+j*2.5],[s*1.6,5.45,-15+j*2.5],.019,'tin')
  }
  // Aft cargo hold under the lower deck, behind the wing. The door on the right is open and a
  // belt loader stands against it.
  function cargoHold(){
   const F=3,q=(z,y,s)=>pt(...onHull(AR,z,y,s,.07))
   collide(.1,2.5,13.5,4.5,1,11,true)
   collide(-2.35,4.1,13.5,.5,2.2,11)
   for(const [z,d] of [[10,4],[17,4]])collide(2.35,4.1,z,.5,2.2,d)
   plain(0,F-.03,13.5,4.1,.06,10.9,0x5d6163)
   for(const x of [-1.5,-.5,.5,1.5])plain(x,F+.01,13.5,.06,.02,10.8,0x7d8184)
   for(let j=0;j<10;j++)plain(0,F+.012,8.6+j*1.1,4,.012,.05,0x4a4d50)
   for(const zb of [8.02,18.98])for(let i=0;i<11;i++){
    const a=F-.05+i*.2,b=a+.2
    face('white',q(zb,a,-1),q(zb,a,1),q(zb,b,1),q(zb,b,-1),[.5,.52,.53])
    face('white',q(zb,a,1),q(zb,a,-1),q(zb,b,-1),q(zb,b,1),[.5,.52,.53])
   }
   for(const z of [9,12,15,18])plain(0,5.05,z,3.4,.04,.08,0x3e4245)
   plain(0,5.06,13.5,.1,.02,10.4,0xe6e1d0)
   // Containers: ribbed aluminium, closed ones strapped, one open with luggage spilling out.
   const alu=0xb7bcbf
   for(const [x,z] of [[-1,9],[-1,10.65],[-1,17.85],[1,9],[1,17.85]]){
    box(x,F+.8,z,1.5,1.6,1.5,alu,'tin',true)
    for(const y of [.35,.8,1.25])for(const s of [-1,1])plain(x,F+y,z+s*.76,1.42,.035,.012,0x34383a)
    plain(x,F+1.45,z-.765,.5,.14,.01,0xd8c36a)
   }
   const ox=-1,oz=16.2
   box(ox,F+.8,oz+.73,1.5,1.6,.04,alu,'tin',true)
   for(const s of [-1,1])box(ox+s*.73,F+.8,oz,.04,1.6,1.5,alu,'tin',true)
   box(ox,F+1.58,oz,1.5,.04,1.5,alu,'tin',true)
   plain(ox+.4,F+.03,oz-.9,.06,.03,.8,0x2d2f30)
   for(const [x,y,z,w,h,d,c] of [[-1.3,.22,16.4,.5,.44,.7,0x2b3f5c],[-.75,.2,16.5,.45,.4,.66,0x5a2e2a],[-1.2,.62,16.5,.48,.36,.62,0x3c3e40],[-.8,.15,15.1,.62,.3,.45,0x7a5c34],[-.2,.13,14.7,.55,.26,.4,0x2e4a3c],[-1.25,.12,14.9,.42,.24,.6,0x6b6f72]]){
    // Soft bags in woven fabric, each with a dark carry handle on top.
    box(x,F+y,z,w,h,d,c,'cloth')
    plain(x,F+y+h/2+.02,z,.16,.03,.05,0x1e1f20)
   }
   prop('Технический журнал',1.05,F+1.64,9.5,'logbook')
   // Open door, hinged along its top edge and swung up and out.
   const top=onHull(AR,12,4.89,1),out=[3.35+2.24,4.89+.81],paint=[.86,.88,.9]
   for(const t of [0,.08]){
    const A=[top[0],top[1]-t,12],B=[out[0],out[1]-t,12],C=[out[0],out[1]-t,15],D=[top[0],top[1]-t,15]
    face('white',pt(...A),pt(...B),pt(...C),pt(...D),t?[.62,.63,.62]:paint)
    face('white',pt(...D),pt(...C),pt(...B),pt(...A),t?[.62,.63,.62]:paint)
   }
   for(const z of [12.25,14.75])rod([2.9,4.4,z],[4.6,5.3,z],.035,0x8c9398)
   plain(2.3,F-.02,13.5,.5,.05,3,0x6c7073)
   // Belt loader: a yellow chassis under a rubber belt with cleats; the steps are its walkable slope.
   const bx=[8.9,.36],tx=[2.3,F-.02],slope=(tx[1]-bx[1])/(tx[0]-bx[0])
   for(let i=0;i<17;i++)collide(8.6-i*.38,(i+1)*F/34,13.5,.38,(i+1)*F/17,1,true)
   for(const s of [1,-1])face('white',pt(bx[0],bx[1],13+(s<0)),pt(tx[0],tx[1],13+(s<0)),pt(tx[0],tx[1],13+(s>0)),pt(bx[0],bx[1],13+(s>0)),0x2a2b2c)
   for(let j=1;j<18;j++){const x=bx[0]+(tx[0]-bx[0])*j/18;plain(x,bx[1]+slope*(x-bx[0])+.02,13.5,.04,.03,.96,0x1a1a1a)}
   for(const z of [12.94,14.06]){
    beam([bx[0],bx[1]+.12,z],[tx[0]+.05,tx[1]+.12,z],.06,0xc9a227,'rust',6)
    rod([bx[0]-.3,bx[1]+.75,z],[tx[0]+.3,tx[1]+.6,z],.025,0xb9952a)
    for(const f of [.25,.5,.75]){const x=bx[0]+(tx[0]-bx[0])*f,y=bx[1]+slope*(x-bx[0]);rod([x,y+.1,z],[x,y+.68,z],.022,0xb9952a)}
   }
   box(5.8,.55,13.5,3.6,.5,1.5,0xc9a227,'rust')
   box(5.2,1.05,13.5,.4,.9,.4,0x7d6a2a,'rust')
   for(const x of [4.6,7])for(const z of [12.62,14.38])beam([x,.3,z-.12],[x,.3,z+.12],.3,0x1c1c1c,'white',12)
   box(7.4,.95,14.55,.5,.3,.5,0x2f3133,'blanket')
  }
  section(0)
  set()
 }
 airliner()
 // Fictional high-wing aircraft. Damaged tip, open side, stripped instruments. Built as one
 // movable craft (with its propeller as a second item) so she can taxi and fly.
 craft('Аврора',158,90,[0,1.31,-4.12],()=>{
 set(158,90)
 const blue=[.36,.59,.66],cream=[.9,.87,.8],creamDark=[.74,.71,.65],belly=[.72,.72,.7]
 const glazing=(z,a)=>z>-1.41&&z<.44&&((a>195*PI/180&&a<345*PI/180)||(a>25*PI/180&&a<91*PI/180))||z> -2.25&&z<=-1.41&&cos(a)>0
 hull(face,pt,rings(auroraKeys,5),{N:48,mat:'livery2',cut:glazing})
 hull(face,pt,rings(auroraKeys,5),{N:48,mat:'white',col:[.5,.48,.44],inset:.025,cut:glazing})
 const lit=(x,up)=>up?(x>.76?creamDark:cream):belly
 for(let s of [-1,1]){
  const sec=(x,y,z,c,t)=>({o:[s*x,y,z],c,t})
  // The right wing broke off past the second rib: its tip stays open until the new one is fitted.
  foil(face,pt,[sec(0,2.52,-1.5,1.95,.15),sec(4.19,2.57,-1.31,1.68,.12),sec(s===1?5.04:5.87,2.63,s===1?-1.178:-1.05,s===1?1.43:1.23,s===1?.1:.09)],{col:lit,cap:s===-1})
  foil(face,pt,[sec(0,1.49,3.26,1.5,.08),sec(1.95,1.56,3.75,.96,.04)],{col:lit})
  plain(s*4.93,2.648,-.98,.11,.087,.16,s>0?[.1,2.7,.72]:[3,.09,.05])
  plain(s*4.87,2.611,.148,.2,.065,.115,s>0?[.1,2.4,.52]:[2.7,.11,.06])
  tube([.56*s,.91,-.91],[3.88*s,2.58,-.67],.056)
  tube([.31*s,1.04,-.31],[1.16*s,.38,.26],.081)
  wheel(1.16*s,.38,.26,.35,.22)
  // Broken glazing, exposed frame and open port door.
  rod([s*.61,1.63,-2.33],[s*.63,2.34,-1.4],.043,0x303737)
  rod([s*.63,2.34,-1.4],[s*.64,2.4,.28],.047,0x282f31)
  rod([s*.63,2.4,.28],[s*.74,1.43,.29],.052,black)
  rod([s*.645,1.66,-2.13],[s*.68,1.66,-1.38],.062,black)
  plain(s*.645,1.58,-1.41,.067,.24,.29,0x3e403d)
  // Molded handles and a recessed console, without flight controls.
  let x=s*.314
  rod([x,1.25,-1.28],[x,1.22,-.96],.039,black)
  rod([x-.131,1.23,-.96],[x+.131,1.23,-.96],.031,black)
  for(let sign of [-1,1]){
   rod([x+sign*.131,1.23,-.96],[x+sign*.143,1.385,-.94],.026,0x262726)
   plain(x+sign*.143,1.391,-.94,.046,.017,.043,sign===s?0xb45b29:0x827764)
  }
  plain(s*.31,1.07,-.21,.46,.22,.63,0x544438)
  plain(s*.31,1.38,.07,.48,.67,.16,0x53443a)
  plain(s*.49,1.34,-3.18,.16,.14,.59,black)
 }
 rod([0,1.784,-2.14],[0,2.53,-1.41],.022,0x343635)
 plain(0,.966,-.67,1.31,.149,1.64,0x303335)
 for(let s of [-1,1]){
  plain(s*.665,1.286,-1.26,.09,.723,.418,0x3c3a31)
  plain(s*.62,1.676,-1.56,.059,.064,.81,0x23292a)
  rod([s*.61,1.64,-2.035],[s*.66,1.66,-1.38],.051,0x1b2426)
  rod([s*.08,1.79,-2.1],[s*.63,1.582,-2.1],.025,0x263030)
 }
 face('white',pt(-.637,1.581,-2.1),pt(.637,1.581,-2.1),pt(.648,1.64,-1.62),pt(-.648,1.64,-1.62),0x424544)
 face('white',pt(-.639,1.641,-1.72),pt(.639,1.641,-1.72),pt(0,1.807,-2.15),null,0x353b39)
 plain(0,1.305,-1.437,1.318,.612,.314,0x34393a,true)
 plain(0,1.638,-1.46,1.427,.074,.51,0x242825)
 plain(0,1.615,-1.206,1.396,.018,.016,0x7a6f60)
 for(let i=0;i<2;i++){
  variant('repair',!!i)
  face(i?'dashOn':'dashOff',pt(-.648,1.161,-1.273),pt(.648,1.161,-1.273),pt(.648,1.593,-1.273),pt(-.648,1.593,-1.273),i?[1.44,1.54,1.46]:[1.36,1.35,1.29])
 }
 variant()
 for(let j=0;j<13;j++){
  let x=-.57+j*.095
  rod([x,1.098,-1.27],[x,1.112,-1.206],.013,0x958a70)
  plain(x,1.114,-1.204,.029,.036,.046,j===9?0xc54226:0x171b1b)
 }
 plain(0,1.06,-.55,.166,.34,1.17,0x444642)
 for(let s of [-1,1]){
  plain(s*.043,1.23,-.69,.027,.017,.37,black)
  rod([s*.043,1.23,-.64],[s*.043,1.39,-.67],.012,0x938d7d)
  plain(s*.043,1.4,-.67,.058,.054,.071,s<0?0x1e2223:0xa24426)
 }
 foil(face,pt,[{o:[0,1.3,2.9],c:1.95,t:.09},{o:[0,3.12,4.26],c:.66,t:.05}],{up:[1,0,0],low:1,col:x=>x>.72?blue:cream})
 // Spinner and a two-blade propeller with painted tips.
 lathe(face,pt,[0,1.31,-4.42],[[0,0,[.62,.1,.08]],[.1,.12,[.62,.1,.08]],[.26,.2,[.62,.1,.08]],[.44,.25,[.62,.1,.08]],[.5,.26,[.62,.1,.08]]],{N:24})
 variant("rotor")
 for(let a of [.52,3.66]){
  const d=[sin(a),cos(a),0],t=[cos(a),-sin(a),0],st=[.2,.35,.55,.75,.9,1.02]
  const ring=st.map(r=>{const ph=.9-.55*r,c=.17-.07*r,ch=[t[0]*cos(ph)*c,t[1]*cos(ph)*c,sin(ph)*c],o=[d[0]*r,1.31+d[1]*r,-4.12]
   return [[o[0]-ch[0]/2,o[1]-ch[1]/2,o[2]-ch[2]/2],[o[0]+ch[0]/2,o[1]+ch[1]/2,o[2]+ch[2]/2]]})
  for(let k=0;k<st.length-1;k++){
   const [a0,a1]=ring[k],[b0,b1]=ring[k+1],col=st[k+1]>.95?[.86,.66,.1]:[.07,.07,.075]
   const n=(()=>{const u=[a1[0]-a0[0],a1[1]-a0[1],a1[2]-a0[2]],l=Math.hypot(...u),c=[u[1]*d[2]-u[2]*d[1],u[2]*d[0]-u[0]*d[2],u[0]*d[1]-u[1]*d[0]];return c.map(v=>v/l)})()
   skin(face,pt,'paint',[a0,a1,b1,b0],[0,1,2,3].map(()=>n),[col,col,col,col],[[0,0],[1,0],[1,1],[0,1]])
  }
 }
 variant()
 for(let j=0;j<5;j++)tube([5.02,2.64,-1+j*.21],[5.34+rand()*.57,2.49,-.89+j*.23],.029)
 collide(0,1.41,-1.62,1.4,1.83,4.9);collide(0,1.47,2.41,.83,.68,3.54)
 set()
 })
 // Removable runway hazards. All geometry is driven by the same save flags.
 for(const [i,z] of [45,76,108].entries()){
  variant('clear'+i)
  for(let j=0;j<12;j++){
   const d=Math.sin(j*9.72+i)
   stone(201+d*1.58,.092,z+Math.cos(j*4.2)*.78,.49,.18+.29*Math.abs(d),.45,[1,.95,.87])
  }
  box(201,.46,z,2.28,.17,.82,[.98,.76,.63],'wood')
  for(let s of [-1,1])plain(201+s*.75,.59,z,.18,.11,.82,amber)
  variant()
 }
}
