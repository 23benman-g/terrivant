import assert from 'node:assert/strict'
import test from 'node:test'
import {randomBytes} from 'node:crypto'
import {mac} from '../lib/store.mjs'
import {checkTrial,sendTrialReminder} from '../lib/trial-reminder.mjs'
import {readFileSync} from 'node:fs'

const day=86400000, start=Date.parse('2027-03-12T18:00:00Z'),email='estimator@example.invalid'
const ends=new Date(start+7*day).toISOString()
function setup(t){
 const old={...process.env}
 t.after(()=>{for(const k of Object.keys(process.env))if(!(k in old))delete process.env[k];Object.assign(process.env,old)})
 Object.assign(process.env,{APP_URL:'https://terrivant.com',TV_SESSION:randomBytes(32).toString('hex'),ALERT_FROM:'Terrivant <alerts@terrivant.com>',RESEND_API_KEY:'re_testing',VERCEL_ENV:'production'})
 delete process.env.STRIPE_SECRET_KEY
 const id=mac('address/'+email),key='trial/'+id
 const data=new Map(),mail=[]
 const get=async k=>data.get(k)||{}
 const put=async(k,value,revision)=>{
   if(data.get(k)?.revision!==revision)return false
   data.set(k,{value,revision:(revision||0)+1})
   return true
 }
 const init=v=>data.set(key,{value:v,revision:1})
 init({start,reminderEmail:email})
 const run=(age=6*day,row=null,opts={})=>checkTrial(id,{clock:()=>start+age,get,put,billing:async()=>row,deliver:async x=>mail.push(x),...opts})
 return {run,init,mail,id,reset:()=>data.clear(),current:()=>data.get(key).value}
}
test('only one concurrent scheduler wins at the 24-hour boundary and the delivery address is removed',async t=>{
 const h=setup(t)
 assert.equal(await h.run(6*day-1),'skipped')
 assert.deepEqual((await Promise.all([h.run(),h.run()])).sort(),['sent','skipped'])
 assert.equal(await h.run(6*day+900000),'skipped')
 assert.deepEqual(h.mail,[{id:h.id,email,trialEnds:ends}])
 assert.deepEqual(h.current(),{start})
})
test('never send after expiry, before eligibility, to a paying or pending customer, or without consent',async t=>{
 const h=setup(t)
 for(const row of [{subscription_id:'sub_demo'},{status:'active'},{status:'payment_pending'}]){
   h.init({start,reminderEmail:email})
   assert.equal(await h.run(6*day,row),'skipped')
   assert.deepEqual(h.current(),{start})
   h.reset()
 }
 h.init({start,reminderEmail:email})
 assert.equal(await h.run(7*day),'skipped')
 assert.deepEqual(h.current(),{start})
 for(const record of [{start},{start,reminderEmail:'different@example.invalid'},{start:0,reminderEmail:email}]){
   h.init(record)
   assert.equal(await h.run(),'skipped')
 }
 assert.equal(h.mail.length,0)
})
test('temporary delivery failure releases on the next scheduled check without early repeats',async t=>{
 const h=setup(t)
 await assert.rejects(h.run(6*day,null,{deliver:async()=>{throw Error('outage')}}))
 assert.equal(await h.run(6*day+100),'skipped')
 assert.equal(await h.run(6*day+900000),'sent')
 assert.equal(h.mail.length,1)
})
test('preview, disabled checkout, and live checkout have truthful copy and stable delivery keys',async t=>{
 const h=setup(t),sent=[]
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   assert.equal(url,'https://api.resend.com/emails')
   sent.push({key:opts.headers['Idempotency-Key'],...JSON.parse(opts.body)})
   return Response.json({id:'demo'})
 })
 const send=sample=>sendTrialReminder({id:h.id,email,trialEnds:ends,sample})
 await send(true)
 await send(false)
 await send(false)
 assert.match(sent[0].subject,/^\[Test\]/)
 assert.match(sent[0].text,/example/)
 assert.notEqual(sent[0].key,sent[1].key)
 assert.deepEqual(sent[1],sent[2])
 assert.doesNotMatch(sent[1].key,/@/)
 assert.deepEqual(sent[1].to,[email])
 for(const part of [sent[1].text,sent[1].html]){
   assert.match(part,/March 19, 2027 at 11:00 AM PDT/)
   assert.match(part,/paid signups aren’t open/i)
   assert.match(part,/won’t be charged automatically/)
   assert.match(part,/\$99\/month/)
   assert.match(part,/terrivant.com\/account#professional/)
   assert.doesNotMatch(part,/Review plan and subscribe|checkout.stripe.com|verify=/)
 }
 assert.match(sent[1].html,/mail-logo.png/)
 Object.assign(process.env,{STRIPE_SECRET_KEY:'sk_live_'+'x'.repeat(30),STRIPE_PRICE_ID:'price_example',STRIPE_WEBHOOK_SECRET:'whsec_'+'x'.repeat(25)})
 await send(false)
 assert.match(sent[3].html,/Review plan and subscribe/)
 assert.match(sent[3].text,/renews monthly until you cancel/)
})
test('the daily reminder job runs every 15 minutes and the subscription anchor exists',()=>{
 const jobs=JSON.parse(readFileSync('vercel.json')).crons.filter(r=>r.path==='/api/trial-reminders')
 assert.deepEqual(jobs.map(x=>x.schedule),['*/15 * * * *'])
 assert.match(readFileSync('public/account.html','utf8'),/id="professional"/)
})
