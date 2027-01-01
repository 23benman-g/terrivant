import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {randomBytes} from 'node:crypto'
import {installCatalog} from './fixture.mjs'

test('the existing scheduler honors weekly preferences, reschedules, receipts and unsubscribe',async t=>{
 const site='https://terrivant.com',dbURL='https://storage.example.invalid'
 const env={...process.env}
 t.after(()=>{for(const k of Object.keys(process.env))if(!(k in env))delete process.env[k];Object.assign(process.env,env)})
 Object.assign(process.env,{APP_URL:site,TV_SESSION:randomBytes(32).toString('hex'),CRON_SECRET:'local-scheduler',
  RESEND_API_KEY:'re_mock_mail',ALERT_FROM:'Terrivant <alerts@example.invalid>',STRIPE_SECRET_KEY:'',
  SUPABASE_URL:dbURL,SUPABASE_PUBLISHABLE_KEY:'test',TV_DB_KEY:'test'})
 const monday=Date.parse('2027-01-04T15:12:00Z'),day=86400000
 let now=monday-3600000
 t.mock.method(Date,'now',()=>now)
 const catalog=installCatalog(t,monday)
 const user={id:'a'.repeat(64),email:'member@example.invalid'},key='alerts/'+user.id
 const mail=[],rows=new Map()
 rows.set('billing/'+user.id,{revision:1,value:{status:'active',expires_at:new Date(now+15*day).toISOString()}})
 function monitor(){
  const at=new Date(now).toISOString()
  rows.set('market/monitor',{revision:1,value:{...catalog,at,records:[
   {id:'bid-a',city:'Oakland',title:'Switchgear replacement',trade:'Electrical',source:'Fixture',stage:'Bid notice',
    checkedAt:at,changedAt:new Date(now-2*day).toISOString(),deadline:new Date(now+3*day).toISOString(),
    url:'https://example.invalid/project/A'}]}})
 }
 let afterListing
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  const body=JSON.parse(opts.body)
  if(url==='https://api.resend.com/emails'){
   mail.push(body)
   return Response.json({id:'fake-'+mail.length})
  }
  assert.equal(url,dbURL+'/rest/v1/rpc/terrivant_store')
  const previous=rows.get(body.k)
  if(body.operation==='read')return Response.json(previous||{})
  if(body.operation==='alerts'){
   const response=Response.json(rows.has(key)?[rows.get(key).value]:[])
   afterListing?.()
   return response
  }
  assert.equal(body.operation,'write')
  if((previous?.revision??null)!==body.expected)return Response.json(false)
  rows.set(body.k,{value:body.v,revision:(previous?.revision||0)+1})
  return Response.json(true)
 })
 const {default:handler}=await import('../api/[action].js')
 const {token,stopLink}=await import('../lib/accounts.mjs')
 const cookie=token(user,16*day/1000).split(';')[0]
 async function call(url,data,authorization=''){
  const req=Object.assign(Readable.from(data?[Buffer.from(JSON.stringify(data))]:[]),{
   method:data?'POST':'GET',url,headers:{cookie,origin:site,host:'terrivant.com',authorization,'content-type':'application/json'}})
  const res={setHeader(){},end(s){this.data=s?.startsWith('{')?JSON.parse(s):s}}
  await handler(req,res)
  return {status:res.statusCode,data:res.data}
 }
 const account=async()=>(await call('/api/account')).data
 const pref=()=>rows.get(key).value
 const run=async()=>{
  monitor()
  const result=await call('/api/daily',undefined,'Bearer local-scheduler')
  assert.equal(result.status,200)
  return result.data.sent
 }
 const {alerts,accountToken:owner}=await account()
 assert.equal(alerts,null)
 const options={owner,enabled:true,priority:true,trade:'Electrical',city:'Oakland'}
 const save=async patch=>(await call('/api/alerts',{...options,...patch})).status
 assert.equal((await call('/api/daily')).status,401)
 assert.equal(await save({frequency:'weekly',owner:'other'}),403)
 for(const frequency of ['every hour','',null,{},['daily']])assert.equal(await save({frequency}),422)
 assert.equal((await account()).alerts,null)
 assert.equal(await save({frequency:'weekly'}),200)
 const since=pref().since
 assert.equal((await account()).alerts.frequency,'weekly')
 // A client with cached pre-schedule code cannot silently turn weekly into daily.
 assert.equal(await save({}),200)
 assert.equal(pref().frequency,'weekly')
 assert.equal(await run(),0)
 now=monday
 assert.equal(await run(),1)
 assert.deepEqual(mail[0].to,[user.email])
 assert.match(mail[0].subject,/weekly brief in Oakland/)
 assert.match(mail[0].text,/Switchgear replacement/)
 assert.match(mail[0].text,/1 due within 7 days/)
 assert.equal(pref().lastDay,'2027-01-04')
 now+=30*60000
 assert.equal(await run(),0)
 assert.equal(await save({frequency:'daily'}),200)
 assert.equal(await run(),0)
 assert.equal(await save({frequency:'weekly'}),200)
 now=monday+day
 assert.equal(await run(),0)
 assert.equal(await save({frequency:'daily'}),200)
 assert.equal(pref().since,since)
 assert.equal(await run(),1)
 assert.match(mail[1].text,/enabled daily alerts/)
 assert.match(mail[1].text,/view=brief&from=watch&city=Oakland&trade=Electrical/)
 assert.equal(await save({frequency:'weekly'}),200)
 const url=new URL(stopLink(user.id)),stop=url.pathname+url.search
 assert.equal((await call(stop)).status,200)
 assert(pref().enabled&&pref().priority)
 assert.equal((await call(stop,{})).status,200)
 assert(!pref().enabled&&!pref().priority)
 now=monday+7*day
 assert.equal(await run(),0)
 // Simulate a withdrawal after the scheduler selected this recipient.
 assert.equal(await save({frequency:'weekly'}),200)
 afterListing=()=>{pref().enabled=false}
 assert.equal(await run(),0)
 assert.equal(mail.length,2)
})
