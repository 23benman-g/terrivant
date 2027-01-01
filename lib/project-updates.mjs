// One project, one source identity. A change in an index is evidence to
// check the issuer, never permission to invent a subcontract deadline.
import {current} from '../public/rank.js'
import {watchIdentity} from './catalog-watch.mjs'

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const stamp=t=>typeof t==='string'&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(t)&&Number.isFinite(Date.parse(t))
const live=(r,now)=>r&&!r.stale&&!r.disputed&&!r.disposition&&!r.manualOnly&&!r.detail?.failed&&current(r.checkedAt,now,1)
const safe=s=>typeof s==='string'&&/^https:\/\/[^/@\s]+(?:\/|$)/i.test(s)
const clean=v=>[...new Set((v||[]).filter(s=>typeof s==='string'&&s.trim()).map(s=>s.trim().slice(0,120)))].sort().slice(0,18)
const revisionFields=r=>({addenda:clean(r?.labels).join(', '),noticeDates:clean(r?.dateHints).join(' · ')})
const successful=r=>r?.signature&&['checked','partial'].includes(r.status)
export function revisionDelta(before,after){
 if(!before?.signature||!successful(after)||before.url!==after.url||before.signature===after.signature)return
 const a=revisionFields(before),b=revisionFields(after)
 const fields=[]
 if(a.noticeDates!==b.noticeDates)fields.push('noticeDates')
 if(a.addenda!==b.addenda||!fields.length||!same(before.documents,after.documents))fields.push('addenda')
 return {before:a,after:b,fields}
}
// Secondary checks rotate across sources independently. A failed fetch
// keeps the last successful evidence and must not register a deletion.
export function catalogDeltas(previous,next,at){
 for(const [id,value] of Object.entries(next)){
  const prior=previous[id]
  if(!prior||prior.identity!==value.identity)continue
  const delta=revisionDelta(prior,value)
  const past=(prior.changes||[]).filter(h=>current(h.at,Date.parse(at),30))
  if(delta)past.unshift({type:'changed',at,url:value.url,project:Number(id),...delta})
  if(past.length)value.changes=past.slice(0,12)
 }
 return next
}
const identity=p=>JSON.stringify([p.id,p.city,p.ref||'',p.name])
function summaries(p){
 return (p.procurement||[]).map(b=>({
  ref:b.ref||p.ref||'',source:b.source,deadline:b.due||'',walk:b.walk||'',questions:b.questions||'',
  addenda:clean([b.addenda,...(b.documents||[]).filter(d=>/addend|amendment/i.test(d.title||d.label)).map(d=>d.url)]).join(' '),
  stage:b.kind||''
 }))
}
// Keep concise deltas for the signed catalog feed too. Avoid attaching a
// previous project’s schedule to a reused slot or another procurement.
export function feedChanges(previous,doc,at){
 const prior=new Map(previous.rows.map(p=>[identity(p),p]))
 const out=(previous.estimateHistory||[]).filter(h=>current(h.at,Date.parse(at),30))
 for(const row of doc.rows){
  const key=identity(row),old=prior.get(key)
  if(!old||!row.procurement||!old.procurement)continue
  const earlier=summaries(old),later=summaries(row)
  for(const item of later){
   const match=r=>r.source===item.source&&r.ref===item.ref
   if(!safe(item.source)||earlier.filter(match).length!==1||later.filter(match).length!==1)continue
   const prev=earlier.find(match)
   const fields=['deadline','questions','walk','addenda','stage'].filter(k=>prev[k]!==item[k])
   if(!fields.length)continue
   const values=r=>Object.fromEntries(fields.map(k=>[k,k==='addenda'?'':r[k]]))
   out.unshift({key,project:row.id,url:item.source,at,type:'changed',fields,before:values(prev),after:values(item)})
  }
 }
 return out.slice(0,500)
}
export function catalogHistory(feed,watch,row,now){
 const entry=watch.catalogChecks?.[row.id]
 const extra=entry&&entry.identity===watchIdentity(row)?entry:null
 const changes=(feed.estimateHistory||[]).filter(h=>h.key===identity(row)).map(({key,...h})=>h)
 return {extra,changes:[...changes,...(extra?.changes||[])].filter(h=>current(h.at,now,30)).map(h=>({...h,local:true}))}
}
export function bindNotice(matches,candidates,m){
 if(!m.url||m.partner||m.invitation||m.package||matches[m.id]!=null)return
 const id=candidates.get(m.url)
 // Restrict to public project-specific detail URLs. A shared procurement
 // index, same city or similar title alone must never match a project.
 if(id!=null&&/^https:\/\/(?:(?:www\.)?cccplanroom\.com\/projects\/\d+\/details\/|berkeleyca\.gov\/doing-business\/working-city\/bid-proposal-opportunities\/[^/?#]+|(?:www\.)?alamedaca\.gov\/.+\/[^/?#]+|[^/]+\.gov\/[Bb]ids?\.aspx\?.*\b[Bb][Ii][Dd][Ii][Dd]=\d+)/.test(m.url))matches[m.id]=id
}
const official=m=>/^(?:berk-|ccc-|bd\d+-|alameda-)/.test(m.id)&&/^https:\/\/(?:(?:www\.)?cccplanroom\.com\/projects\/\d+\/details\/|berkeleyca\.gov\/doing-business\/working-city\/bid-proposal-opportunities\/|(?:www\.)?alamedaca\.gov\/)/.test(m.url)
function sameIssuer(b,m){
 const campus=/^uc(?:bid|rfq|pre)-/.test(m.id)&&m.url===b.source&&
  /^https:\/\/capitalstrategies\.berkeley\.edu\/(?:current-bids|rfq|prequalifications)$/.test(m.url)
 if(campus)return !!b.ref&&m.ref===b.ref&&m.revisionCheck?.noticeDeadline===m.deadline
 return official(m)&&safe(m.url)&&m.url===b.source&&(!m.ref||!b.ref||m.ref===b.ref)
}
// A verified replacement must actually follow a matching old deadline.
// An unexplained discrepancy stays a conflict in classify(), as before.
export function applyNoticeClock(row,check,now){
 if(!check||row.signal||row.warning||row.bids.length!==1||!current(check.at,now,1)||
   check.status!=='checked'||check.conflict||check.backup||check.priorRound||!stamp(check.noticeDeadline))return
 const [bid]=row.bids
 if(!['open','restricted','qualification'].includes(bid.kind)||!stamp(bid.due)||bid.conflictBoard||
   !bid.source||/malformed time|time unconfirmed|conflicting times/i.test(bid.note||''))return
 const due=check.noticeDeadline
 if(Date.parse(bid.due)===Date.parse(due)){
  row.bids=[{...bid,clockChecked:check.at}]
  row.noticeClock=true
  return
 }
 if(check.baselineDue!==bid.due||Date.parse(due)<=now||row.boards.some(m=>!m.stale&&!m.invitation&&
   (m.disputed||m.disposition||m.deadline&&Date.parse(m.deadline)!==Date.parse(due)))){
  row.catalogCheck.conflict=true
  return
 }
 row.bids=[{...bid,due,originalDue:bid.due,clockChecked:check.at,
  note:'The issuer changed the bid deadline. Confirm the current terms and any required meetings.'}]
 row.noticeClock=true
 if(bid.walk||bid.questions)row.milestoneUnconfirmed=true
}
// Recheck a previously unreachable county source against the agency's
// current index AND matching detail. A manual flag is a separate review.
// Limit the restored evidence to the schedule, never contacts or scope.
export function recoveredCountySource(bids,boards,now){
 if(bids.length!==1)return false
 const [b]=bids
 if(!/^https:\/\/www\.cccplanroom\.com\/projects\/(?:2384|2386|2388)\/details\/[a-z0-9-]+$/.test(b.source)||
   !stamp(b.due)||Date.parse(b.due)<=now||b.conflictBoard||!['open','restricted','qualification'].includes(b.kind))return false
 const matching=boards.filter(m=>!m.stale&&!m.invitation&&m.url===b.source)
 if(matching.length!==1)return false
 const [m]=matching,c=m.revisionCheck
 if(!live(m,now)||!sameIssuer(b,m)||!m.id.startsWith('ccc-')||!m.attendanceChecked||!m.attendance||
    !stamp(m.deadline)||Date.parse(b.due)!==Date.parse(m.deadline)||!stamp(m.walk||m.meeting)||
    !c||c.status!=='partial'||c.kind!=='notice'||c.conflict||c.url!==m.url||
    c.labels?.length||!current(c.at,now,1)||!m.documents?.some(d=>d.label==='Specifications'))return false
 if(b.walk&&Date.parse(b.walk)!==Date.parse(m.walk||m.meeting))return false
 if(b.questions&&Date.parse(b.questions)!==Date.parse(m.questions))return false
 return !boards.some(x=>!x.stale&&!x.invitation&&(x.disputed||x.disposition||x.deadline&&Date.parse(x.deadline)!==Date.parse(b.due)))
}
// County project 135-2505. The Dec 30 addendum explicitly replaces
// Jan 13 with Jan 27 and corroborates the signed Dec 18, 2026 walk.
// The notice table has the wrong walk year. Apply this review only while
// the current public register, sign-in sheet and exact closing still match.
const shelterURL='https://www.cccplanroom.com/projects/2381/details/brookside-cottages-emergency-sleeping-shelters-project-no-135-2505'
const shelterFile='https://www.cccplanroom.com/download/source/2381/8410/26260'
function shelterReview(row,boards,now){
 const [b]=row.bids
 if(b.source!==shelterURL||b.ref!=='135-2505'||!['open','restricted'].includes(b.kind)||b.conflictBoard||
   row.warning&&row.warning!=='Review source unavailable'||/malformed time|time unconfirmed|conflicting times/i.test(b.note||''))return
 const due='2027-01-27T14:00:00-08:00',prior='2027-01-13T14:00:00-08:00'
 const walk='2026-12-18T10:00:00-08:00',questions='2026-12-22T14:00:00-08:00'
 if(Date.parse(due)<=now||![prior,due].some(d=>Date.parse(b.due)===Date.parse(d))||
   b.walk&&Date.parse(b.walk)!==Date.parse(walk)||b.questions&&Date.parse(b.questions)!==Date.parse(questions))return
 const direct=boards.filter(m=>!m.stale&&!m.invitation&&m.url===shelterURL)
 if(direct.length!==1||boards.some(m=>!m.stale&&!m.invitation&&m.deadline&&m.deadline!==due))return
 const m=direct[0],c=m.revisionCheck
 if(!live(m,now)||m.deadline!==due||m.walk&&m.walk!==walk||
    m.walkSheet!=='https://www.cccplanroom.com/preview/document/2381/26224'||
    !m.title?.includes('135-2505')||!m.eligibility?.includes('Mandatory')||
    !current(c?.at,now,1)||c.status!=='checked'||c.kind!=='register'||c.conflict||
    c.url!==shelterURL||c.signature!=='67c7fe48a815b154223f18cf'||!same(c.labels,['Addendum 1']))return
 const terms='Addendum 1 moved the county bid to January 27. Acknowledge it by number and date (December 30, 2026) on bid form 00 41 13, item 9. Check the register for RFI responses before finalizing quantities.'
 const visit='The signed sheet and Addendum 1 confirm the mandatory walk was December 18, 2026. Check the prime’s attendance and get a separate trade cutoff.'
 row.boards=boards.map(x=>x===m?{...x,walk,attendance:visit,documents:[{url:shelterFile,label:'Addendum 1 · county PDF'},...(x.documents||[])]}:x)
 row.bids=[{...b,kind:'restricted',due,walk,clockChecked:m.checkedAt,reviewedAddendum:terms,addenda:shelterFile,
  ...(Date.parse(b.due)===Date.parse(prior)?{originalDue:b.due}:{}),note:terms+' '+visit}]
 if(row.warning==='Review source unavailable')row.warning=''
 return true
}
export function applySchedule(row,boards,history,now){
 if(row.bids.length===1&&!row.signal&&shelterReview(row,boards,now))return
 if(row.bids.length!==1||row.signal||row.warning)return
 const [bid]=row.bids
 if(!['open','restricted'].includes(bid.kind)||!stamp(bid.due)||bid.conflictBoard||/conflicting times|time unconfirmed|malformed time/i.test(bid.note||''))return
 const direct=boards.filter(m=>live(m,now)&&!m.invitation&&sameIssuer(bid,m)&&stamp(m.deadline)&&Date.parse(m.deadline)>now)
 if(direct.length!==1)return
 const [m]=direct
 if(m.revisionCheck?.status==='failed'||m.revisionCheck?.conflict)return
 if(boards.some(x=>!x.stale&&!x.invitation&&x.deadline&&Date.parse(x.deadline)!==Date.parse(m.deadline)))return
 const changed=Date.parse(m.deadline)!==Date.parse(bid.due)
 const edits=history.filter(h=>h.id===m.id&&(!h.url||h.url===m.url)&&!h.stale&&current(h.at,now,30)&&
   Date.parse(h.at)>Date.parse(bid.checked)&&Date.parse(h.at)<=Date.parse(m.checkedAt)).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))
 // A walk or questions cutoff can move while the closing time stays fixed.
 // Never guess that a missing milestone was cancelled, or treat a newly
 // mentioned board visit as proof of a mandatory site walk.
 function follows(field,start){
  let value=Date.parse(start)
  for(const h of edits.filter(h=>h.fields?.includes(field))){
   if(!stamp(h.before?.[field])||!stamp(h.after?.[field])||Date.parse(h.before[field])!==value)return false
   value=Date.parse(h.after[field])
  }
  return value===Date.parse(m[field])
 }
 if(changed&&!follows('deadline',bid.due))return
 // Keep the original editorial check date. Only renew the published clock.
 const next={...bid,due:m.deadline,clockChecked:m.checkedAt}
 if(changed){
  next.originalDue=bid.due
  next.note='The issuer changed the bid deadline. Check the latest documents for revised terms and eligibility.'
  delete next.walk
  delete next.questions
 }
 for(const k of ['walk','questions']){
  if(!bid[k])continue
  if(!m[k]){
   // Extending the bid alone cannot lift a mandatory attendance restriction.
   if((changed&&k==='walk')||edits.some(h=>h.fields?.includes(k)&&Date.parse(h.before?.[k])===Date.parse(bid[k])))row.milestoneUnconfirmed=true
   continue
  }
  if(stamp(bid[k])&&stamp(m[k])&&Date.parse(m[k])<=Date.parse(m.deadline)&&
    (Date.parse(bid[k])===Date.parse(m[k])||follows(k,bid[k])))next[k]=m[k]
  else row.milestoneUnconfirmed=true
 }
 row.bids=[next]
}
const eventFields=['addenda','deadline','listedDate','walk','meeting','attendance','questions','noticeDates','disposition','stage']
// Only allow schedule facts from the very same public notice. No member
// evidence, submitted invitations, contact lists or raw history goes out.
export function publicNoticesFor(p,boards,history){
 const allowed=boards.filter(m=>!m.partner&&!m.invitation&&p.bids.some(b=>sameIssuer(b,m)))
 const ids=new Set(allowed.map(m=>m.id))
 const keys=['id','source','url','checkedAt','stale','disputed','disposition','deadline','listedDate','walk','meeting','attendance','questions','addenda','stage','ref']
 const project=(obj,fields)=>Object.fromEntries(fields.filter(k=>typeof obj?.[k]==='string'||typeof obj?.[k]==='boolean').map(k=>[k,obj[k]]))
 return {
  boards:allowed.map(m=>({...project(m,keys),...(m.detail?.failed?{detail:{failed:true}}:{}),
    ...(m.revisionCheck?{revisionCheck:publicCheck(m.revisionCheck)}:{})})),
  history:history.filter(h=>ids.has(h.id)&&h.type==='changed'&&h.fields?.some(k=>eventFields.includes(k))).map(h=>({
   id:h.id,type:h.type,at:h.at,url:allowed.find(m=>m.id===h.id).url,local:true,fields:h.fields.filter(k=>eventFields.includes(k)),
   before:project(h.before,eventFields),after:project(h.after,eventFields),stale:h.stale
  }))
 }
}
export function publicCheck(c){
 return {kind:c.kind,status:c.status,...(/^(?:HTTP \d{3}|shape|identity|canonical|date|response|timeout)$/.test(c.failure)?{failure:c.failure}:{}),...(c.conflict?{conflict:true}:{}),...(c.backup?{backup:true,reason:c.reason}:{}),
  ...(c.priorRound?{priorRound:true}:{}),...(c.forecast?{forecast:true}:{}),...(stamp(c.noticeDeadline)?{noticeDeadline:c.noticeDeadline}:{}),
  ...(safe(c.listURL)?{listURL:c.listURL}:{}),url:safe(c.url)?c.url:'',at:c.at,labels:clean(c.labels),dateHints:clean(c.dateHints),
  documents:(c.documents||[]).filter(d=>safe(d.url)).slice(0,12).map(d=>({label:String(d.label||'Document').slice(0,110),url:d.url}))}
}
export const versionOf=(watch,feed)=>[feed.revision,watch?.at,watch?.municipalRetryAt].join('|')
