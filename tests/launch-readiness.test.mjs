import test from 'node:test'
import assert from 'node:assert/strict'
import {availability} from '../lib/availability.mjs'
import {parseFeed} from '../lib/monitor.mjs'
import {loginContext} from '../lib/accounts.mjs'
import {selectTrial,trialRows} from '../lib/trial.mjs'
import {specialtyEvidence} from '../lib/specialties.mjs'
import {cityMatch} from '../public/rank.js'
const now=Date.parse('2026-12-30T16:30:00Z')
const user={email:'primary@example.invalid',id:'1'}
const owner={id:'owner',owner:true}
const other={email:'other@example.invalid',id:'2'}
function launchStore(){
 let state={},busy=0
 const read=async()=>structuredClone(state)
 const write=async(key,value,version)=>{
  assert.equal(key,'professional/requests')
  if(busy>0){busy--;return false}
  if(state.revision!==version)return false
  state={value,revision:(version||0)+1}
  return true
 }
 const reply=(code,data)=>({code,data})
 return {fail:n=>busy=n,call:(user,body,overrides={})=>availability({user,get:!body,body,read,write,
  send:reply,err:reply,now,auth:()=>true,open:false,...overrides})}
}
test('verified contractors can join or withdraw their own request only. Owner list is separate',async()=>{
 const {call}=launchStore()
 for(const u of [null,{passkey:true},{}])assert.equal((await call(u)).code,403)
 assert.equal((await call(user,{enabled:true},{auth:()=>false})).code,403)
 assert.equal((await call(user,{enabled:'yes'})).code,422)
 assert.equal((await call(user,{enabled:true},{open:true})).code,409)
 assert.deepEqual((await call(user,{enabled:true,email:other.email})).data,{requested:true})
 assert.deepEqual((await call(other)).data,{requested:false})
 await call(user,{enabled:true},{now:now+1})
 await call(other,{enabled:true})
 assert.deepEqual((await call(owner)).data.requests,[{email:user.email,at:now},{email:other.email,at:now}])
 assert.equal((await call(other,{remove:user.email,at:now})).code,422)
 assert.equal((await call(owner,{remove:user.email,at:now-10})).code,409)
 assert.equal((await call(owner,{remove:user.email,at:now})).code,200)
 assert.deepEqual((await call(user)).data,{requested:false})
 assert.deepEqual((await call(other,{enabled:false},{open:true})).data,{requested:false})
 assert.deepEqual((await call(owner)).data.requests,[])
})
test('simultaneous opt-ins are retained, and a failed write cannot report success',async()=>{
 const {call,fail}=launchStore()
 const results=await Promise.all([user,other].map(u=>call(u,{enabled:true})))
 assert.deepEqual(results.map(x=>x.code),[200,200])
 assert.equal((await call(owner)).data.requests.length,2)
 fail(3)
 assert.equal((await call(user,{enabled:false})).code,409)
 assert.deepEqual((await call(user)).data,{requested:true})
})
test('sign-in context excludes unrecognized routes, identity fields and invalid labels',()=>{
 assert.deepEqual(loginContext({trade:' Water & utilities ',city:'Oakland',id:'x',owner:true,returnTo:'team'}),
  {trade:'Water & utilities',city:'Oakland',returnTo:'team'})
 assert.deepEqual(loginContext({trade:'<wrong>',city:[],returnTo:'https://example.invalid',code:'a'}),{})
})
const head='Bid Postings Open Bids'
const panel=(id,date,status='Open')=>'<div class="listItemsRow bid"><div class="bidTitle"><a href="/bids.aspx?bidID='+id+'">Public works '+id+
 '</a><span>See notice from 6/9/2026 7:00 AM</span></div><div class="bidStatus"><div><span>Status:</span><br><span>Closes:</span></div>'+
 '<div><span>'+status+'</span><br><span>'+date+'</span></div></div></div>'
test('current city boards support responsive postings, Pacific closing times and closed items',()=>{
 const actual=parseFeed('civdublin',head+panel(388,'2/1/2027 12:00 PM')+panel(389,'3/1/2027 1:45 PM','Closed')+panel(390,'12/1/2026 2:30 PM'),now)
 assert.equal(actual.length,1)
 assert.equal(actual[0].url,'https://www.dublin.ca.gov/bids.aspx?bidID=388')
 assert.equal(actual[0].deadline,'2027-02-01T12:00:00-08:00')
 const next=parseFeed('civdanville',head+panel(143,'1/26/2027 5:00 PM')+panel(144,'6/1/2027 3:00 PM'),now)
 assert.deepEqual(next.map(r=>r.deadline),['2027-01-26T17:00:00-08:00','2027-06-01T15:00:00-07:00'])
})
test('a broken city posting cannot masquerade as a successful empty check',()=>{
 for(const body of [panel(14,'Unknown'),panel(14,'1/26/2027').replace('Closes:', 'Opens:'),
  panel(14,'1/26/2027').replace('/bids.aspx','https://example.invalid/bids.aspx')]){
  assert.throws(()=>parseFeed('civdanville',head+body,now),/Source format/)
 }
})
const source='https://example.invalid/scope'
const item=(id,changes={})=>({id,name:'Sample '+id,city:'Oakland / Berkeley',ref:String(id),stage:'Planned',source,
 trades:[],suggested:[],bids:[],boards:[],contacts:[],changes:[],firms:[],...changes})
