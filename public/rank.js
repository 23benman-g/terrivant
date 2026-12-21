// Displayed points are additive. These are work priorities, never win probabilities.
export const day=86400000
export const datePT=ms=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'}).format(ms)
export const current=(date,now,days=7)=>Date.parse(date)<=now&&Date.parse(date)>now-days*day
export const names={open:'Open bid',restricted:'Restricted',qualification:'Qualifications',closed:'Deadline passed',stale:'Recheck required',notice:'Check notice',award:'Award recorded',forecast:'Forecast',cancelled:'Cancelled',rejected:'Bids rejected',results:'Results posted',unknown:'No bid confirmed',prime:'Prime schedule',board:'Board notice',early:'Early planning',planning:'Project record'}
export function stateOf(b,now){
 if(!b?.source||!Object.hasOwn(names,b.kind))return 'unknown'
 if(!['open','restricted'].includes(b.kind))return b.kind
 if(!Number.isFinite(Date.parse(b.due)))return 'notice'
 if(Date.parse(b.due)<=now)return 'closed'
 if(!current(b.checked,Date.parse(datePT(now))))return 'stale'
 if(['Request for qualifications','Prequalification'].includes(b.method))return 'qualification'
 return b.kind==='restricted'||Date.parse(b.walk)<=now?'restricted':'open'
}
export function events(r,now){
 const list=[]
 for(const b of r.bids.filter(b=>['open','restricted','qualification'].includes(b.status))){
  for(const [label,k] of [['Site visit','walk'],['Questions due','questions'],[b.status==='qualification'?'Qualifications due':'Bid due','due']]){
   if(Date.parse(b[k])>now)list.push({label,date:b[k],url:b.source})
  }
 }
 for(const f of r.firms)if(Date.parse(f.quoteDeadline)>now)list.push({label:'Quote to '+f.name,date:f.quoteDeadline,url:f.source})
 for(const m of r.boards){
  if(m.stale||Date.parse(m.deadline)<=now||!m.deadline||list.some(x=>Date.parse(x.date)===Date.parse(m.deadline)))continue
  list.push({label:m.stage==='Prime bid date'?'Prime bid due':'Board date · confirm',date:m.deadline,url:m.url})
 }
 return list.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))
}
export function classify(r,now=Date.now()){
 // Never turn a conflicting bulletin or a secondary-only time into a calendar reminder.
 const dates=r.boards.filter(m=>!m.stale&&m.deadline).map(m=>Date.parse(m.deadline))
 const conflict=r.bids.length===1&&dates.length&&r.bids[0].due&&!dates.includes(Date.parse(r.bids[0].due))
 const unconfirmed=r.bids.some(b=>/malformed time|time unconfirmed|conflicting times/i.test(b.note||''))
 const removed=r.changes.some(h=>h.type==='removed'&&!r.boards.some(b=>b.id===h.id)&&h.before?.deadline&&r.bids.some(b=>Date.parse(b.due)===Date.parse(h.before.deadline))&&Date.parse(h.at)>Date.parse(r.bids[0]?.checked||'1970-01-01'))
 const dateWarning=removed?'Listing removed from the source board. Confirm availability with the issuer.':conflict?'Board and project deadlines differ. Verify the latest addendum before scheduling.':unconfirmed?'The issuer’s time needs confirmation. Check the notice before scheduling.':''
 const statuses=r.bids.map(b=>({...b,status:(conflict||removed)&&['open','restricted','qualification'].includes(stateOf(b,now))?'stale':stateOf(b,now)}))
 const early=['Planned','Proposed','In review'].includes(r.stage)&&statuses.every(b=>b.status==='forecast')
 const stale=r.boards.length>0&&r.boards.every(b=>b.stale)
 const status=['open','restricted','qualification','stale','award','results','closed','cancelled','rejected','notice','forecast'].find(s=>statuses.some(b=>b.status===s))||
  (stale?'stale':r.signal?r.stage==='Prime bid date'?'prime':'board':early?'early':'planning')
 return {...r,status,early,bids:statuses,dateWarning,events:dateWarning?[]:events({...r,bids:statuses},now)}
}
export const cityMatch=(r,city)=>!city||r.city.split(/\s*[/,;|]\s*/).includes(city)
export function rank(r,p={},now=Date.now()){
 const direct=!!p.trade&&r.trades.includes(p.trade),inferred=!!p.trade&&!direct&&r.suggested.includes(p.trade)
 const contact=r.contacts.some(c=>!c.historic&&(c.email||c.phone))
 const recent=r.changes.some(c=>current(c.at,now))
 const active=r.status==='open',prime=r.status==='prime'
 const restricted=['restricted','qualification'].includes(r.status)
 const terminal=['closed','award','cancelled','rejected','results','stale'].includes(r.status)
 const city=cityMatch(r,p.city),sector=!p.sector||r.type===p.sector
 const points=[]
 const add=(label,n)=>{if(n)points.push([label,n])}
 if(p.trade)add(direct?'Trade in source':inferred?(r.signal?'Estimated board category':'Possible trade by type'):'',direct?30:inferred?10:0)
 else add('All trades selected',15)
 if(city)add(p.city?'In your area':'East Bay',p.city?15:10)
 if(sector)add(p.sector?'Project type match':'Any project type',p.sector?10:5)
 add(active?'Open bid':prime?'Prime schedule':restricted?'Eligibility to check':r.early?'Early stage':'Project lead',active?20:prime?17:restricted?10:r.early?12:terminal?0:5)
 if(contact)add('Published contact',10)
 if(recent)add('Changed this week',5)
 if(r.events.length&&!terminal)add('Upcoming date',10)
 const next=r.events[0],due=next?.date
 const nextStep=r.dateWarning?'Confirm the listing and current dates with the issuer.':terminal?r.status==='stale'?'Recheck the issuer before relying on this record.':r.status==='award'?'Check the awarded contractor for remaining packages.':'Look for a reissue or a follow-on package.':
  next?.label==='Site visit'?'Check attendance requirements and register for the walk.':
  next?.label==='Questions due'?'Send scope questions before the cutoff.':
  prime?'Ask the prime for trade plans and an earlier quote cutoff.':
  restricted?'Check prequalification and attendance rules first.':
  active?'Read addenda and confirm the quote cutoff with each prime.':
  r.early?'Confirm the next hearing and ask who is handling preconstruction.':
  contact?'Check the project team and ask for the current bid schedule.':'Check the source for the current project contact.'
 return {...r,score:points.reduce((s,x)=>s+x[1],0),points,direct,inferred,contact,recent,terminal,due,nextStep,
  match:city&&sector&&(!p.trade||direct||(!p.exact&&inferred))}
}
export function csvCell(s){
 let value=String(s??'').replace(/[\x00-\x1f]/g,' ')
 if(/^\s*[-=+@]/.test(value))value="'"+value
 return '"'+value.replaceAll('"','""')+'"'
}
