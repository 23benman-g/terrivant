import test from 'node:test'
import assert from 'node:assert/strict'
import {bayRoomFeeds,bayRoomOutreach,checkKenwood,reconcileBayRooms} from '../lib/bay-rooms.mjs'
import {parseFeed,assemble} from '../lib/monitor.mjs'
import {revisionDelta} from '../lib/project-updates.mjs'
import {combine} from '../lib/records.mjs'

const now=Date.parse('2027-01-01T12:00:00Z')
const [,,url,agency,,parse]=bayRoomFeeds[0]
const entry=(id='6724387',project='Fresenius Kidney Care',place='Stockton',address='3115 West March Lane',zip='95219',dt='1/19/2027 5:00:00 PM CT')=>{
 const values=['Location',address+', '+place+', California '+zip,'Contact','<a href="mailto:quotes@tri-north.com" class="mail">Estimator</a>','Phone Number','','Bid Date',dt,'Fax','']
 return '<div class="project"><p class="title"><a href="//app.isqft.com/services/go/ppr/'+id+'">'+project+' - '+place+' CA - All Trades</a></p><ul>'+values.map((v,i)=>'<li class="'+(i%2?'fixed':'label')+'">'+v+'</li>').join('')+'</ul></div>'
}
const head='<title>Tri-North Builders</title><img src="/ProjectPlanRoom/GetGcLogo/10065043">Currently Bidding Projects Powered by iSqFt:'
const run=(row,at=now)=>parse(head+row,{url,now:at})
test('contractor room keeps its Central time and resolves same-hour California projects on separate dates',()=>{
 const results=run(entry()+entry('6726860','Sweetgreen','San Diego','1011 Union St','92101','1/8/2027 5:00:00 PM CT'))
 assert.deepEqual(results.map(r=>[r.city,r.deadline]),[['Stockton','2027-01-19T23:00:00.000Z'],['San Diego','2027-01-08T23:00:00.000Z']])
 assert.match(results[0].rule,/5:00:00 PM CT/)
 assert.equal(results[1].scope,'All trades')
 assert.deepEqual(run(entry(),Date.parse(results[0].deadline)),[])
})
test('Tri-North recognizes new California all-trades invitations and rejects ambiguous Central time',()=>{
 const room=dt=>entry('6900000','Sample shop','Novato','1 Example Way','94945',dt)
 assert.equal(run(room('3/15/2027 4:00:00 PM CT'))[0].deadline,'2027-03-15T21:00:00.000Z')
 for(const dt of ['3/14/2027 2:20:00 AM CT','3/13/2027 4:00:00 PM PT','3/13/2027','2/29/2027 1:00:00 PM CT','4/31/2027 5:00:00 PM CT','3/15/2027 15:00:00 AM CT'])assert.deepEqual(run(room(dt)),[])
 assert.deepEqual(run(room('11/7/2027 1:20:00 AM CT'),Date.parse('2027-10-29T16:00:00Z')),[])
})
test('stale, reassigned, duplicate and non-trade notices do not produce a cutoff',()=>{
 const item=entry()
 for(const body of [item+item,item.replace('All Trades','Owner bid'),item.replace('3115','3125'),item.replace('California','Illinois'),
  item.replace('Stockton CA','Napa CA'),item.replace('5:00:00 PM CT','5:00:00 PM CT or tomorrow'),item.replace('@tri-north','@other'),
  item.replace('Bid Date','Bid Date Cancelled'),item.replace('5:00:00 PM CT','<del>5:00:00 PM CT</del>'),
  item.replace('6724387','6726860'),item.replace('All Trades','Prequalification'),item.replace('Bid Date','Quote Requested')]){
  assert.deepEqual(run(body),[])
 }
 assert.throws(()=>parse(head+item,{now,url:'https://example.org'}))
 assert.throws(()=>parse(head.replace('Tri-North Builders','Unrelated')+item,{url,now}))
})
test('Stockton public calendar never replaces the actual GC time and the same job stays a single record',()=>{
 const index={city:'Stockton',stage:'Sub-bids only',listedDate:'2027-01-19',url:'https://login.onlineplanservice.com/ca/projects/preview/fresenius-kidney-care-stockton-ca-sub-bids-stockton-2172062spov'}
 const invite={...run(entry())[0],url,agency,invitation:true}
 const [confirmed,...others]=reconcileBayRooms([index,{...invite}])
 assert.equal(others.length,0)
 assert.equal(confirmed.corroborated,index.url)
 assert.equal(confirmed.deadline,invite.deadline)
 assert.deepEqual(reconcileBayRooms([index]),[index])
 const [changed]=reconcileBayRooms([{...index,listedDate:'2027-01-20'},{...invite}])
 assert.equal(changed.deadline,'')
 assert.ok(changed.disputed)
})
const plain={_id:'6b25cffc997302e6f42a2b2c',number:'26041099',name:'Kenwood Fire Station Remodel',location:{city:'Kenwood',state:'CA',country:'US'},
 dateBidsDue:'2027-01-15T22:00:00.000Z',dateJobWalk:'2027-01-05T17:30:00.000Z',datePublished:'2026-12-24T00:35:41.998Z'}
