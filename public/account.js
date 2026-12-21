const $=id=>document.getElementById(id)
const params=new URL(location.href).searchParams
const key='terrivant.watch.v1'
let canEmail=false,accountToken
const msg=text=>{$('notice').hidden=false;$('notice').textContent=text;$('notice').scrollIntoView({block:'nearest'})}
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
 $('watch').href='/find-work?'+new URLSearchParams({view:'brief',...filters()})
 $('watch').textContent='Open my daily brief'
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
 accountToken=a.accountToken
 const signed=Boolean(a.email||a.owner||a.passkey)
 const support=window.isSecureContext&&navigator.credentials&&window.PublicKeyCredential?.parseCreationOptionsFromJSON&&PublicKeyCredential.parseRequestOptionsFromJSON&&PublicKeyCredential.prototype.toJSON
 $('free').hidden=signed
 $('keys').hidden=!support
 $('unsupported').hidden=!!support
 $('profile').hidden=!a.passkey
 $('team').hidden=!signed
 $('identity').textContent=a.passkey?'Signed in with your free passkey.':a.owner?'Signed in as the Terrivant owner.':a.email?'Signed in as '+a.email:'You’re viewing the free preview.'
 if(a.trialEligible||a.trialEnds){
  const link=document.createElement('a')
  link.href=a.trialEnds?'/find-work?view=all&from=trial':'#professional'
  link.textContent=a.trialEnds?'View trial projects →':'Review the 7-day trial →'
  $('identity').append(document.createElement('br'),link)
 }
 $('entry').hidden=signed||!a.mail
 $('owner').hidden=signed
 $('logout').hidden=!signed
 $('open').hidden=!a.member
 $('session').hidden=!a.sandboxKey
 if(a.testURL){$('sandbox').href=a.testURL;$('sandbox').hidden=false
 
 }
 $('access').textContent=a.member?'Your workspace is available.':!a.billing?'New subscriptions are not available yet. The free preview has no time limit.':a.email?'Renews monthly until you cancel. Manage or cancel through Stripe.':'Sign in with your work email to subscribe.'
 if(a.testURL&&a.testEvent)$('access').textContent+=' Last sandbox event · '+a.testEvent
 const trial=!!a.trialEligible&&!a.paid
 const selection='Up to '+(a.trialLimit||10)+' selected projects'
 if(a.trialEnds){
  $('open').href='/find-work?view=all&from=trial'
  $('open').textContent='View trial projects →'
 }
 if(a.trialBlocked)$('access').textContent='A trial was already used with this mailbox or recently on this browser. You can still sign in to the original account.'
 if(a.trialUsed&&!a.paid&&!a.trialEnds)$('access').textContent='Your trial has ended. You can still browse the two free projects.'+(a.billing?'':' Paid signups aren’t open yet.')
 $('trial').hidden=!trial
 $('trial-notice').hidden=!trial
 $('trial-match').hidden=!trial
 if(trial)$('access').textContent=selection+' for seven days. No card or automatic renewal. One trial per mailbox and one per browser every 30 days.'
 if(a.trialEnds)$('access').textContent=selection+'. Trial ends '+new Date(a.trialEnds).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Los_Angeles'})+' PT. No automatic charge.'+(a.billing?' Subscribing starts paid billing immediately.':' Paid signups aren’t open yet.')
 if(a.passkey&&a.mail)$('access').textContent='To try Professional, sign out and use your work email.'
 if(!signed&&a.mail){
  $('access').textContent=selection+' for seven days. No card needed. '
  const link=document.createElement('a')
  link.href='#entry';link.textContent='Sign in with email →'
  link.onclick=()=>requestAnimationFrame(()=>$('email').focus())
  $('access').append(link)
 }
 $('checkout').hidden=!(a.billing&&a.email&&!a.paid)
 $('term').hidden=$('checkout').hidden||!a.annual
 $('annual').textContent=a.annual?'Annual plan · $990 per year · Save $198':'Annual plan · $990 per year when available'
 $('interval').onchange=()=>{$('checkout').textContent=$('interval').value==='year'?'Subscribe for $990/year':'Subscribe for $99/month'}
 if(!$('checkout').hidden)$('access').textContent+=' Paid plans renew until canceled. Manage in Stripe.'
 $('portal').hidden=!(a.customer&&a.billing)
 canEmail=Boolean(a.member&&a.mail&&a.email)
 $('consent').hidden=!canEmail
 $('fast-consent').hidden=!canEmail
 $('priority').checked=!!a.alerts?.priority
 $('enabled').checked=!!a.alerts?.enabled
 $('delivery').textContent=a.trialEnds&&canEmail?'During your trial, alerts cover only your selected trial projects. You can unsubscribe at any time.':canEmail?'Unsubscribe at any time. Your address is used only for alerts you request and account messages.':!a.mail?'Email delivery is unavailable. Your saved filter will still work here.':'Daily email is available to Professional members with a verified email address.'
 $('save').textContent=canEmail?'Save alert preferences':'Save on this device'
 const [{records},layers]=await Promise.all([call('signals').catch(()=>({records:[]})),call('layers').catch(()=>({}))])
 let saved=a.alerts
 if(!saved)try{saved=JSON.parse(localStorage.getItem(key))}catch{}
 for(const k of ['trade','city']){
  const values=new Set(records.map(r=>r[k]).filter(Boolean))
  if(k==='trade')for(const trade of layers.trades||[])values.add(trade)
  if(k==='city')for(const c of layers.cities||[])values.add(c.city)
  if(saved?.[k])values.add(saved[k])
  for(const label of [...values].sort())$(k).add(new Option(label,label))
  $(k).value=saved?.[k]||''
  $(k).onchange=preview
  if(trial){
   const pick=$('pick-'+k)
   for(const label of [...values].sort())pick.add(new Option(label,label))
   pick.value=$(k).value
  }
 }
 function preview(){
  watch()
  const {trade,city}=filters()
  const link=new URL($('watch').href)
  link.searchParams.set('view','all');link.searchParams.set('from','watch')
  $('watch').href=link.href
  $('watch').textContent='See matching projects →'
  $('match-count').textContent=(trade||'All trades')+' · '+(city||'East Bay')+' · '+(canEmail&&$('enabled').checked?'Daily when matches are available':'On this device')
 }
 $('enabled').onchange=preview
 preview()
 if(['#filters','#professional','#entry'].includes(location.hash)&&scrollY<10)document.querySelector(location.hash).scrollIntoView({block:'start'})
}
$('filters').onsubmit=e=>{
 e.preventDefault()
 busy($('save'),async()=>{
  if(canEmail)await call('alerts',{owner:accountToken,...filters(),enabled:$('enabled').checked,priority:$('priority').checked})
  try{localStorage.setItem(key,JSON.stringify(filters()))}catch{if(!canEmail)throw Error('Storage is unavailable. Use View bid watch to open the filter.')}
  msg(canEmail?$('priority').checked?($('enabled').checked?'Daily and priority alerts are on.':'Priority alerts are on. Daily alerts are off.'):$('enabled').checked?'Daily email alerts are on.':'Filters saved. Email alerts are off.':'Saved on this device. Select See matching projects to review your list.')
 })
}
$('login').onsubmit=e=>{e.preventDefault();busy(e.submitter,async()=>{await call('login',{email:$('email').value});msg('Check your inbox for a one-time link. It expires in ten minutes.')})}
$('logout').onclick=()=>busy($('logout'),async()=>{await call('logout',{});location.replace('/account')})
$('trial').onclick=()=>busy($('trial'),async()=>{
  await call('trial',{confirm:true,city:$('pick-city').value,trade:$('pick-trade').value,owner:accountToken,reminder:$('reminder').checked})
  location.replace('/account')
})
for(const k of ['checkout','portal'])$(k).onclick=()=>busy($(k),async()=>{const {url}=await call(k,k==='checkout'?{plan:$('interval').value}:{});location.assign(url)})
const operation=crypto.randomUUID()
$('session').onclick=()=>busy($('session'),async()=>{
 const {url}=await call('sandbox-checkout',{operation})
 location.assign(url)
})
init().catch(()=>{$('identity').textContent='Account temporarily unavailable.';msg('Please refresh to try again.')})

async function authenticate(step){
 const controls=[$('register'),$('signin')]
 controls.forEach(b=>b.disabled=true)
 try{
  const {options}=await call('passkey',{step})
  const credential=step==='register'
   ?await navigator.credentials.create({publicKey:PublicKeyCredential.parseCreationOptionsFromJSON(options)})
   :await navigator.credentials.get({publicKey:PublicKeyCredential.parseRequestOptionsFromJSON(options)})
  if(!credential)return msg('No passkey selected. You can continue browsing for free.')
  await call('passkey',{step:'finish',credential:credential.toJSON()})
  location.replace('/find-work')
 }catch(error){
  msg(error.name==='NotAllowedError'||error.name==='AbortError'?'Passkey sign-in was cancelled or timed out. You can try again.':
     error instanceof DOMException?'Your device couldn’t use a passkey. Try opening Terrivant in your main browser.':error.message)
 }finally{controls.forEach(b=>b.disabled=false)}
}
$('register').onclick=()=>authenticate('register')
$('signin').onclick=()=>authenticate('login')
