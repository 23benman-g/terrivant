// Public editorial examples. Publish only the reviewed text and links below.
// Monitor records, contact details, private submissions and catalog rows stay private.
import {tradeNotices} from './trade-notices.mjs'

const day=86400000
const district='https://construction-bids.ebmud.com/CurrentorFutureBid.aspx?BidMode=Current'
const request='https://www.dbegoodfaith.com/item.php?ad_adid=68817&item_type=ads'
const book='https://construction-bids.ebmud.com/projects/spec2182/Specifications%20Volume%20I.pdf'
const amendment=n=>'https://construction-bids.ebmud.com/projects/spec2182/Spec%202182%20Addendum%20'+n+'.pdf'
const school='https://www.overaa.com/subcontractor-bids/kennedy-high-school-phase-2-1-final-gmp/'
const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',dateStyle:'short'})
const localTime=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Los_Angeles',hour:'2-digit',minute:'2-digit',second:'2-digit'})
const longDate=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',dateStyle:'long'})
const timeIs=(a,b)=>Date.parse(a)===Date.parse(b)
const clear=r=>r&&!r.stale&&!r.disposition&&!r.disputed&&!r.addenda&&!r.detail?.failed

function waterBrief(watch,now){
 const healthy=name=>watch.sources.some(s=>s.name===name&&s.ok)
 const row=watch.records.find(r=>r.ref==='2182'&&r.source==='EBMUD construction notices'&&r.url===district)
 if(!clear(row)||!row.adChecked||!healthy(row.source)||!healthy('EBMUD 2182 · trade request'))return
 const match=row.tradeRequests?.find(r=>r.name==='A&B Construction'&&r.source===request&&r.primeSource===district)
 if(!clear(match)||match.confirmOnly||match.checkYear)return
 const {quoteDeadline:quote,primeDeadline:opening}=match
 const a=Date.parse(quote),b=Date.parse(opening)
 if(!(a>now&&b-a===14400000)||![quote,opening].every(t=>/T.+(?:Z|[+-]\d\d:\d\d)$/.test(t))||
    calendar.format(a)!==row.listedDate||calendar.format(b)!==row.listedDate||
    localTime.format(a)!=='10:00:00'||localTime.format(b)!=='14:00:00'||(row.deadline&&!timeIs(row.deadline,opening)))return
 const checked=Date.parse(row.checkedAt||watch.at)
 const expires=Math.min(checked+day,Date.parse(watch.at)+day,Date.parse(quote))
 if(!(checked<=now&&now<expires))return
 return {
  id:'meters',label:'Meter upgrades',title:'EBMUD meter upgrades',area:'Contra Costa County · Spec 2182',
  cities:['Walnut Creek','El Sobrante','Richmond','Crockett'],trades:['Traffic control','Striping','Paving',
   ...(row.listedDate==='2027-01-13'&&match.meterElectrical===true?['Electrical']:[])],
  ...(row.listedDate==='2027-01-13'&&match.meterElectrical===true?{scope:{
   Electrical:'Addendum 3, item 1. Price the full conduit run to each new sensor head. Check drawing 506.00-C-075.3 before measuring.'
  }}:{}),
  buyer:'A&B Construction',quote,opening,expires,
  timing:'Email or fax your price to the lead estimator listed in A&B’s request.',
  change:row.listedDate==='2027-01-13'?'Addendum 2 moved the opening to January 13. Addendum 3 replaced the bid form and revised the work hours in §01 14 00, 1.3.A.1. Check the current set.':
   'The district now lists '+longDate.format(b)+'. A&B wants your price four hours before the opening.',
  items:['Break out mobilization and pavement repairs by site.',
   'Budget for plan approval and dedicated flaggers. Submit the approved plan at least 15 calendar days before work.',
   'Include temporary markings, maintenance and abrasive removal where specified.'],
  links:[['A&B quote request',request],['EBMUD schedule',district],
   ...(row.listedDate==='2027-01-13'?[['Addendum 2',amendment(2)],['Addendum 3',amendment(3)]]:[]),
   ['Traffic specs §01 55 26',book+'#page=403']]
 }
}

