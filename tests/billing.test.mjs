import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {billing, billingReady} from '../lib/billing.mjs'

const origin = 'https://terrivant.vercel.app'
const user = {id:'userABC', email:'subscriber@example.invalid'}
const secret = 'whsec_' + 'x'.repeat(30)
const customer = 'cus_Terrivant'
const now = () => Math.floor(Date.now()/1000)
const price = {id:'price_Professional', active:true, currency:'usd', unit_amount:9900,
  type:'recurring', billing_scheme:'per_unit', recurring:{interval:'month',interval_count:1,
    usage_type:'licensed'}, livemode:false}
const sub = () => ({id:'sub_ABC', customer, status:'active', currency:'usd', livemode:false,
  latest_invoice:{status:'paid'}, metadata:{terrivant_user:user.id},
  items:{data:[{price,quantity:1,current_period_end:now()+86400}]}})
const session = {id:'cs_test_abc', url:'https://checkout.stripe.com/c/pay/test', customer,
  livemode:false, metadata:{terrivant_price:price.id}, status:'open', mode:'subscription',
  client_reference_id:user.id}

function harness(t, registered=true) {
  const original = {...process.env}
  Object.assign(process.env, {STRIPE_SECRET_KEY:'sk_test_'+'x'.repeat(24), STRIPE_WEBHOOK_SECRET:secret,
    STRIPE_PRICE_ID:price.id, APP_URL:origin, VERCEL_ENV:'preview'})
  t.after(() => {
    for (const key of Object.keys(process.env)) if (!(key in original)) delete process.env[key]
    Object.assign(process.env, original)
  })
  const h = {row:registered ? {user_id:user.id, customer_id:customer, version:1, status:'none'} : null,
    sessions:[], calls:[], subs:[], price:{...price}}
  t.mock.method(globalThis, 'fetch', async (url,init) => {
    const {pathname, searchParams} = new URL(url)
    assert.equal(new URL(url).origin, 'https://api.stripe.com')
    const fields = init.body && Object.fromEntries(init.body)
    h.calls.push({pathname,searchParams,fields,key:init.headers['Idempotency-Key']})
    if (h.reject) return new Response('Private API error',{status:400})
    switch(pathname) {
      case '/v1/prices/price_Annual': case '/v1/prices/price_Professional': return Response.json(h.price)
      case '/v1/customers': return Response.json({id:customer, livemode:false,metadata:{terrivant_user:user.id}})
      case '/v1/subscriptions':
        assert.equal(searchParams.get('customer'), customer)
        assert.equal(searchParams.get('expand[]'), 'data.latest_invoice')
        return Response.json({data:h.subs,has_more:false})
      case '/v1/checkout/sessions': return Response.json(fields ? (h.session||session) : {data:h.sessions})
      case '/v1/checkout/sessions/cs_test_abc': return Response.json(session)
      case '/v1/billing_portal/sessions': return Response.json({customer,url:'https://billing.stripe.com/p/session/test'})
      default: throw Error('Unexpected route')
    }
  })
  const db = async (op, payload) => {
    if (op==='billing_get') return h.row && Object.entries(payload).every(([key,val])=>h.row[key]===val) ? {...h.row} : null
    assert.equal(op,'billing_put')
    if (h.conflict) {h.conflict=false; h.row.version++; h.subs=[]; return {ok:false}}
    if ((h.row?.version ?? 0)!==payload.version) return {ok:false}
    h.row = {...payload,version:payload.version+1}
    return {ok:true}
  }
  h.request = async (action, overrides={}, extra={}) => {
    const req = {query:{action},method:'POST',headers:{origin},...overrides}
    const res = {setHeader(){},end(s){this.payload=JSON.parse(s)}}
    await billing(req,res,{user,db,body:{customer:'cus_Impersonated',price:'price_wrong',amount:1},...extra})
    return [res.statusCode,res.payload]
  }
  h.webhook = async (overrides={}, ts=now(), tamper=false) => {
    const event = {object:'event', type:'customer.subscription.updated',livemode:false,
      data:{object:{customer,status:'active'}},...overrides}
    const raw = Buffer.from(JSON.stringify(event,null,2))
    const mac = createHmac('sha256',secret).update(ts+'.').update(raw).digest('hex')
    return h.request('webhook',{headers:{'stripe-signature':'t='+ts+',v1='+'0'.repeat(64)+',v1='+mac}},
      {user:null,raw:tamper ? Buffer.from(JSON.stringify(event)) : raw})
  }
  return h
}