const max={...plain,_id:'6b2c4cece0a51682097afa08',name:plain.name+' - Stipulated Max',
 description:'We are soliciting bids as a stipulated max. We accept lower proposals but proposals beyond the assigned value will be deemed unresponsive.'}
function review(extra){
 const info={deadline:plain.dateBidsDue,walk:plain.dateJobWalk}
 checkKenwood(info,plain,[plain,...extra],now)
 return info
}
test('Kenwood links capped scope terms once, preserves deadline, hides a tentative walk',()=>{
 const result=review([{...max,description:max.description+' Pending Job Walk'}])
 assert.equal(result.deadline,plain.dateBidsDue)
 assert.equal(result.walk,'')
 assert.equal(result.documents.length,1)
 assert.ok(result.documents[0].url.endsWith(max._id))
 assert.match(result.eligibility,/maximum values/)
 assert.match(result.supplement,/Pending Job Walk/)
 assert.equal(checkKenwood({},max,[plain,max],now),false)
 assert.equal(review([max]).walk,plain.dateJobWalk)
})
test('Kenwood puts changes in pricing terms, missing notices and mismatched deadlines on hold',()=>{
 for(const sample of [[],[max,max],[{...max,number:'other'}],[{...max,description:'Terms changed'}],
  [{...max,dateBidsDue:'2027-01-17T22:00:00Z'}],[{...max,description:max.description+' Bids due 01/15/2027 3:00 PM'}],
  [{...max,description:max.description+' Quotes due January 14 by 4pm'}],
  [{...max,description:max.description+' Cancelled'}]])assert.ok(review(sample).hold)
})

const mockPage=(action,html)=>'<title>San Francisco Public Utilities Commission</title><form action="'+action+'">'+html+'</form>'
const heading='8-inch Ductile Iron Water Main'
const calendar=(day='1/7/2027')=>mockPage('BidList.aspx','Bid Due <a href="bidDetail.aspx?bidid=4622">'+
 ['WD-2918',heading,day,'10/19/2026','12/2/2026'].map((v,i)=>'<span class="col'+(i+1)+'">'+v+'</span>').join('')+'</a>')
const request=mockPage('BidLbeList.aspx?bidid=4622','SUB REQUESTS WD-2918: '+heading+
 ['Contact: Cratus, Inc. | estimating@cratusinc.com.',
  'Speciality: Cratus, Inc. is requesting quotes from certified CMD LBE firms. Sewer Bypass Pumping, Traffic Control, Paving, Electrical, Trucking, Ductile Iron Pipe.',
  'Record created: 11/20/26'].map(v=>'<span class="col6">'+v+'</span>').join(''))
const docs=(newest='Addendum No. 04')=>mockPage('DocList.aspx?bidid=4622','WD-2918 '+heading+
 '<span class="col_date">12/24/2026</span><span class="col_title">WD-2918 - '+newest+'</span>'+
 '<span class="col_date">12/22/2026</span><span class="col_title">WD-2918 - Addendum No. 3</span> 1-2 of 12')
