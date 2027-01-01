// The city/district schedules are an independent upper bound. Never
// substitute an owner opening for a contractor's earlier price request.
const stockton='https://www.stocktonca.gov/bid_detail_T22_R1209.php'
const yuba='https://www.yccd.edu/district-services/requests-proposals-quotes/'
const park='Stockton · WT24050 revisions',college='Yuba College · 26-12 instructions'
const plain=html=>html.replace(/<!--[^]*?-->|<(script|style|del|s|strike)\b[^>]*>[^]*?<\/\1>/ig,' ')
 .replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/ig,' ').replace(/&amp;/ig,'&').replace(/\s+/g,' ').trim()
const need=ok=>{if(!ok)throw Error('Source format changed or unavailable')}
const clean=s=>!/\b(?:withdrawn|cancelled|canceled|postponed|bid extended|extended to|rescheduled|no longer accepting|project on hold)\b/i.test(s)
function vanBuskirk(raw,{url}){
 const s=plain(raw)
 need(url===stockton&&s.includes('WT24050')&&s.includes('Van Buskirk Park Revitalization'))
 const ok=clean(s)&&/Due Date: Thursday, January 21, 2027 Opening Time: 2:00 PM/.test(s)&&
  (s.match(/Opening Time:/g)||[]).length===1
 const documents=[]
 for(const a of raw.matchAll(/<a\b[^>]*?href=\s*"([^"]+)"[^>]*>([^]*?)<\/a>/gi)){
  if(!/^https:\/\/www\.stocktonca\.gov\/Documents\/Services\/Public Works\/Bid Flash SEB\/WT24050_Construction\/[^?#<>]+\.pdf(?:\?t=\d+)?$/i.test(a[1]))continue
  const label=plain(a[2])
  if(/Clarification|Questions & Answers|Job Walk|Bid Forms|Specifications|Plan Holder|Attachment C/i.test(label)){
   documents.push({label:label.slice(0,100),url:new URL(a[1]).href})
  }
 }
 const letters=documents.filter(d=>/Letter of Clarification/i.test(d.label))
 return [{id:'proofpark',joinTo:'issuer',ref:'WT24050',ok:ok&&letters.length===1&&
  letters[0].label==='Letter of Clarification No. 1 (12-17-2026)'&&documents.some(d=>/Bid Forms.*LOC NO. 1/i.test(d.label)),documents,
  pending:/Attachment C\s*-\s*Will post later/i.test(s),url}]
}
function building100(raw,{url}){
 const s=plain(raw)
 need(url===yuba&&s.includes('College'))
 const at=s.indexOf('26-12 Yuba College, Building 100B Renovation Project')
 const segment=at<0?'':s.slice(at,at+1400).split(/Request for (?:Proposals?|Qualifications?) No\./)[0]
 const ok=clean(segment)&&segment.includes('Phase: Bidding, Proposals Due Date: 3/10/2027, 1:00PM Sharp')&&
  segment.includes('https://vendors.planetbids.com/portal/79015/bo/bo-detail/148137')&&
  segment.includes('Wednesday, January 13, 2027 at 2:00PM SHARP')&&segment.includes('February 17, 2027 at 1:00PM')
 return [{id:'proofcollege',joinTo:'issuer',ref:'YCCD 26-12',ok,url,
  documents:[{label:'Questions and submission portal',url:'https://vendors.planetbids.com/portal/79015/bo/bo-detail/148137'}]}]
}
export const crosschecks=[
 ['parkcheck',park,stockton,'City of Stockton','Stockton',vanBuskirk],
 ['yubacheck',college,yuba,'Yuba Community College District','Marysville',building100]
]
export function reconcileOwners(records,results,now){
 for(const m of records){
  if(!m.pricingRule||!m.invitation)continue
  const isPark=m.ref==='WT24050'&&m.city==='Stockton'
  if(!isPark&&!(m.ref==='YCCD 26-12'&&m.city==='Marysville'))continue
  const result=results.find(r=>r.source.name===(isPark?park:college))
  if(!result)continue
  const proof=result.records.find(d=>d.joinTo==='issuer'&&d.ref===m.ref)
  const end=isPark?'2027-01-21T14:00:00-08:00':'2027-03-10T13:00:00-08:00'
  if(!result.source.ok||!proof?.ok||Date.parse(m.deadline)>=Date.parse(end)){
   m.disputed=true
   m.stage='Check timing'
   m.summary='The issuer’s current schedule or instructions could not be confirmed. Verify the latest notice before pricing.'
   continue
  }
  m.documents=proof.documents
  m.ownerSource=proof.url
  m.ownerOpening=end
  if(isPark){
   const letters=proof.documents.filter(d=>/Clarification/i.test(d.label))
   if(letters.length)m.ownerRevision=letters.map(d=>d.label).join(' · ')
   m.eligibility='Use the revised forms, check the city’s questions and answers and confirm prime attendance.'+(proof.pending?' The city says Attachment C is still pending.':' Check Attachment C in the current documents.')
  }else{
   m.questions='2027-02-17T13:00:00-08:00'
   m.questionsURL=proof.documents[0].url
   const next=Date.parse('2027-01-13T14:00:00-08:00')>now
   m.eligibility=(next?'Abide must attend one of two mandatory meetings. The second is January 13 at 2 PM PT in Building 1400.':'Both mandatory meetings have passed. Confirm Abide attended one.')+' Submit questions only through PlanetBids. Verify roofing and fire alarm certification.'
  }
 }
}
