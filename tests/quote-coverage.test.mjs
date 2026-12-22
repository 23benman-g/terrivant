import test from 'node:test'
import assert from 'node:assert/strict'
import {parseFeed,assemble} from '../lib/monitor.mjs'
import {classify} from '../public/rank.js'
import {quoteCopy,referralDraft} from '../public/quote-inquiry.js'
import {suggest} from '../public/invitation.js'
const now=Date.parse('2026-12-21T23:00:00Z')
const source='https://example.org/price'
const project={id:'example',name:'Unit 8',city:'Oakland',contacts:[],bids:[],boards:[],requests:[],changes:[],firms:[]}
const req={role:'Soliciting quotes',name:'Example Builders',person:'Pat West',source}
const price='2027-01-05T16:00:00Z'
const paid={...req,quoteDeadline:price}
const entry={...project,requests:[paid],quotes:[{quote:true,url:source,date:price,label:'Quote to '+paid.name}]}
test('a private copy can use only this exact published clock and recipient',()=>{
 const q=quoteCopy(entry,paid,'Tile',now)
 assert.deepEqual([q.company,q.date,q.time,q.link,q.scope],['Example Builders','2027-01-05','08:00',source,'Tile'])
 assert.equal(quoteCopy(entry,{...paid},'',now),undefined)
 for(const change of [{dateWarning:'Reviews pending'},{contacts:[{portalOnly:true}]},{bids:[{restrictedContact:true}]},{terminal:true},
  {quotes:[{...entry.quotes[0],label:'Quote to another firm'}]},{quotes:[]}]){
  assert.equal(quoteCopy({...entry,...change},paid,'',now),undefined)
 }
 assert.equal(quoteCopy(entry,paid,'',Date.parse(price)),undefined)
 assert.equal(entry.quotes[0].date,price)
})
test('a pending inquiry cannot borrow the prime deadline, an unrelated contact or a parameterized URL',()=>{
 const f={...req,source:source+'?id=71',checkYear:true,primeDeadline:price}
 const r={...entry,contacts:[{person:f.person,email:'other@example.org',source,projectNamed:true}],requests:[f]}
 const q=quoteCopy(r,f,'',now)
 assert.deepEqual([q.date,q.time,q.link,q.email],['','','',''])
 assert.equal(q.contact,f.person)
 const alt={...paid,priceProposal:true}
 assert.equal(quoteCopy({...entry,requests:[alt]},alt,'',now),undefined)
})
test('conflicting package replies begin with the firm only, with neither published candidate time',()=>{
 const pack={conflict:true,firm:'Example Build',bodyDeadline:price,headingDeadline:'2027-01-05T19:00:00Z'}
 const r={...project,source,package:pack,signal:true,quotes:[],status:'package',dateWarning:'Conflict',boards:[{id:project.id,url:source,checkedAt:new Date(now-10000).toISOString(),package:pack}]}
 const q=quoteCopy(r,null,'',now)
 assert.deepEqual([q.company,q.date,q.time,q.email],['Example Build','','',''])
 assert.equal(quoteCopy(r,null,'',Date.parse(price)),undefined)
})
test('reply extraction validates named weekdays, month spelling and canceled invitations',()=>{
 assert.equal(suggest('Trade quote cutoff: Tuesday, January 5, 2027 at 8:00 AM PT').time,'08:00')
 for(const text of ['Quotes due: Monday, January 5, 2027 at 8 AM PT','Quotes due: Janfoo 5, 2027 at 8 AM PT',
 'Quotes due: NOT January 5, 2027 at 8 AM PT','Quotes due: January 5, 2027 at 8 AM PT\nOn hold',
 'Prime bid deadline: January 5, 2027 at 8 AM PT','Quote deadline: Tuesday, January 5, 2027 at 8 AM PDT'])assert.equal(suggest(text).time,undefined)
})
test('property referrals ask only about public routing and have no bid authority',()=>{
 const contact={programReferral:true,propertyReferral:true,fieldReview:true,phone:'555-555-0177',source,contactSource:source}
 const r={...project,signal:false,address:'10 Example St',contacts:[contact]}
 assert.match(referralDraft(r,contact).body,/public property management/)
 assert.equal(referralDraft({...r,signal:true},contact),undefined)
})
const tr=(...cells)=>'<tr>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>'
const journal=(town='CA | Oakland',id='13999',d='01 | 14 | 27',title='Firm | Work')=>tr(...[town,d,title,'DVBE'].map(x=>'<a href="https://www.compliancenews.com/trade-journal-detail/1/'+id+'">'+x+'</a>'))
test('journal dates stay out of trade clocks and exclude the currently monitored ad and nonlocal jobs',()=>{
 const a=journal()
 const seen=parseFeed('compliance',a+a+journal('CA | Stockton')+journal('CA | Concord','13659')+
  journal('OR | Oakland','11321')+journal('CA | Oakland','13995','12 | 20 | 26')+
  journal('CA | Oakland','12212','01 | 14 | 27','Business | Canceled')+a.replace('www.compliancenews.com','wrong.invalid'),now)
 assert.equal(seen.length,1)
 assert.deepEqual([seen[0].deadline,seen[0].listedDate,seen[0].stage],['','2027-01-14','Sub-bids only'])
 assert.throws(()=>parseFeed('compliance','blocked',now))
})
test('new plan room requires a public trade request with future local closing time',()=>{
 const p={_id:'a'.repeat(24),name:'Roofing',location:{state:'CA',country:'US',city:'Richmond'},datePublished:'2026-12-20T15:00:00Z',dateBidsDue:price,description:'Subcontractor quotes requested'}
 const run=(over={},key='54f3fa0075763607000c9745')=>parseFeed('bcbeals','BC.publicPage = '+JSON.stringify({company:{_id:key},projects:[{...p,...over}]})+';',now)
 assert.equal(run()[0].deadline,'2027-01-05T16:00:00.000Z')
 assert.equal(run({description:'Owner bid deadline'}).length,0)
 assert.equal(run({location:{...p.location,city:'San Mateo'}}).length,0)
 assert.equal(run({dateBidsDue:'2026-12-20T20:00:00Z'}).length,0)
 assert.throws(()=>run({},'b'.repeat(24)))
})
const rn='Chip Seal Rock and Trucking Services',stamp='01/28/2027 2:00 PM'
const list='Construction projects filtered by county'+tr('<a href="/ca/projects/preview/chip-seal-rock-and-trucking-services-various-cities-8783062spoc">'+rn+'</a>','Various Cities','Alameda','01/28/2027','Public Works')
const dates='Current Contracting Opportunities'+tr('<a href="/do-business-with-us/contracting-opportunities/current-bid/?bidid=3283">RFQ #902822</a>',rn,stamp,'Details')
const buyer='Contracting opportunity Bid Number RFQ #902822 '+rn+' Category Goods and Services Due Date/Time '+stamp+' <span>Contact Person</span><p><a href="mailto:buyer@acgov.org">Sample Buyer</a><a href="tel:(510) 555-0100">(510) 555-0100</a></p> BACK TO TOP'
const check=(body=buyer,index=dates,listing=list)=>assemble([['idxala',listing],['aglist',index],['agtrucking',body]].map(([key,doc])=>({source:{name:key,ok:true},records:parseFeed(key,doc,now)}))).records
test('county buyer response requires a three-way match, preserves the board ID and never counts as a trade',()=>{
 const [row]=check()
 assert.equal(row.id,'idxala-d354a59c68657199d448')
 assert.equal(row.people[0].email,'buyer@acgov.org')
 const live=classify({...project,signal:true,stage:row.stage,boards:[row]},now)
 assert.equal(live.events[0].label,'Agency RFQ due')
 assert.equal(live.events[0].url,row.agencySource)
 assert.equal(live.quotes.length,0)
 for(const [m]of[check(buyer.replace('2:00','3:00')),check(buyer.replace('902822','902823')),check(buyer,dates.replace('01/28','01/29')),
  check(buyer,dates,list.replace('Various Cities','Oakland')),check(buyer.replace('BACK TO TOP','Revised BACK TO TOP'))]){
  assert.equal(m.deadline,'')
  assert.equal(m.people,undefined)
 }
})
import {applyReview} from '../lib/field-review.mjs'
import {boardTeams} from '../lib/channel.mjs'
import {contactType} from '../public/insights.js'
test('county review keeps the role and instructions only for a matching buyer',()=>{
 const [board]=check()
 const role='County purchasing contact · RFQ 902822'
 const record={name:board.title,city:board.city,source:board.url,listing:board.listedDate,clues:[],firms:[],people:[{
  person:'Sample Buyer',role,source:board.agencySource,email:'buyer@acgov.org',phone:'510-555-0100',note:'Reviewed county instructions'}]}
 for(const changed of [false,true]){
  const m=structuredClone(board)
  m.checkedAt=new Date(now).toISOString()
  if(changed)m.people[0].email='replacement@acgov.org'
  const contacts=boardTeams([m],[],{sources:[]}).people
  const r={...project,signal:true,boards:[m],source:m.url,city:m.city,name:m.title,id:m.id,contacts,clues:[],trades:[],suggested:[]}
  applyReview(r,{rows:{[r.id]:record},teams:{},checked:'2026-12-21'},now)
  assert.equal(r.contacts.length,1)
  assert.equal(r.contacts[0].email,m.people[0].email)
  assert.equal(!!r.contacts[0].fieldReview,!changed)
  if(!changed){
   assert.equal(r.contacts[0].role,role)
   assert.equal(contactType(r.contacts[0]),'Project lead')
   assert.equal(r.contacts[0].note,record.people[0].note)
  }
 }
})
test('the county clock remains available on closing day until its exact Pacific time',()=>{
 const parse=t=>assemble([['idxala',list],['aglist',dates],['agtrucking',buyer]].map(([key,html])=>({source:{name:key,ok:true},records:parseFeed(key,html,Date.parse(t))}))).records[0]
 assert.equal(parse('2027-01-28T21:59Z').deadline,'2027-01-28T14:00:00-08:00')
 assert.equal(parse('2027-01-28T22:00Z').deadline,'')
})
