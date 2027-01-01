'use strict'
const $=id=>document.getElementById(id)
const params=new URL(location.href).searchParams
const key='terrivant.watch.v1'
const fields=['trade','city']
const validLabel=value=>typeof value==='string'&&value.length<=90&&!/[<>\x00-\x1f\x7f]/.test(value)
const labels=source=>Object.fromEntries(fields.filter(k=>validLabel(source?.[k])).map(k=>[k,source[k].trim()]))
const destination=value=>value==='team'||value==='submit'?value:''
let requested=labels(Object.fromEntries(params)),returnTo=destination(params.get('returnTo'))
let canEmail=false,accountToken,working=false,leaving=false
const filters=(prefix='')=>({city:$(prefix+'city').value,trade:$(prefix+'trade').value})
const workURL=({city='',trade=''},from='watch')=>'/find-work?'+new URLSearchParams({view:'all',from,city,trade})
const matching=({trade,city})=>(trade||'All trades')+' · '+(city||'All available areas')
const msg=text=>{$('notice').hidden=false;$('notice').textContent=text;$('notice').scrollIntoView({block:'nearest'})}
function navigate(url,replace=true){
 if(replace)location.replace(url)
 else location.assign(url)
 leaving=true
}
// A back/forward cache restore after hosted checkout or sign-out can have stale controls.
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})

