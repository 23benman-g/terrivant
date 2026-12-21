// Standalone free profiles. A ceremony cannot bind an email or claim a paid seat.
import {cookie,lookup,requestOrigin,random,token} from './accounts.mjs'
const ttl=180000
const isHandle=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
const browserID=s=>Buffer.from(s,'hex').toString('base64url')

async function allowAttempt(req,read,write,mac){
 const ip=req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||req.socket?.remoteAddress||'unknown'
 const key='limit/'+mac('passkey/ip/'+ip)
 const {value,revision}=await read(key)
 const now=Date.now()
 const recent=(value?.starts||[]).filter(t=>t>now-60000)
 if(recent.length>=12)return false
 return write(key,{starts:[...recent,now]},revision)
}

export async function passkey({req,res,user,body,read,write,mac,send,err}){
 const origin=requestOrigin(req)
 if(!origin||req.method!=='POST'||req.headers.origin!==origin)return err(403,'Open Terrivant in a new tab.')
 const rpID=new URL(origin).hostname
 if(user)return err(409,'Sign out before switching accounts.')
 if(!body||!['register','login','finish'].includes(body.step)||JSON.stringify(body).length>32768)
  return err(400,'Check the passkey request.')
 const fail=()=>err(401,'We couldn’t verify this passkey. Start again using the passkey you saved for Terrivant.')
 if(body.step!=='finish'){
  if(!await allowAttempt(req,read,write,mac))return err(429,'Please wait one minute before trying again.')
  const {generateRegistrationOptions,generateAuthenticationOptions}=await import('@simplewebauthn/server')
  const handle=random()
  const common={rpID,timeout:120000}
  const options=body.step==='register'?
   await generateRegistrationOptions({...common,rpName:'Terrivant',userID:Buffer.from(handle,'hex'),
    userName:'Free profile '+handle.slice(0,8),attestationType:'none',
    authenticatorSelection:{residentKey:'required',requireResidentKey:true,userVerification:'required'}}):
   await generateAuthenticationOptions({...common,userVerification:'required'})
  const nonce=random()
  const state={step:body.step,challenge:options.challenge,handle,expires:Date.now()+ttl}
  if(!await write('challenge/'+mac('webauthn/'+nonce),state))return fail()
  res.setHeader('Set-Cookie',cookie('ceremony',nonce,ttl/1000))
  return send(200,{options})
 }
 const nonce=lookup(req,'ceremony')
 const response=body.credential
 if(!isHandle(nonce)||typeof response?.id!=='string'||!/^[A-Za-z0-9_-]{1,1364}$/.test(response.id))return fail()
 const slot='challenge/'+mac('webauthn/'+nonce)
 const {value:state,revision}=await read(slot)
 // Consume before parsing device input. Two concurrent submissions cannot both win.
 if(!state?.challenge||state.expires<=Date.now()||!await write(slot,{used:true},revision))return fail()
 const {verifyRegistrationResponse,verifyAuthenticationResponse}=await import('@simplewebauthn/server')
 const expected={response,expectedChallenge:state.challenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true}
 const key='passkey/'+mac('credential/'+response.id)
 let handle
 if(state.step==='register'){
  const verification=await verifyRegistrationResponse(expected).catch(()=>null)
  const credential=verification?.registrationInfo?.credential
  if(!verification?.verified||!credential||credential.id!==response.id||!isHandle(state.handle))return fail()
  handle=state.handle
  const value={handle,publicKey:Buffer.from(credential.publicKey).toString('base64url'),counter:credential.counter}
  if(!await write(key,value))return fail()
 }else if(state.step==='login'){
  const row=await read(key)
  handle=row.value?.handle
  if(!isHandle(handle)||response.response?.userHandle!==browserID(handle))return fail()
  const credential={id:response.id,publicKey:Buffer.from(row.value.publicKey,'base64url'),counter:row.value.counter}
  const verification=await verifyAuthenticationResponse({...expected,credential}).catch(()=>null)
  if(!verification?.verified)return fail()
  const counter=verification.authenticationInfo.newCounter
  if(counter!==row.value.counter&&!await write(key,{...row.value,counter},row.revision))return fail()
 }else return fail()
 res.setHeader('Set-Cookie',[cookie('ceremony','',0),token({id:handle,passkey:true})])
 return send(200,{ok:true})
}
