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
