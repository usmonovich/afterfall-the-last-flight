// Land animals and birds: deer graze and bolt, hares hop and zigzag, squirrels race up the
// nearest pine, songbirds and grouse peck on the trails and take off, gulls glide over the
// shore and crows walk the empty airfield. Moves the jointed models built in land.js.
import {terrain,shore,clamp,hyp,sin,cos,max,min,abs,TAU} from './land.js'
const turnTo=(a,b,k)=>{let d=((b-a+Math.PI)%TAU+TAU)%TAU-Math.PI;return a+clamp(d,-k,k)}
// Alarm radius, walk speed, flee speed, home range, visible distance.
const kinds={
 deer:{alarm:26,walk:1.1,flee:10,range:45,see:110},
 lynx:{alarm:16,walk:.8,flee:9,range:22,see:90},
 hare:{alarm:11,walk:.9,flee:8.5,range:28,see:80},
 squirrel:{alarm:7,walk:.9,flee:4.6,range:12,see:60},
 grouse:{alarm:7,walk:.45,flee:6,range:16,see:80,bird:true,leg:.06},
 thrush:{alarm:6,walk:.35,flee:7,range:14,see:60,bird:true,leg:.05},
 crow:{alarm:13,walk:.7,flee:9,range:30,see:140,bird:true,leg:.07},
 gull:{alarm:8,walk:.6,flee:8,range:40,see:200,bird:true,leg:.08}
}
export const huntable=new Set(['hare','grouse','deer'])
// Body axis for arrow hits: [back z, front z, centre height, radius] in the animal's own frame.
const hull={deer:[.5,-.62,.9,.24],hare:[.22,-.3,.17,.1],grouse:[.3,-.25,.04,.1]}
export function wild(land){
 let seed=88211
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const range=(a,b)=>a+(b-a)*rnd()
 const pines=land.trees.filter(t=>t[2]>.3)
 const grid=new Map()
 for(const b of land.solid){
  if(b.hi<.35||b.x1-b.x0>60)continue
  for(let x=Math.floor(b.x0/8);x<=Math.floor(b.x1/8);x++)for(let z=Math.floor(b.z0/8);z<=Math.floor(b.z1/8);z++){const k=x*4096+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(b)}
 }
 const blocked=(x,z,y,r=.25)=>(grid.get(Math.floor(x/8)*4096+Math.floor(z/8))||[]).some(b=>x>b.x0-r&&x<b.x1+r&&z>b.z0-r&&z<b.z1+r&&b.lo<y+.5&&b.hi>y+.15)
 const land_ok=(x,z)=>z-shore(x)>1.5&&terrain(x,z)>-.3&&x>-110&&x<243&&z<327
 const list=land.beasts.map(b=>{
  const k=kinds[b.type]
  return {...b,k,heading:rnd()*TAU,speed:0,state:b.type==='gull'?'soar':'idle',timer:rnd()*4,goal:null,phase:rnd()*TAU,gait:0,head:0,alt:b.body.pos.y,perch:null,gone:0,calm:0,climb:0,tree:null,flap:0,cry:rnd()*20,seen:false,orbit:range(12,26),dirn:rnd()<.5?1:-1}
 })
 function pose(b){
  const it=b.body,p=it.pos,ry=it.rot,rx=it.tilt||0,cy=cos(ry),sy=sin(ry),cx=cos(rx),sx=sin(rx),rz=it.roll||0,cz=cos(rz),sz=sin(rz)
  for(const L of b.limbs){
   const [x0,y0,z]=L.off,x=x0*cz-y0*sz,y=x0*sz+y0*cz,y1=y*cx-z*sx,z1=y*sx+z*cx
   L.it.pos.set(p.x+x*cy+z1*sy,p.y+y1,p.z-x*sy+z1*cy)
   L.it.rot=ry+(L.yaw||0);L.it.tilt=rx+(L.swing||0);L.it.roll=(it.roll||0)+(L.flap||0)
   L.it.active=it.active
  }
 }
 function show(b,on){b.body.active=on;for(const L of b.limbs)L.it.active=on}
 const wander=b=>{
  for(let i=0;i<12;i++){
   const a=rnd()*TAU,r=range(3,b.k.range),x=b.home.x+cos(a)*r,z=b.home.z+sin(a)*r
   if(land_ok(x,z)&&!blocked(x,z,terrain(x,z)))return [x,z]
  }
  return [b.home.x,b.home.z]
 }
 function legs(b,dt,gallop){
  const amp=gallop?.75:clamp(b.speed*.35,0,.42)
  b.gait+=dt*(gallop?11:2.2+b.speed*2.6)*(b.speed>.05?1:0)
  for(const L of b.limbs){
   if(L.leg){
    const ph=gallop?(L.leg>0?0:Math.PI)+(L.side>0?.35:0):(L.leg*L.side>0?0:Math.PI)
    L.swing=amp*sin(b.gait+ph)
   }
   if(L.neck)L.swing=b.head
   if(L.tail)L.swing=b.tailSwing||0
  }
 }
 function bird(b,dt,t,ground){
  // Wings fold back along the body on the ground and beat or glide in the air.
  const beat=b.type==='gull'||b.type==='crow'?5.5:b.type==='grouse'?16:13
  if(!ground&&!b.glide)b.flap+=dt*beat
  const f=ground?.12:b.glide?.06+.04*sin(t*1.3):.12+.8*sin(b.flap)
  for(const L of b.limbs)if(L.wing){L.yaw=(L.yaw||0)+((ground?1.3:0)*L.wing-(L.yaw||0))*min(1,dt*8);L.flap=L.wing*f}
 }
 function takeoff(b,cam,away){
  b.state='fly';b.timer=range(4,9)
  let gx,gz
  if(b.type!=='grouse'&&rnd()<.5&&pines.length){
   const near=pines.filter(t=>hyp(t[0]-b.home.x,t[1]-b.home.z)<b.k.range*1.5)
   if(near.length){const t=near[Math.floor(rnd()*near.length)];gx=t[0]+.4;gz=t[1]}
  }
  if(gx===undefined){const a=Math.atan2(b.body.pos.x-cam.x,b.body.pos.z-cam.z)+range(-.8,.8),r=away?range(14,26):range(6,14);gx=b.body.pos.x+sin(a)*r;gz=b.body.pos.z+cos(a)*r;if(!land_ok(gx,gz)){[gx,gz]=wander(b)}}
  b.goal=[gx,gz];b.perch=pines.some(t=>abs(t[0]+.4-gx)<.01&&abs(t[1]-gz)<.01)?terrain(gx,gz)+range(5,8):null
 }
 function climbTree(b){
  let best=null,d=9
  for(const t of pines){const e=hyp(t[0]-b.body.pos.x,t[1]-b.body.pos.z);if(e<d){d=e;best=t}}
  return best
 }
 function step(dt,cam,t,me){
  const events=[],loud=me.run?1.45:me.crouch?.45:1
  for(const b of list){
   const it=b.body,p=it.pos,k=b.k
   if(b.gone){b.gone=max(0,b.gone-dt);if(!b.gone&&hyp(b.home.x-cam.x,b.home.z-cam.z)>50){p.copy(b.home);b.state=b.type==='gull'?'soar':'idle'}else if(!b.gone)b.gone=5;show(b,false);continue}
   // The lynx only comes out at dawn and dusk once the player has read its signs (game.js sets locked).
   if(b.locked){if(b.body.active)show(b,false);continue}
   if(b.down){show(b,true);it.roll=Math.PI/2*min(1,(b.fall=(b.fall||0)+dt*2.5));it.tilt=0;pose(b);continue}
   const dist=hyp(p.x-cam.x,p.y-cam.y,p.z-cam.z)
   const on=dist<k.see
   if(!on){if(it.active)show(b,false);continue}
   it.active=true
   const near=!me.calm&&hyp(p.x-cam.x,p.z-cam.z)<k.alarm*loud&&!cam.under
   b.cry-=dt
   if(b.type==='gull'){
    // Gulls glide in wide circles over the beach, flap now and then and call.
    if(b.state==='soar'){
     const ang=t*b.dirn*(4/b.orbit)+b.phase,tx=b.home.x+cos(ang)*b.orbit,tz=b.home.z+sin(ang)*b.orbit
     const goal=Math.atan2(tx-p.x,-(tz-p.z));b.heading=turnTo(b.heading,goal,dt*1.2)
     b.speed+=(7-b.speed)*min(1,dt);b.glide=sin(t*.4+b.phase)>-.4
     const y=b.home.y+2*sin(t*.23+b.phase)
     p.set(p.x+sin(b.heading)*b.speed*dt,p.y+(y-p.y)*min(1,dt*.6),p.z-cos(b.heading)*b.speed*dt)
     it.roll=clamp(-(goal-b.heading)*1.5,-.5,.5);it.tilt=0;bird(b,dt,t,false)
     if(b.cry<0&&dist<60){b.cry=range(8,22);events.push(['gull',dist])}
    }
    it.rot=-b.heading;pose(b);continue
   }
   if(k.bird){
    if(b.state==='fly'){
     const [gx,gz]=b.goal,gy=b.perch??terrain(gx,gz)+.08*b.size+k.leg,dx=gx-p.x,dz=gz-p.z,d=hyp(dx,dz)
     b.heading=turnTo(b.heading,Math.atan2(dx,-dz),dt*4)
     b.speed+=(min(k.flee,d*1.6+1)-b.speed)*min(1,dt*3)
     const cruise=max(gy,terrain(p.x,p.z))+min(4,d*.4)
     const vy=clamp((cruise-p.y)*2,-3,4.5)
     p.set(p.x+sin(b.heading)*b.speed*dt,p.y+vy*dt,p.z-cos(b.heading)*b.speed*dt)
     b.glide=d<4&&b.type!=='grouse'?false:b.type==='crow'&&sin(t*.8+b.phase)>.3
     it.tilt=clamp(vy*.08,-.4,.4);it.roll=0;bird(b,dt,t,false)
     if(d<.35&&abs(p.y-gy)<.4){p.set(gx,gy,gz);b.state=b.perch?'perch':'idle';b.timer=range(3,9);b.speed=0}
     if(b.type==='crow'&&b.cry<0){b.cry=range(5,12);events.push(['crow',dist])}
    }else{
     // On the ground or a branch: hop, peck, look around.
     const gy=b.state==='perch'?p.y:terrain(p.x,p.z)+.08*b.size+k.leg
     if(near){if(b.state!=='perch'||dist<4){takeoff(b,cam,true);events.push(['wings',dist]);b.seen=true}}
     else{
      b.timer-=dt
      if(b.timer<0){
       b.timer=range(1.5,5)
       if(b.state==='perch'){if(rnd()<.35){b.goal=wander(b);b.perch=null;b.state='fly';b.timer=range(4,9)}}
       else if(rnd()<.12){b.goal=wander(b);b.perch=null;b.state='fly'}
       else{b.heading+=range(-1.2,1.2);b.speed=rnd()<.5?k.walk:0}
      }
      if(b.state==='idle'&&b.speed){
       const nx=p.x+sin(b.heading)*b.speed*dt,nz=p.z-cos(b.heading)*b.speed*dt
       if(land_ok(nx,nz)&&!blocked(nx,nz,gy)&&hyp(nx-b.home.x,nz-b.home.z)<k.range)p.x=nx,p.z=nz;else b.heading+=Math.PI*.6
      }
      const hop=b.state==='idle'&&b.speed?abs(sin(t*9+b.phase))*.04:0
      p.y=(b.state==='perch'?p.y:terrain(p.x,p.z)+.08*b.size+k.leg)+hop
      it.tilt=b.state==='idle'&&!b.speed&&sin(t*2.3+b.phase)>.6?-.5:0
     }
     it.roll=0;bird(b,dt,t,true)
     if(b.type==='crow'&&b.cry<0&&dist<40){b.cry=range(10,25);events.push(['crow',dist])}
     if(b.type==='thrush'&&b.cry<0&&dist<35){b.cry=range(6,16);events.push(['song',dist])}
    }
    it.rot=-b.heading;pose(b)
    if(!b.seen&&dist<22&&me.view(p))b.seen=true
    continue
   }
   // Four-legged animals and the squirrel.
   const flee=near||b.alarm>0
   if(near){b.alarm=b.type==='deer'||b.type==='lynx'?6:3.5;b.seen=true}
   b.alarm=max(0,(b.alarm||0)-dt)
   let speed=0,goal=b.heading
   if(b.type==='squirrel'&&(b.state==='climb'||b.state==='up'||b.state==='down')){
    const [tx,tz,tr]=b.tree,ground=terrain(tx,tz),top=ground+b.climb
    const out=b.side
    p.set(tx+sin(out)*(tr+.07),p.y,tz-cos(out)*(tr+.07))
    if(b.state==='climb'){p.y+=dt*2.2;if(p.y>=top){p.y=top;b.state='up';b.timer=range(5,12)}}
    else if(b.state==='up'){b.timer-=dt*(near?0:1);b.tailSwing=.35*sin(t*7);if(b.timer<0)b.state='down'}
    else{p.y-=dt*1.4;if(p.y<=ground+.02){p.y=ground;b.state='idle';b.heading=out;p.x+=sin(out)*.2;p.z-=cos(out)*.2}}
    b.heading=out+Math.PI
    it.rot=-b.heading;it.tilt=b.state==='down'?-1.45:1.45;it.roll=0
    if(b.state==='down'){it.rot=-out}
    legs(b,dt,false);pose(b);continue
   }
   if(flee){
    if(b.type==='squirrel'){
     const tree=climbTree(b)
     if(tree){
      const side=Math.atan2(cam.x-tree[0],-(cam.z-tree[1]))+Math.PI,d=hyp(tree[0]-p.x,tree[1]-p.z)
      if(d<tree[2]+.35){b.state='climb';b.tree=tree;b.side=side;b.climb=range(3.5,6);b.tailSwing=0;continue}
      goal=Math.atan2(tree[0]-p.x,-(tree[1]-p.z))
     }else goal=Math.atan2(p.x-cam.x,-(p.z-cam.z))
    }else{
     goal=Math.atan2(p.x-cam.x,-(p.z-cam.z))+(b.type==='hare'?.7*sin(t*2.6+b.phase):0)
    }
    speed=k.flee
    b.head=b.type==='deer'?.25:0
    // A startled lynx slips away into the wood and stays hidden for a while.
    if(b.type==='lynx'&&dist>30){b.gone=90;b.alarm=0;show(b,false);continue}
   }else{
    b.timer-=dt
    if(b.timer<0){
     if(b.goal){b.goal=null;b.timer=range(3,9)}
     else{b.goal=wander(b);b.timer=range(6,14)}
    }
    if(b.goal){
     const dx=b.goal[0]-p.x,dz=b.goal[1]-p.z
     if(hyp(dx,dz)<.6){b.goal=null;b.timer=range(3,9)}
     else{goal=Math.atan2(dx,-dz);speed=k.walk}
    }
    const grazing=!b.goal&&sin(t*.31+b.phase)>-.2&&b.type!=='lynx'
    b.head+=((grazing?-1.25:b.goal?-.2:.15+.1*sin(t*.7))-b.head)*min(1,dt*1.5)
    b.tailSwing=b.type==='squirrel'?.25*sin(t*3+b.phase)*(sin(t*.5)>.5?1:0):0
   }
   b.heading=turnTo(b.heading,goal,dt*(flee?5:2))
   b.speed+=(speed-b.speed)*min(1,dt*(flee?4:2))
   let nx=p.x+sin(b.heading)*b.speed*dt,nz=p.z-cos(b.heading)*b.speed*dt
   if(!land_ok(nx,nz)||blocked(nx,nz,terrain(nx,nz))||(!flee&&hyp(nx-b.home.x,nz-b.home.z)>k.range*1.2)){
    b.heading+=(b.phase>Math.PI?1:-1)*dt*6;nx=p.x;nz=p.z;if(!flee)b.goal=null
   }
   const ahead=terrain(nx+sin(b.heading)*.4,nz-cos(b.heading)*.4),behind=terrain(nx-sin(b.heading)*.4,nz+cos(b.heading)*.4)
   let y=terrain(nx,nz)
   if(b.type==='hare'||b.type==='squirrel'){
    b.gait+=dt*(b.speed>.1?(b.type==='hare'?3+b.speed*1.1:9+b.speed*2):0)
    const hop=b.speed>.1?abs(sin(b.gait))*(b.type==='hare'?.06+b.speed*.022:.03):0
    y+=hop;it.tilt=Math.atan2(ahead-behind,.8)+(b.speed>.1?.22*cos(b.gait):(b.type==='hare'&&sin(t*.4+b.phase)>.7?.35:0))
   }else{
    y+=b.speed>4?abs(sin(b.gait))*.08:0
    it.tilt=Math.atan2(ahead-behind,.8)*.8
    legs(b,dt,b.speed>3)
   }
   if(b.type==='squirrel')legs(b,dt,false)
   p.set(nx,y,nz);it.rot=-b.heading;it.roll=0
   pose(b)
   if(!b.seen&&dist<30&&me.view(p))b.seen=true
  }
  return events
 }
 // A thrown stone or branch that reaches a hare or a grouse.
 function hit(pos,r){
  for(const b of list){
   if(b.gone||b.down||b.type==='deer'||!b.body.active||!huntable.has(b.type))continue
   const c=b.body.pos,y=c.y+(b.type==='hare'?.16:0)
   if(hyp(pos.x-c.x,pos.y-y,pos.z-c.z)<r+b.size*.6)return b
  }
  return null
 }
 // An arrow flying from a to b this step: the first animal whose body it passes through.
 function shot(a,c){
  let best=null,bt=2
  for(const b of list){
   if(b.gone||b.down||!b.body.active||!huntable.has(b.type))continue
   const h=hull[b.type],p=b.body.pos,ry=b.body.rot,cy=cos(ry),sy=sin(ry)
   if(hyp(p.x-a.x,p.z-a.z)>hyp(c.x-a.x,c.z-a.z)+2)continue
   for(let i=0;i<=4;i++){
    const z=h[0]+(h[1]-h[0])*i/4,cx=p.x+z*sy,cz=p.z+z*cy,cyy=p.y+h[2]
    const dx=c.x-a.x,dy=c.y-a.y,dz=c.z-a.z,L=dx*dx+dy*dy+dz*dz||1
    const u=clamp(((cx-a.x)*dx+(cyy-a.y)*dy+(cz-a.z)*dz)/L,0,1)
    const ex=a.x+dx*u-cx,ey=a.y+dy*u-cyy,ez=a.z+dz*u-cz
    if(ex*ex+ey*ey+ez*ez<h[3]*h[3]&&u<bt){bt=u;best=b}
   }
  }
  return best
 }
 function down(b){b.down=true;b.fall=0;b.speed=0;b.state='idle';b.body.pos.y=terrain(b.body.pos.x,b.body.pos.z)+(b.k.bird?.05:b.type==='deer'?.22:.06)}
 function remove(b){b.down=false;b.gone=240;show(b,false);b.body.roll=0}
 function scare(b,cam){if(b.k.bird)takeoff(b,cam,true);else b.alarm=4}
 return {step,hit,shot,down,remove,scare,list}
}
