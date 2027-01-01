import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deliver,digestDue} from '../lib/digest.mjs'

const monday=Date.parse('2027-01-04T15:12:00Z')
const day=86400000
const recipient={id:'testA',email:'test@example.invalid',enabled:true,frequency:'weekly',
 city:'Oakland',trade:'Electrical',unsubscribe:'https://example.invalid/api/stop?key=testA'}

function notice(now,patch={}){
 return {id:'A',city:'Oakland / Berkeley',title:'Switchgear replacement',trade:'Electrical',stage:'Bid notice',
  checkedAt:new Date(now-30000).toISOString(),changedAt:new Date(now-4*day).toISOString(),
  deadline:new Date(now+12*day).toISOString(),previousDeadline:new Date(now+11*day).toISOString(),
  url:'https://example.invalid/project/A',...patch}
}
function fixture(t){
 const env={...process.env}
 t.after(()=>{for(const k of Object.keys(process.env))if(!(k in env))delete process.env[k];Object.assign(process.env,env)})
 Object.assign(process.env,{RESEND_API_KEY:'re_fake_local',ALERT_FROM:'Terrivant <alerts@example.invalid>',APP_URL:'https://example.invalid'})
 const mail=[],marks=[]
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  mail.push({key:opts.headers['Idempotency-Key'],payload:JSON.parse(opts.body)})
  return Response.json({id:'mocked'})
 })
 const send=async({account=recipient,now=monday,records=[notice(now)],...options}={})=>deliver({
  accounts:[account],now,records,mark:async(...args)=>marks.push(args),readPreference:async()=>account,...options})
 return {mail,marks,send}
}

test('weekly delivery uses Mondays in the 7 a.m. Pacific hour with either UTC offset',()=>{
 for(const time of ['2027-01-04T15:12Z','2027-03-15T14:42Z','2027-07-05T14:12Z','2027-11-08T15:42Z'])
  assert.equal(digestDue(recipient,Date.parse(time)),true,time)
 for(const time of ['2027-01-04T03:00Z','2027-01-04T14:42Z','2027-01-04T16:12Z','2027-01-05T15:12Z','2027-07-05T15:12Z'])
  assert.equal(digestDue(recipient,Date.parse(time)),false,time)
 for(const patch of [{enabled:false},{enabled:undefined},{enabled:'true'},{lastDay:'2027-01-04'},
   {lastDay:'2027-01-05'},{frequency:'monthly'},{frequency:null},{frequency:''}])
  assert.equal(digestDue({...recipient,...patch},monday),false)
 for(const frequency of [undefined,'daily'])assert.equal(digestDue({...recipient,frequency},monday+day),true)
})

test('a weekly brief covers recent changes but never widens verification, trade, area or trial access',async t=>{
 const {mail,marks,send}=fixture(t)
 const account={...recipient,watchlist:false}
 const bad=[{checkedAt:new Date(monday-2*day).toISOString()},{changedAt:new Date(monday-8*day).toISOString()},
  {trade:'Tile',title:'Flooring'},{city:'Alameda'},{deadline:new Date(monday-60000).toISOString()},
  {stage:'Cancelled'},{disputed:true},{stale:true},{disposition:'archived'}]
 const records=bad.map((patch,i)=>notice(monday,{...patch,id:'bad'+i}))
 assert.equal((await send({account,records})).skipped,1)
 assert.equal((await send({account:{...account,frequency:'daily'}})).skipped,1)
 assert.equal((await send({account:{...account,trial:true,trialRecords:[]}})).skipped,1)
 assert.equal((await send({account,records:[...records,notice(monday)]})).sent,1)
 assert.deepEqual(marks,[[account.id,'2027-01-04']])
 const {payload}=mail[0]
 assert.match(payload.subject,/weekly brief in Oakland/)
 assert.equal(payload.headers['List-Unsubscribe'],'<'+recipient.unsubscribe+'>')
 assert.equal(payload.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click')
 for(const body of [payload.text,payload.html]){
  assert.match(body,/weekly brief on Mondays/)
  assert.match(body,/Previously Jan 15/)
  assert.match(body,/Oakland.*Electrical/)
  assert.doesNotMatch(body,/daily alerts|Flooring|Alameda|morning brief/)
  assert.match(body,/View matching projects/)
 }
 assert.match(payload.text,/view=all&from=watch&city=Oakland&trade=Electrical/)
})

test('weekly changes use local clock boundaries across spring and fall DST transitions',async t=>{
 const {send}=fixture(t)
 const account={...recipient,watchlist:false}
 for(const [date,previous] of [['2027-03-15T14:12Z','2027-03-08T15:12Z'],['2027-11-08T15:12Z','2027-11-01T14:12Z']]){
  const now=Date.parse(date)
  const run=minutes=>send({account,now,records:[notice(now,{changedAt:new Date(Date.parse(previous)+minutes*60000).toISOString()})]})
  assert.equal((await run(-10)).skipped,1)
  assert.equal((await run(10)).sent,1)
 }
})

test('scheduled mail rechecks consent and fails closed if settings are missing, changed or unreachable',async t=>{
 const {mail,marks,send}=fixture(t)
 for(const patch of [null,{id:'B'},{enabled:false},{frequency:'daily'},{city:'Alamo'},{trade:'Tile'},
   {email:'new@example.invalid'},{lastDay:'2027-01-04'}]){
  const result=await send({readPreference:async()=>patch&&{...recipient,...patch}})
  assert.equal(result.skipped,1)
 }
 assert.equal((await send({readPreference:async()=>{throw Error('mock outage')}})).failed,1)
 assert.deepEqual(mail,[])
 assert.deepEqual(marks,[])
})

test('same-day schedule switches reuse the daily key and never suppress separate priority updates',async t=>{
 const {mail,send}=fixture(t)
 assert.equal((await send({mark:async()=>false})).unmarked,1)
 assert.equal((await send({account:{...recipient,frequency:'daily'}})).sent,1)
 assert.equal(mail[0].key,mail[1].key)
 assert.equal((await send({account:{...recipient,frequency:'daily',lastDay:'2027-01-04'}})).skipped,1)
 assert.equal((await send({now:monday+day,account:{...recipient,priority:true,urgent:'only-this-event'}})).sent,1)
 assert.match(mail[2].key,/priority/)
 assert.match(mail[2].payload.subject,/Priority bid update/)
 assert.doesNotMatch(mail[2].payload.text+mail[2].payload.html,/weekly brief/i)
})
