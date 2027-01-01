import test from 'node:test'
import assert from 'node:assert/strict'
import {prepSchedule,prepRows} from '../public/bid-prep.js'
import {agenda,calendar} from '../public/exports.js'
const now=Date.parse('2027-01-01T09:00Z'),url='https://example.org/bids/'
const quote={date:'2027-01-13T19:00:00Z',quote:true,url,label:'Quote to Builder'}
const visit={label:'Site visit · mandatory',date:'2027-01-04T17:00:00Z',url}
const record={id:'one',name:'Station',events:[quote,visit,quote,{...visit,label:'Agency bid due'}],
 requests:[{name:'Builder',quoteDeadline:quote.date,source:url,quoteBasis:'lead'}],quotes:[quote],firms:[],trades:['HVAC'],clues:[{trade:'HVAC',term:'Chillers'}]}
test('the bid planner orders distinct visits and trade times without duplicating an agency closing',()=>{
 const plan=prepSchedule([record],now)
 assert.equal(plan.prices,1)
 assert.deepEqual(plan.entries.map(t=>t.kind),['Visit or meeting','Lead time'])
 assert.equal(prepRows(plan).length,1)
 const file=calendar(agenda(prepRows(plan),now),now)
 assert.equal(file.match(/BEGIN:VEVENT/g).length,2)
 assert.ok(!file.includes('Agency bid'))
 assert.equal(record.events.length,4)
})
test('the planner groups Pacific dates and omits old and out-of-window milestones',()=>{
 const evening={...quote,date:'2027-01-14T03:00:00Z'}
 const extra={...record,id:2,quotes:[evening],events:[evening,{...visit,date:'2027-02-15T20:00:00Z'},{...visit,date:'2026-12-12T18:00:00Z'}]}
 const plan=prepSchedule([record,extra],now)
 assert.deepEqual(plan.busy,[{date:'2027-01-13',prices:2,prep:0}])
 assert.equal(plan.entries.length,3)
 assert.deepEqual(prepRows(prepSchedule([record],Date.parse(quote.date))),[])
})
test('closed, held, prior attendance and unconfirmed pricing never create a verified planner entry',()=>{
 for(const patch of [{terminal:true},{warning:true},{dateWarning:'Conflict'},{tracking:{stage:'Submitted'}},{tracking:{stage:'Won'}},{tracking:{stage:'Lost'}}])
  assert.equal(prepSchedule([{...record,...patch}],now).entries.length,0)
 assert.equal(prepSchedule([{...record,requests:[{...record.requests[0],priorAttendance:true}]}],now).prices,0)
 assert.equal(prepSchedule([{...record,quotes:[]}],now).prices,0)
 assert.equal(prepSchedule([record],now,'Electrical').prices,0)
 assert.equal(prepSchedule([record],now,'HVAC').prices,1)
 assert.equal(prepSchedule([{...record,clues:[{trade:'HVAC',historic:true}]}],now,'HVAC').prices,0)
})
