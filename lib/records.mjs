import {revisionDelta,catalogDeltas} from './project-updates.mjs'
import {fileWatch} from './document-watch.mjs'
import {catalogWatch} from './catalog-watch.mjs'
import {siteFor} from './field-review.mjs'
import {openRoutes,explorerWithRoutes} from './contractors.mjs'
import {trialRows} from './trial.mjs'
import {build,projects} from './discovery.mjs'
import {corrected} from './research.mjs'
import { readFileSync } from 'node:fs'
import { createDecipheriv } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { read,write,publishMonitor } from './store.mjs'
import { monitor,monitorEdition,districtNotice,retryCities,timedOutCities } from './monitor.mjs'
import {municipalRfp} from './municipal-rfps.mjs'
let snapshot
export function inventory(){
 if(snapshot)return snapshot
 const bytes=Buffer.concat([readFileSync('private/inventory.bin'),readFileSync('private/inventory.part2.bin')])
 const box=createDecipheriv('aes-256-gcm',Buffer.from(process.env.TV_CATALOG_V3,'hex'),bytes.subarray(0,12))
 box.setAuthTag(bytes.subarray(12,28))
 const opened=Buffer.concat([box.update(bytes.subarray(28)),box.final()])
 const data=JSON.parse(gunzipSync(opened))
 // Keep the legacy inventory scoped to the East Bay and link the regional map.
 data.html=data.html.replace('Find East Bay project explorer, check the public record and follow up with project teams.', 'Explore East and North Bay projects, check public records and find project teams.')
 data.js=data.js.replace('Find East Bay construction projects and the teams behind them.', 'Find East and North Bay construction projects and the teams behind them.')
  .replace('Coverage includes Contra Costa and Alameda counties.', 'This inventory covers Contra Costa and Alameda counties. <a href="/map?market=north">Open the North Bay map →</a>')
  .replace('<h2>East Bay, CA</h2>', '<h2>East Bay, CA</h2><a href="/map?market=north">View North Bay projects →</a>')
 // The sealed explorer predates separately selectable cluster labels.
 // Keep the count for nearby towns, and route the name straight to its city.
 data.js=data.js.replace(`'<b class="'+place+'">'+esc(txt)`,`'<b data-act="city:'+g.idx+'" class="'+place+'">'+esc(txt)`)
 // Only the server sees the private editorial dataset. A bad supplemental
 // release must never make the core project feed unavailable.
 try{
  if(process.env.TV_CONTRACTOR_LINKS_1)data.contractors=openRoutes(readFileSync('private/contractors.v1.bin'),process.env.TV_CONTRACTOR_LINKS_1)
  if(data.contractors){
   const rows=build(data,data.feed,{sources:[],records:[]},true).rows
   data.js=explorerWithRoutes(data.js,rows)
   data.contractors.mapReady=data.js.includes('"contractor":true')&&data.js.includes("sourceButton(p.bluebook,")
  }
 }catch{console.warn('Contractor supplement unavailable')}
 return snapshot=data
}
export async function reviewed(){
 const initial=inventory().feed
 const live=(await read('market/reviewed')).value
 return live?.revision>=initial.revision?corrected(live,inventory().corrections,inventory().enrichment):initial
}
export function active(feed){
 const rows=inventory().base.slice()
 for(const row of feed.rows)rows[row.id]=row
 return rows.filter(x=>x&&x.stage!=='Closed')
}
export function mapData(snap,feed,full=false,trial=false,picks){
 const {anchors}=snap,all=projects(snap,feed),areas=new Map()
 for(const r of all){
  const {city,id,name,type,stage,address}=r
  if(!areas.has(city))areas.set(city,{city,total:0,point:anchors[city],stages:{},...(full?{files:[]}:{})})
  const area=areas.get(city)
  area.total++
  const label=stage||'Stage unconfirmed'
  area.stages[label]=(area.stages[label]||0)+1
  if(full)area.files.push({id,name,type,stage,address,site:siteFor(r)})
 }
 const examples=trial?trialRows(all,picks):['27-11815-C','0672-6U6265'].map((ref,i)=>all.find(p=>p.ref===ref&&p.city===['Berkeley','Orinda'][i])).filter(Boolean)
 return {full,trial,active:all.length,regions:[...areas.values()],examples:examples.map(r=>{
  const {name,city,address,type,stage,ref,scope,source,publisher,date}=r
  return {id:r.id,name,city,address,site:siteFor(r),type,stage,ref,scope,source,publisher,date,bids:r.procurement||[],review:r.audit?.day,flag:r.audit?.flag||''}
 })}
}
export function preview(feed,full,trial=false,picks){return mapData(inventory(),feed,full,trial,picks)}
const pacificDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',dateStyle:'short'})
const dayMs=86400000
const fieldsToCheck=['address','phase','valuation','permitDay','walkRegistration','deadline','questions','summary','title','url','stage','ref','trade','city','agency','walk','meeting','attendance','addenda','estimate','disposition','eligibility','rule','quoteBasis','quoteEmail','ownerOpening','ownerRevision']
const reference=r=>r.ref&&r.source+'\n'+r.ref
function uniqueReferences(rows){
 const refs=new Map()
 for(const row of rows){
  const key=reference(row)
  if(key)refs.set(key,refs.has(key)?null:row.id)
 }
 return refs
}
function historyEntry(at,old,row,fields=[]){
 const {id,title,city,source,agency,trade,url,stage}=row||old
 const values=r=>Object.fromEntries(['deadline','stage',...fields].map(k=>[k,r?.[k]??'']))
 return {at,id,title,city,source,agency,trade,url,stage,fields,
  type:!old?'new':!row?'removed':'changed',before:values(old),after:values(row)}
}
function recentHistory(history,now){
 return (history||[]).filter(h=>Date.parse(h.at)>now-30*dayMs&&Date.parse(h.at)<=now).slice(0,500)
}
export function combine(last,next,at){
 const prior=new Map(last.records.map(r=>[r.id,r]))
 const incoming=new Map(next.records.map(r=>[r.id,r]))
 const previousRefs=uniqueReferences(prior.values()),nextRefs=uniqueReferences(incoming.values())
 const byName=new Map(last.sources.map(s=>[s.name,s]))
 const sources=next.sources.map(s=>({...s,lastSuccess:s.ok?at:byName.get(s.name)?.lastSuccess||null}))
 const healthy=new Set(sources.filter(s=>s.ok).map(s=>s.name))
 const changes=[]
 const records=[...incoming.values()].map(input=>{
  // Some board IDs include title text. Preserve a known ID on corrections
  // only for a unique contract reference within the same board.
  const ref=reference(input),candidate=previousRefs.get(ref)
  const row=!prior.has(input.id)&&candidate&&!incoming.has(candidate)&&nextRefs.get(ref)===input.id?
   {...input,id:candidate}:input
  const old=prior.get(row.id)
  prior.delete(row.id)
  // New meeting details are a baseline. Separating a virtual meeting
  // from a physical walk must not create a false reschedule notification.
  const baseline=row.attendanceChecked&&old&&!old.attendanceChecked
  const fields=old?fieldsToCheck.filter(k=>{
   if(baseline&&(['attendance','meeting'].includes(k)||k==='questions'&&!old.questions||
     k==='walk'&&row.meeting&&old.walk===row.meeting))return false
   return (row[k]||'')!==(old[k]||'')
  }):[]
  if(old?.instructionVersion&&row.instructionVersion&&old.instructionVersion!==row.instructionVersion)fields.push('instructions')
  for(const k of ['people','documents','team','tradeRequests','scopeClues'])if(old&&
    !(k==='documents'&&/^uc(?:bid|rfq|pre)-/.test(row.id)&&!old.revisionCheck&&!old.documents&&row.revisionCheck)&&
    JSON.stringify(old[k]||[])!==JSON.stringify(row[k]||[]))fields.push(k)
  if(old&&Array.isArray(row.holders)&&Array.isArray(old.holders)&&JSON.stringify(row.holders)!==JSON.stringify(old.holders))fields.push('planHolders')
  if(old&&JSON.stringify(row.package??null)!==JSON.stringify(old.package??null))fields.push('package')
  if(old&&'listedDate' in old&&(row.listedDate||'')!==old.listedDate)fields.push('listedDate')
  const delta=revisionDelta(old?.revisionCheck,row.revisionCheck)
  if(delta)for(const k of delta.fields)if(!fields.includes(k))fields.push(k)
  const changed=!old||fields.length>0
  // Establish a baseline on the first successful check of each source.
  const observed=old||byName.get(row.source)?.lastSuccess||byName.get(row.source)?.ok
  if(changed&&observed){
   const event=historyEntry(at,old,row,fields)
   if(delta){
    for(const k of delta.fields){
     event.before[k]=delta.before[k]||event.before[k]
     event.after[k]=delta.after[k]||event.after[k]
    }
    event.documentUrl=row.revisionCheck.url
   }
   changes.push(event)
  }
  const previousDeadline=old?.deadline!==row.deadline?old?.deadline:old?.previousDeadline
  return {...row,checkedAt:row.manualOnly?row.reviewedAt:at,changedAt:changed&&observed?at:old?.changedAt,
   previousDeadline:previousDeadline||undefined}
 })
 for(const old of prior.values()){
  if(healthy.has(old.source))changes.push(historyEntry(at,old,null))
  else records.push({...old,stale:true})
 }
 const history=recentHistory([...changes,...(last.history||[])],Date.parse(at))
 return {at,sources,records,history}
}
export function initial(){
 const snap=inventory().initial
 return combine({records:[],sources:[]},snap,snap.at)
}
export async function signals(){return (await read('market/monitor')).value||initial()}
// Keep the full scan time and untouched records unchanged. In particular a
// retry cannot renew a stale quote or make an unpolled source look current.
export function mergeCityRetry(last,next,at){
 const targets=new Set(next.sources.map(s=>s.name))
 const part=combine({...last,records:last.records.filter(r=>targets.has(r.source))},next,at)
 const changes=new Map(part.sources.map(s=>[s.name,s]))
 return {...last,municipalRetryAt:at,history:part.history,
  sources:last.sources.map(s=>changes.get(s.name)||s),
  records:[...last.records.filter(r=>!targets.has(r.source)),...part.records]}
}
export function cityRetryDue(latest,now=Date.now()){
 const age=now-Date.parse(latest.at)
 return age>=3*60000&&age<14*60000&&!latest.municipalRetryAt&&timedOutCities(latest.sources||[]).length>0
}
// An atomic lease limits fallback polls across parallel visitors and regions.
export async function checkFreshness({recoveryOnly=false}={}){
 const latest=await read('market/monitor')
 if(latest.value?.edition===monitorEdition&&Date.now()-Date.parse(latest.value.at)<35*60000){
  if(!cityRetryDue(latest.value))return
  const k='market/municipal-retry',lock=await read(k)
  if(lock.value?.scan===latest.value.at||!await write(k,{scan:latest.value.at},lock.revision))return
  const next=await retryCities(latest.value.sources,{previous:latest.value.records})
  const updated=mergeCityRetry(latest.value,next,new Date().toISOString())
  // A newer scheduler result always wins over this partial retry.
  await write('market/monitor',updated,latest.revision)
  return
 }
 if(recoveryOnly)return
 const key='market/poll-lease-'+monitorEdition,lease=await read(key)
 if(lease.value?.until>Date.now()||!await write(key,{until:Date.now()+300000},lease.revision))return
 await refresh('fallback')
}
export async function refresh(trigger='scheduler'){
 const key='market/monitor',current=await read(key)
 if(current.value?.edition===monitorEdition&&Date.now()-Date.parse(current.value.at)<5*60000)return current.value
 const last=current.value||initial()
 // Keep the optional per-project pass inside the existing 42 second poll.
 const otherChecks=async()=>{
  const signal=AbortSignal.timeout(27000)
  try{
   const doc=await reviewed()
   const {rows,count}=build(inventory(),doc,visible(last,true),true)
   return await Promise.all([catalogWatch({rows:rows.slice(0,count),previous:last.catalogChecks||{},signal}),
    fileWatch({rows,previous:last.fileChecks||{}}).catch(()=>last.fileChecks||{})])
  }catch{
   console.warn('Supplemental public notice check unavailable')
   return [Object.fromEntries(Object.entries(last.catalogChecks||{}).map(([id,r])=>[id,{...r,status:'failed'}])),last.fileChecks||{}]
  }
 }
 const [snapshot,[checks,fileChecks]]=await Promise.all([monitor({previous:last.records}),otherChecks()])
 const data=combine(last,snapshot,new Date().toISOString())
 data.fileChecks=fileChecks
 data.catalogChecks=catalogDeltas(last.catalogChecks||{},checks,data.at)
 data.edition=monitorEdition;data.trigger=trigger
 if(!await publishMonitor(data,current))return signals()
 return data
}
export function visible(data,full,now=Date.now()){
 const staleAt=at=>!(Date.parse(at)>now-dayMs&&Date.parse(at)<=now+60000)
 const expired=staleAt(data.at)
 const today=pacificDay.format(now)
 const staleIds=new Set()
 const records=data.records.map(m=>!m.stale&&!m.disputed?districtNotice(m,now):m).filter(r=>{
  if(r.deadline)return /T.*(?:Z|[+-]\d\d:\d\d)$/i.test(r.deadline)&&Date.parse(r.deadline)>now
  const listed=r.listedDate||r.summary?.match(/(?:Listed date|Listed opening|Anticipated advertisement) (20\d\d-\d\d-\d\d)/)?.[1]
  if(!listed||listed>today)return true
  if(listed!==today)return false
  // A date-only owner record can carry an earlier, separately verified
  // trade cutoff. Keep it until that time, without inventing an owner time.
  if(r.package||r.stage==='Sub-bids only')return true
  if(!r.adChecked||r.stale||expired||data.unavailable||staleAt(r.checkedAt||data.at)||r.disputed||r.disposition||r.addenda)return false
  return r.tradeRequests?.some(q=>q.primeSource===r.url&&!q.confirmOnly&&!q.checkYear&&Date.parse(q.quoteDeadline)>now&&
   Date.parse(q.quoteDeadline)<Date.parse(q.primeDeadline)&&pacificDay.format(Date.parse(q.primeDeadline))===listed)
 }).map(row=>{
  const stale=!!(row.stale||expired||data.unavailable||staleAt(row.checkedAt||data.at))
  if(stale)staleIds.add(row.id)
  else if(row.revisionCheck?.municipalRfp)row=municipalRfp(row,now)
  return full?{...row,stale}:{stage:row.stage,source:row.source,city:row.city,trade:row.trade,stale,
   deadline:row.deadline&&!stale&&!row.disputed&&!row.disposition?'timed':''}
 })
 const result={at:data.at,sources:data.sources,records,full,expired}
 if(full){
  if(data.fileChecks)result.fileChecks=data.fileChecks
  if(data.catalogChecks)result.catalogChecks=data.catalogChecks
  const down=new Set(data.sources.filter(s=>!s.ok).map(s=>s.name))
  const verified=new Set(records.filter(r=>!r.stale).map(r=>r.id))
  result.history=recentHistory(data.history,now).map(h=>({...h,
   stale:!!(expired||data.unavailable||staleIds.has(h.id)||(down.has(h.source)&&!verified.has(h.id)))}))
 }
 return result
}
