(()=>{
 const $=id=>document.getElementById(id)
 const params=new URLSearchParams(location.search)
 if(params.has('trade')||params.has('city')||params.has('layer')){location.replace('/map'+location.search);return}
 const demo=$('demo')
 const watch=$('watch-demo')
 const video=demo.querySelector('video')
 watch.addEventListener('click',event=>{
  if(!demo.showModal||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return
  event.preventDefault()
  $('demo-error').hidden=true
  demo.showModal()
  // Keep playback inside the tap gesture for mobile browsers.
  video.src=watch.href
  video.play().catch(()=>{}) // Native controls remain usable if playback is blocked.
 })
 video.addEventListener('error',()=>{
  if(demo.open)$('demo-error').hidden=false
 })
 demo.querySelector('button').addEventListener('click',()=>demo.close())
 demo.addEventListener('click',event=>{
  if(event.target===demo)demo.close()
 })
 demo.addEventListener('close',()=>{
  if(demo.open)return
  video.pause()
  video.removeAttribute('src')
  video.load()
  watch.focus({preventScroll:true})
 })
 const read=async path=>{
  const r=await fetch('/api/'+path,{cache:'no-store',signal:AbortSignal.timeout(15000)})
  if(!r.ok)throw Error()
  return r.json()
 }
 read('layers').then(({trades})=>{
  for(const name of trades)$('trade').add(new Option(name,name))
 }).catch(()=>{})
 read('health').then(h=>{
  $('total').textContent=h.active.toLocaleString('en-US')
  const at=Date.parse(h.monitorAt)
  if(!(at>Date.now()-86400000&&at<=Date.now()+60000))return
  if(!Number.isInteger(h.coverage.verifiedTradeCutoffs))return
  $('deadlines').textContent=h.coverage.verifiedTradeCutoffs
  $('checks').textContent=h.healthy+' / '+h.scheduledSources
  $('updated').textContent='Checked '+new Date(at).toLocaleString('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' PT'
  $('snapshot').hidden=false
 }).catch(()=>{})
 read('preview').then(d=>{
  const cards=d.examples.slice(0,2).map(r=>{
   const a=document.createElement('a')
   a.href='/find-work?'+new URLSearchParams({view:'all',project:r.id})
   for(const [tag,label] of [['small',r.city+' · '+r.ref],['strong',r.name],['span','Open project →']]){
    const el=document.createElement(tag);el.textContent=label;a.append(el)
   }
   return a
  })
  if(cards.length&&d.examples.every(r=>r.id!=null))$('samples').replaceChildren(...cards)
 }).catch(()=>{})
 read('account').then(a=>{
  if(a.member){
   $('availability').textContent=a.trialEnds?'Your seven-day trial includes up to '+(a.trialLimit||10)+' projects.':'Your Professional access is active.'
   $('offer').href=a.trialEnds?'/find-work?view=all&from=trial':'/find-work?view=brief'
   $('offer').textContent=a.trialEnds?'View trial projects →':'Open today’s brief →'
   if(a.trialEnds)$('trade').closest('form').parentElement.querySelector('.fine').textContent='7-day trial · Up to '+(a.trialLimit||10)+' projects'
  }else if(a.mail&&!a.passkey&&!a.trialUsed&&!a.trialBlocked){
   $('availability').textContent='Explore up to '+(a.trialLimit||10)+' projects for seven days. No card or automatic renewal.'
   $('offer').textContent='Explore the free trial →'
   $('offer').href=a.trialEligible?'/account#professional':'/account#entry'
  }else if(a.trialBlocked||a.trialUsed){
   $('availability').textContent='Trial already used. Sign in to your original account or review Professional.'
  }else if(a.billing)$('availability').textContent='Sign in with a work email to see your options.'
 }).catch(()=>{})
})()