function sfBuild(cal=calendar(),body=request,files=docs()){
 const inputs=[['sfpubids',cal],['sfpu4622',body],['sfpudoc4622',files]]
 return assemble(inputs.map(([key,payload])=>{
  const [,name,url]=bayRoomOutreach.find(([k])=>k===key)
  return {source:{name,url,ok:!!payload},records:payload?parseFeed(key,payload,now):[]}
 }),now).records
}
test('SFPUC contractors supply a named route to quote, with only the agency date and never a pricing clock',()=>{
 const [row,...rest]=sfBuild()
 assert.equal(rest.length,0)
 assert.equal(row.market,'peninsula')
 assert.equal(row.listedDate,'2027-01-07')
 assert.equal(row.agencyDay,true)
 assert.match(row.id,/^sfpu4622-[a-f0-9]{20}$/)
 assert.equal(row.stage,'Sub-bids only')
 assert.equal(row.people[0].email,'estimating@cratusinc.com')
 assert.equal(row.documents.length,2)
 assert.equal(row.deadline,'')
 assert.ok(!row.invitation)
 const [changed]=sfBuild(calendar('1/18/2027'))
 assert.equal(changed.listedDate,'2027-01-18')
 assert.equal(changed.deadline,'')
})
test('An unavailable, expired, contradictory or replaced SFPUC posting cannot create a lead',()=>{
 for(const cal of [null,calendar('1/1/2027'),calendar('2/29/2027'),calendar('1/7/2027 2pm'),calendar()+calendar(),
  calendar().replace('WD-2918','WD-2946'),calendar().replace(heading,heading+' awarded'),calendar().replace('4622','4623')]){
  assert.deepEqual(sfBuild(cal),[])
 }
 for(const body of [null,request+request,request.replace('LBE','Other'),request.replace('@cratusinc.com','@cratusinc.com.example'),
  request.replace('Paving','Roofing'),request.replace('Trucking','Trucking by others'),request+' Withdrawn',
  request.replace('Paving','<del>Paving</del>'),request.replace('Paving','Paving due 1/4/2027')]){
  assert.deepEqual(sfBuild(calendar(),body),[])
 }
 assert.throws(()=>sfBuild(calendar(),request.replace('bidid=4622','bidid=4632')))
 assert.deepEqual(sfBuild(calendar(),request,docs('Cancellation')),[])
})
test('An unavailable SFPUC calendar leaves prior estimating leads stale instead of announcing a withdrawal',()=>{
 const [record]=sfBuild()
 const byKey=key=>bayRoomOutreach.find(([id])=>id===key)[1]
 const offline=assemble([{source:{name:byKey('sfpubids'),ok:false},records:[]},
  {source:{name:byKey('sfpu4622'),ok:true},records:parseFeed('sfpu4622',request,now)}],now)
 const next=combine({records:[record],sources:[{name:byKey('sfpu4622'),ok:true}]},offline,new Date(now).toISOString())
 assert.equal(next.records[0].stale,true)
 assert.equal(next.history.length,0)
})
test('SFPUC detects a new public addendum title, never asserts access to signed-in files or invents a removal',()=>{
 const [row]=sfBuild(),a=row.revisionCheck
 assert.equal(a.status,'partial')
 assert.deepEqual(a.labels,['Addendum 4 · 2026-12-24'])
 assert.deepEqual(a.documents,[])
 const [latest]=sfBuild(calendar(),request,docs('Addendum No. 5'))
 assert.deepEqual(revisionDelta(a,latest.revisionCheck).fields,['addenda'])
 const [offline]=sfBuild(calendar(),request,null)
 assert.equal(offline.revisionCheck,undefined)
 assert.equal(revisionDelta(a,offline.revisionCheck),undefined)
 assert.throws(()=>sfBuild(calendar(),request,docs().replace('12/24/2026','01/03/2027')))
 assert.throws(()=>sfBuild(calendar(),request,docs().replace('WD-2918 - Addendum','WD-2946 - Addendum')))
 assert.throws(()=>sfBuild(calendar(),request,docs().replace('1-2 of 12','1-3 of 12')))
})
