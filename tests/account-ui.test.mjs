import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const html=readFileSync('public/account.html','utf8')
const script=readFileSync('public/account.js','utf8')
const address='estimator@example.invalid'
const verified={email:address,accountToken:'demo',mail:true}
const trial={...verified,member:true,trialUsed:true,trialEnds:'2027-01-12T12:00:00Z',trialTrade:'Striping',trialCity:'Alamo'}
const params=path=>new URL(path,'https://terrivant.com').searchParams
const submit={preventDefault(){}}

// Execute the production handlers against isolated, controllable HTTP and form fixtures.
// A missing element in the real markup also fails this test.
function accountPage(path='/account',account={},responses={},saved=null,runtime={}){
 const location=new URL(path,'https://terrivant.com')
 const navigation=[],requests=[],controls={}
 location.replace=location.assign=target=>navigation.push(target)
 const history={replaceState(a,b,target){location.href=new URL(target,location)}}
 const localStorage={getItem(){return JSON.stringify(saved)},setItem(k,v){saved=JSON.parse(v)}}
 const element=()=>({value:'',textContent:'',options:[],children:[],append(...nodes){this.children.push(...nodes)},
  setAttribute(){},removeAttribute(){},scrollIntoView(){},add(option){this.options.push(option)},querySelector(){return element()}})
 for(const [tag,id] of html.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)){
  assert.ok(!controls[id])
  controls[id]=Object.assign(element(),{hidden:/\shidden\b/.test(tag),disabled:/\sdisabled\b/.test(tag),checked:/\schecked\b/.test(tag)})
 }
 const document={getElementById:id=>controls[id],createElement:element,querySelectorAll:()=>Object.values(controls)}
 const routes={account:{mail:true,...account},availability:{requested:false},signals:{records:[{city:'Oakland / Berkeley',trade:'Concrete'}]},
  layers:{trades:['Electrical','Traffic control','Striping'],cities:[{city:'Alamo'},{city:'Berkeley'}]},...responses}
 async function fetch(path,options){
  const endpoint=path.replace(/^\/api\//,'')
  requests.push({endpoint,data:options.body?JSON.parse(options.body):null,hash:location.hash})
  const rule=routes[endpoint]
  if(rule===undefined)throw Error('Unexpected request '+path)
  const data=await (typeof rule==='function'?rule(requests.at(-1).data):rule)
  return {ok:!data.error,json:async()=>data}
 }
 const window={addEventListener(){}}
 function Option(text,value){this.text=text;this.value=value}
 const init=runInNewContext(script,{document,location,window,history,navigator:{},scrollY:0,localStorage,fetch,Option,URL,URLSearchParams,DOMException,...runtime})
 return {form:controls,ready:init,requests,navigation,location,saved:()=>saved}
}

test('work filters move through email sign-in without overwriting existing local preferences',async()=>{
 const previous={trade:'Electrical',city:'Berkeley'}
 const page=accountPage('/account?trade=Traffic+control&city=Alamo#entry',{},{login:{ok:true}},previous)
 await page.ready
 const f=page.form
 assert.equal(f.entry.hidden,false)
 assert.equal(f.trade.value,'Traffic control')
 assert.equal(f.city.value,'Alamo')
 assert.match(f['login-match'].textContent,/Traffic control/)
 assert.equal(params(f.watch.href).get('city'),'Alamo')
 assert(f.city.options.some(x=>x.value==='Oakland'))
 assert(!f.city.options.some(x=>x.value==='Oakland / Berkeley'))
 f.email.value=address
 await f.login.onsubmit(submit)
 assert.deepEqual(page.requests.find(r=>r.endpoint==='login').data,{email:address,city:'Alamo',trade:'Traffic control'})
 await f.login.onsubmit(submit)
 assert.equal(page.requests.filter(r=>r.endpoint==='login').length,1)
 assert.deepEqual(page.saved(),previous)
})

