// The player's own body: a skinned MakeHuman character (tools/human.py) and procedural
// animation for standing, walking, running, jumping, crouching, swimming, riding the bike
// and drawing the bow. Bones keep world-aligned rest frames, so a rotation about x swings a
// limb forward or back, about z raises it to the side, about y twists it.
const {sin,cos,max,min,abs,PI,atan2,hypot}=Math
const clamp=(x,a=0,b=1)=>max(a,min(b,x))
const toward=(a,b,k)=>a+(b-a)*min(1,k)

export function body(T,info,buffer,material){
 const bones=info.bones.map(b=>{const bone=new T.Bone();bone.name=b.name;return bone})
 info.bones.forEach((b,i)=>{
  const p=b.parent<0?[0,0,0]:info.bones[b.parent].head
  bones[i].position.set(b.head[0]-p[0],b.head[1]-p[1],b.head[2]-p[2])
  if(b.parent>=0)bones[b.parent].add(bones[i])
 })
 const inverses=info.bones.map(b=>new T.Matrix4().makeTranslation(-b.head[0],-b.head[1],-b.head[2]))
 const skeleton=new T.Skeleton(bones,inverses)
 const root=new T.Group();root.add(bones[0])
 const view=(Type,off,n)=>off%Type.BYTES_PER_ELEMENT?new Type(buffer.slice(off,off+n*Type.BYTES_PER_ELEMENT)):new Type(buffer,off,n)
 const parts=info.parts.map(pt=>{
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(view(Float32Array,pt.pos,pt.verts*3),3))
  geo.setAttribute('normal',new T.BufferAttribute(view(Int8Array,pt.nrm,pt.verts*4),4,true))
  geo.setAttribute('uv',new T.BufferAttribute(view(Float32Array,pt.uv,pt.verts*2),2))
  geo.setAttribute('skinIndex',new T.BufferAttribute(view(Uint8Array,pt.bone,pt.verts*4),4))
  geo.setAttribute('skinWeight',new T.BufferAttribute(view(Uint8Array,pt.weight,pt.verts*4),4,true))
  const tint=new Float32Array(pt.verts*3);for(let i=0;i<pt.verts;i++)tint.set(pt.color,i*3)
  geo.setAttribute('tint',new T.BufferAttribute(tint,3))
  geo.setIndex(new T.BufferAttribute(pt.wide?view(Uint32Array,pt.idx,pt.count):view(Uint16Array,pt.idx,pt.count),1))
  const [main,depth]=material(pt)
  const mesh=new T.SkinnedMesh(geo,main);mesh.frustumCulled=false;if(!geo.boundingSphere)geo.computeBoundingSphere();mesh.boundingSphere=geo.boundingSphere.clone();mesh.boundingSphere.radius*=1.5;mesh.userData={main,depth,part:pt.mat}
  root.add(mesh);mesh.bind(skeleton,new T.Matrix4())
  return mesh
 })
 const pose=animator(info,bones)
 return {root,parts,skeleton,bones,pose}
}

