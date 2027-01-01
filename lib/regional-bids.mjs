// Evidence for the regional invitation feed. Never manufacture a timestamp
// from the address, a bid date without a time or the owner's closing alone.
import {findCity} from '../public/markets.js'
import {datePT} from '../public/rank.js'

const ownerSites=[
 ['Galt Joint Union High School District',/^Liberty Ranch HS Concession Building Site Work$/i,'Galt'],
 ['Twin Rivers Unified School District',/^Fairbanks Elementary School Dedicated Drop Off/i,'Sacramento'],
 ['Twin Rivers Unified School District',/^Dry Creek Elementary School Transitional Kindergarten/i,'Rio Linda'],
 ['Sacramento City Unified School District',/^Parkway ES Electric Vehicle Chargers$/i,'Sacramento'],
 ['Lodi Unified School District',/^Delta Sierra Middle School and Heritage Elementary School Bridge Portable Classroom$/i,'Stockton / Lodi'],
 ['Cordova Recreation & Park District',/^Prospect Hill Park Shade Structures Project$/i,'Rancho Cordova'],
 ['Yuba Community College District',/^Yuba College 100B Renovation Project$/i,'Marysville']
]
export function cityForBid(key,owner,title,place){
 if(key==='diede'){
  if(place==='Micke Grove'&&owner==='San Joaquin County'&&/MICKE GROVE REGIONAL PARK/i.test(title))return 'Lodi'
  return findCity(place)?.name
 }
 const reviewed=ownerSites.find(([buyer,site])=>owner===buyer&&site.test(title))
 if(reviewed)return reviewed[2]
 if(/^City of /i.test(owner))return findCity(place)?.name
 // A school district's seat alone does not establish a new job site.
 const local=findCity(place)
 if(local?.region==='east'&&/School District$/i.test(owner))return local.name
}

function validZ(s){
 if(typeof s!=='string')return false
 if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/.test(s))s=s.slice(0,-1)+':00Z'
 return /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(s)&&
  Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,19)===s.slice(0,19)
}
export function quotedConflict(description,due){
 const published=datePT(due)
 for(const m of description.matchAll(/\b(?:pricing|(?:trade |subcontractor |sub[- ]?)?bids?|proposals?|quotes?)\s+(?:are |is )?due(?:\s+(?:on|by))?\s*:?\s*(\d{1,2})[/-](\d{1,2})[/-](20\d\d|\d\d)\b(?:\s*(?:at|@|by)?\s*(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\.?)?/gi)){
  const [_,mo,day,yr,h,min='00',ap]=m
  if(published!==[2000+Number(yr)%100,mo.padStart(2,'0'),day.padStart(2,'0')].join('-'))return true
  if(h){
   const hhmm=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'America/Los_Angeles'}).format(due)
   if(hhmm!==String(Number(h)%12+(/p/i.test(ap)?12:0)).padStart(2,'0')+':'+min||Number(h)<1||Number(h)>12)return true
  }
 }
 return false
}
// Missing city values are resolved only for unambiguous, reviewed postings.
const clark='bcclark'
function reviewedTown(key,p,s){
 if(key!==clark||p.location?.city||p.location?.country!=='US'||p.location?.state)return
 if(p._id==='6afcc8fc107dd87a7e7762b6'&&/SFMTA PEHQ/.test(p.name)&&s.includes('1200 15th street')&&s.includes('San Francisco Municipal Transportation Agency'))return 'San Francisco'
 if(p._id==='6b2432eb73696c965baca78c'&&/^SFPUC SEP-7 Operations/.test(p.name)&&s.includes('SFPUC Southeast Water Pollution Control Plant'))return 'San Francisco'
}

