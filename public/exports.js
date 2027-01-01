// Build all three formats on-device. No remote PDF, analytics or calendar service.
import {estimateModel} from './estimate-model.js'
import {csvCell, datePT, names, day, classify} from './rank.js'
import {contactType} from './insights.js'
import {needsTime,packageCheck} from './quote-inquiry.js'

const clock=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
const label=r=>names[r.status]||r.stage||'Unconfirmed'
const combine=xs=>xs.filter(Boolean).join(' · ')
const match=r=>r.direct?'Trade in source':r.inferred?'Possible match by project type':''
const url=v=>{
 try{
  const u=new URL(v)
  return u.protocol==='https:'&&!u.username&&!u.password?u.href:''
 }catch{return ''}
}
const contact=r=>{
 if(r.bids.some(b=>b.restrictedContact))return
 const portal=r.contacts.find(c=>!c.historic&&c.portalOnly)
 if(portal)return {name:portal.name,role:contactType(portal),source:portal.portal||portal.source}
 const request=r.requests?.find(c=>c.quoteDeadline&&(c.email||c.phone))
 if(request)return {...request,name:combine([request.person,request.name])}
 const inquiry=r.bids.find(b=>b.contact&&['open','restricted','qualification'].includes(b.status))
 if(inquiry)return {...inquiry.contact,source:inquiry.contact.source||inquiry.source}
 const routes=r.contacts.filter(c=>!c.historic&&(c.phone||c.email))
 return routes.find(c=>!c.programReferral&&!c.reportContact&&!c.nameMatch&&!c.filingContact&&!c.walkAttendee)||routes.find(c=>c.filingContact&&!c.nameMatch)||routes.find(c=>!c.nameMatch)||routes[0]
}
const contactRole=c=>c?.programReferral||c?.reportContact||c?.filingContact||c?.nameMatch||c?.walkAttendee?combine([contactType(c),c.role]):c?.role
const describe=c=>c?combine([c.name,contactRole(c),c.projectNamed?'Named in project record':c.contractor&&c.office?'Company contact':'',c.phone,c.email]):''
const team=r=>r.firms.map(f=>combine([f.name,f.person,f.role,f.historic?'Historical':'',f.asOf,url(f.source)])).join(' | ')
const finished=r=>['Won','Lost'].includes(r.tracking?.stage)
const schedulable=r=>!finished(r)&&!r.terminal&&!r.dateWarning&&!r.warning
const upcoming=(e,now)=>/T.+(?:Z|[+-]\d\d:\d\d)$/.test(e.date)&&Date.parse(e.date)>now
const safe=s=>csvCell(/^\s*[-=+@]/.test(String(s??'').normalize('NFKC'))?"'"+s:s)
export function csv(rows,now){
 const headings=['Snapshot PT','Project','City','Address','Reference','Type','Stage','Bid status','Score','Score factors','Trade basis','Trade terms','Next action','Dates PT','Contact','Role','Phone','Email','Contact record','Firm and role evidence','Publisher','Record source','Last change','Saved','Scope','Check before bidding','Trade cutoffs PT','Published contact channels','Tracking status','My estimate low USD','My estimate high USD','Document links']
 const lines=rows.map(r=>{
  const c=contact(r),change=r.changes[0]
  const dates=agenda([r],now).map(e=>combine([e.label,clock.format(e.ms),e.href])).join(' | ')
  return [datePT(now),r.name,r.city,r.address,r.ref,r.type,r.stage,label(r),r.score,
   r.points.map(([reason,n])=>reason+' ('+n+')').join(' | '),match(r),
   r.clues.map(x=>combine([x.trade,x.term,url(x.source)])).join(' | '),
   r.nextStep,dates,c?.name,contactRole(c),c?.phone,c?.email,url(c?.contactSource||c?.source),team(r),
   r.publisher,url(r.source),change&&combine([change.label,change.at]),r.saved?'Yes':'No',r.scope,
   r.bids.map(b=>combine([b.title,b.eligibility,b.note,url(b.source)])).join(' | '),
   (schedulable(r)?r.quotes||[]:[]).filter(q=>upcoming(q,now)).map(q=>combine([q.label,clock.format(Date.parse(q.date)),url(q.url)])).join(' | '),
   r.contacts.filter(c=>!c.historic&&!c.portalOnly&&!r.bids.some(b=>b.restrictedContact)&&(c.phone||c.email)).map(c=>combine([describe(c),url(c.source),url(c.contactSource),url(c.contractorSource),url(c.routeSource),url(c.bluebook),url(c.nameSource),url(c.notice)])).join(' | '),
   r.tracking?.stage,r.tracking?.qty?r.tracking.qty*r.tracking.low:'',r.tracking?.qty?r.tracking.qty*r.tracking.high:'',
   (r.boards||[]).flatMap(m=>(m.documents||[]).map(d=>url(d.url))).join(' | ')]
 })
 return '\ufeff'+[headings,...lines].map(line=>line.map(safe).join(',')).join('\r\n')+'\r\n'
}