// The animator keeps its own phase and smoothed blend weights between calls.
export function animator(info,bones){
 const by={};info.bones.forEach((b,i)=>by[b.name]=bones[i])
 const rest={};for(const b of bones)rest[b.name]=b.position.clone()
 const V3=bones[0].position.constructor
 const head=n=>new V3(...info.bones.find(b=>b.name===n).head)
 // Rest arms come from the modelling pose (raised to the side, elbows bent forward). For each
 // side: the turn that lets the upper arm hang, the turn that straightens the forearm in
 // line with it, and the elbow's hinge axis in rest coordinates.
 const arm={}
 for(const s of ['L','R']){
  const u=head('lowerarm.'+s).sub(head('upperarm.'+s)).normalize(),f=head('hand.'+s).sub(head('lowerarm.'+s)).normalize()
  const down=new V3(s==='L'?-.13:.13,-1,-.04).normalize()
  const hang=new bones[0].quaternion.constructor().setFromUnitVectors(u,down)
  const straight=new bones[0].quaternion.constructor().setFromUnitVectors(f,u)
  const axis=new V3(1,0,0).applyQuaternion(hang.clone().invert())
  arm[s]={hang,straight,axis}
 }
 const hip=info.bones.find(b=>b.name==='root').head[1]
 const st={phase:0,run:0,walk:0,air:0,swim:0,ride:0,crouch:0,aim:0,lean:0,bob:0,breathe:0}
 const Q=bones[0].quaternion.constructor,E=bones[0].rotation.constructor
 const qa=new Q(),ea=new E()
 const set=(name,x=0,y=0,z=0)=>{const b=by[name];if(b)b.rotation.set(x,y,z,'XYZ')}
 // An elbow hinges about the axis across the arm in its rest A-pose, which the upper arm's
 // own lowering (about z) has turned to the horizontal.
 const upper=(s,swing,out)=>{qa.setFromEuler(ea.set(swing,0,s==='L'?-out:out,'XYZ'));by['upperarm.'+s].quaternion.copy(qa).multiply(arm[s].hang)}
 const bendElbow=(s,bend)=>{qa.setFromAxisAngle(arm[s].axis,bend);by['lowerarm.'+s].quaternion.copy(qa).multiply(arm[s].straight)}
 return function pose(s,dt){
  // s: {speed, ground, swim, under, ride, pedal, crouch, aim, pitch, turn, t}
  const sp=s.speed||0
  st.walk=toward(st.walk,s.ground&&!s.swim&&!s.ride?clamp(sp/1.6):0,dt*8)
  st.run=toward(st.run,s.ground&&!s.swim&&!s.ride?clamp((sp-2)/4):0,dt*6)
  st.air=toward(st.air,!s.ground&&!s.swim&&!s.ride?1:0,dt*10)
  st.swim=toward(st.swim,s.swim?1:0,dt*4)
  st.ride=toward(st.ride,s.ride?1:0,dt*6)
  st.crouch=toward(st.crouch,s.crouch&&s.ground?1:0,dt*8)
  st.aim=toward(st.aim,s.aim?1:0,dt*7)
  st.lean=toward(st.lean,clamp((s.turn||0)*.08,-.25,.25),dt*5)
  const stride=.72+.62*st.run
  if(s.swim)st.phase+=dt*(1.6+clamp(sp,0,3)*1.1)
  else if(s.ride)st.phase=s.pedal||0
  else st.phase+=dt*PI*clamp(sp,.0,12)/stride
  st.breathe+=dt*1.6
  const p=st.phase,w=st.walk,r=st.run,ground=1-st.swim-st.ride
  const A=(.42+.33*r)*w            // thigh swing
  const sL=sin(p),sR=sin(p+PI),cL=cos(p),cR=cos(p+PI)
  // legs
  const knee=c=>-(.08+.25*w+.9*r*w)*max(0,c)-(.05+.12*w)*max(0,-c)*.6
  let thL=A*sL,thR=A*sR,knL=knee(cL),knR=knee(cR),ftL=-(thL+knL)*.35+.15*w*max(0,-sL),ftR=-(thR+knR)*.35+.15*w*max(0,-sR)
  // crouch folds the legs and drops the hips
  thL=thL*(1-st.crouch)+(.95+.3*thL)*st.crouch;thR=thR*(1-st.crouch)+(.95+.3*thR)*st.crouch
  knL=knL*(1-st.crouch)-1.75*st.crouch;knR=knR*(1-st.crouch)-1.75*st.crouch
  ftL=ftL*(1-st.crouch)+.8*st.crouch;ftR=ftR*(1-st.crouch)+.8*st.crouch
  // in the air the knees come up
  thL+=st.air*(.35+.25*sL);thR+=st.air*(.2+.25*sR);knL-=st.air*.7;knR-=st.air*.5
  // swimming: a flutter kick
  const kick=.32*sin(st.phase*4.2)
  thL=thL*(1-st.swim)+kick*st.swim;thR=thR*(1-st.swim)-kick*st.swim
  knL=knL*(1-st.swim)-(.25+.2*max(0,sin(st.phase*4.2)))*st.swim;knR=knR*(1-st.swim)-(.25+.2*max(0,-sin(st.phase*4.2)))*st.swim
  ftL=ftL*(1-st.swim)-.6*st.swim;ftR=ftR*(1-st.swim)-.6*st.swim
  // riding: seated, feet on the pedals
  const pd=s.pedal||0
  thL=thL*(1-st.ride)+(1.05+.38*sin(pd))*st.ride;thR=thR*(1-st.ride)+(1.05+.38*sin(pd+PI))*st.ride
  knL=knL*(1-st.ride)-(1.35+.45*cos(pd))*st.ride;knR=knR*(1-st.ride)-(1.35+.45*cos(pd+PI))*st.ride
  ftL=ftL*(1-st.ride)+.25*st.ride;ftR=ftR*(1-st.ride)+.25*st.ride
  set('upperleg.L',thL,0,.03*w);set('upperleg.R',thR,0,-.03*w)
  set('lowerleg.L',knL);set('lowerleg.R',knR)
  set('foot.L',ftL);set('foot.R',ftR)
  // spine and head
  const breath=.012*sin(st.breathe)
  const lean=-.06*w-.2*r-.35*st.ride-.32*st.crouch*ground-.1*st.air
  set('root',0,-.12*sL*w*(1-r*.5),st.lean*.5)
  set('spine05',lean*.3,.08*sL*w,0);set('spine04',lean*.3,0,0);set('spine03',lean*.2+breath,.07*sR*w,0)
  set('spine02',breath,0,0);set('spine01',0,0,0)
  const look=clamp(-(s.pitch||0),-.9,.7)
  set('neck',(look*.35-lean*.5)*(1-st.swim)+.35*st.swim,0,0)
  set('head',look*.45*(1-st.swim)+.3*st.swim,0,0)
  // arms: hang, swing against the legs, bend more when running
  const swing=(.28+.5*r)*w,elbow=.12+.2*w+.95*r
  let uaL=-swing*sL*.9,uaR=-swing*sR*.9,laL=elbow*(.8+.2*max(0,-sL)),laR=elbow*(.8+.2*max(0,-sR))
  let zL=0,zR=0
  // in the air the arms lift out for balance
  zL+=st.air*.5;zR+=st.air*.5
  // swimming: a front crawl, one arm over the head while the other pulls
  const cr=st.phase*2
  const crawl=a=>{const u=((a%(2*PI))+2*PI)%(2*PI);return u}
  uaL=uaL*(1-st.swim)+(PI-crawl(cr))*st.swim;uaR=uaR*(1-st.swim)+(PI-crawl(cr+PI))*st.swim
  laL=laL*(1-st.swim)+.3*st.swim;laR=laR*(1-st.swim)+.3*st.swim
  zL=zL*(1-st.swim)-.15*st.swim;zR=zR*(1-st.swim)-.15*st.swim
  // riding: hands forward on the bars
  uaL=uaL*(1-st.ride)+.95*st.ride;uaR=uaR*(1-st.ride)+.95*st.ride;laL=laL*(1-st.ride)+.35*st.ride;laR=laR*(1-st.ride)+.35*st.ride
  zL=zL*(1-st.ride)+.12*st.ride;zR=zR*(1-st.ride)+.12*st.ride
  // drawing the bow: the left arm points ahead, the right hand pulls back to the cheek
  const ap=clamp(look,-.6,.6)
  uaL=uaL*(1-st.aim)+(PI/2+ap)*st.aim;laL=laL*(1-st.aim)+.05*st.aim;zL=zL*(1-st.aim)+.05*st.aim
  uaR=uaR*(1-st.aim)+(PI/2+ap)*st.aim;laR=laR*(1-st.aim)+2.1*st.aim;zR=zR*(1-st.aim)+.45*st.aim
  set('clavicle.L',0,0,-.05*st.aim);set('clavicle.R',0,0,.05*st.aim)
  upper('L',uaL,zL);upper('R',uaR,zR)
  bendElbow('L',laL);bendElbow('R',laR)
  set('hand.L',0,0,0);set('hand.R',0,0,0)
  if(st.aim>.01){by['spine03'].rotation.y+=-.35*st.aim;by['neck'].rotation.y+=.3*st.aim}
  // whole-body placement: bob while walking, lower when crouching, lie flat to swim
  const bob=-(.012+.035*r)*w*abs(cos(p))+.01*w
  by.root.position.copy(rest.root)
  by.root.position.y+=bob-.38*st.crouch*ground-.33*st.ride
  if(st.swim>.01){
   by.root.rotation.x=-PI/2*st.swim*(s.under?1:.82)
   by.root.position.y+=-hip*.55*st.swim
  }
  return st
 }
}

