import {estimatePanel} from './estimate-panel.js'
import {classify} from './rank.js'

let active=null
function failure(node,text){
 node.textContent=text
 const a=document.createElement('a')
 a.href='/find-work?view=all&project='+encodeURIComponent(node.dataset.estimateId)
 a.textContent=' Open in Find Work →'
 node.append(a)
}
async function load(state){
 if(state.busy||document.hidden||state.node.closest('dialog:not([open])'))return
 state.busy=true
 const {node,id}=state
 try{
  const res=await fetch('/api/work?estimate='+encodeURIComponent(id),{cache:'no-store',signal:AbortSignal.timeout(18000)})
  if(!res.ok)throw Error()
  const {row}=await res.json()
  if(String(row?.id)!==id)throw Error()
  if(active!==state||!node.isConnected)return
  state.row=row
  draw(state)
 }catch{
  if(active===state){
   state.row=null
   failure(node,'Couldn’t verify the current estimate.')
  }
 }finally{state.busy=false}
}
function draw(state){
 const {row,node}=state
 if(!row||!node.isConnected||node.closest('dialog:not([open])'))return
 const r=classify(row)
 const mark=JSON.stringify([r.status,r.events,r.dateWarning,r.changes[0]?.at,r.boards.map(b=>b.checkedAt),r.catalogCheck?.at,r.catalogCheck?.status,r.fileChecked,r.fileIncomplete,r.review,r.trades,r.suggested,r.clues])
 if(state.mark===mark&&node.querySelector('.ep-title'))return
 state.mark=mark
 estimatePanel(node,r,node.dataset.trade||'')
}
function mounted(){
 const node=document.querySelector('[data-estimate-id]')
 if(node===active?.node)return
 active=null
 if(!node||!/^\d+$/.test(node.dataset.estimateId))return
 active={node,id:node.dataset.estimateId}
 node.textContent='Checking dates and documents…'
 load(active)
}
mounted()
new MutationObserver(records=>{
 if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches('[data-estimate-id]')||n.querySelector('[data-estimate-id]')))))mounted()
}).observe(document.body,{childList:true,subtree:true})
setInterval(()=>{if(active&&!document.hidden)draw(active)},60000)
setInterval(()=>{if(active)load(active)},300000)
document.addEventListener('visibilitychange',()=>{if(active&&!document.hidden){draw(active);load(active)}})
