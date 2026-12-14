// Skinned animals built by tools/beasts.py: one shared geometry per species, one skeleton per
// animal. The animators read what wild.js and fauna.js already compute (leg swings, gait
// phase, head height, wing fold and beat, swimming speed) and turn it into joint rotations.
const sin=Math.sin,cos=Math.cos,max=Math.max,min=Math.min,abs=Math.abs
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x

// Geometry for one species: positions, normals, coat colour, fur coordinates and skin weights.
export function species(T,info,buffer){
 const view=(Type,off,n)=>off%Type.BYTES_PER_ELEMENT?new Type(buffer.slice(off,off+n*Type.BYTES_PER_ELEMENT)):new Type(buffer,off,n)
 return info.parts.map(pt=>{
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(view(Float32Array,pt.pos,pt.verts*3),3))
  geo.setAttribute('normal',new T.BufferAttribute(view(Int8Array,pt.nrm,pt.verts*4),4,true))
  geo.setAttribute('uv',new T.BufferAttribute(view(Float32Array,pt.uv,pt.verts*2),2))
  geo.setAttribute('skinIndex',new T.BufferAttribute(view(Uint8Array,pt.bone,pt.verts*4),4))
  geo.setAttribute('skinWeight',new T.BufferAttribute(view(Uint8Array,pt.weight,pt.verts*4),4,true))
  const c=view(Uint8Array,pt.col,pt.verts*4),tint=new Float32Array(pt.verts*3)
  for(let i=0;i<pt.verts;i++)for(let k=0;k<3;k++)tint[i*3+k]=c[i*4+k]/255
  geo.setAttribute('tint',new T.BufferAttribute(tint,3))
  geo.setIndex(new T.BufferAttribute(pt.wide?view(Uint32Array,pt.idx,pt.count):view(Uint16Array,pt.idx,pt.count),1))
  geo.computeBoundingSphere()
  return {geo,mat:pt.mat}
 })
}

// One animal: its own bones over the shared geometry. material(part) returns [main, depth].
export function creature(T,info,geos,material){
 const bones=info.bones.map(b=>{const bone=new T.Bone();bone.name=b.name;return bone})
 info.bones.forEach((b,i)=>{
  const p=b.parent<0?[0,0,0]:info.bones[b.parent].head
  bones[i].position.set(b.head[0]-p[0],b.head[1]-p[1],b.head[2]-p[2])
  if(b.parent>=0)bones[b.parent].add(bones[i])
 })
 const inverses=info.bones.map(b=>new T.Matrix4().makeTranslation(-b.head[0],-b.head[1],-b.head[2]))
 const skeleton=new T.Skeleton(bones,inverses),root=new T.Group()
 info.bones.forEach((b,i)=>{if(b.parent<0)root.add(bones[i])})
 const parts=geos.map(g=>{
  const [main,depth]=material(g.mat),mesh=new T.SkinnedMesh(g.geo,main)
  mesh.userData={main,depth};mesh.frustumCulled=false;mesh.boundingSphere=g.geo.boundingSphere.clone();mesh.boundingSphere.radius*=1.5
  root.add(mesh);mesh.bind(skeleton,new T.Matrix4());return mesh
 })
 const by={};info.bones.forEach((b,i)=>by[b.name]=bones[i])
 return {root,parts,by,bones}
}

const rot=(b,x=0,y=0,z=0,order='XYZ')=>{if(b){b.rotation.order=order;b.rotation.set(x,y,z)}}