test('a verified selection survives a different browser, explicit empty city and a double trial submission',async()=>{
 let done
 const response=new Promise(resolve=>done=resolve)
 const page=accountPage('/account#verify=example',{...verified,trialEligible:true},{
  verify:{ok:true,trade:'Striping',city:''},trial:()=>response
 },{trade:'Concrete',city:'Berkeley'})
 await page.ready
 const f=page.form
 assert.equal(page.requests[0].endpoint,'verify')
 assert.equal(page.requests[0].hash,'')
 assert.equal(page.location.hash,'')
 assert.equal(page.location.searchParams.get('trade'),'Striping')
 assert.equal(f['pick-trade'].value,'Striping')
 assert.equal(f['pick-city'].value,'')
 assert.equal(f['pick-trade'].disabled,false)
 assert.equal(f.reminder.checked,false)
 f['pick-city'].value='Alamo'
 f['pick-city'].onchange()
 const first=f.trial.onclick()
 assert.equal(f.trial.disabled,true)
 await f.trial.onclick()
 assert.equal(page.requests.filter(r=>r.endpoint==='trial').length,1)
 assert.deepEqual(page.requests.at(-1).data,{confirm:true,trade:'Striping',city:'Alamo',owner:'demo',reminder:false})
 done(trial)
 await first
 assert.equal(page.navigation.length,1)
 assert.deepEqual(Object.fromEntries(params(page.navigation[0])),{view:'all',from:'trial',city:'Alamo',trade:'Striping'})
})

test('regional trades can be selected even when absent from the standard list',async()=>{
 const page=accountPage('/account?trade=Water+%26+utilities&city=Alamo',{...verified,trialEligible:true},{
  layers:{trades:['Electrical'],regional:{'Water & utilities':{count:4}},cities:[{city:'Alamo'}]},
  trial})
 await page.ready
 const f=page.form
 assert.equal(f.trade.value,'Water & utilities')
 assert.equal(f['pick-trade'].value,'Water & utilities')
 await f.trial.onclick()
 assert.equal(params(page.navigation[0]).get('trade'),'Water & utilities')
})

test('trial preferences survive revisits and do not change saved alerts',async()=>{
 const page=accountPage('/account',{...trial,alerts:{enabled:false,priority:true,trade:'Electrical',city:'Berkeley'}},{alerts:{ok:true}})
 await page.ready
 const f=page.form
 assert.equal(f.trial.hidden,true)
 assert.equal(f.open.hidden,false)
 assert.equal(params(f.open.href).get('trade'),'Striping')
 assert.equal(params(f.open.href).get('city'),'Alamo')
 assert.equal(f.trade.value,'Electrical')
 assert.equal(f.city.value,'Berkeley')
 assert.equal(f.enabled.checked,false)
 assert.equal(f.priority.checked,true)
 assert.match(f['match-count'].textContent,/Priority/)
 await f.filters.onsubmit(submit)
 assert.deepEqual(page.requests.at(-1).data,{owner:'demo',city:'Berkeley',trade:'Electrical',enabled:false,priority:true})
 assert.match(f.notice.textContent,/Priority alerts are on/)
})

test('a different incoming trade cannot hide an existing trial selection',async()=>{
 const page=accountPage('/account?trade=Electrical&city=Berkeley',trial)
 await page.ready
 assert.equal(params(page.form.open.href).get('trade'),'Striping')
 assert.equal(params(page.form.open.href).get('city'),'Alamo')
})

test('unavailable or stale filters cannot start an unintended trial',async()=>{
 const entry=accountPage('/account?trade=Retired&city=Alamo#entry',{},{login:{ok:true}})
 await entry.ready
 entry.form.email.value=address
 await entry.form.login.onsubmit(submit)
 assert.equal(entry.requests.at(-1).data.trade,'Retired')
 const wait=accountPage('/account?trade=Retired',{...verified,trialEligible:true},{signals:{error:'offline'},layers:{error:'offline'}})
 await wait.ready
 assert(wait.form.retry.hidden===false&&wait.form.trial.disabled&&wait.form.save.disabled)
 await wait.form.trial.onclick()
 assert.equal(wait.requests.some(r=>r.endpoint==='trial'),false)
 const page=accountPage('/account?trade=Retired',{...verified,trialEligible:true},{trial:{error:'Trial already used.'}})
 await page.ready
 const f=page.form
 assert(f.trial.disabled)
 assert.equal(f['trial-help'].hidden,false)
 f['pick-trade'].value='Striping'
 f['pick-trade'].onchange()
 assert(!f.trial.disabled)
 f.reminder.checked=true
 await f.trial.onclick()
 assert(!f['trial-help'].hidden)
 assert(f['trial-help'].textContent.includes('Trial already used'))
 assert(!f.trial.disabled)
 assert(page.requests.at(-1).data.reminder)
 assert.deepEqual(page.navigation,[])
})

test('an empty trial match is recoverable without a new sign-in',async()=>{
 let attempts=0
 const page=accountPage('/account?trade=Striping&city=Berkeley',{...verified,trialEligible:true},{
  trial:()=>++attempts===1?{error:'No current trial selection fits.'}:trial})
 await page.ready
 const f=page.form
 await f.trial.onclick()
 assert.equal(f['trial-help'].hidden,false)
 assert.match(f['trial-help'].textContent,/selection/)
 assert.equal(f['pick-city'].disabled,false)
 assert.deepEqual(page.navigation,[])
 f['pick-city'].value='Alamo'
 f['pick-city'].onchange()
 assert(f['trial-help'].hidden)
 await f.trial.onclick()
 assert.equal(attempts,2)
 assert.equal(params(page.navigation[0]).get('city'),'Alamo')
})

