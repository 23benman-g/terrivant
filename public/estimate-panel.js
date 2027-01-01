import {estimateModel,clock,web} from './estimate-model.js'

// Local, in-memory checks never change the user's My Bids records.
// Retire checked items when a revised document, deadline or scope arrives.
const done=new Map(),selected=new Map()
const esc=s=>String(s??'').replace(/[<>&"']/g,t=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[t]))
const source=(href,label)=>web(href)?'<a href="'+esc(web(href))+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a>':esc(label)
const list=(items,fn)=>items.map(fn).join('')
const timeRow=e=>'<div class="ep-time"><span>'+esc(e.label==='Bid due'?'Agency bid due':e.label)+'</span>'+source(e.url,clock(e.date))+'</div>'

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
  '<div class="ep-history"><h4>What changed</h4>'+(m.changeAt?'<small>'+esc(clock(m.changeAt))+'</small>':'')+
  list(m.lines,line=>'<p>'+esc(line)+'</p>')+
  (m.labels.length&&!m.lines.some(s=>m.labels.some(v=>s.includes(v)))?'<small>Latest listing · '+esc(m.labels.join(', '))+'</small>':'')+
  '<div class="ep-links">'+drawLinks(m.links.slice(0,4))+'</div>'+
  (m.links.length>4?'<details><summary>More source documents ('+(m.links.length-4)+')</summary><div class="ep-links">'+drawLinks(m.links.slice(4))+'</div></details>':'')+
  '<small>'+esc(m.coverage)+'</small></div>'+
  '<div class="ep-takeoff"><h4>What to include in your estimate</h4>'+
  '<p>'+esc(m.basis)+'</p>'+(m.evidence?'<p class="ep-evidence">'+esc(m.evidence)+'</p>':'')+
  (reset?'<p role="status">The project changed. Review these items again.</p>':'')+
  list(m.items,(item,i)=>'<label><input type="checkbox" '+(checks.has(i)?'checked':'')+'><span>'+esc(item)+'</span></label>')+
  '<small>Checks stay on this page and reset when the scope or dates change.</small></div>'
 el.querySelector('select')?.addEventListener('change',e=>{
  selected.set(pick,e.target.value)
  estimatePanel(el,row,trade)
  el.querySelector('select')?.focus({preventScroll:true})
 })
 el.querySelectorAll('input').forEach((box,i)=>box.addEventListener('change',()=>box.checked?checks.add(i):checks.delete(i)))
}
export const chosenTrade=(row,trade)=>selected.get(JSON.stringify([row.id,row.ref,row.source,trade]))||trade