// The bow in the character's left hand for the third-person view: limbs along y, string at +z.
// bowPlace stands it across the forearm, upright where it can be, string toward the archer.
export function bowParts(T){
 const pts=[];for(let i=0;i<=16;i++){const y=-.72+i*.09;pts.push(new T.Vector3(0,y,.13*(y/.72)**2))}
 const shade=(g,c)=>{const n=g.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++)a.set(c,i*3);g.setAttribute('tint',new T.BufferAttribute(a,3));return g}
 return [shade(new T.TubeGeometry(new T.CatmullRomCurve3(pts),40,.013,6),[.43,.29,.17]),
  shade(new T.CylinderGeometry(.0016,.0016,1.44,4).translate(0,0,.13),[.85,.83,.77]),
  shade(new T.CylinderGeometry(.021,.021,.13,8),[.17,.14,.12])]
}
export function bowPlace(T,bones,yaw,obj){
 const get=n=>new T.Vector3().setFromMatrixPosition(bones.find(b=>b.name===n).matrixWorld)
 const elbow=get('lowerarm.L'),wrist=get('hand.L'),a=wrist.clone().sub(elbow).normalize()
 const up=new T.Vector3(0,1,0),fwd=new T.Vector3(sin(yaw),0,-cos(yaw)),ref=abs(a.dot(up))>.8?fwd:up
 const y=ref.clone().addScaledVector(a,-ref.dot(a)).normalize(),z=a.clone().addScaledVector(y,-a.dot(y)).normalize().negate(),x=new T.Vector3().crossVectors(y,z)
 obj.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
 obj.position.copy(wrist).addScaledVector(a,.07)
}