test('paid subscribers can resume their search while keeping the saved alert filters',async()=>{
 const page=accountPage('/account?trade=Striping&city=Alamo#entry',{...verified,paid:true,member:true,
  alerts:{trade:'Concrete',city:'Berkeley',enabled:true}})
 await page.ready
 const f=page.form
 assert.equal(params(f.identity.children.at(-1).href).get('trade'),'Striping')
 assert.equal(f.trade.value,'Concrete')
 assert.equal(f.city.value,'Berkeley')
 assert(f.trial.hidden&&f.checkout.hidden&&f.entry.hidden)
})

test('launch email is an independent and reversible verified-account request',async()=>{
 const page=accountPage('/account',{...verified,trialEligible:true},{
  availability:data=>({requested:data?.enabled??false})})
 await page.ready
 const f=page.form,button=f['launch-request']
 const writes=()=>page.requests.filter(r=>r.data).map(r=>[r.endpoint,r.data])
 assert(f['launch-owner'].hidden&&!f['launch-preference'].hidden)
 assert.match(f['launch-state'].textContent,/one email/)
 assert.equal(writes().length,0)
 await Promise.all([button.onclick(),button.onclick()])
 assert.deepEqual(writes(),[['availability',{owner:'demo',enabled:true}]])
 assert.match(button.textContent,/Withdraw/)
 assert.match(f['launch-state'].textContent,/requested/)
 assert(!f.reminder.checked&&!f.enabled.checked&&!f.priority.checked)
 await button.onclick()
 assert.equal(writes().length,2)
 assert.deepEqual(writes()[1],['availability',{owner:'demo',enabled:false}])
 assert.match(f.notice.textContent,/removed/)
 assert.match(button.textContent,/Email me/)
 assert(!f.trial.disabled&&!f.trial.hidden)
})

test('the account page explains how to request an email only while paid access is closed',async()=>{
 const page=accountPage('/account',{mail:true,billing:false})
 await page.ready
 assert.match(page.form['billing-status'].textContent,/request one notification/)
 for(const options of [{mail:false},{billing:true},{passkey:true}]){
  const hidden=accountPage('/account',options)
  await hidden.ready
  assert.doesNotMatch(hidden.form['billing-status'].textContent,/request one notification/)
 }
})

test('unsigned visitors and passkey profiles cannot request launch email',async()=>{
 for(const account of [{},{passkey:true},{passkey:true,accountToken:'demo'}]){
  const page=accountPage('/account',account)
  await page.ready
  assert(page.form['launch-owner'].hidden&&page.form['launch-preference'].hidden)
  assert(!page.requests.some(r=>r.endpoint==='availability'))
 }
})

test('billing, paid, and mail-off accounts can withdraw an old request without a new offer',async()=>{
 for(const overrides of [{billing:true},{paid:true},{mail:false}]){
  for(const requested of [false,true]){
   const page=accountPage('/account',{...verified,...overrides},{availability:data=>({requested:data?.enabled??requested})})
   await page.ready
   const f=page.form
   assert.equal(f['launch-preference'].hidden,!requested)
   assert(f['launch-owner'].hidden)
   if(requested){
    assert.match(f['launch-request'].textContent,/Withdraw/)
    await f['launch-request'].onclick()
    assert(f['launch-preference'].hidden)
   }
  }
 }
})

test('errors loading launch email leave trial and checkout available',async()=>{
 const page=accountPage('/account',{...verified,trialEligible:true,billing:true},{availability:{error:'Offline'}})
 await page.ready
 const f=page.form
 assert(!f.trial.disabled&&!f.trial.hidden&&!f.checkout.hidden)
 assert(f['launch-request'].hidden)
 assert.match(f['launch-state'].textContent,/Reload/)
})

test('a failed launch preference update remains unchanged until confirmed',async()=>{
 const page=accountPage('/account',verified,{availability:data=>data?{error:'Please try again.'}:{requested:true}})
 await page.ready
 const f=page.form
 await f['launch-request'].onclick()
 assert.match(f.notice.textContent,/try again/)
 assert.match(f['launch-state'].textContent,/requested/)
 assert.match(f['launch-request'].textContent,/Withdraw/)
 assert(!f['launch-request'].disabled)
})

