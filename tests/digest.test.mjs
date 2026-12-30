import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deliver,mailReady} from '../lib/digest.mjs'

const now = Date.parse('2026-12-21T04:00:00Z') // Dec 20 evening in California
const acct = {id:'userA',email:'subscriber@example.invalid',enabled:true,city:'Oakland',trade:'Electrical',
  lastDay:'2026-12-19',unsubscribe:'https://terrivant.vercel.app/api/unsubscribe?id=testA&sig=signed'}
const item = {id:'notice1',title:'Lighting <contract> & safety',city:'Oakland / Berkeley',
  stage:'Bid notice',url:'https://city.example.invalid/notice',trade:'Electrical',agency:'Public Works',
  deadline:'2026-12-22T14:00:00-08:00',changedAt:'2026-12-20T10:00:00Z',checkedAt:'2026-12-21T03:00:00Z',
  previousDeadline:'2026-12-21T14:00:00-08:00'}

function setup(t) {
  const old={...process.env}
  Object.assign(process.env,{RESEND_API_KEY:'re_mock_key_here',ALERT_FROM:'Terrivant <alerts@example.invalid>',
    APP_URL:'https://terrivant.vercel.app'})
  t.after(()=>{
    for (const key of Object.keys(process.env)) if (!(key in old)) delete process.env[key]
    Object.assign(process.env,old)
  })
  const calls=[],marks=[]
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    calls.push({url,headers:options.headers,data:JSON.parse(options.body)})
    return Response.json({id:'0001'})
  })
  return {calls,marks,run:(opts={})=>deliver({accounts:[acct],records:[item],now,
    mark:async(...args)=>marks.push(args),...opts})}
}

test('disabled until configured with a sender, key and opt-in',async t=>{
  const h=setup(t)
  assert.equal(mailReady(),true)
  assert.equal((await h.run({accounts:[{...acct,enabled:false},{...acct,unsubscribe:'javascript:alert(1)'},
    {...acct,email:'a@example.invalid\nBcc: visitor@example.invalid'},{...acct,lastDay:'2026-12-20'}]})).skipped,4)
  process.env.ALERT_FROM='onboarding@resend.dev'
  assert.equal(mailReady(),false)
  delete process.env.RESEND_API_KEY
  assert.equal((await h.run()).configured,false)
  assert.equal(h.calls.length,0)
})

