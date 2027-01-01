import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseFeed,mergeRequests} from '../lib/monitor.mjs'
import {boardTeams} from '../lib/channel.mjs'
import {classify,tradePricing,pricingWeek} from '../public/rank.js'
import {contactType,leader} from '../public/insights.js'
import {pricingSheet} from '../public/exports.js'
import {inquiry} from '../public/quote-inquiry.js'
import {contactCoverage} from '../lib/discovery.mjs'

const now=Date.parse('2026-12-21T22:30:00Z')
const checkedAt=new Date(now-60_000).toISOString()
function job(board,bids=[]){
 const m={...board,checkedAt}
 const {firms,people}=boardTeams([m],[],{sources:[]})
 return {id:m.id,name:m.title,city:m.city,stage:m.stage,source:m.url,boards:[m],contacts:people,
  firms,bids,changes:[],trades:[],suggested:[],clues:[]}
}
const row=(...cells)=>'<tr>'+cells.map(s=>'<td>'+s+'</td>').join('')+'</tr>'
const abide='Bids must be received no later than one-half hour prior to the closing time of the bid. bids@abidebuilders.com<table>'+
 row('Bid Due Date &amp; Time','Project Name','Owner')+row('1/12/27 @ 2PM','Roof replacement','City of Alameda')+
 row('1/19/27 @ 10AM','Berkeley Road','City of Stockton')+'</table>'
const diede='submit your quotes at least one hour prior to the bid deadline estimating@diedeconstruction.com<table>'+
 row('Bid Date','Bid Time','Project Name','Client','Location','Addenda','Access')+
 row('Jul 7, 2027 (PT)','2:00 PM','Fire station','Local district','Concord','0','Access')+'</table>'
