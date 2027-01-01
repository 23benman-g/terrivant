import test from 'node:test'
import assert from 'node:assert/strict'
import {bayAdCandidates,parseBayAd,discoverBayAds,reconcileBayAds,bayEvidence} from '../lib/bay-ads.mjs'
const now=Date.parse('2027-01-01T09:00:00Z')
const dbe={key:'dbeoutreach',name:'DBE Journal',url:'https://www.dbejournal.com/'}
const sbe={key:'sbeindex',name:'Small Business Exchange',url:'https://www.sbeinc.com/advertising/sub_bid_requests.cfm'}
const dbeUrl='https://dbejournal.com/index.php?show_ad=99065'
const sbeUrl='https://www.sbeinc.com/advertising/cms.cfm?fuseaction=classified.detail&classifiedID=90990&pageID=52'
const job='Exterior renewal for Example Center'
const company='Example Builder, Inc.'
const first='<a href="'+dbeUrl+'"><h2>'+company+'</h2> is soliciting certified SBEs Project Name '+job+' Bid Date &amp; Time 01/13/2027 at 14:00 Location Santa Rosa, CA</a>'
const text='DBE Journal Find Subcontract Opportunities Outreach Coordinator Estimating '+company+' is seeking qualified SBEs Project Name '+job+' Bid/Contract # 72 Awarding Agency Test District Project Location Santa Rosa, Sonoma County, CA Bid Date 01/13/2027 at 14:00 Project Details '
const ask='Quotes requested by Monday, January 11, 2027, 5:00 p.m.'
const body=text+'We request pricing from subcontractors. Trades needed: Paving, Electrical and HVAC. '+ask+' Send quotes to estimating@example.invalid. Copyright 2027'
const listing='<tr><td>12/30/2026</td><td>CA</td><td><a href="cms.cfm?fuseaction=classified.detail&classifiedID=90990&pageID=52">'+company+' - '+job+'</a></td></tr>'
const details='Media Kit Sub Bid Requests Request for subcontractors and suppliers. Project Location: 1 Example Way, Santa Rosa, CA 95401. Quotes must be received no later than Noon on 01/11/2027. Submit to test@example.invalid. '+company+' - '+job+' Email To Friend'
const [ad]=bayAdCandidates(first,dbe,now)
const [second]=bayAdCandidates(listing,sbe,now)
const tradeNotice=parse=>(html,ctx)=>parse(html,ctx).map(x=>({...x,id:'test-'+ctx.key,source:ctx.name,agency:ctx.agency,invitation:true}))
test('Bay ad indexes bind numeric publisher paths, dates, California job sites and unique identifiers',()=>{
 assert.equal(ad.url,dbeUrl)
 assert.equal(second.url,sbeUrl)
 for(const wrong of [first+first,first.replace('dbejournal.com','other.invalid'),first.replace('dbejournal.com','dbejournal.com@other.invalid'),first.replace('99065','69011'),first.replace('Santa Rosa','Modesto'),first.replace('CA','AZ'),first.replace('01/13/2027','12/30/2026'),first.replace(job,'Brookside Cottages')]){
  assert.deepEqual(bayAdCandidates(wrong,dbe,now),[])
 }
 for(const wrong of [listing+listing,listing.replace('cms.cfm','https://untrusted.invalid/cms.cfm'),listing.replace('90990','67969'),listing.replace('CA','OR'),listing.replace('12/30/2026','01/05/2027')])assert.deepEqual(bayAdCandidates(wrong,sbe,now),[])
 assert.deepEqual(bayAdCandidates(listing,{...sbe,url:'https://untrusted.invalid'},now),[])
})
test('Bay ads use an explicit contractor price instruction, never the index clock, owner date, or business address',()=>{
 const a=parseBayAd(ad,body,now)
 assert.equal(a.deadline,'2027-01-11T17:00:00-08:00')
 assert.equal(a.city,'Santa Rosa')
 assert.equal(a.scope,'Paving, Electrical and HVAC')
 assert.equal(parseBayAd(second,details,now).deadline,'2027-01-11T12:00:00-08:00')
 for(const bad of ['Bid date: January 11, 2027 5:00 PM','Agency bids due January 11, 2027 5:00 PM',
  'Quotes requested by January 11, 2027','Submit quotes two hours before bid','Quotes due January 13 at 10 AM',
  'Quotes due January 11, 2027 at 11:00','Quotes due January 11, 2027 at 8:00 AM EST',
  'Quotes due by January 11, 2027 at 10 AM PDT', 'Quotes requested by January 14, 2027, 5 PM',
  'Quotes requested by Tuesday, January 11, 2027, 5 PM','Quotes due January 11, 2027 5:00 PM or 3 PM',
  'Quotes before January 11, 2027 at 5 PM','Do not submit quotes by January 11, 2027 at 5 PM',ask+' '+ask, '<del>'+ask+'</del>'])assert.equal(parseBayAd(ad,body.replace(ask,bad),now),undefined,bad)
 for(const bad of [body+' Revised bid date',body+' Cancelled',body.replace('Santa Rosa','Napa'),body.replace(company,'A Firm'),body.replace(job,'Some other project'),body.replace('01/13/2027','01/12/2027')])assert.equal(parseBayAd(ad,bad,now),undefined)
 for(const bad of [details.replace('Project Location','Office'),details.replace('Santa Rosa','Denver'),details.replace(job,'Other Project'),details.replace('subcontractors','contractors')])assert.equal(parseBayAd(second,bad,now),undefined)
 assert.equal(parseBayAd(ad,body,Date.parse(a.deadline)),undefined)
 for(const conflict of [' No subcontractors.',' Materials only.',' Late deadline 4:45 PM.'])assert.equal(parseBayAd(ad,body.replace(' Copyright',conflict+' Copyright'),now),undefined)
 const march=details.replace('Noon on 01/11/2027','2:30 AM on 03/14/2027')
 assert.equal(parseBayAd(second,march,now),undefined)
 assert.equal(parseBayAd(second,march.replace('2:30 AM','3:30 AM PDT'),now).deadline,'2027-03-14T03:30:00-07:00')
})
test('Bay notice verification rotates bounded discovery and retires changed, unavailable or delisted evidence',async()=>{
 const list=[{url:dbeUrl,listedDate:'2027-01-13'}]
 const args={body:first,feed:dbe,records:list,now,tradeNotice}
 const [r]=await discoverBayAds({...args,read:async url=>{assert.equal(url,dbeUrl);return body}})
 assert.equal(r.bayAd,true)
 assert.equal(r.deadline,'2027-01-11T17:00:00-08:00')
 const previous=[r]
 for(const fn of [async()=>{throw Error('timeout')},async()=>body+' Postponed',async()=>body.replace(ask,'')]){
  const [held]=await discoverBayAds({...args,previous,read:fn})
  assert.equal(held.disputed,true)
  assert.equal(held.deadline,'')
 }
 const [updated]=await discoverBayAds({...args,previous,read:async()=>body.replace('5:00 p.m.','4:00 p.m.')})
 assert.equal(updated.deadline,'2027-01-11T16:00:00-08:00')
 assert.notEqual(updated.instructionVersion,r.instructionVersion)
 const gone=await discoverBayAds({...args,previous,body:'no longer listed',records:[],read:async()=>assert.fail()})
 assert.deepEqual(gone,[])
 const fetches=[]
 await discoverBayAds({...args,body:Array.from({length:15},(_,i)=>first.replace('99065',String(99065+i))).join(''),read:async url=>fetches.push(url)})
 assert.equal(fetches.length,8)
})
test('Bay ads deduplicate copies and respect existing verified invitations without moving the reviewed clock',()=>{
 const row={...parseBayAd(ad,body,now),invitation:true,bayAd:true}
 const copy={...row,url:sbeUrl}
 assert.equal(reconcileBayAds([row,copy],[],now).length,1)
 const [held]=reconcileBayAds([{...row},{...copy,deadline:'2027-01-12T11:00:00-08:00'}],[],now)
 assert.equal(held.disputed,true)
 assert.equal(held.deadline,'')
 const dedicated={...row,bayAd:false,url:'https://example.invalid/room'}
 assert.deepEqual(reconcileBayAds([copy,dedicated],[],now),[dedicated])
 assert.equal(reconcileBayAds([row,{...copy,agency:'Other Builder'}],[],now).length,2)
})
const [,name,source,,,proof]=bayEvidence[0]
const n='CNPA Public Notices Published in Napa Valley Register on December 17, 2026 Notice Inviting Subcontractor Bids ARNTZ BUILDERS, INC. Napa Valley Unified School District soliciting subcontractor bids for the Napa High School and Vintage High School Weight Rooms. Bids will be received up to, but no later than, 11:00AM, on January 13, 2027. All bids shall be submitted via email to bid@arntzbuilders.com. Bidders shall not contact the District or Design Team directly. Mechanical, Plumbing and Electrical subcontractors must submit their prequalification to the District prior to 11:00AM, on December 29, 2026. Questions submitted in writing to bid@arntzbuilders.com no later than 12:00 p.m. on Monday, January 4, 2027. Post Date: 12/17/2026'
const napa={city:'Napa',agency:'Arntz Builders, Inc.',url:'https://www.sbeinc.com/advertising/cms.cfm?fuseaction=classified.detail&classifiedID=67969&pageID=52',invitation:true,deadline:'2027-01-13T19:00:00.000Z'}
function checkNapa(body,when=now){
 const results=[{source:{name,ok:true},records:proof(body,{url:source,now:when})}]
 return reconcileBayAds([{...napa}],results,when)[0]
}
test('Arntz MEP qualification is already past. Its RFI and contractor bid are separate and a disagreement triggers review',()=>{
 const row=checkNapa(n)
 assert.equal(row.deadline,napa.deadline)
 assert.equal(row.questions,'2027-01-04T12:00:00-08:00')
 assert.match(row.eligibility,/December 29/)
 assert.match(row.rule,/only to Arntz/)
 assert.match(checkNapa(n,Date.parse('2027-01-05T05:03Z')).rule,/ended/)
 for(const changed of [n.replace('11:00AM','10:00AM'),n+' cancelled',n+' 2:00pm',n.replace('January 4','January 5')])assert.equal(checkNapa(changed).deadline,'')
 const [unavailable]=reconcileBayAds([{...napa}],[],now)
 assert.equal(unavailable.questions,undefined)
 assert.equal(unavailable.deadline,napa.deadline)
 assert.equal(proof(n,{url:source,now:Date.parse(napa.deadline)}).length,0)
})

