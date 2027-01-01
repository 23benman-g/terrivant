import {classify} from './rank.js'
import {estimateModel,clock,web} from './estimate-model.js'

// Local, in-memory checks never change the user's My Bids records.
// Retire checked items when a revised document, deadline or scope arrives.
const done=new Map(),selected=new Map()
const esc=s=>String(s??'').replace(/[<>&"']/g,t=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[t]))
const source=(href,label)=>web(href)?'<a href="'+esc(web(href))+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a>':esc(label)
const list=(items,fn)=>items.map(fn).join('')
const timeRow=e=>'<div class="ep-time"><span>'+esc(e.label==='Bid due'?'Agency bid due':e.label)+'</span>'+source(e.url,clock(e.date))+'</div>'

export function handoff(row,m,checks,now){
 // Copy only the public scope snapshot. Never include workspace notes,
 // private invitations, lead contact details, or customer rates.
 const safeText=t=>String(t||'').replace(/\s+/g,' ').trim()
 const lines=[safeText(row.name),[row.city,row.ref,m.trade].map(safeText).filter(Boolean).join(' · '),
  'Terrivant snapshot · '+clock(new Date(now).toISOString()),'',m.action]
 if(m.warning)lines.push(m.warning)
 if(!m.quotes.length)lines.push(m.state)
 for(const e of [...m.quotes,...m.dates]){
  if(!clock(e.date)||Date.parse(e.date)<=now)continue
  lines.push((e.label==='Bid due'?'Agency bid due':safeText(e.label))+' · '+clock(e.date))
 }
 for(const receipt of m.receipts||[])lines.push('',...receipt.map(safeText))
 lines.push('',...m.lines,m.coverage)
 if(m.fileStatus)lines.push(m.fileStatus)
 lines.push('',m.basis)
 if(m.evidence)lines.push(m.evidence)
 lines.push(...m.items.map((s,i)=>(checks.has(i)?'[x] ':'[ ] ')+s))
 if(m.links.length)lines.push('',...m.links.map(([u,t])=>safeText(t)+' · '+web(u)))
 lines.push('','Check the issuer’s latest documents before submitting. This copy does not update.')
 return lines.join('\n')
}

export function estimatePanel(el,row,trade='',now=Date.now()){
 const pick=JSON.stringify([row.id,row.ref,row.source,trade])
 const key=selected.get(pick)||trade
 const m=estimateModel(row,key,now)
 const prior=done.get(pick+'|'+m.trade)
 const checks=prior?.signature===m.changeKey?prior.checks:new Set()
 const reset=prior&&prior.signature!==m.changeKey&&prior.checks.size>0
 done.set(pick+'|'+m.trade,{signature:m.changeKey,checks})
 const choices=m.choices.length>1?'<select aria-label="Estimate checklist trade">'+
  list(m.choices,t=>'<option'+(t===m.trade?' selected':'')+'>'+esc(t)+'</option>')+'</select>':'<strong>'+esc(m.trade)+'</strong>'
 const drawLinks=links=>list(links,([href,label])=>source(href,label))
 el.classList.add('estimate-panel')
 el.setAttribute('aria-label','Estimate and changes')
 el.innerHTML='<div class="ep-title"><h3>Estimate checklist</h3>'+choices+'</div>'+
  '<div class="ep-schedule">'+(m.quotes.length?list(m.quotes,timeRow):'<strong>'+esc(m.state)+'</strong>')+
  (m.warning?'<p class="ep-warn">'+esc(m.warning)+'</p>':'')+
  list(m.dates,timeRow)+(m.dayOnly?'<p>Listed date · '+esc(m.dayOnly)+' · Time unconfirmed</p>':'')+'</div>'+
  list(m.receipts,items=>'<div class="ep-proof"><strong>'+esc(items[0])+'</strong>'+list(items.slice(1),s=>'<p>'+esc(s)+'</p>')+'</div>')+
  '<p class="ep-next"><b>Next step</b> '+esc(m.action)+'</p>'+
  '<div class="ep-history"><h4>What changed</h4>'+(m.changeAt?'<small>'+esc(clock(m.changeAt))+'</small>':'')+
  list(m.lines,line=>'<p>'+esc(line)+'</p>')+
  (m.labels.length&&!m.lines.some(s=>m.labels.some(v=>s.includes(v)))?'<small>Issuer documents · '+esc(m.labels.join(', '))+'</small>':'')+
  '<div class="ep-links">'+drawLinks(m.links.slice(0,4))+'</div>'+
  (m.links.length>4?'<details><summary>More source documents ('+(m.links.length-4)+')</summary><div class="ep-links">'+drawLinks(m.links.slice(4))+'</div></details>':'')+
  '<small>'+esc(m.coverage)+'</small>'+(m.fileStatus?'<small>'+esc(m.fileStatus)+'</small>':'')+'</div>'+
  '<div class="ep-takeoff"><h4>What to include in your estimate</h4>'+
  '<p>'+esc(m.basis)+'</p>'+(m.evidence?'<p class="ep-evidence">'+esc(m.evidence)+'</p>':'')+
  (reset?'<p role="status">The project changed. Review these items again.</p>':'')+
  list(m.items,(item,i)=>'<label><input type="checkbox" '+(checks.has(i)?'checked':'')+'><span>'+esc(item)+'</span></label>')+
  '<div class="ep-tools"><button class="ep-copy" type="button">Copy estimate notes</button><span role="status" aria-live="polite"></span></div>'+
  '<small>Checks reset when the scope or dates change. Copy a snapshot to keep your work.</small></div>'
 const progress=el.querySelector('.ep-tools span')
 const count=()=>{progress.textContent=checks.size+' of '+m.items.length+' reviewed'}
 count()
 el.querySelector('.ep-copy').addEventListener('click',async()=>{
  const at=Date.now()
  const updated=classify(row,at)
  const live=estimateModel(updated,m.trade,at)
  if(m.changeKey!==live.changeKey){
   estimatePanel(el,updated,trade,at)
   el.querySelector('.ep-tools span').textContent='Schedule changed. Check the dates again.'
   return
  }
  const value=handoff(updated,live,checks,at)
  try{await navigator.clipboard.writeText(value);progress.textContent='Snapshot copied'}
  catch{
   let field=el.querySelector('.ep-text')
   if(!field){
    field=document.createElement('textarea')
    field.className='ep-text';field.readOnly=true
    field.setAttribute('aria-label','Estimate notes to copy')
    el.querySelector('.ep-tools').after(field)
   }
   field.value=value;field.focus();field.select()
   progress.textContent='Text selected. Copy manually.'
  }
 })
 el.querySelector('select')?.addEventListener('change',e=>{
  selected.set(pick,e.target.value)
  estimatePanel(el,row,trade)
  el.querySelector('select')?.focus({preventScroll:true})
 })
 el.querySelectorAll('input').forEach((box,i)=>box.addEventListener('change',()=>{
  if(box.checked)checks.add(i);else checks.delete(i)
  el.querySelector('.ep-text')?.remove()
  count()
 }))
}
export const chosenTrade=(row,trade)=>selected.get(JSON.stringify([row.id,row.ref,row.source,trade]))||trade
