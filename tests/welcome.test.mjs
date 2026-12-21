import test from 'node:test'
import assert from 'node:assert/strict'
import {sendWelcome} from '../lib/welcome.mjs'
import {access} from '../lib/access.mjs'

const start=Date.parse('2027-03-12T17:30:00Z')
const trialEnds=access(null,{start},start).trialEnds
const trial={user:{id:'internal-test-user',email:'subscriber@example.invalid'},start,trialEnds}
function setup(t,responses){
 const prev={...process.env}
 Object.assign(process.env,{APP_URL:'https://terrivant.com',RESEND_API_KEY:'re_testing',ALERT_FROM:'Terrivant <alerts@terrivant.com>'})
 t.after(()=>{for(const key of Object.keys(process.env))if(!(key in prev))delete process.env[key];Object.assign(process.env,prev)})
 const requests=[]
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   requests.push(options)
   const status=responses.shift()
   return Response.json(status===200?{id:'accepted'}:{error:'failed'},{status})
 })
 return requests
}
test('a transient failure reuses the original welcome and respects Pacific daylight time',async t=>{
 const requests=setup(t,[503,200])
 assert.equal(await sendWelcome(trial),true)
 assert.equal(requests.length,2)
 assert.equal(requests[0].body,requests[1].body)
 const key=requests[0].headers['Idempotency-Key']
 assert.equal(key,requests[1].headers['Idempotency-Key'])
 assert.match(key,/^terrivant\/trial-welcome\/[a-f0-9]{64}$/)
 const body=JSON.parse(requests[0].body)
 assert.deepEqual(body.to,[trial.user.email])
 assert.match(body.html,/March 19, 2027 at 10:30 AM PDT/)
 assert.match(body.text,/March 19, 2027 at 10:30 AM PDT/)
})
test('preview explicitly identifies a simulated trial and cannot reuse a live delivery key',async t=>{
 const requests=setup(t,[200,200])
 await sendWelcome({...trial,sample:true})
 await sendWelcome(trial)
 const body=JSON.parse(requests[0].body)
 assert.match(body.subject,/^\[Test\]/)
 assert.match(body.html,/No trial was started or changed/)
 assert.match(body.text,/Example trial end/)
 assert.notEqual(requests[0].headers['Idempotency-Key'],requests[1].headers['Idempotency-Key'])
})
test('permanent errors are not retried and do not leak delivery details',async t=>{
 const requests=setup(t,[422])
 await assert.rejects(sendWelcome(trial),{message:'Welcome delivery failed'})
 assert.equal(requests.length,1)
})
