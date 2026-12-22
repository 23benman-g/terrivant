import {datePT,day} from './rank.js'

const jobRole=/project (?:manager|executive|director|lead)|estimator|estimating|preconstruction|purchasing|procurement|construction manager|contract administrator|development (?:director|manager)|(?:director|president|vp) of (?:housing |real estate )?development|(?:president|vp),? real estate development|director of facilities|quote submission contact|soliciting quotes|quote request contact|bidder-list contact|bid coordinator|bid manager|work package manager/i
export function contactType(c){
 if(c.historic||!c.source)return ''
 if(c.portalOnly)return c.noticeOnly?'District instructions only':'Official portal only'
 if(!(c.email||c.phone))return ''
 if(c.nameMatch)return 'Name match only'
 if(c.filingContact)return 'Filing contact'
 if(c.walkAttendee)return 'Site walk attendee'
 if(c.programReferral)return 'Referral only'
 if(c.reportContact)return 'Report contact'
 if(c.agencyReview)return 'Planning contact'
 if(!c.person||!/^[\p{L}][\p{L}.'’\-]+\s+[\p{L}]/u.test(c.person)||
  /department|office|outreach|estimating|general|contact|purchasing|questions|bids? desk/i.test(c.person))return c.office?'Office referral':'Published contact'
 const executive=c.office&&c.fieldReview&&/director of construction|co-lead of development|chief (?:of real estate development|real estate officer)|vice president of housing and real estate development|vp of project management|senior cost manager|(?:vice president|vp), (?:development|construction)|vice president of construction|northern california division president|director of field operations|partner, acquisitions & development/i.test(c.role)
 if((!jobRole.test(c.role)&&!executive)||/attendee|plan holder|consultant|design review|community development director|prior|former/i.test(c.role))return c.office?'Company referral':'Named contact'
 if(c.office||c.nameSource&&!c.assigned)return 'Company lead'
 if(c.projectId!=null||c.projectNamed||c.assigned||c.role==='UC project manager'||c.role==='Soliciting quotes'||c.projectRole)return 'Project lead'
 return 'Named contact'
}
export const leader=c=>['Project lead','Company lead'].includes(contactType(c))
// A historic bidder should not match today's lead filters just because
// somebody else on the same file is still a valid contact.
export function matchingLead(r,filter,query=''){
 if(!['assigned','decision'].includes(filter)||r.bids.some(b=>b.restrictedContact)||r.contacts.some(c=>!c.historic&&c.portalOnly))return
 const people=r.contacts.filter(c=>filter==='assigned'?contactType(c)==='Project lead':leader(c))
 if(!people.length)return
 const term=query.trim().toLowerCase()
 const primary=people.find(c=>contactType(c)==='Project lead')||people[0]
 if(!term)return primary
 const includes=values=>values.some(v=>v!=null&&String(v).toLowerCase().includes(term))
 const hit=people.find(c=>includes([c.person,c.name,c.firm,c.role,c.email,c.phone]))
 if(hit)return hit
 if(includes([r.name,r.city,r.address,r.type,r.ref,r.scope,r.publisher,...r.trades,...r.bids.map(b=>b.ref),
  ...r.firms.filter(f=>!f.historic).map(f=>f.name)]))return primary
}
// Legacy invitations sometimes store the organization in the display name.
// A shared name or source alone cannot establish an assignment.
export function firmLeads(r,firm){
 if(firm.historic||!firm.name||!firm.source||r.bids.some(b=>b.restrictedContact))return []
 return r.contacts.filter(c=>leader(c)&&!c.portalOnly&&(c.firm?c.firm===firm.name:
  c.source===firm.source&&c.name===c.person+' · '+firm.name))
}
export function bestContact(r){
 if(r.bids.some(b=>b.restrictedContact))return
 const score=c=>c.nameMatch?-15:c.programReferral?-10:c.reportContact?-5:c.filingContact?10:c.walkAttendee?3:(contactType(c)==='Project lead'?50:contactType(c)==='Company lead'?20:c.projectNamed?15:c.office?0:5)+
  (r.requests.some(f=>f.source===c.source||f.person&&f.person===c.person)?30:0)+(c.person?2:0)
 return r.contacts.filter(c=>!c.portalOnly&&contactType(c)).sort((a,b)=>score(b)-score(a))[0]
}
export function todayList(rows,now){
 const today=datePT(now)
 const priorities=r=>r.quotes.some(q=>datePT(Date.parse(q.date))===today)?5:r.follow&&r.follow<=today?4:
   r.quotes.some(q=>Date.parse(q.date)<=now+2*day)?3:r.quotes.length?2:r.changes.some(h=>Date.parse(h.at)>now-day)?1:0
 return rows.filter(r=>!r.terminal&&!r.dateWarning).sort((a,b)=>priorities(b)-priorities(a)).slice(0,3)
}
export function trackDates(item,prior,trade,quotes,now){
 const today=datePT(now)
 const dates=[...new Set(quotes.map(q=>q.date))]
 return {...item,trade:prior?.trade||trade||'',started:prior?.started||(!prior?today:''),
  submitted:prior?.submitted||(item.stage==='Submitted'&&prior?.stage!==item.stage?today:''),
  awarded:item.stage==='Won'?prior?.awarded||(prior?.stage!=='Won'?today:''):'',
  cutoffs:[...(prior?.cutoffs||[]).filter(d=>Date.parse(d)<now),...dates].slice(-40)}
}
export function monthlyTotals(items,month){
 const stats={tracked:0,submitted:0,deadlines:0,won:0,value:0,priced:0,low:0,high:0,active:0}
 for(const x of Object.values(items)){
  if(x.started?.slice(0,7)===month)stats.tracked++
  if(x.submitted?.slice(0,7)===month)stats.submitted++
  stats.deadlines+=(x.cutoffs||[]).filter(d=>datePT(Date.parse(d)).startsWith(month)).length
  if(x.stage==='Won'&&x.awarded?.slice(0,7)===month){stats.won++;stats.value+=x.won||0;if(x.won)stats.priced++}
  if(!['Won','Lost'].includes(x.stage)&&x.qty&&x.low){
   stats.low+=x.qty*x.low;stats.high+=x.qty*x.high;stats.active++
  }
 }
 return stats
}
// Never apportion an entire construction budget to a subcontractor by default.
export function benchmarks(r,trade){
 const groups=new Map()
 for(const f of r.firms){
  if(!f.packageTrade||trade&&f.packageTrade!==trade||!f.source||!f.historic||f.role!=='Bidder'||
    /non[- ]?responsive|disqualif/i.test(f.note||'')||!(f.amount>0))continue
  const key=f.packageTrade+'|'+f.source
  if(!groups.has(key))groups.set(key,{trade:f.packageTrade,source:f.source,bids:new Map()})
  groups.get(key).bids.set(f.name,f.amount)
 }
 return [...groups.values()].filter(g=>g.bids.size>1).map(g=>({trade:g.trade,source:g.source,n:g.bids.size,
  low:Math.min(...g.bids.values()),high:Math.max(...g.bids.values())}))
}
export function estimateBand({qty,low,high},published){
 if(![qty,low,high].every(n=>Number.isFinite(n)&&n>0)||high<low)return null
 return {low:qty*low,high:qty*high,confidence:published&&high>low&&high<=low*1.5?'Moderate':'Low',
  reason:(published?'The source names this trade. ':'Trade scope needs confirmation. ')+(low===high?'Only one rate was entered. ':high>low*1.5?'The rate spread exceeds 50%. ':'')+'Based on your quantity and rates. Verify the takeoff and exclusions.'}
}
