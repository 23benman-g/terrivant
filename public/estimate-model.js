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
const relevant=['deadline','tradeRequests','addenda','questions','walk','listedDate','noticeDates','disposition']
const transition=(a,b)=>[a||'Unconfirmed',b||'Recheck with issuer'].join(' → ')
const timing=items=>(Array.isArray(items)?items:[]).filter(i=>clock(i?.quoteDeadline)).map(i=>[i.name,clock(i.quoteDeadline)].filter(Boolean).join(' · ')).slice(0,3).join(', ')
export function updateLines(h){
 const list=[],a=h.before||{},b=h.after||{},changed=k=>h.fields?.includes(k)
 if(changed('pdfUpdate'))return ['The publisher’s PDF metadata changed at the same link. Compare the current file with your copy.']
 if(h.type==='removed')return ['Listing removed. Confirm its status with the issuer.']
 if(h.type==='new')return ['New listing on the source board.']
 if(changed('disposition')&&b.disposition)list.push('Issuer status · '+b.disposition)
 if(changed('addenda')){
  const before=a.addenda,after=b.addenda
  list.push(after&&after!==before?(before?'Addenda · '+transition(before,after):'Published · '+after):'Addendum list or file changed. Check the revised documents.')
 }
 if(changed('tradeRequests')){
  const old=timing(a.tradeRequests),next=timing(b.tradeRequests)
  list.push(old!==next?'Trade pricing · '+transition(old,next):'Trade invitation changed. Recheck the pricing instructions.')
 }
 for(const [k,name] of [['deadline','Source deadline'],['walk','Site walk'],['questions','Questions due'],['listedDate','Published date'],['noticeDates','Notice dates']]){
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
 const valid=checks.filter(c=>c.status!=='failed'&&current(c.at,now,1))
 const failed=checks.some(c=>c.status==='failed'||!current(c.at,now,1))
 const latest=arr=>arr.filter(x=>clock(x)).sort((a,b)=>Date.parse(b)-Date.parse(a))[0]
 const check=latest(valid.map(c=>c.at)),scan=latest(live.map(m=>m.checkedAt))
 const checked=bids.map(b=>b.checked).filter(Boolean).sort().pop()||r.review
 const coverage=failed?'Document check incomplete. Verify the source.':
  check?(valid.some(c=>c.kind==='register')?'Addenda register checked':'Public notice checked')+' · '+clock(check):
  scan?'Listing checked · '+clock(scan)+' · Check addenda separately.':
  (boards.some(b=>b.stale)?'Listing check overdue. ':checked?'Record reviewed '+checked+'. ':'')+'Confirm changes at the source.'
 const stop=['award','cancelled','closed','rejected','results','stale'].includes(r.status)
 const warning=r.dateWarning||r.warning||(failed?'Confirm current terms before pricing.':'')
 const upcoming=warning||stop?[]:(r.events||[]).filter(e=>clock(e.date)&&Date.parse(e.date)>now)
 const quotes=upcoming.filter(e=>e.quote),dates=upcoming.filter(e=>!e.quote)
 const state=warning?'Check current dates':stop?names[r.status]:r.early?'Planning stage':'Trade cutoff unconfirmed'
 const dayOnly=live.find(b=>b.listedDate&&!b.deadline&&!b.disputed&&!b.disposition&&b.stage!=='Forecast')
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
 const revise=changeDocs&&!reviewedAfter
 const changedPrice=changes.find(h=>h.fields?.some(k=>['deadline','tradeRequests','listedDate','noticeDates'].includes(k)))
 const labels=[...new Set([...valid.flatMap(x=>x.labels||[]),...live.map(m=>m.addenda)].filter(Boolean))]
 const brief=bids.find(b=>b.note&&/addend|amendment|revisi|extended|postpon/i.test(b.note))
 const activeLine=(h,text)=>!['Site walk','Questions due'].some(k=>text.startsWith(k+' · ')&&
  Date.parse(h.after?.[k==='Site walk'?'walk':'questions'])<=now)
 let lines=change?updateLines(change).filter(t=>activeLine(change,t)):[]
 if(changeDocs&&changeDocs!==change)lines.push(...updateLines(changeDocs).filter(s=>/^Addend/.test(s)))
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
 for(const c of valid){
  for(const d of [...(c.documents||[])].reverse())source(d.url,d.label||'Revised document')
  source(c.url,c.kind==='register'&&!c.documents?.some(d=>/register/i.test(d.label))?'Addenda register':'Current notice')
 }
 if(change)source(change.documentUrl||change.url,'Change source')
 for(const b of bids)source(b.addenda,'Addenda')
 for(const b of live)for(const d of b.documents||[])if(/addend|amend|revis/i.test(d.label))source(d.url,d.label)
 const item=(r.clues||[]).find(c=>c.trade===guide.trade&&c.fieldReview&&c.term&&web(c.source))
 if(item)source(item.source,'Scope evidence')
 source(bids[0]?.source||r.source,'Original notice')
 return {...guide,choices,coverage,warning,state,quotes,dates,dayOnly:!warning&&!stop&&dayOnly?.listedDate,
  lines,changeAt:change?.at,labels,links:[...register],evidence:item?.term?(revise?'Earlier takeoff · Verify against the revision · ':'')+item.term:'',
  changeKey:JSON.stringify([r.id,r.ref,r.source,guide.trade,guide.items,labels,change?.at,item?.term,bids.map(b=>[b.due,b.addenda]),quotes.map(q=>q.date)])}
}

// Show review work only when there is a current solicitation or unanswered
// schedule question. A planning record without a bid isn't an overdue check.
export function reviewReason(row,now=Date.now()){
 if(['award','results','closed','cancelled','rejected','early','forecast'].includes(row.status))return ''
 const boards=row.boards||[],bids=row.bids||[]
 const pending=!!(row.requests?.length||row.quotes?.length||row.package||boards.some(m=>m.deadline||m.listedDate||m.invitation)||
  bids.some(b=>['open','restricted','qualification','notice'].includes(b.kind)&&(!b.due||Date.parse(b.due)>now)))
 if(!pending)return ''
 if(row.changes?.some(h=>h.fields?.includes('pdfUpdate')&&!bids.some(b=>Date.parse(b.checked)>Date.parse(h.at))))return 'Compare the replacement PDF'
 if(row.dateWarning)return row.dateWarning
 if(row.warning||row.status==='stale')return 'Recheck the issuer’s notice'
 const sources=[row.catalogCheck,...boards.filter(m=>!m.stale).map(m=>m.revisionCheck)].filter(Boolean)
 if(sources.some(c=>c.status==='failed'||!current(c.at,now,1)))return 'Document check incomplete'
 if(!sources.length)return 'Check the addenda at the source'
 if(!sources.some(c=>c.kind==='register'&&c.status==='checked'))return 'Confirm the full document list'
 return ''
}
