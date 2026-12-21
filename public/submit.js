import {datePT,day} from './rank.js'
const el=id=>document.getElementById(id),form=el('send'),notice=el('notice')
let owner,working=false
const create=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e}
async function api(path,body){
 const res=await fetch('/api/'+path,{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,owner})}:{})})
 const data=await res.json()
 if(!res.ok)throw Error(data.error||'Unable to load invitations.')
 return data
}
async function load(){
 const {items,manager,cities,trades}=await api('submissions')
 for(const [name,list] of [['city',cities],['trade',trades]]){
  const input=form.elements[name]
  if(!input.options.length)input.replaceChildren(new Option('Select…',''),...list.map(x=>new Option(x,x)))
 }
 form.elements.due.min=datePT(Date.now())+'T00:00'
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
form.onsubmit=e=>{
 e.preventDefault()
 commit({...Object.fromEntries(new FormData(form)),action:'submit',confirm:form.elements.confirm.checked})
}
try{
 owner=(await api('account')).accountToken
 if(!owner){
  el('signin').hidden=false
  notice.textContent='Use a verified email account to submit a package and track its review.'
 }else{await load();notice.textContent='Only you and Terrivant’s reviewer can see pending submissions.'}
}catch{notice.textContent='Could not load submissions. Refresh to try again.'}