// Poses for each kind. z is the wild.js entry (land animals and birds) or a swimmer item.
export const animate={
 deer(by,z,t){
  const run=z.speed>3,amp=run?.75:clamp(z.speed*.35,0,.42),moving=z.speed>.05&&!z.down
  for(const L of z.limbs){
   if(L.neck){
    const h=z.down?0:L.swing||0
    rot(by.neck,h*.95);rot(by.head,h*.5+(run?-.15:0));rot(by.chest,h*.1)
    continue
   }
   if(!L.leg)continue
   const s=L.side>0?'L':'R',ph=run?(L.leg>0?0:Math.PI)+(L.side>0?.35:0):(L.leg*L.side>0?0:Math.PI)
   const swing=z.down?(L.leg>0?.5:-.4):L.swing||0,lift=moving?max(0,cos(z.gait+ph))*(amp+.15)*1.6:z.down?.6:0
   if(L.leg>0){rot(by['arm.'+s],swing);rot(by['fore.'+s],lift*.25);rot(by['cannon.'+s],-lift*1.5);rot(by['hoof.'+s],-lift*.5)}
   else{rot(by['thigh.'+s],swing*.85);rot(by['shank.'+s],lift*.55);rot(by['hock.'+s],-lift*1.05);rot(by['hind.'+s],lift*.4)}
  }
  const alarm=(z.alarm||0)>0||run
  rot(by.tail,alarm?-1.1:-.15+.08*sin(t*1.7+z.phase))
  const twitch=sin(t*.9+z.phase*3)>.93?.5:0
  rot(by['ear.L'],alarm?-.2:.05,0,alarm?0:twitch*.6);rot(by['ear.R'],alarm?-.2:.05,0,alarm?0:-twitch*.4)
 },
 lynx(by,z,t){animate.deer(by,z,t)},
 hare(by,z,t){
  const moving=z.speed>.1&&!z.down,p=z.gait*2,k=moving?clamp(z.speed/6,.35,1):0
  // A bound: hind feet push back while the forefeet reach out, then all gather under the body.
  const push=sin(p),gather=cos(p)
  for(const s of ['L','R']){
   rot(by['thigh.'+s],k*(-.7*push)+(z.down?-.6:0));rot(by['shank.'+s],k*(.5*max(0,gather)));rot(by['foot.'+s],k*(-.6*max(0,push)))
   rot(by['arm.'+s],k*(.8*push)+(z.down?.6:0));rot(by['paw.'+s],-k*.5*max(0,-gather))
  }
  const alert=!moving&&sin(t*.4+z.phase)>.7
  rot(by['ear.L'],moving?.9:alert?-.15:.25,0,alert?0:.1);rot(by['ear.R'],moving?.9:alert?-.15:.25,0,alert?0:-.1)
  rot(by.head,moving?.15:alert?-.25:.05*sin(t*2.1+z.phase))
 },
 squirrel(by,z,t){
  const moving=z.speed>.1&&!z.down,p=z.gait*2,k=moving?1:0
  let tail=0;for(const L of z.limbs)if(L.tail)tail=L.swing||0
  rot(by.tail,.2+tail*.6-k*.5*cos(p));rot(by.tail2,tail*.6-k*.3*cos(p));rot(by.tail3,tail*.8)
  for(const s of ['L','R']){rot(by['thigh.'+s],-k*.7*sin(p));rot(by['arm.'+s],k*.8*sin(p))}
  rot(by.head,moving?0:.25*sin(t*3.1+z.phase)*(sin(t*.7+z.phase)>0?1:0),moving?0:.4*sin(t*1.3+z.phase))
 },
 bird(by,z,t){
  for(const L of z.limbs){
   if(!L.wing)continue
   const s=L.wing>0?'L':'R',m=L.wing>0?1:-1,fold=clamp(abs(L.yaw||0)/1.3),f=(L.flap||0)*L.wing
   rot(by['wing.'+s],-fold*.12,-m*fold*1.5,m*(f*(1-fold)+fold*.75),'ZYX');const w=1-.3*fold;by['wing.'+s]?.scale.set(w,w,w)
   rot(by['fore.'+s],0,m*fold*.35,m*f*.35*(1-fold),'ZYX')
   rot(by['hand.'+s],0,m*fold*.5,m*f*.25*(1-fold),'ZYX')
   const sc=1-.35*fold;by['fore.'+s]?.scale.set(sc,sc,sc)
  }
  const ground=z.state!=='fly'&&z.state!=='soar'
  for(const s of ['L','R'])rot(by['leg.'+s],ground?0:.9)
  rot(by.tail,ground?-.15:0);rot(by.head,0,ground&&!z.speed?.6*sin(t*1.9+z.phase)*(sin(t*.6+z.phase*2)>0?1:0):0)
 },
 // Fish and sharks: a travelling wave down the spine, stronger towards the tail and with speed.
 swim(by,it,t,chain,speed,phase,shark){
  const n=chain.length,w=shark?2.6+speed*.9:9+speed*4,a=shark?.05+.035*min(speed,4):.1+.06*min(speed,4)
  for(let i=1;i<n;i++){const u=i/(n-1);rot(by[chain[i]],0,a*u*u*sin(t*w+phase-u*2.4),0)}
  if(shark){rot(by['pec.L'],0,0,-.08+.04*sin(t*.8+phase));rot(by['pec.R'],0,0,.08-.04*sin(t*.8+phase))}
 }
}
