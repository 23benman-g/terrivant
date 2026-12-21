import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build,layers,validPursuits} from '../lib/discovery.mjs'
import {classify} from '../public/rank.js'
import {parseFeed,assemble} from '../lib/monitor.mjs'
import {combine,visible} from '../lib/records.mjs'
import {desk,pursuits} from '../lib/desk.mjs'
const now=Date.parse('2026-12-20T21:00:00Z'),at=new Date(now).toISOString()
const company={_id:'5430e7cf5cdc2e0300dd9ceb'}
const job={name:'Casework and drywall',_id:'a'.repeat(24),location:{city:'Berkeley',state:'CA',country:'US'},datePublished:'2026-12-18T10:00:00Z',dateBidsDue:'2027-01-05T22:00:00Z'}
const room=(projects,firm=company)=>parseFeed('bcrodan','BC.publicPage = '+JSON.stringify({company:firm,projects})+';\n',now)
const base={name:'Sample',city:'Berkeley',address:'123 Example',ref:'xyz',type:'Housing',source:'https://example.test',stage:'In review'}
const empty={base:[],enrichment:{},matches:{},evidence:[],primes:[]}
const feed={rows:[],checks:[]}
function watch(records){
 return visible(combine({records:[],sources:[]},{sources:[{ok:true,name:records[0]?.source}],records},at),true,now)
}
test('contractor invitations require a matching company and East Bay job with an unexpired zoned date',()=>{
 const jobs=room([job,{...job,name:'Withdrawn'},{...job,location:{city:'Alameda',state:'TX',country:'US'}},{...job,location:{city:'San Francisco',state:'CA',country:'US'}},{...job,dateBidsDue:'2026-05-01T11:00:00Z'},{...job,dateBidsDue:'2026-12-21'}])
 assert.equal(jobs.length,1)
 assert.throws(()=>room([job],{_id:'another company'}))
 assert.throws(()=>parseFeed('bcrodan','<html>unavailable</html>',now))
 const record=build(empty,feed,watch(jobs),true,now).rows[0]
 assert.equal(classify(record,now).quotes.length,1)
 assert.equal(classify(record,Date.parse(job.dateBidsDue)).quotes.length,0)
 assert.equal(classify({...record,boards:record.boards.map(m=>({...m,stale:true}))},now).events.length,0)
 assert.ok(record.trades.includes('Drywall'))
 assert.equal(build(empty,feed,watch(jobs),false,now).rows.length,0)
})
test('published invitations merge once without replacing the prime date or bypassing eligibility',()=>{
 const records=room([job])
 const firm={role:'Soliciting quotes',name:'Builder',projectId:0,source:records[0].url}
 const snap={...empty,base:[base],evidence:[firm],enrichment:[{...base,trades:[],suggested:[],procurement:[{kind:'restricted',due:'2027-01-06T22:00:00Z',source:base.source,checked:'2026-12-20'}]}]}
 const rows=build(snap,feed,watch(records),true,now).rows
 assert.equal(rows.length,1)
 const item=classify(rows[0],now)
 assert.equal(item.status,'restricted')
 assert.equal(item.events.length,2)
 assert.equal(item.quotes.length,1)
 assert.equal(Date.parse(item.events[0].date),Date.parse(job.dateBidsDue))
 assert.equal(classify({...item,bids:[{...item.bids[0],kind:'cancelled'}]},now).quotes.length,0)
 assert.equal(classify({...item,boards:[{...item.boards[0],disputed:true}]},now).events.length,0)
 firm.scheduleOnly=job.dateBidsDue
 assert.equal(classify(build(snap,feed,watch(records),true,now).rows[0],now).quotes.length,0)
})
test('county date-only opportunities lack calendar times and cancelled work is removed',()=>{
 const html=title=>'Construction projects filtered by county<tr><td><a href="/ca/projects/preview/a">'+title+'</a></td><td>Oakland</td><td>Alameda</td><td>1/6/2027</td><td>School</td></tr>'
 const records=parseFeed('idxala',html('Tile work (Sub-bids only)'),now)
 assert.equal(records[0].stage,'Sub-bids only')
 assert.equal(records[0].listedDate,'2027-01-06')
 assert.equal(classify(build(empty,feed,watch(records),true,now).rows[0],now).events.length,0)
 assert.equal(parseFeed('idxala',html('Cancelled'),now).length,0)
})
test('holder list includes only published business details and is attached to its matching project',()=>{
 const row=name=>'<tr><td>Today</td><td class="company"><strong>'+name+'</strong> Private address</td><td><strong>Alex Lee</strong><div>Tel: (510) 555-0111</div></td></tr>'
 const m=parseFeed('ph2382','Plan Holders'+row('Builders Exchange')+row('Example Electric')+row('Example Electric'),now)[0]
 assert.equal(m.holders.length,1)
 assert.doesNotMatch(JSON.stringify(m),/Private address/)
 const url=m.url.replace('/plan-holders/','/details/')
 const next=assemble([{source:{ok:true},records:[m,{id:'bd2382-1',url},{id:'bd2381-2',url:'https://example.test'}]}])
 assert.equal(next.records.length,2)
 assert.equal(next.records[0].holders[0].phone,'510-555-0111')
 assert.equal(next.records[1].holders,undefined)
})
test('map counts exclude inferred trades when the visitor requests published scope only',()=>{
 const snap={...empty,base:[base],enrichment:[{...base,trades:[],suggested:['Tile']}]}
 assert.equal(layers(snap,feed,now,'Tile').cities[0].trade,1)
 assert.equal(layers(snap,feed,now,'Tile',true).cities[0].trade,0)
 assert.equal(JSON.stringify(layers(snap,feed,now,'Tile')).includes(base.address),false)
})
const price={stage:'Bidding',qty:300,low:7.25,high:12,unit:'sq ft'}
test('private estimating validates stages, limits and complete rate ranges',()=>{
 assert.ok(validPursuits({'56':price}))
 for(const bad of [{qty:-5},{stage:'Trial'},{high:1},{qty:0},{unit:'USD'},{low:NaN},{note:'extra'}])assert.ok(!validPursuits({'56':{...price,...bad}}))
 assert.ok(!validPursuits({'constructor':price}))
})
function harness(){
 const store=new Map(),res=(code,body)=>({code,body})
 async function request(body,opts={}){
  return desk({action:'pursuit',post:true,user:{id:'a'},body,read:async k=>({value:structuredClone(store.get(k))}),write:async(k,v)=>{store.set(k,v);return true},defaultProfile:()=>({eastBay:{pipe:{},saved:[1]}}),send:res,err:res,available:async id=>id==='56'?{id:56,name:'Example'}:null,auth:()=>true,...opts})
 }
 return {store,request}
}
test('tracker synchronizes the member pipeline and rejects stale access without touching saved projects',async()=>{
 const {request,store}=harness()
 const data={id:'56',item:price,revision:0}
 assert.equal((await request(data,{auth:()=>false})).code,403)
 assert.equal((await request({...data,id:'77'})).code,422)
 assert.equal((await request(data)).code,200)
 const val=store.get('workspace/a')
 assert.deepEqual(val.profile.eastBay.saved,[1])
 assert.equal(val.profile.eastBay.pipe[56],2)
 assert.deepEqual(pursuits(val)[56],price)
 assert.equal((await request(data)).code,409)
 assert.equal((await request({...data,item:null,revision:1})).code,200)
 assert.equal(pursuits(store.get('workspace/a'))[56],undefined)
})
test('one review request per field, owner-only queue and resolution, no personal notes',async()=>{
 const {request,store}=harness()
 const body={id:'56',field:'Contact',note:'not for sharing'},opts={action:'requests'}
 assert.equal((await request(body,opts)).code,200)
 assert.equal((await request(body,opts)).code,200)
 assert.equal(store.get('review/requests-v1').length,1)
 assert.equal(JSON.stringify(store.get('review/requests-v1')).includes('not for sharing'),false)
 assert.equal((await request(body,{...opts,post:false})).code,403)
 assert.equal((await request({...body,resolve:true},opts)).code,403)
 assert.equal((await request({...body,resolve:true},{...opts,user:{id:'b',owner:true}})).code,200)
 assert.equal(store.get('review/requests-v1').length,0)
})
test('regional preview distinguishes possible scopes from confirmed terms without exposing client records',async()=>{
 const {tradeCoverage}=await import('../lib/discovery.mjs')
 const totals=tradeCoverage([{name:'Private',address:'Not public',contacts:['private'],trades:['Tile'],suggested:['Tile','HVAC']},{trades:[],suggested:['Tile']}])
 assert.deepEqual(totals,{Tile:{published:1,possible:1},HVAC:{published:0,possible:1}})
})
