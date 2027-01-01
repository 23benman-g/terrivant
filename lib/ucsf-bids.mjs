// UCSF publishes both campus prime openings and HBW trade agreements.
// The index, the named advertisement and (for campus jobs) the owner's
// separate plan-room clock must all agree on the same poll.
import {createHash} from 'node:crypto'

const campus='UCSF',builder='Herrero Boldt Webcor',city='San Francisco'
const site='https://realestate.ucsf.edu'
const directory=site+'/announcement-prequalified-bidders-advertisement-bids'
const room='https://app.buildingconnected.com/public/654ab4b90da0a10035053c78'
const sha=value=>createHash('sha256').update(value).digest('hex')
const requireSource=ok=>{if(!ok)throw Error('Source format changed or unavailable')}
const active=(d,now)=>Number.isFinite(now)&&now>=Date.parse(d.published)&&now<Date.parse(d.deadline)
const campusBids=[
 {
  uid:'ucsfhugs',ref:'PRO-000122',id:'6b1ae18e7a6b6136412b5fa9',label:'HUGS infant security · Addendum 1',
  identify:/PRO-000122|HUGS Infant Security/i,heading:'MISSION BAY HOSPITAL (MB) HUGS INFANT SECURITY SYSTEM',
  title:'Mission Bay Hospital · HUGS infant security system',address:'1975 4th Street',
  url:site+'/document/advertisement-lf0225-pro-000122-revised-by-addendum1-12-11-26-docx',
  digest:'4493431db7e846c4d16852635b19e766c91e1fe33abdd6f916a6d7eba3a84a80',
  description:'640a0dea5f0e9b789b918e80fa659b902873dd41ec0f17fe55a68217681f4483',
  published:'2026-12-11T00:00:00-08:00',deadline:'2027-01-20T14:00:00-08:00',
  walk:'2027-01-05T10:00:00-08:00',questions:'2027-01-12T14:00:00-08:00',
  estimate:'$1,000,000 · UCSF estimate',
  eligibility:'C-10 electrical and C-7 low-voltage subs must attend the full conference and walk to quote a GC. B-licensed primes must also attend and file Exhibit 13 by January 5 at 5 PM PT.',
  meeting:'Meet in the children’s hospital lobby at 1975 4th Street. Check clinical access rules.',
  summary:'Prime bid only. Electrical and low-voltage subs need the January 5 walk. Replace devices on floors 3 and 6, remove devices on 2, 4 and 5, and wire the B9 and B16 elevator interfaces. UCSF contracts the elevator work separately. Check Addendum 1 and get the trade cutoff from the bidder.'
 },
 {
  uid:'ucsfsutro',ref:'C3085946',id:'6b2577b7cbd9d6b00a64d393',label:'Mt. Sutro · tree service notice',
  identify:/C3085946|Sutro Fire Mitigation/i,heading:'FIN - PHTS - Mt. Sutro Fire Mitigation & Deferred Maintenance FY 27/29',
  title:'Mt. Sutro · fire mitigation and tree removal',address:'476 Johnstone Dr',
  url:site+'/document/advertisement-for-bids-c3085946-pdf',
  digest:'71c53be601bb81e25756af4d174119f939dcd154dff66f5b42646d102879d113',
  description:'b0839356ba00c93fbb051e30e13d079bc6556f1b6961f48a371a0008d1194b0b',
  published:'2026-12-22T21:58:10.639Z',deadline:'2027-01-25T14:00:00-08:00',walk:'2027-01-06T08:00:00-08:00',
  estimate:'$700,000 · UCSF estimate',
  eligibility:'Only Mountain F Enterprises, The Davey Tree Expert Company and The Professional Tree Care Company can bid. C-61/D-49 and full attendance at the January 6 conference and walk required.',
  meeting:'Meet at Sutro Stewards Nursery, 476 Johnstone Drive near Nike Road.',
  summary:'Restricted prime bid only. Remove tagged or blue-marked trees, grind understory and maintain traffic control and pedestrian access. Check the crane safety plan requirements and latest university documents. No trade quote time is published.'
 }
]
// Dec 10 and Dec 16 were mandatory online conferences, not site walks.
// The following proposals are only for listed attendees. Never include
// them in open-quote totals, even while the written bid window is live.
const restricted=[
 {
  uid:'ucsf66',label:'BP66 · MACC units',ref:'PRO-000002 · BP66',identify:/BP\s*#?\s*66\b|MACC Units/i,
  heading:'BP#66 MACC Units - UCSF Health Helen Diller Hospital',title:'Helen Diller Hospital · MACC units · restricted BP66',
  url:site+'/document/ad-ls-bp66-macc-units-2026-12-02-docx',
  digest:'6d2c8715ce2762e13640d8d04f15467d5558d502c03e88f047c10f2f614b7a1d',
  published:'2026-12-10T14:10:00-08:00',deadline:'2027-01-21T15:00:00-08:00',
  scope:'Sheet metal · MACC units for Level 6 South and Level 11 South',
  summary:'Only four listed firms can bid. Design, engineer, furnish and install MACC units at levels 6 South and 11 South. Review the installation boundaries in package 66.',
  eligibility:'Only Van Mulder Sheet Metal, Frank M. Booth, Mauck Sheet Metal and Sonoma Fabricators are listed. C-43 and attendance at the December 10 online conference required.',
  rule:'Eligible bidders submit BP66 through BuildingConnected. The January 22 opening is later than the submission deadline.'
 },
 {
  uid:'ucsf86',label:'BP86 · exterior painting',ref:'PRO-000002 · BP86',identify:/BP\s*#?\s*86\b|Exterior Painting of Misc/i,
  heading:'BP#86 Exterior Painting of Misc. Metals - UCSF Health Helen Diller Hospital',title:'Helen Diller Hospital · exterior painting · restricted BP86',
  url:site+'/document/advertisement-ls-bp86-inc4-exterior-painting-of-misc-metals-2026-12-11-docx',
  digest:'38d155500430e22bf9fd5422e7c123889b7804bdadf9c0292e8d186f3d9190c7',
  published:'2026-12-16T11:10:00-08:00',deadline:'2027-02-04T15:00:00-08:00',questions:'2027-01-13T17:00:00-08:00',
  scope:'Exterior painting of miscellaneous metals',
  summary:'Only four listed firms can bid. Check Exhibit F1 for the exterior metals to paint. Submit questions in BuildingConnected by January 13 at 5 PM PT.',
  eligibility:'Only KBI Painting, Valdez Painting, Valdez Plastering and Madden & Nelson are listed. C-33 and attendance at the December 16 online conference required.',
  rule:'Eligible bidders submit BP86 through BuildingConnected. The February 5 opening is later than the submission deadline.'
 }
]
const all=[...campusBids,...restricted]
export const ucsfDocument=url=>all.some(d=>d.url===url)
const ownerRoom='UCSF · campus bid calendar'
const listing='UCSF · current advertisements'
const label=d=>'UCSF · '+d.label
const proof=d=>({id:d.uid,joinTo:'ucsf-review',url:d.url})
function readIndex(html,ctx){
 requireSource(ctx.url===directory&&typeof html==='string'&&html.length<1200000&&html.includes('Advertisement for Bids | UCSF Real Estate'))
 const page=html.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
 const rows=page.split('<div class="announcement-row views-row">').slice(1)
 requireSource(rows.length)
 return all.flatMap(d=>{
  const entries=rows.filter(r=>d.identify.test(r)||r.includes(new URL(d.url).pathname))
  if(!active(d,ctx.now)||entries.length!==1)return []
  const row=entries[0]
  const h=row.match(/<h4 class="field-content">([^<>]+)<\/h4>/)?.[1].replace(/&amp;/g,'&')
  if(h!==d.heading||!row.includes(d.ref.split(' · ')[0])||!row.includes('href="'+new URL(d.url).pathname+'"')||
     (row.match(/<a\b/gi)||[]).length!==1||!row.includes('</a>')||
     /<(?:del|strike|s)\b|\shidden\b|display\s*:\s*none|cancel(?:l)?ed|withdrawn|closed|postponed|suspended|superseded|extended|rescheduled|addend(?:a|um)\s*#?\s*[2-9]/i.test(row))return []
  return [proof(d)]
 })
}
function file(d,trade){
 return [d.uid,label(d),d.url,trade?builder:campus,city,(_html,ctx,bytes)=>{
  const magic=d.url.endsWith('-pdf')?'%PDF-':'PK\x03\x04'
  requireSource(ctx.url===d.url&&Buffer.isBuffer(bytes)&&bytes.length<450000&&
    bytes.subarray(0,magic.length).toString('ascii')===magic)
  const verified=sha(bytes)===d.digest
  if(!active(d,ctx.now))return []
  requireSource(verified)
  if(!trade)return [proof(d)]
  const {uid,ref,title,deadline,questions,scope,summary,rule,eligibility}=d
  return [{uid,ref,title,deadline,questions,scope,summary,rule,eligibility,agency:builder,city,priorAttendance:true}]
 }]
}
export const ucsfTrades=restricted.map(d=>file(d,true))
export const ucsfEvidence=[['ucsfindex',listing,directory,campus,city,readIndex],...campusBids.map(d=>file(d,false))]
function readRoom(html,ctx){
 requireSource(ctx.url===room&&typeof html==='string'&&html.length<2000000)
 const matches=[...html.matchAll(/\bBC\.publicPage\s*=\s*(\{[^\n]*\})\s*;?\s*$/gm)]
 requireSource(matches.length===1)
 const {company,projects}=JSON.parse(matches[0][1])
 requireSource(company?._id===room.split('/').pop()&&company.name==='University of California - San Francisco'&&Array.isArray(projects))
 return campusBids.flatMap(d=>{
  const found=projects.filter(p=>p?._id===d.id||p?.number===d.ref||d.identify.test(p?.name))
  if(!active(d,ctx.now)||found.length!==1)return []
  const [p]=found,loc=p.location
  if(p._id!==d.id||p.number!==d.ref||!d.identify.test(p.name)||/cancel|withdraw|hold|closed|addend|extended|revis|postpon/i.test(p.name)||
    p.isClosed||p.isCanceled||p.isCancelled||p.isPrivate||p.isPaused||p.isActive===false||p.status&&!/^(?:active|open|bidding)$/i.test(p.status)||
    loc?.country!=='US'||loc.state!=='CA'||loc.city!==city||!loc.complete?.includes(d.address)||
    p.dateBidsDue!==new Date(d.deadline).toISOString()||p.dateJobWalk!==new Date(d.walk).toISOString()||
    !Number.isFinite(Date.parse(p.datePublished))||Date.parse(p.datePublished)>ctx.now||sha(p.description||'')!==d.description)return []
  const {uid,ref,title,deadline,walk,questions,summary,eligibility,meeting,estimate}=d
  const {lat,lng}=loc.coords||{}
  const point=lat>37.7&&lat<37.82&&lng< -122.35&&lng> -122.51?{lat,lng}:{}
  return [{uid,ref,title,deadline,walk,questions,summary,eligibility,attendance:meeting,estimate,city,market:'peninsula',
    ...point,address:d.address,requiresWalk:true,url:room+'/projects/'+d.id,documents:[{url:d.url,label:d.label},{url:directory,label:'UCSF advertisements'}]}]
 })
}
export const ucsfOwners=[['ucsfroom',ownerRoom,room,campus,city,readRoom]]

export function reconcileUcsf(records,results,now){
 function confirms(name,url,d){
  const list=results.filter(s=>s.source?.name===name)
  return list.length===1&&list[0].source.ok&&list[0].source.url===url&&
    list[0].records.filter(r=>r.id===d.uid&&r.url===d.url&&!r.stale&&r.joinTo==='ucsf-review').length===1
 }
 return records.filter(r=>{
  if(!r.id?.startsWith('ucsf'))return true
  const d=all.find(d=>r.ref===d.ref)
  if(!d||!active(d,now)||Date.parse(r.deadline)!==Date.parse(d.deadline)||r.stale||r.disputed||
    r.disposition||!confirms(listing,directory,d))return false
  if(d.id)return r.ownerBid&&!r.invitation&&r.source===ownerRoom&&r.url===room+'/projects/'+d.id&&
    r.requiresWalk&&r.walk===d.walk&&r.eligibility===d.eligibility&&confirms(label(d),d.url,d)
  if(!r.invitation||!r.priorAttendance||r.url!==d.url||r.source!==label(d)||r.eligibility!==d.eligibility)return false
  r.stage='Restricted trade proposal'
  r.documents=[{url:directory,label:'UCSF advertisements'}]
  return true
 })
}
