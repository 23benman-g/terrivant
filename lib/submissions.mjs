import {randomBytes} from 'node:crypto'
import {localDate} from './monitor.mjs'
import {datePT,day} from '../public/rank.js'

const tidy=(s,n)=>typeof s==='string'&&s.trim().length<=n&&!/[<>\x00-\x1f]/.test(s)?s.trim():''
function invitationURL(s){
 try {
  const u=new URL(tidy(s,500))
  if(u.protocol!=='https:'||u.username||u.password||u.port||!/^([\w-]+\.)+[a-z]{2,}$/i.test(u.hostname)||
    /(?:token|signature|password|auth|access_key|x-amz-)=/i.test(u.search)||/\.(local|internal|localhost)$/i.test(u.hostname))return ''
  return u.href
 }catch{return ''}
}
export function toPacificTime(wall){
 const m=/^(20\d\d)-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(wall)
 if(!m||+m[4]>23||+m[5]>59)return ''
 return localDate(m[2]+'/'+m[3]+'/'+m[1]+' '+(+m[4]%12||12)+':'+m[5]+(+m[4]>=12?' PM':' AM')).deadline||''
}
export function normalizeSubmission(input,cities,trades,now){
 const {city,trade}=input,deadline=toPacificTime(input.due),url=invitationURL(input.url)
 const title=tidy(input.title,130),agency=tidy(input.company,100),person=tidy(input.person,90)
 const email=tidy(input.email,140).toLowerCase(),summary=tidy(input.scope,650)
 if(input.confirm!==true||!cities.includes(city)||!trades.includes(trade)||!url||!person||!agency||
    !/^[\w.+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)||title.length<4||summary.length<15||
    !(Date.parse(deadline)>now&&Date.parse(deadline)<now+366*day))return null
 return {title,agency,city,trade,person,email,summary,url,deadline}
}
const key='review/gc-submissions-v1'
const identity=s=>String(s||'').trim().toLowerCase().replace(/[^a-z0-9]/g,'')
const duplicate=(a,b)=>a.url===b.url||a.city===b.city&&identity(a.agency)===identity(b.agency)&&identity(a.title)===identity(b.title)
export async function submissions({user,auth,get,body,read,write,send,err,options,now=Date.now()}){
 if(!user?.owner&&!user?.email)return err(401,'Sign in with a verified work email to submit an invitation.')
 if(!get&&!auth())return err(403,'Reload this page to verify your session.')
 const prev=await read(key),list=(prev.value||[]).filter(r=>Date.parse(r.deadline)>now-30*day)
 const {cities,trades}=await options()
 if(get)return send(200,{cities,trades,manager:!!user.owner,items:list.filter(r=>user.owner||r.by===user.id).map(({by,...r})=>r)})
 if(body.action==='submit'){
  const fields=normalizeSubmission(body,cities,trades,now)
  if(!fields)return err(422,'Use a public HTTPS notice, a business email and a future Pacific cutoff within one year. Check every field.')
  if(list.some(r=>!['declined','withdrawn'].includes(r.status)&&duplicate(r,fields)))return err(409,'An invitation for this package is already on file.')
  if(list.length>=350||list.filter(r=>r.by===user.id&&now-Date.parse(r.created)<day).length>=10)return err(429,'Submission limit reached. Please try again later.')
  list.unshift({...fields,id:'partner-'+randomBytes(10).toString('hex'),by:user.id,status:'pending',created:new Date(now).toISOString()})
 }else{
  const row=list.find(r=>r.id===body.id)
  const withdraw=body.action==='withdraw'&&row?.by===user.id
  if(!withdraw&&!user.owner)return err(403,'Only the owner can review invitations.')
  if(!row||!['pending','approved'].includes(row.status))return err(409,'This invitation has changed. Reload the page.')
  if(withdraw)row.status='withdrawn'
  else if(body.action==='decline')row.status='declined'
  else if(body.action==='approve'&&body.checked===true&&Date.parse(row.deadline)>now){
   row.status='approved'
   row.reviewedAt=new Date(now).toISOString()
  }else return err(422,'Confirm the original invitation, contact, trade scope and time before publishing.')
 }
 if(!await write(key,list,prev.revision))return err(409,'Another change was saved. Reload and try again.')
 return send(200,{ok:true})
}
// Only owner-reviewed, still-current requests enter discovery. Never fetch a submitted link.
export async function withSubmissions(watch,read,now=Date.now()){
 let list
 try{list=(await read(key)).value||[]}catch{return {...watch,submissionsUnavailable:true}}
 const records=watch.records.slice(),history=(watch.history||[]).slice()
 for(const r of list){
  if(r.status!=='approved'||Date.parse(r.reviewedAt)>now||!(Date.parse(r.reviewedAt)>now-7*day&&Date.parse(r.deadline)>now)||
   records.some(m=>duplicate(r,m)||m.tradeRequests?.some(q=>q.source===r.url)))continue
  const {id,city,title,trade,agency,summary,url,deadline,reviewedAt}=r
  const source='Contractor submission',stage='Trade invitation'
  records.push({id,city,title,trade,agency,summary,url,source,stage,deadline,invitation:true,partner:true,
   checkedAt:reviewedAt,changedAt:reviewedAt,published:reviewedAt,reviewedOn:datePT(Date.parse(reviewedAt)),
   people:[{role:'Quote submission contact',person:r.person,email:r.email,source:url}]})
  history.unshift({at:reviewedAt,id,city,title,trade,agency,source,url,stage,type:'new',fields:[],before:{},after:{deadline,stage}})
 }
 return {...watch,records,history}
}
