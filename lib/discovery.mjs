import {coverageGaps,upcomingBid,heldSources} from './coverage-health.mjs'
import {applyNoticeClock,applySchedule,recoveredCountySource,catalogHistory,publicCheck,publicNoticesFor} from './project-updates.mjs'
import {reviewReason} from '../public/estimate-model.js'
import {attachFileUpdates} from './document-watch.mjs'
import {estimateScope} from '../public/estimate-scope.js'
import {fieldReview,applyReview,siteFor} from './field-review.mjs'
import {needsTime,packageCheck} from '../public/quote-inquiry.js'
import {contactType} from '../public/insights.js'
import {trialRows} from './trial.mjs'
import {documentedPrices} from './base-bids.mjs'
import {linkNorris} from './norris-bids.mjs'
import {mhContacts} from './mch-calendar.mjs'
import {boardLinks,boardTeams,localHelp} from './channel.mjs'
import {attachRoutes,routeStats} from './contractors.mjs'
import {contactsFor} from './research.mjs'
import {markets,marketOf} from '../public/markets.js'
import {classify,current,day,tradePricing} from '../public/rank.js'
import {specialties,specialtyEvidence} from './specialties.mjs'

export const sample=p=>(p.ref==='27-11815-C'&&p.city==='Berkeley')||(p.ref==='0672-6U6265'&&p.city==='Orinda')
export function projects(snap,feed){
 const rows=snap.base.map((r,id)=>({...r,id}))
 for(const r of feed.rows)rows[r.id]=r
 return rows.filter(r=>r&&r.stage!=='Closed')
}
function group(rows,key){
 const out=new Map()
 for(const r of rows){
  const id=key(r)
  if(!out.has(id))out.set(id,[])
  out.get(id).push(r)
 }
 return out
}
const cleanName=s=>String(s||'').toLowerCase().normalize('NFKC').replace(/[^a-z0-9]+/g,' ').trim()
function unique(list,key){
 const seen=new Set()
 return list.filter(c=>{const k=key(c);if(!k||seen.has(k))return false;seen.add(k);return true})
}
function primeContacts(snap,m){
 if(m.id?.startsWith('mhcalendar-'))return mhContacts(m)
 const firm=snap.primes?.find(c=>c.name===m.agency)
 if(!firm)return []
 return [{name:firm.name,role:'Company estimating office · confirm the specific package',phone:firm.phone,email:firm.email,source:m.url,contactSource:firm.source,listed:firm.checked}]
}
// Cal eProcure may ask a visitor to authenticate. Preserve the individual
// procurement file and surface the district listing used for the clock.
function listingSources(m){
 if(m.permit&&m.summary?.includes(' · filed · filed · '))return {...m,summary:m.summary.replace(' · filed · filed · ',' · filed · ')}
 if(!m.ownerBid||m.stale||!m.id.startsWith('nbdot-')||!/^04A\d{4}$/.test(m.ref)||
    m.url!=='https://caleprocure.ca.gov/event/2660/'+m.ref)return m
 const url='https://ccop.dot.ca.gov/onestopshop/4'
 const docs=(m.documents||[]).filter(d=>d.url!==url)
 return {...m,verifiedCalendar:url,documents:[{url,label:'Caltrans District 4 calendar · find '+m.ref},...docs]}
}
export function build(snap,feed,watch,full,now=Date.now()){
 const all=projects(snap,feed)
 const ids=boardLinks(snap,all,watch)
 linkNorris(ids,watch.records,now)
 const boards=group(watch.records,r=>ids[r.id])
 const changes=[]
 for(const check of feed.checks){
  if(!current(check.at,now,30))continue
  const bids=new Set(check.bidChanges||[])
  for(const id of new Set([...(check.changed||[]),...bids])){
   changes.push({project:id,at:check.at,label:bids.has(id)?'Procurement updated':'Project record updated'})
  }
 }
 // Only project-linked evidence is attached to the two public examples.
 const linked=group(changes,h=>h.project)
 const ledger=group(watch.history||[],h=>ids[h.id]??h.id)
 const firms=group(snap.evidence,f=>f.projectId)
 const enrich=(notes,activity,at)=>{
  const atTime=notes.map(e=>e.recordedAt).filter(d=>current(d,now,30)).sort().pop()
  return [...(atTime?[{project:at,at:atTime,label:notes.some(f=>f.quoteDeadline&&!f.historic)?'Trade quote cutoff documented':'Project team records updated'}]:[]),...activity].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
 }
 const examples=['27-11815-C','0672-6U6265'].map(ref=>all.find(p=>sample(p)&&p.ref===ref)).filter(Boolean)
 const data=(full?all:examples).map(p=>{
  const {id,name,city,address,stage,source,type,scope,publisher,date,ref,county}=p
  const old=snap.enrichment[id]
  const match=old&&old.name===name&&old.city===city&&old.address===address&&old.source===source
  const info=match?old:{}
  const bids=p.procurement||info.procurement||[]
  const activity=full?boards.get(id)||[]:[]
  const notes=match?firms.get(id)||[]:[]
  const {review:research,people,firms:holderTeams}=boardTeams(activity,notes,watch)
  const help=full?localHelp(p,bids):{}
  const permitted=!bids.some(b=>b.restrictedContact)
  const team=[
   ...research,...(permitted?holderTeams:[]),
   ...bids.filter(b=>b.firm).map(b=>({name:b.firm,role:b.kind==='award'?'Awarded contractor':b.kind==='results'?'Named in results':'Named in notice',source:b.source,asOf:b.date||b.checked,note:b.note,amount:b.amount,amountLabel:b.amountLabel})),
   ...(info.firms||[]).map(f=>({...f,asOf:f.date})),
   ...(info.contacts||[]).filter(c=>!c.historic&&c.category==='Builder').map(f=>({...f,asOf:f.listed}))
  ]
  const original=contactsFor([...(help.people||[]).filter(c=>c.verifiedRole),...research.filter(f=>f.phone||f.email||f.person),...bids.filter(b=>b.contact).map(b=>({...b.contact,source:b.contact.source||b.source,listed:b.checked})),...(info.contacts||[]),...team.slice(research.length).filter(f=>f.phone||f.email),...(help.people||[]).filter(c=>!c.verifiedRole),...(permitted?people:[])])
  const {team:linkedTeam,contacts}=attachRoutes(match?snap.contractors:null,p,team,original,bids)
  const result={id,name,city,address,stage,source,type,scope,publisher,date,ref,county,bids,boards:activity,
   contacts,office:!contacts.some(c=>!c.historic&&(c.phone||c.email))?help.office:undefined,firms:unique(linkedTeam.filter(c=>!c.individual),c=>[cleanName(c.name),c.role,c.person,c.quoteDeadline,c.role==='Bidder'?c.note:''].join('/')),
   review:p.audit?.day||info.review?.day,warning:p.audit?.flag||info.review?.blocked&&'Review source unavailable'||'',
   ...specialtyEvidence(p,info)}
  const recent=ledger.get(id)||[]
  const {extra,changes:revisions}=catalogHistory(feed,watch,result,now)
  const evidence=full?{boards:activity,history:recent}:publicNoticesFor(result,boards.get(id)||[],recent)
  result.boards=evidence.boards
  result.changes=enrich(research,[...revisions,...evidence.history,...(linked.get(id)||[])],id)
  if(extra&&!result.boards.some(m=>!m.stale&&m.revisionCheck&&(m.url===extra.url||m.revisionCheck.url===extra.url||m.revisionCheck.kind==='register'&&m.revisionCheck.status==='checked')))result.catalogCheck=publicCheck(extra)
  if(!p.audit?.flag&&info.review?.blocked&&recoveredCountySource(result.bids,result.boards,now)){
   result.warning=''
   result.scheduleOnlyReview=true
  }
  applySchedule(result,result.boards,evidence.history,now)
  if(result.catalogCheck)applyNoticeClock(result,extra,now)
  return result
 })
 const sectors=[...new Set(all.map(p=>p.type).filter(Boolean))].sort()
 const cities=[...new Set(all.map(p=>p.city))].sort()
 const trades=new Set(['General construction',...Object.keys(specialties)])
 for(const r of Object.values(snap.enrichment))for(const k of [...r.trades,...r.suggested])trades.add(k)
 const count=data.length
 if(full){
  for(const input of boards.get(undefined)||[]){
   const m=listingSources(input)
   const prime=m.stage==='Prime bid date', pack=m.package
   if(m.trade)trades.add(m.trade)
   const possible=pack?['Tile','Flooring','Drywall','Acoustical ceilings','Millwork & finish carpentry','Doors & hardware','Glazing','Painting','Waterproofing']:[]
   for(const t of possible)trades.add(t)
   const reference=snap.initial?.records.find(r=>r.id===m.id)
   const evidence=reference&&['source','ref','title','city'].every(k=>reference[k]===m[k])?firms.get(m.id)||[]:[]
   const extra=boardTeams([m],evidence,watch)
   if(m.city&&!cities.includes(m.city)&&!m.city.includes('/'))cities.push(m.city)
   const notes=extra.review
   data.push({id:m.id,signal:true,...(m.market?{market:m.market}:{}),...(m.address?{address:m.address}:{}),city:m.city,stage:m.stage,type:m.stage==='Developer listing'?'Multifamily':m.stage,source:m.url,name:m.title,scope:m.summary,publisher:m.agency||m.source,
    ref:m.ref,...(pack?{package:pack}:{}),...specialtyEvidence({name:m.permit?'':m.title,city:m.city,source:m.url,scope:m.summary,type:m.stage==='Developer listing'?'Multifamily':m.stage,...(!m.stale&&m.checkedAt&&(!m.listedDate||m.invitation||m.reviewed||m.detail?.at)?{audit:{day:m.checkedAt.slice(0,10)}}:{})},m.partner?{trades:[m.trade],clues:[{trade:m.trade,term:'Contractor invitation reviewed '+m.reviewedOn,source:m.url}]}:pack?{trades:[m.trade],suggested:possible,clues:[{trade:m.trade,term:'Advertised finish package',source:m.url}]}:{suggested:m.trade?[m.trade]:[]}),bids:[],boards:[m],changes:enrich(evidence,ledger.get(m.id)||[],m.id),contacts:contactsFor([...extra.people,...notes.filter(e=>e.phone||e.email||e.person),...(prime?primeContacts(snap,m):[]),...(pack?.contacts||[])]),
    firms:[...extra.firms,...notes.filter(e=>!e.individual),...(prime?[{name:m.agency,source:m.url,role:'Prime schedule',asOf:m.checkedAt,note:m.summary}]:[]),...(pack?[{name:pack.firm,role:'Awarded design-build contractor',source:pack.award,additionalSource:m.url,note:'County contract record names design-builder; the invitation requests trade bids.'}]:[])]})
  }
 }
 for(const item of data){
  if(item.signal&&(item.boards[0]?.northPlan||item.boards[0]?.regionalPlan)&&!sectors.includes(item.type))sectors.push(item.type)
  documentedPrices(item);applyReview(item,fieldReview(),now);attachFileUpdates(item,watch,now)}
 for(const item of data)for(const t of [...item.trades,...item.suggested])trades.add(t)
 return {full,...(full?{companyContacts:fieldReview().teams}:{}),at:watch.at,healthy:watch.sources.filter(x=>x.ok).length,sourceCount:watch.sources.length,total:all.length,count,
  rows:data,sectors,cities:cities.sort(),trades:[...trades].sort(),revision:feed.revision,history:full?(watch.history||[]).map(h=>({...h,project:ids[h.id]??h.id})):[]}
}
export function layers(snap,feed,now=Date.now(),trade="",exact=false,access={},watch={records:[],sources:[]}){
 const totals=new Map(),examples={},byId={}
 const work=build(snap,feed,watch,true,now)
 const included=new Set(access.trial?trialRows(work.rows,access.picks):[])
 for(const item of work.rows.slice(0,work.count)){
  const r=classify(item,now)
  const names=[]
  if(trade&&(r.trades.includes(trade)||!exact&&r.suggested.includes(trade)))names.push("trade")
  if(r.early)names.push('early')
  if(r.status==='award')names.push('awarded')
  if(r.bids.some(b=>b.status==='open'))names.push('bids')
  if(r.bids.some(b=>b.source&&(b.contact?.email||b.contact?.phone)))names.push('contacts')
  if(r.changes.some(h=>current(h.at,now)))names.push('changes')
  if(r.stage==='Construction')names.push('construction')
  if(sample(r)||included.has(item))examples[r.ref]=names
  if(access.full||included.has(item))byId[item.id]=names
  if(!totals.has(r.city))totals.set(r.city,{city:r.city,...(trade?{trade:0}:{}),early:0,awarded:0,bids:0,changes:0,contacts:0,construction:0})
  for(const k of names)totals.get(r.city)[k]++
 }
 return {cities:[...totals.values()],examples,trades:work.trades,regional:tradeCoverage(work.rows.slice(0,work.count)),...(access.full?{byId}:access.trial?{trialById:byId}:{})}
}