const kennedyDates=[
 {kind:'walk',at:'2027-01-12T11:00:00-08:00',label:'Optional site walk 1'},
 {kind:'walk',at:'2027-01-14T11:00:00-08:00',label:'Optional site walk 2'},
 {kind:'questions',at:'2027-01-14T17:00:00-08:00',label:'Email questions to Overaa'},
 {kind:'eligibility',at:'2027-01-18',label:'MEP only · prequalification date, district closed'},
 {kind:'addendum',at:'2027-01-28',label:'RFI addendum scheduled · verify release'}
]
function kennedyMilestones(watch,notice,now){
 const matches=watch.records.filter(m=>m.url===school&&m.source==='Overaa bidding schedule')
 const proof=matches[0]?.revisionCheck
 if(matches.length!==1||notice.changes||!timeIs(notice.date,'2027-02-01T14:00:00-08:00')||
   proof?.kennedySchedule!==true||proof.url!==school||proof.status!=='partial'||proof.conflict||
   proof.labels?.length!==0||proof.documents?.length!==0||!timeIs(proof.noticeDeadline,notice.date)||
   !timeIs(proof.proposalDeadline,notice.date))return
 // A date without a clock is a calendar note. Never assign midnight or a
 // submission time to the prequalification date or planned addendum.
 const today=calendar.format(now)
 return kennedyDates.filter(m=>m.at.includes('T')?Date.parse(m.at)>now:m.at>=today).map(m=>({...m}))
}
function schoolBrief(watch,now){
 const notice=tradeNotices(watch,now).find(n=>n.url===school)
 if(!notice)return
 const expires=Math.min(notice.expires,Date.parse(watch.at)+day)
 if(!(now<expires))return
 const milestones=kennedyMilestones(watch,notice,now)
 const eligibility=milestones?.some(m=>m.kind==='eligibility')
 const scheduled=milestones?.some(m=>m.kind==='addendum')
 return {
  id:'kennedy',label:'School renovation',title:'Kennedy High School',area:'Richmond · Phase 2.1',
  cities:[notice.city],trades:Object.keys(notice.scope),
  ...(milestones?.length?{milestones}:{}),
  scope:{
   Electrical:'Confirm who supplies power and connections for Building 700’s electric bleachers and gym cooling.',
   HVAC:'Price cooling for the main gym in Building 700. Separate equipment, controls and electrical connections.',
   Plumbing:'Separate Building 700’s locker room showers, south-side public toilets and team restrooms from the toilets in Building 400.',
   'Fire protection':'Check sprinkler relocations against new ceilings and locker room partitions.',
   Steel:'Review Building 700’s seismic work on S0.1 and confirm who supplies connections.',
   Roofing:'Measure the high and low roofs of Building 700 separately. Confirm who cuts openings and flashes the gym skylights.',
   Concrete:'Check demolition, slab replacement and edge conditions at the Building 300 atrium.',
   Paving:'Break out accessible routes around Buildings 300, 400 and 700. Check paving limits against water, sewer and storm drain work.',
   Glazing:'Check storefront quantities and the sliding doors at the Building 300 atrium.',
   Drywall:'Separate Building 300’s meeting room partitions from the classroom and office work in Building 400.'
  },
  buyer:'Overaa',quote:notice.date,expires,
  timing:'Submit through BuildingConnected. '+(eligibility?'MEP firms should check prequalification early because the district is closed Jan 18.':'Confirm prequalification and project labor requirements before pricing.'),
  changeTitle:notice.changes?'What changed':'Addendum to check',
  change:notice.changes?'Overaa’s public notice lists an amendment. Check the latest package in BuildingConnected before pricing.':
   scheduled?'Overaa scheduled its answers to bidder questions for Jan 28. Check BuildingConnected for the actual release before adjusting your takeoff.':
   'Check BuildingConnected for the current schedule and any answers to bidder questions. Plan documents are free with a login.',
  items:['Separate Buildings 300, 400 and 700 from the site package.',
   'Confirm who covers gym skylight openings and flashing during the high and low roof replacement.',
   'List long-lead materials, installation time and exclusions.'],
  links:[['Overaa invitation',school],['District prequalification','https://www.wccusd.net/departments-and-areas/facilities-planning-construction/facilities-planning-construction-home/bidder-vendor-homepage/cupccaa-application-prequalification-forms'],
   ...(eligibility?[['District calendar','https://www.wccusd.net/wccusd-calendar/upcoming-events-list']]:[])]
 }
}

