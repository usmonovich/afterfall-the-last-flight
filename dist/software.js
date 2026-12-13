import {binary} from './kernel.js'

// Use only on the Canvas path. All offsets are bytes. Keep one immutable copy
// of each static mesh in the Wasm heap, also visible to the shadow baker.
export function kernel(g){
 if(!globalThis.WebAssembly)return null
 try{
  const {memory,__heap_base,begin,batch}=new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(binary),c=>c.charCodeAt(0)))).exports
  let top=+__heap_base
  function alloc(n){const p=top;top+=n*4;return p}
  const copies=[],tables=new Map(),draws=[]
  const copy=(array,update)=>{const ptr=alloc(array.length);copies.push({array,ptr,update});return ptr}
  function mesh(b){
   const args=[]
   for(const key of ['xyz','uv','norm','rgb']){
    args.push(copy(b[key],a=>{b[key]=a}))
   }
   const levels=g.tex[b.mat]
   if(!tables.has(levels)){
    const table=levels.flatMap(m=>[copy(m.data,a=>m.data=a),m.w,m.h])
    tables.set(levels,copy(Uint32Array.from(table)))
   }
   args.push(b.xyz.length,tables.get(levels),levels.length,Number(b.leaves||b.mat==='net')+(b.fine?2:0))
   draws.push([b,args])
  }
  g.land.batches.forEach(mesh);g.land.items.forEach(it=>it.map.forEach(mesh))
  const contact=copy(g.contact,a=>g.contact=a),light=alloc(2048*2048),uniforms=alloc(64)
  const capacity=1900000,rgba=alloc(capacity),depth=alloc(capacity)
  memory.grow(Math.ceil((top-memory.buffer.byteLength)/65536))
  for(const {array,ptr,update} of copies){
   const dest=new array.constructor(memory.buffer,ptr,array.length)
   dest.set(array);update?.(dest)
  }
  for(const [b,args] of draws){b.native=args;b.geo=null}
  const params=new Float32Array(memory.buffer,uniforms,64)
  let last
  return {
   buffers(n){
    if(n>capacity)return null
    return [new Uint32Array(memory.buffer,rgba,n),new Float32Array(memory.buffer,depth,n)]
   },
   setup(w,h,focal,fast,fog){
    const {cam:c,sun:s,shadow:a,camera}=g
    if(last!==a){new Float32Array(memory.buffer,light,a.map.length).set(a.map);last=a}
    params.set([c.x,c.y,c.z,s.x,s.y,s.z,g.warm,a.dx,a.dz,a.ox,a.oz,...fog])
    params.set(camera.matrixWorld.elements,16)
    params.set(camera.matrixWorldInverse.elements,32)
    begin(w,h,focal,rgba,depth,light,contact,uniforms,(fast?1:0)|(c.lamp?2:0)|(c.fire?4:0))
   },
   draw(b,m){
    if(m)params.set(m,48)
    const a=b.native
    batch(a[0],a[1],a[2],a[3],a[4],a[5],a[6],a[7],uniforms+(m?192:128))
   }
  }
 }catch(err){console.warn('Software kernel unavailable',err);return null}
}
