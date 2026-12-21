import {createDecipheriv,createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'

let cached
export function fieldReview(){
 if(cached)return cached
 if(!process.env.TV_FIELD_REVIEW_1)return {}
 try{
  const bytes=readFileSync('private/field-v1.bin')
  const box=createDecipheriv('aes-256-gcm',Buffer.from(process.env.TV_FIELD_REVIEW_1,'hex'),bytes.subarray(0,12))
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
const norm=x=>String(x||'').trim().toLowerCase()
export function applyReview(r,review=fieldReview()){
 const record=review.rows?.[r.id]
 const verified=record&&record.name===r.name&&record.city===r.city&&record.source===r.source&&
   (!r.signal||r.boards.some(b=>!b.stale&&!b.disputed&&!b.disposition))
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
 if(verified)for(const p of record.people){
  const old=r.contacts.find(c=>!c.historic&&(p.person&&norm(c.person||c.name)===norm(p.person)||p.email&&norm(c.email)===norm(p.email)&&!c.person))
  const contact={...p,name:p.person||p.name,fieldReview:true,projectNamed:!!p.person&&!p.office&&!p.agencyReview,listed:review.checked}
  if(!old)r.contacts.push(contact)
  else if(!p.historic&&(!old.projectNamed||!old.person||!old.role||old.role==='Notice contact')){
   const extra=old.source
   Object.assign(old,contact,{additionalSource:contact.additionalSource||extra})
  }
 }
 for(const firm of r.firms){
  if(!firm.source||firm.historic||!(/^(?:Developer|Affordable housing developer|Housing developer office|Soliciting quotes|General contractor(?: · firm bid desk)?|Awarded contractor|Applicant)$/i.test(firm.role)))continue
  const team=review.teams?.[firm.name]
  if(!Array.isArray(team))continue
  for(const c of team.filter(p=>p.referral)){
   if(r.contacts.some(p=>!p.historic&&norm(p.person)===norm(c.person)))continue
   r.contacts.push({...c,firm:firm.name,name:c.person+' · '+firm.name,source:firm.source,nameSource:c.source})
  }
 }
 if(r.contacts.some(c=>c.fieldReview&&!c.historic))delete r.office
}
