import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {world} from '../dist/land.js'
for(const f of readdirSync('dist')){
 if(f.endsWith('.js'))execFileSync(process.execPath,['--check','dist/'+f])
}
for(const f of ['index.html','style.css']){
 for(const [,p] of readFileSync('dist/'+f,'utf8').matchAll(/(?:src="|href="|url\()([^#")]+)[")]/g)){
  assert(!p.startsWith('/')&&existsSync('dist/'+p),'Invalid path '+p)
 }
}
const game=world({},()=>{})
let triangles=0
for(const b of game.batches.values()){
 assert(b.xyz.every(Number.isFinite))
 triangles+=b.xyz.length/9
 assert(b.uv.length===b.xyz.length*2/3&&b.rgb.length===b.xyz.length)
}
console.log(triangles+' static triangles, '+game.solid.length+' collision boxes')
assert(game.items.length>=40&&triangles>200000)

