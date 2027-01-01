import {readFileSync} from 'node:fs'

// A sealed explorer still contains the original application code. Keep its
// records and access model intact, replacing only recognized map functions.
// Static paths let the function packager include these three local sources.
function section(script,begin,end,signatures){
 const start=script.indexOf(begin)
 if(start<0||script.indexOf(begin,start+begin.length)>=0)return
 const stop=script.indexOf(end,start+begin.length)
 if(stop<start||stop-start>13000)return
 const body=script.slice(start,stop)
 if(!body.trimEnd().endsWith('}')||!signatures.every(s=>body.includes(s)))return
 return {start,stop,body}
}
let blocks
function sources(){
 if(blocks)return blocks
 try{
  blocks=[
   [readFileSync(new URL('../member/market.js',import.meta.url),'utf8'),
    'function drawRegion(){','\nfunction visitCity(i){',['function visitCluster(idx){','paintKey','clusters','camera.x']],
   [readFileSync(new URL('../member/app.js',import.meta.url),'utf8'),
    'function zoomBy(factor,x=mapWidth/2,y=mapHeight/2,defer=false){','\nfunction selectJob(id,peek){',['function bindMap(fit=true){','touches.clear()','scheduleMap()']],
   [readFileSync(new URL('../member/street.js',import.meta.url),'utf8'),
    'function showStreet(j){','\nfunction startPin(j){',['function chooseStreet(id,pan){','streetRows','streetMap','pointFor(']]
  ].map(([file,begin,end,checks])=>({begin,end,checks,replacement:section(file,begin,end,checks)?.body}))
 }catch{blocks=[]}
 return blocks
}
export function withMemberMap(js){
 if(!js.includes('function drawRegion(){')||!js.includes('function showStreet(j){'))return js
 const edits=[]
 for(const {begin,end,checks,replacement} of sources()){
  const original=section(js,begin,end,checks)
  if(!replacement||!original)return js
  if(original.body!==replacement)edits.push({...original,replacement})
 }
 edits.sort((a,b)=>b.start-a.start)
 let last=js.length,result=''
 for(const edit of edits){
  if(edit.stop>last)return js
  result=edit.replacement+js.slice(edit.stop,last)+result
  last=edit.start
 }
 return edits.length?js.slice(0,last)+result:js
}
export function withMapCamera(html){
 const app='<script defer src="/api/explorer-js"></script>'
 if(!html.includes(app)||html.includes('/map-camera.js'))return html
 const assets='<link rel="stylesheet" href="/member-map.css?v=6"><script src="/map-camera.js?v=6" defer></script>'
 return html.replace(app,assets+app)
}
