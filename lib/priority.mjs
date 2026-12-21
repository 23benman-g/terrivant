import {createHash} from 'node:crypto'
import {classify,current,day} from '../public/rank.js'
import {trialRows} from './trial.mjs'
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
export function urgentEvents(rows,account,saved,now){
 const out=new Map(),since=Math.max(account.since||now,now-day)
 const live=t=>Date.parse(t)>since&&Date.parse(t)<=now
 const list=account.trial?trialRows(rows,account.picks):rows
 for(const raw of list){
  const watching=saved.has(String(raw.id))
  if(!watching&&(account.city&&!raw.city.split(/\s*[/,;|]\s*/).includes(account.city)||account.trade&&!raw.trades.includes(account.trade)&&!raw.boards.some(m=>m.trade===account.trade)))continue
  const r=classify(raw,now)
  if(r.dateWarning||['closed','stale','award','rejected','cancelled'].includes(r.status))continue
  const push=(type,url,deadline,detail,key)=>{
   if(!/^https:\/\//.test(url)||deadline&&Date.parse(deadline)<=now)return
   const id=hash([r.id,key,deadline])
   out.set(id,{id,title:r.name,city:r.city,agency:r.publisher,stage:type,deadline,url,summary:detail,
     checkedAt:new Date(now).toISOString(),changedAt:new Date(now).toISOString(),trade:r.trades.join(' ')})
  }
  const recent=r.boards.filter(b=>!b.stale&&!b.disputed&&!b.disposition&&current(b.checkedAt,now,b.partner?7:1))
  for(const q of r.requests){
   if(!q.quoteDeadline)continue
   const origin=recent.find(m=>m.id===q.verifiedOn||m.url===q.source||m.tradeRequests?.some(e=>e.source===q.source))
   if(!origin&&!current(q.recordedAt,now,1))continue
   const due=Date.parse(q.quoteDeadline)
   const changed=origin?.previousDeadline&&live(origin.changedAt)&&origin.invitation&&origin.url===q.source&&Date.parse(origin.previousDeadline)!==due
   const first=live(origin?.published)||live(q.recordedAt)||live(origin?.changedAt)
   const soon=due>now&&due<=now+2*day
   if(changed||soon||first)push(changed?'Quote deadline changed':soon?'Quote due within 48 hours':'Trade request updated',
    q.source,q.quoteDeadline,q.eligibility||'Submit to '+q.name+'. Review scope and eligibility in the invitation.',[q.name,changed?'revision':soon?'48h':'request'])
  }
  for(const m of recent){
   if(m.invitation){
    if(watching&&live(m.changedAt)&&!r.requests.some(q=>q.source===m.url&&q.quoteDeadline))
     push('Saved project updated',m.url,'','Check the invitation for changes and confirm the trade cutoff.',[m.id,m.changedAt])
    continue
   }
   const update=live(m.changedAt)
   const moved=update&&m.previousDeadline&&m.deadline&&Date.parse(m.previousDeadline)!==Date.parse(m.deadline)
   const soon=m.deadline&&Date.parse(m.deadline)<=now+2*day&&Date.parse(m.deadline)>now
   if(moved||soon||watching&&update)push(moved?'Board deadline changed':soon?'Board deadline within 48 hours':'Saved project updated',m.url,m.deadline||'',
    'Review the issuer’s notice and addenda. Confirm the separate trade cutoff.',[m.id,moved?m.changedAt:soon?'48h':m.changedAt])
  }
  if(watching){
   for(const c of r.changes.filter(c=>live(c.at)&&c.type!=='removed'&&!recent.some(b=>b.id===c.id)))push('Saved project updated',r.source,'','Review the latest project record and source.',c.at)
  }
  for(const f of r.firms)if(!f.historic&&f.role==='Bidder'&&live(f.recordedAt||f.asOf))push('New bidder listed',f.source,'',f.name+' is listed in a bid record. Check the current status.',[f.name,f.recordedAt||f.asOf])
 }
 return [...out.values()].sort((a,b)=>(Date.parse(a.deadline)||Infinity)-(Date.parse(b.deadline)||Infinity)||a.id.localeCompare(b.id))
}
export async function notifyPriority({accounts,rows,now,read,write,deliver}){
 const stats={sent:0,failed:0,skipped:0}
 for(const a of accounts){
  const settings='alerts/'+a.id,key='priority/'+a.id
  const [state,pref,finder,profile]=await Promise.all([read(key),read(settings),read('finder/'+a.id),a.trial?{}:read('workspace/'+a.id)])
  if(!a.priority||!pref.value?.priority||pref.value.since!==a.since||pref.value.email!==a.email)continue
  const saved=new Set([...(finder.value?.settings?.saved||[]),...(profile.value?.profile?.eastBay?.saved||[])].map(String))
  const receipts=Object.fromEntries(Object.entries(state.value||{}).filter(([,at])=>at>now-8*day))
  const batch=urgentEvents(rows,a,saved,now).filter(e=>!receipts[e.id]).slice(0,8)
  if(!batch.length){stats.skipped++;continue}
  // Identical event IDs keep retries safe if the mail provider accepted a message before a storage conflict.
  const result=await deliver({accounts:[{...a,enabled:true,urgent:hash(batch.map(x=>x.id)),trialRecords:batch,lastDay:null}],records:batch,now,
   mark:()=>write(key,{...receipts,...Object.fromEntries(batch.map(x=>[x.id,now]))},state.revision)})
  stats.sent+=result.sent
  stats.failed+=result.failed+result.unmarked
  stats.skipped+=result.skipped
 }
 return stats
}
