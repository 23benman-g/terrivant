import {test} from 'node:test'
import assert from 'node:assert/strict'
import {agenda,performance,activeRows} from '../public/agenda.js'
import {parseFeed,capitalTeam,listingCheck,districtNotice,housingTeam} from '../lib/monitor.mjs'
import {validPursuits} from '../lib/discovery.mjs'
import {classify} from '../public/rank.js'
import {boardTeams} from '../lib/channel.mjs'
import {documentedPrices} from '../lib/base-bids.mjs'
const now=Date.parse('2026-12-21T05:12:00Z')
test('district deadlines have eligibility and never become subcontractor quotes',()=>{
 const row={id:'idxala-test',title:'RFP HUSD-Erate Cabling Group 1',city:'Hayward',listedDate:'2027-01-25'}
 const item=districtNotice(row,now)
 assert.ok(item.walk&&item.deadline&&item.questions&&item.documents.length)
 const r=classify({signal:true,stage:item.stage,bids:[],boards:[item],firms:[],changes:[]},now)
 assert.equal(r.status,'restricted')
 assert.equal(r.events.length,2)
 assert.equal(r.quotes.length,0)
 for(const other of [{city:'Other'},{listedDate:'2027-01-26'},{id:'else'}])assert.ok(!districtNotice({...row,...other},now).deadline)
 assert.ok(!districtNotice(row,now+8*86400000).deadline)
})
test('the city team parser matches the title, excludes footer addresses and rejects unrelated documents',()=>{
 const row={title:'Sample Park',url:'https://berkeleyca.gov/test'}
 const body='<h1>Sample Park</h1><h2>WHAT&#039;S HAPPENING</h2><a href="https://example.org/other.pdf">Other</a><a href="/plans.pdf">Plans</a><h3 class="title">Project Team</h3><h4 class="title">Sample Person</h4><em>Engineer</em><a href="mailto:test@example.org">Email</a><h2>Footer</h2><a href="mailto:other@example.org">Footer</a>'
 const d=capitalTeam(body,row)
 assert.equal(d.people.length,1);assert.equal(d.people[0].email,'test@example.org');assert.equal(d.documents.length,1)
 assert.throws(()=>capitalTeam(body,{...row,title:'Other'}))
})
test('date-only checks never invent a time and flag conflicting listings',()=>{
 const row={title:'Cabling',listedDate:'2027-01-15',city:'Oakland'}
 const d=listingCheck('Cabling Key Project Details Status Bidding Bid Date January 16, 2027 Location Oakland, CA Project Type School Documents Addendum',row)
 assert.equal(d.disputed,true);assert.ok(d.addenda);assert.equal(d.deadline,undefined)
 assert.throws(()=>listingCheck('Access denied',row))
})
test('a developer attribution supplies a role, never a bid',()=>{
 const d=housingTeam('Oakland <article class="tease-term tease-term-architect sample">Architecture Co</article>',{city:'Oakland'})
 assert.deepEqual(d.team,[{name:'Architecture Co',role:'Architect'}])
 assert.throws(()=>housingTeam('Access denied',{city:'Oakland'}))
})
test('Alten outlook includes only local districts and treats year-only notices as forecasts',()=>{
 const html='<table><tr><td>DATE</td><td>OWNER</td></tr><tr><td>2027</td><td>2:00 PM</td><td>Sample GMP Bid to Subcontractors This Design-Build Project has been awarded to Alten Construction.</td><td>$10M</td><td>Fremont Unified School District</td></tr></table>'
 const [r]=parseFeed('alten',html,now)
 assert.equal(r.stage,'Trade forecast');assert.equal(r.deadline,'')
 assert.equal(parseFeed('alten',html.replace('Fremont','Other'),now).length,0)
})
test('bid history needs an exact firm, historical role, project, and source',()=>{
 const row={name:'Berkeley Clean Energy Campus',city:'Berkeley',trades:[],suggested:['Tile'],clues:[],firms:[]}
 const f={name:'KZ Tile Company',role:'Bidder',historic:true,source:'https://drive.google.com/file/d/1DSUVfKDaF2gju_YPH2cSw6oOLpDQhwRc/view?usp=sharing'}
 row.firms=[f,{...f,name:'Other'},{...f,source:'https://example.org'},{...f,historic:false}]
 documentedPrices(row)
 assert.equal(f.amount,56930);assert.equal(row.firms.filter(t=>t.amount).length,1);assert.deepEqual(row.trades,['Tile'])
})
test('quote outreach is not a time and does not replace another contractor’s invitation',()=>{
 const m={id:'bcbuhler-757d846143ada7c21cb3',url:'https://example.org/notice',invitation:true,agency:'Buhler Commercial',city:'Orinda',title:'Miramonte High School Pool Repair Project',deadline:'2027-01-05T16:00:00.000Z',checkedAt:new Date(now).toISOString()}
 const {firms}=boardTeams([m],[],{})
 const item=classify({signal:true,boards:[m],bids:[],changes:[],firms},now)
 assert.equal(item.requests.length,2);assert.equal(item.quotes.length,1)
})
test('agenda uses Pacific dates, separates reminders from quotes and skips past or disputed times',()=>{
 const r={events:[{date:'2026-12-21T06:30:00Z',label:'Quote'},{date:'2025-03-12'}],follow:'2026-12-19'}
 const list=agenda([r,{...r,follow:'',dateWarning:'conflict'},{...r,follow:'',terminal:true}],now)
 assert.equal(list.length,2);assert.equal(list[1].day,'2026-12-20');assert.equal(list[0].label,'Follow-up overdue')
})
test('won value excludes estimates, submitted and lost bids from booked work',()=>{
 assert.deepEqual(performance([{stage:'Submitted',won:1},{stage:'Won',won:100},{stage:'Lost',won:100}]),{won:1,lost:1,value:100,priced:1,pending:1,rate:50})
 assert.equal(performance([]).rate,null)
})
test('follow-up, amount and note validation guard private tracker fields',()=>{
 const item={stage:'Won',qty:0,low:0,high:0,unit:'lot',memo:'Bid A',follow:'2027-01-01',won:550}
 assert.ok(validPursuits({45:item}))
 for(const x of [{memo:'a'.repeat(601)},{follow:'2027-02-29'},{won:-1},{won:1e15}])assert.ok(!validPursuits({45:{...item,...x}}))
})
test('duplicate board notices collapse while retaining user-tracked rows',()=>{
 const a={signal:true,name:'Work',city:'Oakland',source:'https://example.org'}
 assert.equal(activeRows([a,a,{...a,source:'https://example.org/b'}]).length,2)
 assert.equal(activeRows([a,{...a,saved:true}]).length,2)
})
test('city alternate needs an authenticated origin, recognizable page and permits no rate-limit retry',async()=>{
 const {monitor}=await import('../lib/monitor.mjs')
 const calls=[]
 const r=await monitor({now,request:async (url,options)=>{
  if(url.includes('/Bids.aspx')&&url.includes('orinda'))throw Error('Temporary failure')
  if(url.endsWith('/bids.aspx')){
   calls.push(url)
   assert.equal(options.redirect,'error')
   return new Response('Bid Postings · Open Bids · There are no open bid postings at this time.')
  }
  return new Response('Unavailable',{status:429})
 }})
 assert.deepEqual(calls,['https://www.cityoforinda.gov/bids.aspx'])
 assert.equal(r.sources.filter(s=>s.ok).length,1)
 assert.equal(r.records.length,0)
})
test('county and capital indexes retain the first page and follow pagination while municipal boards fail',async()=>{
 const {monitor}=await import('../lib/monitor.mjs')
 const row=(...cells)=>'<tr>'+cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>'
 const r=await monitor({now,request:async url=>{
  if(url.includes('/bycounty/alameda')){
   const n=url.endsWith('?page=2')?2:1
   return new Response('Construction projects filtered by county'+row('<a href="/ca/projects/preview/test'+n+'">Library '+n+'</a>','Oakland','Alameda','01/20/2028','')+(n===1?'<a rel="next" href="?page=2">Next</a>':''))
  }
  if(url.includes('/our-work/capital-projects')){
   const n=url.endsWith('?page=1')?1:0
   return new Response('<th id="view-field-phase-table-column">Status</th>'+row('<a href="/park'+n+'">Park improvements '+n+'</a>','Park','Design')+'<a href="?page=1" title="'+(n?'Current page':'Go to last page')+'">1</a>')
  }
  return new Response('Unavailable',{status:503})
 }})
 assert.deepEqual(r.sources.filter(s=>s.ok).map(s=>s.count),[2,2])
 assert.equal(r.records.length,4)
})
import {mergeRequests} from '../lib/monitor.mjs'
import {reviewedTeam} from '../lib/channel.mjs'
test('contractor clocks stay separate from prime time, are unique by invitation and expire independently',()=>{
 const id='baycities-b92be129b5734054f64d'
 const parent={id,stage:'Prime bid date',url:'https://example.org/prime',checkedAt:new Date(now).toISOString(),deadline:'2027-01-05T14:00:00-08:00'}
 const q={id:'bcbay-test',joinTo:id,deadline:'2027-01-05T20:00:00.000Z',agency:'Trade desk',url:'https://example.org/1'}
 const second={...q,agency:'Another desk',url:'https://example.org/2',deadline:'2027-01-05T18:00:00.000Z'}
 mergeRequests([parent],[q,q,second])
 const firms=boardTeams([parent],[],{}).firms
 const row={signal:true,boards:[parent],bids:[],changes:[],firms}
 const r=classify(row,now)
 assert.deepEqual(r.events.map(e=>e.date),[second.deadline,q.deadline,parent.deadline])
 assert.deepEqual(r.requests.map(f=>f.name),['Another desk','Trade desk'])
 assert.equal(classify({...row,boards:[{...parent,stale:true}]},now).quotes.length,0)
 assert.equal(classify({...row,boards:[{...parent,deadline:'2027-01-06T22:00:00Z'}]},now).quotes.length,0)
 assert.equal(classify({...row,firms:firms.map(f=>({...f,asOf:'2027-01-05'}))},Date.parse('2027-01-05T19:00Z')).quotes.length,1)
})
test('the correct contractor and project identifiers are required, even with the same title',()=>{
 const entry={_id:'6b1093ebab8e8425ec77091a',name:'CDOT 04-2Y3014 Hwy 123 Berkeley & Albany',number:'260250',location:{state:'CA',country:'US',city:'Berkeley'},datePublished:'2026-12-01T18:00Z',dateBidsDue:'2027-01-13T20:00Z'}
 const get=p=>parseFeed('bcbay','BC.publicPage = '+JSON.stringify({company:{_id:'5430e7be5cdc2e0300dd8cb7'},projects:[{...entry,...p}]}),now)
 assert.equal(get({}).length,1)
 for(const fields of [{number:'1'},{name:'Cancelled'},{_id:'aaaaaaaaaaaaaaaaaaaaaaaa'},{dateBidsDue:'2026-12-01T19:00Z'}])assert.equal(get(fields).length,0)
})
test('trade ad requires the explicit quote instruction, identity and an active request',()=>{
 const ad='A&B Construction requests Subcontractor Quotes DUBLIN / PLEASANTON ACCESS IMPROVEMENTS Bid/Contract # 57RR-112 Awarding Agency BART Bid Date 01/05/2027 at 14:00 Project Details Robert Rosas bids@a-bconstruction.net Submit prior to 10:00 AM on the Bid Date.'
 assert.equal(parseFeed('abrail',ad,now)[0].deadline,'2027-01-05T10:00:00-08:00')
 assert.throws(()=>parseFeed('abwater',ad,now))
 for(const text of [ad+' Cancelled',ad.replace('prior to','by'),ad.replace('14:00','12:00')])assert.equal(parseFeed('abrail',text,now).length,0)
})
test('DVBE time requires the right project, does not replace an earlier bid and ends on time',()=>{
 const text='Giant Construction, Inc. is seeking certified and qualified DVBE subcontractors for Miramonte High School Pool Repair Project - Phase 2 at 750 Moraga Way, Orinda BID DUE DATE: 01-05-2027 at 09:30 AM (510)972-8750'
 const q=parseFeed('dvbe',text,now)[0]
 assert.equal(q.deadline,'2027-01-05T09:30:00-08:00')
 assert.ok(q.joinTo)
 assert.equal(parseFeed('dvbe',text+' Withdrawn',now).length,0)
 assert.equal(parseFeed('dvbe',text,Date.parse('2027-01-05T16:05:00Z'))[0].invitation,true)
 assert.equal(parseFeed('dvbe',text,Date.parse(q.deadline)).length,0)
})
test('project contacts require full matching identity and honor communication restrictions',()=>{
 const row={id:1,city:'Oakland',name:'Park',address:'1 Main St',source:'https://example.org',ref:'21'}
 const data={1:{key:Object.values(row).slice(1),people:[{name:'One',role:'Designer',source:row.source,phone:'555-555-5555'}]}}
 assert.equal(reviewedTeam(row,[],data).length,1)
 for(const v of ['ref','city','name','address','source'])assert.equal(reviewedTeam({...row,[v]:'changed'},[],data).length,0)
 assert.equal(reviewedTeam(row,[{restrictedContact:true}],data).length,0)
 assert.equal(reviewedTeam({...row,stage:'Closed'},[],data).length,0)
})
