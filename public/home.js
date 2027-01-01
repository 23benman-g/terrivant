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
  const options={cache:'no-store'}
  if(typeof AbortSignal!=='undefined'&&AbortSignal.timeout)options.signal=AbortSignal.timeout(15000)
  const r=await fetch('/api/'+path,options)
  if(!r.ok)throw Error()
  return r.json()
 }
 let account={},regional,showBrief,pricing,northPricing,northCounts
 const trade=$('trade'),scope=$('scope')
 function updateSelection(){
  const value=trade.value,query=value?'?'+new URLSearchParams({trade:value}):''
  const examples=$('examples')
  if(examples)examples.hidden=!!value
  document.querySelectorAll?.('.more-markets [data-area]')?.forEach(a=>{a.href='/map?'+new URLSearchParams({market:a.dataset.area,trade:value})})
  for(const id of ['north-link','view-north'])if($(id))$(id).href='/map?'+new URLSearchParams({market:'north',trade:value})
  if($('view-quotes')){
   $('view-quotes').href='/find-work?'+new URLSearchParams({view:'all',filter:'tradesonly',market:'north',from:'home',trade:value})
   const q=value&&northPricing?(northPricing.byTrade?.[value]?.count||0):value?null:northCounts?.quotes
   $('view-quotes').textContent=(q!=null?q+' ':'')+(value?value+' quote':'Trade and supply quote')+(q===1?' deadline':' deadlines')+' →'
  }
  if($('view-agency')){
   $('view-agency').href='/map?'+new URLSearchParams({market:'north',trade:value,kind:'agency'})
   $('view-agency').textContent=(value||!northCounts?'':northCounts.agency+' ')+'Agency bid deadlines →'
  }
  $('trade-map').href=$('map-link').href='/map'+query
  if(account.trialEnds){
   $('offer').href='/find-work?'+new URLSearchParams({view:'all',from:'trial',trade:account.trialTrade||'',city:account.trialCity||''})
  }else if(account.member){
   $('offer').href='/find-work?view=brief'
  }else{
   const anchor=account.mail&&!account.passkey&&!account.trialBlocked&&!account.trialUsed?(account.trialEligible?'#professional':'#entry'):''
   $('offer').href='/account'+query+anchor
  }
  showBrief?.()
  if(!regional)return
  const counts=regional[value]
  const matches=n=>n===1?' match':' matches'
  scope.textContent=!value?'':counts?'Mapped projects · '+counts.published+' published'+matches(counts.published)+' · '+counts.possible+' possible'+matches(counts.possible):'No mapped projects for this trade. Find work also checks public notices.'
  const matchesNow=pricing?.byTrade?.[value]
  if(value&&matchesNow)scope.textContent=matchesNow.count+' active deadline'+(matchesNow.count===1?'':'s')+' with '+value+' scope across California · '+matchesNow.week+' due in 7 days. '+scope.textContent
  const deadlines=$('deadlines')
  if(deadlines&&pricing){
   deadlines.textContent=value?(matchesNow?.count||0):pricing.cutoffs
   if($('deadline-label'))$('deadline-label').textContent=value?value+' deadlines':'California trade deadlines'
  }
  const lookup=deadlines?.closest?.('a')
  if(lookup)lookup.href='/find-work?'+new URLSearchParams({view:'all',filter:'tradesonly',from:'home',trade:value})
  scope.hidden=!value
 }
 trade.addEventListener('change',updateSelection)
 window.addEventListener('pageshow',updateSelection)
 read('layers').catch(()=>read('work')).then(({trades,regional:counts})=>{
  if(!Array.isArray(trades)||!trades.length)throw Error()
  for(const name of trades)trade.add(new Option(name,name))
  regional=counts
  updateSelection()
 }).catch(()=>{
  scope.textContent='Trade choices couldn’t load. Use Find work to browse all projects or reload to try again.'
  scope.hidden=false
 })
 read('health').then(h=>{
  $('total').textContent=h.active.toLocaleString('en-US')
  const at=Date.parse(h.monitorAt)
  if(!(at>Date.now()-86400000&&at<=Date.now()+60000))return
  if(!Number.isInteger(h.coverage.verifiedTradeCutoffs))return
  pricing=h.coverage.marketSummary?.total
  northPricing=h.coverage.marketSummary?.regions?.north
  $('deadlines').textContent=h.coverage.verifiedTradeCutoffs
  updateSelection()
  $('checks').textContent=h.healthy+' / '+h.scheduledSources
  $('updated').textContent='Checked '+new Date(at).toLocaleString('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' PT'
  $('snapshot').hidden=false
 }).catch(()=>{})
 if($('north-summary'))read('north-map').then(({counts,pricing:details})=>{
  if(!counts?.records)return
  northCounts=counts
  const mix=details?[details.published&&details.published+' published trade',details.supply&&details.supply+' supply only',details.lead&&details.lead+' calculated from a contractor’s lead time'].filter(Boolean).join(' · '):''
  $('north-summary').textContent=counts.records+' current records across the North Bay and nearby Lake County.'+(mix?' All trades · '+mix+'.':'')
  updateSelection()
 }).catch(()=>{})
 const preview=read('preview')
 Promise.all([import('./quote-brief.js'),preview.catch(()=>({}))]).then(([{quotePanel},d])=>{
  const panel=quotePanel($('quote-preview'))
  let latest=d.quoteBriefs,lastCheck=Date.now()
  showBrief=()=>panel(latest,{home:true,trade:trade.value})
  const verify=async()=>{
   if(document.hidden||Date.now()-lastCheck<60000)return
   lastCheck=Date.now()
   try{latest=(await read('preview')).quoteBriefs}catch{latest=[]}
   showBrief()
  }
  setInterval(verify,300000)
  showBrief()
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){showBrief();verify()}})
 }).catch(()=>{})
 preview.then(d=>{
  if(d.trial||d.full)$('samples-label').textContent=d.trial?'Your trial':'Professional'
  const cards=d.examples.slice(0,2).map(r=>{
   const a=document.createElement('a')
   a.href='/find-work?'+new URLSearchParams({view:'all',project:r.id})
   for(const [tag,label] of [['small',[r.city,r.ref].filter(Boolean).join(' · ')],['strong',r.name],['span','Open project →']]){
    const el=document.createElement(tag);el.textContent=label;a.append(el)
   }
   return a
  })
  if(cards.length&&d.examples.every(r=>r.id!=null))$('samples').replaceChildren(...cards)
 }).catch(()=>{})
 read('account').then(a=>{
  account=a
  updateSelection()
  if(a.member){
   $('availability').textContent=a.trialEnds?'Your seven-day trial includes up to '+(a.trialLimit||10)+' projects.':'Your Professional access is active.'
   $('offer').textContent=a.trialEnds?'View trial projects →':'Open today’s brief →'
   $('preview-label').textContent=a.trialEnds?'7-day trial · Up to '+(a.trialLimit||10)+' projects':'Professional access'
  }else if(a.mail&&!a.passkey&&!a.trialUsed&&!a.trialBlocked){
   $('availability').textContent='Explore up to '+(a.trialLimit||10)+' projects for seven days. No card or automatic renewal.'
   $('offer').textContent='Try 7 days free →'
  }else if(a.trialBlocked||a.trialUsed){
   $('availability').textContent='Trial already used. Sign in to your original account or review Professional.'
  }else if(a.billing)$('availability').textContent='Sign in with a work email to see your options.'
 }).catch(()=>{})
})()
