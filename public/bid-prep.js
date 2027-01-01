import {datePT,tradePricing} from './rank.js'

// A filtered, read-only schedule. Preparation dates never contribute to price counts.
// Public-owner closings, ambiguous deadlines and prior-attendance proposals stay out.
export function prepSchedule(rows,now=Date.now(),trade=''){
 const entries=[],days=new Map(),seen=new Set()
 const until=now+21*86400000
 for(const raw of rows){
  if(raw.terminal||raw.dateWarning||raw.warning||['Won','Lost','Submitted'].includes(raw.tracking?.stage))continue
  const r=tradePricing(raw)
  const sourced=!trade||r.trades?.includes(trade)&&r.clues?.some(c=>c.trade===trade&&!c.historic&&!/^Closed work package/i.test(c.term))
  for(const e of r.events){
   const ms=Date.parse(e.date)
   if(!(ms>now&&ms<=until)||!/(?:Z|[+-]\d\d:\d\d)$/.test(e.date))continue
   const price=!!e.quote
   if(price){
    if(!sourced||!r.quotes.some(q=>q.label===e.label&&q.url===e.url&&q.date===e.date))continue
   }else if(!/^(?:Questions due|Site visit|Walk registration due|Virtual pre-bid)/.test(e.label))continue
   const date=datePT(ms)
   const key=JSON.stringify([r.id,e.label,ms,e.url])
   if(seen.has(key))continue
   seen.add(key)
   const firm=price&&r.requests.find(f=>f.source===e.url&&Date.parse(f.quoteDeadline)===ms)
   const basis=firm?.quoteBasis==='lead'||firm?.leadMinutes?'Lead time':firm?.quoteBasis==='portal'?'Plan room':'Published'
   const kind=price?basis:/^Questions/.test(e.label)?'Questions':/^Walk registration/.test(e.label)?'Registration':'Visit or meeting'
   const count=days.get(date)||{date,prices:0,prep:0}
   if(price)count.prices++
   else count.prep++
   days.set(date,count)
   entries.push({r,e,date,ms,kind,price})
  }
 }
 entries.sort((a,b)=>a.ms-b.ms||a.r.name.localeCompare(b.r.name))
 const busy=[...days.values()].filter(d=>d.prices>=2).sort((a,b)=>b.prices-a.prices||a.date.localeCompare(b.date))
 return {entries,busy,prices:entries.filter(e=>e.price).length}
}
export function prepRows(schedule){
 const map=new Map()
 for(const {r,e} of schedule.entries){
  if(!map.has(r.id))map.set(r.id,{...r,events:[]})
  map.get(r.id).events.push(e)
 }
 return [...map.values()]
}
