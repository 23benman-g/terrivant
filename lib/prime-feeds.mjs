// San Francisco's official public feed also carries regular owner bids.
// Accept only individually reviewed prime-to-trade events. If a version,
// time, identity or status changes, hold the entry for a document review.
const sf='https://data.sf.gov/resource/eshn-8t3a.json'
const arg='https://www.contractorsestimate.com/tradeads/122426.html'
const moh="Mayor's Office of Housing"
const events=[
 {
  id:'0000012330',department:'General Services Agency',event:'EXT GSA | Power Station Block 8 - Bid Pkg 4',due:'2027-01-11T17:00:00',
  agency:'Swinerton',title:'Power Station Block 8 · Bid Package 4',
  email:'skong@swinerton.com',
  scope:'Scaffolding, cleaning, shotcrete, masonry, structural steel, metal decking, carpentry, waterproofing, insulation, roofing, firestopping, doors, drywall, plaster, tile, flooring, painting, cabinets and countertops.',
  summary:'Price the 60% design package for a 14-story residential building with retail and parking. Identify missing detail and scope exclusions before preparing a firm quote.',
  eligibility:'Confirm Swinerton prequalification before pricing. Review the project labor agreement and 17% LBE goal.',
  rule:'Submit through BuildingConnected by the published Package 4 cutoff. The listed contact provides access to plans.'
 },
 {
  id:'0000012344',department:moh,event:'EXT MOH | 249 Pennsylvania DB Trades',due:'2027-01-22T17:00:00',
  agency:'Suffolk Construction',title:'249 Pennsylvania Avenue · Design-build trade proposals',
  email:'kevin.brady@suffolk.com',
  scope:'Demolition, excavation, shoring, glazing, EIFS, stucco, exterior tile and stone, and building maintenance systems.',
  summary:'Design-build partner selection for affordable housing. Include design support and engineering, a preliminary cost estimate, staffing and schedule. Send separate packages for each scope.',
  eligibility:'Check the design-build insurance requirements and SBE Form 2. The design and construction phases each have a 25% SBE goal.',
  rule:'Follow the RFP for BuildingConnected and email submission. Confirm delivery with the listed contact.'
 },
 {
  id:'0000012359',department:moh,event:'EXT MOH | Rich Sorro Commons Project',due:'2027-01-22T12:00:00',
  agency:'Plant Construction Company, L.P.',title:'Rich Sorro Commons · Renovation trade packages',
  email:'richardm@plantco.com',
  scope:'Demolition, framing, carpentry, waterproofing, roofing, sheet metal, glazing, doors, drywall, tile, flooring, painting, casework, elevators, fire protection, plumbing, HVAC, electrical, fire alarms and landscaping.',
  summary:'Plant 2023093 at 150 Berry Street. Price occupied construction and access protections for common areas, laundry rooms and 14 homes. Check which roof and courtyard items belong to phase two.',
  eligibility:'CMD-certified LBEs encouraged. Review the 20% LBE goal, wage and payroll terms.',
  rule:'SF City Partner lists noon for trade packages. The contact is the LBE liaison. Confirm submission instructions with Plant.'
 }
]
function need(ok){if(!ok)throw Error('Unconfirmed trade source')}
const local=s=>/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}$/.test(s||'')?Date.parse(s+'-08:00'):NaN
function cityPartner(body,{url,now}){
 need(url===sf&&typeof body==='string'&&body.length<=2500000)
 const rows=JSON.parse(body)
 need(Array.isArray(rows)&&rows.length&&rows.some(r=>r?.event_id?.startsWith('SFGOV~')&&r.sfcitypartner_link?.url?.startsWith('https://sfcitypartner.sfgov.org/')))
 const list=[]
 for(const e of events){
  const matches=rows.filter(r=>r?.event_id==='SFGOV~'+e.id)
  if(matches.length!==1)continue
  const [r]=matches
  const href='https://sfcitypartner.sfgov.org/pages/Events-BS3/event-details.aspx?Page=AUC_RESP_INQ_DTL&Action=U&AUC_ID='+e.id+'&AUC_ROUND=1&AUC_VERSION=1&BIDDER_ID=0000000001&BIDDER_LOC=1&BIDDER_SETID=SHARE&BIDDER_TYPE=B&BUSINESS_UNIT=SFGOV'
  const deadline=e.due+'-08:00',at=local(r.data_as_of)
  if(r.status!=='Open'||r.type!=='Seeking Bids'||r.department!==e.department||r.title!==e.event||
    r.sfcitypartner_link?.url!==href||r.due_date!==e.due+'.000'||!(Date.parse(deadline)>now)||
    !(local(r.open_date)<=at&&at<=now&&now-at<=7*86400000))continue
  const {agency,title,summary,scope,eligibility,rule,email}=e
  list.push({uid:'SFGOV-'+e.id,ref:'SFGOV-'+e.id,title,city:'San Francisco',agency,deadline,url:href,
    summary,scope,email,eligibility,rule:rule+' SF data dated '+r.data_as_of.slice(0,10)+'.'})
 }
 return list
}

