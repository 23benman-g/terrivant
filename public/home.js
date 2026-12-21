(()=>{
 const $=id=>document.getElementById(id)
 const params=new URLSearchParams(location.search)
 if(params.has('trade')){location.replace('/map'+location.search);return}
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
  $('deadlines').textContent=h.coverage.catalogCutoffs+h.coverage.boardCutoffs
  $('checks').textContent=h.healthy+' / '+h.scheduledSources
  $('updated').textContent='Checked '+new Date(at).toLocaleString('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' PT'
  $('snapshot').hidden=false
 }).catch(()=>{})
 read('preview').then(d=>{
  const cards=d.examples.map(r=>{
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
   $('availability').textContent='You already have access.'
   $('offer').href='/find-work?view=brief';$('offer').textContent='Open today’s brief →'
  }else if(a.mail&&!a.passkey&&!a.trialUsed){
   $('availability').textContent='Try seven days with a verified email. No card or automatic renewal.'
   $('offer').textContent='Explore the free trial →'
  }else if(a.billing)$('availability').textContent='Sign in with a work email to see your options.'
 }).catch(()=>{})
})()
