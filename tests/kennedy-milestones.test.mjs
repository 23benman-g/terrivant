import test from 'node:test'
import assert from 'node:assert/strict'
import {localDate} from '../lib/monitor.mjs'
import {quoteBriefs} from '../lib/quote-briefs.mjs'
import {checkRevisions} from '../lib/revision-check.mjs'

const school={id:'overaa-school',source:'Overaa bidding schedule',stage:'Prime bid date',city:'Richmond',
 title:'Kennedy High School Phase 2.1 – FINAL GMP',deadline:'2027-02-01T14:00:00-08:00',
 url:'https://www.overaa.com/subcontractor-bids/kennedy-high-school-phase-2-1-final-gmp/'}
const page='<h2>Bid Details for '+school.title+'</h2> Project '+school.title+' Owner WCCUSD Bid Time 02/01/2027 2:00 pm '+
 'Description Requesting price proposals from all trades. SCHEDULE '+
 '<li>12/21/2026 &ndash; Invitation to Bidders and supporting documents issued.</li>'+
 '<li>01/12/2027 at 11:00AM – Non- Mandatory Job Walk #1</li>'+
 '<li>01/14/2027 at 11:00AM &#8211; Non- Mandatory Job Walk #2</li>'+
 '<li>01/14/2027 at 5:00 PM– all RFI&#8217;s must be sent by email to: one@overaa.com &amp; two@overaa.com</li>'+
 '<li>1/18/2027- MEP Sub Prequalification’s Due visit <a href="https://www.wccusd.net/vendors">https://www.wccusd.net/vendors</a></li>'+
 '<li>1/28/2027- Addendum Issued with RFI Responses</li>'+
 '<li>02/01/2027- Before 2:00 PM PST – Bids Due to Overaa (electronic via BuildingConnected)</li>'+
 'Exhibits: RFQ addendums, Add No. 1 dated 8/2/2024'
const start=Date.parse('2027-01-01T08:15:00Z')
const snapshot=(row,now)=>({records:[row],sources:[{name:school.source,ok:true}],at:new Date(now).toISOString()})
async function review(body=page,now=start,last=[]){
 const row={...school}
 await checkRevisions([row],last,now,async url=>{
  assert.equal(url,school.url)
  if(!body)throw Error('HTTP 403')
  return body
 },AbortSignal.timeout(1000),localDate)
 return row
}
const brief=(row,now=start)=>quoteBriefs(snapshot(row,now),now)[0]
test('Kennedy milestones require the complete current prime schedule and contain no contact information',async()=>{
 const row=await review()
 const value=brief(row)
 assert.equal(row.revisionCheck.kennedySchedule,true)
 assert.deepEqual(value.milestones.map(m=>[m.kind,m.at]),[
  ['walk','2027-01-12T11:00:00-08:00'],['walk','2027-01-14T11:00:00-08:00'],
  ['questions','2027-01-14T17:00:00-08:00'],['eligibility','2027-01-18'],['addendum','2027-01-28']
 ])
 assert.ok(value.milestones.slice(0,2).every(m=>/optional/i.test(m.label)))
 assert.match(value.milestones[3].label,/MEP only.*district closed/)
 assert.match(value.milestones[4].label,/scheduled/)
 assert.match(value.scope.Roofing,/high and low roofs.*Building 700/)
 assert.match(value.scope.HVAC,/main gym/)
 assert.doesNotMatch(JSON.stringify(value),/@|kennedySchedule|signature|revisionCheck|Add No. 1/)
 assert.equal(value.opening,undefined)
})
test('a silent schedule edit or public amendment drops the milestones without erasing a separately confirmed bid',async()=>{
 for(const body of [page.replace('01/12/2027','01/13/2027'),page.replace('11:00AM','11:30AM'),
  page.replace('Non- Mandatory','Mandatory'),page.replace('5:00 PM','3:00 PM'),page.replace('MEP Sub','All Sub'),
  page.replace('1/18/2027','1/19/2027'),page.replace('1/28/2027','1/29/2027'),
  page.replace('Job Walk #2','Job Walk #2. Additional walk added'),
  page.replace('01/12/2027','<del>01/12/2027</del>'),page+' Addendum 1 posted.',
  page+' <a href="/wp-content/uploads/2027/Addendum1.pdf">Addendum 1</a>']){
  const row=await review(body)
  const result=brief(row)
  assert.equal(result.quote,school.deadline)
  assert.equal(result.milestones,undefined)
  assert.doesNotMatch(result.change+' '+result.timing,/Jan 18|Jan 28/)
 }
})
test('a stale, failed or conflicting read removes live clocks while a schedule-only fallback shows no unverified dates',async()=>{
 const original=await review()
 const before=brief(school)
 assert.equal(before.quote,school.deadline)
 assert.equal(before.milestones,undefined)
 const denied=await review('',start+500,[original])
 assert.equal(denied.revisionCheck.kennedySchedule,undefined)
 assert.equal(brief(denied,start+500),undefined)
 assert.equal(brief(await review(page.replace('Before 2:00','Before 3:00'))),undefined)
 assert.equal(brief(original,start+86400000),undefined)
 for(const patch of [{disputed:true},{stale:true},{addenda:'Addendum 1'},{disposition:'Closed'}]){
  assert.equal(brief({...original,...patch}),undefined)
 }
 for(const patch of [{url:'https://example.invalid'},{noticeDeadline:'2027-01-29T22:00Z'},{kennedySchedule:false}]){
  assert.equal(brief({...original,revisionCheck:{...original.revisionCheck,...patch}})?.milestones,undefined)
 }
})
test('walk and question cutoffs expire to the instant and undated times roll off on the next Pacific day',async()=>{
 for(const [when,count] of [
  ['2027-01-12T18:59:59Z',5],['2027-01-12T19:00:00Z',4],['2027-01-14T19:00:00Z',3],
  ['2027-01-15T01:00:00Z',2],['2027-01-19T07:59:59Z',2],['2027-01-19T08:00:00Z',1],
  ['2027-01-29T07:59:59Z',1],['2027-01-29T08:00:00Z',0]
 ]){
  const at=Date.parse(when)
  const value=brief(await review(page,at),at)
  assert.equal(value.milestones?.length??0,count,when)
  if(count<2)assert.doesNotMatch(value.timing,/Jan 18/)
  if(count===0)assert.doesNotMatch(value.change,/Jan 28/)
 }
})
