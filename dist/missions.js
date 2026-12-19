import {initial} from './saves.js'
import {goals,names,boundaries,side,routeEpisodes,extra,lateEpisodes,nature,goalChapter,chapter} from './story.js'

// Saves predating the character selector still have a position and story progress.
// Showing a character choice must never trigger the opening sequence for those saves.
export const missionStart=saved=>({data:saved??initial(),fresh:saved==null})

const all=[...goals,...extra,...Object.values(side).flat(),...nature]
export const groups=names.map((_,j)=>j<3?goals.slice(boundaries[j],boundaries[j+1]):
 side[j]||(lateEpisodes[j]||routeEpisodes[j]).map(id=>all.find(g=>g[0]===id))).concat([nature])
export const groupOf=id=>groups.findIndex(list=>list.some(g=>g[0]===id))
export function unlocked(j,s){
 if(side[j]||j===names.length)return true
 const need=j<3?j:j<13?3:goalChapter(goals.findIndex(g=>g[0]===groups[j][0][0]))
 return chapter(s)>=need
}
export const practice={taxi:'taxi',takeoff:'roll',circuit:'roll',landing:'final',flyover:'roll',depart:'roll',arrive:'wind'}

// The marker uses the same optical centre and vertical field of view as the 3D camera.
// Clamp the pointer to the safe rectangle, with an explicit turn cue behind the player.
export function project(cam,[x,y,z],aspect){
 const dx=x-cam.x,dy=y-cam.y,dz=z-cam.z,Y=cam.yaw,P=cam.pitch
 const f=dx*Math.sin(Y)-dz*Math.cos(Y),r=dx*Math.cos(Y)+dz*Math.sin(Y)
 const d=f*Math.cos(P)+dy*Math.sin(P),u=dy*Math.cos(P)-f*Math.sin(P)
 const focal=50/Math.tan(cam.fov*Math.PI/360)
 let a=d<=0?(r<0?-100:100):r*focal/(aspect*d),b=d<=0?0:-u*focal/d
 const edge=Math.max(1,Math.abs(a)/40,Math.abs(b)/28)
 return {x:50+a/edge,y:50+b/edge,distance:Math.round(Math.hypot(dx,dy,dz)),angle:edge>1?Math.atan2(b,a*aspect):null}
}

// Most goals start on foot. A rehearsal is isolated from the story if the player has
// already played that objective, or if it would need items/flags the player hasn't earned.
const prerequisites={
 night:['water','food'],cook:['fire'],repair:['battery','altimeter','wingtip'],engine:['repair'],
 taxi:['engine','repair','clear0','clear1','clear2'],takeoff:['taxi','repair','engine','clear0','clear1','clear2'],
 circuit:['takeoff'],landing:['takeoff'],flyover:['landing'],refuel:['fuel0','fuel1','fuel2','landing'],
 pack:['landing'],radio:['landing'],inspect:['landing'],forecast:['landing'],corridor:['landing'],
 route:['landing','corridor','forecast','refuel'],workshop:['aurora'],instruments:['repair','theory'],
 depart:['pack','radio','refuel'],arrive:['depart'],reunite:['arrive'],survivors:['reunite'],
 rest:['mend','food','water'],herd:['tracks'],lynx:['predator'],fish:['rod'],hunt:['bow'],deer:['bow']
}
export function rehearsal(id,s){
 if(!unlocked(groupOf(id),s)||s.flags[id]||prerequisites[id]?.some(k=>!s.flags[k]))return true
 if(['cover','storm','warm','survivors','reunite','arrive','circuit','landing','flyover','depart'].includes(id))return true
 if(['shelter','mend','bow','fire'].includes(id)&&s.wood<(id==='fire'?1:id==='bow'?2:3))return true
 if(['cook','pack','larder'].includes(id)&&s.berries+s.fish+s.meat<(id==='cook'?1:id==='pack'?3:5))return true
 if(id==='food'&&s.day===s.harvest)return true
 return false
}
export function exerciseData(id,hero){
 const s=initial(0)
 s.hero=hero||'m'
 for(const key of prerequisites[id]||[])s.flags[key]=true
 if(['shelter','fire','mend','bow'].includes(id))s.wood=3
 if(['cook','larder','pack'].includes(id))s.berries=5
 if(['cook','warm'].includes(id))s.fire=true
 if(['hunt','deer'].includes(id))s.arrows=8
 if(['cover','storm'].includes(id)){s.day=2;s.hour=15}
 if(id==='warm')s.wet=75
 if(id==='lynx')s.hour=7
 if(id==='night'||id==='rest')s.hour=19
 if(['refuel','engine','radio','inspect','instruments'].includes(id))s.flags.repair=true
 if(id==='radio')s.flags.engine=true
 return s
}
export const goalLabel=id=>all.find(g=>g[0]===id)?.[1]
