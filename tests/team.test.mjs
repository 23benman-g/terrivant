import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {team} from '../lib/team.mjs'

const mac=s=>createHmac('sha256','test-only').update(s).digest('hex')
const project={id:0,name:'Sample project',city:'Sample city',scope:'non-shared data'}
const task={action:'save',project:0,stage:'Research',due:'2028-02-29',next:'Read the addendum',note:'Two documents\nCheck the site visit.',assignee:''}
const alice='a@example.com',bob='b@example.com',eve='e@example.com'
const who=email=>({email,id:mac('address/'+email)})
const password=o=>mac('team/session/'+who(o).id)
const setup=async()=>{
 const blocked=new Set()
 const db=new Map()
 const write=async(k,v,revision)=>{
  if(db.get(k)?.revision!==revision)return false
  db.set(k,{value:structuredClone(v),revision:(revision||0)+1})
  return true
 }
 const read=async k=>structuredClone(db.get(k))||{}
 const call=async(email,body,now=100,full=true)=>team({
  full,allowed:async owner=>!blocked.has(owner.id),
  read,write,now,mac,projects:[project],get:!body,user:email.startsWith("passkey")?{id:who(email).id}:who(email),
  body:{actor:password(email),...body},
  send:(code,data)=>({code,...data}),err:(code,error)=>({code,error})})
 const created=await call(alice,{action:'create',name:'Bay',person:'Alice'})
 assert.equal(created.code,200)
 const board=created.board
 const issue=async(email=bob)=>call(alice,{action:'invite',email,board,version:(await call(alice)).boards[0].version})
 const join=secret=>({action:'accept',board,secret,person:'Bob'})
 return {call,board,issue,join,db,blocked}
}

test('Team access requires both the intended account and a valid single-use invitation',async()=>{
 const {board,issue,call,join,db}=await setup()
 const invite=await issue()
 assert.equal(invite.code,200)
 const payload=join(invite.secret)
 assert.equal(JSON.stringify([...db]).includes(invite.secret),false)
 assert.equal((await call(eve,payload)).code,403)
 assert.equal((await call(bob,payload,100+48*3600000)).code,403)
 assert.equal((await call(bob,payload)).code,200)
 assert.equal((await call(bob,payload)).code,403)
 assert.equal((await call(eve)).boards.length,0)
 assert.equal((await call(eve,{board,version:3,...task})).code,403)
 assert.equal((await issue()).code,409)
 const b=await call(bob)
 assert.equal(b.boards.length,1)
 assert.equal(b.boards[0].members.length,2)
 assert.equal(JSON.stringify(b).includes(alice),false)
 assert.equal(JSON.stringify(b).includes('non-shared data'),false)
 assert.equal((await call(bob,{board,version:3,action:'invite',email:eve})).code,403)
 assert.equal((await call(alice,{action:'create',name:'Override',person:'Lisa'})).code,409)
})
test('Team access protects owner actions, revoked invites and seat limits',async()=>{
 const {board,call,issue,join}=await setup()
 const {secret}=await issue()
 const invite=(await call(alice)).boards[0].invites[0]
 assert.equal((await call(alice,{board,version:2,action:'revoke',target:invite.id})).code,200)
 assert.equal((await call(bob,join(secret))).code,403)
 for(let i=0;i<4;i++)assert.equal((await issue('seat'+i+'@example.com')).code,200)
 assert.equal((await issue()).code,409)
 const {version,me}= (await call(alice)).boards[0]
 assert.equal((await call(alice,{board,version,action:'remove',target:me})).code,403)
 assert.equal((await call(alice,{board,version,action:'remove',target:me,actor:password(eve)})).code,403)
})
test('Team assignments update atomically, remove access immediately and clear departed assignees',async()=>{
 const {board,call,issue,join}=await setup()
 const {secret}=await issue()
 assert.equal((await call(bob,join(secret))).code,200)
 const {version,me,invites}= (await call(bob)).boards[0]
 assert.deepEqual(invites,[])
 const save={board,version,...task,assignee:me}
 const results=await Promise.all([call(alice,save),call(bob,save)])
 assert.deepEqual(results.map(r=>r.code).sort(),[200,409])
 assert.equal((await call(alice,save)).code,409)
 const a=(await call(alice)).boards[0]
 assert.equal(a.tasks[0].assignee,me)
 assert.equal(a.history[0].note,task.note)
 assert.equal((await call(bob,{action:'archive',board,version:a.version,project:0})).code,403)
 assert.equal((await call(alice,{action:'remove',board,version:a.version,target:me})).code,200)
 assert.equal((await call(bob)).boards.length,0)
 assert.equal((await call(bob,{...save,version:a.version+1})).code,403)
 assert.equal((await call(alice)).boards[0].tasks[0].assignee,'')
 assert.equal((await call(alice,{action:'archive',board,version:a.version+1,project:0})).code,200)
 assert.equal((await call(alice)).boards[0].tasks.length,0)
})
test('Team task validation rejects forged IDs, invalid dates, assignments and excessive notes',async()=>{
 const {board,call}=await setup()
 for(const input of [{project:'0'},{project:2},{stage:'Test'},{due:'2027-02-29'},{assignee:'no'},{next:' '},{note:'x'.repeat(901)},{note:{}}]){
  assert.equal((await call(alice,{board,version:1,...task,...input})).code,422)
 }
 assert.equal((await call(alice,{board,version:1,...task})).code,200)
})
test('Free passkey account codes permit only invited shared tasks while the owner is active',async()=>{
 const {call,board,issue,join,blocked}=await setup()
 const guest=(payload,email='passkey1')=>call(email,payload,100,false)
 const {code,projects,boards}=await guest()
 assert.match(code,/^TV-[A-F0-9]{32}$/)
 assert.deepEqual(projects,[])
 assert.deepEqual(boards,[])
 assert.equal((await guest({action:'create',name:'Unauthorized',person:'Test'})).code,403)
 const {secret}=await issue(code)
 assert.ok(secret)
 assert.equal((await guest(join(secret),'passkey2')).code,403)
 assert.equal((await guest(join(secret))).code,200)
 assert.equal((await guest(join(secret))).code,403)
 const before=await guest()
 assert.equal(before.boards[0].admin,false)
 assert.deepEqual(before.projects,[])
 const save={board,version:3,...task}
 assert.equal((await guest(save)).code,403)
 assert.equal((await call(alice,save)).code,200)
 assert.equal((await guest({...save,version:4})).code,200)
 assert.equal((await guest({...save,version:5,project:99})).code,403)
 assert.equal((await guest({action:'invite',email:eve,board,version:5})).code,403)
 assert.equal((await guest()).boards[0].tasks[0].title,project.name)
 blocked.add(who(alice).id)
 assert.deepEqual((await guest()).boards,[])
 assert.equal((await guest({...save,version:5})).code,403)
 blocked.clear()
 assert.equal((await call(alice,{action:'archive',board,version:5,project:0})).code,200)
 assert.equal(JSON.stringify(await guest()).includes(project.name),false)
 assert.equal((await call(alice,{action:'remove',target:before.boards[0].me,board,version:6})).code,200)
 assert.deepEqual((await guest()).boards,[])
})
