// Displayed points are additive. These are work priorities, never win probabilities.
export const day=86400000
export const datePT=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'}).format(ms)
export const current=(date,now,days=7)=>Date.parse(date)<=now&&Date.parse(date)>now-days*day
export const names={invitation:'Trade invitation',listing:'Date only',open:'Open bid',restricted:'Restricted',qualification:'Qualifications',closed:'Deadline passed',stale:'Recheck required',notice:'Check notice',award:'Award recorded',forecast:'Forecast',cancelled:'Cancelled',rejected:'Bids rejected',results:'Results posted',unknown:'No bid confirmed',prime:'Prime schedule',package:'Trade package',scheduled:'Trade package scheduled',board:'Board notice',early:'Early planning',permit:'Permit issued',construction:'Under construction',planning:'Project record'}
export function stateOf(b,now){
 if(!b?.source||!Object.hasOwn(names,b.kind))return 'unknown'
 if(!['open','restricted'].includes(b.kind))return b.kind
 if(!zoned(b.due))return 'notice'
 if(Date.parse(b.due)<=now)return 'closed'
 if(/malformed time|time unconfirmed|conflicting times/i.test(b.note||''))return 'notice'
 if(!current(b.checked,Date.parse(datePT(now)))&&!current(b.clockChecked,now,1))return 'stale'
 if(['Request for qualifications','Prequalification'].includes(b.method))return 'qualification'
 return b.kind==='restricted'||Date.parse(b.walk)<=now?'restricted':'open'
}
// A GC's quote request must still agree with the current parent schedule.
// Matching times are valid only when the GC explicitly requested trade prices.
const zoned=v=>/T.*(?:Z|[+-]\d\d:\d\d)$/.test(v||'')&&Number.isFinite(Date.parse(v))
function requests(r,now){
 if(r.dateWarning||r.contacts?.some(c=>c.portalOnly&&!c.historic)||r.boards.length&&r.boards.every(m=>m.stale))return []
 const live=r.bids.filter(b=>['open','restricted'].includes(b.status)).map(b=>b.due)
 if(r.bids.length&&!live.length&&r.bids.some(b=>b.status!=='notice'))return []
 const targets=(live.length?live:r.boards.filter(m=>!m.stale).map(m=>m.deadline)).filter(zoned).map(Date.parse)
 return r.firms.filter(f=>{
  if(f.role!=='Soliciting quotes'||f.historic||!/^https:\/\//.test(f.source)||!current(f.asOf,Date.parse(datePT(now))))return false
  if(f.explicitProposal)return zoned(f.quoteDeadline)&&Date.parse(f.quoteDeadline)>now&&
   !r.bids.some(b=>b.restrictedContact)&&r.boards.some(m=>m.url===f.source&&m.source==='Overaa bidding schedule'&&
   !m.stale&&!m.disputed&&!m.disposition&&current(m.checkedAt,now,1)&&m.revisionCheck?.proposalDeadline===f.quoteDeadline&&
   current(m.revisionCheck.at,now,1)&&!m.revisionCheck.conflict&&m.revisionCheck.status!=='failed'&&
   Date.parse(m.deadline)===Date.parse(f.quoteDeadline))
  if(f.verifiedOn){
   const m=r.boards.find(b=>b.id===f.verifiedOn&&!b.stale&&!b.disputed&&!b.disposition)
   const proof=m?.tradeRequests?.find(e=>e.source===f.source&&e.name===f.name&&e.quoteDeadline===f.quoteDeadline)
   if(!proof)return false
   if(f.confirmDistrict||proof.confirmDistrict){
    return !!(proof.confirmDistrict&&f.confirmDistrict&&!f.quoteDeadline&&m.ref==='2182'&&f.primeSource===m.url&&
      proof.primeDeadline===f.primeDeadline&&f.publication&&proof.publication===f.publication&&!m.detail?.failed&&
      current(m.checkedAt,now,1)&&!m.addenda&&f.email===proof.email&&!r.bids.some(b=>b.restrictedContact)&&
      r.bids.some(b=>b.ref==='2182'&&b.source===m.url&&['open','restricted'].includes(b.status)&&
       Date.parse(b.due)>now&&Date.parse(b.due)===Date.parse(f.primeDeadline)))
   }
   if(f.confirmNotice||proof.confirmNotice){
    return !!(proof.confirmNotice&&f.confirmNotice&&!f.quoteDeadline&&!m.addenda&&!m.detail?.failed&&m.ownerBid&&
     m.ref==='0662-6U4029'&&m.url===f.primeSource&&m.url===proof.primeSource&&m.documents?.some(d=>d.url===f.source)&&
     f.person===proof.person&&f.email===proof.email&&current(m.checkedAt,now,1)&&!r.bids.some(b=>b.restrictedContact)&&
     m.deadline===f.primeDeadline&&m.deadline===proof.primeDeadline&&zoned(m.deadline)&&Date.parse(m.deadline)>now)
   }
   if(f.confirmOnly||proof.confirmOnly){
    return !!(proof.confirmOnly&&f.confirmOnly&&!f.quoteDeadline&&!m.addenda&&!m.detail?.failed&&
     m.url===r.source&&m.url===f.source&&r.id===m.id&&m.estimatorList&&f.instructions===m.estimatorList&&
     f.person===proof.person&&f.email===proof.email&&current(m.checkedAt,now,1)&&
     m.deadline===f.primeDeadline&&zoned(m.deadline)&&Date.parse(m.deadline)>now&&!r.bids.length)
   }
   if(f.walkSheet||proof.walkSheet){
    if(!current(m.checkedAt,now,1)||m.detail?.failed||m.addenda||!m.walkSheet||f.walkSheet!==m.walkSheet||
       f.walkSheet!==proof.walkSheet||!f.publication||proof.publication!==f.publication||f.instructions!==proof.instructions||!f.instructions||f.checkYear!==proof.checkYear||
       f.primeSource!==m.url||f.primeDeadline!==m.deadline||proof.primeDeadline!==m.deadline||
       !zoned(m.deadline)||Date.parse(m.deadline)<=now||r.bids.some(b=>b.restrictedContact)||
       !r.bids.some(b=>b.ref==='135-2505'&&b.source===m.url&&['open','restricted'].includes(b.status)&&Date.parse(b.due)===Date.parse(m.deadline)))return false
    if(f.checkYear)return !f.quoteDeadline
    if(f.checkYear!==false||Date.parse(f.quoteDeadline)!==Date.parse(m.deadline)-4*3600000)return false
   }
   if(!zoned(f.quoteDeadline)||Date.parse(f.quoteDeadline)<=now)return false
   if(f.priceProposal)return !m.invitation&&!m.deadline&&!m.addenda&&!m.detail?.failed&&m.id===r.id&&m.url===r.source&&
    m.listedDate===datePT(Date.parse(f.quoteDeadline))&&m.tradeRequests.some(t=>t.priceProposal&&t.source===f.source&&t.quoteDeadline===f.quoteDeadline)
   if(f.solicitation)return !!m.invitation&&Date.parse(m.deadline)>now&&datePT(Date.parse(m.deadline))===datePT(Date.parse(f.quoteDeadline))
  }
  if(f.outreach)return !f.quoteDeadline&&r.boards.some(m=>m.id===f.outreach&&!m.stale&&Date.parse(m.deadline)>now)
  if(f.invitation){
   const m=r.boards.find(m=>m.invitation&&!m.stale&&m.url===f.source)
   if(!m||m.disputed||m.disposition||!zoned(m.deadline)||Date.parse(m.deadline)<=now||live.length&&!live.some(t=>Date.parse(t)>=Date.parse(m.deadline)))return false
   if(m.quoteBasis&&(!current(m.checkedAt,now,1)||!m.rule||m.detail?.failed||m.revisionCheck?.conflict||
      m.revisionCheck?.status==='failed'||f.quoteBasis!==m.quoteBasis&&!f.scheduleOnly))return false
   if(f.leadMinutes||m.pricingRule){
    const rule=m.pricingRule
    if(!rule||![30,60].includes(rule.minutes)||!current(m.checkedAt,now,1)||m.addenda||m.disputed||m.disposition||
       m.detail?.failed||f.email!==rule.email||f.leadMinutes!==rule.minutes||f.primeDeadline!==rule.prime||
       !zoned(rule.prime)||Date.parse(rule.prime)-Date.parse(m.deadline)!==rule.minutes*60000||
       f.scheduleOnly||r.bids.some(b=>b.restrictedContact)||live.length&&!live.some(t=>Date.parse(t)===Date.parse(rule.prime)))return false
   }
   if(f.tradeReview&&(!current(f.tradeReview,now)||!current(m.checkedAt,now,1)||m.disputed||m.disposition||m.addenda||
      !live.includes(f.primeDeadline)||r.bids.some(b=>b.restrictedContact)))return false
   return f.scheduleOnly?true:m.deadline===f.quoteDeadline
  }
  const prime=Date.parse(f.primeDeadline)
  if(!zoned(f.primeDeadline)||!targets.includes(prime)||prime<=now)return false
  return !f.quoteDeadline||zoned(f.quoteDeadline)&&Date.parse(f.quoteDeadline)>now&&Date.parse(f.quoteDeadline)<=prime
 })
}
export function events(r,now){
 const list=[]
 for(const b of r.bids.filter(b=>['open','restricted','qualification'].includes(b.status))){
  for(const [label,k] of [['Site visit','walk'],['Questions due','questions'],[b.status==='qualification'?'Qualifications due':'Bid due','due']]){
   if(k==='walk'&&r.boards.some(m=>!m.stale&&m.url===b.source&&m.meeting&&Date.parse(m.meeting)===Date.parse(b[k])))continue
   if(zoned(b[k])&&Date.parse(b[k])>now&&Date.parse(b[k])<=Date.parse(b.due))list.push({label,date:b[k],url:b.source})
  }
 }
 for(const f of r.requests||[])if(f.quoteDeadline)list.push({label:f.priceProposal?'Subcontract proposal · mandatory visit required':f.priorAttendance?'Restricted proposal · prior attendance required':'Quote to '+f.name,date:f.quoteDeadline,url:f.source,quote:true})
 for(const m of r.boards){
  if(m.stale||m.disputed||m.disposition||!zoned(m.deadline)||Date.parse(m.deadline)<=now)continue
  const upcoming=t=>zoned(t)&&Date.parse(t)>now&&Date.parse(t)<Date.parse(m.deadline)
  const listed=(label,t)=>list.some(x=>x.label.startsWith(label)&&Date.parse(x.date)===Date.parse(t))
  if(upcoming(m.meeting)&&!listed('Virtual pre-bid',m.meeting))list.push({label:'Virtual pre-bid meeting · optional',date:m.meeting,url:m.url})
  if(upcoming(m.walkRegistration)&&!listed('Walk registration',m.walkRegistration))
   list.push({label:'Walk registration due',date:m.walkRegistration,url:m.walkURL||m.url})
  if(Array.isArray(m.walkOptions))for(const [i,t] of m.walkOptions.entries()){
   if(upcoming(t)&&!listed('Site visit',t))list.push({label:'Site visit · option '+(i+1)+' · verify attendance',date:t,url:m.walkURL||m.url})
  }
  if(upcoming(m.walk)&&!listed('Site visit',m.walk))list.push({label:m.requiresWalk?'Site visit · mandatory':'Site visit · confirm requirements',date:m.walk,url:m.url})
  if(upcoming(m.questions)&&!listed('Questions due',m.questions))list.push({label:'Questions due',date:m.questions,url:m.questionsURL||(m.url?.startsWith('https://www.cccplanroom.com/')?m.url:m.documents?.[0]?.url||m.url)})
  if(m.invitation||list.some(x=>Date.parse(x.date)===Date.parse(m.deadline)))continue
  const verified=m.package&&!r.bids.length&&!r.contacts.some(c=>c.portalOnly&&!c.historic)&&!m.package.conflict&&!m.manualOnly&&!m.disputed&&!m.disposition&&
    m.package.bodyDeadline===m.deadline&&m.package.headingDeadline===m.deadline&&m.package.firm&&
    Date.parse(m.package.opens)<=now&&m.id===r.id&&m.url===r.source&&current(m.checkedAt,now,1)
  list.push({...(verified?{quote:true}:{}),label:m.agencySource?'Agency RFQ due':m.reviewed?'District due':m.package?'Package closing · verify addenda':m.stage==='Prime bid date'?'Prime bid due':m.ownerBid?'Agency bid due':'Board date · confirm',date:m.deadline,url:m.agencySource||(m.ownerBid&&m.verifiedCalendar)||(m.reviewed?m.documents[0].url:m.url)})
 }
 return list.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)||Number(!!b.quote)-Number(!!a.quote))
}
export function classify(r,now=Date.now()){
 // A matching notice cannot override another conflicting time. Independent
 // procurements and contractors' earlier invitation clocks stay separate.
 const bid=r.bids.length===1?r.bids[0]:null
 const notices=r.boards.filter(m=>!m.invitation&&!m.stale)
 const conflict=bid?.due&&notices.some(m=>{
  if(m.deadline)return !zoned(m.deadline)||!zoned(bid.due)||Date.parse(m.deadline)!==Date.parse(bid.due)
  // A day-only bid notice can contradict a date but never set a time.
  return m.listedDate&&zoned(bid.due)&&!['Forecast','Trade forecast','Trade package','Sub-bids only'].includes(m.stage)&&
   m.listedDate!==datePT(Date.parse(bid.due))
 })
 const milestone=r.milestoneUnconfirmed||bid&&notices.some(m=>(m.deadline||m.url===bid.source)&&
  ['walk','questions'].some(k=>m[k]&&bid[k]&&(!zoned(bid[k])||!zoned(m[k])||Date.parse(m[k])!==Date.parse(bid[k]))))
 const unavailable=r.warning||bid?.source&&r.boards.some(m=>!m.invitation&&m.url===bid.source&&(m.stale||m.detail?.failed))&&
  !notices.some(m=>m.url===bid.source&&!m.detail?.failed)
 const unconfirmed=r.bids.some(b=>/malformed time|time unconfirmed|conflicting times/i.test(b.note||''))
 const removed=r.changes.some(h=>h.type==='removed'&&!r.boards.some(b=>b.id===h.id)&&h.before?.deadline&&r.bids.some(b=>Date.parse(b.due)===Date.parse(h.before.deadline))&&Date.parse(h.at)>Date.parse(r.bids[0]?.checked||'1970-01-01'))
 const pack=r.package, packageConflict=pack?.conflict
 const packageExpired=pack&&(!packageConflict&&Date.parse(pack.bodyDeadline)<=now||datePT(now)>pack.listedDate)
 const notice=r.boards.find(m=>!m.stale&&(m.disposition||m.disputed))
 const needsReview=c=>c&&(c.status==='failed'||c.conflict||!current(c.at,now,1))
 const uncertain=needsReview(r.catalogCheck)||r.boards.some(b=>!b.stale&&needsReview(b.revisionCheck))
 const changedTime=r.catalogCheck&&!r.noticeClock&&r.changes.some(h=>h.local&&h.fields?.includes('noticeDates')&&
  !r.bids.some(b=>Date.parse(b.checked)>Date.parse(h.at)))
 const dateWarning=notice?notice.disputed?notice.stage==='Check timing'?notice.summary:'Notice and index dates disagree. Confirm with the issuer.':'Issuer status changed. Check the notice before pricing.':
  packageConflict?'Published notice shows conflicting closing times. Confirm the latest BuildingConnected invitation.':
  removed?'Listing removed from the source board. Confirm availability with the issuer.':
  conflict?'Board and project deadlines differ. Verify the latest addendum before scheduling.':
  milestone?'Confirm the site visit and questions deadline with the issuer before scheduling.':
  changedTime?'The notice date changed. Confirm the new time with the issuer.':
  r.catalogCheck?.conflict?'The notice and project dates disagree. Confirm with the issuer.':
  uncertain?'The latest document check failed. Confirm the schedule at the source.':
  unavailable?'Source review incomplete. Confirm the schedule with the issuer.':
  unconfirmed?'The issuer’s time needs confirmation. Check the notice before scheduling.':''
 const statuses=r.bids.map(b=>({...b,status:(notice||conflict||milestone||unavailable||removed||uncertain||changedTime)&&['open','restricted','qualification'].includes(stateOf(b,now))?'stale':stateOf(b,now)}))
 const early=['Planned','Proposed','In review','Design','Permit review','Planning'].includes(r.stage)&&statuses.every(b=>b.status==='forecast')
 const stale=r.boards.length>0&&r.boards.every(b=>b.stale)
 const status=['open','restricted','qualification','stale','award','results','closed','cancelled','rejected','notice','forecast'].find(s=>statuses.some(b=>b.status===s))||
  (stale?'stale':pack?packageExpired?'closed':Date.parse(pack.opens)>now?'scheduled':'package':r.signal?r.boards.some(m=>m.invitation)?'invitation':r.boards.some(m=>m.listedDate&&!m.deadline)?'listing':r.stage==='Prime bid date'?'prime':'board':early?'early':'planning')
 const item={...r,status,early,bids:statuses,dateWarning}
 if(r.signal&&!stale&&r.boards.some(b=>b.northPlan||b.regionalPlan))item.status=r.stage==='Permit issued'?'permit':r.stage==='Construction'?'construction':early?'early':'planning'
 if(r.signal&&!stale&&!dateWarning&&r.boards.some(b=>b.ownerBid&&!b.stale&&!b.disputed&&!b.disposition&&zoned(b.deadline)&&Date.parse(b.deadline)>now))item.status='open'
 if(r.signal&&r.boards.some(m=>!m.stale&&m.reviewed))item.status=r.stage==='Attendance required'?'restricted':'qualification'
 if(r.stage==='Trade forecast'&&!stale){item.status='forecast';item.early=true}
 if(r.signal&&!stale&&!pack&&r.boards.length&&r.boards.every(m=>m.deadline?Date.parse(m.deadline)<=now:
   m.listedDate&&m.listedDate<datePT(now)))item.status='closed'
 if(notice)item.status=/award/i.test(notice.disposition)?'award':/cancel|withdraw/i.test(notice.disposition)?'cancelled':'stale'
 const inactive=['closed','award','results','cancelled','rejected','stale'].includes(item.status)
 item.requests=inactive?[]:requests(item,now).sort((a,b)=>(Date.parse(a.quoteDeadline)||Infinity)-(Date.parse(b.quoteDeadline)||Infinity))
 item.requests=item.requests.map(f=>item.boards.some(b=>b.requiresWalk&&b.url===f.source&&b.walk&&Date.parse(b.walk)<=now)?{...f,priorAttendance:true}:f)
 const offer=item.requests.find(f=>f.priceProposal)
 if(offer){
  item.status='restricted'
  item.scope=offer.note
  item.boards=item.boards.map(m=>{
   if(m.id!==offer.verifiedOn)return m
   const documents=[...(m.documents||[])]
   if(!documents.some(d=>d.url===offer.instructions))documents.push({label:'Subcontract instructions',url:offer.instructions})
   return {...m,eligibility:offer.eligibility,summary:offer.note,documents}
  })
 }
 item.events=inactive||dateWarning?[]:events(item,now)
 item.quotes=item.events.filter(e=>e.quote)
 return item
}
// Keep the filtered view and both download formats on the same set of requests.
// The CSV exporter independently revalidates firms when the download starts.
export function tradePricing(r){
 const excluded=r.requests.filter(f=>f.priceProposal||f.priorAttendance)
 if(!excluded.length)return r
 const allow=q=>!excluded.some(f=>f.source===q.url&&f.quoteDeadline===q.date)
 return {...r,requests:r.requests.filter(f=>!f.priceProposal&&!f.priorAttendance),firms:r.firms.filter(f=>!f.priceProposal&&!f.priorAttendance&&!excluded.some(x=>x.source===f.source&&x.quoteDeadline===f.quoteDeadline)),
  quotes:r.quotes.filter(allow),events:r.events.filter(e=>!e.quote||allow(e))}
}
// Preserve other appointment types for the project card. Trim both the
// on-screen events and the raw firm list reclassified during CSV export.
export function pricingWeek(row,now=Date.now()){
 const r=tradePricing(row)
 const within=date=>Date.parse(date)>now&&Date.parse(date)<=now+7*day
 const keep=f=>!f.quoteDeadline||within(f.quoteDeadline)
 return {...r,quotes:r.quotes.filter(q=>within(q.date)),requests:r.requests.filter(keep),
  firms:r.firms.filter(keep),events:r.events.filter(e=>!e.quote||within(e.date))}
}
export const cityMatch=(r,city)=>!city||r.city===city||String(r.city||'').split(/\s*[/,;|]\s*/).includes(city)
export function rank(r,p={},now=Date.now()){
 const direct=!!p.trade&&r.trades.includes(p.trade),inferred=!!p.trade&&!direct&&r.suggested.includes(p.trade)
 const contact=r.contacts.some(c=>!c.historic&&(c.email||c.phone||r.package&&c.person&&c.contactSource))
 const referralOnly=contact&&r.contacts.some(c=>!c.historic&&c.programReferral)&&!r.contacts.some(c=>!c.historic&&!c.programReferral&&(c.email||c.phone))
 const recent=r.changes.some(c=>current(c.at,now))
 const active=r.status==='open',prime=r.status==='prime',pack=['scheduled','package'].includes(r.status)
 const restricted=['restricted','qualification'].includes(r.status)
 const terminal=['closed','award','cancelled','rejected','results','stale'].includes(r.status)
 const city=cityMatch(r,p.city),sector=!p.sector||r.type===p.sector
 const points=[]
 const add=(label,n)=>{if(n)points.push([label,n])}
 if(p.trade)add(direct?'Trade in source':inferred?(r.signal?'Estimated board category':'Possible trade by type'):'',direct?30:inferred?10:0)
 else add('All trades selected',15)
 if(city)add(p.city?'In your area':'All service areas',p.city?15:10)
 if(sector)add(p.sector?'Project type match':'Any project type',p.sector?10:5)
 add(r.quotes?.length?'Trade cutoff':pack?'Published trade package':active?'Open bid':prime?'Prime schedule':restricted?'Eligibility to check':r.early?'Early stage':'Project lead',r.quotes?.length||active||pack?20:prime?17:restricted?10:r.early?12:terminal?0:5)
 if(contact&&!referralOnly)add('Published contact',10)
 if(recent)add('Changed this week',5)
 if(r.events.length&&!terminal)add('Upcoming date',10)
 const next=r.events[0],due=next?.date
 const nextStep=r.requests?.find(f=>f.priceProposal||f.tradeReview)?.eligibility||r.contacts.find(c=>c.portalOnly)?.note||(r.status==='listing'?'Confirm the submission time with the issuer before pricing.':pack?'Request the bid invitation from '+r.package.firm+'. Confirm the '+(r.package.conflict?'conflicting cutoff times and ':'')+'exact trade scope and latest addenda.':r.dateWarning?'Confirm the listing and current dates with the issuer.':terminal?r.status==='stale'?'Recheck the issuer before relying on this record.':r.status==='award'?'Check the awarded contractor for remaining packages.':'Look for a reissue or a follow-on package.':
  next?.label==='Agency bid due'?'Check the issuer’s addenda. Ask each bidding contractor when it needs your trade price.':
  r.boards?.some(m=>m.permit)?r.status==='permit'?'Verify the work remaining with the permit contractor. Ask which packages are still uncommitted.':'Ask who is preparing the estimate and when trade invitations are expected. The application has no quote deadline.':
  r.boards?.some(m=>m.northPlan)&&r.stage==='Construction'?'Confirm the awarded team and remaining packages before estimating.':
  next?.quote?'Send pricing to '+next.label.slice(9)+' before the trade cutoff. Check the latest addenda first.':
  next?.label==='Site visit'?'Check attendance requirements and register for the walk.':
  next?.label==='Walk registration due'?'Register for a walk and confirm the attendance policy.':
  next?.label==='Questions due'?'Send scope questions before the cutoff.':
  r.requests?.length?'Ask '+r.requests[0].name+' when trade prices must arrive.':
  prime?'Ask the prime for trade plans and an earlier quote cutoff.':
  restricted?'Check prequalification and attendance rules first.':
  active?'Read addenda and confirm the quote cutoff with each prime.':
  referralOnly?'Ask for the current project team and confirm who handles contractor inquiries.':
  r.early?'Confirm the next hearing and ask who is handling preconstruction.':
  contact?'Check the project team and ask for the current bid schedule.':'Check the source for the current project contact.')
 return {...r,score:points.reduce((s,x)=>s+x[1],0),points,direct,inferred,contact,referralOnly,recent,terminal,due,nextStep,
  match:city&&sector&&(!p.trade||direct||(!p.exact&&inferred))}
}
export function csvCell(s){
 let value=String(s??'').replace(/[\x00-\x1f]/g,' ')
 if(/^\s*[-=+@]/.test(value))value="'"+value
 return '"'+value.replaceAll('"','""')+'"'
}
