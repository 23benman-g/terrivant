import {mailbox} from './trial.mjs'
import {access} from './access.mjs'
import { randomBytes } from 'node:crypto'
import { read,write,db,mac,equal } from './store.mjs'
import {channel} from './acquisition.mjs'
import {font,mailHeader,mailButton,mailEnd} from './mail-layout.mjs'
import { mailReady } from './digest.mjs'
export const origin=process.env.APP_URL||'https://terrivant.vercel.app'
// Old passkeys and the private owner callback are tied to the original hostname.
// Only accept same-origin requests on the two explicitly deployed hostnames.
export const legacyOrigin='https://terrivant.vercel.app'
export function requestOrigin(req){
 const host=req.headers.host?.toLowerCase()
 if(!host)return origin
 if(host==='terrivant.com')return 'https://terrivant.com'
 if(host==='terrivant.vercel.app')return legacyOrigin
 return host===new URL(origin).host?origin:null
}
export const gateway='https://terrivant-east-bay.benji2446.chatgpt.site'
export const random=()=>randomBytes(32).toString('hex')
export const cookie=(k,v,duration)=>'__Host-tv'+k+'='+v+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+duration
export const lookup=(req,k)=>String(req.headers.cookie||'').split(/;\s*/).find(e=>e.startsWith('__Host-tv'+k+'='))?.split('=')[1]
export function session(req){
 try{
  const [s,sig]=lookup(req,'session').split('.')
  if(!equal(mac('access/'+s),sig))return null
  const user=JSON.parse(Buffer.from(s,'base64url'))
  return user.expires>Date.now()?user:null
 }catch{return null}
}
export function token(user,ttl=3600*12){
 const body=Buffer.from(JSON.stringify({...user,expires:Date.now()+ttl*1000})).toString('base64url')
 return cookie('session',body+'.'+mac('access/'+body),ttl)
}
export async function entitlement(user){
 if(!user||user.passkey)return {full:false,trial:false}
 if(user.owner===true)return {full:true,trial:false}
 const [row,trial]=await Promise.all([db('billing_get',{user_id:user.id}),read('trial/'+user.id)])
 const a=access(row,trial.value)
 return {full:a.paid,trial:!!a.trialEnds,...(a.trialEnds&&trial.value?.picks?{
  picks:trial.value.picks,trialScope:{trade:trial.value.trade||'',city:trial.value.city||'',ends:a.trialEnds}
 }:{})}
}
export async function allowed(user){return (await entitlement(user)).full}

const cooldown=30*86400
export function recentTrial(req,now=Date.now()){
 const [at,sig]=(lookup(req,'trial')||'').split('.')
 return /^\d{13}$/.test(at)&&Number(at)<=now&&now-Number(at)<cooldown*1000&&equal(mac('trial-browser/'+at),sig)
}
export function trialCookie(at,now=Date.now()){
 return cookie('trial',at+'.'+mac('trial-browser/'+at),Math.max(0,cooldown-Math.floor((now-at)/1000)))
}
export async function canClaim(req,user,reserve=false){
 if(recentTrial(req))return false
 const canonical=mailbox(user.email)
 if(!canonical)return true
 const key='trial-mailbox/'+mac('trial-mailbox/'+canonical)
 const [record,prior]=await Promise.all([read(key),canonical===user.email?null:read('trial/'+magic(canonical))])
 if(prior?.value)return false
 // A retry of the same account may complete a previously interrupted write.
 if(record.value)return record.value.claim===user.id
 return !reserve||write(key,{claim:user.id},record.revision)
}
export function verifyLaunch(req,url){
 const at=url.searchParams.get('at'),state=lookup(req,'state')
 return /^[0-9a-f]{64}$/.test(state||'')&&/^\d{13}$/.test(at)&&Math.abs(Date.now()-Number(at))<=90000&&
 !!process.env.TV_BRIDGE&&equal(mac('owner/'+at+'/'+state,process.env.TV_BRIDGE),url.searchParams.get('sig'))
}
const magic=email=>mac('address/'+email)
const validMail=v=>typeof v==='string'&&v.length<=254&&/^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(v)
async function throttle(key,period){
 const prev=await read('limit/'+key)
 if(prev.value?.at>Date.now()-period)return false
 return write('limit/'+key,{at:Date.now()},prev.revision)
}
const signInMinutes=10
const pacificDate=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'long',day:'numeric',year:'numeric'})