test('new trials select current, distinct files even with no filters or expired examples',()=>{
 const rows=[item(589,{city:'Berkeley',ref:'27-11815-C',bids:[{kind:'open',source,due:'2026-12-29T22:00Z'}]}),
  item(100,{bids:[{kind:'open',source,checked:'2026-10-09',due:'2027-01-19T22:00Z'}]}),
  item(101,{stage:'Closed'}),item(102,{signal:true}),item(103,{bids:[{kind:'award',source}]}),
  ...Array.from({length:12},(_,i)=>item(i)),item(11)]
 const picks=selectTrial(rows,'','',now)
 assert.equal(picks.length,10)
 assert.equal(new Set(picks.map(x=>x[0])).size,10)
 assert(picks.every(([id])=>id<12))
 assert.equal(trialRows(rows.filter(r=>r.id!==11),picks).length,9)
})
test('the exact combined city, either individual city and suggested trade all work',()=>{
 const rows=[item(1,{suggested:['Tile']}),item(2,{city:'Livermore',trades:['Tile']})]
 for(const city of ['Oakland','Berkeley','Oakland / Berkeley']){
  assert(cityMatch(rows[0],city))
  assert.equal(selectTrial(rows,'Tile',city,now)[0][0],1)
 }
 assert.deepEqual(selectTrial(rows,'Tile','Albany',now),[])
 assert.deepEqual(selectTrial(rows,'Striping','',now),[])
 assert.equal(cityMatch({},'Albany'),false)
})
test('Striping requires reviewed, affirmative scope and retains a source link',()=>{
 const record=(scope,audit={day:'2026-12-29'})=>specialtyEvidence({scope,source,audit})
 for(const text of ['thermoplastic pavement markings','lane striping','parking lot re-striping']){
  assert(record(text).trades.includes('Striping'))
  assert.equal(record(text).clues.find(x=>x.trade==='Striping').source,source)
 }
 for(const text of ['no striping','without pavement markings','excludes restriping','landscaping'])assert(!record(text).trades.includes('Striping'))
 assert(!record('pavement striping',{}).trades.includes('Striping'))
 assert(!record('striping',{day:'2026-12-29',flag:'recheck'}).trades.includes('Striping'))
})

import {retryCities} from '../lib/monitor.mjs'
import {mergeCityRetry,cityRetryDue} from '../lib/records.mjs'
const timeout=name=>({name,ok:false,error:'Source timeout',lastSuccess:null})
const before={at:new Date(now).toISOString(),sources:[timeout('City of Dublin · municipal bid postings'),
 {...timeout('Orinda · municipal bid postings'),error:'HTTP 429'},timeout('Unrelated site'),timeout('Danville · municipal bid postings')],
 records:[{id:'r',source:'Unrelated site',title:'Unchanged',checkedAt:new Date(now-600000).toISOString(),stale:true},
 {id:'d',source:'Danville · municipal bid postings',title:'Old',stale:true}]}
test('a delayed municipal scan only retries timeouts, skips denied hosts and preserves earlier timestamps',async()=>{
 const t=now+5*60000,at=new Date(t).toISOString()
 assert.equal(cityRetryDue(before,now+60000),false)
 assert.equal(cityRetryDue(before,t),true)
 assert.equal(cityRetryDue(before,now+20*60000),false)
 const calls=[]
 const next=await retryCities(before.sources,{now:t,spacing:0,request:async url=>{
  calls.push(url)
  return url.includes('dublin')?new Response(head+panel(388,'2/1/2027 12:00 PM')):new Response('',{status:403})
 }})
 assert.equal(calls.length,2)
 assert.ok(calls.every(u=>/dublin|danville/.test(u)))
 const updated=mergeCityRetry(before,next,at)
 assert.deepEqual(updated.sources.slice(1,3),before.sources.slice(1,3))
 assert.equal(updated.at,before.at)
 assert.equal(updated.sources[0].lastSuccess,at)
 assert.equal(updated.sources[3].error,'HTTP 403')
 assert.equal(updated.records.find(x=>x.id==='d').stale,true)
 assert.equal(updated.records.find(x=>x.city==='Dublin').checkedAt,at)
 assert.deepEqual(updated.records[0],before.records[0])
 assert.equal(cityRetryDue(updated,t+1000),false)
})
