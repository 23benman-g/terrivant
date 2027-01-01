import test from 'node:test'
import assert from 'node:assert/strict'
import {assemble,parseFeed} from '../lib/monitor.mjs'
import {ericksonTrades,ericksonEvidence,reconcileErickson,reviewedMorseSections} from '../lib/erickson-room.mjs'
import {boardTeams} from '../lib/channel.mjs'
import {classify,tradePricing} from '../public/rank.js'

const now=Date.parse('2027-01-01T18:00:00Z')
const [trade]=ericksonTrades,[district,register]=ericksonEvidence
const ref='LB27-0411-50-00-G1',date='2027-01-12T22:00:00.000Z'
const offer={id:'ehmorse-85b84c80d3602df3eaa6',ref,title:'Morse High School · campus modernization phase 4',
 city:'San Diego',agency:trade[3],url:trade[2],source:trade[1],deadline:date,invitation:true,
 rule:'Submit through BuildingConnected by January 12 at 2 PM PT. Check Addenda 1–7 and the revised attachments. January 14 at 2 PM is the separate district deadline.',
 eligibility:'District proposals are restricted to eligible Group J primes. Verify the prime’s November 5 walk attendance, trade prequalification and project labor requirements before pricing.'}
const verified=([id,name,url],item)=>({source:{name,url,ok:true},records:[item||{id,url,ref,joinTo:'morse-check'}]})
const evidence=[verified(trade,offer),verified(district),verified(register)]
const retain=(patch={},sources=evidence,clock=now)=>reconcileErickson([{...offer,...patch}],sources,clock)

test('Morse HS requires three separate current publications, including the exact public addenda register',()=>{
 const [row]=retain()
 assert.equal(row.quoteBasis,'portal')
 assert.equal(row.documents[1].url,register[2])
 assert.equal(row.documents[2].url,district[2])
 const batch=assemble(structuredClone(evidence),now)
 assert.equal(batch.records.length,1)
 assert.equal(batch.records[0].deadline,date)
 assert.equal(assemble(evidence.slice(1),now).records.length,0)
 assert.deepEqual(retain({},evidence,Date.parse(date)),[])
 for(const source of evidence){
  for(const patch of [
   {source:{...source.source,ok:false}},
   {source:{...source.source,url:'https://example.org/changed'}},
   {records:[]},{records:[{...source.records[0],stale:true}]}
  ])assert.deepEqual(retain({},evidence.map(s=>s===source?{...s,...patch}:s)),[])
  assert.deepEqual(retain({},[...evidence,source]),[])
  assert.deepEqual(retain({},evidence.filter(s=>s!==source)),[])
 }
 for(const patch of [{ref:'other'},{stale:true},{disputed:true},{disposition:'Withdrawn'},
  {deadline:'2027-01-14T22:00:00Z'},{rule:''},{eligibility:''},{priorAttendance:true},{invitation:false}]){
  assert.deepEqual(retain(patch),[])
 }
})
test('a changed date, incomplete invitation, or partial attachment table cannot create a subcontractor quote',()=>{
 for(const [key] of [...ericksonTrades,...ericksonEvidence]){
  assert.throws(()=>parseFeed(key,'<title>Maintenance</title>',now))
 }
 const shell='<title>Bid Center - Erickson Hall Construction</title> Subcontractor Portal Current Bid Opportunities'
 const entry='<div class="child-toggle">Morse HS Whole Site Modernization Phase 4 | Bids Due: 1/12/2027 <table>Bid Date: 1/12/2027 @ 2:00 PM</table>'
 for(const item of [entry,entry+entry,entry.replace('2:00 PM','1:00 PM'),'Cancelled '+entry]){
  assert.deepEqual(parseFeed(trade[0],shell+item,now),[])
 }
 assert.deepEqual(parseFeed(register[0],'San Diego USD - '+ref+' :: Addenda page-project-addenda <tr class="file-29571"><td>Addendum 7 12.22.26</td></tr>',now),[])
 assert.deepEqual(parseFeed(district[0],'San Diego USD - '+ref+' <div class="project-details ">Closed Bid Date 1/14/27 2:00pm</div>',now),[])
})
test('an empty, reordered or unreviewed addendum section blocks a quote before file rows change',()=>{
 const headings=ids=>ids.map(n=>'Addendum '+n+' (click to expand/collapse)').join(' ')
 const current=[1,2,3,4,5,6,7]
 assert.ok(reviewedMorseSections(headings(current)+' Addendum No. 3_Morse HS Addendum 7 12.22.26'))
 for(const ids of [[...current,8],[...current,7],current.slice(0,6),[1,2,3,4,5,7,6]]){
  assert.equal(reviewedMorseSections(headings(ids)),false)
 }
 assert.equal(reviewedMorseSections(headings(current)+' Addendum No. 8'),false)
})
test('only the earlier portal submission enters the trade calendar',()=>{
 const b={...retain()[0],checkedAt:new Date(now).toISOString(),stage:'Trade invitation'}
 const {firms,people}=boardTeams([b],[],{sources:[]})
 const row={id:b.id,name:b.title,stage:b.stage,city:b.city,source:b.url,signal:true,boards:[b],contacts:people,
  firms,bids:[],changes:[],trades:[],suggested:[],clues:[]}
 const priced=tradePricing(classify(row,now))
 assert.deepEqual(priced.quotes.map(q=>q.date),[date])
 assert.equal(priced.requests[0].email,undefined)
 assert.match(priced.requests[0].note,/BuildingConnected/)
 assert.deepEqual(tradePricing(classify(row,Date.parse(date))).quotes,[])
})