test('payment controls follow server readiness and never convert a free account by redirect',async()=>{
 for(const account of [{},verified,trial,{...verified,trialEligible:true},{...verified,trialBlocked:true},{passkey:true}]){
  const page=accountPage('/account',{...account,billing:false,annual:true})
  await page.ready
  assert(page.form.checkout.hidden&&page.form.term.hidden&&page.form.annual.hidden)
  assert.match(page.form['billing-status'].textContent,/aren’t available/)
 }
 const paid=accountPage('/account',{...verified,paid:true,member:true,customer:true,billing:false,portalAvailable:true,mail:false})
 await paid.ready
 assert(!paid.form.portal.hidden&&paid.form.checkout.hidden&&paid.form.trial.hidden)
 const pending=accountPage('/account?success=1',{...verified,billing:true,customer:true},{sync:{active:false,status:'payment_pending'}})
 await pending.ready
 assert(pending.form.checkout.hidden&&!pending.form['refresh-billing'].hidden)
 assert.match(pending.form.notice.textContent,/waiting/)
 const canceled=accountPage('/account?manage=1',{...verified,billing:true,customer:true},{sync:{active:false,status:'canceled'}})
 await canceled.ready
 assert(!canceled.form.checkout.hidden&&canceled.form['refresh-billing'].hidden)
 assert.match(canceled.form.notice.textContent,/no longer active/)
 const closed=accountPage('/account?cancelled=1',{...verified,billing:true})
 await closed.ready
 assert.match(closed.form.notice.textContent,/Checkout closed/)
 assert(!closed.form.checkout.hidden)
 assert(!closed.requests.some(r=>r.endpoint==='checkout'||r.endpoint==='sync'))
})

test('hosted checkout uses the selected interval and opens only the Stripe destination',async()=>{
 const url='https://checkout.stripe.com/c/pay/fixture'
 const page=accountPage('/account',{...verified,billing:true,annual:true},{checkout:{url}})
 await page.ready
 const f=page.form
 f.interval.value='year'
 f.interval.onchange()
 assert.match(f.checkout.textContent,/990\/year/)
 await Promise.all([f.checkout.onclick(),f.checkout.onclick()])
 assert.deepEqual(page.requests.filter(r=>r.endpoint==='checkout').map(r=>r.data),[{plan:'year'}])
 assert.deepEqual(page.navigation,[url])
 const wrong=accountPage('/account',{...verified,billing:true},{checkout:{url:'https://example.invalid/'}})
 await wrong.ready
 await wrong.form.checkout.onclick()
 assert.equal(wrong.navigation.length,0)
 assert.equal(wrong.form.checkout.disabled,false)
 assert.match(wrong.form.notice.textContent,/Stripe/)
})

test('only the two local service destinations support sign-in return',async()=>{
 for(const key of ['submit','team']){
  const page=accountPage('/account?returnTo='+key+'#entry',{},{login:{ok:true}})
  await page.ready
  page.form.email.value=address
  await page.form.login.onsubmit(submit)
  assert.equal(page.requests.at(-1).data.returnTo,key)
  const returned=accountPage('/account#verify=example',verified,{verify:{ok:true,returnTo:key}})
  await returned.ready
  assert.deepEqual(returned.navigation,['/'+key])
 }
 const bad=accountPage('/account#verify=example',verified,{verify:{ok:true,returnTo:'https://example.invalid'}})
 await bad.ready
 assert.deepEqual(bad.navigation,[])
})

test('account errors and rejected links leave a recovery path',async()=>{
 const rejected=accountPage('/account#verify=used',{},{verify:{error:'This link expired or has already been used.'}})
 await rejected.ready
 assert(!rejected.form.entry.hidden)
 assert.match(rejected.form.notice.textContent,/expired/)
 const unavailable=accountPage('/account',{},{account:()=>{throw Error('network')}})
 await unavailable.ready
 assert(!unavailable.form.retry.hidden)
 assert(unavailable.form.checkout.hidden&&unavailable.form.trial.disabled&&unavailable.form.save.disabled)
})

test('passkey cancellation does not post a credential or strand the sign-in form',async()=>{
 class PublicKeyCredential{
  static parseCreationOptionsFromJSON(value){return value}
  static parseRequestOptionsFromJSON(value){return value}
  toJSON(){return {id:'simulated'}}
 }
 const cancel=async()=>{throw new DOMException('Cancelled','NotAllowedError')}
 const runtime={PublicKeyCredential,navigator:{credentials:{get:cancel,create:cancel}},
  window:{isSecureContext:true,PublicKeyCredential,addEventListener(){}}}
 const page=accountPage('/account',{},{passkey:{options:{}}},null,runtime)
 await page.ready
 const f=page.form
 assert(f.unsupported.hidden&&!f.keys.hidden)
 for(const action of ['register','signin']){
  await f[action].onclick()
  assert.match(f.notice.textContent,/cancelled/)
  assert(!f.register.disabled&&!f.signin.disabled&&!f['send-link'].disabled)
 }
 assert.deepEqual(page.navigation,[])
 assert.deepEqual(page.requests.filter(r=>r.endpoint==='passkey').map(r=>r.data.step),['register','login'])
})