// One line per contractor and time. Keep a firm's multiple named recipients together.
// Reclassify at download time so an old open tab cannot export a closed invitation.
export function pricingSheet(rows,now,kind='quotes'){
 const groups=new Map()
 const pending=kind==='ask'
 for(const row of rows){
  if(finished(row))continue
  const r=classify(row,now)
  if(r.bids.some(b=>b.restrictedContact)||r.contacts.some(c=>c.portalOnly&&!c.historic))continue
  if(r.package){
   const p=r.package
   const quote=r.quotes.find(q=>q.url===r.source&&q.date===p.bodyDeadline)
   if(pending?!packageCheck(r,now):!quote)continue
   const f={name:p.firm,source:r.source,asOf:r.boards[0].checkedAt?.slice(0,10),instructions:p.alternate,
    note:pending?'Conflicting closing times. Ask for the current invitation.':'Confirm the latest addenda before submitting.'}
   const list=(p.contacts||[]).filter(c=>c.name===p.firm&&c.source===r.source&&!c.historic&&!c.portalOnly&&
    r.boards[0].package?.contacts?.some(d=>d.source===r.source&&d.name===p.firm&&d.person===c.person&&d.email===c.email&&d.phone===c.phone&&!d.historic&&!d.portalOnly))
   groups.set(JSON.stringify([r.id,p.firm,r.source]),{r,ms:pending?NaN:Date.parse(quote.date),f,
    recipients:list.length?list.map(c=>({...c,note:f.note})):[f]})
   continue
  }
  if(r.dateWarning)continue
  for(const f of r.requests){
   const ms=Date.parse(f.quoteDeadline)
   if(pending?!needsTime(r,f):!(ms>now))continue
   const key=JSON.stringify([r.id??r.name,f.name,ms,f.source])
   if(!groups.has(key))groups.set(key,{r,ms,f,recipients:[]})
   groups.get(key).recipients.push(f)
  }
 }
 const headings=['Project','City','Reference','Contractor or issuer','Status','Quote date PT','Time PT','Invitation contact','Company office for questions','Office source','Eligibility','Instructions','Invitation URL','Documents','Checked','Project link','Timing basis','Issuer notice','Issuer revision','Published trade scope']
 const items=[...groups.values()].sort((a,b)=>a.ms-b.ms||a.r.name.localeCompare(b.r.name)||a.f.name.localeCompare(b.f.name))
 const lines=items.map(({r,ms,f,recipients})=>{
  const joined=xs=>[...new Set(xs.filter(Boolean))].join(' | ')
  const warning=joined([f.eligibility,...r.bids.map(b=>b.eligibility),...r.boards.map(b=>b.eligibility)])
  const status=pending?'Confirm cutoff':(f.priceProposal||f.priorAttendance)?'Restricted proposal':'Trade cutoff'
  const contacts=joined(recipients.map(p=>{
   const named=p.person&&r.contacts.find(c=>!c.historic&&!c.office&&!c.portalOnly&&c.projectNamed&&c.person===p.person&&c.source===p.source)
   return combine([p.person,p.email||named?.email,p.phone||named?.phone])
  }))
  const office=r.contacts.find(c=>c.office&&!c.historic&&!c.portalOnly&&!c.person&&c.name===f.name&&c.source===f.source&&url(c.contactSource))
  const board=r.boards.find(b=>!b.stale&&!b.disputed&&b.url===f.source&&b.agency===f.name)
  const basis=pending?'Awaiting confirmation':f.leadMinutes?'Calculated · '+f.leadMinutes+' min before contractor listing':
   f.quoteBasis==='lead'?'Calculated from published lead time':f.quoteBasis==='portal'?'Plan room':f.priceProposal||f.priorAttendance?'Restricted proposal':'Published notice'
  const scope=joined((r.clues||[]).filter(c=>!c.historic&&!/^Closed work package/i.test(c.term)).map(c=>c.trade))
  return [r.name,r.city,r.ref||r.bids.find(b=>b.ref)?.ref,f.name,status,pending?'':datePT(ms),
   pending?'':new Date(ms).toLocaleTimeString('en-US',{timeZone:'America/Los_Angeles',hour:'numeric',minute:'2-digit',timeZoneName:'short'}),
   contacts||'See invitation',combine([office?.email,office?.phone]),url(office?.contactSource),warning||(r.status==='restricted'?'Check eligibility in the prime notice.':''),joined(recipients.map(p=>p.note)),
   url(f.source),joined([url(f.instructions),url(f.portal),url(f.walkSheet),url(f.primeSource),url(f.publication)]),f.asOf,
   'https://terrivant.com/find-work?project='+encodeURIComponent(r.id),basis,url(board?.ownerSource),board?.ownerRevision,scope]
 })
 return {count:lines.length,content:'\ufeff'+[headings,...lines].map(line=>line.map(safe).join(',')).join('\r\n')+'\r\n'}
}