test('fails closed when incomplete or using sandbox credentials in production', async t => {
  const h=harness(t)
  assert.equal(billingReady(),true)
  process.env.VERCEL_ENV='production'
  assert.equal(billingReady(),false)
  assert.equal((await h.request('checkout'))[0],503)
  process.env.VERCEL_ENV='preview'
  delete process.env.STRIPE_WEBHOOK_SECRET
  assert.equal((await h.request('portal'))[0],503)
  assert.equal(h.calls.length,0)
})

test('requires login, same origin and POST',async t=>{
  const h=harness(t)
  assert.equal((await h.request('portal',{}, {user:null}))[0],401)
  assert.equal((await h.request('checkout',{headers:{origin:'https://example.invalid'}}))[0],403)
  assert.equal((await h.request('sync',{method:'GET'}))[0],405)
  assert.equal(h.calls.length,0)
})

test('subscription actions also resolve on the clean URL without a dynamic query object',async t=>{
  const h=harness(t)
  assert.deepEqual(await h.request(undefined,{query:undefined,url:'/api/checkout'}),[200,{url:session.url}])
  assert.equal((await h.request(undefined,{query:undefined,url:'/api/webhook'}))[0],400)
})

test('customer is bound before checkout and request fields cannot change price or owner',async t=>{
  const h=harness(t,false)
  const expected = [200,{url:session.url}]
  assert.deepEqual(await h.request('checkout'),expected)
  assert.equal(h.row.customer_id,customer)
  assert.equal(h.row.status,'none')
  const {fields,key}=h.calls.at(-1)
  assert.equal(fields.customer,customer)
  assert.equal(fields['automatic_tax[enabled]'],'true')
  assert.equal(fields['customer_update[address]'],'auto')
  assert.equal(fields['subscription_data[billing_mode][type]'],'flexible')
  assert.equal(fields['line_items[0][price]'],price.id)
  assert.equal(fields['line_items[0][quantity]'],'1')
  assert.equal(fields['subscription_data[metadata][terrivant_user]'],user.id)
  assert.equal(fields.success_url,origin+'/account?success=1')
  assert.ok(key)
  assert.deepEqual(await h.request('checkout'),expected)
  assert.equal(h.calls.at(-1).key,key)
  h.sessions=[session]
  assert.deepEqual(await h.request('checkout'),expected)
  assert.equal(h.calls.at(-1).pathname,'/v1/checkout/sessions/cs_test_abc')
  h.sessions=[]
  h.subs=[sub()]
  assert.equal((await h.request('checkout'))[0],409)
  h.subs[0].status='past_due'
  assert.equal((await h.request('checkout'))[0],409)
})

test('concurrent checkouts share Stripe idempotency keys and a single customer binding',async t=>{
  const h=harness(t,false)
  const responses=await Promise.all([h.request('checkout'),h.request('checkout')])
  assert.ok(responses.every(([status])=>status===200))
  const keys=h.calls.filter(v=>v.key).map(v=>v.key)
  assert.equal(keys.length,4)
  assert.equal(new Set(keys).size,2)
  assert.equal(h.row.customer_id,customer)
})

test('configuration error cannot initiate a mismatched recurring charge',async t=>{
  const h=harness(t)
  for(const override of [{currency:'eur'},{unit_amount:9999},{active:false},
    {recurring:{...price.recurring,interval:'year'}},{livemode:true}]){
    h.price={...price,...override}
    assert.equal((await h.request('checkout'))[0],503)
  }
  assert.ok(h.calls.every(v=>!v.fields))
})