function airportBrief(watch,now){
 const url='https://procurement.opengov.com/portal/sfoconstruction/projects/333193'
 const source='SFO · Turner trade package advertisements'
 const m=watch.records.find(r=>r.url===url&&r.ref==='10071.76 - TP 114'&&r.source===source)
 if(!clear(m)||m.agency!=='Turner Construction Company'||!m.invitation||m.quoteBasis!=='notice'||
    m.city!=='San Francisco'||!m.scopeClues?.some(c=>c.trade==='Roofing')||m.revisionCheck?.conflict||
    m.revisionCheck?.status==='failed'||!watch.sources.some(s=>s.name===source&&s.ok))return
 const checked=Date.parse(m.checkedAt)
 const expires=Math.min(checked+day,Date.parse(watch.at)+day,Date.parse(m.deadline))
 if(!(checked<=now&&now<expires))return
 return {id:'airport',market:'peninsula',label:'Airport roofing',title:'SFO Terminal 3 West',
  area:'San Francisco · Turner package 114',buyer:'Turner Construction',cities:['San Francisco'],
  trades:['Roofing','Insulation'],quote:m.deadline,expires,
  timing:'Confirm Turner and airport prequalification before preparing the bid.',
  changeTitle:'Check the package number',
  change:'Package 114 covers roofing and flashing at the east addition. The airport lists a 30% local business participation requirement. Review the bid instructions for eligible work.',
  items:['Measure roof assemblies and insulation by level, including the post-security penthouse.',
   'Separate flashing around transitions, curbs and penetrations. Confirm responsibility for temporary protection.',
   'Verify secure-area delivery hours, staging restrictions and the latest addenda.'],
  links:[['Airport trade notice',url],['SFO open packages · find TP 114','https://procurement.opengov.com/portal/embed/sfoconstruction/project-list?departmentId=all&limit=300&status=open']]}
}
// A comparison is useful only while both contractors and the city still
// support it. Never move one contractor's cutoff to the other one's clock.
function parkBrief(watch,now){
 const owner='https://www.stocktonca.gov/bid_detail_T22_R1209.php'
 const end='2027-01-21T14:00:00-08:00'
 const healthy=name=>watch.sources.some(s=>s.ok&&s.name===name)
 if(!healthy('Stockton · WT24050 revisions'))return
 const rows=watch.records.filter(m=>m.city==='Stockton'&&m.ref==='WT24050'&&m.family==='van-buskirk')
 function match(name,source,url,prime,minutes){
  const list=rows.filter(m=>m.agency===name&&m.source===source&&m.url===url)
  if(list.length!==1||!healthy(source))return
  const [m]=list
  if(!clear(m)||!m.invitation||m.quoteBasis!=='lead'||m.ownerSource!==owner||!timeIs(m.ownerOpening,end)||
    m.ownerRevision!=='Letter of Clarification No. 1 (12-17-2026)'||m.revisionCheck?.conflict||
    m.revisionCheck?.status==='failed'||m.pricingRule?.minutes!==minutes||!timeIs(m.pricingRule?.prime,prime)||
    !(Date.parse(m.checkedAt)<=now&&now<Date.parse(m.checkedAt)+day)||
    !(Date.parse(m.deadline)>now&&Date.parse(prime)-Date.parse(m.deadline)===minutes*60000))return
  return m
 }
 const early=match('Diede Construction','Diede Construction · currently bidding','https://www.diedeconstruction.com/bidding/','2027-01-21T13:00:00-08:00',60)
 const late=match('Abide Builders','Abide Builders · current bid list','https://abidebuilders.com/bidding/',end,30)
 if(!early||!late||early.revisionCheck?.count!==1)return
 const expires=Math.min(Date.parse(watch.at)+day,Date.parse(early.checkedAt)+day,Date.parse(late.checkedAt)+day,Date.parse(early.deadline))
 return {id:'park',market:'valley',label:'Two contractors',title:'Van Buskirk Park',area:'Stockton · WT24050',
  cities:['Stockton'],trades:['Landscaping','Electrical','Excavation','Water & utilities','Concrete','Demolition'],
  buyer:'Diede Construction',quote:early.deadline,expires,
  timing:'Abide Builders by 1:30 PM PT · City opening at 2 PM PT',
  changeTitle:'One project, two quote times',
  change:'Diede lists 1 PM and asks for an hour of lead time. Abide lists 2 PM and needs 30 minutes. Both times above are calculated from the contractors’ instructions. Confirm receipt with each estimator.',
  items:['Use the revised bid forms and read Stockton’s first clarification.',
   'Separate path, grading and drainage prices from equipment and alternates.',
   'Check Attachment C, the latest questions and answers, and each prime’s walk attendance.'],
  scope:{Electrical:'Separate site power from the solar pathway lighting. Clarify who carries trenching and restoration.',
   Landscaping:'Separate planting from irrigation. Confirm establishment and maintenance periods.',
   Concrete:'Separate path quantities from equipment pads. Check excavation and finish requirements.'},
  links:[['Diede schedule',early.url],['Abide schedule',late.url],['City documents',owner]]}
}

