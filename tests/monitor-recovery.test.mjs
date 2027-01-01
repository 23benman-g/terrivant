import test from 'node:test'
import assert from 'node:assert/strict'
import {sourceRead,parseFeed,monitor} from '../lib/monitor.mjs'

const target='https://example.org/notice'
const signal=()=>AbortSignal.timeout(5000)
test('transient upstream errors are retried once, never a refusal or rate limit',async()=>{
 for(const code of [408,502,503,504,400,401,403,404,429,'socket','slowdown','badlink']){
  let calls=0
  const read=sourceRead(target,async (url,opt)=>{
   calls++
   assert.equal(url,target);assert.equal(opt.redirect,'error')
   if(calls===2)return new Response('restored')
   if(code==='socket')throw new TypeError('failed',{cause:{code:'ECONNRESET'}})
   if(code==='slowdown')return new Response('',{status:503,headers:{'retry-after':'90'}})
   if(code==='badlink')throw new Error('Invalid redirect')
   return new Response('',{status:code})
  },signal())
  if([408,502,503,504,'socket'].includes(code)){
   assert.equal(await read,'restored');assert.equal(calls,2)
  }else{
   await assert.rejects(read);assert.equal(calls,1)
  }
 }
 let attempts=0
 await assert.rejects(sourceRead(target,async()=>{attempts++;return new Response('',{status:503})},signal()),/HTTP 503/)
 assert.equal(attempts,2)
})
test('shared Caltrans register has one read when used by two independent checks',async()=>{
 let count=0
 await monitor({request:async url=>{
  if(url==='https://ccop.dot.ca.gov/onestopshop/4')count++
  return new Response('',{status:403})
 }})
 assert.equal(count,1)
})
test('both authorized Lincoln Elementary printings have the same bid time, changes remain withheld',()=>{
 const ad='CNPA Public Notices Published in Press-Enterprise on January 01, 2027 REQUEST FOR BIDS TO PERFORM SUBCONTRACTOR CONSTRUCTION SERVICES TildenCoil Constructors OntarioMontclair School District Lincoln Elementary School Modernization Bid Submissions: Bids must be submitted on or before 2:00 pm on February 2, 2027. Please submit your proposal to TildenCoil Constructors using the SmartBid submit proposal feature deneim@tildencoil.com 9516845901 34 Food Service on Tuesday, January 5, 2027 by 5:00 pm on January 11, 2027 ten (10) days prior to the bid opening The PressEnterprise Published: 12/25, 1/1/27 Post Date: 01/01/2027 Refcode: #0011824446-02'
 const read=s=>parseFeed('tildenlincoln',s,Date.parse('2027-01-01T09:00:00Z'))
 const result=read(ad)
 assert.equal(result[0].deadline,'2027-02-02T22:00:00.000Z')
 assert.deepEqual(read(ad.replace('January 01, 2027','December 25, 2026').replace('01/01/2027','12/25/2026')),result)
 assert.throws(()=>read(ad.replace('4446-02','4446-08')))
 for(const s of [ad+' Addendum 2',ad+ad,ad+' Bids must be submitted later',ad.replace('2:00 pm','3:00 pm'),ad.replace('01/01/2027','01/08/2027')])assert.deepEqual(read(s),[])
})
