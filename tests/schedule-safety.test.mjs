import test from 'node:test'
import assert from 'node:assert/strict'
import {classify} from '../public/rank.js'
import {agenda as display} from '../public/agenda.js'
import {agenda,calendar,pricingSheet} from '../public/exports.js'
import {estimateModel} from '../public/estimate-model.js'
import {mapSchedule} from '../lib/estimate-access.mjs'
import {applySchedule,publicNoticesFor} from '../lib/project-updates.mjs'

const now=Date.parse('2027-01-01T18:00Z'),at=new Date(now).toISOString()
const source='https://berkeleyca.gov/doing-business/working-city/bid-proposal-opportunities/example'
const due='2027-01-17T01:00:00Z',other='2027-01-20T14:00:00-08:00'
const walk='2027-01-05T10:00:00-08:00',questions='2027-01-08T15:00:00-08:00'
const bid={ref:'ABC',kind:'open',source,checked:'2026-12-31',due,walk,questions}
const board={id:'berk-test',url:source,checkedAt:at,ref:'ABC',deadline:due,walk,questions}
const base={id:3,name:'Ramp work',city:'Berkeley',source,bids:[bid],boards:[board],trades:['Concrete'],suggested:[],firms:[],contacts:[],changes:[]}
function run(patch){
 const r=structuredClone({...base,...patch})
 applySchedule(r,r.boards,r.changes,now)
 return classify(r,now)
}
function blocked(row){
 assert.ok(row.dateWarning)
 assert.deepEqual(row.events,[])
 assert.deepEqual(agenda([row],now),[])
 assert.deepEqual(display([row],now),[])
 assert.deepEqual(estimateModel(row,'Concrete',now).dates,[])
 const example=mapSchedule({examples:[{...base}]},{rows:[row]},now).examples[0]
 assert.equal(example.bids[0].due,'')
}
test('one confirming board cannot hide another conflicting bid time, even when the day matches',()=>{
 const second={...board,id:'second',url:source+'-two',deadline:'2027-01-16T13:00:00-08:00'}
 blocked(run({boards:[board,second]}))
 blocked(run({boards:[second,board]}))
 for(const patch of [{invitation:true},{stale:true}]){
  assert.equal(run({boards:[board,{...second,...patch}]}).dateWarning,'')
 }
 const separate={...bid,ref:'XYZ',source:second.url,due:second.deadline,walk:'',questions:''}
 const item=run({bids:[bid,separate],boards:[board,{...second,ref:separate.ref,walk:'',questions:''}]})
 assert.deepEqual(item.events.map(e=>e.date),[walk,questions,second.deadline,due])
})
test('date-only listings compare Pacific days and cannot manufacture a midnight calendar appointment',()=>{
 const onDay={listedDate:'2027-01-16'}
 assert.equal(run({boards:[onDay]}).dateWarning,'')
 blocked(run({boards:[board,{listedDate:'2027-01-17'}]}))
 assert.deepEqual(run({bids:[],boards:[{...board,questions:'2027-01-10',walk:'2027-01-12'}]}).events.map(e=>e.date),[due])
 assert.deepEqual(agenda([{events:[{date:'2027-01-12'},{date:'2027-01-12T10:00:00'}]}],now),[])
})
test('issuer moves walk and questions independently from closing, with no duplicates on the board or map',()=>{
 const next={...board,walk:'2027-01-06T10:00:00-08:00',questions:'2027-01-09T13:00:00-08:00'}
 const edit={id:board.id,at,url:source,fields:['walk','questions'],before:{walk,questions},after:next}
 const r=run({boards:[next],changes:[edit]})
 assert.deepEqual(r.events.map(e=>e.date),[next.walk,next.questions,due])
 assert.deepEqual(display([r],now).map(e=>e.time),[next.walk,next.questions,due])
 const {examples}=mapSchedule({examples:[{...base}]},{rows:[r]},now)
 assert.equal(examples[0].bids[0].walk,next.walk)
 assert.equal(examples[0].bids[0].questions,next.questions)
 const ics=calendar(agenda([r],now),now)
 assert.doesNotMatch(ics,/20270105T180000Z|20270108T230000Z/)
 assert.match(ics,/20270106T180000Z/)
 assert.equal(ics.match(/20270109T210000Z/g)?.length,1)
 for(const bad of [{stale:true},{id:'another'},{url:source+'-elsewhere'},{before:{walk:other,questions}},{at:'2027-01-01T19:00Z'}]){
  blocked(run({boards:[next],changes:[{...edit,...bad}]}))
 }
 blocked(run({boards:[{...board,walk:''}],changes:[{...edit,fields:['walk'],after:{walk:''}}]}))
 blocked(run({boards:[{...board,walk:'2027-01-06'}]}))
})
test('an unavailable source does not leave a calendar button on an ostensibly open bid',()=>{
 for(const patch of [{warning:'Review source unavailable'},{boards:[{...board,stale:true}]},{boards:[{...board,detail:{failed:true}}]}]){
  const r=run(patch)
  assert.equal(r.status,'stale')
  blocked(r)
 }
 const notices=publicNoticesFor(base,[{...board,detail:{failed:true,people:['hidden']}}],[])
 assert.deepEqual(notices.boards[0].detail,{failed:true})
 blocked(run({boards:notices.boards}))
})
test('an extension cannot lift a site visit requirement by dropping the previously reviewed attendance time',()=>{
 const changes=[{id:board.id,url:source,at,fields:['deadline'],before:{deadline:due},after:{deadline:other}}]
 blocked(run({boards:[{...board,deadline:other,walk:''}],changes}))
 const updated=run({boards:[{...board,deadline:other}],changes})
 assert.deepEqual(updated.events.map(e=>e.date),[walk,questions,other])
})
test('won and lost tracking stops scheduled exports, including trade prices, while retaining follow-ups',()=>{
 const firm={name:'Prime',source:'https://example.org/invitation',asOf:'2026-12-31',role:'Soliciting quotes',primeDeadline:due,quoteDeadline:questions}
 const r=run({firms:[firm]})
 assert.equal(pricingSheet([r],now).count,1)
 for(const stage of ['Won','Lost']){
  const row={...r,tracking:{stage},follow:'2027-01-09'}
  assert.deepEqual(display([row],now).map(e=>e.label),['Follow up'])
  assert.deepEqual(agenda([row],now),[])
  assert.equal(pricingSheet([row],now).count,0)
 }
})
