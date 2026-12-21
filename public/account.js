const $=id=>document.getElementById(id)
const params=new URL(location.href).searchParams
const key='terrivant.watch.v1'
let canEmail=false
const msg=text=>{$('notice').hidden=false;$('notice').textContent=text}
async function call(path,data){
 const r=await fetch('/api/'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store'})
 const out=await r.json()
 if(!r.ok)throw Error(out.error||'Please try again.')
 return out
}
async function busy(el,action){
 el.disabled=true
 try{await action()}catch(e){msg(e.message)}finally{el.disabled=false}
}
function filters(){
 return {city:$('city').value,trade:$('trade').value}
}
function watch(){
 $('watch').href='/signals?'+new URLSearchParams(filters())
}
async function init(){
 const hash=new URLSearchParams(location.hash.slice(1))
 if(hash.has('verify')){
  history.replaceState(null,'','/account')
  try{await call('verify',{code:hash.get('verify')})}catch(e){msg(e.message)}
 }
 if(params.has('success')||params.has('manage')){
  try{const a=await call('sync',{});msg(a.active?'Your Professional access is active.':'We’re waiting for Stripe to confirm an active subscription.')}catch(e){msg(e.message)}
  history.replaceState(null,'','/account')
 }
 if(params.has('sandbox'))msg(params.get('sandbox')==='success'?'You returned from sandbox checkout. Test payments never change live access.':'Sandbox checkout closed. No real payment was taken.')
 if(params.has('expired'))msg('Your sign-in expired. Please sign in again.')
 if(params.has('cancelled'))msg('Checkout closed. You can return when ready.')
 if(params.has('access'))msg('The full workspace requires Professional access. You can still browse the map, two project files and the directory.')
 const a=await call('account')
 $('identity').textContent=a.owner?'Signed in as the Terrivant owner.':a.email?'Signed in as '+a.email:'You’re viewing the free preview.'
 $('entry').hidden=Boolean(a.email||a.owner||!a.mail)
 $('owner').hidden=Boolean(a.email||a.owner)
 $('logout').hidden=!a.email&&!a.owner
 $('open').hidden=!a.member
 $('session').hidden=!a.sandboxKey
 if(a.testURL){$('sandbox').href=a.testURL;$('sandbox').hidden=false
  if(a.testEvent)$('access').textContent+=' Last sandbox event · '+a.testEvent
 }
 $('access').textContent=a.member?'Your workspace is available.':!a.billing?'New subscriptions are not available yet. The free preview has no time limit.':a.email?'Renews monthly until you cancel. Manage or cancel through Stripe.':'Sign in with your work email to subscribe.'
 $('checkout').hidden=!(a.billing&&a.email&&!a.member)
 $('portal').hidden=!(a.customer&&a.billing)
 canEmail=Boolean(a.member&&a.mail&&a.email)
 $('consent').hidden=!canEmail
 $('enabled').checked=!!a.alerts?.enabled
 $('delivery').textContent=canEmail?'Unsubscribe at any time. Your address is used only for alerts you request and account messages.':!a.mail?'Email delivery is unavailable. Your saved filter will still work here.':'Daily email is available to Professional members with a verified email address.'
 $('save').textContent=canEmail?'Save alert preferences':'Save on this device'
 const {records}=await call('signals')
 let saved=a.alerts
 if(!saved)try{saved=JSON.parse(localStorage.getItem(key))}catch{}
 for(const k of ['trade','city']){
  const values=new Set(records.map(r=>r[k]).filter(Boolean))
  if(saved?.[k])values.add(saved[k])
  for(const label of [...values].sort())$(k).add(new Option(label,label))
  $(k).value=saved?.[k]||''
  $(k).onchange=watch
 }
 watch()
}
$('filters').onsubmit=e=>{
 e.preventDefault()
 busy($('save'),async()=>{
  if(canEmail)await call('alerts',{...filters(),enabled:$('enabled').checked})
  try{localStorage.setItem(key,JSON.stringify(filters()))}catch{if(!canEmail)throw Error('Storage is unavailable. Use View bid watch to open the filter.')}
  msg(canEmail?$('enabled').checked?'Daily email alerts are on.':'Filters saved. Email alerts are off.':'Saved on this device. Open bid watch to see matches.')
 })
}
$('login').onsubmit=e=>{e.preventDefault();busy(e.submitter,async()=>{await call('login',{email:$('email').value});msg('Check your inbox for a one-time link. It expires in ten minutes.')})}
$('logout').onclick=()=>busy($('logout'),async()=>{await call('logout',{});location.replace('/account')})
for(const k of ['checkout','portal'])$(k).onclick=()=>busy($(k),async()=>{const {url}=await call(k,{});location.assign(url)})
const operation=crypto.randomUUID()
$('session').onclick=()=>busy($('session'),async()=>{
 const {url}=await call('sandbox-checkout',{operation})
 location.assign(url)
})
init().catch(()=>{$('identity').textContent='Account temporarily unavailable.';msg('Please refresh to try again.')})