// Daily review rows without a separate board item can also qualify for the
// existing opt-in mailer. Use real change timestamps and no implied due time.
export function reviewedAlerts(snap,feed,watch,now){
 const items=build(snap,feed,watch,true,now).rows
 const updates=[]
 for(const item of items){
  if(item.firms.some(f=>f.quoteDeadline)){
   for(const f of classify(item,now).requests){
    const board=f.verifiedOn?item.boards.find(m=>m.id===f.verifiedOn&&!m.stale):null
    const verified=board?.checkedAt||f.recordedAt
    if(f.invitation||!f.quoteDeadline||!current(verified,now,1))continue
    updates.push({id:'quote-'+item.id+'-'+cleanName(f.name),city:item.city,title:item.name,url:f.source,agency:f.name,
     stage:f.priceProposal?'Subcontract · attendance required':'Trade quote requested',trade:item.trades.join(' '),deadline:f.quoteDeadline,checkedAt:verified,changedAt:board?.changedAt||f.recordedAt,summary:[f.eligibility,f.note].filter(Boolean).join(' ')})
   }
  }
  if(item.signal||item.boards.length||!item.source)continue
  const change=item.changes.find(h=>h.label&&current(h.at,now,1))
  if(!change)continue
  const r=classify(item,now)
  if(r.dateWarning||!['open','qualification','restricted','early','forecast','planning'].includes(r.status))continue
  const next=r.events[0]
  updates.push({id:'reviewed-'+item.id,city:item.city,title:item.name,url:item.source,agency:item.publisher,
   stage:next?.label||item.stage,trade:item.trades.join(' '),deadline:next?.date||'',checkedAt:change.at,changedAt:change.at,
   summary:(r.early?'Early planning record. ':'')+(item.scope||'')})
 }
 return updates
}

