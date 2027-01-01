import {test} from 'node:test'
import assert from 'node:assert/strict'
import {observe,acquisition,channel} from '../lib/acquisition.mjs'
import {loginContext} from '../lib/accounts.mjs'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const id='a'.repeat(64),now=Date.parse('2027-01-01T16:00:00Z')
function fixture(){
 let revision=0,value
 const read=async()=>({revision,value:structuredClone(value)})
 const write=async(key,data,expected)=>{
  assert.equal(key,'professional/acquisition-v1')
  if(expected!==revision)return false
  value=data;revision++
  return true
 }
 const mac=text=>'unique-'+text.slice(-2)
 const record=(event,source,extra)=>observe({id,read,write,mac,event,source,now,...extra})
 const report=(at=now)=>acquisition({read,now:at,user:{owner:true},send:(status,data)=>data})
 return {record,report,read}
}
test('only approved channel names may cross the email verification boundary',()=>{
 assert.deepEqual(loginContext({source:'linkedin',email:'ignored'}),{source:'linkedin'})
 for(const input of [undefined,null,'__proto__','constructor','jane@example.invalid',['partner'],42,'other ']){
  assert.equal(channel(input),'unknown')
  assert.deepEqual(loginContext({source:input}),{})
 }
})
test('a duplicate login, paid renewal or concurrent trial never doubles an account or changes its source',async()=>{
 const {record,report,read}=fixture()
 await Promise.all([record('trial'),record('verified','group'),record('paid'),record('requested')])
 await record('paid')
 await record('verified','linkedin')
 await record('forged-event')
 const data=await report()
 assert.deepEqual(data.rows.find(r=>r.label==='Contractor group'),{label:'Contractor group',verified:1,requested:1,trial:1,paid:1})
 assert.equal(data.rows.reduce((s,r)=>s+r.paid,0),1)
 assert(!JSON.stringify(data).includes('unique-'))
 assert(!JSON.stringify(await read()).includes(id))
 assert((await report(now+365*86400000)).rows.every(r=>!r.paid))
})
test('the owner report is private and a late login cannot claim an older unattributed payment',async()=>{
 let reads=0
 for(const user of [null,{owner:'true'},{email:'user@example.invalid'}]){
  const result=await acquisition({user,read:()=>reads++,err:code=>code})
  assert.equal(result,403)
 }
 assert.equal(reads,0)
 const {record,report}=fixture()
 await record('paid','group')
 await record('verified','group',{now:now+3600000})
 assert.equal((await report(now+3601000)).rows.find(r=>r.label==='Unattributed').paid,1)
})
test('an organic, untagged visit stays unattributed and stored entry labels expire',()=>{
 const code=readFileSync('public/referral.js','utf8')
 const field={},window={}
 let value=null
 const sessionStorage={getItem:()=>value,setItem:(k,v)=>value=v,removeItem:()=>value=null}
 const page=(query,storage=sessionStorage)=>runInNewContext(code,{URL,location:new URL('https://terrivant.com/'+query),window,sessionStorage:storage,document:{getElementById:()=>field}})
 page('?utm_source=name@example.org')
 assert.equal(value,null)
 page('?utm_source=LINKEDIN&utm_content=private')
 assert.equal(field.value,'linkedin')
 assert.deepEqual(Object.keys(JSON.parse(value)),['source','at'])
 page('?utm_source=group')
 assert.equal(field.value,'linkedin')
 page('account')
 assert.equal(field.value,'linkedin')
 value=JSON.stringify({source:'linkedin',at:Date.now()-7200001})
 page('account')
 assert.equal(field.value,'')
 assert.equal(value,null)
 page('account?utm_source=other',{})
 assert.equal(field.value,'other')
 page('?utm_source=partner')
 window.clearTerrivantEntry()
 assert.equal(value,null)
})
