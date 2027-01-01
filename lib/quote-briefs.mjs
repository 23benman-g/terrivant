// Public editorial examples. Publish only the reviewed text and links below.
// Monitor records, contact details, private submissions and catalog rows stay private.
import {tradeNotices} from './trade-notices.mjs'

const day=86400000
const district='https://construction-bids.ebmud.com/CurrentorFutureBid.aspx?BidMode=Current'
const request='https://www.dbegoodfaith.com/item.php?ad_adid=68817&item_type=ads'
const book='https://construction-bids.ebmud.com/projects/spec2182/Specifications%20Volume%20I.pdf'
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
  id:'meters',label:'Traffic & striping',title:'EBMUD meter upgrades',area:'Contra Costa County · Spec 2182',
  cities:['Walnut Creek','El Sobrante','Richmond','Crockett'],trades:['Traffic control','Striping','Paving'],
  buyer:'A&B Construction',quote,opening,expires,
  timing:'Email or fax your price to the lead estimator listed in A&B’s request.',
  change:'EBMUD’s bid book shows November 18, 2026. The district now lists '+longDate.format(b)+'. A&B wants your price four hours before the opening.',
  items:['Break out mobilization and pavement repairs by site.',
   'Budget for plan approval and dedicated flaggers. Submit the approved plan at least 15 calendar days before work.',
   'Include temporary markings, maintenance and abrasive removal where specified.'],
  links:[['A&B quote request',request],['EBMUD schedule',district],['Original notice',book+'#page=17'],['Traffic specs §01 55 26',book+'#page=403']]
 }
}

function schoolBrief(watch,now){
 const notice=tradeNotices(watch,now).find(n=>n.url===school)
 if(!notice)return
 const expires=Math.min(notice.expires,Date.parse(watch.at)+day)
 if(!(now<expires))return
 return {
  id:'kennedy',label:'School renovation',title:'Kennedy High School',area:'Richmond · Phase 2.1',
  cities:[notice.city],trades:Object.keys(notice.scope),
  scope:{
   Electrical:'Confirm who supplies power and connections for Building 700’s electric bleachers and gym cooling.',
   HVAC:'Price cooling for the main gym. Confirm who supplies power and controls.',
   Plumbing:'Separate locker room showers from the public and team restrooms in Building 700.',
   'Fire protection':'Check sprinkler relocations against new ceilings and locker room partitions.',
   Steel:'Review Building 700’s seismic work on S0.1 and confirm who supplies connections.',
   Roofing:'Include both roof levels and clarify who flashes the gym skylights.',
   Concrete:'Check demolition, slab replacement and edge conditions at the Building 300 atrium.',
   Paving:'Separate path of travel improvements from paving over utility trenches.',
   Glazing:'Check storefront quantities and the sliding doors at the Building 300 atrium.',
   Drywall:'Confirm partition types in the new meeting rooms and Building 400 offices.'
  },
  buyer:'Overaa',quote:notice.date,expires,
  timing:'Submit on BuildingConnected. Overaa lists Jan 18 for MEP prequalification, a district holiday. Verify eligibility before pricing.',
  changeTitle:notice.changes?'What changed':'Addendum to check',
  change:notice.changes?'Listed on the public notice · '+notice.changes+'. Review the latest package in BuildingConnected.':'Overaa scheduled its answers to bidder questions for Jan 28. Compare the issued addendum with your takeoff before finalizing your price.',
  items:['Separate Buildings 300, 400 and 700 from the site package.',
   'Confirm who covers gym skylight openings and flashing during the high and low roof replacement.',
   'List long-lead materials, installation time and exclusions.'],
  links:[['Overaa invitation',school],['District calendar','https://www.wccusd.net/wccusd-calendar/upcoming-events-list']]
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
  links:[['Airport trade notice',url]]}
}
export function quoteBriefs(watch,now=Date.now()){
 if(!watch||watch.unavailable||watch.expired||!Array.isArray(watch.records)||!Array.isArray(watch.sources))return []
 const at=Date.parse(watch.at)
 if(!(at<=now&&now<at+day)||now<Date.parse('2026-12-31T00:00:00-08:00'))return []
 return [waterBrief(watch,now),schoolBrief(watch,now),airportBrief(watch,now)].filter(Boolean)
}
