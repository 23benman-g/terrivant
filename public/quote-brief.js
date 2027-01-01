// A contract clarification remains useful after a bid closes. Never present
// this walkthrough as an open opportunity or count it as a priced package.
const concrete={
 id:'ramps',label:'Concrete',title:'Measure FF curb ramps',area:'Berkeley · 27-11815-C',
 trades:['Concrete'],cities:['Berkeley'],
 change:'Addendum 1 clarified how Berkeley pays for a ramp. The concrete goes under sidewalk item 10. Curb and gutter directly in front go under item 11.',
 items:['Use Part D for quantities. The ramp drawings in Part H are not to scale.','Check items 6–9 for the applicable ramp case.','Carry front curb and gutter once, under item 11.'],
 links:[['Addendum 1, page 2','https://berkeleyca.gov/sites/default/files/27-11815-C_Addendum%201.pdf#page=2'],
        ['City bid documents','https://berkeleyca.gov/doing-business/working-city/bid-proposal-opportunities/fy-2027-measure-ff-curb-ramp-repair-project']]
}
const dateFormat=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',year:'numeric'})
const timeFormat=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'numeric',minute:'2-digit'})
const time=value=>timeFormat.format(new Date(value))+' PT'

export function availableBriefs(briefs,{trade,city,home=false},now=Date.now()){
 const active=(briefs||[]).filter(b=>b.expires>now&&Date.parse(b.quote)>now)
 if(home){
  const list=[...active,concrete]
  const preferred=trade==='Concrete'?concrete:list.find(b=>b.trades.includes(trade))
  return preferred?[preferred,...list.filter(b=>b!==preferred)]:list
 }
 return active.filter(b=>(!trade||b.trades.includes(trade))&&(!city||b.cities.includes(city)))
}

function add(parent,tag,cls,text){
 const node=document.createElement(tag)
 if(cls)node.className=cls
 if(text)node.textContent=text
 parent.append(node)
 return node
}

function draw(example,box,checked,trade){
 const part=document.createDocumentFragment()
 const left=add(part,'div','qb-main')
 add(left,'p','qb-location',example.area)
 add(left,'h2','',example.title)
 if(example.quote){
  const stamp=add(left,'div','qb-time')
  add(stamp,'strong','',example.buyer+(example.id==='santarosa'?' · Listed bid time':' · Quote before'))
  const when=add(stamp,'time','',dateFormat.format(new Date(example.quote))+' · '+time(example.quote))
  when.dateTime=example.quote
  if(example.opening)add(stamp,'span','','District bid opening · '+time(example.opening))
  if(example.timing)add(stamp,'span','',example.timing)
 }else{
  add(left,'p','qb-time','Addendum walkthrough · Dec 29, 2026. No subcontractor cutoff confirmed.')
 }
 add(left,'h3','',example.changeTitle||'What changed')
 add(left,'p','',example.change)
 const right=add(part,'div','qb-estimate')
 add(right,'h3','','What to include in your estimate')
 const scope=example.scope?.[trade]
 const items=scope&&example.id==='meters'&&trade==='Electrical'
  ?[scope,'Separate conduit, wire and device costs. Confirm who supplies the sensors.','Check the new bid form dated December 22 before carrying the total.']
  :scope?[scope,example.items[0],example.items[2]]:example.items
 for(const item of items){
  const label=add(right,'label')
  const input=add(label,'input')
  input.type='checkbox'
  const key=[example.id,example.quote,example.change,item].join('|')
  input.checked=checked.has(key)
  input.addEventListener('change',()=>input.checked?checked.add(key):checked.delete(key))
  add(label,'span','',item)
 }
 const footer=add(part,'div','qb-sources')
 for(const [name,url] of example.links){
  if(!/^https:\/\//i.test(url))continue
  const link=add(footer,'a','',name+' ↗')
  link.href=url
  link.target='_blank'
  link.rel='noopener noreferrer'
 }
 add(footer,'small','','Scope reviewed Dec 31, 2026 · Check the latest addenda.')
 box.replaceChildren(part)
}

// Reuse the active controls across Find Work's periodic result refresh.
// Checks stay in this tab only, separate from account and saved-bid data.
export function quotePanel(root){
 const checked=new Set()
 let last='',timer,selected='',previousTrade
 function render(briefs,opts){
  clearTimeout(timer)
  const list=opts.hidden?[]:availableBriefs(briefs,opts)
  const end=Math.min(...list.filter(b=>b.quote).map(b=>Math.min(b.expires,Date.parse(b.quote))))
  if(Number.isFinite(end))timer=setTimeout(opts.onExpire||(()=>render(briefs,opts)),Math.max(1,end-Date.now()+1))
  const signature=JSON.stringify([opts.trade,list.map(b=>[b.id,b.expires,b.quote,b.change])])
  if(signature===last)return
  last=signature
  if(previousTrade!==opts.trade)selected=''
  previousTrade=opts.trade
  root.hidden=!list.length
  root.replaceChildren()
  if(!list.length)return
  const bar=add(root,'div','qb-bar')
  const kicker=add(bar,'span','qb-kicker')
  const box=add(root,'div','qb-body')
  box.setAttribute('aria-live','polite')
  const choose=example=>{
   selected=example.id
   const other=opts.trade&&!example.trades.includes(opts.trade)
   kicker.textContent=opts.home?(other?'Free preview · Other trades':'Free preview'):'Public example · Outside your project files'
   for(const button of bar.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.value===selected))
   draw(example,box,checked,opts.trade)
  }
  if(list.length>1){
   const buttons=add(bar,'div','qb-buttons')
   buttons.setAttribute('role','group')
   buttons.setAttribute('aria-label','Estimate examples')
   for(const example of list){
    const button=add(buttons,'button','',example.label)
    button.type='button'
    button.value=example.id
    button.addEventListener('click',()=>choose(example))
   }
  }
  choose(list.find(b=>b.id===selected)||list[0])
 }
 return render
}
