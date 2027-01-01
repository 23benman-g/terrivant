import test from 'node:test'
import assert from 'node:assert/strict'
import {parseFeed} from '../lib/monitor.mjs'
import {ucsfOwners,ucsfEvidence,ucsfTrades,ucsfDocument,reconcileUcsf} from '../lib/ucsf-bids.mjs'
import {boardTeams} from '../lib/channel.mjs'
import {classify,tradePricing} from '../public/rank.js'

const now=Date.parse('2027-01-01T20:00:00Z')
const [directory,notice]=ucsfEvidence
const [trade]=ucsfTrades
const [campus]=ucsfOwners
const card=(title,ref,url)=>'<div class="announcement-row views-row"><h4 class="field-content">'+title+
 '</h4> Project No: '+ref+' <a href="'+new URL(url).pathname+'">Download notice</a></div>'
const header='<title>Advertisement for Bids | UCSF Real Estate</title>'
const listing=card('MISSION BAY HOSPITAL (MB) HUGS INFANT SECURITY SYSTEM','PRO-000122',notice[2])
const pkg=card('BP#66 MACC Units - UCSF Health Helen Diller Hospital','PRO-000002',trade[2])
const index=(s,t=now)=>parseFeed(directory[0],header+s,t)
const checked=([,name,url],records)=>({source:{name,url,ok:true},records})

test('current advertisements resolve by exact package, not a project number shared across trades',()=>{
 assert.deepEqual(index(pkg+listing).map(r=>r.id),['ucsfhugs','ucsf66'])
 assert.deepEqual(index(pkg+pkg+listing).map(r=>r.id),['ucsfhugs'])
 for(const bad of [pkg.replace('BP#66','BP#68'),pkg.replace('units-','units-2-'),pkg+' Closed',
   pkg.replace('PRO-000002','PRO-000004'),pkg+'<a href="/document/update">Addendum</a>','<!--'+pkg+'-->']){
  assert.deepEqual(index(bad+listing).map(r=>r.id),['ucsfhugs'])
 }
 assert.deepEqual(index(pkg,Date.parse('2027-01-21T23:00Z')),[])
 assert.throws(()=>parseFeed('ucsfindex','maintenance',now))
})
test('only the reviewed documents may supply terms, never a replaced file or an HTML login page',()=>{
 assert.equal(ucsfDocument(directory[2]),false)
 for(const [key,,url] of [...ucsfTrades,...ucsfEvidence.slice(1)]){
  assert.equal(ucsfDocument(url),true)
  assert.equal(ucsfDocument(url+'-changed'),false)
  for(const body of [Buffer.from('PK modified'),Buffer.from('%PDF- changed'),'<html>Log in</html>']){
   assert.throws(()=>parseFeed(key,body,now))
  }
  assert.throws(()=>parseFeed(key,Buffer.from('<html>Maintenance</html>'),Date.parse('2026-12-02T12:00Z')))
  const expired=Buffer.from(url.endsWith('-pdf')?'%PDF-1.5':'PK\x03\x04')
  assert.deepEqual(parseFeed(key,expired,Date.parse('2027-03-01T12:00Z')),[])
 }
})
function project(board){
 const m={...board,checkedAt:new Date(now).toISOString()}
 const {firms,people}=boardTeams([m],[],{sources:[]})
 return classify({id:m.id,name:m.title,stage:m.stage,city:m.city,source:m.url,signal:true,boards:[m],contacts:people,
  firms,bids:[],changes:[],trades:[],suggested:[],clues:[]},now)
}
test('Mission Bay retains a mandatory walk and a prime clock, without a trade cutoff',()=>{
 const source=checked(directory,index(listing))
 const doc=checked(notice,index(listing))
 const row={id:'ucsfroom-hugs',title:'HUGS',ref:'PRO-000122',city:'San Francisco',stage:'Bid notice',
  source:campus[1],url:campus[2]+'/projects/6b1ae18e7a6b6136412b5fa9',ownerBid:true,
  deadline:'2027-01-20T14:00:00-08:00',walk:'2027-01-05T10:00:00-08:00',requiresWalk:true,
  eligibility:'C-10 electrical and C-7 low-voltage subs must attend the full conference and walk to quote a GC. B-licensed primes must also attend and file Exhibit 13 by January 5 at 5 PM PT.'}
 const keep=(delta={},results=[doc,source])=>reconcileUcsf([{...row,...delta}],results,now)
 assert.deepEqual(keep(),[row])
 assert.equal(keep({},[source]).length,0)
 assert.equal(keep({},[doc,{...source,source:{...source.source,ok:false}}]).length,0)
 for(const delta of [{stale:true},{invitation:true},{requiresWalk:false},{walk:''},{eligibility:''},{deadline:'2027-01-20T15:00:00-08:00'}]){
  assert.deepEqual(keep(delta),[])
 }
 const data=project(row)
 assert.deepEqual(data.events.map(x=>x.label),['Site visit · mandatory','Agency bid due'])
 assert.equal(data.quotes.length,0)
})
test('HBW shortlisted firms need prior attendance and the restricted proposal never enters open pricing',()=>{
 const row={id:'ucsf66-package',title:'MACC units',ref:'PRO-000002 · BP66',city:'San Francisco',agency:trade[3],
  source:trade[1],url:trade[2],invitation:true,priorAttendance:true,quoteBasis:'notice',rule:'Submit via BuildingConnected.',deadline:'2027-01-21T23:00:00.000Z',
  eligibility:'Only Van Mulder Sheet Metal, Frank M. Booth, Mauck Sheet Metal and Sonoma Fabricators are listed. C-43 and attendance at the December 10 online conference required.'}
 const keep=(delta={})=>reconcileUcsf([{...row,...delta}],[checked(directory,index(pkg))],now)
 for(const delta of [{priorAttendance:false},{eligibility:''},{eligibility:'Open to applicants'},{stale:true},{disputed:true}]){
  assert.deepEqual(keep(delta),[])
 }
 const [notice]=keep()
 assert.equal(notice.stage,'Restricted trade proposal')
 const data=project(notice)
 assert.equal(data.requests[0].priorAttendance,true)
 assert.match(data.requests[0].eligibility,/Sonoma Fabricators/)
 assert.equal(tradePricing(data).quotes.length,0)
 assert.equal(tradePricing(data).requests.length,0)
})