test('portal can only manage the customer linked to this account',async t=>{
  const h=harness(t)
  assert.equal((await h.request('portal'))[0],200)
  assert.equal(h.calls[0].fields.customer,customer)
  assert.equal((await h.request('portal',{}, {user:{...user,id:'other'}}))[0],404)
  assert.equal(h.calls.length,1)
})

test('webhook needs exact signed bytes, correct mode and a recent timestamp',async t=>{
  const h=harness(t)
  assert.equal((await h.request('webhook'))[0],400)
  assert.equal((await h.webhook({},now(),true))[0],400)
  assert.equal((await h.webhook({livemode:true}))[0],400)
  assert.equal((await h.webhook({},now()-350))[0],400)
  assert.equal((await h.webhook({},now()+350))[0],400)
  assert.equal((await h.webhook({data:{object:{customer:'cus_Another'}}}))[0],200)
  assert.equal(h.calls.length,0)
})

test('only the current paid, correctly bound plan grants access, independent of event ordering',async t=>{
  const h=harness(t)
  h.subs=[sub()]
  h.subs[0].cancel_at=now()+3600
  assert.equal((await h.webhook({type:'customer.subscription.deleted'}))[0],200)
  assert.equal(h.row.status,'active')
  assert.equal(h.row.expires_at,new Date(h.subs[0].cancel_at*1000).toISOString())
  assert.equal((await h.request('sync'))[1].active,true)
  h.subs[0].status='canceled'
  for(let i=0;i<2;i++) assert.equal((await h.webhook())[0],200)
  assert.equal(h.row.status,'canceled')
  assert.equal(h.row.expires_at,null)
  for(const patch of [{metadata:{terrivant_user:'other'}},{status:'trialing'},{status:'past_due'},
    {latest_invoice:{status:'open'}},{pause_collection:{}},{cancel_at:now()-1},
    {items:{data:[{price:{...price,id:'price_wrong'},quantity:1,current_period_end:now()+500}]}}]){
    h.subs=[{...sub(),...patch}]
    const [code,result]=await h.request('sync')
    assert.equal(code,200)
    assert.equal(result.active,false)
    assert.equal(h.row.expires_at,null)
  }
})

test('CAS conflict forces fresh Stripe query, API outages tell Stripe to retry',async t=>{
  const h=harness(t)
  h.subs=[sub()]
  h.conflict=true
  assert.equal((await h.webhook())[0],200)
  assert.equal(h.calls.length,2)
  assert.equal(h.row.status,'none')
  h.reject=true
  const [code,body]=await h.webhook()
  assert.equal(code,503)
  assert.doesNotMatch(body.error,/Private API error/)
})

test('sandbox events verify exact signed bytes, never accept live data or store customer details',async t=>{
 const {testReceipt}=await import('../lib/billing.mjs')
 process.env.TV_SANDBOX_WEBHOOK=secret
 const at=Math.floor(Date.now()/1000)
 const payload={id:'evt_abc123',object:'event',type:'invoice.paid',livemode:false,created:at,data:{object:{livemode:false,customer:'private'}}}
 function sign(raw){return 't='+at+',v1='+createHmac('sha256',secret).update(at+'.').update(raw).digest('hex')}
 const raw=Buffer.from(JSON.stringify(payload))
 const receipt=testReceipt(raw,sign(raw))
 assert.equal(receipt.type,'invoice.paid')
 assert.doesNotMatch(JSON.stringify(receipt),/private/)
 assert.equal(testReceipt(raw,'bad signature'),null)
 const live=Buffer.from(JSON.stringify({...payload,livemode:true}))
 assert.equal(testReceipt(live,sign(live)),null)
 delete process.env.TV_SANDBOX_WEBHOOK
})

