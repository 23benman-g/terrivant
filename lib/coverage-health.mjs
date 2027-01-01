// Public totals are separated from per-issuer diagnostics. No customer,
// project, URL path, query string, or contact appears in the health report.
import {watchStatus} from './catalog-watch.mjs'
import {current} from '../public/rank.js'
export const upcomingBid=(bid,now)=>['open','restricted','qualification'].includes(bid.kind)&&Date.parse(bid.due)>now
const station=s=>{
 try{
  const u=new URL(s)
  if(u.protocol!=='https:'||u.username||u.password||u.port)return 'other'
  const host=u.hostname.replace(/^www\./,'')
  if(!/^[a-z0-9.-]{3,64}\.(?:gov|edu|org|us|net|com)$/.test(host))return 'other'
  return host+(/\.pdf$/i.test(u.pathname)?' (PDF)':/\/projects\/\d+\/(?:details|addenda)\//.test(u.pathname)?' (plan room)':'')
 }catch{return 'other'}
}
export function coverageGaps(files,now){
 const types=new Map()
 const count=(issue,link)=>{
  const name=issue+' · '+station(link)
  types.set(name,(types.get(name)||0)+1)
 }
 for(const {r,b,c} of files){
  if(r.partner||r.boards?.some(m=>m.partner))continue
  const live=c.filter(x=>!x.priorRound&&['checked','partial'].includes(x.status)&&current(x.at,now,1))
  for(const x of c)if(x.status==='failed'){
   const board=x.url?.startsWith('https://www.contracosta.ca.gov/')?
    (/bidid=/i.test(x.url)?' · bid posting':' · public works')+(r.bids.some(v=>v.due)?' · dated':' · undated'):''
   count('Check failed'+(x.failure?' ('+x.failure+')':'')+board,x.url)
  }
  const open=r.bids.filter(bid=>upcomingBid(bid,now))
  if(!open.length)continue
  if(!b&&!live.length){
   const status=watchStatus(r,now)
   count('Unmonitored'+(status?' ('+status+')':''),open[0].source||r.source)
   continue
  }
  if(!live.some(x=>x.kind==='register'&&x.status==='checked'&&!x.conflict))count(live.length?live.some(x=>x.backup)?'Calendar fallback ('+(live.find(x=>x.backup).reason||'notice')+')':'Notice only':'Board only',live[0]?.url||open[0].source||r.source)
 }
 return Object.fromEntries([...types].sort())
}

// Reasons come from fixed UI categories. Do not emit raw publisher text.
export function heldSources(rows){
 const counts=new Map()
 for(const row of rows){
  const reason=row.dateWarning
  if(!reason||row.partner||row.boards?.some(b=>b.partner))continue
  const group=/^Board and project/.test(reason)?'Board time':
   /site visit/.test(reason)?'Milestone':
   /disagree|conflicting/.test(reason)?'Issuer disagreement':
   /removed|status changed/.test(reason)?'Status':
   /changed/.test(reason)?'Revised date':
   /review incomplete/.test(reason)?row.warning==='Review source unavailable'?'Source availability':row.warning?'Editorial review':'Listing detail':
   /document check/.test(reason)?'Document review':'Timing'
  const key=group+' · '+station(row.bids?.[0]?.source||row.source)
  counts.set(key,(counts.get(key)||0)+1)
 }
 return Object.fromEntries([...counts].sort())
}
