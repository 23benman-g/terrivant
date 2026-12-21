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
