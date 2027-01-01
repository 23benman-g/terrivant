import test from 'node:test'
import assert from 'node:assert/strict'
import {parseFeed,assemble,monitor,mergeRequests} from '../lib/monitor.mjs'
import {visible} from '../lib/records.mjs'
import {bayAdCandidates,parseBayAd} from '../lib/bay-ads.mjs'

const now=Date.parse('2027-01-01T09:00:00Z')
const cutoff=Date.parse('2027-01-13T18:00:00Z')
const title='Water Treatment Plant Effluent Meters and Large Customer Meters Improvements and Circle Regulator Replacement'
const header='<tr><td>Project</td><td>Spec</td><td>Estimate</td><td>Bid Opening Date</td></tr>'
const current='<tr><td>'+title+'</td><td>2182</td><td></td><td>January 13, 2027</td></tr>'
const instruction='Submit prior to 10:00 AM on the Bid Date.'
const ad='A &amp; B Construction Project Name '+title+' Bid/Contract # 2182 Awarding Agency East Bay Municipal Utility District Project Location Walnut Creek, CA Bid Date 01/13/2027 at 14:00 Project Details A&B Construction requests Subcontractor Quotes. Robert Rosas bids@a-bconstruction.net '+instruction
const water=(html=current,time=now,body=ad)=>{
 const owner={source:{ok:true,name:'EBMUD construction notices'},records:parseFeed('eb',header+html,time)}
 const request={source:{ok:true,name:'EBMUD 2182 · trade request'},records:parseFeed('abwater',body,time)}
 return {at:new Date(time).toISOString(),...assemble([owner,request],time)}
}
test('the EBMUD notice survives midnight only for a still-open verified contractor price',()=>{
 const before=cutoff-1
 const watch=water(current,before)
 const [row]=visible(watch,true,before).records
 assert.equal(row.deadline,'')
 assert.equal(row.listedDate,'2027-01-13')
 assert.equal(Date.parse(row.tradeRequests[0].quoteDeadline),cutoff)
 assert.equal(visible(watch,true,cutoff).records.length,0)
 assert.equal(visible(water(current,cutoff),true,cutoff).records.length,0)
 for(const change of [{adChecked:false},{disputed:true},{stale:true},{addenda:'Check terms'},{tradeRequests:[]},
  {tradeRequests:[{...row.tradeRequests[0],confirmOnly:true}]},
  {tradeRequests:[{...row.tradeRequests[0],primeSource:'https://example.invalid'}]}]){
  assert.equal(visible({...watch,records:[{...row,...change}]},true,before).records.length,0)
 }
})
test('a changed date-only district listing, mismatched spec or superseded ad cannot confirm a quote',()=>{
 const [first]=water().records
 assert.equal(first.tradeRequests.length,1)
 for(const bad of [current.replace('13','14'),current.replace('13','12'),current.replace(title,'Other project'),
  current.replace('January 13, 2027','<del>January 13, 2027</del> January 14, 2027'),
  current.replace('2027','2027 or January 14, 2027'),current+current.replace('13','14'),current.replace('January 13, 2027','CLOSED')]){
  assert.ok(!water(bad).records.some(m=>m.tradeRequests?.length))
 }
 for(const bad of [ad.replace('East Bay Municipal Utility District','Another District'),ad+' Bid extended.',
   ad+' Also submit by 8:00 AM',ad+' Prices due by noon.',ad.replace(instruction,'<del>'+instruction+'</del>'),
   ad.replace(instruction,'<script>'+instruction+'</script>'),ad.replace('10:00 AM','11:00 AM')]){
  assert.ok(!water(current,now,bad).records.some(m=>m.tradeRequests?.length))
 }
 const details='Steve P. Rados requesting quotations for Circle Regulator Replacement (Spec No. 2182) Bid Date: January 13, 2027 @ 2:00 P.M. Email: bid@rados.com Lucy Gonzalez (714) 835-4612 price quotes be provided at a reasonable time prior to the bid deadline'
 const [rados]=parseFeed('rados2182',details,now)
 const [moved]=parseFeed('eb',header+current.replace('13','14'),now)
 mergeRequests([moved],[rados,{...rados,kind:'published'}])
 assert.equal(moved.tradeRequests,undefined)
})
test('Con-Quest keeps its own earlier quote deadline, held when the district no longer matches',()=>{
 const opportunity={id:'ads67991-1',agency:'Con-Quest Contractors, Inc.',ref:'EBMUD 2182',invitation:true,city:'Walnut Creek',
  deadline:'2027-01-12T23:00:00.000Z',quoteEmail:'test@example.invalid',url:'https://example.invalid/quote'}
 const verify=(html,ok=true)=>{
  const results=[{source:{name:'EBMUD construction notices',ok},records:parseFeed('eb',header+html,now)},
   {source:{name:'Ad',ok:true},records:[{...opportunity}]}]
  return assemble(results,now).records.find(o=>o.id===opportunity.id)
 }
 const active=verify(current)
 assert.equal(active.deadline,opportunity.deadline)
 assert.equal(active.corroborated,'https://construction-bids.ebmud.com/CurrentorFutureBid.aspx?BidMode=Current')
 for(const row of [verify(''),verify(current,false),verify(current.replace('13','14'))]){
  assert.equal(row.disputed,true)
  assert.equal(row.deadline,'')
  assert.equal(row.quoteEmail,undefined)
 }
})