// Public sample uses only the reviewed project text, with a three-source check.
function santaRosaBrief(watch,now){
 const detail='https://www.overaa.com/subcontractor-bids/caltrans-maintenance-building-santa-rosa/'
 const schedule='https://www.overaa.com/subcontractors/bidding-opportunities/'
 const district='https://ccop.dot.ca.gov/onestopshop/4'
 const source='Overaa · Santa Rosa maintenance building'
 const rows=watch.records.filter(r=>r.source===source&&r.ref==='04-2Q5804')
 if(rows.length!==1||![source,'Overaa bidding schedule','Caltrans · Santa Rosa contract date'].every(name=>watch.sources.some(s=>s.name===name&&s.ok)))return
 const [m]=rows
 if(!clear(m)||m.url!==detail||m.ownerSource!==district||m.corroborated!==schedule||m.city!=='Santa Rosa'||
    m.agency!=='Overaa Construction'||!m.invitation||m.quoteBasis!=='notice'||m.revisionCheck?.conflict||
    m.revisionCheck?.status==='failed'||!timeIs(m.deadline,'2027-01-13T12:00:00-08:00'))return
 const checked=Date.parse(m.checkedAt)
 const expires=Math.min(checked+day,Date.parse(watch.at)+day,Date.parse(m.deadline))
 if(!(checked<=now&&now<expires))return
 return {id:'santarosa',market:'north',label:'Santa Rosa',title:'Caltrans maintenance building',
  area:'Santa Rosa · 04-2Q5804',buyer:'Overaa',cities:['Santa Rosa'],
  trades:['Fencing','Excavation','Concrete'],quote:m.deadline,expires,
  timing:'Ask Overaa for the NDA to access the plans. Confirm how early the estimator needs your price.',
  changeTitle:'Price the two sites separately',
  change:'The current invitation lists January 13. Check the latest Caltrans addenda and confirm quantities for each location before submitting unit prices.',
  items:['Separate quantities for Lincoln Street and Brickway Boulevard.',
   'Check whether demolition, excavation and pavement restoration are included in your package.',
   'List exclusions, unit prices and small business participation with your quote.'],
  scope:{Fencing:'Measure the security fence by location and confirm who supplies the gates and footings.',
   Concrete:'Measure jointed concrete pavement by thickness. Check the joint details and restoration limits.',
   Excavation:'Confirm excavation limits and price hauling, disposal and import separately.'},
  links:[['Overaa invitation',detail],['Submission instructions',schedule],['Caltrans District 4',district]]}
}

export function quoteBriefs(watch,now=Date.now()){
 if(!watch||watch.unavailable||watch.expired||!Array.isArray(watch.records)||!Array.isArray(watch.sources))return []
 const at=Date.parse(watch.at)
 if(!(at<=now&&now<at+day)||now<Date.parse('2026-12-31T00:00:00-08:00'))return []
 return [waterBrief(watch,now),schoolBrief(watch,now),airportBrief(watch,now),parkBrief(watch,now),santaRosaBrief(watch,now)].filter(Boolean)
}
