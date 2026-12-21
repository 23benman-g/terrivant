import {datePT} from '../public/rank.js'
import {createDecipheriv,createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'

let cached
export function fieldReview(){
 if(cached)return cached
 const v2=process.env.TV_FIELD_REVIEW_2
 const key=v2||process.env.TV_FIELD_REVIEW_1
 if(!key)return {}
 try{
  const bytes=readFileSync(v2?'private/field-v2.bin':'private/field-v1.bin')
  const box=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),bytes.subarray(0,12))
  box.setAuthTag(bytes.subarray(12,28))
  const review=JSON.parse(gunzipSync(Buffer.concat([box.update(bytes.subarray(28)),box.final()]),{maxOutputLength:1500000}))
  if(!review.points||!review.rows||!review.teams)throw Error()
  return cached=review
 }catch{console.warn('Map and trade supplement unavailable');return cached={}}
}
export function siteFor(row,review=fieldReview()){
 const record=review.points?.[row.id]
 if(!record||!row.address)return
 const [hash,lat,lng,kind=0]=record
 if(![0,1,2].includes(kind)||!(lat>37&&lat<38.5&&lng>-123&&lng< -121))return
 if(hash===createHash('sha256').update(row.city+'\n'+row.address).digest('hex').slice(0,24))return {pos:[lat,lng],kind}
}
const currentRole=/^(?:Developer(?: · (?:regional|company|main|corporate|San Francisco) office)?|Affordable housing developer|Housing developer(?: office)?|Soliciting quotes|General contractor(?: · (?:firm bid desk|estimating|office|subcontracting|Parcel A South))?|Awarded contractor|(?:Project )?Applicant(?: and owner| · regional office| · Project Manager)?|Builder|Nonprofit builder(?: · applicant)?)$/i
const norm=x=>String(x||'').trim().toLowerCase()
export function applyReview(r,review=fieldReview()){
 const record=review.rows?.[r.id]
 const verified=record&&record.name===r.name&&record.city===r.city&&record.source===r.source&&
   (!r.signal||r.boards.some(b=>!b.stale&&!b.disputed&&!b.disposition&&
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
  for(const c of m.scopeClues||[])addScope(c.trade,'Invitation mentions '+c.term,m.url)
 if(verified)for(const c of record.clues)if(!c.requires||proof(c.requires))addScope(c.trade,c.term,c.source,c.quantity,c.unit)
 r.suggested=r.suggested.filter(t=>!r.trades.includes(t))
 if(r.bids.some(b=>b.restrictedContact))return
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
  if(!f.name||!f.source?.startsWith('https://')||!['Developer','General contractor','Builder','Architect','Civil engineer','Geotechnical consultant'].includes(f.role))continue
  if(!r.firms.some(t=>!t.historic&&t.name===f.name&&t.role===f.role))
   r.firms.push({name:f.name,role:f.role,source:f.source,note:f.note,asOf:review.checked})
 }
 if(verified)for(const p of record.people){
  const old=r.contacts.find(c=>!c.historic&&(p.person&&norm(c.person||c.name)===norm(p.person)||p.email&&norm(c.email)===norm(p.email)&&(!c.person||c.person==='Purchasing · questions only')))
  const contact={...p,name:p.person||p.name,fieldReview:true,projectNamed:!!p.person&&!p.office&&!p.agencyReview,listed:review.checked}
  if(!old)r.contacts.push(contact)
  else if(!p.historic&&(!old.projectNamed||!old.person||!old.role||old.role==='Notice contact')){
   const extra=old.source
   Object.assign(old,contact,{additionalSource:contact.additionalSource||extra})
  }
 }
 for(const firm of r.firms){
  if(!firm.source?.startsWith('https://')||firm.historic||!currentRole.test(firm.role))continue
  const team=review.teams?.[firm.name]
  if(!Array.isArray(team))continue
  for(const c of team.filter(p=>p.referral)){
   if(r.contacts.some(p=>!p.historic&&norm(p.person)===norm(c.person)))continue
   r.contacts.push({...c,office:true,firm:firm.name,name:c.person+' · '+firm.name,source:firm.source,nameSource:c.source})
  }
 }
 if(r.contacts.some(c=>c.fieldReview&&!c.historic))delete r.office
}
