// Stamp all module imports with the same release ID, including lazy imports.
// Files stay under the original Pages subdirectory and the save key is unchanged.
import {cpSync,readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
const hash=createHash('sha256')
for(const name of readdirSync('dist',{recursive:true,withFileTypes:true}).filter(e=>e.isFile()).map(e=>e.parentPath+'/'+e.name).sort()){
 hash.update(name).update(readFileSync(name))
}
const revision=hash.digest('hex').slice(0,16)
cpSync('dist','build',{recursive:true})
for(const f of readdirSync('build')){
 if(!/\.(?:js|html|css)$/.test(f)||f==='three.js')continue
 const path='build/'+f
 let src=readFileSync(path,'utf8')
 if(f.endsWith('.js'))src=src.replace(/(\.\/[\w-]+\.js|\.webp)(?=['"])/g,'$1?v='+revision)
 if(f.endsWith('.html'))src=src.replace(/(href|src)="([^"#]+\.(?:webp|css|svg|js))"/g,'$1="$2?v='+revision+'"')
 if(f.endsWith('.css'))src=src.replace(/url\(([^)]+)\)/g,'url($1?v='+revision+')')
 writeFileSync(path,src)
}
console.log('Pages release '+revision)
