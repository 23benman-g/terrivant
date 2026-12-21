import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {access,beginTrial} from '../lib/access.mjs'
import {boardTeams} from '../lib/channel.mjs'
import {parseFeed} from '../lib/monitor.mjs'
const now=Date.parse('2026-12-21T16:00:00Z')
test('verified opt-in trial is account-bound, immutable, and lasts exactly seven days',async()=>{
 const records=new Map(),welcomes=[]
 const opts={onStarted:data=>welcomes.push(data),user:{id:'one',email:'example@example.invalid'},now,auth:()=>true,read:k=>({value:records.get(k)}),write:(k,v)=>!records.has(k)&&records.set(k,v),db:()=>null,send:code=>code,err:code=>code,body:{confirm:true,start:1}}
 for(const user of [null,{id:'one',passkey:true}])assert.equal(await beginTrial({...opts,user}),403)
 assert.equal(await beginTrial({...opts,auth:()=>false}),403)
 assert.equal(await beginTrial({...opts,body:{}}),422)
 assert.equal(await beginTrial({...opts,db:()=>({subscription_id:'sub_old'})}),409)
 const optedOut={...opts,body:{confirm:true,reminder:false}}
 const results=await Promise.all([beginTrial(optedOut),beginTrial(optedOut)])
 assert.deepEqual(results.sort(),[200,409])
 const trial=records.get('trial/one')
 assert.deepEqual(trial,{start:now})
 assert.deepEqual(welcomes,[{user:opts.user,start:now,trialEnds:new Date(now+604800000).toISOString()}])
 assert.equal(access(null,trial,now-1).member,false)
 assert.equal(access(null,trial,now+604799999).member,true)
 assert.equal(access(null,trial,now+604800000).member,false)
 assert.equal(access(null,trial,now+604800000).trialUsed,true)
 assert.equal(access({status:'active',expires_at:'2027-01-02'},trial,now).trialEnds,null)
 assert.equal(access(null,records.get('trial/two'),now).member,false)
})
test('public pages keep working internal links and private pages are excluded from the sitemap',()=>{
 const read=f=>readFileSync('public/'+f,'utf8')
 const xml=read('sitemap.xml')
 assert.ok(xml.includes('https://terrivant.com/')&&!xml.includes('vercel.app'))
 for(const path of ['index','account','map','team','signals','directory','find-work']){
  const html=read(path+'.html')
  if(['account','team'].includes(path)){assert.ok(!xml.includes('/'+path+'</loc>'));assert.match(html,/noindex/)}
  else assert.ok(xml.includes(html.match(/rel="canonical" href="([^"]+)"/)[1]))
  for(const [,target] of html.matchAll(/(?:href|src)="\/([^"?#]*)/g)){
   if(!target||target==='app'||target.startsWith('api/'))continue
   assert.ok(existsSync('public/'+target)||existsSync('public/'+target+'.html'),target)
  }
 }
})
test('Rodan estimator is a company referral and never claimed as the project lead',()=>{
 const m={agency:'Rodan Builders Inc.',id:'bcrodan-example',invitation:true,url:'https://app.buildingconnected.com/public/5430e7cf5cdc2e0300dd9ceb/projects/example'}
 const person=boardTeams([m],[],{sources:[]}).people.find(c=>c.person==='Gary Chen')
 assert.ok(person.office&&!person.projectNamed)
 assert.equal(boardTeams([{...m,agency:'Another builder'}],[],{sources:[]}).people.some(c=>c.person==='Gary Chen'),false)
})
test('a city board must have verifiable content even when HTTP status is successful',()=>{
 assert.throws(()=>parseFeed('civdanville','<html>Temporarily unavailable</html>',now))
 assert.deepEqual(parseFeed('civdanville','Bid Postings Open Bids No open bid postings',now),[])
})