test('the current contractor table and its explicit pricing instruction determine the cutoff in Pacific time',()=>{
 for(const [key,html,deadline,minutes] of [['abide',abide,'2027-01-12T21:30:00.000Z',30],['diede',diede,'2027-07-07T20:00:00.000Z',60]]){
  const entries=parseFeed(key,html,now)
  assert.equal(entries.length,1)
  const r=job(entries[0])
  assert.equal(r.firms[0].leadMinutes,minutes)
  assert.equal(classify(r,now).quotes[0].date,deadline)
  assert.equal(pricingSheet([r],now).count,1)
  assert.equal(classify(r,now+86400000).quotes.length,0)
  r.firms[0].primeDeadline=deadline
  assert.equal(classify(r,now).quotes.length,0)
  assert.equal(parseFeed(key,html,Date.parse(deadline)).length,0)
 }
})
test('avoid ambiguous dates, duplicate schedules, missing rules and out-of-area owners',()=>{
 assert.throws(()=>parseFeed('abide',abide.replace('one-half','one'),now))
 for(const s of [abide.replace('2PM','TBD'),abide.replace('City of Alameda','Alameda Road'),abide.replace('</table>',row('1/13/27 @ 2PM','Roof replacement','City of Alameda')+'</table>')]){
  assert.equal(parseFeed('abide',s,now).length,0)
 }
 assert.equal(parseFeed('diede',diede.replace('(PT)','(ET)'),now).length,0)
})
const intro='Brookside Cottages Emergency Sleeping Shelters 135-2505 Wickman Development 847H Brookside Drive, Richmond Jonathan Wickman '
const article=(id,title)=>'Sub Bid Requests<table>'+row('12/21/2026','CA','<a href="cms.cfm?fuseaction=classified.detail&classifiedID='+id+'&pageID=52">'+title+'</a>')+'</table>'
const ad=article('67980','Wickman Development 135-2505 Brookside Cottages Emergency Sleeping Shelters')
const pricing=intro+'will be accepting subcontractor bids Project Labor Agreement 415-239-4500 Bids Due: January 13, 2026 – 2:00 PM estimating@wickmandev.com email your bid proposal at least 4 hours before the deadline'
function brookside(terms=pricing,overrides={}){
 const m={id:'ccc-ad169c40d6ccd0bc7f8d',title:'Brookside Cottages 135-2505',city:'Richmond',
  url:'https://www.cccplanroom.com/projects/2381/details/brookside-cottages-emergency-sleeping-shelters-project-no-135-2505',
  walkSheet:'https://www.cccplanroom.com/preview/document/2381/26224',deadline:'2027-01-13T14:00:00-08:00',...overrides}
 mergeRequests([m],[...parseFeed('wickterm',terms,now),...parseFeed('sbeindex',ad,now)])
 return job(m,[{kind:'restricted',ref:'135-2505',source:m.url,checked:'2026-12-21',due:m.deadline}])
}
test('an inconsistent year has no scheduled price, even with confirmed site attendance',()=>{
 const r=classify(brookside(),now)
 assert.equal(r.requests.length,1)
 assert.equal(r.quotes.length,0)
 assert.match(inquiry(r,r.requests[0]).body,/different year/)
 const q=pricingSheet([r],now,'ask')
 assert.equal(q.count,1)
 assert.match(q.content,/26224/)
 assert.match(q.content,/"Confirm cutoff","",""/)
 assert.equal(pricingSheet([r],now).count,0)
 assert.equal(classify(brookside(pricing,{walkSheet:''}),now).requests.length,0)
 assert.equal(classify(brookside(pricing.replace('4 hours','6 hours')),now).requests.length,0)
})
test('four-hour rule requires matching publications, source, sign-in and a live parent schedule',()=>{
 const corrected=pricing.replace('2026','2027')
 const r=brookside(corrected)
 assert.equal(classify(r,now).quotes[0].date,'2027-01-13T10:00:00-08:00')
 for(const change of [x=>x.bids[0].ref='other',x=>x.bids[0].restrictedContact=true,x=>x.boards[0].addenda=1,
   x=>x.boards[0].checkedAt='2026-12-19',x=>x.boards[0].disputed=true,x=>x.firms[0].walkSheet='',
   x=>x.firms[0].instructions='https://example.org',x=>x.firms[0].checkYear=true,x=>x.boards[0].tradeRequests=[]]){
  const copy=structuredClone(r)
  change(copy)
  assert.equal(classify(copy,now).requests.length,0)
 }
})
test('trade-only view also excludes restricted proposals after downloads reclassify the project',()=>{
 const m={id:'example',city:'Berkeley',title:'Project',url:'https://example.org',listedDate:'2027-01-12',
  tradeRequests:[{name:'Lab',source:'https://example.org/doc',quoteDeadline:'2027-01-12T20:00:00Z',priceProposal:true}]}
 const r=classify(job(m),now)
 assert.equal(pricingSheet([r],now).count,1)
 const kept=tradePricing(r)
 assert.equal(kept.quotes.length,0)
 assert.equal(kept.events.length,0)
 assert.equal(pricingSheet([kept],now).count,0)
 assert.equal(r.quotes.length,1)
})
test('filings, similar names and attendance alone never establish a project lead',()=>{
 const c={source:'https://example.org',person:'Sam Doe',role:'Project manager',phone:'555-0100',projectNamed:true}
 const known={...c,filingContact:true},match={...known,nameMatch:true},walk={...c,walkAttendee:true}
 assert.deepEqual([known,match,walk].map(contactType),['Filing contact','Name match only','Site walk attendee'])
 assert.ok(![known,match,walk].some(leader))
 assert.equal(contactCoverage([{contacts:[match,{...c,reportContact:true}]}]).reportOnly,1)
})

test('Brentwood estimator and site visit require the contractor list and project page to agree',()=>{
 const title='Brentwood WWTP Expansion Phase II- Biosolids Drying and Pyrolysis'
 const url='https://www.overaa.com/subcontractor-bids/brentwood-wwtp-expansion-phase-ii-biosolids-drying-and-pyrolysis/'
 const clock='02/02/2027 3:00 pm',est='Danny Holdren 510 234-0926 dannyh@overaa.com'
 const list='<table class="subcontractor-bid-list">'+row('<a href="'+url+'">'+title+'</a>',est,'','Brentwood, CA',clock,'')+'</table>Please submit your bids to: bids@overaa.com'
 const detail=title+' Owner City of Brentwood Bid Time '+clock+' Description 2251 Elkins Way '+est+' Tuesday, January 5, 2027 at 2:00 p.m. conference is not mandatory'
 const get=s=>{
  const jobs=parseFeed('overaa',list,now)
  mergeRequests(jobs,parseFeed('overaaww',s,now))
  return classify(job(jobs[0]),now)
 }
 const r=get(detail)
 assert.equal(r.quotes.length,0)
 assert.equal(r.requests[0].person,'Danny Holdren')
 assert.equal(pricingSheet([r],now,'ask').count,1)
 assert.equal(r.events[0].date,'2027-01-05T14:00:00-08:00')
 assert.equal(get(detail.replace('3:00','4:00')).requests.length,0)
 assert.equal(get(detail.replace(est,'')).requests.length,0)
})

