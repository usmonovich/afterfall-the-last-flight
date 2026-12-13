const key='afterfall.the-last-flight.'
export const initial=(mode=1)=>({version:1,mode,x:0,z:4,yaw:0,pitch:-.09,ground:0,hour:7.5,day:1,health:100,food:56,water:48,stamina:100,fire:false,lamp:false,flags:{},items:{},wood:0,berries:0,fish:0,meat:0,harvest:0,time:0,times:[0,0,0,0,0,0],hero:'',arrows:0})
const added=['fish','meat','arrows']
export function validate(data){
 if(!data||data.version!==1||![0,1,2].includes(data.mode))return null
 // Keys added after the first release may be missing from older saves; they start at zero.
 for(let [key,value] of Object.entries(initial())){
  if(added.includes(key)&&data[key]===undefined)continue
  if(typeof value==='number'&&!Number.isFinite(data[key]))return null
  if(typeof value==='boolean'&&typeof data[key]!=='boolean')return null
 }
 if(!Array.isArray(data.times)||![5,6].includes(data.times.length)||!data.times.every(Number.isFinite)||!data.flags||!data.items||typeof data.flags!=='object'||typeof data.items!=='object')return null
 if(data.x< -112||data.x>245||data.z< -125||data.z>329||data.ground< -16||data.ground>48||data.hour<0||data.hour>=24||data.health<=0||data.health>100)return null
 if(data.flags.shelter&&!data.items.shelter)return null
 for(const a of Object.values(data.items))if(!Array.isArray(a)||a.length!==5||!a.every(Number.isFinite)||a.some(v=>Math.abs(v)>1e5))return null
 const bike=Array.isArray(data.bike)&&data.bike.length===3&&data.bike.every(Number.isFinite)&&Math.abs(data.bike[0])<300&&Math.abs(data.bike[1])<400?data.bike:undefined
 // The chosen character ('f' or 'm'); older saves have none and ask once when loaded.
 const hero=data.hero==='f'||data.hero==='m'?data.hero:''
 // Saves from before the flight chapter count five chapters; the sixth starts at zero.
 const times=data.times.length===5?[...data.times,0]:data.times
 return {...initial(),...data,times,bike,hero}
}
export function get(slot='auto'){
 try{return validate(JSON.parse(localStorage.getItem(key+slot)))}catch{return null}
}
export const latest=()=>get()||get('bak1')||get('bak2')
export function put(slot,data){
 if(!validate(data))return false
 try{
  const old=get(slot)
  if(old&&(slot!=='auto'||Date.now()-Number(get('bak1')?.date||0)>30000)){
   const last=get('bak1')
   if(last)localStorage.setItem(key+'bak2',JSON.stringify(last))
   localStorage.setItem(key+'bak1',JSON.stringify(old))
  }
  localStorage.setItem(key+slot,JSON.stringify({...data,date:Date.now()}));return true
 }catch{return false}
}
export function readPrefs(defaults){
 try{const s=JSON.parse(localStorage.getItem(key+'options')||'{}')
  for(let k in defaults)if(typeof defaults[k]===typeof s[k])defaults[k]=s[k]
 }catch{}
 return defaults
}
export function prefs(opts){try{localStorage.setItem(key+'options',JSON.stringify(opts))}catch{}}

