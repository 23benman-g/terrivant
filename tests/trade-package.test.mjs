import test from 'node:test'
import assert from 'node:assert/strict'
import {parseFeed} from '../lib/monitor.mjs'
import {classify,rank} from '../public/rank.js'
import {visible,combine} from '../lib/records.mjs'
import {build} from '../lib/discovery.mjs'
const now=Date.parse('2026-12-20T21:00Z')
const fixture=(header='Jan 22, 2027 at 02:00pm')=>`<h1>African American Wellness Hub (AAWH), Bid Package #004 - Interior and Exterior Finishes, Oakland, CA</h1><dl><dt>Owner Reference</dt><dd>226032</dd><dt>Bid Date</dt><dd>${header}</dd><dt>Owner</dt><dd>County of Alameda</dd></dl><div class="rich-description">Public Bidding for Bid Package #004 for Interior and Exterior Finishes will OPEN on Tuesday, December 22nd, 2026 at 10:00 AM and will close on Friday, January 22nd, 2027 at 12:00 PM through BuildingConnected. Please contact Hazel Baez (masked) or Kyle Aldridge (masked).</div>`
const watch=(r,ms=now)=>({at:new Date(ms).toISOString(),sources:[{name:r.source,ok:true}],records:[{...r,checkedAt:new Date(ms).toISOString()}]})
const snap={base:[],matches:{},enrichment:[],evidence:[]},feed={rows:[],checks:[]}
test('package date conflict is retained without deadline and exact cutoff is never fabricated',()=>{
 const [r]=parseFeed('finishpack',fixture(),now)
 assert.equal(r.stage,'Trade package');assert.equal(r.deadline,'');assert.equal(r.package.conflict,true)
 assert.equal(r.package.opens,'2026-12-22T10:00:00-08:00')
 assert.equal(r.package.contacts.length,2)
 const [row]=build(snap,feed,watch(r),true,now).rows
 assert.ok(row.trades.includes('Interior & exterior finishes'))
 assert.ok(row.suggested.includes('Tile'));assert.ok(!row.trades.includes('Tile'))
 assert.equal(row.firms[0].role,'Awarded design-build contractor')
 assert.equal(row.contacts.length,2)
 const result=classify(row,now)
 assert.equal(result.status,'scheduled');assert.deepEqual(result.events,[])
 assert.ok(result.dateWarning)
 assert.equal(rank(result,{trade:'Tile',exact:true},now).match,false)
 assert.equal(rank(result,{trade:'Tile',exact:false},now).match,true)
 assert.equal(classify(row,Date.parse('2026-12-23T18:00Z')).status,'package')
 assert.equal(classify({...row,boards:[{...r,stale:true}]},now).status,'stale')
 assert.equal(classify(row,Date.parse('2027-01-23T09:00Z')).status,'closed')
 assert.equal(build(snap,feed,watch(r),false,now).rows.length,0)
 const free=visible(watch(r),false,now)
 assert.doesNotMatch(JSON.stringify(free.records),/Hazel|Kyle|Wellness Hub|2027-01-22|BuildingConnected/)
 assert.equal(visible(watch(r),true,now).records.length,1)
 assert.equal(visible(watch(r),true,Date.parse('2027-01-23T09:00Z')).records.length,0)
})
test('matching time becomes a listed package cutoff, tracked when an addendum changes a field',()=>{
 const [agree]=parseFeed('finishpack',fixture('Jan 22, 2027 at 12:00pm'),now)
 const [conflict]=parseFeed('finishpack',fixture(),now)
 assert.equal(agree.deadline,'2027-01-22T12:00:00-08:00')
 assert.equal(agree.id,conflict.id)
 const [row]=build(snap,feed,watch(agree),true,now).rows
 assert.equal(classify(row,now).events[0].label,'Package closing · verify addenda')
 const combined=combine(watch(conflict),watch(agree),new Date(now+1000).toISOString())
 assert.ok(combined.history[0].fields.includes('package'))
 assert.equal(parseFeed('finishpack',fixture()+'This posting has been archived',now).length,0)
 assert.throws(()=>parseFeed('finishpack','<h1>Wrong project</h1>',now))
})
