(()=>{
 globalThis.addEventListener?.('storage',event=>{
  if(event.key==='terrivant.session-change')location.reload()
 })
 const nav=document.querySelector('.simple-nav')
 if(!nav)return
 const panel=nav.querySelector('details')
 const summary=panel?.querySelector('summary')
 if(panel&&summary){
  const collapse=()=>{panel.open=false}
  document.addEventListener('click',e=>{if(!panel.contains(e.target))collapse()})
  document.addEventListener('focusin',e=>{if(!panel.contains(e.target))collapse()})
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&panel.open){collapse();summary.focus()}
  })
  panel.querySelectorAll('a').forEach(a=>a.addEventListener('click',collapse))
 }
 function current(){
  const path=location.pathname.replace(/\.html$/,'')
  const params=new URL(location.href).searchParams
  const view=params.get('view')||'brief'
  const filter=params.get('filter')
  const links=[...nav.querySelectorAll('a')].map(a=>{
   const target=new URL(a.href)
   const matches=target.pathname===path&&(path!=='/find-work'||(target.searchParams.get('view')||'brief')===view)
   return {a,matches,scope:target.searchParams.get('filter')}
  })
  const active=filter&&links.some(link=>link.matches&&link.scope===filter)?filter:null
  for(const {a,matches,scope} of links){
   if(matches&&scope===active)a.setAttribute('aria-current','page')
   else a.removeAttribute('aria-current')
  }
 }
 current()
 document.addEventListener('work-view',current)
})()

;(()=>{
 const main=document.querySelector('main')
 if(!main)return
 main.id=main.id||'main'
 const skip=document.createElement('a')
 skip.className='skip-main';skip.href='#'+main.id;skip.textContent='Skip to content'
 main.tabIndex=-1;document.body.prepend(skip)
})()