export function agenda(rows,now){
 const unique=new Map()
 for(const r of rows.filter(schedulable))for(const event of r.events){
  if(!upcoming(event,now))continue
  const ms=Date.parse(event.date)
  const href=url(event.url)||url(r.source)
  const key=JSON.stringify([r.id??r.name,event.label,ms,href])
  unique.set(key,{r,label:event.label,ms,href,key})
 }
 return [...unique.values()].sort((a,b)=>a.ms-b.ms)
}

const stamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')
const icalText=s=>String(s).replaceAll('\\','\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&').replace(/[\x00-\x1f\x7f]/g,'')
// RFC 5545 physical lines fit 75 octets, including the continuation space.
function fold(line){
 let result='',width=0
 for(const ch of line){
  const n=ch.codePointAt(0)
  const bytes=n<=127?1:n<=2047?2:n<=65535?3:4
  if(width+bytes>75){result+='\r\n ';width=1}
  result+=ch
  width+=bytes
 }
 return result
}
export function calendar(events,now){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Terrivant//California deadlines//EN','CALSCALE:GREGORIAN']
 for(const {r,ms,label,href,key} of events){
  const title=icalText(combine([label,r.name]))
  const quote=r.requests?.find(f=>f.source===href&&Date.parse(f.quoteDeadline)===ms&&label==='Quote to '+f.name)
  const rule=quote?.leadMinutes?'Calculated from the contractor’s '+quote.leadMinutes+' minute lead time.':null
  const detail=r.id!=null?'Current file · https://terrivant.com/find-work?project='+encodeURIComponent(r.id):''
  lines.push('BEGIN:VEVENT','UID:'+encodeURIComponent(key)+'@terrivant.vercel.app','DTSTAMP:'+stamp(now),
   'DTSTART:'+stamp(ms),'SUMMARY:'+title,'LOCATION:'+icalText(combine([r.address,r.city])),
   'DESCRIPTION:'+icalText([clock.format(ms),rule,quote?.eligibility,quote?.note||r.nextStep,detail,'Snapshot only. Recheck dates and addenda before bidding. A prime due date may differ from the trade cutoff.',href].filter(Boolean).join('\n')))
  if(href)lines.push('URL:'+href)
  const delta=ms-now
  const advance=delta>day?'P1D':delta>3600000?'PT1H':delta>900000?'PT15M':delta>60000?'PT1M':'PT0S'
  lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-'+advance,'DESCRIPTION:'+title,'END:VALARM','END:VEVENT')
 }
 lines.push('END:VCALENDAR')
 return lines.map(fold).join('\r\n')+'\r\n'
}