test('per-day idempotency with Pacific dates, one-click unsubscribe, escaped text and revised due dates',async t=>{
  const h=setup(t)
  const summary=await h.run({accounts:[acct,acct],records:[item,item]})
  assert.deepEqual(summary,{configured:true,day:'2026-12-20',sent:1,failed:0,unmarked:0,skipped:1})
  assert.deepEqual(h.marks,[[acct.id,'2026-12-20']])
  const {headers,data,url}=h.calls[0]
  assert.equal(url,'https://api.resend.com/emails')
  assert.deepEqual(data.to,[acct.email])
  assert.equal(data.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click')
  assert.equal(data.headers['List-Unsubscribe'],'<'+acct.unsubscribe+'>')
  assert.match(data.html,/&lt;contract&gt; &amp; safety/)
  assert.doesNotMatch(data.html,/<contract>/)
  assert.equal(data.text.split('Lighting').length,2)
  assert.match(data.text,/Previously Dec 21/)
  assert.match(data.text,/Dec 22, 2026, 2:00 PM PST/)
  assert.match(data.text,/terrivant.vercel.app\/account/)
  assert.match(data.subject,/Upcoming deadlines/)
  await h.run()
  assert.equal(h.calls[1].headers['Idempotency-Key'],headers['Idempotency-Key'])
  assert.doesNotMatch(headers['Idempotency-Key'],/userA|@/)
})

test('filters out mismatched cities, trades, untrusted links, past deadlines and stale or withdrawn listings', async t=>{
  const h=setup(t)
  const bad=[{city:'Oakland Heights'},{title:'School',trade:'Carpentry'},{url:'http://example.invalid/'},
    {deadline:'2026-12-01T13:00:00Z'},{deadline:'2026-12-27'},{deadline:'unclear'},{stage:'Awarded'},
    {checkedAt:'2026-11-01'},{stale:true},{active:false},{deadline:'',summary:'Listed date 2026-12-20.'}]
  const records=bad.map((patch,n)=>({...item,id:'test-'+n,...patch}))
  assert.equal((await h.run({records})).skipped,1)
  assert.equal((await h.run({records:[]})).skipped,1)
  assert.equal(h.calls.length,0)
})

test('daily watchlist is short and optional, includes only fresh active matches',async t=>{
  const h=setup(t)
  const records=Array.from({length:12},(_,i)=>({...item,id:'match-'+i,title:'Project '+i,
    stage:'Planning',deadline:'',previousDeadline:'',changedAt:'2026-12-02T10:00:00Z'}))
  assert.equal((await h.run({records,accounts:[{...acct,watchlist:false}]})).skipped,1)
  assert.equal((await h.run({records})).sent,1)
  assert.match(h.calls[0].data.subject,/Your watchlist/)
  assert.equal((h.calls[0].data.text.match(/Project /g)||[]).length,4)
})

test('new project without a bid remains a planning record and can match scope keywords',async t=>{
  const h=setup(t)
  const record={...item,stage:'Planning',title:'Library remodel',trade:'General construction',
    keywords:['wiring','flooring'],deadline:'',previousDeadline:''}
  assert.equal((await h.run({records:[record]})).sent,1)
  assert.match(h.calls[0].data.subject,/New and updated/)
  assert.match(h.calls[0].data.text,/Planning/)
  assert.doesNotMatch(h.calls[0].data.text,/Upcoming deadlines/)
})

test('isolates provider and storage failures, only marks accepted mail',async t=>{
  const h=setup(t)
  const accounts=[acct,{...acct,id:'B',email:'b@example.invalid'}]
  globalThis.fetch.mock.mockImplementationOnce(async()=>new Response('limit',{status:429}))
  const result=await h.run({accounts})
  assert.equal(result.failed,1)
  assert.equal(result.sent,1)
  assert.deepEqual(h.marks,[['B','2026-12-20']])
  assert.equal((await h.run({mark:async()=>{throw Error('storage down')}})).unmarked,1)
  globalThis.fetch.mock.mockImplementationOnce(async()=>{throw Error('network down')})
  assert.equal((await h.run()).failed,1)
})

test('daily brief links preserve a recipient’s city and trade and quote notices are prioritized',async t=>{
 const h=setup(t)
 await h.run({records:[item,{...item,id:'direct',title:'Subcontractor quotes',stage:'Trade quote requested',deadline:'2026-12-23T10:00:00-08:00'}]})
 const {text}=h.calls[0].data
 assert.match(text,/city=Oakland&trade=Electrical/)
 assert.ok(text.indexOf('Subcontractor quotes')<text.indexOf('Lighting'))
})

test('long scopes end at a word boundary in both versions of the daily email',async t=>{
 const h=setup(t)
 const summary='Electrical service upgrades and '.repeat(10)
 const result=await h.run({records:[{...item,summary}]})
 assert.equal(result.sent,1)
 const {text,html}=h.calls[0].data
 for(const message of [text,html]){
   assert.ok(message.includes('upgrades and…'))
   assert.ok(!message.includes('Electrical service upgrad…'))
 }
})

test('coastal brief uses Pacific dates, calendar labels and directly linked notices',async t=>{
 const h=setup(t)
 const records=[{...item,id:'soon',deadline:'2026-12-21T07:45:00Z'},{...item,id:'next',deadline:'2026-12-21T18:00:00Z'}]
 await h.run({records})
 const {html,text}=h.calls[0].data
 assert.match(html,/mail-logo\.png/)
 assert.match(html,/2 listings · 1 due today · 1 due tomorrow/)
 assert.match(html,/Today, Dec 20 · 11:45 PM PST/)
 assert.match(html,/Tomorrow, Dec 21 · 10:00 AM PST/)
 assert.match(html,/December 20, 2026/)
 assert.equal(html.match(/View original notice/g).length,2)
 assert.match(html,/city=Oakland&amp;trade=Electrical/)
 assert.match(html,/&amp;sig=signed/)
 assert.match(text,/Dec 20, 2026, 11:45 PM PST/)
 assert.ok(Buffer.byteLength(html)<95000)
})

test('planning and date-only notices do not imply a timed cutoff',async t=>{
 const h=setup(t)
 await h.run({records:[{...item,stage:'Planning',deadline:'',previousDeadline:'',listedDate:'2027-01-08'}]})
 const {html}=h.calls[0].data
 assert.match(html,/2027-01-08 · Confirm time/)
 assert.doesNotMatch(html,/Due today|Due tomorrow|PST/)
})

test('long descriptions prefer a complete sentence and preserve the leading eligibility warning',async t=>{
 const h=setup(t)
 const first='Participation is limited to eligible contractors. Read all required bid documents.'
 await h.run({records:[{...item,eligibility:first,summary:'Verify details with the original agency '.repeat(6)}]})
 for(const part of ['html','text']){
   assert.ok(h.calls[0].data[part].includes(first))
   assert.ok(!h.calls[0].data[part].includes('Verify details'))
 }
})

test('the requested preview uses the daily layout without claiming a subscription',async t=>{
 const h=setup(t)
 await h.run({accounts:[{...acct,sample:true}]})
 const msg=h.calls[0].data
 assert.match(msg.subject,/^\[Test\]/)
 assert.match(msg.html,/mail-logo\.png/)
 assert.match(msg.html,/Your alert settings have not changed/)
 assert.doesNotMatch(msg.text+msg.html,/Unsubscribe|you enabled daily alerts/)
 assert.equal(msg.headers,undefined)
})

test('a combined community and striping specialty also match pavement markings',async t=>{
 const h=setup(t)
 const accounts=[{...acct,city:'Oakland / Berkeley',trade:'Striping'}]
 const records=[{...item,trade:'Roadwork',title:'Resurfacing and pavement markings'}]
 assert.equal((await h.run({accounts,records})).sent,1)
 assert.equal((await h.run({accounts,records:[{...records[0],title:'Resurfacing without striping'}]})).sent,0)
})
