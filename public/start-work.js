import {tradePricing,day} from './rank.js'
import {availableBriefs} from './quote-brief.js'

// A contractor may be able to quote a project even when a different
// package on the same project is restricted. Start with one current,
// specifically attributable request, never with a planning stage.
export function firstRequest(rows,briefs,scope={},now=Date.now()){
 const {trade='',city='',market='',sector='',mode='all'}=scope
 if(mode==='early')return
 const candidates=[]
 for(const row of rows){
  if(row.terminal||row.warning||row.dateWarning||row.bids.some(b=>b.restrictedContact))continue
  if(trade&&(!row.trades.includes(trade)||!row.clues?.some(c=>c.trade===trade&&!c.historic&&!/^Closed work package/i.test(c.term))))continue
  const r=tradePricing(row)
  for(const q of r.quotes){
   const firm=r.requests.find(f=>f.source===q.url&&Date.parse(f.quoteDeadline)===Date.parse(q.date))
   if(!firm||firm.historic||firm.scheduleOnly||firm.quoteBasis==='notice'||!(Date.parse(q.date)>now)||!/^https:\/\//.test(q.url))continue
   candidates.push({id:r.id,title:r.name,area:r.city,buyer:firm.name,date:q.date,url:q.url,kind:'Quote to',saved:r.saved})
  }
 }
 if(!sector)for(const b of availableBriefs(briefs,{trade,city},now)){
  if(b.id==='santarosa'||market&&market!==(b.market||'east')||!/^https:\/\//.test(b.links[0]?.[1]))continue
  candidates.push({title:b.title,area:b.area,buyer:b.buyer,date:b.quote,url:b.links[0][1],
   kind:b.id==='airport'?'Trade package for':'Quote to',tip:b.scope?.[trade]})
 }
 // Give contractors a useful amount of time to prepare. Keep last-minute
 // work in the deadline list and prefer an actionable window when possible.
 const order=c=>Number(Date.parse(c.date)-now<day)
 return candidates.sort((a,b)=>order(a)-order(b)||Date.parse(a.date)-Date.parse(b.date))[0]
}
export function displayEvent(label){
 return label==='Bid due'?'Prime bid due':label
}
export function directoryLookup(term){
 return '/directory'+(term?'?q='+encodeURIComponent(term.trim()):'')
}