test('unavailable browser storage does not lose server alerts or falsely claim a local save',async()=>{
 const runtime={localStorage:{getItem(){return '{invalid'},setItem(){throw Error('Storage unavailable')}}}
 const preview=accountPage('/account?trade=Striping&city=Alamo',{},{},null,runtime)
 await preview.ready
 await preview.form.filters.onsubmit(submit)
 assert.match(preview.form.notice.textContent,/Storage is unavailable/)
 assert.equal(params(preview.form.watch.href).get('trade'),'Striping')
 const signed=accountPage('/account',trial,{alerts:{ok:true}},null,runtime)
 await signed.ready
 signed.form.enabled.checked=true
 await signed.form.filters.onsubmit(submit)
 assert.match(signed.form.notice.textContent,/Daily alerts are on/)
 assert.equal(signed.requests.at(-1).endpoint,'alerts')
})

test('weekly briefs require explicit selection, preserve separate priority consent and never come from a link',async()=>{
 const path='/account?enabled=true&frequency=weekly&priority=true#filters'
 const page=accountPage(path,trial,{alerts:{ok:true}})
 await page.ready
 const f=page.form
 assert(!f.enabled.checked&&!f.priority.checked&&f.frequency.disabled&&f['brief-schedule'].hidden)
 assert.equal(f.frequency.value,'daily')
 assert.equal(page.requests.filter(r=>r.endpoint==='alerts').length,0)
 f.enabled.checked=true
 f.enabled.onchange()
 assert(!f.frequency.disabled&&!f['brief-schedule'].hidden)
 f.frequency.value='weekly'
 f.frequency.onchange()
 assert.match(f['match-count'].textContent,/Weekly on Mondays/)
 await f.filters.onsubmit(submit)
 assert.deepEqual(page.requests.at(-1).data,{owner:'demo',city:'Alamo',trade:'Striping',enabled:true,frequency:'weekly',priority:false})
 assert.match(f.notice.textContent,/Weekly briefs are on for Mondays\. Priority alerts are off/)
 assert.deepEqual(page.saved(),{city:'Alamo',trade:'Striping'})
 const alerts={...page.requests.at(-1).data,priority:true}
 const next=accountPage('/account?frequency=daily&city=Berkeley',{...trial,alerts},{alerts:{ok:true}})
 await next.ready
 const g=next.form
 assert(g.enabled.checked&&g.priority.checked&&!g.frequency.disabled)
 assert.equal(g.frequency.value,'weekly')
 assert.equal(g.city.value,'Alamo')
 assert.match(g['match-count'].textContent,/Weekly on Mondays \+ Priority/)
 g.frequency.value='daily'
 g.frequency.onchange()
 await g.filters.onsubmit(submit)
 assert.deepEqual(next.requests.at(-1).data,{...alerts,frequency:'daily'})
 g.enabled.checked=false
 g.enabled.onchange()
 assert(g['brief-schedule'].hidden&&g.frequency.disabled&&g.priority.checked)
 await g.filters.onsubmit(submit)
 assert.deepEqual(next.requests.at(-1).data,{owner:'demo',city:'Alamo',trade:'Striping',enabled:false,priority:true})
 assert.match(g.notice.textContent,/Priority alerts are on/)
})

test('a legacy daily opt-in stays daily and ineligible visitors cannot save a weekly choice',async()=>{
 const signed=accountPage('/account?frequency=weekly',{...trial,alerts:{enabled:true,trade:'Striping',city:'Alamo'}},{alerts:{ok:true}})
 await signed.ready
 assert(signed.form.enabled.checked&&!signed.form.frequency.disabled)
 assert.equal(signed.form.frequency.value,'daily')
 for(const account of [{},{...verified,member:false},{...trial,mail:false},{passkey:true}]){
  const page=accountPage('/account?frequency=weekly&enabled=true',account)
  await page.ready
  const f=page.form
  assert(f.consent.hidden&&f.frequency.disabled&&f['brief-schedule'].hidden&&!f.enabled.checked)
  await f.filters.onsubmit(submit)
  assert(!page.requests.some(r=>r.endpoint==='alerts'))
 }
})
