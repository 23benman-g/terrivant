import {classify,tradePricing,day} from '../public/rank.js'
import {quoteBriefs} from './quote-briefs.mjs'

// Publish only editorial examples to visitors. Additional rows come from
// the caller's existing entitlement, never from an unfiltered project index.
const https=value=>{
 try{
  const u=new URL(value)
  return u.protocol==='https:'&&!u.username&&!u.password
 }catch{return false}
}
function companyName(name){
 return name==='Overaa'?'Overaa Construction':name==='Turner Construction Company'?'Turner Construction':name
}
function example(b){
 const listed=b.id==='santarosa'
 const buyer=companyName(b.buyer)
 const timing=b.id==='park'?'Diede needs an hour of lead time. '+b.timing+'.':b.timing
 return {buyer,title:b.title,area:b.area,cities:b.cities,trades:b.trades,date:b.quote,
  expires:b.expires,kind:listed?'listed':b.id==='airport'?'package':'quote',
  timing,description:b.change,scope:b.scope,links:b.links.filter(([,url])=>https(url))}
}
export function networkPricing(watch,entitled=[],now=Date.now()){
 const at=Date.parse(watch?.at)
 if(!watch||watch.unavailable||watch.expired||!(at<=now&&at>now-day))return {available:false,items:[]}
 const items=quoteBriefs(watch,now).map(example).filter(b=>b.links.length)
 for(const row of entitled){
  if(row.partner||row.warning||row.stage==='Closed'||row.boards.some(b=>b.partner)||
    !row.package&&!row.firms.some(f=>f.role==='Soliciting quotes'))continue
  const r=tradePricing(classify(row,now))
  if(r.dateWarning||r.bids.some(b=>b.restrictedContact))continue
  for(const q of r.quotes){
   const due=Date.parse(q.date)
   if(!(due>now)||!https(q.url))continue
   const firm=r.requests.find(f=>f.source===q.url&&Date.parse(f.quoteDeadline)===due)
   const pkg=r.boards.find(m=>m.url===q.url&&!m.stale&&m.package)?.package
   const buyer=companyName(firm?.name||pkg?.firm)
   if(!buyer||typeof buyer!=='string'||firm?.historic||firm?.scheduleOnly)continue
   const board=r.boards.find(m=>!m.stale&&(m.url===q.url||m.tradeRequests?.some(f=>f.source===q.url)))
   const checked=Date.parse(board?.checkedAt)
   const expires=Math.min(due,at+day,checked+day)
   if(!(checked<=now&&expires>now)||board.disputed||board.disposition||board.detail?.failed)continue
   const existing=items.find(i=>Date.parse(i.date)===due&&i.links[0][1]===q.url)
   if(existing){
    if(existing.project===undefined)existing.project=r.id
    continue
   }
   const trades=r.trades.filter(t=>r.clues?.some(c=>c.trade===t&&!c.historic&&!/^Closed work package/i.test(c.term)))
   const email=board.invitation&&firm?.email===board.quoteEmail&&board.url===q.url&&
    /^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(board.quoteEmail)?board.quoteEmail:undefined
   const rule=board.url===q.url&&board.invitation&&board.rule
   const summary=rule||firm?.note
   const notice=firm?.quoteBasis==='notice'
   items.push({project:r.id,buyer,title:r.name,area:[r.city,r.ref].filter(Boolean).join(' · '),cities:[r.city],
    trades,date:q.date,expires,kind:pkg?'package':notice?'notice':'quote',email,
    timing:summary||'Check the invitation for eligibility, addenda and delivery instructions.',
    description:[firm?.eligibility,board.url===q.url&&board.scopeText].filter(Boolean).join(' '),links:[['Bid instructions',q.url]]})
  }
 }
 items.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date)||a.buyer.localeCompare(b.buyer))
 return {available:true,at:watch.at,items}
}

// Augment the sealed explorer through existing stable links, keeping its
// project-specific contacts and search available on both screen sizes.
export function withMemberNetwork(js){
 if(js.includes('data-contractor-network'))return js
 return js.replace('<h2>East Bay network</h2><a href="/directory" class="link">Contractor and developer directory</a>',
  '<h2>Project contacts</h2><a data-contractor-network href="/directory" class="link">Contractor Network →</a> <a class="link" href="/directory?q=Manson%20Construction">Manson Construction →</a>')
  .replace('<a class="nav freeLink" href="/">','<a class="nav freeLink" href="/directory">\'+icon(\'Network\',19)+\'Contractor Network</a><a class="nav freeLink" href="/">')
  .replace("['directory','ContactRound','Directory']","['directory','ContactRound','Contacts']")
}
