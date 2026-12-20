import test from 'node:test'
import assert from 'node:assert/strict'
import {visible, combine} from '../lib/records.mjs'
import {cookie,session,token,verifyLaunch,stopLink,stopId} from '../lib/accounts.mjs'
import {mac} from '../lib/store.mjs'
import {validProfile} from '../lib/profile.mjs'
import {randomBytes} from 'node:crypto'
process.env.TV_SESSION=randomBytes(32).toString('hex')
process.env.TV_BRIDGE=randomBytes(32).toString('hex')
const at='2026-12-21T02:00:00Z'
const row={id:2,title:'Sensitive title',source:'Agency',deadline:'2026-12-21T04:00:00Z',checkedAt:at}
const old={at,sources:[{name:'Agency',ok:true,lastSuccess:at}],records:[row]}
test('missed refresh retains the previous source, marks it stale and prevents public detail leakage',()=>{
 const next=combine(old,{sources:[{name:'Agency',ok:false}],records:[]},at)
 assert.equal(next.records[0].stale,true)
 assert.equal(next.sources[0].lastSuccess,at)
 assert.equal(visible(next,false,Date.parse(at)).records[0].title,undefined)
 assert.equal(visible(next,true,Date.parse(at)).records[0].title,row.title)
 assert.equal(visible(next,true,Date.parse(row.deadline)).records.length,0)
})
test('deadline changes retain the previous date',()=>{
 const changed=combine(old,{sources:old.sources,records:[{...row,deadline:'2026-12-22T05:00:00Z'}]},at)
 assert.equal(changed.records[0].previousDeadline,row.deadline)
 assert.equal(changed.records[0].changedAt,at)
})
test('private sessions require a signature and expire',()=>{
 const req=k=>({headers:{cookie:k}})
 const signed=token({id:'tester'})
 assert.equal(session(req(signed)).id,'tester')
 assert.equal(session(req(signed.replace('session=','session=x'))),null)
 assert.equal(session(req(token({id:'tester'},-1))),null)
})
test('owner launch is short lived and bound to the browser',()=>{
 const state='d'.repeat(64),req={headers:{cookie:cookie('state',state,60)}}
 const url=at=>new URL('https://terrivant.vercel.app/api/return?at='+at+'&sig='+mac('owner/'+at+'/'+state,process.env.TV_BRIDGE))
 assert.equal(verifyLaunch(req,url(Date.now())),true)
 assert.equal(verifyLaunch(req,url(Date.now()-120000)),false)
 assert.equal(verifyLaunch({headers:{}},url(Date.now())),false)
})
test('one-click unsubscribe is signed for one account',()=>{
 const link=new URL(stopLink('b'.repeat(64)))
 assert.equal(stopId(link),'b'.repeat(64))
 link.searchParams.set('key',link.searchParams.get('key').replace(/^b/,'a'))
 assert.equal(stopId(link),null)
})
test('private workspace rejects plan overrides and invalid pin coordinates',()=>{
 const v={name:'Me',role:'Estimator',company:'Company',trade:'HVAC',updates:true,digest:false,eastBay:{saved:[],seen:[],searches:[],notes:{},pipe:{}}}
 assert.equal(validProfile(v),true)
 assert.equal(validProfile({...v,member:true}),false)
 v.eastBay.pins={0:{custom:true,note:'pin',lat:400,lon:10}}
 assert.equal(validProfile(v),false)
})
