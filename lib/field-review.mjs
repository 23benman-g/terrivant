import {datePT,current} from '../public/rank.js'
import {createDecipheriv,createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'

function readReview(path,key){
 const bytes=readFileSync(path)
 const box=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),bytes.subarray(0,12))
 box.setAuthTag(bytes.subarray(12,28))
 return JSON.parse(gunzipSync(Buffer.concat([box.update(bytes.subarray(28)),box.final()]),{maxOutputLength:1500000}))
}
// Extend an independently maintained catalog without overwriting staff or
// overriding an existing project, eligibility restriction or newer source.
export function combineReview(base,addition){
 if(!addition||addition.checked!==base.checked||!addition.rows||!addition.teams)return base
 const rows={...base.rows},teams={...base.teams}
 const merge=(before=[],extra=[],key)=>[...before,...extra.filter(x=>!before.some(y=>key(y)===key(x)))]
 for(const [name,people] of Object.entries(addition.teams)){
  teams[name]=merge(teams[name],people,p=>norm(p.person))
 }
 for(const [id,updates] of Object.entries(addition.rows)){
  const row=rows[id]
  if(!row){rows[id]=updates;continue}
  if(['name','city','source'].some(k=>row[k]!==updates[k])||
     ['ref','listing'].some(k=>row[k]&&updates[k]&&row[k]!==updates[k]))continue
  const contact=c=>[norm(c.person||c.name),!!c.historic].join('|')
  const existing=new Set((row.people||[]).filter(p=>!p.historic).map(p=>norm(p.person||p.name)))
  const people=(updates.people||[]).filter(c=>!c.historic||!existing.has(norm(c.person||c.name)))
  rows[id]={...updates,...row,people:merge(row.people,people,contact),
   firms:merge(row.firms,updates.firms,f=>norm(f.name)+'|'+f.role),
   clues:merge(row.clues,updates.clues,c=>[c.trade,c.source,c.term].join('|')),
   identities:merge(row.identities,updates.identities,c=>[c.name,c.role,c.source].join('|'))}
 }
 return {...base,rows,teams}
}
let cached
export function fieldReview(){
 if(cached)return cached
 for(const version of [3,2,1]){
  const key=process.env['TV_FIELD_REVIEW_'+version]
  if(!key)continue
  try{
   let review=readReview('private/field-v'+version+'.bin',key)
   if(!review.points||!review.rows||!review.teams)throw Error()
   // Each supplement is a complete edition. Never mix entries from older
   // editions back into a current review after a correction or withdrawal.
   for(const edition of [2,1]){
    const addKey=process.env['TV_ASSIGNMENTS_'+edition]
    if(!addKey)continue
    try{
     const updated=combineReview(review,readReview('private/assignments-'+edition+'.bin',addKey))
     if(updated!==review){review=updated;break}
    }
    catch{console.warn('Supplemental review unavailable for edition '+edition)}
   }
   // Separate, additive research. A missing or superseded file cannot remove a
   // valid assignment or change a portal-only instruction.
   for(const n of [3,2,1]){
    const key=process.env['TV_PROJECT_CONTACTS_'+n]
    if(!key)continue
    try{
     const complete=combineReview(review,readReview('private/project-contacts-'+n+'.bin',key))
     if(complete!==review){review=complete;break}
    }catch{console.warn('Project contact supplement unavailable for edition '+n)}
   }
   return cached=review
  }catch{console.warn('Field review unavailable for version '+version)}
 }
 return {}
}
export function siteFor(row,review=fieldReview()){
 const record=review.points?.[row.id]
 if(!record||!row.address)return
 const [hash,lat,lng,kind=0]=record
 if(![0,1,2].includes(kind)||!(lat>37&&lat<38.5&&lng>-123&&lng< -121))return
 if(hash===createHash('sha256').update(row.city+'\n'+row.address).digest('hex').slice(0,24))return {pos:[lat,lng],kind}
}
const currentRole=/^(?:Developer(?: · (?:regional|company|main|corporate|San Francisco) office)?|Affordable housing developer|Housing developer(?: office)?|Soliciting quotes|General contractor(?: · (?:firm bid desk|estimating|office|subcontracting|Parcel A South))?|Master developer · California properties office|Awarded contractor|(?:Project )?Applicant(?: and owner| · regional office| · Project Manager)?|Builder|Nonprofit builder(?: · applicant)?)$/i
const norm=x=>String(x||'').trim().toLowerCase()
// A schedule flagged for manual review stays untimed until the GC's trade page,
// the specific invitation and a separately dated owner notice all agree.
function confirmRoom(r,t,now){
 if(!t||r.signal||r.bids.length!==1||!t.eligibility||!t.note||!t.name||!t.agency||
    !t.portal?.startsWith('https://')||!t.source?.startsWith('https://app.buildingconnected.com/public/')||
    !current(t.reviewedAt,now)||!(Date.parse(t.quoteDeadline)>now&&Date.parse(t.quoteDeadline)<Date.parse(t.primeDeadline))||
    datePT(Date.parse(t.quoteDeadline))!==datePT(Date.parse(t.primeDeadline)))return
 const b=r.bids[0]
 if(!['restricted','open'].includes(b.kind)||b.source!==t.primeSource||b.due!==t.primeDeadline||b.ref!==t.ref||
    !current(b.checked,Date.parse(datePT(now)))||!t.ref||!t.primeSource?.startsWith('https://'))return
 const m=r.boards.find(v=>v.invitation&&v.id===t.id&&v.url===t.source&&v.title===t.title&&v.city===r.city&&v.agency===t.agency)
 if(!m||m.stale||m.disputed||m.disposition||m.detail?.failed||m.addenda||m.walk!==t.walk||
    m.deadline!==t.quoteDeadline||m.published!==t.published||!current(m.checkedAt,now,1))return
 r.firms=r.firms.map(f=>f.role==='Soliciting quotes'&&f.invitation&&f.planRoom&&!f.historic&&
    f.name===t.name&&f.source===t.source&&f.scheduleOnly===m.deadline&&f.primeDeadline===b.due&&f.portal===t.portal?
    {...f,scheduleOnly:undefined,quoteDeadline:m.deadline,tradeReview:t.reviewedAt,eligibility:t.eligibility,
     note:t.note,primeSource:b.source}:f)
}
export function applyReview(r,review=fieldReview(),now=Date.now()){
 const record=review.rows?.[r.id]
 const verified=record&&record.name===r.name&&record.city===r.city&&record.source===r.source&&(!record.ref||r.ref===record.ref)&&
   (!r.signal||r.boards.some(b=>!b.stale&&!b.disputed&&!b.disposition&&
     (!record.ref||b.id===r.id&&b.url===r.source&&b.ref===record.ref)&&
     (!record.listing||b.id===r.id&&b.url===r.source&&b.listedDate===record.listing)))
 const proof=url=>r.firms.some(f=>!f.historic&&(f.source===url||
  /^https:\/\/dbejournal\.com\/index\.php\?show_ad=\d+$/.test(url)&&f.source==='https://www.dbegoodfaith.com/item.php?ad_adid='+url.split('=').pop()+'&item_type=ads')&&f.role==='Soliciting quotes')
 const addScope=(trade,term,source,quantity,unit)=>{
  if(!trade||!term||!source?.startsWith('https://'))return
  if(!r.trades.includes(trade))r.trades.push(trade)
  if(!r.clues.some(c=>c.source===source&&c.trade===trade&&c.term===term)){
   r.clues.push({trade,term,source,fieldReview:true,...(quantity>0?{quantity,unit}:{})})
  }
 }
 for(const m of r.boards)if(!m.stale&&!m.disputed&&!m.disposition&&m.invitation)
  for(const c of m.scopeClues||[])addScope(c.trade,c.source?c.term:'Invitation mentions '+c.term,c.source||m.url)
 if(verified)for(const c of record.clues)if(!c.requires||proof(c.requires))addScope(c.trade,c.term,c.source,c.quantity,c.unit)
 r.suggested=r.suggested.filter(t=>!r.trades.includes(t))
 if(r.bids.some(b=>b.restrictedContact))return
 // A reviewed portal instruction also applies to legacy addresses on this
 // job. Apply it before matching names or offering a route to a firm.
 const portal=r.contacts.find(c=>!c.historic&&c.portalOnly)||
   (verified&&record.people?.find(c=>!c.historic&&c.portalOnly))
 if(portal){
  r.contacts=[{...portal,name:portal.name||portal.person||r.publisher,phone:undefined,email:undefined}]
  delete r.office
  return
 }
 if(verified)confirmRoom(r,record.room,now)
 // Legacy contacts often stored a display label only. Use the explicitly
 // reviewed identity, never a heuristic split of a person or company name.
 if(verified)for(const p of record.identities||[]){
  if(!p.person||!p.source?.startsWith('https://')||!(p.email||p.phone))continue
  const i=r.contacts.findIndex(c=>!c.historic&&!c.office&&!c.agencyReview&&!c.person&&
   ['name','role','source','contactSource','phone','email'].every(k=>(c[k]||'')===(p[k]||'')))
  if(i<0)continue
  r.contacts[i]={...r.contacts[i],person:p.person,projectNamed:!p.planning,agencyReview:!!p.planning,
   identityReviewed:true,listed:review.checked,...(p.shared?{sharedRoute:true}:{}),...(p.also?{additionalSource:p.also}:{})}
 }
 // A separately priced subcontract can be published by an owner’s operating contractor.
 // Keep the dated board evidence intact. Price times come only from the reviewed solicitation.
 const offer=verified&&record.priceProposal
 if(offer&&r.signal&&!r.bids.length&&r.boards.length===1&&offer.eligibility&&offer.name&&
   offer.source?.startsWith('https://')&&offer.instructions?.startsWith('https://')&&
   /T.*(?:Z|[+-]\d\d:\d\d)$/.test(offer.quoteDeadline)&&Number.isFinite(Date.parse(offer.quoteDeadline))&&
   datePT(Date.parse(offer.quoteDeadline))===record.listing&&!r.boards[0].deadline&&!r.boards[0].invitation&&
   !r.boards[0].addenda&&!r.boards[0].detail?.failed&&!r.firms.some(f=>f.source===offer.source)){
  const entry={...offer,role:'Soliciting quotes',asOf:review.checked,priceProposal:true,verifiedOn:r.id}
  const m=r.boards[0]
  r.boards=[{...m,tradeRequests:[...(m.tradeRequests||[]),entry]}]
  r.firms.push(entry)
 }
 if(verified)for(const f of record.firms||[]){
  if(!f.name||!f.source?.startsWith('https://')||!['Developer','General contractor','Builder','Architect','Civil engineer','Geotechnical consultant','Program applicant'].includes(f.role))continue
  if(!r.firms.some(t=>!t.historic&&t.name===f.name&&t.role===f.role))
   r.firms.push({name:f.name,role:f.role,source:f.source,note:f.note,asOf:review.checked})
 }
 if(verified)for(const p of record.people){
  if(p.matchAddress&&p.matchAddress!==r.address)continue
  if((p.filingContact||p.walkAttendee)&&(!p.note||!p.source?.startsWith('https://')||
     p.nameMatch&&!p.contactSource?.startsWith('https://')))continue
  if(p.programReferral&&(!p.office||!p.note||!p.contactSource?.startsWith('https://')||
    r.contacts.some(c=>!c.historic&&!c.programReferral&&(c.phone||c.email))))continue
  if(p.historic&&p.person&&r.contacts.some(c=>!c.historic&&norm(c.person||c.name)===norm(p.person)))continue
  const old=r.contacts.find(c=>!c.historic&&!p.historic&&(p.person&&norm(c.person||c.name)===norm(p.person)||p.email&&norm(c.email)===norm(p.email)&&(!c.person||c.person==='Purchasing · questions only')))
  const contact={...p,name:p.person||p.name,fieldReview:true,projectNamed:!!p.person&&!p.filingContact&&!p.walkAttendee&&!p.office&&!p.agencyReview&&!p.programReferral&&!p.reportContact,listed:review.checked}
  // A current county buyer takes priority. Restore the reviewed title and
  // context only for the same source, person and published business channel.
  if(r.signal&&r.boards.some(b=>!b.stale&&b.id===r.id&&b.agencySource===p.source)){
   if(old&&old.source===p.source&&old.person&&norm(old.person)===norm(p.person)&&
      old.email&&norm(old.email)===norm(p.email)&&old.phone&&
      old.phone.replace(/\D/g,'')===String(p.phone||'').replace(/\D/g,'')){
    Object.assign(old,{role:p.role,note:p.note,fieldReview:true})
   }
   continue
  }
  if(!old){
   if(!p.historic||!r.contacts.some(c=>c.historic&&norm(c.person||c.name)===norm(p.person||p.name)))r.contacts.push(contact)
  }
  else if(!p.historic&&!p.filingContact&&!p.walkAttendee&&(!old.projectNamed||!old.person||!old.role||old.role==='Notice contact')){
   const extra=old.source
   Object.assign(old,contact,{additionalSource:contact.additionalSource||extra})
  }
 }
 for(const firm of r.firms){
  if(!firm.source?.startsWith('https://')||firm.historic||!currentRole.test(firm.role))continue
  const team=review.teams?.[firm.name]
  if(!Array.isArray(team))continue
  for(const c of team.filter(p=>p.referral)){
   if(r.contacts.some(p=>!p.historic&&(norm(p.person)===norm(c.person)||
      p.email&&c.email&&norm(p.email)===norm(c.email)&&norm(p.name?.split(' · ')[0])===norm(c.person))))continue
   r.contacts.push({...c,office:true,firm:firm.name,name:c.person+' · '+firm.name,source:firm.source,nameSource:c.source})
  }
 }
 if(r.contacts.some(c=>c.fieldReview&&!c.historic))delete r.office
}