async function call(path,data){
 const options={cache:'no-store'}
 if(data)Object.assign(options,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(typeof AbortSignal!=='undefined'&&AbortSignal.timeout)options.signal=AbortSignal.timeout(30000)
 let response,out
 try{
  response=await fetch('/api/'+path,options)
  out=await response.json()
 }catch{
  throw Error('We couldn’t reach Terrivant. Check your connection and reload to confirm the latest status.')
 }
 if(!response.ok||!out||typeof out!=='object')throw Error(out?.error||'We couldn’t complete that request. Please try again.')
 return out
}
async function busy(id,label,action){
 const button=$(id)
 if(working||leaving||button.hidden||button.disabled)return
 working=true
 const text=button.textContent,controls=[...document.querySelectorAll('main button, main input, main select')].filter(el=>!el.disabled)
 controls.forEach(el=>el.disabled=true)
 button.textContent=label
 button.setAttribute('aria-busy','true')
 try{await action()}catch(e){msg(e.message)}finally{
  if(!leaving){
   button.removeAttribute('aria-busy')
   button.textContent=text
   controls.forEach(el=>el.disabled=false)
   working=false
  }
 }
}

function billingMessage(result){
 if(result.active)return 'Your Professional subscription is active.'
 if(['canceled','incomplete_expired'].includes(result.status))return 'Your subscription is no longer active.'
 if(result.status==='none'&&params.has('manage'))return 'You have no active subscription.'
 if(['past_due','unpaid','paused','incomplete'].includes(result.status))return 'Your subscription needs attention. Check your payment details in Manage billing.'
 return 'We’re waiting for Stripe to confirm your subscription. Check payment status before starting another checkout.'
}

function renderAccount(a,settling){
 const email=!!a.email,trial=!!(email&&a.trialEligible&&!a.paid&&!a.trialEnds&&!a.trialUsed&&!a.trialBlocked)
 const signed=Boolean(email||a.owner||a.passkey)
 const pk=window.PublicKeyCredential
 const support=window.isSecureContext&&navigator.credentials&&pk?.parseCreationOptionsFromJSON&&pk.parseRequestOptionsFromJSON&&pk.prototype?.toJSON
 $('free').hidden=signed||returnTo==='submit'
 $('keys').hidden=!support
 $('unsupported').hidden=!!support
 $('profile').hidden=!a.passkey
 $('team').hidden=!signed
 $('identity').textContent=a.passkey?'Signed in with your free passkey.':a.owner?'Signed in as the Terrivant owner.':email?'Signed in as '+a.email:'You’re viewing the free preview.'
 $('entry').hidden=signed||!a.mail
 if(returnTo)$('login-help').textContent=returnTo==='team'?'Use the one-time link to return to your team board.':'Use the one-time link to return to your bid invitation.'
 $('owner').hidden=signed
 $('logout').hidden=!signed
 $('open').hidden=!a.member
 $('session').hidden=!a.sandboxKey
 if(a.testURL){$('sandbox').href=a.testURL;$('sandbox').hidden=false}

 const selection='Up to '+(a.trialLimit||10)+' projects for seven days.'
 const trialFilters={trade:a.trialTrade,city:a.trialCity}
 // An incoming search must not hide the files chosen at activation.
 const trialLink=workURL(labels(trialFilters),'trial')
 $('work-shortcuts').hidden=!signed
 if(a.trialEnds||requested.trade||requested.city){
  $('my-work').href=a.trialEnds?trialLink:workURL(requested)
  $('my-work').textContent=a.trialEnds?'My trial projects →':'Matching work →'
 }
 if(trial||a.trialEnds||(a.paid||a.owner)&&(requested.trade||requested.city)){
  const link=document.createElement('a')
  link.href=a.trialEnds?trialLink:trial?'#access':workURL(requested)
  link.textContent=a.trialEnds?'View trial projects →':trial?'Review the 7-day trial →':'See matching projects →'
  $('identity').append(document.createElement('br'),link)
 }
 if(a.trialEnds){
  $('open').href=trialLink
  $('open').textContent='View trial projects →'
 }
 const access=$('access')
 if(a.paid||a.owner)access.textContent='Your workspace is available.'
 else if(a.trialEnds){
  const end=new Date(a.trialEnds).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Los_Angeles'})
  access.textContent='Your trial ends '+end+' PT. There is no automatic charge.'+(a.billing?' Subscribing starts paid billing immediately.':'')
 }else if(a.trialUsed)access.textContent='Your trial has ended. You can still browse the free projects.'
 else if(a.trialBlocked)access.textContent='A trial was already used with this mailbox or recently on this browser. Sign in to the original account to check its access.'
 else if(trial)access.textContent=selection+' No card or automatic renewal. One trial per mailbox and one per browser every 30 days.'
 else if(a.passkey&&a.mail)access.textContent=returnTo==='submit'?'Sign out and use your work email to submit an invitation.':'Sign out and use your work email to check trial eligibility.'
 else if(!signed&&a.mail){
  access.textContent=selection+' No card required. '
  const link=document.createElement('a')
  link.href='#entry';link.textContent='Sign in with email →'
  link.onclick=()=>requestAnimationFrame(()=>$('email').focus())
  access.append(link)
 }else access.textContent=email?'Your account is signed in.':'Email sign-in is temporarily unavailable. You can still browse the free preview.'
 if(a.testURL&&a.testEvent)access.textContent+=' Last sandbox event · '+a.testEvent
 $('trial').hidden=$('trial-match').hidden=!trial
 $('trial-notice').hidden=!trial||!a.mail
 $('checkout').hidden=!(a.billing&&email&&!a.paid&&!settling)
 $('term').hidden=$('checkout').hidden||!a.annual
 $('annual').hidden=!(a.billing&&a.annual)
 $('refresh-billing').hidden=!settling
 $('portal').hidden=!(a.customer&&email&&(a.portalAvailable??a.billing))
 $('interval').value='month'
 $('interval').onchange=()=>{$('checkout').textContent=$('interval').value==='year'?'Subscribe for $990/year':'Subscribe for $99/month'}
 const status=$('billing-status')
 if(!a.billing&&!a.paid&&!a.owner)status.textContent='New paid subscriptions aren’t available yet. '+(!signed&&a.mail?
  'Sign in with your work email to request one notification when Professional opens.':'The free preview has no time limit.')
 else if(!$('checkout').hidden)status.textContent='Paid plans renew until canceled. Manage or cancel your subscription through Stripe.'
 else if(a.paid&&$('portal').hidden)status.textContent='Billing management is temporarily unavailable. Please try again later.'
 status.hidden=!status.textContent
}

function configureLaunch(a){
 if(!a.accountToken||a.passkey)return
 if(a.owner){
  $('launch-owner').hidden=false
  $('load-channels').onclick=()=>busy('load-channels','Loading…',async()=>{
   const box=$('channel-results')
   box.replaceChildren()
   const {rows}=await call('acquisition')
   const table=document.createElement('table')
   function line(cells,heading=false){
    const row=document.createElement('tr')
    cells.forEach((v,i)=>{
     const cell=document.createElement(heading||!i?'th':'td')
     cell.textContent=v
     if(heading||!i)cell.scope=heading?'col':'row'
     row.append(cell)
    })
    table.append(row)
   }
   const caption=document.createElement('caption')
   caption.textContent='Distinct accounts by source'
   table.append(caption)
   line(['Source','Verified','Requests','Trials','Paid'],true)
   for(const row of rows)line([row.label,row.verified,row.requested,row.trial,row.paid])
   box.append(table)
  })
  const list=$('launch-entries')
  function show({requests}){
   list.replaceChildren()
   if(!requests.length)list.textContent='No launch requests.'
   for(const {email,at} of requests){
    const row=document.createElement('p'),remove=document.createElement('button')
    row.textContent=email+' · '+new Date(at).toLocaleDateString('en-US',{timeZone:'America/Los_Angeles'})
    remove.type='button'
    remove.textContent='Remove'
    remove.onclick=()=>{
     if(!confirm('Remove the request from '+email+'? This will not send email.'))return
     return busy('launch-list','Updating…',async()=>show(await call('availability',{owner:a.accountToken,remove:email,at})))
    }
    row.append(remove)
    list.append(row)
   }
  }
  $('launch-list').onclick=()=>busy('launch-list','Loading…',async()=>{
   list.replaceChildren()
   show(await call('availability'))
  })
  return
 }
 if(!a.email)return
 const button=$('launch-request'),panel=$('launch-preference'),state=$('launch-state')
 let requested=false
 function display(result){
  requested=result.requested
  panel.hidden=!requested&&(a.billing||a.paid||!a.mail)
  state.textContent=requested?'You requested one email at '+a.email+' when paid access opens. No subscription was started by this request.':'Get one email at '+a.email+' when paid access opens. You can withdraw here at any time.'
  button.textContent=requested?'Withdraw request':'Email me when Professional opens'
 }
 button.onclick=async()=>{
  let saved
  await busy('launch-request','Saving…',async()=>{
   saved=await call('availability',{owner:a.accountToken,enabled:!requested})
  })
  if(saved){
   display(saved)
   if(!requested)msg('Your launch email request has been removed.')
  }
 }
 // An unavailable preference service must never block the trial or checkout.
 call('availability').then(display).catch(()=>{
  panel.hidden=false
  state.textContent='Reload to check your launch email preference.'
  button.hidden=true
 })
}

function showSchedule(){
 const show=canEmail&&$('enabled').checked
 $('brief-schedule').hidden=!show
 $('frequency').disabled=!show
}
function configureAlerts(a){
 accountToken=a.accountToken
 canEmail=Boolean(a.member&&a.mail&&a.email&&accountToken)
 $('consent').hidden=$('fast-consent').hidden=!canEmail
 $('priority').checked=canEmail&&!!a.alerts?.priority
 $('enabled').checked=canEmail&&a.alerts?.enabled===true
 $('frequency').value=a.alerts?.frequency==='weekly'?'weekly':'daily'
 $('enabled').onchange=showSchedule
 showSchedule()
 $('save').textContent=canEmail?'Save alert preferences':'Save on this device'
 $('delivery').textContent=canEmail?(a.trialEnds?'Trial alerts cover only your selected projects. ':'')+'Priority alerts are separate from your brief. You can unsubscribe at any time.':!a.mail?'Email delivery is unavailable. You can save filters on this device.':'Email alerts are available during a trial or paid membership with a verified email.'
}

async function loadChoices(a){
 let saved={}
 try{saved=labels(JSON.parse(localStorage.getItem(key)))}catch{}
 const trial=!$('trial').hidden
 const local={...saved,...labels({trade:a.trialTrade,city:a.trialCity}),...requested}
 // A link may suggest filters. It must never silently change an existing alert subscription.
 const preferences=canEmail&&a.alerts?labels(a.alerts):local
 const [layers,signals]=await Promise.all([call('layers').catch(()=>null),call('signals').catch(()=>null)])
 const choices={city:new Set(),trade:new Set()}
 const list=items=>Array.isArray(items)?items:[]
 for(const t of [...list(layers?.trades),...Object.keys(layers?.regional||{})])if(t&&validLabel(t))choices.trade.add(t)
 for(const c of list(layers?.cities))if(c?.city&&validLabel(c.city))choices.city.add(c.city)
 for(const record of list(signals?.records)){
  if(record?.trade&&validLabel(record.trade))choices.trade.add(record.trade)
  if(record?.city&&validLabel(record.city))for(const town of record.city.split(/\s*\/\s*/))if(town)choices.city.add(town)
 }
 if(!choices.trade.size||!choices.city.size){
  const failure='Some filters didn’t load. Reload your account before choosing projects.'
  $('filter-help').textContent=failure
  if(trial)$('trial-help').textContent=failure
  $('retry').hidden=false
  return
 }
 const changed=new Set()
 let generation=0,timer
 const fitBox=$('trial-count'),widen=$('widen-fit')
 function previewFit(missing){
  const request=++generation
  fitBox.hidden=true
  widen.hidden=true
  window.clearTimeout?.(timer)
  if(missing||!window.setTimeout)return
  const choice=filters('pick-')
  timer=window.setTimeout(async()=>{
   const note=$('trial-fit')
   if(request!==generation||working||leaving)return
   fitBox.hidden=false
   note.textContent='Checking current matches…'
   try{
    const fit=await call('trial-fit?'+new URLSearchParams(choice))
    if(request!==generation||working||leaving)return
    if(![fit.files,fit.matches,fit.dated,fit.possible].every(Number.isSafeInteger))throw Error()
    if(!fit.matches||fit.files<2){
     note.textContent='No trial set fits this selection right now. Try a wider area or another trade.'
     $('trial').disabled=true
    }else{
     const count=fit.matches===1?'1 match':fit.matches+' matches'
     const possible=fit.possible?' ('+fit.possible+' possible)':''
     const quotes=fit.dated===1?'1 file with a trade deadline':fit.dated?fit.dated+' files with trade deadlines':'No matching trade deadlines'
     const other=fit.files-fit.matches
     note.textContent=count+possible+' · '+quotes+'.'+(other?' Plus '+other+' other '+(other===1?'file':'files')+' outside this selection.':'')
    }
    if(choice.city&&(!fit.dated||fit.files>fit.matches)){
     widen.hidden=false
     widen.onclick=()=>{
      $('pick-city').value=''
      changed.add('city')
      trialReady()
      $('pick-city').focus()
     }
    }
   }catch{
    if(request===generation&&!leaving)note.textContent='Preview unavailable. We’ll check the selection again before your trial starts.'
   }
  },260)
 }
 // A stale link must not silently consume the one-time trial on an unrelated all-trades selection.
 function trialReady(){
  const missing=fields.some(k=>$('pick-'+k).value==='__choose__')
  $('trial-help').textContent=missing?'A filter is unavailable. Choose a replacement or select all to continue.':''
  $('trial-help').hidden=!missing
  $('trial').disabled=missing
  previewFit(missing)
 }
 for(const k of fields){
  const choicesForField=[...choices[k]].sort()
  const dropdown=$(k)
  for(const label of choicesForField)dropdown.add(new Option(label,label))
  if(preferences[k]&&!choices[k].has(preferences[k])&&canEmail&&a.alerts)dropdown.add(new Option(preferences[k],preferences[k]))
  dropdown.value=(choices[k].has(preferences[k])||canEmail&&a.alerts)?preferences[k]||'':''
  dropdown.disabled=false
  if(trial){
   const pick=$('pick-'+k)
   for(const label of choicesForField)pick.add(new Option(label,label))
   if(local[k]&&!choices[k].has(local[k])){
    const placeholder=new Option(k==='city'?'Choose an area':'Choose a trade','__choose__')
    placeholder.disabled=true
    pick.add(placeholder)
    pick.value=placeholder.value
   }else pick.value=local[k]||''
   pick.onchange=()=>{changed.add(k);trialReady()}
   pick.disabled=false
  }
  dropdown.onchange=()=>{
   if(trial&&!changed.has(k)){
    $('pick-'+k).value=choices[k].has(dropdown.value)?dropdown.value:''
    trialReady()
   }
   preview(true)
  }
 }
 $('filter-help').textContent='Choose an area and trade to find matching projects.'
 const mismatch=fields.some(k=>local[k]&&!choices[k].has(local[k]))
 if(mismatch)$('filter-help').textContent='A requested filter is no longer available. Check the area and trade below.'
 if(trial)trialReady()
 $('save').disabled=false
 function preview(changedFilters=false){
  const current=filters()
  $('watch').href=workURL(current)
  const email=[$('enabled').checked?($('frequency').value==='weekly'?'Weekly on Mondays':'Daily'):'',$('priority').checked?'Priority':''].filter(Boolean).join(' + ')
  const state=canEmail?email?email+' email selected':'Email off':'Device only'
  $('match-count').textContent=matching(current)+' · '+state
  if(!$('entry').hidden){
   if(changedFilters||!mismatch)requested=current
   $('login-match').hidden=!(requested.trade||requested.city)
   $('login-match').textContent='Your selection · '+matching(requested)
  }
 }
 $('enabled').onchange=()=>{showSchedule();preview()}
 $('frequency').onchange=$('priority').onchange=()=>preview()
 preview()
}

async function init(){
 const hash=new URLSearchParams(location.hash.slice(1))
 let verified=false
 if(hash.has('verify')){
  history.replaceState(null,'','/account')
  try{
   const result=await call('verify',{code:hash.get('verify')})
   if(!result.ok)throw Error('Sign in again to request a fresh link.')
   notifySession()
   verified=true
   requested=labels(result)
   returnTo=destination(result.returnTo)
   const selected=new URLSearchParams(requested)
   if(selected.size)history.replaceState(null,'','/account?'+selected)
  }catch(e){msg(e.message)}
 }
 let a=await call('account'),settling=false
 if(returnTo&&(a.email||a.owner||returnTo==='team'&&a.passkey))return navigate('/'+returnTo)
 if(!hash.has('verify')&&(params.has('success')||params.has('manage'))){
  if(a.email&&(a.billing||a.portalAvailable)){
   try{
    const result=await call('sync',{})
    a=await call('account')
    settling=!a.paid&&!['canceled','incomplete_expired'].includes(result.status)&&(params.has('success')||result.status!=='none')
    msg(billingMessage(result))
   }catch(e){settling=!a.paid;msg(e.message)}
  }else msg(a.email?'Billing is temporarily unavailable. Please check your account again shortly.':'Sign in with your purchase email to check your subscription.')
  history.replaceState(null,'','/account')
 }else if(params.has('sandbox'))msg(params.get('sandbox')==='success'?'You returned from sandbox checkout. Test payments never change live access.':'Sandbox checkout closed. No real payment was taken.')
 else if(params.has('expired'))msg('Your sign-in expired. Please sign in again.')
 else if(params.has('cancelled'))msg('Checkout closed. You can return when ready.')
 else if(params.has('access')&&!a.member)msg('The full workspace requires Professional access. You can still browse the free preview and the directory.')
 if(verified&&!a.email)msg('Your browser did not keep the sign-in session. Allow cookies and request a new link.')
 renderAccount(a,settling)
 configureAlerts(a)
 configureLaunch(a)
 const choices=loadChoices(a)
 if((requested.trade||requested.city)&&!$('entry').hidden){
  $('login-match').hidden=false
  $('login-match').textContent='Your selection · '+matching(requested)
 }
 if((requested.trade||requested.city)&&!$('profile').hidden)$('profile').querySelector('a').href=workURL(requested)
 if(requested.trade||requested.city)$('watch').href=workURL(requested)
 if(verified&&a.trialEligible&&$('notice').hidden)$('access').scrollIntoView({block:'start'})
 else if(['#filters','#professional','#entry','#access'].includes(location.hash)&&scrollY<10){
  const id=location.hash==='#entry'&&$('entry').hidden?(a.trialEligible?'access':'professional'):location.hash.slice(1)
  $(id).scrollIntoView({block:'start'})
 }
 await choices
}
$('retry').onclick=()=>location.reload()
$('filters').onsubmit=e=>{
 e.preventDefault()
 return busy('save','Saving…',async()=>{
  const selected=filters(),enabled=$('enabled').checked,priority=$('priority').checked
  const frequency=$('frequency').value
  if(canEmail)await call('alerts',{owner:accountToken,...selected,enabled,priority,...(enabled?{frequency}:{})})
  try{localStorage.setItem(key,JSON.stringify(selected))}catch{if(!canEmail)throw Error('Storage is unavailable. Use See matching projects to open these filters.')}
  if(!canEmail)return msg('Saved on this device. Select See matching projects to review your list.')
  if(!enabled)return msg(priority?'Priority alerts are on. Project briefs are off.':'Filters saved. Email alerts are off.')
  const brief=frequency==='weekly'?'Weekly briefs are on for Mondays.':'Daily alerts are on.'
  msg(brief+' Priority alerts are '+(priority?'on.':'off.'))
 })
}
let lastEmail='',sentAt=0
$('login').onsubmit=e=>{
 e.preventDefault()
 return busy('send-link','Sending…',async()=>{
  const email=$('email').value.trim().toLowerCase()
  if(Date.now()-sentAt<(email===lastEmail?90000:12000))return msg('Please wait a moment before requesting another link. Check your inbox and spam folder.')
  const source=$('acquisition-source').value
  const result=await call('login',{email,...requested,...(returnTo?{returnTo}:{}),...(source?{source}:{})})
  if(!result.ok)throw Error('Please check your email address and try again.')
  window.clearTerrivantEntry?.()
  lastEmail=email;sentAt=Date.now()
  msg('Check your inbox for a one-time link. It expires in ten minutes. If it hasn’t arrived, check your spam folder or try again in 90 seconds.')
 })
}
function notifySession(){
 window.clearTerrivantEntry?.()
 // Send no credentials or account details. Other tabs reload from the server.
 try{localStorage.setItem('terrivant.session-change',String(Date.now()))}catch{}
}
$('logout').onclick=()=>busy('logout','Signing out…',async()=>{
 await call('logout',{})
 notifySession()
 const next=new URLSearchParams({...requested,...(returnTo?{returnTo}:{})})
 navigate('/account'+(next.size?'?'+next:'')+'#entry')
})
$('trial').onclick=()=>busy('trial','Starting your trial…',async()=>{
 const pick=filters('pick-')
 try{
  const result=await call('trial',{confirm:true,...pick,owner:accountToken,reminder:!$('trial-notice').hidden&&$('reminder').checked})
  if(!result.trialEnds)throw Error('We couldn’t confirm your trial. Reload your account to check access.')
  notifySession()
  navigate(workURL(pick,'trial'))
 }catch(e){
  $('trial-help').hidden=false
  $('trial-help').textContent=e.message
  $('trial-help').scrollIntoView({block:'nearest'})
 }
})
$('refresh-billing').onclick=()=>navigate('/account?success=1')
const hosted=(url,host)=>{
 const target=new URL(url)
 if(target.origin!=='https://'+host||target.username||target.password)throw Error('We couldn’t open Stripe. Try again shortly.')
 navigate(target.href,false)
}
for(const k of ['checkout','portal'])$(k).onclick=()=>busy(k,'Opening Stripe…',async()=>{
 const {url}=await call(k,k==='checkout'?{plan:$('term').hidden?'month':$('interval').value}:{})
 hosted(url,k==='checkout'?'checkout.stripe.com':'billing.stripe.com')
})
let operation
$('session').onclick=()=>busy('session','Opening sandbox…',async()=>{
 if(!window.crypto?.randomUUID)throw Error('Open the secure site in an up-to-date browser to start a sandbox session.')
 operation??=window.crypto.randomUUID()
 const {url}=await call('sandbox-checkout',{operation})
 hosted(url,'checkout.stripe.com')
})
async function authenticate(step){
 try{
  const {options}=await call('passkey',{step})
  const credential=step==='register'
   ?await navigator.credentials.create({publicKey:PublicKeyCredential.parseCreationOptionsFromJSON(options)})
   :await navigator.credentials.get({publicKey:PublicKeyCredential.parseRequestOptionsFromJSON(options)})
  if(!credential)return msg('No passkey selected. You can continue browsing for free.')
  await call('passkey',{step:'finish',credential:credential.toJSON()})
  notifySession()
  navigate(returnTo==='team'?'/team':requested.trade||requested.city?workURL(requested):'/find-work')
 }catch(error){
  msg(error.name==='NotAllowedError'||error.name==='AbortError'?'Passkey sign-in was cancelled or timed out. You can try again.':
     error instanceof DOMException?'Your device couldn’t use a passkey. Try opening Terrivant in your main browser.':error.message)
 }
}
$('register').onclick=()=>busy('register','Creating profile…',()=>authenticate('register'))
$('signin').onclick=()=>busy('signin','Signing in…',()=>authenticate('login'))
init().catch(()=>{
 $('identity').textContent='Account temporarily unavailable.'
 $('retry').hidden=false
 msg('We couldn’t load your account. Please reload to try again.')
})
