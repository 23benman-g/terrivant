import test from 'node:test'
import assert from 'node:assert/strict'
import {parseFeed,assemble,monitor} from '../lib/monitor.mjs'
import {boardTeams} from '../lib/channel.mjs'
import {classify} from '../public/rank.js'

const now=Date.parse('2027-01-01T16:07:44Z')
const company={_id:'5430e7be5cdc2e0300dd8cb7',name:'Bay Cities Paving & Grading Inc.'}
const url='https://app.buildingconnected.com/public/'+company._id
const schedule='https://www.baycities.us/bid-room/'
const header='<p>Kindly submit all quotes prior to the deadline to <a href="mailto:estimating@baycities.us">estimating@baycities.us</a></p>'+
 '<p>Public Plan Room: <a href="'+url+'">Building Connected</a></p><th>Bid Time</th>'
const station='<tr><td><p><strong>Dublin / Pleasanton Access Improvements</strong><br>BART<br>Prime | $12,000,000.00</p></td><td>Tuesday, January 12</td><td>2:00PM</td></tr>'
const road='<tr><td><p><strong>CDOT 04-2Y3014 Hwy 123 Berkeley &amp; Albany</strong><br>Caltrans<br>Prime | $22,000,000.00</p></td><td>Wednesday, January 13</td><td>2:00PM</td></tr>'
const bart={_id:'6afdf2dd71ced170d6aea47b',number:'260254',name:'BART - Dublin/Pleasanton Pedestrian Access',
 location:{city:'Pleasanton',state:'CA',country:'US'},datePublished:'2026-11-18T18:54:03.294Z',dateBidsDue:'2027-01-12T20:00:00.000Z'}
const hwy={_id:'6b1093ebab8e8425ec77091a',number:'260250',name:'CDOT 04-2Y3014 Hwy 123 Berkeley & Albany',
 location:{city:'Berkeley',state:'CA',country:'US'},datePublished:'2026-12-01T18:00:00.000Z',dateBidsDue:'2027-01-13T20:00:00.000Z'}
const room=(projects,owner=company)=>'BC.publicPage = '+JSON.stringify({company:owner,projects})+';'
function join(calendar=header+station,jobs=[bart],time=now,ok=true){
 const a={source:{ok:true,name:'Bay Cities bid room'},records:parseFeed('baycities',calendar,time)}
 const b={source:{ok,name:'Bay Cities · contractor invitations'},records:parseFeed('bcbay',room(jobs),time)}
 return assemble([a,b],time)
}
test('two yearless Bay Cities dates resolve only against the linked, exact contractor packages and retain one row per job',async()=>{
 const calendar=header+station+road
 const portal=room([bart,hwy])
 const raw=parseFeed('baycities',calendar,now)
 assert.ok(raw.every(m=>m.joinTo==='bay-calendar'&&!m.deadline))
 const watch=await monitor({now,request:async dest=>dest===schedule?new Response(calendar):dest===url?new Response(portal):new Response('',{status:403})})
 assert.equal(watch.sources.find(s=>s.url===schedule).count,2)
 const records=watch.records.filter(r=>r.url===schedule||r.url.startsWith(url))
 assert.equal(records.length,2)
 for(const [i,item] of records.entries()){
  const project=[bart,hwy][i]
  assert.equal(item.stage,'Prime bid date')
  assert.equal(item.tradeRequests.length,1)
  const [price]=item.tradeRequests
  assert.equal(price.source,url+'/projects/'+project._id)
  assert.equal(price.quoteDeadline,project.dateBidsDue)
  assert.equal(price.primeDeadline,item.deadline)
  assert.equal(Date.parse(item.deadline)-Date.parse(price.quoteDeadline),7200000)
  assert.equal(price.primeSource,schedule)
  const boards=[{...item,checkedAt:new Date(now).toISOString()}]
  const firms=boardTeams(boards,[],watch).firms
  const r={signal:true,stage:item.stage,boards,changes:[],bids:[],firms}
  const result=classify(r,now)
  assert.equal(result.quotes.length,1)
  assert.deepEqual(result.events.map(e=>e.date),[project.dateBidsDue,item.deadline])
  assert.equal(classify(r,Date.parse(project.dateBidsDue)).quotes.length,0)
 }
})
test('a missing year never comes from the server clock, an unrelated invitation or a conflicting calendar',()=>{
 assert.equal(join(undefined,[bart],Date.parse('2026-12-22T10:00Z')).records[0].deadline,'2027-01-12T14:00:00-08:00')
 for(const change of [station+station,station.replace('Tuesday','Monday'),station.replace('January 12','January 19'),
  station.replace('January','February'),station.replace('2:00PM','11:00AM'),station.replace('2:00PM','12:00PM'),
  station.replace('2:00PM','14:00'),station.replace('BART','Other'),station.replace('Prime','Sub'),station.replace('Prime','Cancelled Prime'),
  station.replace('Access','Other'),station.replace('Tuesday, January 12','<del>Tuesday, January 12</del>')]){
  assert.equal(join(header+change).records.length,0,change)
 }
 for(const change of [header.replace('href="'+url,'data-href="'+url),header.replace('estimating@baycities.us</a>','other@example.invalid</a>'),
  header.replace(url,url+'x'),header.replace('all quotes','forms')]){
  assert.equal(join(change+station).records.length,0)
 }
 for(const change of [{number:'260250'},{name:'BART - Different scope'},{location:hwy.location},
  {_id:hwy._id},{isPaused:true},{status:'closed'},{dateBidsDue:'2027-01-13T20:00:00Z'},{dateBidsDue:'2027-01-12T22:30:00Z'}]){
  assert.equal(join(undefined,[{...bart,...change}]).records.length,0)
 }
 for(const jobs of [[],[hwy],[bart,bart],[bart,{...bart,_id:hwy._id}]])assert.equal(join(undefined,jobs).records.length,0)
 assert.equal(join(undefined,[bart],now,false).records.length,0)
 assert.equal(join(undefined,[bart],Date.parse(bart.dateBidsDue)).records.length,0)
 assert.throws(()=>parseFeed('bcbay',room([bart],{...company,name:'Other builder'}),now))
})
test('an obsolete A&B solicitation cannot attach to the later Bay Cities prime schedule',()=>{
 const body='A&B Construction requests Subcontractor Quotes DUBLIN / PLEASANTON ACCESS IMPROVEMENTS Bid/Contract # 57RR-112 Awarding Agency BART Bid Date 01/05/2027 at 14:00 Project Details Robert Rosas bids@a-bconstruction.net Submit prior to 10:00 AM on the Bid Date.'
 const results=[['baycities','Bay Cities bid room',header+station],['bcbay','Bay Cities · contractor invitations',room([bart])],['abrail','A&B · Dublin / Pleasanton trade request',body]]
 const watch=assemble(results.map(([key,name,html])=>({source:{name,ok:true},records:parseFeed(key,html,now)})),now)
 assert.equal(watch.records.length,1)
 assert.equal(watch.records[0].tradeRequests.length,1)
 assert.equal(watch.records[0].tradeRequests[0].name,'Bay Cities Paving & Grading, Inc.')
})
