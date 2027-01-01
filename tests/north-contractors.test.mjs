import test from 'node:test'
import assert from 'node:assert/strict'
import {northContactDetails,northContractorEvidence,reconcileNorthContractors} from '../lib/north-contractors.mjs'

const now=Date.parse('2027-01-01T08:00:00Z')
const source=key=>northContractorEvidence.find(([k])=>k===key)
const read=(key,body,ok=true)=>{
 const [,name,url,,,parse]=source(key)
 return {source:{name,url,ok},records:parse(body,{url,now},Buffer.from(body))}
}
const assemble=(row,...evidence)=>{
 const rows=row?[row]:[]
 reconcileNorthContractors(rows,evidence,now)
 return rows
}
const station='NFPD Fire Station 62 Sewer Connection'
const register=source('nh2374')[2]
const url=register.replace('/plan-holders/','/details/')
const notice={id:'nbnfp-check',url,ownerBid:true,ref:'NFPD 62',agency:'Novato Fire Protection District',city:'Novato',deadline:'2027-02-04T15:00:00-08:00'}
const page=station+' Status Accepting Bids Company &amp; Contacts Nute Engineering Mark Wilson 415-453-4480 x 208 m.wilson@nute-engr.com Location Novato <a href="/preview/document/2374/26126">NIB.pdf</a> Engineer’s Estimate $961,000'
const enrich=(html,fields={})=>northContactDetails({...notice,...fields},html,{key:'nbnfp',url,now})

test('Novato adds the published visit only to the reviewed notice and keeps the owner opening distinct',()=>{
 const row=enrich(page)
 assert.equal(row.requiresWalk,true)
 assert.equal(row.walk,'2027-01-07T10:00:00-08:00')
 assert.equal(row.people[0].company,'Nute Engineering')
 assert.equal(row.estimate,'$961,000')
 assert.equal(row.deadline,notice.deadline)
 assert.equal(row.invitation,undefined)
 assert.equal(enrich(page.replace('26126','26129')).walk,undefined)
 assert.equal(enrich(page,{deadline:'2027-02-05T15:00:00-08:00'}).walk,undefined)
 assert.equal(enrich(page,{stale:true}).people,undefined)
 assert.equal(enrich(page.replace('m.wilson','alternate')).people,undefined)
 assert.equal(enrich(page,{disputed:true}).people,undefined)
})
test('a register lists reviewed contractors with usable business numbers and cannot create an invitation',()=>{
 const tr=(firm,person,tel)=>'<tr><td class="company"><strong>'+firm+'</strong></td><td class="contact"><strong>'+person+'</strong> Tel: '+tel+'</td></tr>'
 const example=tr('Ghilotti Bros., Inc.','Alice Example','(415) 555-0110')
 const html=station+' :: Plan Holders :: BPX Printing &amp; Graphics <a href="'+url+'">Details</a>'+
  example+example+tr('McGuire and Hester','Josh Madrid','510-555-0111')+
  tr('JMB Construction,Inc.','Bad Phone','0000000000')+tr('Builders Exchange','Alice Example','415-555-0112')+
  '<del>'+tr('Kerex Engineering Inc.','Alice Example','925-555-0113')+'</del>'
 const r=read('nh2374',html)
 const row=()=>({...notice,documents:[{url:register}]})
 assert.deepEqual(assemble(null,r),[])
 const [m]=assemble(row(),r)
 assert.equal(m.holders.length,1)
 assert.equal(m.holders[0].phone,'415-555-0110')
 assert.equal(m.holders[0].source,register)
 assert.equal(m.deadline,notice.deadline)
 assert.equal(m.invitation,undefined)
 assert.equal(assemble(row(),read('nh2374',html,false))[0].holders,undefined)
 assert.equal(assemble({...row(),url:url+'x'},r)[0].holders,undefined)
 assert.throws(()=>read('nh2374',html.replace(url,url+'x')))
})
test('Overaa estimators appear only for the matching owner date and never provide a trade deadline',()=>{
 const html='Overaa Construction Bid Details for SASM: Gravity Thickener Improvement Project Owner Sewerage Agency of Southern Marin (SASM) Bid Time 01/13/2027 2:00 pm Description Location Mill Valley, CA Amount $1,700,000. Estimator Anna Stein 510 234-0926 annas@overaa.com Bid Walk'
 const m={ownerBid:true,city:'Mill Valley',agency:'Sewerage Agency of Southern Marin',ref:'Dodge 202600478731',deadline:'2027-01-13T14:00:00-08:00'}
 const [row]=assemble({...m},read('nhsasm',html))
 assert.equal(row.people.length,1)
 assert.equal(row.people[0].company,'Overaa Construction')
 assert.equal(row.people[0].quoteDeadline,undefined)
 assert.equal(row.deadline,m.deadline)
 assert.equal(row.tradeRequests,undefined)
 for(const change of [' revised',' postponed',' cancelled',' addendum 3']){
  assert.equal(assemble({...m},read('nhsasm',html+change))[0].people,undefined)
 }
 assert.equal(assemble({...m},read('nhsasm',html.replace('2:00','3:00')))[0].people,undefined)
})
test('CWS cross-check can support or hold the original time but cannot create a second quote',()=>{
 const html='CWS Construction Group Inc. - Upcoming Projects <div class="openProject panel panel-default"><a href="/projectID/386851/xyz">Marin County Office of Education HVAC Upgrade - 1111 Las Gallinas Ave. San Rafael, CA 94903</a> Bid Due Date: 1/5/2027 2:00 PM</div>'
 const m={id:'ads67971-check',city:'San Rafael',ref:'MCOE · equipment',invitation:true,deadline:'2027-01-05T22:00:00Z'}
 const r=read('nhcws',html)
 assert.deepEqual(assemble(null,r),[])
 assert.equal(assemble({...m},r)[0].documents.length,1)
 assert.equal(assemble({...m},read('nhcws',html.replace('2:00 PM','1:00 PM')))[0].deadline,'')
 assert.equal(assemble({...m},read('nhcws',html.replace('386851','000000')))[0].documents,undefined)
})
test('a new generator addendum requires review and changed PDF bytes cannot carry prior guidance',()=>{
 for(const key of ['nhseb1','nhseb2','nhscp'])assert.throws(()=>read(key,'%PDF-1.7 different file'))
 const m={ownerBid:true,city:'Sebastopol',agency:'City of Sebastopol',ref:'Dodge 202600489178',documents:[{url:source('nhsebindex')[2]}],deadline:'2027-01-11T14:00:00-08:00'}
 const page='Sebastopol Active Construction Projects Police Station Emergency Generator Bid Opening Jan. 11, 2027 '+
  ['nhseb1','nhseb2'].map(k=>'<a href="'+source(k)[2]+'">ADDENDUM 1</a>').join(' ')
 const review=assemble(structuredClone(m),read('nhsebindex',page))[0]
 assert.equal(review.walk,undefined)
 assert.equal(review.deadline,m.deadline)
 const changed=assemble(structuredClone(m),read('nhsebindex',page+' ADDENDUM 3'))[0]
 assert.equal(changed.deadline,'')
 assert.equal(changed.disputed,true)
 assert.equal(changed.estimate,undefined)
})

