(()=>{
 const nav=document.querySelector('.simple-nav')
 if(!nav)return
 const panel=nav.querySelector('details')
 const summary=panel.querySelector('summary')
 const collapse=()=>{panel.open=false}
 document.addEventListener('click',e=>{if(!panel.contains(e.target))collapse()})
 document.addEventListener('focusin',e=>{if(!panel.contains(e.target))collapse()})
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&panel.open){collapse();summary.focus()}
 })
 panel.querySelectorAll('a').forEach(a=>a.addEventListener('click',collapse))
 function current(){
  const path=location.pathname.replace(/\.html$/,'')
  const view=new URL(location.href).searchParams.get('view')
  for(const a of nav.querySelectorAll('a')){
   const target=new URL(a.href)
   const own=a.pathname===path&&(path!=='/find-work'||(target.searchParams.get('view')===view&&(!target.searchParams.has('filter')||target.searchParams.get('filter')===new URL(location.href).searchParams.get('filter'))))
   if(own&&!(path==='/find-work'&&!a.search&&view==='saved'))a.setAttribute('aria-current','page')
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
