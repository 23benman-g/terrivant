import {datePT} from './rank.js'
export function performance(items){
 let won=0, lost=0, value=0, priced=0, pending=0
 for(const x of Object.values(items)){
  if(x.stage==='Won'){won++;if(x.won>0){value+=x.won;priced++}}
  if(x.stage==='Lost')lost++
  if(x.stage==='Submitted')pending++
 }
 return {won,lost,value,priced,pending,rate:won+lost?Math.round(100*won/(won+lost)):null}
}
export function agenda(rows,now){
 const today=datePT(now),out=[]
 for(const r of rows){
  if(r.follow)out.push({r,day:r.follow,label:r.follow<today?'Follow-up overdue':'Follow up',time:''})
  if(r.terminal||r.dateWarning||['Won','Lost'].includes(r.tracking?.stage))continue
  for(const e of r.events)if(Date.parse(e.date)>now)
   out.push({r,day:datePT(Date.parse(e.date)),time:e.date,label:e.label})
 }
 return out.sort((a,b)=>a.day.localeCompare(b.day)||(Date.parse(a.time)||0)-(Date.parse(b.time)||0))
}
export function activeRows(rows){
 const seen=new Set()
 return rows.filter(r=>{
  const id=r.signal&&r.source&&r.name?[r.source,r.city,r.name,r.ref||''].join('\n').toLowerCase().replace(/ +/g,' '):String(r.id)
  if(seen.has(id)&&!r.saved&&!r.tracking)return false
  seen.add(id);return true
 })
}