export function validPursuits(items){
 if(!items||typeof items!=='object'||Array.isArray(items)||Object.keys(items).length>400)return false
 return Object.entries(items).every(([id,x])=>/^(?:[0-9]{1,6}|[a-z][a-z0-9]*-[a-f0-9]{20})$/.test(id)&&
  x&&Object.keys(x).every(k=>['stage','qty','low','high','unit','memo','follow','won','trade','started','submitted','awarded','cutoffs'].includes(k))&&
  (x.trade===undefined||typeof x.trade==='string'&&x.trade.length<=90&&!/[<>\x00-\x1f]/.test(x.trade))&&
  ['started','submitted','awarded'].every(k=>x[k]===undefined||x[k]===''||typeof x[k]==='string'&&/^20\d\d-\d\d-\d\d$/.test(x[k])&&Number.isFinite(Date.parse(x[k]))&&new Date(x[k]).toISOString().slice(0,10)===x[k])&&
  (x.cutoffs===undefined||Array.isArray(x.cutoffs)&&x.cutoffs.length<=40&&x.cutoffs.every(t=>typeof t==='string'&&t.length<35&&/^20\d\d-\d\d-\d\dT.*(Z|[-+]\d\d:\d\d)$/.test(t)&&Number.isFinite(Date.parse(t))))&&
  (x.memo===undefined||typeof x.memo==='string'&&x.memo.length<=600&&!/[\x00-\x08\x0b-\x1f]/.test(x.memo))&&
  (x.follow===undefined||x.follow===''||typeof x.follow==='string'&&/^20\d\d-\d\d-\d\d$/.test(x.follow)&&Number.isFinite(Date.parse(x.follow))&&new Date(x.follow).toISOString().startsWith(x.follow))&&
  (x.won===undefined||Number.isFinite(x.won)&&x.won>=0&&x.won<=1e12)&&
  ['Watching','Contacted','Bidding','Submitted','Won','Lost'].includes(x.stage)&&
  ['unit','sq ft','linear ft','sq yd','hour','lot'].includes(x.unit)&&
  [x.qty,x.low,x.high].every(v=>Number.isFinite(v)&&v>=0&&v<=1e8)&&
  x.high>=x.low&&x.qty*x.high<=1e12&&(!x.qty&&!x.low&&!x.high||x.qty>0&&x.low>0))
}
export function validSettings(value,now=Date.now()){
 const safe=(s,n)=>typeof s==='string'&&s.length<=n&&!/[<>\x00-\x1f]/.test(s)
 return !!value&&Object.keys(value).every(k=>['trade','city','sector','exact','mode','saved','following','reviewedAt','configured','pursuits'].includes(k))&&
  (value.pursuits===undefined||validPursuits(value.pursuits))&&
  ['trade','city','sector'].every(k=>safe(value[k],90))&&typeof value.exact==='boolean'&&typeof value.configured==='boolean'&&
  ['all','early','bids'].includes(value.mode)&&Number.isSafeInteger(value.reviewedAt)&&value.reviewedAt>=0&&value.reviewedAt<=now+day&&
  Array.isArray(value.saved)&&value.saved.length<=1500&&value.saved.every(s=>safe(s,80)&&/^[a-z0-9-]+$/.test(s))&&
  Array.isArray(value.following)&&value.following.length<=250&&value.following.every(s=>safe(s,240))
}

