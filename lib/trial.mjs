import {marketOf,findCity} from '../public/markets.js'
import {classify,cityMatch,day,tradePricing} from '../public/rank.js'
// Legacy trials stay fixed across devices, sessions and filters. A closed project leaves an
// empty slot rather than silently unlocking a different record.
const selection=[
 [589,'Berkeley','27-11815-C'], [601,'Orinda','0672-6U6265'],
 [567,'Pleasant Hill','Project 01-24'], [585,'San Leandro','RFPQ 23068'],
 [588,'Richmond','135-2505'], [598,'Emeryville','19594A'],
 [605,'Brentwood','0672-6D9M03'], [608,'Discovery Bay','0672-6U2128'],
 [610,'Antioch','0662-6R4166'], [611,'Walnut Creek','2182']
]
export const trialLimit=selection.length
// Regional rows are not in the numbered East Bay catalog. Grant a fixed slot
// only to a current, public-source project, never a private invitation.
function regionalFile(r){
 if(!r.signal||!['east','north','south','peninsula','delta'].includes(marketOf(r))||
  !/^[a-z][a-z0-9]*-[a-f0-9]{20}$/.test(r.id)||!r.name||!r.city||!/^https:\/\//.test(r.source)||
  r.boards?.length!==1||r.partner)return false
 const b=r.boards[0]
 const writtenRequest=b.revisionCheck?.proposalDeadline&&r.firms?.some(f=>f.explicitProposal&&
   f.source===b.url&&f.quoteDeadline===b.revisionCheck.proposalDeadline)
 // Some East Bay requests exist only on a public prime board. A planning
 // record, an unrecognized location or a contractor submission cannot
 // unlock an extra East Bay file.
 if(marketOf(r)==='east'&&(!b.invitation&&!writtenRequest||b.detail?.failed||b.restrictedContact||
    findCity(r.city)?.region!=='east'||b.city!==r.city||!b.checkedAt))return false
 return b.id===r.id&&b.url===r.source&&!b.partner&&!b.stale&&!b.disputed&&!b.disposition&&
   Boolean(b.regionalPlan||b.northPlan||b.invitation||writtenRequest||b.ownerBid||b.stage==='Trade forecast')
}
// Pick once at claim time. Bind each slot to a stable project identity.
export function selectTrial(rows,trade='',city='',now=Date.now()){
 const current=new Map()
 for(const r of rows){
  if(r.stage==='Closed'||r.warning)continue
  const regional=regionalFile(r)
  if(regional?!city&&!trade:!Number.isInteger(r.id)||r.signal)continue
  const active=tradePricing(classify(r,now))
  if(regional&&r.boards[0].invitation&&!active.quotes.length)continue
  if(['closed','cancelled','rejected','stale','results','award'].includes(active.status)||active.dateWarning)continue
  const direct=!!trade&&r.trades.includes(trade),near=!!city&&cityMatch(r,city)
  const inferred=!!trade&&!direct&&r.suggested.includes(trade)
  const fits=(!trade||direct||inferred)&&(!city||near)
  if(regional&&city&&!near&&marketOf({city})!==marketOf(r))continue
  const timed=active.quotes.some(q=>Date.parse(q.date)>=now+day)
  if(regional&&marketOf(r)==='east'&&(!fits||trade&&!direct||!timed||
     !(Date.parse(r.boards[0].checkedAt)<=now&&Date.parse(r.boards[0].checkedAt)>now-day)))continue
  const score=Number(fits)*400+Number(direct)*160+Number(near)*60+Number(inferred)*20+Number(timed)*40+
    Number(active.quotes.length>0)*35+Number(active.requests.length>0)*15+
    Number(active.events.length>0)*14+Number(r.contacts.some(c=>c.projectNamed&&!c.historic))*6+
    Number(!r.warning)*4-Number(active.events.length>0&&active.events.every(e=>Date.parse(e.date)<now+day))*20
  current.set(r.id,{r,score,fits})
 }
 const ranked=[...current.values()].sort((a,b)=>b.score-a.score||(Number.isInteger(a.r.id)&&Number.isInteger(b.r.id)?b.r.id-a.r.id:String(a.r.id).localeCompare(String(b.r.id))))
 if(!ranked.some(item=>item.fits))return []
 const matches=ranked.filter(item=>item.fits).map(item=>item.r)
 const others=ranked.filter(item=>!item.fits).map(item=>item.r)
 const examples=trialRows(others,selection.slice(0,2))
 // A new trial should lead with the requested scope. Keep legacy picks fixed.
 // If there are fewer than ten matches, the remaining files are still available
 // to browse when the user clears filters.
 const nearby=others.filter(r=>trade&&r.trades.includes(trade)&&city&&marketOf(r)===marketOf({city})&&!examples.includes(r))
 return [...matches,...nearby,...examples,...others.filter(r=>!examples.includes(r)&&!nearby.includes(r))].slice(0,trialLimit)
  .map(r=>[r.id,r.city,String(r.ref||''),r.name,r.source])
}
// Counts only. Re-run selection at activation, because a notice may have
// changed while the visitor was reading the preview.
export function trialFit(rows,trade='',city='',now=Date.now()){
 const selected=trialRows(rows,selectTrial(rows,trade,city,now))
 const fits=selected.filter(r=>(!city||cityMatch(r,city))&&(!trade||r.trades.includes(trade)||r.suggested.includes(trade)))
 const direct=fits.filter(r=>!trade||r.trades.includes(trade))
 const dated=direct.filter(r=>(!trade||r.clues?.some(c=>c.trade===trade&&!c.historic&&!/^Closed work package/i.test(c.term)))&&
   tradePricing(classify(r,now)).quotes.length>0)
 return {files:selected.length,matches:fits.length,possible:fits.length-direct.length,dated:dated.length}
}
export function trialRows(rows,picks=selection){
 const byId=new Map(rows.filter(r=>(!r.signal||regionalFile(r))&&r.stage!=='Closed').map(r=>[r.id,r]))
 if(!Array.isArray(picks))return []
 return picks.slice(0,trialLimit).map(([id,city,ref,name,source])=>{
  const r=byId.get(id)
  if(r?.signal&&(!name||!source))return null
  return r?.city===city&&String(r.ref||'')===ref&&(!name||name===r.name)&&(!source||source===r.source)?r:null
 }).filter(Boolean)
}
export function trialWork(work,picks){
 const rows=trialRows(work.rows,picks),ids=new Set(rows.map(r=>r.id))
 return {full:false,trial:true,trialLimit,rows,count:rows.length,total:work.total,at:work.at,healthy:work.healthy,
  sourceCount:work.sourceCount,revision:work.revision,cities:work.cities,trades:work.trades,sectors:work.sectors,
  history:work.history.filter(h=>ids.has(h.project))}
}
export function trialAlerts(workRows,records,picks){
 const rows=trialRows(workRows,picks)
 const board=new Set(rows.flatMap(r=>r.boards.map(b=>b.id)))
 return records.filter(r=>board.has(r.id)||rows.some(p=>r.id==='reviewed-'+p.id||r.id?.startsWith('quote-'+p.id+'-')))
}

// Mailbox equivalence is used for trial claims only. Never merge sessions,
// profiles, billing accounts or project data belonging to different logins.
export function mailbox(address){
 const [local,domain]=address.trim().toLowerCase().split('@')
 if(domain==='gmail.com'||domain==='googlemail.com')return local.split('+')[0].replaceAll('.','')+'@gmail.com'
 if(['outlook.com','hotmail.com','live.com','icloud.com','proton.me','protonmail.com'].includes(domain))return local.split('+')[0]+'@'+domain
 return null
}