const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const link=(href,title)=>url(href)?'<a style="text-decoration:underline;color:#287c80" href="'+escape(url(href))+'" rel="noreferrer">'+escape(title)+'</a>':escape(title)
const clip=s=>s?.length>380?s.slice(0,377)+'…':s
export function snapshot(rows,profile,now){
 const calendar=agenda(rows,now)
 const changed=rows.filter(r=>r.recent)
 const highlights=rows.slice().sort((a,b)=>b.score-a.score).slice(0,12)
 const days=calendar.slice(0,15)
 const stats=[rows.length+' results',rows.filter(r=>r.status==='open').length+' open bids',
  changed.length+' updated records',calendar.filter(e=>e.ms<=now+7*day).length+' dates in the next seven days']
 return '<div><strong>TERRIVANT &nbsp; / &nbsp; CALIFORNIA</strong><h1>Weekly work brief</h1>'+
  escape(combine([profile.trade||'All trades',profile.city||profile.market||'All markets',profile.sector||'All project types']))+
  '<p>'+escape(clock.format(now))+' · Last seven days through today</p><b>'+escape(combine(stats))+'</b></div>'+
  '<h2>Upcoming dates</h2><p>Pacific time. Confirm addenda and eligibility with the issuer. Prime bid dates and subcontractor quote cutoffs can differ.</p>'+
  (days.map(e=>'<div><b>'+escape(clock.format(e.ms))+'</b> &nbsp; '+escape(e.label)+' &nbsp; '+link(e.href,e.r.name)+'</div>').join('')||'<p>No upcoming dates in these results.</p>')+
  (calendar.length>days.length?'<small>Showing the first 15 of '+calendar.length+' dates. The calendar export includes the rest.</small>':'')+
  '<h2>Priority projects</h2><p>Showing '+highlights.length+' of '+rows.length+' results. Scores rank fit and timing. They do not predict awards.</p>'+
  highlights.map(r=>{
   const c=contact(r)
   const firms=r.firms.slice(0,3).map(f=>link(f.source,combine([f.name,f.role,f.asOf]))).join(' / ')
   const change=r.recent&&r.changes[0]
   const bid=r.bids.find(b=>b.status===r.status)
   const brief=estimateModel(r,profile.trade,now)
   return '<section><b>'+escape(combine([r.score+' pts',label(r),r.city,r.stage,match(r),r.saved?'Saved':'']))+'</b>'+
    '<h2>'+escape(r.name)+'</h2>'+escape(combine([r.ref,r.address]))+
    '<p>'+escape(clip(r.scope))+'</p>'+
    (change?'<div>Updated · '+escape(combine([change.label,datePT(Date.parse(change.at))]))+'</div>':'')+
    (firms?'<div>Named firms · '+firms+'</div>':'')+
    (c?'<div>Contact · '+link(c.contactSource||c.source,describe(c))+'</div>':'')+
    (bid?'<p>'+escape(clip(combine([bid.eligibility,bid.note])))+' '+link(bid.source,'Procurement record')+'</p>':'')+
    '<p><b>Next step</b> · '+escape(brief.action)+'</p>'+
    (brief.warning?'<p><b>'+escape(brief.warning)+'</b></p>':'')+
    '<p><b>What changed</b> · '+escape(brief.lines.join(' '))+'</p>'+
    '<b>Estimate checklist · '+escape(brief.trade)+'</b><p>'+escape(brief.basis)+'</p><ul>'+brief.items.map(t=>'<li>'+escape(t)+'</li>').join('')+'</ul><small>'+escape(combine([brief.coverage,brief.fileStatus]))+'</small>'+
    '<div>'+brief.links.slice(0,6).map(([href,label])=>link(href,label)).join(' / ')+'</div>'+
    '<p><b>'+escape(r.nextStep)+'</b></p>'+link(r.source,r.publisher||'Project source')+'</section>'
  }).join('')
}

export function report(rows,profile={},format){
 if(!rows.length)return 0
 const now=Date.now()
 if(format==='print'){
  const panel=document.getElementById('printout')
  panel.innerHTML=snapshot(rows,profile,now)
  window.addEventListener('afterprint',()=>panel.replaceChildren(),{once:true})
  window.print()
  return rows.length
 }
 const sheet=['quotes','ask'].includes(format)?pricingSheet(rows,now,format):null
 if(sheet&&!sheet.count)return 0
 if(!sheet&&!['ics','csv'].includes(format))throw Error('Unknown report format')
 const events=format==='ics'?agenda(rows,now):null
 if(events&&!events.length)return 0
 const content=sheet?sheet.content:events?calendar(events,now):csv(rows,now)
 const anchor=document.createElement('a')
 anchor.href=URL.createObjectURL(new Blob([content],{type:(events?'text/calendar':'text/csv')+';charset=utf-8'}))
 anchor.download='Terrivant-'+(sheet?(format==='ask'?'Confirm-times-':'Quote-deadlines-'):'')+datePT(now)+'.'+(sheet?'csv':format)
 document.body.append(anchor)
 anchor.click()
 anchor.remove()
 setTimeout(()=>URL.revokeObjectURL(anchor.href),60000)
 return sheet?.count??events?.length??rows.length
}
