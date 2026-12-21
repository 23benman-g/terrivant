import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,createHash,generateKeyPairSync,sign} from 'node:crypto'
import {isoCBOR} from '@simplewebauthn/server/helpers'
import {origin,session} from '../lib/accounts.mjs'
import {mac} from '../lib/store.mjs'
import {passkey} from '../lib/passkeys.mjs'

function setup(t){
 const old=process.env.TV_SESSION
 process.env.TV_SESSION=randomBytes(32).toString('hex')
 t.after(()=>{if(old===undefined)delete process.env.TV_SESSION;else process.env.TV_SESSION=old})
 const db=new Map()
 const read=k=>db.get(k)||{}
 const write=(k,value,revision)=>{
  if(read(k).revision!==revision)return false
  db.set(k,{value,revision:(revision||0)+1})
  return true
 }
 async function call(body,cookie='',user=null,requestOrigin=origin){
  const req={method:'POST',headers:{origin:requestOrigin,cookie,'x-vercel-forwarded-for':'192.0.2.34'}}
  let cookies=[]
  const res={setHeader:(name,value)=>{cookies=[value].flat().map(v=>v.split(';')[0])}}
  const send=(status,data)=>({status,data,cookie:cookies.join('; '),user:session({headers:{cookie:cookies.join('; ')}})})
  return passkey({req,res,body,user,mac,read,write,send,err:send})
 }
 return {call,db}
}

// Local CTAP-style credential fixture, with fresh test keys and no external requests.
const hash=data=>createHash('sha256').update(data).digest()
const encode=data=>Buffer.from(data).toString('base64url')
function authenticator(){
 const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
 const {x,y}=pair.publicKey.export({format:'jwk'})
 const key=isoCBOR.encode(new Map([[1,2],[3,-7],[-1,1],[-2,Buffer.from(x,'base64url')],[-3,Buffer.from(y,'base64url')]]))
 const id=randomBytes(32)
 let handle
 return function credential(options,{rp=new URL(origin).hostname,site=origin,uv=true,count=1}={}){
  const registration=!!options.user
  const client=Buffer.from(JSON.stringify({origin:site,challenge:options.challenge,type:registration?'webauthn.create':'webauthn.get',crossOrigin:false}))
  const data=Buffer.concat([hash(rp),Buffer.from([(registration?64:0)+1+(uv?4:0),0,0,0,registration?0:count])])
  const response={clientDataJSON:encode(client)}
  if(registration){
   handle=options.user.id
   const authData=Buffer.concat([data,Buffer.alloc(16),Buffer.from([0,id.length]),id,key])
   response.attestationObject=encode(isoCBOR.encode(new Map([['fmt','none'],['authData',authData],['attStmt',new Map()]])))
  }else{
   response.authenticatorData=encode(data)
   response.userHandle=handle
   response.signature=encode(sign('sha256',Buffer.concat([data,hash(client)]),pair.privateKey))
  }
  return {type:'public-key',id:encode(id),rawId:encode(id),response,clientExtensionResults:{}}
 }
}

test('registration and discoverable sign-in bind only the server-issued free profile',async t=>{
 const {call}=setup(t),credential=authenticator()
 const start=await call({step:'register',owner:true,id:'owner'})
 const opts=start.data.options
 assert.equal(opts.authenticatorSelection.userVerification,'required')
 assert.equal(opts.authenticatorSelection.residentKey,'required')
 const body={step:'finish',credential:credential(opts),id:'owner',owner:true,email:'invalid@example.invalid'}
 const [a,b]=await Promise.all([call(body,start.cookie),call(body,start.cookie)])
 assert.deepEqual([a.status,b.status].sort(),[200,401])
 const user=a.user||b.user
 assert.equal(user.passkey,true)
 assert.equal(user.id,Buffer.from(opts.user.id,'base64url').toString('hex'))
 assert.deepEqual(Object.keys(user).sort(),['expires','id','passkey'])
 const login=await call({step:'login'})
 assert.equal(login.data.options.userVerification,'required')
 assert.ok(!login.data.options.allowCredentials?.length)
 const result=await call({step:'finish',credential:credential(login.data.options)},login.cookie)
 assert.equal(result.status,200)
 assert.equal(result.user.id,user.id)
 const next=await call({step:'login'})
 assert.equal((await call({step:'finish',credential:credential(next.data.options)},next.cookie)).status,401)
})

test('missing or expired cookie, wrong origin, wrong RP and missing verification are rejected',async t=>{
 const {call,db}=setup(t),credential=authenticator()
 for(const cfg of [{site:'https://example.invalid'},{rp:'example.invalid'},{uv:false}]){
  const start=await call({step:'register'})
  const body={step:'finish',credential:credential(start.data.options,cfg)}
  assert.equal((await call(body,start.cookie)).status,401)
  assert.equal((await call({step:'finish',credential:credential(start.data.options)},start.cookie)).status,401)
 }
 const start=await call({step:'register'})
 const body={step:'finish',credential:credential(start.data.options)}
 assert.equal((await call(body)).status,401)
 for(const row of db.values())if(row.value.expires)row.value.expires=1
 assert.equal((await call(body,start.cookie)).status,401)
 assert.equal([...db.keys()].some(k=>k.startsWith('passkey/')),false)
})

test('signup cannot replace an existing credential or grant a different identity',async t=>{
 const {call}=setup(t),credential=authenticator()
 for(const expected of [200,401]){
  const start=await call({step:'register'})
  assert.equal((await call({step:'finish',credential:credential(start.data.options)},start.cookie)).status,expected)
 }
 const login=await call({step:'login'})
 const response=credential(login.data.options)
 response.response.userHandle=encode(randomBytes(32))
 assert.equal((await call({step:'finish',credential:response},login.cookie)).status,401)
})

test('invalid operations, switched sessions, cross-site and excessive starts fail closed',async t=>{
 const {call}=setup(t)
 assert.equal((await call({step:'admin'})).status,400)
 assert.equal((await call({step:'register'},'',{owner:true})).status,409)
 assert.equal((await call({step:'login'},'',null,'https://example.invalid')).status,403)
 for(let i=0;i<12;i++)assert.equal((await call({step:'login'})).status,200)
 assert.equal((await call({step:'register'})).status,429)
})
