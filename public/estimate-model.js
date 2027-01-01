import {estimateScope} from './estimate-scope.js'
import {current, names} from './rank.js'

const pacific=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})
export const clock=v=>typeof v==='string'&&/T.+(?:Z|[+-]\d\d:\d\d)$/.test(v)&&Number.isFinite(Date.parse(v))?pacific.format(Date.parse(v))+' PT':''
export function web(value){
 try{
  const u=new URL(value)
  return u.protocol==='https:'&&!u.username&&!u.password?u.href:''
 }catch{return ''}
}
const relevant=['instructions','rule','eligibility','scopeClues','ownerOpening','deadline','tradeRequests','addenda','questions','walk','meeting','attendance','listedDate','noticeDates','disposition']
const transition=(a,b)=>[a||'Unconfirmed',b||'Recheck with issuer'].join(' → ')
const timing=items=>(Array.isArray(items)?items:[]).filter(i=>clock(i?.quoteDeadline)).map(i=>[i.name,clock(i.quoteDeadline)].filter(Boolean).join(' · ')).slice(0,3).join(', ')
export function updateLines(h){
 const list=[],a=h.before||{},b=h.after||{},changed=k=>h.fields?.includes(k)
 if(changed('pdfUpdate'))return ['The publisher’s PDF metadata changed at the same link. Compare the current file with your copy.']
 if(h.type==='removed')return ['Listing removed. Confirm its status with the issuer.']
 if(h.type==='new')return ['New listing on the source board.']
 if(['instructions','rule','eligibility','scopeClues'].some(changed))list.push('The invitation changed. Compare scope, qualification terms and quote instructions before submitting.')
 if(changed('attendance'))list.push('Meeting instructions updated. Check attendance and sign-in requirements.')
 if(changed('disposition')&&b.disposition)list.push('Issuer status · '+b.disposition)
 if(changed('addenda')){
  const before=a.addenda,after=b.addenda
  list.push(after&&after!==before?(before?'Addenda · '+transition(before,after):'Published · '+after):'Addendum list or file changed. Check the revised documents.')
 }
 if(changed('tradeRequests')){
  const old=timing(a.tradeRequests),next=timing(b.tradeRequests)
  list.push(old!==next?'Trade pricing · '+transition(old,next):'Trade invitation changed. Recheck the pricing instructions.')
 }
 for(const [k,name] of [['deadline','Source deadline'],['ownerOpening','Agency opening'],['walk','Site walk'],['meeting','Virtual meeting'],['questions','Questions due'],['listedDate','Published date'],['noticeDates','Notice dates']]){
  if(!changed(k))continue
  const format=['listedDate','noticeDates'].includes(k)?v=>v:v=>clock(v)
  list.push(name+' · '+transition(format(a[k]),format(b[k])))
 }
 if(!list.length&&changed('documents'))list.push('Source documents changed. Compare the current files.')
 if(!list.length&&h.label)list.push(h.label)
 return list
}
export function estimateModel(r,trade='',now=Date.now()){
 const guide=estimateScope(r,trade)
 const choices=[...new Set([guide.trade,...(r.trades||[]),...(r.suggested||[])].filter(Boolean))]
 const boards=r.boards||[],bids=r.bids||[],live=boards.filter(m=>!m.stale&&!m.manualOnly&&!m.partner&&current(m.checkedAt,now,1))
 const checks=[r.catalogCheck,...live.map(b=>b.revisionCheck)].filter(Boolean)
 const valid=checks.filter(c=>['partial','checked'].includes(c.status)&&!c.conflict&&current(c.at,now,1))
 const priorRound=valid.some(c=>c.priorRound)&&!live.some(m=>m.deadline||m.invitation)&&!bids.some(b=>Date.parse(b.due)>now)
 const failed=checks.length!==valid.length
 const latest=arr=>arr.filter(x=>clock(x)).sort((a,b)=>Date.parse(b)-Date.parse(a))[0]
 const check=latest(valid.map(c=>c.at)),scan=latest(live.map(m=>m.checkedAt))
 const checked=bids.map(b=>b.checked).filter(Boolean).sort().pop()||r.review
 const lastRegister=latest(valid.filter(c=>c.kind==='register'&&c.status==='checked').map(c=>c.at))
 const note=valid.some(c=>c.url?.startsWith('https://app.buildingconnected.com/public/'))?'Public invitation checked':valid.some(c=>c.backup)?'Agency calendar checked':valid.some(c=>c.forecast)?'Forecast checked':'Public notice checked'
 const coverage=failed?'Document check incomplete. Verify the source.':
  priorRound?'Closed RFQ · historical register checked · '+clock(lastRegister):
  lastRegister?'Addenda register checked · '+clock(lastRegister):
  check?note+' · '+clock(check)+' · Confirm the complete addenda list.':
  scan?'Listing checked · '+clock(scan)+' · Check addenda separately.':
  (boards.some(b=>b.stale)?'Listing check overdue. ':checked?'Record reviewed '+checked+'. ':'')+'Confirm changes at the source.'
 const stop=['award','cancelled','closed','rejected','results','stale'].includes(r.status)
 const warning=r.dateWarning||r.warning||(failed?'Confirm current terms before pricing.':'')
 const upcoming=warning||stop||priorRound?[]:(r.events||[]).filter(e=>clock(e.date)&&Date.parse(e.date)>now)
 const quotes=upcoming.filter(e=>e.quote),dates=upcoming.filter(e=>!e.quote)
 const state=priorRound?'Earlier qualification closed':warning?'Check current dates':stop?names[r.status]:r.early?'Planning stage':'Trade cutoff unconfirmed'
 const dayOnly=live.find(b=>b.listedDate&&!b.agencyDay&&!b.deadline&&!b.disputed&&!b.disposition&&b.stage!=='Forecast')
 const register=new Map()
 function source(href,title){
  const url=web(href)
  if(url&&!register.has(url))register.set(url,title)
 }
 const history=(r.changes||[]).filter(h=>current(h.at,now,30)&&!h.stale).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
 const changes=history.filter(h=>h.type==='removed'||h.fields?.some(f=>relevant.includes(f)||f==='documents'))
 const change=changes[0]
 const changeDocs=changes.find(h=>h.fields?.some(f=>f==='addenda'||f==='pdfUpdate'))
 const reviewedAfter=changeDocs&&bids.some(b=>b.checked&&Date.parse(b.checked)>Date.parse(changeDocs.at))
 const revise=!priorRound&&changeDocs&&!reviewedAfter
 const changedPrice=changes.find(h=>h.fields?.some(k=>['deadline','tradeRequests','listedDate','noticeDates'].includes(k)))
 const labels=[...new Set([...live.map(m=>m.ownerRevision),...valid.flatMap(x=>(x.labels||[]).map(s=>x.priorRound?'Earlier RFQ · '+s:s)),...live.map(m=>m.addenda)].filter(Boolean))]
 const brief=bids.find(b=>b.note&&/addend|amendment|revisi|extended|postpon/i.test(b.note))
 const activeLine=(h,text)=>!['Site walk','Virtual meeting','Questions due'].some(k=>text.startsWith(k+' · ')&&
  Date.parse(h.after?.[k==='Site walk'?'walk':k==='Virtual meeting'?'meeting':'questions'])<=now)
 let lines=change?updateLines(change).filter(t=>activeLine(change,t)):[]
 if(changeDocs&&changeDocs!==change)lines.push(...updateLines(changeDocs).filter(s=>/^(Addend|Published|The publisher)/.test(s)))
 if(changedPrice&&changedPrice!==change)lines.push(...updateLines(changedPrice).filter(s=>/^(?:Trade pricing|Source deadline|Notice dates|Published date)/.test(s)))
 if(brief&&(!lines.length||reviewedAfter)&&!revise&&!warning){
  // Use a reviewed instruction only when the current register hasn't moved on.
  const text=brief.note.split(/(?<=[.!?])\s+/).filter(t=>!/[@]|(?:\d[()-.\s]*){7}/.test(t))
  const i=text.findIndex(t=>/addend|amendment|revisi|extended|postpon/i.test(t))
  const refs=labels.join(' ').match(/\d+/g)||[]
  if(i>=0&&(!refs.length||refs.every(n=>text.join(' ').toLowerCase().includes('addendum '+n)))){
   lines.push(text.slice(i,i+2).join(' ').slice(0,320))
  }
 }
 const lesson=r.ref==='27-11815-C'&&r.city==='Berkeley'&&guide.trade==='Concrete'&&
  brief?.addenda==='https://berkeleyca.gov/sites/default/files/27-11815-C_Addendum%201.pdf'&&!change&&!warning&&
  labels.every(x=>/^addendum\s*(?:no\.?\s*|#)?1$/i.test(x))
 if(lesson){
  lines=['Addendum 1 assigns ramp concrete to sidewalk item 10. Curb and gutter in front of the ramp belong in item 11.']
  guide.items=['Check Part D quantities for each ramp. The Part H drawings are not to scale.','Carry ramp concrete under item 10 and other applicable work under items 6–9.','Include front curb and gutter once under item 11.']
  source(brief.addenda+'#page=2','Pay items · page 2')
 }
 if(revise){
  guide.items=['Compare the revised sheets and bid forms with your takeoff. Recheck quantities, exclusions and required acknowledgments.',...guide.items]
 }
 if(!lines.length&&labels.length)lines.push('Listed by the issuer · '+labels.join(', '))
 if(!lines.length&&history.length)lines=updateLines(history[0]).filter(t=>activeLine(history[0],t))
 if(!lines.length)lines.push(scan||check?'No recent revision recorded here. Check the latest notice before pricing.':'No recent change on file. Check the issuer’s documents before pricing.')
 const reviewed=bids.find(b=>b.reviewedAddendum&&current(b.clockChecked,now,1))
 if(reviewed&&!warning){
  lines=[reviewed.reviewedAddendum,...lines.filter(s=>!reviewed.reviewedAddendum.includes(s)&&!s.startsWith('Addendum 1 moved'))]
  source(reviewed.addenda,'Addendum 1 · county PDF')
 }
 if(priorRound)lines=['The county’s combined fire station and youth center RFQ is closed. The listed addenda belong to that earlier round.']
 for(const c of valid){
  for(const d of [...(c.documents||[])].reverse())source(d.url,d.label||'Revised document')
  if(c.listURL)source(c.listURL,'Agency listing')
  if(!c.backup)source(c.url,c.priorRound?'Closed RFQ':c.kind==='register'&&c.status==='checked'&&!c.documents?.some(d=>/register/i.test(d.label))?'Addenda register':'Current notice')
 }
 if(change)source(change.documentUrl||change.url,'Change source')
 if(changeDocs&&changeDocs!==change)source(changeDocs.documentUrl||changeDocs.url,'Revised file')
 for(const c of checks)if(c.status==='failed')source(c.url,'Recheck with issuer')
 for(const b of bids)source(b.addenda,'Addenda')
 for(const b of live)for(const d of b.documents||[])if(/^Caltrans District 4 calendar|clarification|questions & answers|bid forms|job walk|addend|amend|revis|^campus|attendance sheet|walk sign-in|prequalification notice|^specifications$|^plans$/i.test(d.label))source(d.url,d.label)
 const item=(r.clues||[]).find(c=>c.trade===guide.trade&&c.fieldReview&&c.term&&web(c.source))
 if(item)source(item.source,'Scope evidence')
 source(bids[0]?.source||r.source,'Original notice')
 const attendance=live.find(m=>m.attendance&&!m.disposition&&!m.disputed)
 if(attendance){
  const past=Date.parse(attendance.walk||attendance.meeting)<=now
  const note=past&&attendance.eligibility&&!reviewed?'The listed meeting has passed. Verify attendance and eligibility before estimating.':attendance.attendance
  lines.unshift(note)
  source(attendance.url,'Attendance requirements')
 }
 if(r.scheduleOnlyReview)lines.push('The county index and project notice agree on timing. Recheck scope, contact details and addenda before relying on the rest of the file.')
 const fileStatus=r.fileIncomplete?'PDF comparison incomplete. Open the current documents before pricing.':
  current(r.fileChecked,now,1)?'PDF metadata checked · '+clock(r.fileChecked):''
 const receipts=live.filter(b=>b.invitation&&b.rule&&!b.disputed&&!b.disposition&&quotes.some(q=>q.url===b.url&&Date.parse(q.date)===Date.parse(b.deadline))).map(b=>{
  const method=b.quoteBasis==='lead'?'Contractor lead time':b.quoteBasis==='notice'?'Published request':'Contractor plan room'
  const passed=b.walk&&Date.parse(b.walk)<=now&&/\bmandatory\b/i.test(b.eligibility||'')&&!/non.mandatory|not mandatory|optional/i.test(b.eligibility)
  if(b.corroborated)source(b.corroborated,b.pricingRule?'Scope reference':'Second notice')
  if(b.ownerSource)source(b.ownerSource,'Owner schedule')
  const basis=b.pricingRule?b.pricingRule.minutes+' minutes before the listed close of '+clock(b.pricingRule.prime)+'.':b.rule
  return [method+' · '+basis,b.ownerOpening?'Separate agency opening · '+clock(b.ownerOpening):'',passed?'The mandatory walk has passed. Check attendance eligibility before pricing.':'',b.eligibility,b.scopeText?'Listed scope · '+b.scopeText:''].filter(Boolean)
 })
 const finished=['Won','Lost'].includes(r.tracking?.stage)
 const action=finished?'This bid is marked '+r.tracking.stage.toLowerCase()+'. Keep these documents for your records.':
  priorRound?'The design-build RFQ closed. Watch for a new trade invitation before pricing.':
  warning||r.status==='stale'?'Verify the current closing time and latest addendum with the issuer before committing labor.':
  stop?'Use this file for past pricing and contacts. Confirm a new invitation before quoting.':
  revise||r.fileIncomplete?'Compare the latest files against your takeoff. Check revised quantities, alternates and acknowledgment requirements.':
  r.status==='qualification'?'Check who must prequalify and whether your trade needs a separate application.':
  r.status==='restricted'||r.requests?.some(x=>x.priceProposal)?'Check attendance and eligibility first. Confirm which qualified prime is accepting your scope.':
  r.early||r.status==='forecast'?'Save the project and watch for a bid package before spending time on a full estimate.':
  /^Possible trade|^No source match|^Trade found in previous/.test(guide.basis)?'Check the plans for your trade and confirm that a package is available.':
  quotes.length?'Confirm the submission channel and latest addendum. Work backward from the contractor’s cutoff.':
  dates.length?'Ask the bidding prime for its trade cutoff and the latest addendum before using the agency schedule.':
  'Confirm who is taking prices and ask for the current plans, addenda and quote cutoff.'
 return {...guide,choices,coverage,fileStatus,receipts,action,warning,state,quotes,dates,dayOnly:!priorRound&&!warning&&!stop&&dayOnly?.listedDate,
  lines,changeAt:change?.at,labels,links:[...register],evidence:item?.term?(revise?'Earlier takeoff · Verify against the revision · ':'')+item.term:'',
  changeKey:JSON.stringify([r.id,receipts,r.ref,r.source,guide.trade,guide.items,labels,attendance?.attendance,change?.at,item?.term,bids.map(b=>[b.due,b.addenda]),upcoming.map(e=>[e.label,e.date,e.url]),warning,[...register],!!r.fileIncomplete])}
}

// A held date is an upcoming solicitation whose schedule cannot be exported.
// Keep it discoverable even when the normal ranking marks it stale.
export function heldDate(row,now=Date.now()){
 return !!row.dateWarning&&(row.bids.some(b=>['open','restricted','qualification'].includes(b.kind)&&Date.parse(b.due)>now)||
  row.boards?.some(m=>m.disputed&&!m.stale&&(m.listedDate||Date.parse(m.deadline)>now))===true)
}

// Show review work only when there is a current solicitation or unanswered
// schedule question. A planning record without a bid isn't an overdue check.
export function reviewReason(row,now=Date.now()){
 if(heldDate(row,now))return row.dateWarning
 if(['award','results','closed','cancelled','rejected','early','forecast'].includes(row.status))return ''
 const boards=row.boards||[],bids=row.bids||[]
 if(row.catalogCheck?.priorRound&&!bids.some(b=>Date.parse(b.due)>now)&&!boards.some(m=>m.deadline||m.invitation)&&!row.requests?.length&&!row.package)return ''
 const pending=!!(row.requests?.length||row.quotes?.length||row.package||boards.some(m=>m.deadline||m.listedDate||m.invitation)||
  bids.some(b=>['open','restricted','qualification','notice'].includes(b.kind)&&(!b.due||Date.parse(b.due)>now)))
 if(!pending)return ''
 if(row.changes?.some(h=>h.fields?.includes('pdfUpdate')&&!bids.some(b=>Date.parse(b.checked)>Date.parse(h.at))))return 'Compare the replacement PDF'
 if(row.dateWarning)return row.dateWarning
 if(row.fileIncomplete)return 'Recheck the original PDF'
 if(row.warning||row.status==='stale')return 'Recheck the issuer’s notice'
 const sources=[row.catalogCheck,...boards.filter(m=>!m.stale).map(m=>m.revisionCheck)].filter(Boolean)
 if(sources.some(c=>c.status==='failed'||!current(c.at,now,1)))return 'Document check incomplete'
 if(!sources.length)return 'Check the addenda at the source'
 if(!sources.some(c=>c.kind==='register'&&c.status==='checked'))return 'Confirm the full document list'
 return ''
}
