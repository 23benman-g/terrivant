// Called after the API verifies the signed-in user and checks the POST origin.
// The private user index finds boards. Only current membership on the board
// authorizes access. All seats, assignments and invitations share one CAS write.
import {randomBytes} from 'node:crypto'

const seats=5
const stages=['Research','Contacted','Estimating','Submitted','Won','Passed']
const idPattern=/^[a-f0-9]{64}$/
const text=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\x00-\x1f\x7f]/.test(s)
const name=s=>text(s,60)&&s.trim().length>=2
const emailOf=s=>typeof s==='string'?s.trim().toLowerCase():''
const validDate=d=>d===''||typeof d==='string'&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
const validId=id=>typeof id==='string'&&idPattern.test(id)
const member=(b,id)=>b?.members.find(m=>m.id===id)
const availableInvites=(b,now)=>b.invites.filter(i=>i.expires>now)

export async function team({user,body,get,read,write,mac,send,err,projects=[],full=false,allowed,now=Date.now()}){
 if(!user?.id)return err(401,'Please sign in.')
 const own=mac('team/own/'+user.id)
 const actor=mac('team/session/'+user.id)
 const identify=(board,id=user.id)=>mac('team/seat/'+board+'/'+id)
 const codeFor=id=>'TV-'+mac('team/code/'+id).slice(0,32).toUpperCase()
 const code=codeFor(user.id)
 const active=b=>b.id===own?full===true:!!b.owner&&allowed(b.owner)
 const index='teams-of/'+actor
 const key=id=>'team/'+id
 const conflict=()=>err(409,'Someone else just made a change. Refresh the board and try again.')
 const denial=()=>err(403,'This board or action is unavailable for this account.')
 const invalid=()=>err(422,'Check the details and try again.')
 const catalog=(full===true?projects:[]).map(({id,name,city})=>({id,name,city})).filter(p=>Number.isSafeInteger(p.id))
 const load=async()=>{
  const idx=await read(index)
  const pointers=idx.value||[]
  const boards=await Promise.all([own,...pointers.map(p=>p.id)].map(async id=>(await read(key(id))).value))
  return {idx,boards:boards.filter(b=>b&&member(b,identify(b.id)))}
 }
 if(get){
  const all=await load()
  const boards=(await Promise.all(all.boards.map(async b=>await active(b)?b:null))).filter(Boolean)
  return send(200,{actor,code,full:full===true,boards:boards.map(b=>{
   const me=identify(b.id),admin=b.id===own
   return {id:b.id,me,admin,name:b.name,version:b.version,
    members:b.members.map(({id,name,owner})=>({id,name,owner})),
    invites:admin?availableInvites(b,now).map(({id,email,expires})=>({id,email,expires})):[],
    tasks:b.tasks,history:full===true?b.history:b.history.filter(h=>h.project==null||b.tasks.some(t=>t.project===h.project))}
  }),projects:catalog,stages,seats})
 }
 if(!body||body.actor!==actor)return denial()
 const {action,board:id}=body
 const save=async(b,revision,entry,extra={})=>{
  b.version++
  b.history.unshift({...entry,at:now})
  b.history=b.history.slice(0,100)
  if(!await write(key(b.id),b,revision))return conflict()
  return send(200,{board:b.id,version:b.version,...extra})
 }
 if(action==='create'){
  if(full!==true)return denial()
  if(!name(body.name)||!name(body.person))return invalid()
  const person=body.person.trim()
  const b={id:own,owner:{id:user.id,owner:user.owner===true},name:body.name.trim(),version:0,invites:[],members:[{id:identify(own),name:person,owner:true}],tasks:[],history:[]}
  return save(b,undefined,{person,message:'created the board'})
 }
 if(!validId(id))return denial()
 const {value:b,revision}=await read(key(id))
 if(!b||!await active(b))return denial()
 const me=identify(id),self=member(b,me)
 b.invites=availableInvites(b,now)
 if(action==='accept'){
  if(self||!validId(body.secret))return denial()
  const invite=b.invites.find(i=>i.proof===mac('team/invite/'+id+'/'+body.secret)&&(i.email===code||!!user.email&&i.email===emailOf(user.email)))
  if(!invite||b.members.length>=seats)return err(403,'This invitation has expired, was used or belongs to a different account.')
  if(!name(body.person))return invalid()
  if(b.members.some(m=>m.name.toLowerCase()===body.person.trim().toLowerCase()))return err(422,'That name is in use. Add a last initial so the team can tell you apart.')
  const {idx,boards}=await load()
  // Keep recent reservations through overlapping acceptance requests. Only
  // a matching seat on the board can turn a reservation into actual access.
  const others=(idx.value||[]).filter(p=>p.id!==id&&(now-p.since<90000||boards.some(board=>board.id===p.id)))
  if(others.length>=4)return err(409,'You can join up to four other teams. If you just left one, retry in two minutes.')
  // A pointer to an unjoined board grants no rights, even if the seat write fails.
  if(!await write(index,[...others,{id,since:now}],idx.revision))return conflict()
  const person=body.person.trim()
  b.members.push({id:me,name:person,owner:false,code})
  b.invites=b.invites.filter(i=>i.id!==invite.id&&i.email!==code&&i.email!==emailOf(user.email))
  return save(b,revision,{person,message:'joined the team'})
 }
 if(!self)return denial()
 if(body.version!==b.version)return conflict()
 const person=self.name
 if(action==='invite'){
  if(id!==own)return denial()
  const address=emailOf(body.email)
  const isCode=/^tv-[a-f0-9]{32}$/.test(address)
  const email=isCode?address.toUpperCase():address
  if(email===code||!isCode&&(!text(email,254)||!/^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(email)||email===emailOf(user.email)))return invalid()
  if(b.members.length+b.invites.length>=seats)return err(409,'All seats are taken or reserved.')
  if(b.invites.some(i=>i.email===email)||b.members.some(m=>m.code===email)||member(b,identify(id,mac('address/'+email))))return err(409,'This address already has a seat or an invitation.')
  const secret=randomBytes(32).toString('hex')
  b.invites.push({id:randomBytes(12).toString('hex'),proof:mac('team/invite/'+id+'/'+secret),email,expires:now+48*3600000})
  return save(b,revision,{person,message:'reserved a seat'},{secret})
 }
 if(action==='revoke'){
  if(id!==own)return denial()
  if(!b.invites.some(i=>i.id===body.target))return invalid()
  b.invites=b.invites.filter(i=>i.id!==body.target)
  return save(b,revision,{person,message:'withdrew an invitation'})
 }
 if(action==='remove'){
  if(id!==own&&body.target!==me)return denial()
  const target=member(b,body.target)
  if(!target||target.owner)return denial()
  b.members=b.members.filter(m=>m.id!==body.target)
  for(const t of b.tasks)if(t.assignee===target.id)t.assignee=''
  return save(b,revision,{person,message:target.id===me?'left the team':'removed '+target.name})
 }
 const old=b.tasks.find(t=>t.project===body.project)
 if(action==='archive'){
  if(id!==own||!old)return denial()
  b.tasks=b.tasks.filter(t=>t!==old)
  return save(b,revision,{person,message:'removed '+old.title+' from the board',project:old.project})
 }
 if(action!=='save')return invalid()
 const project=catalog.find(p=>p.id===body.project)
 if(!old&&full!==true)return denial()
 if(!project&&!old)return invalid()
 if(!old&&b.tasks.length>=150)return err(409,'The board holds 150 projects. Remove a completed project first.')
 const {assignee,stage,due,next,note=''}=body
 const who=member(b,assignee)
 if((assignee!==''&&!who)||!stages.includes(stage)||!validDate(due)||!text(next,180)||!next.trim()||
    typeof note!=='string'||note.length>900||/[\x00-\x08\x0b-\x1f\x7f]/.test(note))return invalid()
 const task={project:body.project,title:project?.name??old.title,city:project?.city??old.city,assignee,stage,due,next:next.trim(),at:now}
 if(note.trim())task.latestNote={person,note:note.trim()}
 else if(old?.latestNote)task.latestNote=old.latestNote
 b.tasks=[task,...b.tasks.filter(t=>t!==old)]
 const message=[task.title,stage,who?.name||'Unassigned',due,task.next].filter(Boolean).join(' · ')
 return save(b,revision,{person,message,project:body.project,note:note.trim()})
}