test('Napa event types, local times and the project number must agree before adding visit and question dates',()=>{
 const title='Yountville Library Improvement Project'
 const deadline='2027-01-19T19:30:00.000Z'
 const blank=()=>({ref:'Dodge 202600495060',agency:'County of Napa',city:'Yountville',ownerBid:true,deadline})
 const project={releaseProjectDate:'2026-12-18',financialId:'PW 26-28',id:331119,government:{code:'countyofnapa'},title,status:'open',proposalDeadline:deadline,isPaused:false,isPrivate:false,addendums:[],comingSoon:false}
 const post=fields=>read('nhyopen',JSON.stringify({govProjects:{count:1,rows:[{...project,...fields}]}}))
 const first='Pre-Proposal Meeting / Job Walk '
 const calendar=[
  [first+'Preregistration','2027-01-05T01:00:00.000Z'],
  [first+'Option 1','2027-01-05T18:00:00.000Z'],
  [first+'Option 2','2027-01-07T18:00:00.000Z'],
  ['Question & Substitution Request Submission Deadline','2027-01-13T01:00:00.000Z'],
  ['Response Submission (Bid Opening) Deadline - Required',deadline]
 ].map(([timelineTitle,start])=>({start,projectId:331119,path:'/portal/countyofnapa/projects/331119',projectTitle:title,projectStatus:'open',timezone:'America/Los_Angeles',allDay:false,end:start,timelineTitle,isAttendanceRequired:timelineTitle===first+'Option 1',location:'6516 Washington Street, Yountville, CA 94599'}))
 const events=items=>read('nhytime','County of Napa Procurement Portal '+JSON.stringify(items))
 const r=events(calendar)
 const [m]=assemble(blank(),post({}),r)
 assert.equal(m.walkRegistration,'2027-01-04T17:00:00-08:00')
 assert.equal(m.walkOptions.length,2)
 assert.equal(m.walk,'2027-01-05T10:00:00-08:00')
 assert.equal(m.questions,'2027-01-12T17:00:00-08:00')
 assert.equal(m.deadline,deadline)
 assert.equal(m.invitation,undefined)
 assert.equal(assemble(blank(),post({isPaused:true}),r)[0].deadline,'')
 assert.equal(assemble(blank(),post({financialId:'PW 26-29'}),r)[0].walk,undefined)
 assert.equal(assemble(blank(),post({addendums:[{id:1}]}),r)[0].questions,undefined)
 assert.equal(assemble(blank(),post({}),events(calendar.slice(1)))[0].walk,undefined)
 assert.equal(assemble(blank(),post({}),events(calendar.concat(calendar.at(-1))))[0].disputed,true)
})

test('county legal notice validates identity, estimate, schedule and project phone separately from the calendar',()=>{
 const doc="Published in Napa Valley Register Yountville Library Improvement Project, PW 26-28 ENGINEER'S ESTIMATE: $200,000 REQUIRED BIDDER LICENSE CLASS: Class B DEADLINE FOR QUESTIONS: Tuesday, January 12, 2027, 5:00 pm BID DEADLINE AND OPENING: Tuesday, January 19, 2027, 11:30 am 6516 Washington Street, Yountville demolition of a low wall, replacement of existing lighting fixtures, replacement of existing flooring, specialized moving services procurement and installation of new furniture Liang Chin Su is the project contact and may be reached at (707) 259- 8376. COL-CA-103299"
 const proof=s=>read('nhylib',s).records[0]
 assert.equal(proof(doc).phone,true)
 assert.equal(proof(doc.replace('11:30','12:30')).conflict,true)
 assert.equal(proof(doc.replace('8376','8377')).phone,false)
 assert.throws(()=>proof(doc.replace('26-28','26-30')))
})
