// Confirm the issuer's specific trade request before exposing a price date.
// Timed entries are held when reviewed attachments or their text change.
import {createHash} from 'node:crypto'

const entries=[]
const requireShape=ok=>{if(!ok)throw Error('Unrecognized trade notice structure')}
const plain=raw=>raw.replace(/<!--[\s\S]*?-->|<(script|style|template|s|del|strike)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
 .replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160|#xA0);/gi,' ').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim()
const changed=/\b(?:cancel(?:l)?ed|withdrawn|rescinded|postponed|closed|superseded|extended|revised|delayed|expired|rescheduled|suspended|no longer accepting)\b/i
const fingerprint=raw=>createHash('sha256').update(plain(raw)+'\n'+
 [...raw.matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi)].map(m=>m[1]).join('\n')).digest('hex')
const sba='https://legacy.sba.gov/opportunity/'
function reviewed(uid,name,url,data,extract,expected,digest){
 const parse=(html,ctx)=>{
  requireShape(ctx.url===url&&typeof html==='string'&&html.length<=1800000&&Number.isFinite(Number(ctx.now)))
  const raw=extract(html)
  if(!raw||Date.parse(data.deadline)<=ctx.now)return []
  const content=plain(raw)
  if(changed.test(content)||!expected.every(s=>content.includes(s))||fingerprint(raw)!==digest)return []
  return [{uid,...data}]
 }
 entries.push([uid,name,url,data.agency,data.city,parse])
}
function detail(html){
 const records=[...html.matchAll(/<article\b[^>]*class=["']sba-subnet-opportunity["'][^>]*>([\s\S]*?)<\/article>/gi)]
 requireShape(records.length===1)
 return records[0][1]
}
reviewed('sbawwc','SBA SUBNet · Western Water · 86580',sba+'city-burlingame-wwtf-digester-improvements-city-project-no-86580',{
 title:'Wastewater treatment facility · digester improvements',city:'Burlingame',agency:'Western Water Constructors',ref:'86580',
 deadline:'2027-01-20T14:00:00-08:00',email:'bids@westernwater.com',
 rule:'Send Western Water the completed solicitation form and quote 24 hours before the city bid. The January 21 opening is a separate deadline.',
 scope:'Concrete, rebar, drilled piers, piling, electrical, HVAC, plumbing, metals, coatings, demolition, hazardous materials, earthwork, dewatering, digester cleaning, trucking and equipment supply.',
 eligibility:'DBE and small business outreach. DBEs must supply current proof of certification. Check insurance and waiver requirements.',
 summary:'Request digital plans from estimating. Complete the form in the attached DBE advertisement and identify work you will self-perform.'
},detail,['Business Name: Western Water Constructors','City Project No. 86580','Closing Date: 1/21/2027','Bid 1/21/27 2 PM; quotes due 1/20/27 2 PM.','bids@westernwater.com'],'a793b6286a35b12f1550f6a5b86398fdbe874d3afb6fa1a759ad9799df714b69')

reviewed('sbaeci','SBA SUBNet · Environmental Construction · RPU-8289',sba+'site-modifications-palmyrita-water-treatment-plant-pfas-removal-0',{
 title:'Palmyrita water treatment plant · PFAS removal',city:'Riverside',agency:'Environmental Construction, Inc.',ref:'RPU-8289',
 deadline:'2027-01-13T12:00:00-08:00',email:'estimating@environcon.com',
 rule:'Email pricing to Environmental Construction by noon. The city receives prime bids at 2 PM.',
 scope:'Ion exchange vessels and media, prefilters, pump station, concrete, piping, paving, electrical work, SCADA controls and generator.',
 eligibility:'Active CSLB trade license, DIR registration, five years of experience, bonding and insurance. The contractor offers bonding and insurance assistance.',
 summary:'Use the plans linked in the notice. Clarify supply, installation, power connections and commissioning responsibilities before pricing.'
},detail,['Business Name: Environmental Construction, Inc.','Closing Date: 1/13/2027','City of Riverside Palmyrita WTP PFAS Removal','RFB RPU-8289','Bids due 01/13/27 @ 12PM to estimating@environcon.com'],'f5f347c15a13324760036e1694bf98cb61fa898b8ff759826ba7e60ff2ca5ecc')

function tower(html){
 const tables=html.match(/<table\b[^>]*>[\s\S]*?<\/table>/gi)||[]
 requireShape(tables.some(t=>/Project:\s+\d/.test(plain(t))))
 const found=tables.filter(t=>/\bSR-05\b/i.test(plain(t)))
 return found.length===1?found[0]:''
}
// University receives these trade proposals because the design-builder is
// competing for this specific package. Cost proposals may not be emailed.
reviewed('ucdsr05','UC Davis Health · California Tower · SR-05','https://health.ucdavis.edu/facilities/work-with-us/contractors/out-to-bid',{
 title:'California Tower · SESP renovations · specialty equipment',city:'Sacramento',agency:'UC Davis Health',ref:'9556510 · SR-05',
 deadline:'2027-01-12T14:00:00-08:00',walk:'2026-12-30T13:00:00-08:00',
 rule:'Upload qualifications and narrative. Deliver the sealed cost proposal in person or by courier to 4800 2nd Avenue, Suite 3010, Sacramento. Both must arrive by 2 PM.',
 scope:'Design-build miscellaneous specialties for SESP hospital renovations, phases F through I. The bid package target value is $750,000.',
 eligibility:'Attendance required on December 16 or 30. Both sessions have passed. Verify participation, B or C-61/D-34 licensing, project labor agreement and 15% bid security.',
 summary:'Only eligible attendees can submit. Addendum 1 added the December 30 session. UC Davis Health receives this package directly because McCarthy plans to compete.'
},tower,['9556510 - Replacement Hospital Tower (California Tower)','Bid Package SR-05 - Misc. Specialties','Advertisement (pdf)','Addendum 1 (pdf)','Mandatory Virtual Information Session:','Proposals Due: Tuesday, January 12, 2027 at 2 p.m.'],'83e096f7b7586e00d33650b62c10d82c440ee1bb329bbcaa90a26ef73eb94c74')

export const extraFeeds=entries
