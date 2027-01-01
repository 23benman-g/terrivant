import test from 'node:test'
import assert from 'node:assert/strict'
import {parseFeed,sourceRead} from '../lib/monitor.mjs'
import {norrisEvidence,reconcileNorris,linkNorris} from '../lib/norris-bids.mjs'
import {boardTeams} from '../lib/channel.mjs'
import {classify} from '../public/rank.js'
import {needsTime,inquiry} from '../public/quote-inquiry.js'

const now=Date.parse('2027-01-01T21:00Z'),checkedAt=new Date(now-30_000).toISOString()
const [,plans,ad]=norrisEvidence
const title='Norris Canyon Road Slide Repair & Safety Improvements',date='2027-01-26'
const sheet='https://www.cccplanroom.com/projects/2394/plan-holders/norris-canyon-road-slide-repair-safety-improvements'
const detail='<h1 class="project-name">Norris Canyon Road Slide Repair &amp; Safety Improvements</h1>'+
 'Status Accepting Bids Prebid Date 1/14/27 10:00am Bid Date 1/26/27 2:00pm'+
 '<a href="/preview/document/2394/26244">CCC_NTB_4029.pdf</a> $3,590,000 <a href="'+sheet+'">Plan holders</a>'+
 'Prospective bidders attendance is recommended but not mandatory.<footer>'
const results=()=>norrisEvidence.map(([key,name,url])=>({source:{name,url,ok:true},
 records:[{id:key,joinTo:'norris',url,ref:'0662-6U4029'}]}))
function sample(){
 const similar={checkedAt,deadline:'',listedDate:date,city:'San Ramon',title:title.replace('&','and')}
 return [{id:'ccc-32e838b4b03f55e9f0e1',title,url:plans[2],checkedAt,agency:'Contra Costa County',stage:'Bid notice',deadline:date+'T14:00:00-08:00'},
  {...similar,id:'dbeoutreach-baac85f2fd3ae0e97c01',url:ad[2],agency:ad[3]},
  {...similar,id:'idxcon-f622b9ecd181ca0b4746',url:'https://login.onlineplanservice.com/ca/projects/preview/norris-canyon-road-slide-repair-and-safety-improvements-san-ramon-5893062spoc'}]
}
function asJob(m){
 const {firms,people}=boardTeams([m],[],{sources:[]})
 return classify({id:m.id,name:m.title,ref:m.ref,stage:m.stage,city:m.city,source:m.url,signal:true,boards:[m],contacts:people,
  firms,bids:[],changes:[],trades:[],suggested:[],clues:[]},now)
}
test('a fresh plan-room date and document index are required, including after an addendum',()=>{
 const parse=s=>parseFeed('norrisset',s,now)
 assert.equal(parse(detail).length,1)
 for(const s of [detail.replace('1/26/27','2/2/27'),detail.replace('Accepting Bids','Closed'),
  detail.replace('26244','27777'),detail.replace('1/14/27','1/13/27'),detail.replace('<footer>','Addendum 1<footer>'),
  detail.replace('<footer>','<a href="/projects/2394/addenda/test">Updates</a><footer>')])assert.deepEqual(parse(s),[])
 assert.throws(()=>parseFeed('norrisowner','No content',now))
 assert.throws(()=>parseFeed('norrisquote','Waiting room',now))
 assert.deepEqual(parseFeed('norrisset',detail,Date.parse(date+'T22:00Z')),[])
})
test('the county PDF reader rejects a changed document, a foreign host or a different storage object',async()=>{
 const notice=norrisEvidence[0][2]
 for(const location of ['https://example.invalid/preview','https://rc-projects.s3.amazonaws.com/12408/unreviewed.pdf','/unknown']){
  let count=0
  await assert.rejects(sourceRead(notice,async(url,options)=>{
   count++
   assert.equal(options.redirect,'manual')
   return new Response(null,{status:302,headers:{location}})
  },new AbortController().signal),/format changed/)
  assert.equal(count,1)
 }
 assert.throws(()=>parseFeed('norrisowner',Buffer.from('%PDF-1.7\nReplaced'),now),/format changed/)
})
test('agency, question and meeting clocks remain separate from the named estimator',()=>{
 const rows=sample()
 reconcileNorris(rows,results(),now)
 const job=asJob(rows[0])
 assert.equal(job.requests.length,1)
 const [contact]=job.requests
 assert.equal(contact.person,'Hector Barajas')
 assert.equal(contact.source,ad[2])
 assert.equal(contact.primeSource,plans[2])
 assert.equal(contact.quoteDeadline,undefined)
 assert.equal(needsTime(job,contact),true)
 assert.match(inquiry(job,contact).mailto,/^mailto:hector@kerexengineering\.com/)
 assert.deepEqual(job.events.map(e=>[e.label,e.date]),[
  ['Virtual pre-bid meeting · optional','2027-01-14T10:00:00-08:00'],
  ['Questions due','2027-01-21T12:00:00-08:00'],['Agency bid due','2027-01-26T14:00:00-08:00']
 ])
 assert.deepEqual(job.quotes,[])
 assert.deepEqual(asJob({...rows[0],documents:[]}).requests,[])
 assert.deepEqual(asJob({...rows[0],checkedAt:new Date(now-86400000).toISOString()}).requests,[])
})
test('three independent histories appear together only for fresh, concordant project references',()=>{
 const rows=sample(),[parent,request,secondary]=rows
 reconcileNorris(rows,results(),now)
 const ids={}
 linkNorris(ids,rows,now)
 assert.deepEqual(ids,{[request.id]:parent.id,[secondary.id]:parent.id})
 assert.equal(rows.length,3)
 const prior={[request.id]:25,[parent.id]:9}
 linkNorris(prior,rows,now)
 assert.equal(prior[request.id],25)
 assert.equal(prior[secondary.id],9)
 const moved={}
 linkNorris(moved,[parent,{...request,stale:true},{...secondary,listedDate:'2027-01-29'}],now)
 assert.deepEqual(moved,{})
})
test('no estimator on changed, expired, stale or removed sources',()=>{
 for(const change of [
  (rows,evidence)=>{evidence[2].source.ok=false},
  (rows,evidence)=>{evidence[0].records=[]},
  (rows,evidence)=>{evidence[1].records[0].ref='other'},
  rows=>{rows[1].listedDate='2027-01-30'},
  rows=>{rows[1].agency='Another firm'},
  rows=>{rows[0].addenda='New addendum'},
  rows=>{rows[0].deadline='2027-01-26T15:00:00-08:00'}
 ]){
  const rows=sample(),evidence=results()
  change(rows,evidence)
  reconcileNorris(rows,evidence,now)
  assert.equal(rows[0].tradeRequests,undefined)
 }
})
