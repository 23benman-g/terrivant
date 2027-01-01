import test from 'node:test'
import assert from 'node:assert/strict'
import {catalogWatch,watchIdentity} from '../lib/catalog-watch.mjs'

const now=Date.parse('2027-01-01T04:00Z'),poll=1800000
const notice='https://berkeleyca.gov/doing-business/working-city/bid-proposal-opportunities/ramp-project'
const city='https://www.dublin.ca.gov/bids.aspx?bidID='
const make=(id=1,source=notice)=>({id,name:'Ramp repairs',city:'Berkeley',ref:'A1',source,boards:[],
 bids:[{source,ref:'A1',kind:'open',due:'2027-01-14T22:00:00Z'}]})
const doc=n=>'<a href="/sites/default/files/ramps_Addendum%20'+n+'.pdf">Addendum No. '+n+'</a>'
const page='<h1>Bid documents</h1><p>Due date: Tuesday, January 5, 2027 - 2:00 pm</p>'
const html=body=>new Response(body,{headers:{'content-type':'text/html; charset=utf-8'}})
const check=(body,previous={},when=now)=>catalogWatch({rows:[make()],previous,now:when,request:async()=>html(body)})

test('catalog check fingerprints issued documents and posted notice dates, never a trade clock',async()=>{
 const other='<script>Due Date: 1/6/2027 '+doc(9)+'</script><s>Bid date: 1/3/2027</s>'+
  '<div>Pre-bid date: 1/1/2027</div><a href="https://elsewhere.test/file.pdf">Addendum 4</a>'+
  '<p>Addendum 5 scheduled for later.</p><a href="/sites/default/files/details.pdf">Per Addendum No. 6</a>'
 const first=await check(page+other+doc(1)+doc(2))
 const c=first[1]
 assert.equal(c.status,'checked')
 assert.equal(c.identity,watchIdentity(make()))
 assert.deepEqual(c.dateHints,['January 5, 2027 - 2:00 pm'])
 assert.deepEqual(c.labels,['Addendum 1','Addendum 2'])
 assert.equal(c.documents.length,2)
 assert.ok(!('quoteDeadline' in c)&&!('deadline' in c))
 const same=await check(page+doc(2)+doc(1)+doc(1)+'Visitors 19',first,now+poll)
 assert.equal(same[1].signature,c.signature)
 for(const body of [page+doc(2),page.replace('2:00','3:00')+doc(1)+doc(2),
  page+doc(1).replace('ramps','revised')+doc(2)]){
  const next=await check(body,first,now+poll)
  assert.notEqual(next[1].signature,c.signature)
 }
})

test('failures keep the last verified evidence without renewing it or transferring it to a replacement project',async()=>{
 const good=await check(page+doc(1))
 for(const request of [async()=>{throw Error()},async()=>new Response('denied',{status:403}),
  async()=>html('<h1>Bid documents</h1>'+doc(1)),async()=>html('<title>Sign in</title>'+page),
  async()=>html('<link rel="canonical" href="https://other.test/">'+page),async()=>html('a'.repeat(1250001)),
  async()=>new Response('x',{headers:{'content-type':'application/pdf'}})]){
  const next=await catalogWatch({request,previous:good,rows:[make()],now:now+poll})
  assert.equal(next[1].status,'failed')
  assert.equal(next[1].signature,good[1].signature)
  assert.equal(next[1].at,good[1].at)
  assert.notEqual(next[1].attemptedAt,next[1].at)
  assert.deepEqual(next[1].documents,good[1].documents)
 }
 const replacement={...make(),ref:'A2'}
 const newer=await catalogWatch({request:async()=>html('denied'),previous:good,rows:[replacement],now:now+poll})
 assert.notEqual(newer[1].identity,good[1].identity)
 assert.deepEqual(newer[1].documents,[])
})

test('bypass duplicate, partner, board-monitored, terminal and non-allowlisted sources',async()=>{
 const list=['https://agency.invalid/notice',notice+'.pdf',notice+'?session=123',notice+'/../../project',
  notice.replace('berkeleyca.gov','berkeleyca.gov.other.org'),city+'7&redirect=other',city+'01',city+'5#other',
  'https://account@www.dublin.ca.gov/Bids.aspx?bidID=12','http://www.dublin.ca.gov/Bids.aspx?bidID=12'].map((u,i)=>make(i,u))
 list.push({...make(30),signal:true},{...make(31),boards:[{revisionCheck:{status:'failed'}}]},
  {...make(32),stage:'Completed'},{...make(33),partner:true},{...make(34),boards:[{partner:true}]},
  {...make(35),bids:[{kind:'notice',source:notice,checked:'2026-01-01'}]},
  {...make(36),bids:[{kind:'open',source:notice,due:'2026-12-10'}]},make(38,city+'12'),make(39,city+'12'))
 const calls=[]
 const checked=await catalogWatch({rows:list,now,request:async u=>{calls.push(u);return html(page)}})
 assert.deepEqual(calls,[])
 assert.deepEqual(checked,{})
})

test('CivicPlus pages rotate across scans, never exceed the request budget and skip freshly checked entries',async()=>{
 const rows=Array.from({length:16},(_,i)=>make(i,city+(i+1)))
 const seen=[]
 const request=async (u,opts)=>{
  seen.push([u,opts])
  return html('<span>Closing Date/Time:</span><div>2/1/2027 12:00 PM</div>')
 }
 const first=await catalogWatch({rows,now,request})
 assert.equal(seen.length,12)
 assert.ok(seen.every(([,o])=>o.method==='GET'&&o.credentials==='omit'&&o.redirect==='error'&&o.signal))
 assert.deepEqual(first[0].dateHints,['2/1/2027 12:00 PM'])
 const next=await catalogWatch({rows,now:now+poll,request,previous:first})
 assert.equal(seen.length,24)
 assert.equal(new Set(seen.map(([url])=>url)).size,16)
 assert.equal(Object.keys(next).length,16)
 const carried=await catalogWatch({rows,now:now+poll+500,request,previous:next,signal:AbortSignal.abort()})
 assert.deepEqual(carried,next)
 assert.equal(seen.length,24)
})

test('follow only the same project’s public register and catch document replacement under the same heading',async()=>{
 const root='https://www.cccplanroom.com',path='/projects/2376/addenda/ramp-repairs',source=root+path.replace('addenda','details')
 const seen=[]
 const request=id=>async url=>{
  seen.push(url)
  if(url===source)return html('<h1 class="project-name">Repairs</h1><td>Bid Date</td><td>1/12/27 2:00pm</td>'+
   '<a href="'+path.replace('2376','2377')+'">Other</a><a href="'+path+'">Addenda</a>')
  if(!id)return html('No access')
  return html('<body class="page-project-addenda"><a href="'+path+'">Addenda</a><section>'+
   '<button class="section__heading">Addendum 1</button><tr class="file-'+id+'"></tr></section></body>')
 }
 const rows=[make(1,source)]
 const a=await catalogWatch({rows,now,request:request('123')})
 assert.deepEqual(seen,[source,root+path])
 assert.deepEqual(a[1].labels,['Addendum 1'])
 assert.deepEqual(a[1].dateHints,['1/12/27 2:00pm'])
 const b=await catalogWatch({rows,now:now+poll,request:request('234'),previous:a})
 assert.notEqual(a[1].signature,b[1].signature)
 const fail=await catalogWatch({rows,now:now+poll*2,request:request(null),previous:b})
 assert.equal(fail[1].status,'failed')
 assert.equal(fail[1].signature,b[1].signature)
})
