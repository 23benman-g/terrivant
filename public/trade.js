import {availableBriefs} from './quote-brief.js'
const timeZone='America/Los_Angeles'
const day=new Intl.DateTimeFormat('en-US',{timeZone,month:'short',day:'numeric',year:'numeric'})
const clock=new Intl.DateTimeFormat('en-US',{timeZone,hour:'numeric',minute:'2-digit'})
const isoDay=new Intl.DateTimeFormat('sv-SE',{timeZone,dateStyle:'short'})
const moment=value=>day.format(new Date(value))+' · '+clock.format(new Date(value))+' PT'
const mep=['Electrical','HVAC','Plumbing']

// Never substitute a different trade or neighbouring market just to show a card.
export function selection(list,trade,now=Date.now()){
 const ids=trade==='Fencing'?['santarosa']:trade==='Concrete'?['kennedy','santarosa']:['meters','kennedy']
 if(!Array.isArray(list))return []
 return availableBriefs(list.filter(b=>b&&ids.includes(b.id)&&Array.isArray(b.trades)&&Array.isArray(b.links)),{trade},now)
}
export function upcoming(brief,trade,now=Date.now()){
 return (brief?.milestones||[]).filter(m=>(m.kind!=='eligibility'||mep.includes(trade))&&
  (m.at.length===10?m.at>=isoDay.format(now):Date.parse(m.at)>now))
}
const focus={
 'Traffic control':'Check the work windows for Walnut Creek, El Sobrante, Richmond and Crockett. Confirm the approval schedule and who supplies dedicated flaggers at each site.',
 'Striping':'Separate temporary markings from the final layout at each meter site. Check maintenance and abrasive removal against section 01 55 26.',
 'Paving':'A&B lists asphalt concrete paving. Break out mobilizations by work area and verify the pavement repair limits at each site.'
}
function add(parent,name,cls,copy){
 const el=document.createElement(name)
 if(cls)el.className=cls
 if(copy)el.textContent=copy
 parent.append(el)
 return el
}
function draw(b,trade,root){
 const left=add(root,'div','brief-text')
 add(left,'p','eyebrow',b.area)
 add(left,'h2','',b.title)
 add(left,'p','focus',b.scope?.[trade]||focus[trade]||b.items[0])
 add(left,'p','change',b.change)
 const right=add(root,'div','brief-time')
 add(right,'p','cutoff',b.buyer+(b.id==='santarosa'?' · Listed bid time':' · Submit your quote before'))
 add(right,'time','',moment(b.quote)).dateTime=b.quote
 if(b.opening)add(right,'p','agency','District opening · '+clock.format(new Date(b.opening))+' PT')
 add(right,'p','route',b.id==='kennedy'&&!mep.includes(trade)?
  'Submit through BuildingConnected. Check the project labor agreement, registration and pricing breakdown by building.':b.timing)
 const dates=upcoming(b,trade)
 if(dates.length){
  const times=add(right,'dl','deadlines')
  for(const m of dates){
   const instant=m.at.length===10?new Date(m.at+'T12:00:00Z'):new Date(m.at)
   const label=day.format(instant).split(',')[0]+(m.at.length===10?'':' · '+clock.format(instant)+' PT')
   add(times,'dt','',label)
   add(times,'dd','',m.label)
  }
 }
 const sources=add(root,'div','sources')
 for(const [name,url] of b.links){
  if(!/^https:\/\//i.test(url))continue
  const link=add(sources,'a','',name+' ↗')
  link.href=url;link.target='_blank';link.rel='noopener noreferrer'
 }
}
async function init(){
 const $=id=>document.getElementById(id)
 const trade=document.body.dataset.trade,box=$('quote'),choices=$('cases'),state=$('state')
 const print=$('print')
 let list=[],chosen='',timer,version='',request=0
 const clearChecks=()=>document.querySelectorAll('.checks input').forEach(c=>c.checked=false)
 function refresh(){
  clearTimeout(timer)
  const now=Date.now()
  $('as-of').textContent='Printed '+moment(now)
  const rows=selection(list,trade,now)
  const current=rows.find(b=>b.id===chosen)||rows[0]
  if(chosen&&chosen!==current?.id)clearChecks()
  chosen=current?.id||''
  state.hidden=!!current
  box.hidden=!current
  choices.hidden=rows.length<2
  if(!current){
   version=''
   choices.replaceChildren();box.replaceChildren()
   return
  }
  const times=upcoming(current,trade,now)
  const next=Math.min(...rows.flatMap(b=>[b.expires,Date.parse(b.quote)]),...times.filter(m=>m.at.length>10).map(m=>Date.parse(m.at)),now+60000)
  timer=setTimeout(refresh,Math.max(10,next-now+1))
  const signature=JSON.stringify([current,times,rows.map(b=>b.id)])
  if(signature===version)return
  version=signature
  if([...choices.children].map(x=>x.value).join()!==rows.map(b=>b.id).join()){
   choices.replaceChildren()
   for(const b of rows){
    const button=add(choices,'button','',b.label)
    button.type='button';button.value=b.id
    button.onclick=()=>{
     if(chosen!==b.id)clearChecks()
     chosen=b.id;refresh()
    }
   }
  }
  for(const button of choices.children)button.setAttribute('aria-pressed',String(button.value===chosen))
  const frag=document.createDocumentFragment()
  draw(current,trade,frag)
  box.replaceChildren(frag)
 }
 async function load(){
  const order=++request
  try{
   const response=await fetch('/api/preview',{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000)})
   if(!response.ok)throw Error()
   const {quoteBriefs}=await response.json()
   if(order!==request)return
   list=quoteBriefs||[]
  }catch{
   if(order!==request)return
   list=[]
  }
  refresh()
 }
 print.hidden=false
 print.onclick=()=>{refresh();window.print()}
 window.addEventListener('beforeprint',refresh)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){refresh();load()}})
 window.addEventListener('pageshow',event=>{if(event.persisted){refresh();load()}})
 await load()
}
if(typeof document!=='undefined')init()