const feed={key:'dbeoutreach',url:'https://www.dbejournal.com/'}
const ref='https://dbejournal.com/index.php?show_ad=99072'
const idx='<a href="'+ref+'"><h2>A &amp; B Construction</h2> is soliciting certified SBEs Project Name Example Pump Station Bid Date &amp; Time 01/13/2027 at 14:00 Location Richmond, CA</a>'
const detail='DBE Journal Find Subcontract Opportunities A &amp; B Construction is seeking qualified SBEs Project Name Example Pump Station Bid/Contract # 127 Awarding Agency Example District Project Location Richmond, Contra Costa County, CA Bid Date 01/13/2027 at 14:00 Project Details '+
 'A&B Construction is an Equal Opportunity Employer and requests Subcontractor Quotes from all qualified subcontractors and suppliers for the following items of work, including but not limited to: Traffic Control, Electrical, Fencing. Plans and Specifications are on the agency site. '+
 'bids@a-bconstruction.net is the lead estimator for this project. All proposals/quotes should be emailed to the Lead Estimator or faxed to (510) 982-3636 prior to 10:00 AM on the Bid Date. Copyright'
const parse=(body,list=idx,at=now)=>parseBayAd(bayAdCandidates(list,feed,at)[0],body,at)
test('new A&B notices can publish a bid-day clock only with explicit submission terms and matching publisher evidence',async()=>{
 const row=parse(detail)
 assert.equal(Date.parse(row.deadline),cutoff)
 assert.match(row.rule,/before/)
 assert.match(row.scope,/Traffic Control/)
 assert.equal(parse(detail.replace('10:00 AM','9:30 AM')).deadline,'2027-01-13T09:30:00-08:00')
 assert.equal(parse(detail,idx,cutoff),undefined)
 assert.equal(parse(detail.replace('Example Pump Station',title),idx.replace('Example Pump Station',title)),undefined)
 const result=await monitor({now,request:async url=>url===feed.url?new Response(idx):url===ref?new Response(detail):new Response('',{status:403})})
 const matches=result.records.filter(m=>m.url===ref)
 assert.equal(matches.length,1)
 assert.equal(matches[0].invitation,true)
 assert.equal(Date.parse(matches[0].deadline),cutoff)
 assert.ok(matches[0].scopeClues.some(c=>c.trade==='Electrical'))
})
test('ambiguous bid-day instructions and conflicting evidence never become timed invitations',()=>{
 for(const bad of [detail.replace('10:00 AM','2:00 PM'),detail.replace('10:00 AM','10:00 AM PDT'),
  detail.replace('10:00 AM','10:00'),detail.replace('10:00 AM','10:00 AM ET'),detail.replace('10:00 AM','9:00 AM or 10:00 AM'),
  detail.replace('14:00','13:30'),detail.replace('01/13','01/14'),detail.replace('Richmond','Oakland'),
  detail.replace('bids@','info@'),detail.replace('faxed','rerouted'),detail.replace('an Equal','not an Equal'),
  detail.replace('prior to','after'),detail.replace('All proposals','Ignore All proposals'),detail+' Revised date',
  detail.replace(' Copyright',' An alternative deadline is noon. Copyright')])assert.equal(parse(bad),undefined,bad)
 for(const clock of ['02:00','25:00','13:70','9:00 AM']){
  assert.equal(parse(detail.replace('14:00',clock),idx.replace('14:00',clock)),undefined)
 }
 const owner=detail.replace(/All proposals.*?Date\./,'Email quotes by January 13, 2027 at 10:00 AM. Bid date: January 13, 2027 at 2:00 PM.')
 assert.ok(parse(owner))
 assert.equal(parse(owner.replace('at 2:00 PM','at 1:00 PM')),undefined)
})
