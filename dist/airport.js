// Metres, Y up. The two hangars share structural bays and corrugated roof panels.
export function airport({pt,box,plain,beam,rod,face,collide,stone,prop,set,label,lights,color,rand,range,white}){
 const {sin,cos,PI}=Math, paint=[1.28,1.33,1.35],steel=[.56,.72,.79],black=0x161d20,amber=0xc09549
 const tube=(a,b,r=.085,mat='rust')=>beam(a,b,r,white,mat,5)
 const plane=(mat,x,z,w,d,y,tint=white,scale=4)=>face(mat,pt(x-w/2,y,z+d/2),pt(x+w/2,y,z+d/2),pt(x+w/2,y,z-d/2),pt(x-w/2,y,z-d/2),tint,w/scale,d/scale,[0,1,0])
 const plate=(x,y,z,w,h,d,c=steel,block=false)=>box(x,y,z,w,h,d,c,'tin',block)
 const stripe=(x,z,w,d,c=amber)=>plane('white',x,z,w,d,.065,c)
 function signage(n,x,y,z,w,h){face(n,pt(x+w/2,y-h/2,z),pt(x-w/2,y-h/2,z),pt(x-w/2,y+h/2,z),pt(x+w/2,y+h/2,z))}
 function hangar(x,z,W,D,H,opening,n){
  set(x,z)
  const half=W/2,len=D/2,h=H*.79,k=H/40,bays=H>20?16:6,r=H>20?.24:.11,panels=H>20?12:4
  plane('slab',0,-7,W+5,D+25,.04,[.88,.91,.93],6)
  for(let i=0;i<bays;i++){
   const b=-len+i*D/bays,d=D/bays
   for(const s of [-1,1]){
    box(s*half,h/2,b+d/2,.35,h,d,steel,'tin',true)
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
    box(X,(y+h)/2,s*len,a,y-h+.4,.42,steel,'tin')
   }
   box(s*(W+opening)/4,h/2,-len,(W-opening)/2,h,.65,[.78,.8,.76],'tin',true)
   const edge=s*opening*.5
   box(edge,h/2,-len-.33,.58,h,.58,white,'rust',true)
   for(let j=0;j<9;j++)plain(edge,.69+j*.79,-len-.65,.55,.36,.06,j%2?black:amber)
   stripe(s*opening*.49,-2,.16,D+21)
   for(let j=0;j<8;j++)box(s*(half-(j+.5)*(W-opening)/32),h/2,-len-.41,.14,h,.14,white,'rust')
  }
  plate(0,h/2,len,W,h,.42,steel,true)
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
 function wheel(x,y,z,r,w){
  beam([x-w/2,y,z],[x+w/2,y,z],r,0x141517,'white',18)
  beam([x-w*.53,y,z],[x+w*.53,y,z],r*.58,paint,'tin',12)
  beam([x-w*.56,y,z],[x+w*.56,y,z],r*.27,0x424043,'white',9)
 }
 function loft(sections,N,mat,col,cut=()=>false){
  function at([z,y,w,h],a){return pt(w*Math.sin(a*2*PI/N),y+h*Math.cos(a*2*PI/N),z)}
  for(let j=1;j<sections.length;j++)for(let i=0;i<N;i++){
    if(cut(j,i))continue
    const a=sections[j-1],b=sections[j],u=at(a,i),v=at(a,i+1),w=at(b,i+1),p=at(b,i)
    const l=2*PI/N
    const tone=m=>{
     const y=cos(m*l),x=sin(m*l),r=(a[0]+b[0])/2
     const f=.73+.59*y-.23*x+Math.max(0,1-Math.abs(y-.47)*7)*.58
     let base=col
     if(N===40&&r>-31&&r<28&&m>=11&&m<=12||N===40&&r>-31&&r<28&&m>=28&&m<=29)base=[.29,.57,.64]
     if(N===24&&m>=7&&m<=8||N===24&&m>=16&&m<=17)base=[1.46,.63,.17]
     return base.map(v=>v*Math.max(.38,f)*1.39)
    }
    face(mat,u,v,w,p,[tone(i),tone(i+1),tone(i+1),tone(i)],.32,Math.max(.1,(b[0]-a[0])*.23),[sin((i+.5)*l),cos((i+.5)*l),0])
  }
 }
 function wing(sections,s,paint){
  const outline=[[0,0],[.1,.84],[.34,1],[.71,.57],[1,0],[.71,-.32],[.22,-.49],[.06,-.39]]
  const p=([x,y,z,l,h],j)=>pt(s*x,y+outline[j][1]*h,z+l*outline[j][0])
  for(let j=0;j<sections.length-1;j++)for(let i=0;i<8;i++){
   let k=(i+1)%8,a=sections[j],b=sections[j+1]
   face('tin',p(a,i),p(b,i),p(b,k),p(a,k),paint,3,1.2)
  }
 }
 function airliner(){
  set(8,176)
  const rings=[[-36.35,5.39,.05,.07],[-36,5.38,.94,.89],[-35,5.38,1.96,1.67],[-34,5.69,2.5,2.44],[-32,5.96,3.16,3.56],[-30,6.21,3.47,4],[-28.15,6.31,3.57,4.16],[-25.85,6.31,3.57,4.16]]
  for(let z=-24;z<=20;z+=4)rings.push([z,6.31,3.57,4.16])
  rings.push([24,6.5,3.34,3.89],[28,6.89,2.73,3.26],[31,7.38,1.96,2.27],[34,7.77,1.05,1.21],[36.35,7.95,.22,.28])
  loft(rings,40,'tin',paint,(j,i)=>j===7&&i>=28&&i<=32)
  // Flight deck windshield and anti-glare mullions
  for(let s of [-1,1]){
   const pts=[[0,6.24,-35.96],[1.16,6.24,-35.65],[2.27,6.32,-34.34],[2.79,6.37,-33.31],[3.08,6.4,-32.46]]
   const strip=(j,t)=>[s*(pts[j][0]+.03),pts[j][1]+t*.82,pts[j][2]+t*(j<2?.42:.2)]
   for(let j=0;j<4;j++){
    face('white',pt(...strip(j,0)),pt(...strip(j+1,0)),pt(...strip(j+1,1)),pt(...strip(j,1)),0x1c323c)
    rod(strip(j,0),strip(j,1),.052,0x758582)
   }
   for(let k=0;k<2;k++)for(let j=0;j<65;j++){
    let z=-25+j*.69
    if(j%16===0){plate(s*(k?2.96:3.574),k?8.78:6.24,z,.063,1.93,.94,[.9,.83,.64]);continue}
    let X=s*(k?2.91:3.58),Y=k?8.85:6.43
    plate(X,Y,z,.09,.39,.305,steel)
    plain(X+s*.051,Y,z,.05,.31,.238,0x203036)
    if(j%4===0)box(X-s*.055,Y-.78,z,.063,1.14,.17,[.82,.64,.45],'rust')
   }
   wing([[2.72,4,-10,19,1.35],[13.5,4.65,-5,12.4,.98],[26,5.98,3.56,7,.57],[39.9,8.46,13.8,2.25,.15]],s,[.9,.97,1.04])
   wing([[1.26,8,24.3,9.56,.7],[15.2,10,33.07,2.16,.15]],s,paint)
   const fin=[[1,9,16],[.28,24.1,29],[.25,24.1,34.9],[.71,8.5,33.2]]
   face('tin',...fin.map(([x,y,z])=>pt(s*x,y,z)),[.46,.63,.75],3,5)
   plain(39.8*s,8.68,14.9,.13,1.36,2.22,0x486060)
   for(const [x,y,z] of [[13.74,2.74,-7.26],[25.86,3.96,.74]]){
    const X=x*s
    beam([X,y,z],[X,y,z+5.91],1.88,paint,'tin',32,1.64)
    beam([X,y,z-.09],[X,y,z+.21],1.909,0x778284,'white',32)
    beam([X,y,z-.12],[X,y,z-.1],1.684,0x0d181d,'white',32)
    for(let j=0;j<26;j++){
     const p=(a,r)=>pt(X+r*cos(a*PI/13),y+r*sin(a*PI/13),z-.148-r*.025)
     face('white',p(j,.26),p(j+.53,.26),p(j+2.12,1.61),p(j+1.32,1.61),0x445055)
    }
    beam([X,y,z-.14],[X,y,z-.62],.34,steel,'tin',14,.09)
    beam([X,y,z+5.92],[X,y,z+6.68],1.32,0x302f2b,'white',18,.8)
    plate(X,y+1.83,z+3.83,.77,1.58,4.51,steel)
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
   plate(s*2.37,7.36,0,1.28,.43,42,paint)
   plate(s*2.09,9.67,0,1.02,.37,42,paint)
   for(let j=0;j<28;j++)plain(s*1.47,7.57,-20+j*1.54,.11,.06,1.36,0xe0dec6)
  }
  collide(3.29,7.42,-27,.42,4.88,2.3)
  rod([0,.64,-24.75],[0,2.94,-25.04],.19,0xc3ced2);collide(0,1.36,-24.75,1.27,2.62,1.4)
  collide(0,3.68,-3.35,6.4,3.19,59.3);plate(0,5.19,-4.76,5.8,.17,54.92,steel)
  plane('blanket',0,-4.26,6.58,56.61,5.282,[.35,.39,.42],2)
  plate(0,7.82,2.89,5.95,.16,44.22,[.69,.67,.62],true)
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
  collide(0,7.2,-32.58,6.4,4,.29);collide(0,7.38,23.76,6.6,5,.48)
  for(let k=0;k<2;k++){
   let y=k?7.9:5.29
   const seats=k?[-1.92,-1.42,-.27,.27,1.42,1.92]:[-2.76,-2.22,-1.68,-.55,0,.55,1.68,2.22,2.76]
   for(let j=0;j<36;j++){
    let z=-16+j*1.04
    if(j===13||j===26)continue
    for(let x of seats){
     const col=j%7===0?0x62423b:0x334852
     plain(x,y+.45,z,.486,.148,.54,col)
     box(x,y+.846,z+.225,.465,.866,.139,color(col,1.66),'blanket');plain(x+.235,y+.68,z-.07,.055,.064,.51,0x413a32)
     plain(x,y+1.21,z+.187,.394,.224,.218,j%6?0x958977:0x655f52)
     if(j%2===1)plain(x,y+.75,z+.3,.379,.288,.042,0x7d827e)
    }
   }
   for(let s of [-1,1])collide(s*(k?1.67:2.22),y+.57,2.19,k?.98:1.56,1.15,37.23)
   collide(0,y+.58,2.19,k?.99:1.56,1.16,37.23)
  }
  for(let s of [-1,1]){
   for(let j=0;j<28;j++){
    let z=-19+j*1.47
    plate(s*1.87,7.39,z,.11,.4,1.42,[1.64,1.58,1.41])
    plain(s*1.8,7.38,z,.03,.07,.3,0x424849)
    plain(s*3.29,6.38,z,.037,.53,.35,0x343942)
    plain(s*3.25,6.38,z,.05,.39,.26,0xb5d0d9)
   }
   for(let j=0;j<14;j++)tube([s*1.6,5.32,-16+j*2.5],[s*1.6,5.45,-15+j*2.5],.019,'tin')
  }
  set()
 }
 airliner()
 // Fictional high-wing aircraft. Damaged tip, open side, stripped instruments.
 set(158,90)
 const blue=[.36,.59,.66]
 loft([[-3.94,1.29,.41,.47],[-3.21,1.35,.59,.55],[-2.1,1.45,.67,.67],[-1.41,1.59,.77,.92],[.44,1.6,.8,.91],[1.33,1.42,.64,.68],[4.51,1.26,.14,.19],[4.96,1.22,.06,.11]],24,'tin',paint,(j,i)=>j===4&&i>12&&i<23)
 for(let s of [-1,1]){
  wing([[0,2.52,-1.5,1.95,.15],[4.19,2.57,-1.31,1.68,.12],[s===1?5.04:5.87,2.63,-1.05,1.23,.09]],s,blue)
  wing([[0,1.49,3.26,1.5,.08],[1.95,1.56,3.75,.96,.04]],s,paint)
  tube([.56*s,.91,-.91],[3.88*s,2.58,-.67],.056)
  tube([.31*s,1.04,-.31],[1.16*s,.38,.26],.081)
  wheel(1.16*s,.38,.26,.35,.22)
  face('white',pt(s*.04,1.64,-2.18),pt(.715*s,1.62,-1.93),pt(.66*s,2.3,-1.45),pt(s*.04,2.53,-1.46),0x182d35)
  tube([0,1.48,-2.25],[0,2.53,-1.46],.042)
  plain(s*.31,1.07,-.21,.46,.22,.63,0x544438)
  plain(s*.31,1.38,.07,.48,.67,.16,0x53443a)
  plain(s*.49,1.34,-3.18,.16,.14,.59,black)
  plain(s*.64,1.3,.6,.1,.13,1.65,amber)
 }
 plate(0,1.31,-1.43,1.31,.48,.31,steel,true);label('panel',0,1.39,-1.26,1.25,.429)
 face('tin',pt(0,1.36,2.86),pt(0,3.14,4.26),pt(0,3.09,4.91),pt(0,1.22,4.8),blue)
 beam([0,1.31,-3.91],[0,1.31,-4.34],.32,white,'rust',12,.045)
 for(let a of [.52,3.66])beam([0,1.31,-4.01],[sin(a),1.31+cos(a),-4.04],.11,black,'white',6,.07)
 tube([0,.98,-3.14],[0,.33,-3.24],.074);wheel(0,.32,-3.24,.29,.171)
 for(let j=0;j<5;j++)tube([5.02,2.64,-1+j*.21],[5.34+rand()*.57,2.49,-.89+j*.23],.029)
 collide(0,1.41,-1.62,1.4,1.83,4.9);collide(0,1.47,2.41,.83,.68,3.54)
 signage('S–2',0,1.43,-3.98,.61,.19);set()
}
