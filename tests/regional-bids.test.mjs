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
