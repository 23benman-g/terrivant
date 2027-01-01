// Editorial summaries of public bid pages. Nothing from a private project,
// bidder contact, or user submission is copied into the public response.
const listings=[
 {city:'Richmond',title:'Kennedy High School Phase 2.1',slug:'kennedy-high-school-phase-2-1-final-gmp',
  date:'2027-02-01T14:00:00-08:00',label:'Overaa requests proposals before',checked:'2026-12-31',
  detail:'Confirm eligibility and addenda with Overaa. MEP prequalification is listed for January 18.',
  scope:{Electrical:'Electrical work in the school modernization package',HVAC:'Gym cooling and mechanical work',Plumbing:'Locker room showers and restroom plumbing','Fire protection':'Fire sprinkler work',Steel:'Structural steel',Roofing:'Replacement of high and low roofs',Concrete:'Atrium slab replacement',Paving:'Paving and accessible routes around three buildings',Glazing:'Aluminum storefront and glazing',Drywall:'Metal framing and drywall'}},
 {city:'Brentwood',title:'Wastewater treatment plant expansion, Phase II',slug:'brentwood-wwtp-expansion-phase-ii-biosolids-drying-and-pyrolysis',
  date:'2027-02-02T15:00:00-08:00',label:'Prime bid scheduled for',checked:'2026-12-31',
  detail:'Ask Overaa which packages are available and when trade quotes are due.',
  scope:{Electrical:'Electrical building and associated power work','Low voltage & controls':'Plant controls and instrumentation','Water & utilities':'Process piping and utility improvements'}}
]
export function tradeNotices(watch,now=Date.now()){
 const output=[]
 if(!watch||watch.expired||watch.unavailable)return output
 for(const {slug,...notice} of listings){
  const url='https://www.overaa.com/subcontractor-bids/'+slug+'/'
  const original=Date.parse(notice.date)
  const verified=watch.records.find(r=>r.url===url&&r.city===notice.city&&r.source==='Overaa bidding schedule'&&
   r.stage==='Prime bid date'&&!r.stale&&!r.disposition&&!r.disputed&&!r.addenda&&!r.detail?.failed&&
   (r.revisionCheck?
    r.revisionCheck.status!=='failed'&&!r.revisionCheck.conflict&&Date.parse(r.revisionCheck.at)<=now&&Date.parse(r.revisionCheck.at)>now-86400000&&
    Date.parse(r.deadline)===Date.parse(notice.city==='Richmond'?r.revisionCheck.proposalDeadline:r.revisionCheck.noticeDeadline):
    Date.parse(r.deadline)===original))
  if(!verified||!watch.sources.some(s=>s.name===verified.source&&s.ok))continue
  const check=Date.parse(verified.checkedAt||watch.at)
  const deadline=Date.parse(verified.deadline)
  const expires=Math.min(check+86400000,deadline,verified.revisionCheck?Date.parse(verified.revisionCheck.at)+86400000:Infinity)
  if(check<=now&&now<expires&&notice.checked<=new Date(now).toISOString().slice(0,10))
   output.push({...notice,date:verified.deadline,url,expires,...(verified.revisionCheck?.labels?.length?
     {changes:verified.revisionCheck.labels.slice(0,4).join(', ')}:{})})
 }
 return output
}