function text(body){
 return body.replace(/<!--[\s\S]*?-->|<(script|style|del|strike|s|template)\b[^>]*>[\s\S]*?<\/\1>/ig,' ')
 .replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/ig,' ').replace(/&amp;/ig,'&').replace(/\s+/g,' ').trim()
}
// Existing Dodge subscriber-only placeholder labels say nothing about whether
// the publisher has a document. An actual new amendment or reschedule cue
// blocks the reviewed record even if the original date remains on screen.
function changed(s){
 const content=s.replace(/\bAddenda (?:film|receive) date Available to subscribers\b/gi,' ')
 return /\b(?:addend(?:um|a)|amendments?|amended|revised|cancel(?:l?ed|lation)|withdrawn|postponed|revoked|extended|rescheduled|rebid|superseded|bidding closed|no longer accepting|bid closed|on hold|(?:deadline|bid date|bid time|due date|due time) (?:has been )?(?:changed|moved|delayed|updated|corrected)|(?:new|corrected|updated) (?:bid date|bid time|due date|deadline))\b/i.test(content)
}
function brannan(body,{url,now}){
 need(url===arg&&typeof body==='string'&&body.length<250000)
 const s=text(body)
 need(s.includes('Contractors Estimate')&&s.includes('Argonaut Constructors')&&s.includes('Brannan Island SRA Willow Campground RV Conversion'))
 const deadline='2027-01-06T12:00:00-08:00'
 if(!(Date.parse(deadline)>now)||changed(s))return []
 if(!s.includes('Request for DVBE/SB Subcontractor & Supplier Quotes')||!s.includes('Project No.: C26863037')||
  !s.includes('Bid Date: 1/06/2027 Submit Quotes by: NOON on Bid Date')||
  (s.match(/Bid Date:/gi)||[]).length!==1||(s.match(/Submit Quotes by/gi)||[]).length!==1||
  !s.includes('Concrete Electrical Trucking Signage')||!s.includes('estimating@argonautconstructors.com'))return []
 return [{uid:'argonaut-C26863037',ref:'C26863037',title:'Brannan Island · Willow Campground RV conversion',
  agency:'Argonaut Constructors',city:'Sacramento County',deadline,
  email:'estimating@argonautconstructors.com',scope:'Concrete, electrical, trucking and signage.',
  summary:'Campground utility conversion south of Rio Vista. Check current plans and RV pedestal requirements before pricing. State event 0000040977.',
  eligibility:'DVBE and small business outreach with a 6% DVBE goal. Review bonding and union terms with Argonaut.',
  rule:'Argonaut requests trade and supplier quotes by noon on bid day, ahead of the state opening.'}]
}
export const primeFeeds=[
 ['sftrades','SF City Partner · reviewed trade packages',sf,'SF City Partner','San Francisco',cityPartner],
 ['argWillow','Argonaut · Willow Campground trade invitation',arg,'Argonaut Constructors','Sacramento County',brannan]
]

// Reviewed notices with a single explicit time for pricing. Keep the evidence
// local to the project and reject changed terms until a new manual review.
function notice({key,name,url,identity,terms,stamp,section=s=>s,review,...row}){
 const {agency,city}=row
 const parse=(body,ctx)=>{
  need(ctx.url===url&&typeof body==='string'&&body.length<1800000)
  const t=text(body)
  need(identity.every(v=>t.includes(v)))
  const s=section(t)
  if(!s||!(Date.parse(row.deadline)>ctx.now))return []
  if(changed(s))return []
  if(!terms.every(v=>s.includes(v))||(s.match(stamp)||[]).length!==1)return []
  if(review&&!review(s))return []
  return [{...row}]
 }
 return [key,name,url,agency,city,parse]
}

