import test from 'node:test'
import assert from 'node:assert/strict'
import {applyReview} from '../lib/field-review.mjs'
import {classify} from '../public/rank.js'
import {contactType} from '../public/insights.js'
import {inquiry,needsTime} from '../public/quote-inquiry.js'
const now=Date.parse('2026-12-21T21:30Z'),source='https://example.org/notice',due='2027-01-20T21:00Z'
const base={id:10,city:'Oakland',name:'Town & Hall',source,contacts:[],trades:[],suggested:[],clues:[],boards:[],firms:[],changes:[],bids:[]}
const request={role:'Soliciting quotes',name:'Example & Co',source,email:'bid+office@example.org',asOf:'2026-12-21',primeDeadline:due}
const bid={kind:'open',due,source,ref:'EX-200',checked:'2026-12-21'}
const work=(f={},b={},changes={})=>classify({...base,firms:[{...request,...f}],bids:[{...bid,...b}],...changes},now)
test('a pricing inquiry uses the chosen trade and bid reference without turning the prime date into a quote deadline',()=>{
 const r=work(),d=inquiry(r,r.requests[0],'Electrical')
 assert.equal(r.quotes.length,0)
 assert.ok(d.mailto.startsWith('mailto:bid+office@example.org?subject='))
 assert.match(d.subject,/Electrical.*Town & Hall.*EX-200/)
 assert.match(d.body,/latest plans/)
 assert.equal(new URL(d.mailto).searchParams.get('body'),d.body)
 assert.doesNotMatch(d.body,/2027/)
})
test('only a current untimed request can produce a draft, including a mixed set of requests',()=>{
 const timed={...request,quoteDeadline:'2027-01-19T21:00Z',name:'Second contractor'}
 const r=work({},{},{firms:[request,timed]})
 assert.equal(r.quotes.length,1)
 assert.ok(needsTime(r,request))
 assert.ok(!needsTime(r,timed))
 assert.ok(!needsTime(r,{...request}))
 for(const x of [work({historic:true}),work({asOf:'2026-11-11'}),work({},{restrictedContact:true}),work({},{kind:'closed'}),{...r,terminal:true},{...r,dateWarning:'recheck'}]){
  assert.ok(!x.requests.some(f=>inquiry(x,f)))
 }
})
test('a source with no safe mailbox offers text only and cannot set mail headers',()=>{
 for(const email of ['', 'bid@example.org?bcc=x@example.org','a@example.org,b@example.org','contact%0acc@example.org']){
  const r=work({email})
  const d=inquiry(r,r.requests[0],'Heating\nBcc: test')
  assert.ok(d.body);assert.equal(d.mailto,'')
  assert.doesNotMatch(d.subject,/[\r\n]/)
 }
})
test('new firms attach once with office provenance, only for the original, unrestricted project',()=>{
 const entry={name:base.name,city:base.city,source,clues:[],people:[],firms:[{name:'Builder',source,role:'Builder'},{name:'Unsupported',source,role:'Soliciting quotes'}]}
 const review={rows:{10:entry},teams:{Builder:[{person:'Test Person',source:source+'/staff',role:'Director of construction',phone:'510-555-0100',fieldReview:true,referral:true}]}}
 const r=structuredClone(base)
 applyReview(r,review);applyReview(r,review)
 assert.equal(r.contacts.length,1);assert.equal(r.firms.length,1)
 assert.equal(r.contacts[0].nameSource,source+'/staff')
 assert.equal(contactType(r.contacts[0]),'Company lead')
 for(const alt of [{bids:[{restrictedContact:true}]},{source:source+'2'},{city:'Albany'},{signal:true,boards:[{stale:true}]},{signal:true,boards:[{disputed:true}]}]){
  const q=structuredClone({...base,...alt})
  applyReview(q,review);assert.deepEqual(q.contacts,[]);assert.deepEqual(q.firms,[])
 }
})
test('staff evidence cannot turn a prior bidder, historic office or unrelated applicant into a project lead',()=>{
 const review={teams:{Developer:[{person:'Test Person',source,role:'Purchasing manager',email:'test@example.org',referral:true}]}}
 for(const [role,historic,count] of [['Bidder',false,0],['Developer · regional office',true,0],['Applicant · regional office',false,1],['Plan holder',false,0],['General contractor · estimating',false,1]]){
  const r=structuredClone({...base,firms:[{name:'Developer',role,source,historic}]})
  applyReview(r,review)
  assert.equal(r.contacts.length,count)
  if(count)assert.equal(contactType(r.contacts[0]),'Company lead')
 }
})
test('a reviewed notice must match the current board date and identity before contacts or scope appear',()=>{
 const entry={name:base.name,city:base.city,source,listing:'2027-01-15',clues:[{term:'Fixtures',trade:'Plumbing',source}],people:[{person:'Pat Example',email:'pt@example.org',source,role:'Project manager'}]}
 const review={rows:{10:entry}}
 const m={id:10,url:source,listedDate:entry.listing}
 for(const update of [{stale:true},{disposition:'awarded'},{disputed:true},{listedDate:'2027-01-18'},{url:source+'2'},{id:100},{}]){
  const r=structuredClone({...base,signal:true,boards:[{...m,...update}]})
  applyReview(r,review)
  const n=Object.keys(update).length?0:1
  assert.equal(r.contacts.length,n);assert.equal(r.trades.length,n)
 }
})
import {rank} from '../public/rank.js'
import {agenda,calendar} from '../public/exports.js'
import {urgentEvents} from '../lib/priority.mjs'
function proposal(override={},terms={}){
 const priceProposal={name:'Example lab',source:source+'/rfp',instructions:source+'/rules',quoteDeadline:'2026-12-23T01:00:00Z',eligibility:'Mandatory conference has passed.',note:'Send separate technical and price proposals.',...terms}
 const listing='2026-12-22',entry={city:base.city,name:base.name,source,listing,clues:[],people:[],priceProposal}
 const board={id:10,url:source,listedDate:listing,checkedAt:new Date(now).toISOString(),...override}
 const r=structuredClone({...base,signal:true,boards:[board]})
 const review={checked:'2026-12-21',rows:{10:entry}}
 applyReview(r,review);applyReview(r,review)
 return r
}
test('a priced subcontract has one clock and carries its attendance warning into priority alerts and calendar exports',()=>{
 const r=proposal(),c=rank(classify(r,now),{},now)
 assert.equal(c.status,'restricted')
 assert.equal(c.quotes.length,1);assert.equal(c.events.length,1)
 assert.match(c.nextStep,/Mandatory conference/)
 assert.match(c.quotes[0].label,/mandatory visit/)
 assert.ok(!needsTime(c,c.requests[0]))
 const ics=calendar(agenda([c],now),now).replace(/\r\n /g,'')
 assert.match(ics,/Mandatory conference has passed/)
 assert.match(ics,/DTSTART:20261223T010000Z/)
 assert.equal(urgentEvents([r],{since:now-1000},new Set(),now)[0].summary,c.nextStep)
 assert.equal(classify(r,Date.parse(c.quotes[0].date)).quotes.length,0)
})
test('a date-only board cannot create or retain a cutoff after a schedule, eligibility or evidence failure',()=>{
 for(const m of [{stale:true},{addenda:'New amendment'},{disputed:true},{disposition:'Cancelled'},{detail:{failed:true}},{listedDate:'2026-12-23'},{deadline:due},{url:source+'/other'}]){
  const r=proposal(m)
  const item=classify(r,now)
  assert.equal(item.quotes.length,0)
  assert.equal(urgentEvents([r],{since:now-1000},new Set(),now).length,0)
  assert.ok(!agenda([item],now).some(x=>x.label.includes('Subcontract')))
 }
 for(const f of [{eligibility:''},{instructions:''},{source:'unverified'},{quoteDeadline:'2026-12-22T10:00:00'},{quoteDeadline:'2026-12-22T02:00Z'}]){
  assert.equal(classify(proposal({},f),now).quotes.length,0)
 }
 const far=proposal({},{quoteDeadline:'2027-01-12T00:00Z'})
 assert.equal(classify(far,now).quotes.length,0)
 const r=proposal()
 r.firms[0].asOf='2026-12-14'
 assert.equal(classify(r,now).quotes.length,0)
})
