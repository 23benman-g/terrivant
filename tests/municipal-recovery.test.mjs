import test from 'node:test'
import assert from 'node:assert/strict'
import {municipalChecks,municipalQueue} from '../lib/municipal.mjs'
import {monitor,parseFeed,retryCities,timedOutCities} from '../lib/monitor.mjs'
import {combine,mergeCityRetry,cityRetryDue,visible} from '../lib/records.mjs'

const now=Date.parse('2027-01-01T17:37:00Z'),iso=t=>new Date(t).toISOString()
const name='City of Dublin · municipal bid postings'
const url='https://www.dublin.ca.gov/Bids.aspx'
const failed={name,url,ok:false,count:0,error:'Source timeout'}
const head='Bid Postings Open Bids '
const empty=head+'There are no open bid postings at this time.'
const listing=(due='1/26/2027 5:00 PM')=>head+'<table><tr><td><a href="Bids.aspx?bidID=17">Roofing</a></td><td>Open<br>'+due+'</td></tr></table>'
const parse=body=>parseFeed('civdublin',body,now)
const index=u=>/\/bids\.aspx$/i.test(u)
const denial=()=>new Response('',{status:403})
const busy=()=>new Response('',{status:503,headers:{'Retry-After':'600'}})

test('city validation never turns an ambiguous or broken listing into an empty success',()=>{
 assert.deepEqual(parse(empty),[])
 assert.throws(()=>parse(head+'No open bid postings could be loaded.'),/Source format/)
 assert.deepEqual(parse(listing().replace('Open<br>','Closed<br>')),[])
 assert.equal(parse(listing()+listing()).length,1)
 assert.throws(()=>parse(listing()+listing('1/27/2027 4:00 PM')),/Source format/)
 assert.equal(parse(listing('1/26/2027'))[0].listedDate,'2027-01-26')
 assert.equal(parse('<script>'+empty+'</script>'+listing())[0].deadline,'2027-01-26T17:00:00-08:00')
 for(const bad of [empty+listing(),listing('2/29/2027'),listing('3/14/2027 2:15 AM'),listing('1/26/2027 16:00 PM'),
  listing('1/26/2027 4:00 PM or 1/27/2027 3:00 PM'),listing().replace('Open<br>','Unknown<br>'),
  listing().replace('Bids.aspx','https://untrusted.example/Bids.aspx'),listing().replace('Bids.aspx','/redirect'),
  listing().replace('17','17&other=1'),head+'<div class="bidsHeader listHeader"><span>2 Bids</span></div>'+listing()
 ])assert.throws(()=>parse(bad),/Source format/)
})

test('server holds, partial content, bad HTML, oversized bodies and permanent failures get one attempt',async()=>{
 const calls=[]
 const {sources}=await monitor({now,request:async u=>{
  if(!index(u))return denial()
  calls.push(u)
  if(u.includes('orinda'))return busy()
  if(u.includes('concord'))return new Response(empty,{status:206})
  if(u.includes('danville'))return new Response('Maintenance')
  if(u.includes('dublin'))return new Response('',{status:404})
  if(u.includes('elcerrito'))return new Response('x'.repeat(2500001))
  throw new TypeError('fetch failed',{cause:Error('redirect blocked')})
 }})
 const cities=sources.filter(s=>s.name.endsWith('municipal bid postings'))
 assert.equal(calls.length,6)
 assert.deepEqual(cities.map(s=>s.error),['HTTP 503','HTTP 206','Source format changed or unavailable',
  'HTTP 404','Response too large','Source unavailable'])
 assert.equal(timedOutCities(cities).length,0)
})

test('only timed-out cities enter the separate recovery run, which has no further retry',async()=>{
 const calls=[]
 const {sources}=await monitor({now,request:async u=>{
  if(!index(u))return denial()
  calls.push(u)
  if(u.includes('orinda'))throw new DOMException('deadline','TimeoutError')
  if(u.includes('moraga'))throw new TypeError('fetch failed',{cause:{code:'UND_ERR_BODY_TIMEOUT'}})
  if(u.includes('danville'))return new Response('',{status:429})
  if(u.endsWith('/bids.aspx'))return new Response(empty)
  if(u.includes('dublin'))throw new TypeError('fetch failed',{cause:{code:'ECONNRESET'}})
  return new Response('',{status:502})
 }})
 assert.equal(calls.length,11)
 assert.equal(sources.filter(s=>s.ok&&s.name.endsWith('municipal bid postings')).length,3)
 const retry=[]
 const next=await retryCities(sources,{now,spacing:0,request:async u=>{retry.push(u);return new Response('',{status:503})}})
 assert.deepEqual(retry,['https://www.cityoforinda.gov/Bids.aspx','https://www.moraga.ca.us/Bids.aspx'])
 assert.ok(next.sources.every(s=>s.error==='HTTP 503'))
})

