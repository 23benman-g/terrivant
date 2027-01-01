import test from 'node:test'
import assert from 'node:assert/strict'
import {parseFeed,assemble} from '../lib/monitor.mjs'
import {visible} from '../lib/records.mjs'
import {quoteBriefs} from '../lib/quote-briefs.mjs'
import {availableBriefs} from '../public/quote-brief.js'

const at='2027-01-01T03:00:00.000Z',now=Date.parse(at),day=86400000
const title='Water Treatment Plant Effluent Meters and Large Customer Meters Improvements and Circle Regulator Replacement'
const district='<tr><td>Job</td><td>Spec</td><td>Cost</td><td>Bid Opening Date</td></tr><tr><td>'+title+'</td><td>2182</td><td></td><td>January 13, 2027</td></tr>'
const request='A&B Construction requests Subcontractor Quotes '+title+' Bid/Contract # 2182 Awarding Agency EBMUD Bid Date 01/13/2027 at 14:00 Project Details Robert Rosas bids@a-bconstruction.net Submit prior to 10:00 AM on the Bid Date.'
function sample(){
 const results=[['eb','EBMUD construction notices',district],['abwater','EBMUD 2182 · trade request',request]]
 const merged=assemble(results.map(([key,name,body])=>({source:{name,ok:true},records:parseFeed(key,body,now)})))
 return visible({at,...merged},true,now)
}
function school(){
 return {url:'https://www.overaa.com/subcontractor-bids/kennedy-high-school-phase-2-1-final-gmp/',city:'Richmond',
  source:'Overaa bidding schedule',stage:'Prime bid date',deadline:'2027-02-01T22:00:00.000Z'}
}
test('the public quote preview uses parsed bid and request, keeps clocks separate, and emits no private fields',()=>{
 const w=sample()
 w.records[0].people=[{name:'Confidential'}]
 const list=quoteBriefs(w,now)
 assert.equal(list.length,1)
 const [b]=list
 assert.equal(Date.parse(b.quote),Date.parse('2027-01-13T18:00Z'))
 assert.equal(Date.parse(b.opening)-Date.parse(b.quote),14400000)
 assert.equal(b.expires,now+day)
 assert.equal(b.buyer,'A&B Construction')
 assert.doesNotMatch(JSON.stringify(b),/@|Confidential|Robert Rosas|510-999/)
 assert.ok(b.links.every(([,url])=>url.startsWith('https://')))
})
test('both sources must still agree and be current, including when a date moves',()=>{
 for(const patch of [{adChecked:false},{stale:true},{disputed:true},{addenda:'1'},{disposition:'closed'},
  {checkedAt:'2026-12-29'},{checkedAt:'2027-01-02'},{listedDate:'2027-01-14'},{deadline:'2027-01-13T23:00Z'},{tradeRequests:[]}]){
  const w=sample()
  Object.assign(w.records[0],patch)
  assert.deepEqual(quoteBriefs(w,now),[])
 }
 for(const patch of [{confirmOnly:true},{source:'https://example.org/'},{primeDeadline:'2027-01-13T21:00Z'},{quoteDeadline:'2027-01-13T22:00Z'}]){
  const w=sample()
  Object.assign(w.records[0].tradeRequests[0],patch)
  assert.deepEqual(quoteBriefs(w,now),[])
 }
 for(const i of [0,1]){
  const w=sample()
  w.sources[i].ok=false
  assert.deepEqual(quoteBriefs(w,now),[])
 }
 for(const watch of [null,{}, {...sample(),expired:true},{...sample(),unavailable:true}])assert.deepEqual(quoteBriefs(watch,now),[])
 assert.deepEqual(quoteBriefs(sample(),now+day),[])
})
test('no opening-only results, no city leakage and no expired example in Find Work',()=>{
 const w=sample(),s=school()
 w.records.push(s)
 w.sources.push({name:s.source,ok:true})
 const list=quoteBriefs(w,now)
 assert.equal(list.length,2)
 assert.deepEqual(availableBriefs(list,{city:'Walnut Creek',trade:'Electrical'},now),[])
 assert.equal(availableBriefs(list,{city:'Richmond',trade:'Electrical'},now)[0].id,'kennedy')
 assert.equal(availableBriefs(list,{home:true,trade:'Striping'},now)[0].id,'meters')
 assert.deepEqual(availableBriefs(list,{},now+day),[])
 const [walkthrough]=availableBriefs(list,{home:true},now+day)
 assert.equal(walkthrough.id,'ramps')
 assert.equal(walkthrough.quote,undefined)
 assert.match(walkthrough.change,/item 10.*item 11/)
 s.addenda='Changed'
 assert.equal(quoteBriefs(w,now).length,1)
})
test('an open tab drops the clock at the trade cutoff, before the owner opening',()=>{
 const cutoff=Date.parse('2027-01-13T18:00Z')
 const watch={...sample(),at:new Date(cutoff-3600000).toISOString()}
 const items=quoteBriefs(watch,cutoff-1)
 assert.equal(items.length,1)
 assert.deepEqual(quoteBriefs(watch,cutoff),[])
 assert.deepEqual(availableBriefs(items,{},cutoff),[])
})
test('park comparison vanishes when a prime, addendum, issuer, or lead time changes',()=>{
 const common={family:'van-buskirk',ref:'WT24050',city:'Stockton',checkedAt:at,invitation:true,quoteBasis:'lead',
  ownerSource:'https://www.stocktonca.gov/bid_detail_T22_R1209.php',ownerOpening:'2027-01-21T14:00:00-08:00',
  ownerRevision:'Letter of Clarification No. 1 (12-17-2026)'}
 const early={...common,agency:'Diede Construction',source:'Diede Construction · currently bidding',url:'https://www.diedeconstruction.com/bidding/',
  pricingRule:{prime:'2027-01-21T13:00:00-08:00',minutes:60},deadline:'2027-01-21T20:00:00Z',revisionCheck:{count:1}}
 const late={...common,agency:'Abide Builders',source:'Abide Builders · current bid list',url:'https://abidebuilders.com/bidding/',
  pricingRule:{prime:common.ownerOpening,minutes:30},deadline:'2027-01-21T21:30:00Z'}
 const sources=[early.source,late.source,'Stockton · WT24050 revisions'].map(name=>({ok:true,name}))
 const watch={records:[early,late],sources,at}
 const [brief]=quoteBriefs(watch,now)
 assert.equal(brief.quote,early.deadline)
 assert.equal(brief.market,'valley')
 assert.match(brief.timing,/1:30 PM/)
 assert.equal(brief.links.length,3)
 for(const state of [{records:[early]},{records:[early,late,late]},{sources:sources.slice(0,2)},
   ...[{revisionCheck:{count:2}},{deadline:late.deadline},{ownerOpening:early.deadline},{disputed:true},{stale:true},{pricingRule:null}].map(p=>({records:[{...early,...p},late]}))]){
  assert.deepEqual(quoteBriefs({...watch,...state},now),[])
 }
})
test('only an explicit electrical request can carry the Dec 31 sensor conduit change',()=>{
 const build=body=>{
  const results=[['eb','EBMUD construction notices',district],['abwater','EBMUD 2182 · trade request',body]]
  const merged=assemble(results.map(([key,name,html])=>({source:{name,ok:true},records:parseFeed(key,html,now)})))
  return quoteBriefs(visible({at,...merged},true,now),now)[0]
 }
 const ad=request.replace('Project Details','Project Details Crane/Hoisting, Electrical, Fencing &amp; Gates, Hot tap, Instrumentation &amp; Controls,')
 const live=build(ad)
 assert(live.trades.includes('Electrical'))
 assert.match(live.scope.Electrical,/506\.00-C-075\.3/)
 assert(live.links.some(([name,url])=>name==='Addendum 3'&&url.endsWith('Addendum%203.pdf')))
 assert(!build(ad.replace('Electrical','<del>Electrical</del>')).trades.includes('Electrical'))
 assert(!build(request).trades.includes('Electrical'))
})
