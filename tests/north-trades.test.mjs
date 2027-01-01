import test from 'node:test'
import assert from 'node:assert/strict'
import {northSchedule,northTrades,northEvidence,reconcileNorthTrades} from '../lib/north-trades.mjs'

const now=Date.parse('2027-01-01T08:35:00Z')
const [,name,url,agency,city,invitation]=northTrades[0]
const [,district,calendar,,,confirm]=northEvidence[0]
const list='https://www.overaa.com/subcontractors/bidding-opportunities/'
const project='Caltrans Maintenance Building, Santa Rosa'
const ad='Overaa Construction Bid Details for '+project+' Owner Caltrans Bid Time 01/13/2027 12:00 pm Description Building work, JPCP, roadway Exc & security metal fence. 224 Lincoln Street NDA required bids@overaa.com ad_id=04-2Q5804 Small Business Enterprise 5 percent minimum on a unit price basis larrye@overaa.com'
const row='<tr><td><a href="'+url+'">'+project+'</a></td><td>larrye@overaa.com</td><td></td><td>224 Lincoln Street, Santa Rosa</td><td>01/13/2027 12:00 pm</td><td></td></tr>'
const html='Overaa Construction seeks qualified subcontractors and suppliers '+row+' Please submit your bids to: bids@overaa.com'
const owner='Caltrans Contracting Opportunities Portal District 4 Projects <div class="project-item small-text" data-event-id="04-2Q5804">Project ID: 04-2Q5804 Bid Due Date: 2027-01-13 Status: Advertised Sonoma JPCP 224 Lincoln Street And 3251 Brickway Boulevard<hr>'
function build(board=owner,schedule=html,ok=true){
 const data={...invitation(ad,{now,url})[0],url,source:name,invitation:true}
 const expected=[{source:{name:'Overaa bidding schedule',ok},records:northSchedule(schedule,{url:list,now})},
  {source:{name:district,ok:true},records:confirm(board,{url:calendar,now})}]
 reconcileNorthTrades([data],expected)
 return data
}
test('Santa Rosa uses the contractor noon time only while the Caltrans date and both pricing sources agree',()=>{
 const r=build()
 assert.equal(r.city,city)
 assert.equal(r.agency,agency)
 assert.equal(Date.parse(r.deadline),Date.parse('2027-01-13T20:00:00Z'))
 assert.equal(r.documents.length,2)
 assert.equal(r.ownerSource,calendar)
 assert.equal(r.corroborated,list)
 for(const bad of [build(owner.replace('2027-01-13','2027-01-06')),build(owner+owner),build(owner.replace('Advertised','Withdrawn')),
  build(owner,html.replace('12:00 pm','1:00 pm')),build(owner,html+row),build(owner,html,false),build(owner,html.replace('Please submit','Do not submit'))]){
  assert.equal(bad.disputed,true)
  assert.equal(bad.deadline,'')
 }
})
test('Santa Rosa drops expired, amended, duplicate, stale-ad and ambiguous requests',()=>{
 for(const bad of [ad+ad,ad+' Addendum 3',ad+' 2:00 pm',ad.replace('01/13','01/06'),ad.replace('04-2Q5804','04-2Q5805'),ad.replace('NDA required','')]){
  assert.deepEqual(invitation(bad,{url,now}),[])
 }
 assert.deepEqual(invitation(ad,{url,now:Date.parse('2027-01-13T20:00:00Z')}),[])
})
test('FLINT notices cannot create new bids and a changed advertised time puts an existing invitation on hold',()=>{
 const [,name,url,,,parse]=northEvidence.find(([key])=>key==='northflint68972')
 const ad='DBE Journal Project Name McDowell School DLIA Design-Build Fire Suppression Bid Bid/Contract # 2671 Awarding Agency Petaluma City Schools Project Location Petaluma, Sonoma County Bid Date 01/12/2027 at 10:00 Project Details FLINT is selecting subcontractors for Fire Suppression. https://flintbuilders.com/bidding/'
 const extra=raw=>[{source:{name,ok:true},records:parse(raw,{url,now})}]
 const records=[]
 reconcileNorthTrades(records,extra(ad))
 assert.deepEqual(records,[])
 records.push({ref:'2671',invitation:true,city:'Petaluma',deadline:'2027-01-12T18:00:00Z',url:'https://app.buildingconnected.com/public/56bcde5ca86f880a003ab19d/projects/6b2569253df1d2542e95db5c'})
 reconcileNorthTrades(records,extra(ad))
 assert.equal(records[0].documents.length,2)
 assert.equal(records.length,1)
 reconcileNorthTrades(records,extra(ad.replace('10:00','11:00')))
 assert.equal(records[0].disputed,true)
 assert.equal(records[0].deadline,'')
})
import {quoteBriefs} from '../lib/quote-briefs.mjs'
test('North Bay free example drops out on a failed check, stale notice or changed cutoff and omits private contacts',()=>{
 const item={...build(),checkedAt:new Date(now).toISOString(),quoteBasis:'notice'}
 const sources=[name,district,'Overaa bidding schedule'].map(name=>({name,ok:true}))
 function show(r,checks=sources){return quoteBriefs({records:[r],sources:checks,at:item.checkedAt},now)}
 assert.equal(show(item)[0]?.market,'north')
 assert.equal(JSON.stringify(show(item)).includes('@overaa'),false)
 for(const changed of [{stale:true},{disputed:true},{deadline:'2027-01-12T12:00:00-08:00'},{corroborated:''},{ownerSource:''}])assert.deepEqual(show({...item,...changed}),[])
 for(const s of sources)assert.deepEqual(show(item,sources.filter(x=>x!==s)),[])
})