test('cancelling the scan stops queued reads and stale completions',async()=>{
 const ac=new AbortController(),calls=[]
 const read=async (u,signal)=>{
  calls.push(u)
  if(calls.length===3)ac.abort()
  if(signal.aborted)return empty
  return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}))
 }
 const check=municipalChecks({read,parse:()=>[],signal:ac.signal,schedule:municipalQueue(0)})
 const result=await Promise.all(Array.from({length:6},()=>check({name,url})))
 assert.equal(calls.length,3)
 assert.ok(result.every(r=>!r.source.ok&&r.source.error==='Source timeout'))
})

test('municipal indexes and issuer documents share the same limit through the last body chunk',async()=>{
 let pending=0,peak=0
 const calls=[]
 const {records}=await monitor({now,request:async (u,options)=>{
  if(!index(u)&&!u.endsWith('/Bids.aspx?bidID=17'))return denial()
  assert.equal(options.redirect,'error')
  if(index(u))assert.match(options.headers['User-Agent'],/^Terrivant\//)
  calls.push(u)
  peak=Math.max(peak,++pending)
  const body=index(u)?listing():'<meta property="og:url" content="'+u+'"><span class="BidDetailSpec">Roofing</span>'+
   ' Status: Open Closing Date/Time: 1/26/2027 5:00 PM <div class="relatedDocuments"><a href="/DocumentCenter/View/22">Addendum 1</a></div>'
  return new Response(new ReadableStream({start(controller){
   setTimeout(()=>{pending--;controller.enqueue(new TextEncoder().encode(body));controller.close()},10)
  }}))
 }})
 assert.equal(peak,3)
 assert.equal(pending,0)
 assert.equal(calls.length,12)
 assert.ok(calls.slice(0,6).every(index))
 const notices=records.filter(r=>r.source.endsWith('municipal bid postings'))
 assert.equal(notices.length,6)
 assert.ok(notices.every(r=>r.revisionCheck?.status==='checked'))
})

test('a failed city and failed recovery retain the original timestamps until a valid listing returns',async()=>{
 const before=combine({sources:[],records:[]},{sources:[{name,url,ok:true,count:1}],records:parse(listing())},iso(now-1800000))
 const down=combine(before,{sources:[failed],records:[]},iso(now))
 const t=now+300000
 assert.equal(cityRetryDue(down,t),true)
 const retry=async body=>mergeCityRetry(down,await retryCities(down.sources,{now:t,spacing:0,request:async()=>new Response(body)}),iso(t))
 const unavailable=await retry('Unavailable')
 assert.equal(unavailable.sources[0].lastSuccess,before.at)
 assert.equal(unavailable.sources[0].error,'Source format changed or unavailable')
 assert.equal(unavailable.records[0].checkedAt,before.at)
 assert.equal(unavailable.records[0].stale,true)
 assert.deepEqual(unavailable.history,[])
 assert.equal(visible(unavailable,false,t).records[0].deadline,'')
 assert.equal(cityRetryDue(unavailable,t+60000),false)
 const recovered=await retry(listing('1/27/2027 4:00 PM'))
 assert.equal(recovered.at,down.at)
 assert.equal(recovered.sources[0].lastSuccess,iso(t))
 assert.equal(recovered.records[0].checkedAt,iso(t))
 assert.equal(recovered.records[0].previousDeadline,before.records[0].deadline)
 assert.equal(recovered.records[0].deadline,'2027-01-27T16:00:00-08:00')
 assert.equal(visible(recovered,false,t).records[0].deadline,'timed')
 assert.equal(recovered.history.length,1)
 const closed=await retry(empty)
 assert.equal(closed.records.length,0)
 assert.equal(closed.history.length,1)
})

test('a healthy index cannot refresh a failed document check and issuer Retry-After is final',async()=>{
 const calls=[]
 const good=await retryCities([failed],{now,previous:[],request:async u=>new Response(index(u)?listing():
  '<meta property="og:url" content="'+u+'"><span class="BidDetailSpec">Roofing</span>'+
  ' Closing Date/Time: 1/26/2027 5:00 PM <div class="relatedDocuments"><a href="/DocumentCenter/View/22">Addendum 1</a></div>')})
 const next=await retryCities([failed],{now:now+300000,previous:good.records,request:async u=>{
  calls.push(u)
  return index(u)?new Response(listing()):busy()
 }})
 assert.deepEqual(calls,[url,url+'?bidID=17'])
 assert.equal(next.sources[0].ok,true)
 const check=next.records[0].revisionCheck
 assert.equal(check.status,'failed')
 assert.equal(check.at,iso(now))
 assert.deepEqual(check.labels,['Addendum 1'])
})
