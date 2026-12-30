'use strict'
const $=id=>document.getElementById(id)
const elem=(tag,value='',style='')=>{
 const node=document.createElement(tag)
 node.textContent=value
 if(style)node.className=style
 return node
}
const btn=(text,run,style='link')=>{
 const b=elem('button',text,style)
 b.type='button'
 b.onclick=run
 return b
}
const row=(...nodes)=>{
 const div=elem('div','','line')
 div.append(...nodes)
 return div
}
const fill=(el,values,selected)=>{
 el.replaceChildren(...values.map(([value,label])=>new Option(label,String(value))))
 if(selected!=null)el.value=String(selected)
}
const pacific=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Los_Angeles'})
const displayDate=iso=>new Date(iso+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
const localDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'})
const today=()=>localDate.format(new Date())
const params=new URLSearchParams(location.search)
const token=new URLSearchParams(location.hash.slice(1)).get('join')||''
let invitation=/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(token)?token.split('.'):null
let projectId=/^\d{1,6}$/.test(params.get('project'))?Number(params.get('project')):null
let state,board,editing,choices,busy=false
const notify=(text='',scroll=false)=>{
 const id=$('editor').open?'error':'notice'
 $(id).textContent=text
 $(id).hidden=!text
 if(scroll&&text)$(id).scrollIntoView({block:'nearest'})
}
function hideSecret(){
 $('secret').value=''
 $('link').hidden=true
}
function clear(){
 if($('editor').open)$('editor').close()
 $('editor').style.visibility=''
 $('private').hidden=true
 for(const id of ['tasks','members','pending','events','log','projects','boards','title','people','assignee','current'])$(id).replaceChildren()
 for(const f of document.forms)f.reset()
 $('code').value=''
 $('copied').textContent=''
 hideSecret()
 state=board=editing=choices=null
}
async function api(payload){
 const r=await fetch('/api/team',{cache:'no-store',...(payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})})
  .catch(()=>{throw Error('Could not reach Terrivant. Check your connection and try again.')})
 if(r.status===401||r.status===403&&!payload){
  clear()
  $('guest').hidden=false
  throw Error('Sign in to open your team board or get your team code.')
 }
 const result=await r.json().catch(()=>{throw Error('Could not confirm the board status. Refresh and try again.')})
 if(!r.ok){
  if(r.status===403&&payload&&payload.action!=='accept'){clear();location.reload()}
  throw Error(result.error||'Refresh and try again.')
 }
 return result
}
async function run(action){
 if(busy)return
 busy=true
 const controls=Array.from(document.querySelectorAll('main button:not(:disabled),#boards'))
 for(const el of controls)el.disabled=true
 try{
  $('retry').hidden=true
  notify()
  await action()
 }catch(e){
  if(!state&&$('guest').hidden)$('retry').hidden=false
  notify(e.message||'Could not reach the server. Refresh to retry.',true)
 }finally{
  for(const el of controls)el.disabled=false
  busy=false
 }
}
function person(id){
 const m=board.members.find(x=>x.id===id)
 return m?m.name+(id===board.me?' (you)':''):'Unassigned'
}
function logEntries(id,history){
 $(id).replaceChildren(...history.map(h=>{
  const item=elem('li')
  item.append(elem('b',h.person),document.createTextNode(' · '+h.message))
  if(h.note)item.append(elem('p',h.note))
  item.append(elem('small',pacific.format(h.at)+' PT'))
  return item
 }))
}
const active=t=>!['Submitted','Won','Passed'].includes(t.stage)
const overdue=t=>active(t)&&t.due&&t.due<today()
function renderTasks(){
 const assignee=$('people').value,stage=$('status').value
 const tasks=board.tasks.filter(t=>(assignee==='all'||t.assignee===assignee)&&(!stage||stage===t.stage))
 tasks.sort((a,b)=>Number(active(b))-Number(active(a))||(a.due||'z').localeCompare(b.due||'z')||b.at-a.at)
 $('tasks').replaceChildren(...tasks.map(t=>{
  const box=elem('div','','task')
  const link=elem(state.full?'a':'span',t.title)
  link.href='/app?project='+t.project
  const h=elem('h3')
  h.append(link)
  const due=t.due?(overdue(t)?'Overdue · ':'Follow up · ')+displayDate(t.due):'No follow-up date'
  const byline=row(elem('span',t.city),elem('span',t.stage),elem(overdue(t)?'strong':'span',due))
  box.append(byline,h,elem('p',t.next))
  const latest=t.latestNote
  if(latest)box.append(elem('p',latest.person+' · '+latest.note,'memo'))
  const actions=row(btn('Update',()=>edit(t.project),''),elem('span',person(t.assignee)))
  if(board.admin)actions.append(btn('Remove',()=>{
   if(confirm('Remove this project from the board? Recent activity will remain visible.'))change({action:'archive',project:t.project},'Project removed.')
  }))
  box.append(actions)
  return box
 }))
 if(!tasks.length){
  $('tasks').append(elem('p',board.tasks.length?'No assignments match these filters.':state.full?'Nothing assigned yet. Add a project to give someone a next step.':'Nothing assigned yet. A Professional member can add a project for you to work on.','empty'))
 }
}
function renderBoard(id){
 const previous=board?.id
 board=state.boards.find(b=>b.id===id)||state.boards[0]
 $('private').hidden=false
 $('join').hidden=!invitation
 $('code').value=state.code
 $('codeInfo').open=!state.full&&!board&&!invitation
 $('new').hidden=!state.full
 $('starter').hidden=!state.full||!!board||!$('join').hidden
 $('board').hidden=!board
 if(!board)return
 $('choose').hidden=state.boards.length===1
 $('title').hidden=state.boards.length>1
 $('title').textContent=board.name
 fill($('boards'),state.boards.map(b=>[b.id,b.name+(b.admin?' · Owner':'')]),board.id)
 const metrics=[[board.tasks.filter(active).length,'In progress'],[board.tasks.filter(t=>active(t)&&t.assignee===board.me).length,'Assigned to me'],[board.tasks.filter(overdue).length,'Overdue']]
 $('metrics').replaceChildren(...metrics.map(([n,label])=>{
  const span=elem('span',label)
  span.prepend(elem('strong',n))
  return span
 }))
 const names=board.members.map(m=>[m.id,person(m.id)])
 const sameBoard=board.id===previous
 const assignee=$('people').value,stage=$('status').value
 fill($('people'),[['all','Everyone'],['','Unassigned'],...names],sameBoard&&(assignee===''||board.members.some(m=>m.id===assignee))?assignee:'all')
 fill($('assignee'),[['','Unassigned'],...names])
 fill($('status'),[['','All stages'],...state.stages.map(s=>[s,s])],sameBoard&&state.stages.includes(stage)?stage:'')
 fill($('stage'),state.stages.map(s=>[s,s]))
 $('retention').textContent=state.full?'Last 100 team updates, including removed projects. Times are Pacific.':'Recent updates for shared projects. Times are Pacific.'
 $('seats').textContent=board.members.length+' of '+state.seats+' members'+(board.admin?' · '+board.invites.length+' pending':'')
 $('members').replaceChildren(...board.members.map(m=>{
  const item=elem('li')
  item.append(elem('span',person(m.id)+(m.owner?' · Owner':'')))
  const self=board.me===m.id
  if(!m.owner&&(board.admin||self))item.append(btn(self?'Leave':'Remove',()=>{
   if(confirm(self?'Leave this board? Your assignments will become unassigned.':'Remove this person and clear their assignments?'))change({action:'remove',target:m.id},self?'You left the board.':'Member removed.')
  }))
  return item
 }))
 $('access').hidden=!board.admin
 $('start').hidden=!state.full||state.boards.some(b=>b.admin)
 $('invite').hidden=board.invites.length+board.members.length>=state.seats
 $('pending').replaceChildren(...board.invites.map(i=>{
  const item=elem('li'),info=elem('span',i.email)
  info.append(elem('small','Expires '+pacific.format(i.expires)+' PT'))
  item.append(info,btn('Revoke',()=>{
   if(confirm('Withdraw this invitation?'))change({action:'revoke',target:i.id},'Invitation withdrawn.')
  }))
  return item
 }))
 renderTasks()
 logEntries('events',board.history)
}
async function load(id){
 state=await api()
 state.projects.sort((a,b)=>a.name.localeCompare(b.name))
 $('guest').hidden=true
 if(location.hash.startsWith('#join='))history.replaceState(null,'',location.pathname+location.search)
 renderBoard(id)
 if(board&&projectId!==null){
  const id=projectId
  projectId=null
  history.replaceState(null,'','/team')
  edit(id)
 }
}
function change(payload,success){
 run(async()=>{
  const result=await api({actor:state.actor,board:board?.id,version:board?.version,...payload})
  if(payload.action==='accept'){invitation=null;$('join').hidden=true}
  if($('editor').open)$('editor').close()
  hideSecret()
  $('invite').reset()
  // The write is complete even if the subsequent read fails. Keep a new invite available once.
  let refreshed=true
  try{await load(result.board)}catch(e){
   if(!state)throw e
   refreshed=false
   notify(success+' Reload to see the latest board.',true)
  }
  if(result.secret&&board?.id===result.board&&board.admin){
   $('secret').value=location.origin+'/team#join='+result.board+'.'+result.secret
   $('instructions').textContent='Share this link directly with the invited member. No email was sent. This link appears only once.'
   $('link').hidden=false
   $('link').scrollIntoView({block:'center'})
  }else if(refreshed&&!$('editor').open)notify(success,true)
 })
}
function listProjects(){
 const query=$('search').value.toLowerCase().trim()
 const results=choices.filter(p=>(p.name+' '+p.city).toLowerCase().includes(query))
 fill($('projects'),[['',results.length?'Choose a project':'No projects match'],...results.map(p=>[p.id,p.city+' · '+p.name])])
 if(query&&results.length===1)$('projects').value=results[0].id
}
function edit(id){
 editing=board.tasks.find(t=>t.project===id)
 const project=state.projects.find(p=>p.id===id)
 if(!state.full&&!editing)return notify('Only a Professional member can add a new project.',true)
 if(id!=null&&!project&&!editing)return notify('This project is no longer available.',true)
 $('changes').reset()
 $('editTitle').textContent=editing?'Update project':'Add project'
 $('pick').hidden=!!editing
 $('projects').disabled=!!editing
 $('current').textContent=editing?editing.title+' · '+editing.city:''
 $('history').hidden=!editing
 $('history').open=false
 $('error').hidden=true
 if(editing){
  for(const k of ['assignee','due','next','stage'])$(k).value=editing[k]
  logEntries('log',board.history.filter(h=>h.project===editing.project))
 }else{
  const used=new Set(board.tasks.map(t=>t.project))
  choices=state.projects.filter(p=>!used.has(p.id))
  listProjects()
  if(project)$('projects').value=String(id)
  $('assignee').value=board.me
 }
 $('editor').showModal()
 $('editor').scrollTop=0
 if(editing||project)$('next').focus({preventScroll:true})
 else $('search').focus({preventScroll:true})
}
$('search').oninput=listProjects
$('retry').onclick=()=>run(()=>load())
$('people').onchange=$('status').onchange=renderTasks
$('boards').onchange=e=>{hideSecret();renderBoard(e.target.value)}
$('new').onclick=()=>edit()
$('start').onclick=()=>{$('starter').hidden=false;$('create').elements.namedItem('name').focus()}
$('refresh').onclick=()=>run(async()=>{hideSecret();await load(board.id);notify('Board refreshed.',true)})
$('hide').onclick=hideSecret
$('close').onclick=()=>$('editor').close()
$('copyCode').onclick=async()=>{
 try{await navigator.clipboard.writeText($('code').value);$('copied').textContent='Code copied.'}
 catch{$('code').select();$('copied').textContent='Copy the selected code.'}
}
$('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText($('secret').value);$('instructions').textContent='Copied. Share it only with the intended member.'}
 catch{$('secret').select();$('instructions').textContent='Copy the selected link and share it privately.'}
}
for(const [action,success] of [['create','Team board created.'],['invite','Invitation created.'],['accept','You joined the team.'],['changes','Project saved.']]){
 $(action).onsubmit=e=>{
  e.preventDefault()
  const fields=Object.fromEntries(new FormData(e.target))
  if(action==='accept')change({action,...fields,board:invitation[0],secret:invitation[1]},success)
  else if(action==='changes')change({action:'save',...fields,project:editing?.project??Number(fields.project)},success)
  else change({action,...fields},success)
 }
}
window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#join='))location.reload()})
window.addEventListener('pagehide',clear)
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
document.addEventListener('visibilitychange',async()=>{
 if(document.hidden){$('private').hidden=true;$('editor').style.visibility='hidden';return}
 if(!state||busy){if(state)$('private').hidden=false;$('editor').style.visibility='';return}
 // Check membership again after a tab switch, including logout in another tab.
 try{
  const latest=await api()
  const current=latest.boards.find(b=>b.id===board?.id)
  if(document.hidden)return
  $('editor').style.visibility=''
  if(latest.actor!==state.actor||latest.full!==state.full||(board&&!current)){clear();location.reload();return}
  $('private').hidden=false
  if(board&&current.version!==board.version){
   if($('editor').open)notify('The team updated this board. Close the editor and refresh before saving.',true)
   else{state=latest;hideSecret();renderBoard(board.id)}
  }
 }catch(e){clear();$('retry').hidden=!$('guest').hidden;notify(e.message)}
})
run(()=>load())