// Expose aggregate trade coverage to preview visitors without project IDs,
// addresses, contact information or private company names.
export function tradeCoverage(rows){
 const counts=new Map()
 for(const r of rows){
  for(const [group,values] of [['published',r.trades],['possible',r.suggested]]){
   for(const trade of new Set(values)){
    if(group==='possible'&&r.trades.includes(trade))continue
    if(!counts.has(trade))counts.set(trade,{published:0,possible:0})
    counts.get(trade)[group]++
   }
  }
 }
 return Object.fromEntries(counts)
}

// Aggregate figures only. Board-only opportunities stay separate from catalog projects.
// Mutually exclusive counts for the main catalog. A directory entry is a
// path to a person, never evidence that this person is assigned to the job.
export function contactCoverage(catalog){
 const stats={referralOnly:0,reportOnly:0,otherPublishedContacts:0,noPublishedContact:0}
 for(const r of catalog){
  const contacts=r.contacts.filter(c=>!c.historic&&!c.portalOnly&&(c.phone||c.email))
  if(!contacts.length)stats.noPublishedContact++
  else if(contacts.every(c=>c.programReferral))stats.referralOnly++
  else if(contacts.every(c=>c.programReferral||c.reportContact||c.nameMatch))stats.reportOnly++
  else stats.otherPublishedContacts++
 }
 return stats
}
const classifiedPricing=(rows,now)=>rows.filter(r=>r.package||r.firms.some(f=>f.role==='Soliciting quotes')).map(r=>classify(r,now))
const verifiedCount=timed=>timed.reduce((n,r)=>n+tradePricing(r).quotes.length,0)
// Count actionable deliveries. Two primes asking for the same job are
// separate recipients. We never present this total as unique construction jobs.
export function marketSummary(rows,now=Date.now(),priced=classifiedPricing(rows,now)){
 const blank=()=>({cutoffs:0,week:0,portal:0,notice:0,lead:0,files:0,byTrade:Object.create(null)})
 const total=blank(),groups=new Map(markets.map(([code])=>[code,blank()]))
 for(const entry of priced){
  const r=tradePricing(entry)
  if(!r.quotes.length)continue
  const group=groups.get(marketOf(r))
  for(const point of [total,group].filter(Boolean)){
   point.files++
   for(const q of r.quotes){
    const firm=r.requests.find(f=>f.source===q.url&&Date.parse(f.quoteDeadline)===Date.parse(q.date))
    const basis=firm?.quoteBasis
    point.cutoffs++
    for(const trade of new Set(r.trades||[])){
     // Count only evidence for a current request, not previously awarded scopes.
     const clues=(r.clues||[]).filter(c=>c.trade===trade)
     if(!clues.some(c=>!c.historic&&!/^Closed work package/i.test(c.term)))continue
     const t=point.byTrade[trade]??={count:0,week:0}
     t.count++
     if(Date.parse(q.date)<=now+7*86400000)t.week++
    }
    if(Date.parse(q.date)<=now+7*86400000)point.week++
    point[basis==='portal'||basis==='lead'?basis:'notice']++
   }
  }
 }
 return {total,regions:Object.fromEntries(groups)}
}
export const marketQuoteCount=(rows,now=Date.now())=>verifiedCount(classifiedPricing(rows,now))
export function coverage(snap,feed,watch,now=Date.now()){
 const {rows,count}=build(snap,feed,watch,true,now)
 const catalog=rows.slice(0,count),timed=classifiedPricing(rows,now)
 const countRole=role=>catalog.reduce((n,p)=>n+new Set(p.firms.filter(c=>c.role===role).map(c=>cleanName(c.name))).size,0)
 const routes=rows=>rows.filter(r=>r.contacts.some(c=>!c.historic&&(c.email||c.phone))).length
 const contactBreakdown=contactCoverage(catalog)
 const linked=watch.records.filter(r=>!r.stale&&r.detail?.at)
 const staff=linked.filter(r=>r.id.startsWith('berkplan-')).flatMap(r=>r.people||[])
 const extra=catalog.flatMap(r=>r.contacts.filter(c=>c.verifiedRole))
 const leads=rows.filter(r=>!r.bids.some(b=>b.restrictedContact)).flatMap(r=>r.contacts.map(c=>({...c,project:r.id,kind:contactType(c)})))
 const people=kind=>new Set(leads.filter(c=>c.kind===kind).map(c=>cleanName(c.person))).size
 const leadProjects=kind=>new Set(leads.filter(c=>c.kind===kind).map(c=>c.project)).size
 const named=new Set(leads.filter(c=>['Project lead','Company lead'].includes(c.kind)).map(c=>cleanName(c.person)))
 const direct=new Set(leads.filter(c=>!c.identityReviewed&&['Project lead','Company lead'].includes(c.kind)).map(c=>cleanName(c.person)))
 const dots=catalog.map(r=>siteFor(r)).filter(Boolean)
 const staffBook=Object.values(fieldReview().teams||{}).flat()
 const watched=r=>r.boards.some(m=>!m.stale&&!m.partner&&!m.manualOnly&&current(m.checkedAt,now,1))
 const checks=r=>[r.catalogCheck,...r.boards.filter(m=>!m.stale).map(m=>m.revisionCheck)].filter(Boolean)
 const reviewed=c=>['checked','partial'].includes(c.status)&&current(c.at,now,1)
 const checked=c=>!c.priorRound&&reviewed(c)
 const allFiles=catalog.map(r=>({r,b:watched(r),c:checks(r)}))
 const scheduled=allFiles.filter(({r})=>r.bids.some(b=>upcomingBid(b,now)))
 const estimates={bySource:coverageGaps(allFiles,now),futureBidNotices:scheduled.filter(({c})=>c.some(checked)).length,fileMetadataChecks:Object.values(watch.fileChecks||{}).filter(v=>!v.failed&&current(v.at,now,1)).length,futureBidFiles:scheduled.length,
  heldBySource:heldSources(scheduled.map(({r})=>classify(r,now))),
  futureBidConflicts:scheduled.filter(({c,r})=>c.some(x=>x.conflict)||classify(r,now).dateWarning).length,
  futureBidPdfGaps:scheduled.filter(({r})=>r.fileIncomplete).length,
  futureBidMonitored:scheduled.filter(({b,c})=>b||c.some(checked)).length,
  futureBidRegisters:scheduled.filter(({c})=>c.some(x=>checked(x)&&!x.conflict&&x.status==='checked'&&x.kind==='register')).length,
  reviewQueue:allFiles.filter(({r})=>reviewReason(classify(r,now),now)).length,
  checklists:catalog.filter(r=>estimateScope(r).items.length>=3).length,
  monitored:allFiles.filter(({b,c})=>b||c.some(checked)).length,
  liveBidFiles:allFiles.filter(({r,b,c})=>r.bids.length&&(b||c.some(checked))).length,
  publicNoticeChecks:allFiles.filter(({c})=>c.some(checked)).length,
  historicalRegisters:allFiles.filter(({c})=>c.some(x=>reviewed(x)&&x.priorRound&&x.kind==='register')).length,
  registers:allFiles.filter(({c})=>c.some(x=>checked(x)&&!x.conflict&&x.status==='checked'&&x.kind==='register')).length,
  failed:allFiles.filter(({c})=>c.some(x=>x.status==='failed')).length,
  boardChecklists:rows.slice(count).filter(r=>estimateScope(r).items.length>=3).length,
  boardNotices:rows.slice(count).filter(r=>checks(r).some(checked)).length}
 const activeBoard=watch.records.filter(m=>!m.stale&&!m.disputed&&!m.disposition)
 const regionalSources={
  permitSites:activeBoard.filter(m=>m.permit).length,
  withPermitCompany:activeBoard.filter(m=>m.permit&&m.team?.length).length,
  withPermitContractor:activeBoard.filter(m=>m.permit&&m.team?.some(t=>t.role==='Contractor on permit')).length,
  unavailableTeams:activeBoard.filter(m=>m.permit&&m.permitTeamsUnavailable).length,
  sjDesign:activeBoard.filter(m=>m.id.startsWith('sjdesign-')).length,
  northHolders:activeBoard.filter(m=>m.market==='north'||m.market==='delta').reduce((n,m)=>n+(m.holders?.length||0),0),
  openAgencyRequests:activeBoard.filter(m=>m.agencyDay).length,
  walkRegistrations:activeBoard.filter(m=>Date.parse(m.walkRegistration)>now).length
 }
 return {estimates,regionalSources,siteAddresses:dots.filter(s=>s.kind!==2).length,siteParcels:dots.filter(s=>s.kind===2).length,
   companyStaff:new Set(staffBook.map(c=>cleanName(c.person))).size,
   filingContactProjects:catalog.filter(r=>r.contacts.some(c=>c.filingContact&&!c.historic&&!c.nameMatch)).length,
   walkContacts:catalog.reduce((n,r)=>n+r.contacts.filter(c=>c.walkAttendee&&!c.historic).length,0),
   fieldScopeLinks:rows.reduce((n,r)=>n+r.clues.filter(c=>c.fieldReview).length,0),fieldScopeFiles:rows.filter(r=>r.clues.some(c=>c.fieldReview)).length,
   fieldQuantities:rows.reduce((n,r)=>n+r.clues.filter(c=>c.quantity).length,0),
   reviewedLeadNames:new Set(leads.filter(c=>c.fieldReview&&['Project lead','Company lead'].includes(c.kind)).map(c=>cleanName(c.person))).size,
   projectLeadNames:people('Project lead'),companyLeadNames:people('Company lead'),projectLeadFiles:leadProjects('Project lead'),companyLeadFiles:leadProjects('Company lead'),
   uniqueLeads:named.size,leadsFromExistingContacts:named.size-direct.size,
   reviewedIdentities:leads.filter(c=>c.identityReviewed).length,
   restoredAssignments:leads.filter(c=>c.identityReviewed&&c.kind==='Project lead').length,
   restoredLeadNames:new Set(leads.filter(c=>c.identityReviewed&&c.kind==='Project lead').map(c=>cleanName(c.person))).size,
   reviewedContacts:extra.length,reviewedProjects:catalog.filter(r=>r.contacts.some(c=>c.verifiedRole)).length,
  namedRecords:extra.filter(c=>c.projectNamed).length,reviewedReferrals:extra.filter(c=>c.office).length,
  linkedQuotes:timed.flatMap(r=>r.requests).filter(f=>f.verifiedOn&&f.quoteDeadline).length,developerProjects:rows.filter(r=>r.boards.some(m=>m.developerURL||m.id.startsWith('saha-'))).length,linkedPages:linked.length,linkedFailures:watch.records.filter(r=>r.detail?.failed).length,projectStaffEntries:staff.length,projectStaffNames:new Set(staff.map(c=>c.person)).size,
  baseBids:catalog.reduce((n,r)=>n+r.firms.filter(f=>f.packageTrade).length,0),
  boardWithContact:routes(rows.slice(count)),contractors:{...routeStats(catalog),mapReady:!!snap.contractors?.mapReady},withContact:routes(catalog),...contactBreakdown,departmentReferrals:catalog.filter(r=>r.office).length,
  planRoomContacts:rows.reduce((sum,r)=>sum+r.boards.reduce((n,m)=>n+(!m.stale?m.holders?.length||0:0),0),0),
  datedListings:rows.filter(r=>r.boards.some(m=>!m.stale&&m.listedDate&&!m.deadline&&m.source?.endsWith('· plan service'))).length,
  noticesWithDocuments:rows.filter(r=>r.boards.some(m=>!m.stale&&m.documents?.length)).length,
  noticeContacts:rows.reduce((sum,r)=>sum+r.boards.reduce((n,m)=>n+(!m.stale?m.people?.length||0:0),0),0),withBid:catalog.filter(r=>r.bids.length).length,
  bidders:countRole('Bidder'),planHolders:countRole('Plan holder'),
  bidProjects:catalog.filter(r=>r.firms.some(c=>c.role==='Bidder')).length,
  conflictingTradeRequests:timed.reduce((n,r)=>n+r.requests.filter(f=>f.checkYear&&!f.quoteDeadline).length,0),
  verifiedTradeCutoffs:verifiedCount(timed),marketSummary:marketSummary(rows,now,timed),
  delayedSources:watch.sources.filter(s=>!s.ok).map(s=>{
   try{return [new URL(s.url).hostname,/^HTTP [0-9]{3}$|^Source timeout$|^Response too large$/.test(s.error)?s.error:'Check delayed']}
   catch{return ['Public listing','Check delayed']}
  }),
  pricingProjects:timed.filter(r=>r.quotes.length).length,
  restrictedProposals:timed.reduce((n,r)=>n+r.requests.filter(f=>f.priceProposal||f.priorAttendance).length,0),
  roomConfirmations:timed.reduce((n,r)=>n+r.requests.filter(f=>f.tradeReview).length,0),
  conflictingPackages:timed.filter(r=>packageCheck(r,now)).length,
  openTimeChecks:timed.filter(r=>packageCheck(r,now)||r.requests.some(f=>needsTime(r,f))).length,
  openTimeFirms:timed.reduce((n,r)=>n+(packageCheck(r,now)?1:0)+new Set(r.requests.filter(f=>needsTime(r,f)).map(f=>cleanName(f.name))).size,0),
  seekingQuotes:timed.filter(r=>r.requests.length).length,
  catalogCutoffs:timed.filter(r=>!r.signal).reduce((s,r)=>s+r.quotes.length,0),
  tradePackages:rows.filter(r=>['package','scheduled'].includes(classify(r,now).status)).length,
  boardCutoffs:timed.filter(r=>r.signal).reduce((s,r)=>s+r.quotes.length,0),
  corrections:feed.rows.filter(p=>p.procurement?.some(b=>snap.corrections?.some(f=>f.id===p.id&&b.note===f.fields.note))).length}
}