test('owner test Checkout rejects live keys, anonymous requests and mismatched prices',async t=>{
 const {sandboxReady,sandboxCheckout}=await import('../lib/billing.mjs')
 const request='12345678-1234-1234-1234-123456789012'
 const original=global.fetch
 t.after(()=>{global.fetch=original;delete process.env.STRIPE_SANDBOX_KEY;delete process.env.TV_SANDBOX_PRICE})
 process.env.TV_SANDBOX_PRICE=price.id
 process.env.STRIPE_SANDBOX_KEY=['rk','live','x'.repeat(28)].join('_')
 assert.equal(sandboxReady(),false)
 process.env.STRIPE_SANDBOX_KEY=['rk','test','x'.repeat(28)].join('_')
 assert.equal(sandboxReady(),true)
 await assert.rejects(sandboxCheckout(null,request))
 await assert.rejects(sandboxCheckout({owner:false},request))
 global.fetch=async()=>Response.json({...price,tax_behavior:'exclusive',unit_amount:2500})
 await assert.rejects(sandboxCheckout({owner:true},request))
 global.fetch=async(url,opts)=>{
  if(url.includes('prices/'))return Response.json({...price,tax_behavior:'exclusive'})
  assert.equal(opts.headers['Idempotency-Key'],'terrivant:sandbox:'+request)
  assert.equal(opts.body.get('managed_payments[enabled]'),'false')
  assert.equal(opts.body.get('automatic_tax[enabled]'),'true')
  assert.equal(opts.body.get('line_items[0][price]'),price.id)
  return Response.json({...session,automatic_tax:{enabled:true},amount_subtotal:9900})
 }
 assert.deepEqual(await sandboxCheckout({owner:true},request),{url:session.url})
})

test('annual plan is opt-in, rejects incorrect amounts and reconciles a paid year',async t=>{
 const h=harness(t), request=plan=>h.request('checkout',{},{raw:Buffer.from(JSON.stringify({plan}))})
 delete process.env.STRIPE_ANNUAL_PRICE_ID
 assert.equal((await request('year'))[0],422)
 assert.equal((await request('weekly'))[0],422)
 process.env.STRIPE_ANNUAL_PRICE_ID='price_Annual'
 h.price={...price,id:'price_Annual',recurring:{...price.recurring,interval:'year'}}
 assert.equal((await request('year'))[0],503)
 h.price.unit_amount=99000
 h.session={...session,metadata:{terrivant_price:h.price.id}}
 assert.equal((await request('year'))[0],200)
 assert.equal(h.calls.at(-1).fields['line_items[0][price]'],'price_Annual')
 h.sessions=[session]
 assert.equal((await request('year'))[0],409)
 const s=sub()
 s.items.data[0].price=h.price
 h.subs=[s]
 assert.equal((await h.request('sync'))[1].active,true)
})
test('source totals observe only persisted live positive payments, without changing access',async t=>{
  const h=harness(t)
  const paid=[]
  const record=()=>h.request('sync',{}, {onPayment:id=>paid.push(id)})
  const sample=sub()
  sample.latest_invoice={status:'paid',livemode:false,currency:'usd',amount_paid:9900}
  h.subs=[sample]
  assert.equal((await record())[1].active,true)
  assert.deepEqual(paid,[])
  process.env.VERCEL_ENV='production'
  process.env.STRIPE_SECRET_KEY='sk_live_'+'z'.repeat(24)
  sample.livemode=sample.items.data[0].price.livemode=sample.latest_invoice.livemode=true
  try{
    sample.latest_invoice.amount_paid=0
    assert.equal((await record())[1].active,true)
    sample.latest_invoice.amount_paid=9900
    sample.latest_invoice.status='open'
    assert.equal((await record())[1].active,false)
    assert.deepEqual(paid,[])
    sample.latest_invoice.status='paid'
    assert.equal((await record())[1].active,true)
    assert.deepEqual(paid,[user.id])
    assert.equal((await h.request('sync',{},{onPayment(){throw Error('Unavailable')}}))[1].active,true)
    h.conflict=true
    await record()
    assert.deepEqual(paid,[user.id])
  }finally{price.livemode=false}
})
