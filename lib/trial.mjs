// Fixed across devices, sessions, and filters. A closed project leaves an
// empty slot rather than silently unlocking a different record.
const selection=[
 [589,'Berkeley','27-11815-C'], [601,'Orinda','0672-6U6265'],
 [567,'Pleasant Hill','Project 01-24'], [585,'San Leandro','RFPQ 23068'],
 [588,'Richmond','135-2505'], [598,'Emeryville','19594A'],
 [605,'Brentwood','0672-6D9M03'], [608,'Discovery Bay','0672-6U2128'],
 [610,'Antioch','0662-6R4166'], [611,'Walnut Creek','2182']
]
export const trialLimit=selection.length
// Pick once at claim time. Bind each slot to a stable project identity.
export function selectTrial(rows,trade='',city='',now=Date.now()){
 const examples=trialRows(rows).slice(0,2).filter(r=>selection.slice(0,2).some(a=>a[0]===r.id))
 const rest=rows.filter(r=>Number.isInteger(r.id)&&r.stage!=='Closed'&&!examples.includes(r))
 const ranked=rest.map(r=>{
  const direct=!!trade&&r.trades.includes(trade),near=!!city&&r.city===city
  const inferred=!!trade&&!direct&&r.suggested.includes(trade)
  const active=classify(r,now)
  const score=Number(direct)*160+Number(near)*60+Number(inferred)*20+
    Number(active.quotes.length>0)*35+Number(active.requests.length>0)*15+
    Number(active.events.length>0)*14+Number(r.contacts.some(c=>c.projectNamed&&!c.historic))*6+
    Number(!r.warning)*4-Number(['closed','cancelled','rejected','stale','results','award'].includes(active.status))*220
  return {r,score}
 }).sort((a,b)=>b.score-a.score||b.r.id-a.r.id)
 return [...examples,...ranked.slice(0,8).map(x=>x.r)].map(r=>[r.id,r.city,String(r.ref||''),r.name,r.source])
}
import {classify} from '../public/rank.js'
export function trialRows(rows,picks=selection){
 const byId=new Map(rows.filter(r=>!r.signal&&r.stage!=='Closed').map(r=>[r.id,r]))
 if(!Array.isArray(picks))return []
 return picks.slice(0,trialLimit).map(([id,city,ref,name,source])=>{
  const r=byId.get(id)
  return r?.city===city&&String(r.ref||'')===ref&&(!name||name===r.name)&&(!source||source===r.source)?r:null
 }).filter(Boolean)
}
export function trialWork(work,picks){
 const rows=trialRows(work.rows,picks),ids=new Set(rows.map(r=>r.id))
 return {full:false,trial:true,trialLimit,rows,count:rows.length,total:work.total,at:work.at,healthy:work.healthy,
  sourceCount:work.sourceCount,revision:work.revision,cities:work.cities,trades:work.trades,sectors:work.sectors,
  history:work.history.filter(h=>ids.has(h.project))}
}
export function trialAlerts(workRows,records,picks){
 const rows=trialRows(workRows,picks)
 const board=new Set(rows.flatMap(r=>r.boards.map(b=>b.id)))
 return records.filter(r=>board.has(r.id)||rows.some(p=>r.id==='reviewed-'+p.id||r.id?.startsWith('quote-'+p.id+'-')))
}

// Mailbox equivalence is used for trial claims only. Never merge sessions,
// profiles, billing accounts or project data belonging to different logins.
export function mailbox(address){
 const [local,domain]=address.trim().toLowerCase().split('@')
 if(domain==='gmail.com'||domain==='googlemail.com')return local.split('+')[0].replaceAll('.','')+'@gmail.com'
 if(['outlook.com','hotmail.com','live.com','icloud.com','proton.me','protonmail.com'].includes(domain))return local.split('+')[0]+'@'+domain
 return null
}