test('limited view count includes only verified trade requests and shares no project data',async()=>{
 const {marketQuoteCount}=await import('../lib/discovery.mjs')
 const m=job(parseFeed('abide',abide,now)[0])
 const restricted=job({id:'sample',city:'Berkeley',title:'Building',url:'https://example.org',listedDate:'2027-01-12',
  tradeRequests:[{name:'Issuer',source:'https://example.org/doc',quoteDeadline:'2027-01-12T20:00:00Z',priceProposal:true}]})
 const sample=[m,restricted,brookside()]
 assert.equal(marketQuoteCount(sample,now),1)
 assert.equal(marketQuoteCount(sample,now+86400000),0)
})

test('Rados matches both SBE records and EBMUD, and never borrows a deadline from the publisher or owner',()=>{
 const index=article('67947','Steve P. Rados, Inc. - EBMUD - Circle Regulator Replacement (Spec No. 2182)')
 const detail='Steve P. Rados requesting quotations for Circle Regulator Replacement (Spec No. 2182) Bid Date: January 13, 2027 @ 2:00 P.M. Email: bid@rados.com Lucy Gonzalez (714) 835-4612 price quotes be provided at a reasonable time prior to the bid deadline'
 const source='https://construction-bids.ebmud.com/CurrentorFutureBid.aspx?BidMode=Current'
 function run(html=index,due='2027-01-13T14:00:00-08:00'){
  const m={id:'eb-93989d0f14e7ec638a3c',ref:'2182',city:'East Bay',title:'Meters',url:source,deadline:''}
  mergeRequests([m],[...parseFeed('sbeindex',html,now),...parseFeed('rados2182',detail,now)])
  return classify(job(m,[{kind:'open',checked:'2026-12-21',due,source,ref:'2182'}]),now)
 }
 const r=run()
 assert.equal(r.quotes.length,0)
 assert.equal(pricingSheet([r],now,'ask').count,1)
 assert.equal(r.requests[0].person,'Lucy Gonzalez')
 assert.equal(run(index.replace('67947','67948')).requests.length,0)
 assert.equal(run(index.replace('12/21/2026','12/28/2026')).requests.length,0)
 assert.equal(run(index,'2027-01-13T13:00:00-08:00').requests.length,0)
 assert.throws(()=>parseFeed('sbeindex','unavailable',now))
})

test('the seven day quote view includes the boundary and excludes stale, later and restricted times',()=>{
 const dates=[-1,0,1,7*86400000,7*86400000+1,20].map(t=>new Date(now+t).toISOString())
 const firms=dates.map((quoteDeadline,i)=>({quoteDeadline,source:'https://example.org/'+i,priorAttendance:i===5}))
 const quotes=firms.map(f=>({date:f.quoteDeadline,url:f.source,quote:true}))
 const r={requests:firms,firms,quotes,events:[...quotes,{label:'Site visit',date:dates[2]}]}
 const kept=pricingWeek(r,now)
 assert.deepEqual(kept.quotes,quotes.slice(2,4))
 assert.deepEqual(kept.requests,firms.slice(2,4))
 assert.deepEqual(kept.firms,kept.requests)
 assert.equal(kept.events.length,3)
 assert.equal(kept.events.at(-1).label,'Site visit')
 assert.equal(r.requests.length,6)
})
test('price exports identify contractor lead time and do not confuse it with the opening',()=>{
 const entry=parseFeed('abide',abide,now)[0]
 const r=job({...entry,ownerSource:'https://example.org/forms',ownerRevision:'Letter 1'})
 const result=pricingSheet([r],now)
 assert.match(result.content,/Calculated · 30 min before contractor listing/)
 assert.match(result.content,/example.org\/forms/)
 assert.match(result.content,/Letter 1/)
 assert.match(result.content,/1:30 PM/)
 assert.equal(pricingSheet([pricingWeek(classify(r,now),now)],now).count,0)
})
