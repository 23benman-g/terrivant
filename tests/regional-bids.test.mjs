import test from 'node:test'
import assert from 'node:assert/strict'
import {marketSummary,marketQuoteCount,build} from '../lib/discovery.mjs'
import {parseFeed,assemble} from '../lib/monitor.mjs'
import {estimateModel,heldDate} from '../public/estimate-model.js'
import {findCity,marketOf} from '../public/markets.js'
import {extraScope,quotedConflict} from '../lib/regional-bids.mjs'
import {classify} from '../public/rank.js'
const now=Date.parse('2027-01-01T09:00:00Z')
const due='2027-01-12T22:00:00.000Z'
const p={_id:'1'.repeat(24),name:'Renovation',location:{city:'San José',state:'CA',country:'US'},datePublished:'2026-12-15T00:00:00Z',dateBidsDue:due,description:'We request subcontractor quotes for plumbing. Bids due 1/12/27 at 2 PM.'}
function parse(props={}){
 return parseFeed('bcflint','BC.publicPage = '+JSON.stringify({company:{name:'FLINT',_id:'56bcde5ca86f880a003ab19d'},projects:[{...p,...props}]})+';',now)
}
function files(input){
 const at=new Date(now).toISOString()
 return build({base:[],enrichment:{},matches:{},evidence:[],primes:[]},{rows:[],checks:[]},{records:input.map(m=>({...m,checkedAt:at})),at,sources:[],history:[]},true,now).rows
}
test('regional invitations require scope evidence, time zone, location, and a consistent written cutoff',()=>{
 assert.equal(parse({description:'Calendar only'}).length,0)
 assert.equal(parse({location:{...p.location,state:'TX'}}).length,0)
 assert.equal(parse({dateBidsDue:'2027-01-12'}).length,0)
 assert.equal(parse({dateBidsDue:'2027-02-29T21:00:00.000Z'}).length,0)
 assert.equal(parse({name:'Budget pricing'}).length,0)
 assert.equal(parse({description:'Subcontractor bids due 1/12/27 at 1 PM.'})[0].disputed,true)
 assert.equal(parse()[0].city,'San Jose')
 assert.equal(findCity('San José').region,'south')
 assert.equal(quotedConflict('Proposals due on 1/12/27 at 2 PM',Date.parse(due)),false)
 assert.equal(extraScope('No fireproofing. No structural concrete.').length,0)
})
test('a changed cutoff replaces the old invitation in place and cannot outlive its source',()=>{
 const old=parse()[0],moved=parse({description:'Request for subcontractor bids.',dateBidsDue:'2027-01-13T20:00:00Z'})[0]
 assert.equal(old.id,moved.id)
 assert.notEqual(old.deadline,moved.deadline)
 const pack=files([old])
 const row=classify(pack[0],now)
 assert.equal(marketOf(row),'south')
 assert.equal(row.quotes.length,1)
 assert.match(estimateModel(row,'Plumbing',now).receipts[0][0],/Contractor plan room/)
 assert.equal(marketQuoteCount(pack,now+86400001),0)
 assert.equal(marketQuoteCount(pack,Date.parse(due)),0)
 assert.equal(marketQuoteCount(files([{...old,stale:true}]),now),0)
 assert.equal(marketQuoteCount(files([{...old,disputed:true}]),now),0)
 const bad=files(parse({description:'Subcontractor bids due 1/19/27.'}))[0]
 assert.equal(heldDate(classify(bad,now),now),true)
})
test('aggregate counts contain no invitation details and use only eligible future trade prices',()=>{
 const rows=files(parse())
 const result=marketSummary(rows,now)
 assert.equal(result.total.cutoffs,marketQuoteCount(rows,now))
 assert.equal(result.total.portal,1)
 assert.equal(result.regions.south.cutoffs,1)
 assert.equal(result.regions.east.cutoffs,0)
 assert.equal(result.total.week,0)
 assert.doesNotMatch(JSON.stringify(result),/FLINT|2027-|Renovation|https?/)
})
test('the same invitation from two channels is counted once and a conflict holds both',()=>{
 const job={...parse()[0],city:'Mill Valley',title:'Mill Valley Middle School - Phase 2'}
 const mirror={...job,id:'adn1032553-'+'a'.repeat(20)}
 const merge=m=>assemble([{source:{ok:true},records:[{...job},m]}]).records
 assert.equal(merge(mirror).length,1)
 assert.equal(marketQuoteCount(files(merge(mirror)),now),1)
 const held=merge({...mirror,deadline:'2027-01-12T23:00:00.000Z'})
 assert.equal(held[0].disputed,true)
 assert.equal(marketQuoteCount(files(held),now),0)
})
test('unreviewed or changed binary bid ads cannot produce a verified deadline',()=>{
 assert.deepEqual(parseFeed('adcore13685',Buffer.from('%PDF-1.4 altered'),now),[])
 assert.throws(()=>parseFeed('adcore13685',Buffer.from('login page'),now))
})
import {regionalListing} from '../lib/area-boards.mjs'
import {scheduleEvidence} from '../lib/schedule-evidence.mjs'
import {invitationReview} from '../lib/revision-check.mjs'
import {revisionDelta} from '../lib/project-updates.mjs'
import {estimateScope} from '../public/estimate-scope.js'
test('index coverage never turns a date without a time into a quote',()=>{
 const html='<h1>Construction projects filtered by county</h1><table><tr><td><a href="/ca/projects/preview/library-sj">Library Renovation (Sub-Bids Only)</a></td><td>San Jose</td><td>Santa Clara</td><td>01/23/2027</td><td>Building</td></tr></table>'
 const [m]=parseFeed('regsantaclara',html,now)
 assert.equal(m.listedDate,'2027-01-23')
 assert.equal(m.market,'south')
 assert.equal(m.deadline,'')
 assert.equal(classify(files([m])[0],now).events.length,0)
 assert.equal(marketQuoteCount(files([m]),now),0)
 assert.equal(parseFeed('regsantaclara',html.replace('Santa Clara','Yolo'),now).length,0)
 assert.equal(regionalListing('CUPCCAA 2027','Davis','Yolo','School'),undefined)
 assert.equal(regionalListing('Napa High School and Vintage High School Weight Rooms (Sub-Bids Only)','Napa','Napa','School'),undefined)
})
test('a public invitation mentions numbered changes without claiming complete plan access',()=>{
 const check=s=>invitationReview('https://example.com/job',s,now)
 const initial=check('Acknowledge all addenda.')
 assert.deepEqual(initial.labels,[])
 assert.equal(initial.status,'partial')
 const next=check('ADDENDUM #1 issued. Addendum No. 1 attached.')
 assert.deepEqual(next.labels,['Addendum 1'])
 assert.deepEqual(revisionDelta(initial,next).fields,['addenda'])
 assert.equal(revisionDelta(next,check('Please read addendum 1.')),undefined)
})
test('schedules lose reviewed scope on changed time, recipient or city',()=>{
 const args=['abide','Liberty Ranch HS Concession Building Site Work','Galt','2027-01-12T13:00:00-08:00']
 const info=scheduleEvidence(...args)
 assert.ok(info?.scopeClues.some(c=>c.trade==='Electrical'&&c.source===info.url))
 for(const i of [0,1,2,3]){
  const edited=[...args];edited[i]+='x'
  assert.equal(scheduleEvidence(...edited),undefined)
 }
})
test('a required prior walk moves the price out of verified trade-only exports',()=>{
 const m={...parse()[0],requiresWalk:true,walk:'2027-01-02T17:00:00Z'}
 const rows=files([m])
 assert.equal(marketQuoteCount(rows,now),1)
 const later=Date.parse(m.walk)+60000
 rows[0].boards[0].checkedAt=new Date(later).toISOString()
 rows[0].boards[0].revisionCheck.at=new Date(later).toISOString()
 assert.equal(marketQuoteCount(rows,later),0)
 assert.equal(classify(rows[0],later).quotes.length,1)
})
test('specialty packages keep their own estimating guidance',()=>{
 for(const trade of ['Fireproofing','Athletic equipment','Scaffolding','Site furnishings']){
  const info=estimateScope({trades:[trade]},trade)
  assert.equal(info.trade,trade)
  assert.equal(info.items.length,3)
 }
})
import {quoteBriefs} from '../lib/quote-briefs.mjs'
import {reconcileOwners} from '../lib/issuer-crosscheck.mjs'
test('the public airport example uses fixed copy and disappears when the notice fails or closes',()=>{
 const source='SFO · Turner trade package advertisements'
 const at=new Date(now).toISOString()
 const row={source,checkedAt:at,deadline:due,url:'https://procurement.opengov.com/portal/sfoconstruction/projects/333193',
  city:'San Francisco',ref:'10071.76 - TP 114',agency:'Turner Construction Company',invitation:true,
  quoteBasis:'notice',scopeClues:[{trade:'Roofing'}],email:'no@example.com',summary:'PRIVATE'}
 const make=(m={},ok=true)=>quoteBriefs({at,sources:[{name:source,ok}],records:[{...row,...m}]},now)
 const brief=make()[0]
 assert.equal(brief.market,'peninsula')
 assert.doesNotMatch(JSON.stringify(brief),/PRIVATE|@/)
 for(const m of [{stale:true},{disputed:true},{addenda:'changed'},{deadline:at},{ref:'114 B'},{quoteBasis:''}])assert.equal(make(m).length,0)
 assert.equal(make({},false).length,0)
})
test('pricing coverage uses sourced scope only and partitions by market',()=>{
 const rows=files(parse())
 rows[0].suggested.push('Fencing')
 const summary=marketSummary(rows,now)
 assert.equal(summary.total.byTrade.Plumbing.count,1)
 assert.equal(summary.regions.south.byTrade.Plumbing.count,1)
 assert.equal(summary.total.byTrade.Fencing,undefined)
 assert.equal(summary.total.cutoffs,Object.values(summary.regions).reduce((n,r)=>n+r.cutoffs,0))
})
test('an owner revision or inaccessible second source holds both prices',()=>{
 const source={ok:true,name:'Stockton · WT24050 revisions'}
 const reference={ref:'WT24050',joinTo:'issuer',ok:true,documents:[],url:'https://www.stocktonca.gov/bid_detail_T22_R1209.php'}
 const build=()=>[12,13].map(h=>({city:'Stockton',ref:'WT24050',deadline:'2027-01-21T'+h+':00:00-08:00',invitation:true,pricingRule:{minutes:30}}))
 for(const input of [{source,records:[{...reference,ok:false}]},{source:{...source,ok:false},records:[reference]}]){
  const rows=build()
  reconcileOwners(rows,[input],now)
  assert.ok(rows.every(m=>m.disputed))
 }
 const rows=build()
 reconcileOwners(rows,[{source,records:[reference]}],now)
 assert.ok(rows.every(m=>m.ownerOpening==='2027-01-21T14:00:00-08:00'&&!m.disputed))
 assert.notEqual(rows[0].deadline,rows[1].deadline)
})
test('all newspaper links use direct canonical URLs',async()=>{
 const {primeFeeds}=await import('../lib/prime-feeds.mjs')
 const {adFeeds}=await import('../lib/trade-ads.mjs')
 const refs=[...primeFeeds,...adFeeds].map(row=>new URL(row[2])).filter(url=>url.hostname==='www.capublicnotice.com')
 assert.ok(refs.length>=7)
 for(const url of refs)assert.match(url.pathname,/^\/advert\/-notices_\d+$/)
})
