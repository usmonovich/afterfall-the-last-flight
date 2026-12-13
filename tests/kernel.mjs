import assert from 'node:assert/strict'
import {kernel} from '../dist/software.js'
const flat=Float32Array.from.bind(Float32Array)
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
function triangle(z,mat){
 return {xyz:flat([-1,-1,z,1,-1,z,0,1,z]),rgb:new Float32Array(9).fill(1),
  uv:flat([0,0,1,0,.5,1]),norm:flat([0,1,0,0,1,0,0,1,0]),mat}
}
const opaque=triangle(-2,'red'),far=triangle(-3,'blue'),transparent=triangle(-1,'hole')
const behind=triangle(1,'blue'),cut=triangle(-2,'blue');cut.xyz[8]=.1
function texture(color){return [{w:2,h:2,data:new Uint32Array(4).fill(color)}]}
const g={
 land:{batches:[opaque,far,transparent,behind,cut],items:[]},
 tex:{red:texture(0xff0000ff),blue:texture(0xffff0000),hole:texture(0)},
 contact:new Uint32Array(1024*1024).fill(255),
 camera:{matrixWorld:{elements:identity},matrixWorldInverse:{elements:identity}},
 shadow:{map:new Float32Array(2048*2048).fill(-12),ox:64,oz:64,dx:0,dz:0},
 sun:{x:0,y:1,z:0},cam:{x:0,y:0,z:0},warm:.5
}
const software=kernel(g)
assert(software)
const [rgba,depth]=software.buffers(64*64)
const at=32*64+32
software.setup(64,64,32,false,[100,100,100])
software.draw(behind)
assert(!depth.some(Boolean))
software.draw(far)
assert((rgba[at]>>16&255)>200)
software.draw(opaque);software.draw(transparent);software.draw(far)
assert.equal(depth[at],.5)
assert((rgba[at]&255)>200)
assert.equal(depth[0],0)
depth.fill(0)
software.draw(cut)
assert(depth.some(v=>v>.5))
assert(depth.every(v=>Number.isFinite(v)&&v>=0&&v<23))
console.log('WebAssembly projection, occlusion, alpha and clipping passed')