test('An ambiguous DBE clock needs independent same-day evidence and never substitutes for an earlier price',()=>{
 const sameDay='Bid date: January 13, 2027, at 2:00 pm Quotes must be received no later than Noon on 01/13/2027'
 const updated=body.replace(ask,sameDay)
 assert.equal(parseBayAd(ad,updated,now).deadline,'2027-01-13T12:00:00-08:00')
 for(const wrong of [updated.replace('Noon','2 PM'),updated.replace('Noon','3:00 PM'),
  updated.replace('Bid date: January 13, 2027, at 2:00 pm ',''),updated.replace('14:00','13:00'),
  updated.replace('2:00 pm','2:00'),updated.replace('January 13','January 17'),
  updated.replace('Noon','Noon ET'),updated+' Additional bids due two hours before the opening.',
  body.replace(ask,'Owner '+ask),body.replace(ask,'Indicative '+ask)])assert.equal(parseBayAd(ad,wrong,now),undefined,wrong)
 assert.deepEqual(bayAdCandidates(first.replace('href','data-href'),dbe,now),[])
 assert.deepEqual(bayAdCandidates(listing.replace('href','data-href'),sbe,now),[])
})
test('Marketing pages cannot reassign an existing price to another project or continue after a publisher throttle',async()=>{
 const args={body:first,feed:dbe,records:[],now,tradeNotice}
 const [before]=await discoverBayAds({...args,read:async()=>body})
 const [after]=await discoverBayAds({...args,previous:[before],body:first.replace(job,'Another location'),read:async()=>body.replace(job,'Another location')})
 assert.equal(after.title,job)
 assert.equal(after.deadline,'')
 assert.equal(after.disputed,true)
 let reads=0
 await discoverBayAds({...args,body:Array.from({length:12},(_,i)=>first.replace('99065',String(99065+i))).join(''),read:async()=>{reads++;throw Error('HTTP 429')}})
 assert.equal(reads,2)
})
test('Novato walk stays unscheduled without a meridiem. Mill Valley directions require the reviewed FLINT notice.',()=>{
 const n={id:'adn1033334-sample',url:'https://www.capublicnotice.com/advert/-notices_1033334',city:'Novato',agency:'Ridgeview Builders, Inc.',invitation:true,questions:'2027-01-13T22:00:00.000Z',deadline:'2027-01-19T22:00:00.000Z'}
 const m={id:'bcflint-sample',corroborated:'https://www.capublicnotice.com/advert/-notices_1032553',city:'Mill Valley',invitation:true,walk:'2027-01-12T22:00:00.000Z',deadline:'2027-02-11T18:00:00.000Z'}
 const [novato,mill]=reconcileBayAds([{...n},{...m}],[],now)
 assert.match(novato.rule,/without AM or PM/)
 assert.equal(novato.walk,undefined)
 assert.match(mill.eligibility,/425 Sycamore/)
 for(const r of [{...n,stale:true},{...m,corroborated:''},{...m,disputed:true}]){
  const [row]=reconcileBayAds([r],[],now)
  assert.equal(row.eligibility,undefined)
  assert.equal(row.rule,undefined)
 }
 const [late,older]=reconcileBayAds([n,m],[],Date.parse('2027-01-14T03:00Z'))
 assert.equal(late.rule,undefined)
 assert.equal(older.eligibility,undefined)
})
