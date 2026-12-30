import {datePT,day} from './rank.js'
const el=id=>document.getElementById(id),form=el('send'),notice=el('notice')
let owner,working=false
const create=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e}
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Los_Angeles',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const pacific=ms=>datePT(ms)+'T'+clock.format(ms)
function deadlines(){
 const now=Date.now()
 form.elements.due.min=pacific(now+60000)
 form.elements.due.max=pacific(now+366*day-1)
}
async function api(path,body){
 const res=await fetch('/api/'+path,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,owner})}:{})})
  .catch(()=>{throw Error('Could not reach Terrivant. Check your connection and try again.')})
 const data=await res.json().catch(()=>{throw Error('Could not confirm the update. Reload to check your invitations.')})
 if(res.status===401||res.status===403){
  owner=null
  form.hidden=true
  el('history').hidden=true
  el('items').replaceChildren()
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
  if(body.action==='submit')form.reset()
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
  el('signin').hidden=!!owner
  if(!owner){
   notice.textContent=account.passkey?'Sign out of your passkey account and use a verified work email to submit a package.':'Use a verified email account to submit a package and track its review.'
  }else{await load();notice.textContent='Only you and Terrivant’s reviewer can see pending submissions.'}
 }catch{
  notice.textContent='Could not load submissions. Check your connection and try again.'
  el('retry').hidden=false
 }
}
el('retry').onclick=start
window.addEventListener('pagehide',()=>{form.hidden=true;el('history').hidden=true;el('items').replaceChildren()})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
start()