primeFeeds.push(
 notice({
  key:'overmoffett',name:'Overaa · Moffett Field trade invitation',
  url:'https://www.overaa.com/subcontractor-bids/construct-combat-rescue-helicopter-simulator-facility/',
  identity:['Overaa Construction','Bid Details for Construct Combat Rescue Helicopter Simulator Facility'],
  stamp:/\bBid Time\b/gi,
  terms:['Bid Time 01/06/2027 2:00 pm Description THIS IS A PURSUIT Subcontractor bids are sought',
   'W50S8X26BA011','SANTA CLARA COUNTY','bids@overaa.com','signatory to Carpenters and Laborers'],
  review:s=>(s.match(/\d{1,2}:\d{2}\s*[ap]m\b/gi)||[]).length===1,
  uid:'overaa-W50S8X26BA011',agency:'Overaa Construction',city:'Mountain View',ref:'W50S8X26BA011',
  title:'Moffett Field · Simulator facility construction',deadline:'2027-01-06T14:00:00-08:00',
  scope:'Site clearing, grading, utility relocation, concrete, metal roofing, doors and building systems.',
  summary:'Overaa is pursuing the prime contract. Review the single-story facility plans and price labor and material separately for your package.',
  eligibility:'Check site access, domestic material and prevailing wage terms. Covered carpenter and laborer work must go to signatory firms.',
  email:'bids@overaa.com',rule:'Use the bid time in Overaa’s trade invitation. Contact estimating for plan access and confirm how to submit.'
 }),
 notice({
  key:'blachwoodside',name:'Blach · Woodside High School trade packages',
  url:'https://www.construction.com/projects/woodside-high-school-new-classroom-building-202600475933',
  identity:['Dodge Construction Network','Woodside High School New Classroom Building','WOODSIDE, CA'],
  stamp:/\bStatus Sub bids to\b/gi,
  terms:['(Bidding Now)','Action Stage Sub Bidding','Bid Date 01/14/2027','Service Status Sub bids to Construction Manager January 14 at 02:00 PM (PST) Publish Date','Last Updated Date 12/02/2026'],
  // The matching Blach notice supplies the recipient and scope.
  // https://members.marinbuilders.com/news/details/news-release-11-30-2026
  uid:'blach-woodside-inc1',agency:'Blach Construction',city:'Woodside',ref:'Woodside HS · Increment 1',
  title:'Woodside High School · Early work and procurement',deadline:'2027-01-14T14:00:00-08:00',
  scope:'Demolition, earthwork, tree protection, underground utilities and early buys for MEP, structural framing, mass timber, elevators, casework, metal stairs and roofing.',
  summary:'Only Increment 1 and early procurement are open in this invitation. Ask the Blach contact for the free documents and delivery address.',
  eligibility:'Prequalify with Blach and Sequoia Union High School District. Check skilled and trained workforce rules.',
  email:'brian.azzopardi@blach.com',rule:'Deliver a complete sealed package to Blach by 2 pm. The public Dodge listing confirms the construction manager cutoff.'
 }),
 notice({
  key:'tildenlincoln',name:'Tilden-Coil · Lincoln Elementary trade invitation',
  url:'https://www.capublicnotice.com/advert/-notices_1034490',
  identity:['CNPA Public Notices','Published in Press-Enterprise on','Refcode: #0011824446-02','OntarioMontclair School District Lincoln Elementary School Modernization','TildenCoil Constructors'],
  // The same ad ran twice. The publication day is not a revision of the quote.
  // Match both authorized printings, the unique legal notice and its full pricing language.
  section:s=>{
   const issues=[['December 25, 2026','12/25/2026'],['January 01, 2027','01/01/2027']]
   const printed=issues.some(([issue,post])=>s.includes('Published in Press-Enterprise on '+issue)&&s.includes('Post Date: '+post))
   return printed&&s.includes('The PressEnterprise Published: 12/25, 1/1/27')&&
    (s.match(/REQUEST FOR BIDS TO PERFORM SUBCONTRACTOR CONSTRUCTION SERVICES/g)||[]).length===1&&
    (s.match(/Refcode:/g)||[]).length===1?s:''
  },
  stamp:/\bBids must be submitted\b/gi,
  terms:['Bid Submissions: Bids must be submitted on or before 2:00 pm on February 2, 2027.',
   'Please submit your proposal to TildenCoil Constructors using the SmartBid submit proposal feature','deneim@tildencoil.com','9516845901','34 Food Service',
   'on Tuesday, January 5, 2027','by 5:00 pm on January 11, 2027','ten (10) days prior to the bid opening'],
  uid:'tilden-lincoln-1034490',agency:'Tilden-Coil Constructors',city:'Ontario',ref:'Lincoln ES · 1034490',
  title:'Lincoln Elementary School · Modernization',deadline:'2027-02-02T14:00:00-08:00',
  scope:'34 scopes including relocation, abatement, demolition, structural trades, roofing, glazing, finishes, fire protection, plumbing, HVAC, electrical, low voltage, paving, fencing, planting and food service.',
  summary:'The notice lists a nonmandatory site walk on January 5 at 3 pm and an RFI cutoff on January 11 at 5 pm. Request SmartBid access from the listed contact.',
  eligibility:'Covered MEP, solar and sheet metal firms must file district prequalification at least ten days ahead. Check skilled workforce requirements.',
  email:'deneim@tildencoil.com',rule:'Submit to Tilden-Coil through the secure SmartBid proposal link by the stated cutoff.'
 }),
 notice({
  key:'gilbaneclover',name:'Gilbane · Clover Elementary GMP invitation',
  url:'https://network.procore.com/j/155363_1401189_lausd-clover-es-gmp',
  identity:['LAUSD Clover ES GMP','Los Angeles, CA | Procore','Gilbane Building Company'],
  section:s=>s.split('Additional Projects by Gilbane')[0],
  stamp:/\bBIDS DUE\b/gi,
  terms:['LOCATION Los Angeles, CA BIDS DUE 3/1/2027 at 7:59 AM UTC START DATE','Gilbane Building Company would like to invite you','11020 Clover Ave',
   'Trades and Services Requested','Concrete','Demolition','Electrical','Flooring','Prevailing Wage'],
  uid:'gilbane-1401189',agency:'Gilbane Building Company',city:'Los Angeles',ref:'Procore 1401189',
  title:'LAUSD Clover Elementary · GMP trade pricing',deadline:'2027-02-28T23:59:00-08:00',
  scope:'Abatement, concrete, demolition, earthwork, building envelope, carpentry, ceilings, glazing, doors, flooring, electrical, communications and fire suppression.',
  summary:'Use the Gilbane invitation to request the current plans for 11020 Clover Avenue. Confirm which packages remain open and obtain a bid form before pricing.',
  eligibility:'Procore lists prevailing wage and interest in small, veteran and minority business participation.',
  email:'',rule:'Submit through Procore. Its displayed March 1 time of 07:59 UTC falls on February 28 at 11:59 pm Pacific.'
 })
)