function signInMessage(link,now){
 const subject='Sign in to Terrivant'
 const preview='Your private sign-in link expires in '+signInMinutes+' minutes.'
 const instructions='This link works once and expires in '+signInMinutes+' minutes.'
 const notice='If you didn’t request this email, you can ignore it. Keep this link private.'
 const html=mailHeader({site:origin,title:subject,preview,date:pacificDate.format(now),
   label:'Account access',heading:'Your sign-in link'})+
   '<tr><td class="side" style="padding:26px 34px 29px;'+font+'">'+
   '<p style="font-size:17px;line-height:26px;color:#183f42;margin:0 0 20px">'+instructions.replace(' minutes','&nbsp;minutes')+'</p>'+
   mailButton(link,subject)+
   '<p style="font-size:15px;line-height:23px;color:#526669;margin:22px 0 0">'+notice+'</p></td></tr>'+
   '<tr><td class="side" bgcolor="#f2f7f7" style="padding:21px 34px 26px;'+font+'font-size:14px;line-height:21px;background-color:#f2f7f7;color:#205c60">'+
   '<strong>Terrivant Commercial Intelligence</strong>'+mailEnd
 return {subject,html,text:[subject,instructions,notice,link].join('\n\n')}
}

// Display preferences and optional source label never enter a magic link, cookie,
// billing identity or open redirect. The one-time record is consumed on verify.
export function loginContext(input={}){
 const context={}
 for(const field of ['trade','city']){
  const v=input?.[field]
  if(typeof v==='string'&&v.length<=90&&!/[<>\x00-\x1f]/.test(v))context[field]=v.trim()
 }
 if(input?.returnTo==='team'||input?.returnTo==='submit')context.returnTo=input.returnTo
 if(channel(input?.source)!=='unknown')context.source=channel(input.source)
 return context
}
export async function login(input,ip,selection={}){
 if(!mailReady())return false
 const email=String(input||'').trim().toLowerCase()
 if(!validMail(email))return false
 const id=magic(email)
 if(!await throttle(mac('ip/'+ip),12000)||!await throttle(id,90000))return true
 const code=random()
 const prev=await read('login/'+id)
 const now=Date.now()
 if(!await write('login/'+id,{email,proof:mac('login/'+code),expires:now+signInMinutes*60000,context:loginContext(selection)},prev.revision))return true
 const link=origin+'/account#verify='+id+'.'+code
 const response=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),
  headers:{'content-type':'application/json',Authorization:'Bearer '+process.env.RESEND_API_KEY},
  body:JSON.stringify({from:process.env.ALERT_FROM,to:[email],...signInMessage(link,now)})})
 return response.ok
}
export async function verify(input){
 if(!/^[0-9a-f]{64}\.[0-9a-f]{64}$/.test(input||''))return null
 const [id,code]=input.split('.'),key='login/'+id
 const r=await read(key),v=r.value
 if(!v||v.expires<=Date.now()||!equal(v.proof,mac('login/'+code))||!equal(magic(v.email),id))return null
 if(!await write(key,{expires:0},r.revision))return null
 return {id,email:v.email,context:loginContext(v.context)}
}
export const stopLink=id=>origin+'/api/stop?key='+id+'.'+mac('stop/'+id)
export function stopId(url){
 const [id,sig]=(url.searchParams.get('key')||'').split('.')
 return /^[0-9a-f]{64}$/.test(id)&&equal(sig,mac('stop/'+id))?id:null
}
