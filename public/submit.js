import {datePT,day} from './rank.js'
const el=id=>document.getElementById(id),form=el('send'),notice=el('notice')
let owner,working=false
const template=el('blank-template'),draft=el('filled-template')
const validEmail=value=>/^[\w.+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value)
function publicNotice(value){
 try{
  const url=new URL(value)
  const privateKey=/(?:token|signature|password|authorization|^auth$|access[_-]?key|x-amz-|^sig$)/i
  return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&
   /^([\w-]+\.)+[a-z]{2,}$/i.test(url.hostname)&&!/\.(local|internal|localhost)$/i.test(url.hostname)&&
   ![...url.searchParams.keys(),...new URLSearchParams(url.hash.slice(1)).keys()].some(key=>privateKey.test(key))
 }catch{return false}
}
// Only map the nine public fields in our worksheet. Session and consent stay separate.
const columns=['company','title','city','trade','scope','due','url','person','email']
function worksheetFields(value){
 const labels=template.value.split('\n').map(line=>line.split(':')[0].trim().toLowerCase())
 const fields=new Map()
 for(const line of value.split(/\r?\n/)){
  if(!line.trim())continue
  const split=line.indexOf(':'),name=columns[labels.indexOf(line.slice(0,split).trim().toLowerCase())]
  if(split<1||!name||fields.has(name))return null
  fields.set(name,line.slice(split+1).trim())
 }
 return fields
}
function fill(){
 if(!owner||working||form.hidden)return
 const status=el('fill-status'),fields=worksheetFields(draft.value)
 if(!fields?.size){
  status.textContent='Use the blank template labels once each, with one field per line.'
  return
 }
 deadlines()
 let count=0
 const skipped=[],preserved=[]
 for(const [name,value] of fields){
  const input=form.elements[name]
  if(!value)continue
  if(input.value){
   if(input.value!==value)preserved.push(name)
   continue
  }
  let next=value
  if(name==='city'||name==='trade')next=[...input.options].find(o=>o.value.toLowerCase()===value.toLowerCase())?.value
  if(name==='due'){
   next=value.replace(' ','T')
   if(!validCutoff(next))next=''
  }
  if(!next||/[<>\x00-\x1f]/.test(next)||(input.maxLength>0&&next.length>input.maxLength)||
    (name==='url'&&!publicNotice(next))||
    (name==='email'&&!validEmail(next))){
   skipped.push(name)
   continue
  }
  input.value=next
  if(!input.value){skipped.push(name);continue}
  input.setCustomValidity('')
  count++
 }
 if(count||preserved.length)form.elements.confirm.checked=false
 const names=keys=>keys.map(name=>({due:'quote cutoff',url:'public URL',person:'estimating contact',title:'project and package'})[name]||name).join(', ')
 status.textContent=(count?'Filled '+count+(count===1?' field.':' fields.'):'No empty fields matched.')+
  (skipped.length?' Enter '+names(skipped)+' in the form.':'')+
  (preserved.length?' Kept your existing '+names(preserved)+'.':'')+
  ' Review the form below. Nothing has been submitted.'
 if(count&&!skipped.length&&!preserved.length)draft.value=''
}
if(template&&draft){
 const copy=el('copy-template')
 copy.hidden=false
 copy.onclick=async()=>{
  const status=el('copy-status')
  try{
   await navigator.clipboard.writeText(template.value)
   status.textContent=owner?'Copied. Fill it in, then paste it under Your trade package.':'Copied. Fill it in, then paste it after signing in.'
  }catch{
   el('worksheet').open=true
   template.focus()
   template.select()
   status.textContent='Use Copy on the selected template below.'
  }
 }
 el('fill').onclick=fill
 draft.oninput=()=>{el('fill-status').textContent=''}
}
function clearPrivateView(){
 owner=null
 form.hidden=true
 form.reset()
 if(draft){
  draft.value=''
  el('fill-status').textContent=''
  el('import-panel').open=false
  el('intake').hidden=true
  el('shortcuts').hidden=true
  el('copy-status').textContent=''
 }
 el('history').hidden=true
 el('items').replaceChildren()
}
const create=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e}
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Los_Angeles',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const pacific=ms=>datePT(ms)+'T'+clock.format(ms)
function deadlines(){
 const now=Date.now()
 form.elements.due.min=pacific(now+60000)
 form.elements.due.max=pacific(now+366*day-1)
}
// Reject both the skipped spring hour and the repeated fall hour, as the reviewer does.
function validCutoff(value){
 const {min,max}=form.elements.due
 if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)||value<min||value>max)return false
 return ['-07:00','-08:00'].filter(zone=>{
  const time=Date.parse(value+':00'+zone)
  return Number.isFinite(time)&&pacific(time)===value
 }).length===1
}
async function api(path,body){
 const res=await fetch('/api/'+path,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,owner})}:{})})
  .catch(()=>{throw Error('Could not reach Terrivant. Check your connection and try again.')})
 const data=await res.json().catch(()=>{throw Error('Could not confirm the update. Reload to check your invitations.')})
 if(res.status===401||res.status===403){
  clearPrivateView()
  el('signin').hidden=res.status!==401
  el('retry').hidden=res.status!==403
 }
 if(!res.ok)throw Error(data.error||'Unable to load invitations.')
 return data
}
async function load(){
 const {items,manager,cities,trades}=await api('submissions')
 for(const [name,list] of [['city',cities],['trade',trades]]){
  const input=form.elements[name]
  if(!input.options.length)input.replaceChildren(new Option('Select…',''),...list.map(x=>new Option(x,x)))
 }
 deadlines()
 form.hidden=false
 if(el('intake')){
  el('intake').hidden=false
  el('shortcuts').hidden=false
  el('history-link').hidden=!items.length
  el('history-link').textContent=manager?'Review invitations':'My invitations'
 }
 el('history').hidden=false
 el('history').querySelector('h2').textContent=manager?'Review invitations':'Your invitations'
 const list=el('items')
 list.replaceChildren()
 if(!items.length)list.append(create('p','No submissions yet.'))
 for(const r of items){
  const due=new Date(r.deadline),closed=due<=new Date(),approved=r.status==='approved'
  const reviewDue=approved&&Date.now()-Date.parse(r.reviewedAt)>=day*7
  const row=create('article',''),controls=create('div','')
  controls.className='btns'
  const link=create('a','Public notice ↗')
  link.href=r.url;link.target='_blank';link.rel='noopener noreferrer'
  const status=closed?'Deadline passed':reviewDue?'Paused for recheck':r.status
  row.append(create('small',[status,r.agency,r.city,r.trade].join(' · ')),create('h3',r.title),
    create('p',r.summary),create('p',due.toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Los_Angeles'})+' PT · '+r.person+' · '+r.email),link)
  const add=(action,label)=>{
   const b=create('button',label)
   b.onclick=()=>{
    if(action==='approve'&&!confirm('I verified the public source, separate trade cutoff, scope, contact and latest addenda. This package is unique. Publish for up to seven days?'))return
    if(action!=='approve'&&!confirm(label+' for '+r.title+'?'))return
    commit({action,id:r.id,checked:action==='approve'})
   }
   controls.append(b)
  }
  if(!closed&&['pending','approved'].includes(r.status)){
   if(manager){add('approve',approved?'Recheck and renew':'Verify and publish');add('decline',approved?'Remove listing':'Decline')}
   else add('withdraw','Withdraw invitation')
  }
  row.append(controls);list.append(row)
 }
}
async function commit(body){
 if(working)return
 working=true
 notice.textContent='Saving…'
 const buttons=[...document.querySelectorAll('main button')]
 buttons.forEach(b=>b.disabled=true)
 try{
  await api('submissions',body)
  if(body.action==='submit'){
   form.reset()
   if(draft){
    draft.value=''
    el('fill-status').textContent=''
    el('import-panel').open=false
   }
  }
  notice.textContent=body.action==='submit'?'Submitted for review. You can check its status below.':'Invitation updated.'
  try{await load()}catch{notice.textContent+=' Reload to see the latest status.'}
 }catch(e){notice.textContent=e.message}
 finally{working=false;buttons.forEach(b=>b.disabled=false);notice.scrollIntoView({block:'center'})}
}
form.oninput=e=>e.target.setCustomValidity('')
form.elements.due.onfocus=deadlines
form.onsubmit=e=>{
 e.preventDefault()
 if(working||!owner)return
 deadlines()
 const fields=Object.fromEntries(new FormData(form))
 // The review feed stores plain, single-line summaries. Accept pasted lists and paragraphs.
 fields.scope=fields.scope.replace(/[\r\n\t]+/g,' ').trim()
 form.elements.url.setCustomValidity(publicNotice(fields.url)?'':'Use a public HTTPS link without a password, signature or access token.')
 form.elements.email.setCustomValidity(validEmail(fields.email)?'':'Use a business email with a full domain, like bids@example.com.')
 form.elements.due.setCustomValidity(validCutoff(fields.due)?'':'Use a future Pacific cutoff within the next year, outside the hour when clocks change.')
 for(const [name,min] of [['company',1],['title',4],['scope',15],['person',1]]){
  const value=fields[name].trim()
  const error=/[<>]/.test(value)?'Use words in place of angle brackets.':!value?'Please fill out this field.':value.length<min?'Enter at least '+min+' characters.':''
  form.elements[name].setCustomValidity(error)
 }
 if(form.reportValidity())commit({...fields,action:'submit',confirm:form.elements.confirm.checked})
}
async function start(){
 el('retry').hidden=true
 notice.textContent='Checking your account…'
 try{
  const account=await api('account')
  owner=account.accountToken
  el('signin').hidden=!!owner||account.mail===false
  if(!owner){
   if(account.mail===false){
    notice.textContent='Email sign-in is temporarily unavailable. You can still copy the template.'
    el('retry').hidden=false
   }else{
    el('signin').textContent=account.passkey?'Switch to work email':'Sign in with your work email'
    notice.textContent=account.passkey?'Sign out of your passkey profile in Account, then sign in by email.':'A one-time email link brings you back here. No subscription required.'
   }
  }else{await load();notice.textContent='You’re signed in. Your invitation stays private until approved.'}
 }catch{
  notice.textContent='Could not load submissions. Check your connection and try again.'
  el('retry').hidden=false
 }
}
el('retry').onclick=start
window.addEventListener('pagehide',clearPrivateView)
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
start()