// The legal notice's explicit 24-hour minimum is applied to the stated
// opening. An independent project listing also gives Jan 21 at 2 pm PST.
// https://www.construction.com/projects/fortuna-npdes-compliance-project-202600489423
// CNPA's page header can display a rollover year. Use the dated ad body,
// publication record ID and original post date, never the page header.
primeFeeds.push(notice({
 key:'wahlfortuna',name:'Wahlund · Fortuna wastewater trade quotes',
 url:'https://www.capublicnotice.com/advert/-notices_1035030',
 identity:['CNPA Public Notices','Wahlund Construction, Inc.','City of Fortuna NPDES Compliance Project','eurekatimes-standard0007007769-01'],
 terms:['Post Date: 12/29/2026','the bid deadline is 01/21/2027 @ 2PM.',
  'All subcontractor and supplier quotes must be submitted a minimum of 24 hours prior to the bid deadline',
  'bids@wahlcon.com','MBE / WEBE / WBE / SBE / DBE / DVBE','lead paint abatement','pipe insulation','fiber optic'],
 stamp:/\bthe bid deadline is\b/gi,
 review:s=>(s.match(/\bquotes must be submitted\b/gi)||[]).length===1,
 uid:'wahlund-fortuna-1035030',agency:'Wahlund Construction, Inc.',city:'Fortuna',ref:'NPDES · 1035030',
 title:'Fortuna wastewater treatment · NPDES compliance',deadline:'2027-01-20T14:00:00-08:00',
 scope:'Surveying, abatement, shoring, dewatering, trucking, underground utilities, erosion control, bypass pumping, fencing, concrete, reinforcing steel, fabrication, coatings, HVAC, pipe insulation, controls, fiber and equipment supply.',
 summary:'Check mobilization to Humboldt County and price bypass and environmental controls separately. The estimating contact provides free plans and help with bonding, insurance or equipment.',
 eligibility:'Outreach to certified minority, women, small, disadvantaged and disabled veteran businesses. Confirm certifications and delivery instructions with Wahlund.',
 email:'bids@wahlcon.com',
 rule:'Wahlund requires quotes at least 24 hours before the January 21 opening at 2 pm Pacific. The resulting trade cutoff is January 20 at 2 pm.'
}))
