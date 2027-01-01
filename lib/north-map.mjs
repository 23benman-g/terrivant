// North Bay map shares the same verified clock and availability decisions as Find Work.
// Anonymous views receive city aggregates, never the member record, contact or site pin.
import {marketOf} from '../public/markets.js'
import {classify,tradePricing} from '../public/rank.js'

export function northMap(rows,{full=false,market='north',trade='',now=Date.now(),at}={}){
 const pricing={published:0,lead:0,supply:0,nearbyLake:0},groups=new Map(),projects=[],trades=new Set(),counts={records:0,permits:0,forecasts:0,planning:0,construction:0,agency:0,quotes:0,other:0,sites:0,tracked:0}
 for(const record of rows){
  if(marketOf(record)!==market)continue
  const r=tradePricing(classify(record,now))
  if(['closed','rejected','results','award','cancelled','stale'].includes(r.status))continue
  const board=r.boards.find(b=>!b.stale)
  if(!board)continue
  const terms=[...new Set([...r.trades,...r.suggested])]
  for(const name of terms)trades.add(name)
  if(trade&&!terms.includes(trade))continue
  const city=record.city
  const direct=!trade||r.trades.includes(trade)&&r.clues?.some(c=>c.trade===trade&&!c.historic&&!/^Closed work package/i.test(c.term))
  const kind=r.quotes.length&&direct?'quotes':board.permit?'permits':r.stage==='Trade forecast'?'forecasts':board.regionalPlan||board.northPlan?(r.stage==='Construction'?'construction':'planning'):
    board.ownerBid&&!r.dateWarning&&r.events.some(e=>e.date===board.deadline)?'agency':'other'
  const point=board.point
  const pos=Array.isArray(point)&&point.length===2&&point.every(Number.isFinite)&&point[0]>(market==='north'?37.7:36.8)&&point[0]<39.7&&point[1]>-124&&point[1]<-121.2?point:null
  const key=city+'|'+kind
  if(!groups.has(key))groups.set(key,{city,kind,total:0,cutoffs:0,sites:0,explicit:0})
  const group=groups.get(key)
  group.total++
  group.sites+=Number(!!pos)
  if(kind==='quotes'){
   group.cutoffs+=r.quotes.length
   for(const q of r.quotes){
    const f=r.requests.find(f=>f.source===q.url&&Date.parse(f.quoteDeadline)===Date.parse(q.date))
    if(f?.quoteBasis==='lead'||f?.leadMinutes)pricing.lead++
    else if(/supplier quote only|equipment (?:purchase|supply) only/i.test(f?.eligibility||board.eligibility||''))pricing.supply++
    else pricing.published++
    if(['Lakeport','Lake County'].includes(city))pricing.nearbyLake++
   }
  }
  group.explicit+=Number(!!trade&&direct)
  counts.records++
  counts.sites+=Number(!!pos)
  counts.tracked+=Number(!!(board.regionalPlan||board.northPlan||board.ownerBid))
  counts[kind]+=kind==='quotes'?r.quotes.length:1
  if(full)projects.push({id:r.id,name:r.name,city,kind,pos,...(board.permit?{valuation:board.valuation,permitDay:board.permitDay}:{}),phase:board.phase||r.stage,
   address:board.address||'',ref:board.ref||'',publisher:r.publisher,
   explicit:!!trade&&direct,terms:terms.slice(0,6),
   date:kind==='quotes'?r.quotes[0].date:kind==='agency'?board.deadline:null})
 }
 return {full,at,market,counts,pricing,trade,trades:[...trades].sort(),areas:[...groups.values()],...(full?{projects}:{})}
}
