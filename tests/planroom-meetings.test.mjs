import test from 'node:test'
import assert from 'node:assert/strict'
import {parseFeed,assemble} from '../lib/monitor.mjs'
import {combine} from '../lib/records.mjs'
import {classify} from '../public/rank.js'
import {estimateModel} from '../public/estimate-model.js'

const now=Date.parse('2027-01-01T06:00:00Z')
const at=new Date(now).toISOString()
const row=(a,b)=>'<tr><td>'+a+'</td><td>'+b+'</td></tr>'
const detail=(key,pre,body)=>parseFeed(key,'<h1 class="project-name">Project</h1><div class="item status"><h3>Accepting Bids</h3></div><table>'+
 row('Prebid Date',pre)+row('Bid Date','2/9/27 2:00pm')+'</table><p>'+body+'</p>',now)[0]
const attach=d=>assemble([{records:[{id:'ccc-x',url:d.url,deadline:d.deadline},d]}]).records[0]
const file=m=>({id:1,name:'Project',bids:[{kind:'open',due:m.deadline,source:m.url,checked:'2026-12-31'}],firms:[],contacts:[],boards:[{...m,checkedAt:at}],changes:[]})
test('An optional virtual RFQ appointment cannot appear as an on-site walk or a trade quote',()=>{
 const body='A virtual non-mandatory pre-submittal meeting will be held via Microsoft Teams on January 7, 2027 at 10 a.m.'
 const m=attach(detail('bd2386','1/7/27 10:00am',body))
 const r=file(m)
 r.bids[0].walk=m.meeting
 const c=classify(r,now)
 assert.match(c.events[0].label,/Virtual.*optional/)
 assert.equal(c.events.length,2)
 assert.deepEqual(c.quotes,[])
 assert.doesNotMatch(JSON.stringify(c.events),/Site visit/)
 assert.equal(detail('bd2386','1/8/27 10:00am',body).meeting,undefined)
 const before={...m,walk:m.meeting,meeting:undefined,attendance:undefined,attendanceChecked:false}
 const changes=combine({sources:[],records:[before]},{sources:[],records:[m]},at)
 assert.deepEqual(changes.history,[])
})
test('County conference and RFI clock stay distinct, double or malformed questions never produce an event',()=>{
 const intro='A mandatory pre-bid conference will be held on January 13, 2027 at 10:00 a.m., at the project site, 151 Linus Pauling Drive. Attending the previous bid walk in 2026 does not fulfill your obligation. '
 const term='All questions must be received no later than 3:30PM on January 26, 2027.'
 const make=terms=>attach(detail('bd2388','1/13/27 10:00am',intro+terms))
 const m=make(term),r=classify(file(m),now)
 assert.equal(m.questions,'2027-01-26T15:30:00-08:00')
 assert.equal(r.events.length,3)
 assert.equal(r.events[1].url,m.url)
 assert.match(estimateModel(r,'HVAC',now).lines[0],/2026 walk does not count/)
 for(const bad of [term+term,term.replace('January','March'),term.replace('3:30','13:30')])assert.equal(make(bad).questions,undefined)
})
test('A separately published field visit has its own day and stays out of upcoming dates after it passes',()=>{
 const body='A virtual pre-bid meeting will be held on Monday, December 14, 2026 at 10:00 a.m. A site visit will be conducted on December 15, 2026, from 10am to 12pm. Prospective bidders attendance is recommended but not mandatory.'
 const m=attach(detail('bd2376','12/14/26 10:00am',body))
 assert.equal(m.meeting,'2026-12-14T10:00:00-08:00')
 assert.equal(m.walk,'2026-12-15T10:00:00-08:00')
 assert.equal(classify(file(m),now).events.length,1)
 assert.equal(detail('bd2376','12/14/26 10:00am',body.replace('December 15','December 16')).meeting,undefined)
})

import {applySchedule} from '../lib/project-updates.mjs'
test('Signed county walk plus Addendum 1 restore only the agency clock while the exact evidence remains current',()=>{
 const source='https://www.cccplanroom.com/projects/2381/details/brookside-cottages-emergency-sleeping-shelters-project-no-135-2505'
 const deadline='2027-01-27T14:00:00-08:00',old='2027-01-13T14:00:00-08:00'
 const rev={kind:'register',status:'checked',url:source,at,signature:'67c7fe48a815b154223f18cf',labels:['Addendum 1']}
 const board={id:'ccc-abc',url:source,deadline,checkedAt:at,title:'Brookside Cottages 135-2505',eligibility:'Mandatory pre-bid meeting.',
  walkSheet:'https://www.cccplanroom.com/preview/document/2381/26224',revisionCheck:rev}
 function run(change={},bid={},warning='Review source unavailable'){
  const r=file({...board,...change})
  r.warning=warning
  Object.assign(r.bids[0],{ref:'135-2505',due:old,walk:'2026-12-18T10:00:00-08:00'},bid)
  applySchedule(r,r.boards,[],now)
  return classify(r,now)
 }
 const r=run()
 assert.equal(r.status,'restricted')
 assert.deepEqual(r.events.map(x=>x.date),[deadline])
 assert.equal(r.quotes.length,0)
 assert.equal(r.bids[0].originalDue,old)
 const model=estimateModel(r,'Electrical',now)
 assert.match(model.lines.join(' '),/item 9/)
 assert.match(model.links[0][0],/26260/)
 for(const change of [{walkSheet:''},{deadline:old},{stale:true},{disputed:true},{revisionCheck:{...rev,status:'failed'}},
  {revisionCheck:{...rev,signature:'new'}},{revisionCheck:{...rev,labels:['Addendum 1','Addendum 2']}}]){
  assert.deepEqual(run(change).events,[])
 }
 assert.deepEqual(run({},{ref:'135-2504'}).events,[])
 assert.deepEqual(run({},{},'Manual review required').events,[])
})

import {recoveredCountySource} from '../lib/project-updates.mjs'
test('Only a matched current county index, detailed conference, specification link and notice restore availability',()=>{
 const m=attach(detail('bd2384','1/12/27 10:00am','A mandatory pre-bid conference. Meet in the lobby. Immediately following the pre-bid conference on January 12, 2027, there will be an in-person mandatory Job Site Visit at 597 CENTER AVENUE.'))
 const c={url:m.url,status:'partial',kind:'notice',at,labels:[]}
 Object.assign(m,{revisionCheck:c,checkedAt:at,documents:[{label:'Specifications'}]})
 const [b]=file(m).bids
 assert.equal(recoveredCountySource([b],[m],now),true)
 for(const v of [{stale:true},{disputed:true},{deadline:''},{attendance:''},{attendanceChecked:false},{documents:[]},{revisionCheck:{...c,status:'failed'}},{revisionCheck:{...c,labels:['Addendum 1']}}]){
  assert.equal(recoveredCountySource([b],[{...m,...v}],now),false)
 }
 assert.equal(recoveredCountySource([{...b,walk:'2027-01-13T10:00:00-08:00'}],[m],now),false)
 assert.equal(recoveredCountySource([b],[m,m],now),false)
})