const exactJobs={
 '6b2aac34f1627a5c9dc0169c':['bclevel','San Diego',/^SDCCD - Outdoor Athletics & Gymnasium Improvements$/],
 '6b185c47af7b82a5b824dfdc':['bcbnb','Chula Vista',/^Chula Vista Libraries - Civic Center and South Branch GMP$/],
 '6b21ba03ee236700396e3ff3':['bcamoroso','Norwalk',/^Consolidation of Police Operations$/],
 '6ad6651cf651f2ed3fa4cf84':['bcgarney','Riverside',/Palmyrita WTP/],
 '6aece3247eac3e4191e19e93':['bcgarney','San Diego',/Pump Station 2 Improvements/],
 '6b32c86c64679bd0e349f255':['bcgarney','Temecula',/Temecula Valley RWRF/],
 '6b32ca998726e41248ebe70f':['bcgarney','Rancho Cucamonga',/1299 Recycled Water Pump Station/],
 '6b25dddb5ce9d371e6dc2198':['bckprs','Los Angeles',/Aventine - Encino Senior/],
 '6afb2e3e3be4fd3c2b1b8004':['bcflint','Sacramento',/Sutter SCP New Admin/],
 '6b049fca8e588345e1a6c5cf':['bcdome','Sacramento',/2804 Gateway Oaks/],
 '6b18a2c4aedb2f6e3d7a662a':['bcrodan','Woodside',/Woodside High School/],
 '6b25cffc997302e6f42a2b2c':['bcswinerton','Kenwood',/^Kenwood Fire Station Remodel$/]
}
const firmSignal=/\b(?:subcontractors?|trade partners?|sub[- ]?bids?|trade bids?|subcontractor quotes?|requesting bids from qualified bidders|bidding for award|GMP phase for award|all bids MUST be uploaded|when submitting a bid proposal|pricing due|invites you to bid|requests (?:pricing|bids|proposals) from|bids? from trade|submit (?:your |a )?bid (?:through|to))\b/i
const bodyHold=/\b(?:no longer accepting|bidding (?:cancelled|canceled|on hold)|(?:quote|pricing|proposal|bid) (?:date |deadline )?(?:TBD|postponed|cancelled|canceled|to be determined)|prime bids? (?:only|due to)|owner bid deadline|for budget(?:ary)? (?:purposes|pricing) only)\b/i
const invalidTitle=/\b(test|budget(?:ary)?|estimate only|pre[- ]?qualifications?|rfq only|statement of qualifications|plan holders only|vendor registration|company directory|do not bid|ROM pricing)\b/i
const sfPackage=/^UC Law SF - 100 McAllister: Package (76|77|78\.[123]|79|80|81|83) - (.+)$/
const localClues=[
 ['Fireproofing',/spray-applied fireproofing/i],['Hauling & trucking',/\b(?:trucking|hauling)\b/i],
 ['Masonry',/\bmasonry\b/i],['Waterproofing',/\bwaterproofing\b/i],['Insulation',/\binsulation\b/i],
 ['Traffic control',/traffic control/i],['Striping',/\bstriping\b/i],['Excavation',/\b(?:excavation|earthwork|grading)\b/i],
 ['Low voltage & controls',/\bSCADA|instrumentation and control/i],
 ['Water & utilities',/pump station|aeration basins|water treatment plant|\bWTP\b/i],
 ['Elevators',/\belevators?\b/i],['Steel',/\brebar\b/i],['Scaffolding',/\bscaffolding\b/i],
 ['Glazing',/exterior glass rails/i],['Flooring',/resilient athletic flooring/i],
 ['Athletic equipment',/interior scoreboards|safety pads|bleachers \/ benches|basketball equipment/i],
 ['Site furnishings',/bike racks|site furnishings/i],['Elevators',/conveying equipment/i],
 ['Fencing',/fences & gates/i],['Steel',/metal decking/i],['Plumbing',/plumbing/i],
 ['HVAC',/HVAC|chiller replacement/i],['Electrical',/electrical scope|electric vehicle chargers/i],
 ['Low voltage & controls',/low[- ]voltage|fire alarm/i],['Water & utilities',/water distribution system improvements/i],
 ['Paving',/street resurfacing|road resurfacing|pavement rehabilitation|asphalt paving/i],
 ['Fire protection',/fire suppression/i],['Concrete',/structural concrete|site concrete/i]
]
export function extraScope(s){
 const out=[]
 for(const [trade,pattern] of localClues){
  const m=pattern.exec(s)
  if(m&&!/\b(?:no|excludes?|excluding|without|existing|except|not bidding)\b[^.;]{0,48}$/i.test(s.slice(0,m.index))&&
   !/^.{0,16}\b(?:excluded|by others|not included|separate contract)\b/i.test(s.slice(m.index+m[0].length)))out.push({trade,term:m[0]})
 }
 return out
}
export function publishedJob(ctx,company,p,title,description,accept,localDate){
 const place=p.location,key=ctx.key
 const city=reviewedTown(key,p,description)||place?.city
 const matched=findCity(city)
 if(!matched||place?.country!=='US'||(place.state!=='CA'&&!reviewedTown(key,p,description)))return
 const expanded=matched.region!=='east'
 if(expanded&&!company.name)return
 if(!title||invalidTitle.test(title)||/\brfq\b/i.test(title)&&!(/RFQ\/RFP/i.test(title)&&key===clark)||
   !/^[a-f\d]{24}$/.test(p._id)||!validZ(p.datePublished)||!validZ(p.dateBidsDue)||bodyHold.test(description))return
 const due=Date.parse(p.dateBidsDue),posted=Date.parse(p.datePublished)
 if(!(posted<=ctx.now&&posted<due&&due>ctx.now&&due<ctx.now+366*86400000))return
 const reviewed=exactJobs[p._id],packageMatch=key==='bcplant'&&title.match(sfPackage)
 const named=reviewed&&reviewed[0]===key&&reviewed[1]===matched.name&&reviewed[2].test(title)
 const bay=key==='bcbay'&&expanded&&Boolean(p.number)&&/^(?:San Joaquin - Fine Road|Milpitas - Street Resurfacing|Morgan Hill - Monterey Rd)/i.test(title)
 const explicit=firmSignal.test(description)
 if(expanded?!explicit&&!named&&!packageMatch&&!bay:!accept(description))return
 if(key==='bcbay'&&expanded&&!bay)return
 if(matched.region==='socal'&&!named)return
 if(key==='bckprs'&&!/solicit best and final bids/i.test(description))return
 let scope=title+'. '+description,eligibility='',note='',family='',walk=validZ(p.dateJobWalk)&&Date.parse(p.dateJobWalk)<due?new Date(p.dateJobWalk).toISOString():''
 let rule='The contractor’s public invitation lists this bid deadline. Confirm the submission route and latest documents in the plan room.'
 let hold=quotedConflict(description,due)?'The pricing instructions and calendar disagree. Confirm the current quote time.':''
 // Two Garney ads list a later cutoff than the contractor's live room.
 // Neither is safe to put in a user's calendar until the dates reconcile.
 if(key==='bcgarney'&&['6ad6651cf651f2ed3fa4cf84','6aece3247eac3e4191e19e93'].includes(p._id))hold='The contractor’s ad and plan room show different dates. Ask estimating which one controls.'
 if(key==='bcbay'&&/^Morgan Hill - Monterey Rd/i.test(title))hold='Published schedules disagree on the closing hour. Verify pricing directly with the contractor.'
 if(key==='bcamoroso'&&p._id==='6abd4216781f20e0e107b5fb')hold='Procurement suspension reported. Check the current VA amendment before estimating.'
 if(key==='bcamoroso'&&p._id==='6b2d5f9ce907ea8991cbee51')hold='The invitation matches the owner closing. Confirm the contractor’s own quote deadline.'
 if(key==='bcbuhler'&&p._id==='6b35b5fa546b076f23843057'&&/low.voltage cabling, will be done by others/i.test(description)){
  scope=description.split('The procurement and installation of the video wall')[0]
  note='Include new electrical and cable trays. Low-voltage cabling is by others. Coordinate video wall integration with the vendor.'
 }
 if(key==='bcflint'&&p._id==='6ad287fd3b3ddf889011a5ea'){
  scope=description.split('Previous Bid:')[0]
  note='Three increments. Check utilities to the five-foot building limits, demolition and abatement, classroom work and paving.'
 }
 if(key==='bcrodan'&&p._id==='6b12fd114a756ddb5ba49279'&&description.includes('Earthwork, grading,')){
  scope='Demolition. '+description.slice(description.indexOf('Earthwork, grading,'))
  note='Separate demolition of existing services from new field lighting, site power, irrigation and grading.'
 }
 if(packageMatch){
  // The same description covers nine contracts. Never attribute general
  // renovation text (e.g. demolition) to the specialty package.
  if(!description.includes('Prequalification forms')||!description.includes('Submittal of completed Bid Proposal'))return
  const written=[...description.matchAll(/([A-Za-z]+ \d{1,2}, 20\d\d): Submittal of completed Bid Proposal by (\d{1,2}:\d{2} [ap]\.m\.)/gi)]
  const visits=[...description.matchAll(/([A-Za-z]+ \d{1,2}, 20\d\d): Mandatory Job Walk at (\d{1,2}:\d{2} [ap]\.m\.)/gi)]
  const agrees=(rows,ts)=>rows.length===1&&Date.parse(localDate(rows[0][1]+' '+rows[0][2]).deadline)===ts
  if(!agrees(written,due)||!agrees(visits,Date.parse(walk)))hold='Recheck the revised schedule, walk and package instructions.'
  family='plant-100-mcallister'
  scope=packageMatch[2]
  eligibility='Mandatory job walk. Include the prequalification forms and supporting documents with the proposal.'
  note='Price package '+packageMatch[1]+' only. Verify alternates and submittals for '+scope+'.'
  const rfi=description.match(/([A-Za-z]+ \d{1,2}, 20\d\d): Request for Information Deadline/)
  rule='The invitation and written proposal date agree. '+(rfi?'Questions due '+rfi[1]+'. Confirm the submission time.':'Check the current question deadline.')
 }else if(key==='bclevel'&&p._id==='6b2aac34f1627a5c9dc0169c'){
  eligibility='Confirm prime site visit, community benefits agreement, insurance exclusions and training requirements before submitting.'
 }else if(key==='bcbnb'&&p._id==='6b185c47af7b82a5b824dfdc'){
  eligibility='Union labor and prevailing wages. Check the project labor agreement. Price the two library phases separately.'
 }else if(p._id==='6b21ba03ee236700396e3ff3'){
  eligibility='Confirm the prime attended the required tour and request current plans. Check the access requirements for this facility.'
 }else if(key==='bckprs'){
  scope=description.split('Project Information')[0]
  eligibility='Open shop. Confirm outstanding electrical, fire protection, alarm, access control and nurse call drawings before final pricing.'
 }else if(key==='bcgarney'){
  eligibility='Check the current water facility specifications, shutdown windows and procurement requirements.'+(/\bBABA\b/.test(description)?' Review BABA and AIS requirements.':'')
 }else if(key===clark){
  const included=description.match(/includes (?:the )?(?:bid packages? for )?([^.]+)\.?\s*$/i)?.[1]
  if(!included||!description.includes('requesting bids from qualified Bidders'))return
  scope=included
  eligibility='For qualified bidders. Review the trade package and participation requirements.'
  note='Included scope · '+included+'.'
  if(title.includes('SFMTA PEHQ'))family='clark-sfmta-pehq'
 }else if(key==='bcgranite'&&/MUST be uploaded to Building Connected/i.test(description)){
  eligibility='Portal submission required. Email alone is not accepted.'
  rule='Upload the bid through BuildingConnected before the invitation closes.'
 }else if(key==='bcflint'&&/fire suppression subcontractor only/i.test(description)){
  scope='Design-build fire suppression'
  eligibility='Design-build fire suppression only. Confirm design responsibility and testing scope.'
 }else if(/\bpre[- ]?qualif/i.test(description)){
  eligibility='The invitation mentions prequalification. Check the requirements for your trade before pricing.'
 }else if(/\b(?:SDVOSB|set.aside)\b/i.test(description)){
  eligibility='Confirm the set-aside requirements and which scope the prime is accepting.'
 }
 if(key==='bcswinerton'&&/Kenwood Fire Station Remodel - Stipulated Max/i.test(title))return
 if(/(?:pending job walk|final date\/time to come)/i.test(description))walk=''
 if(!eligibility&&/\bmandatory (?:pre[- ]?bid|walk|site|job)/i.test(description)&&!/\b(?:non[- ]?|not )mandatory/i.test(description))eligibility='A mandatory meeting is mentioned. Verify the applicable attendance requirements before pricing.'
 return {city:matched.name,market:matched.region,deadline:new Date(due).toISOString(),walk,rule,eligibility,hold,scope,note,family}
}
