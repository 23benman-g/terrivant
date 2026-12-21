import test from 'node:test'
import assert from 'node:assert/strict'
import {classify,rank} from '../public/rank.js'
import {agenda,calendar,csv} from '../public/exports.js'
import {contactsFor,corrected,guardBoard} from '../lib/research.mjs'
import {build,coverage} from '../lib/discovery.mjs'

const now=Date.parse('2026-12-21T02:00:00Z')
const primeDeadline='2027-01-13T14:00:00-08:00',quoteDeadline='2027-01-13T10:00:00-08:00'
const source='https://issuer.example/job'
const contact={name:'Example GC',person:'Estimator A',role:'Soliciting quotes',phone:'555-010-0000',source:'https://gc.example/quote',primeDeadline,quoteDeadline,asOf:'2026-12-20'}
const bid={ref:'A',kind:'open',due:primeDeadline,checked:'2026-12-20',source}
const base={city:'Sample',id:0,type:'Test',source,name:'Water plant',bids:[bid],address:'Sample',stage:'Planned',boards:[],changes:[],firms:[contact],contacts:[contact],trades:[],clues:[],suggested:[]}

test('quote cutoff and owner bid stay distinct across ranking and exports',()=>{
 const r=rank(classify(base,now),{},now)
 assert.equal(r.quotes.length,1)
 assert.match(r.nextStep,/Example GC/)
 assert.equal(r.due,quoteDeadline)
 const events=agenda([r],now)
 assert.deepEqual(events.map(e=>e.label),['Quote to Example GC','Bid due'])
 const content=calendar(events,now)
 assert.match(content,/DTSTART:20270113T180000Z/)
 assert.match(content,/DTSTART:20270113T220000Z/)
 assert.match(csv([r],now),/Estimator A/)
 assert.ok(r.score<=100)
})
test('historical, stale, out of range and undated trade entries cannot create reminders',()=>{
 for(const patch of [{historic:true},{role:'Plan holder'},{source:'http://bad.example/'},{quoteDeadline:'2027-01-13'},{quoteDeadline:undefined},{quoteDeadline:'2026-12-18T01:00:00Z'},{quoteDeadline:'2027-01-14T01:00:00Z'},{asOf:'2026-12-13'},{primeDeadline:'2027-01-13T13:00:00-08:00'}]){
  assert.equal(classify({...base,firms:[{...contact,...patch}]},now).quotes.length,0)
 }
 for(const kind of ['closed','award','cancelled','rejected','results']){
  assert.equal(classify({...base,bids:[{...bid,kind}]},now).quotes.length,0)
 }
 assert.equal(classify({...base,boards:[{stale:true}]},now).quotes.length,0)
 assert.equal(classify({...base,boards:[{deadline:'2027-01-14T19:00:00Z'}]},now).events.length,0)
})
test('an explicit GC request may match prime time and appears first',()=>{
 const r=classify({...base,firms:[{...contact,quoteDeadline:primeDeadline}]},now)
 assert.deepEqual(r.events.map(e=>e.label),['Quote to Example GC','Bid due'])
})
test('corrections require the original document, project identity and unmodified fields',()=>{
 const p={...base,procurement:[bid]},feed={rows:[p]},fix=[{id:0,ref:'A',before:bid,fields:{kind:'notice'}}]
 assert.equal(corrected(feed,fix,[p]).rows[0].procurement[0].kind,'notice')
 assert.equal(bid.kind,'open')
 for(const update of [{address:'Other'},{procurement:[{...bid,kind:'cancelled'}]},{procurement:[{...bid,due:'2027-01-06'}]}]){
  const edited={rows:[{...p,...update}]}
  assert.deepEqual(corrected(edited,fix,[p]),edited)
 }
})
test('disputed dates are quarantined without modifying monitored records',()=>{
 const feed={rows:[{procurement:[{conflictBoard:'q',note:'Conflicting times'}]}]}
 const watch={records:[{id:'q',deadline:primeDeadline}]}
 assert.equal(guardBoard(watch,feed).records[0].deadline,'')
 assert.equal(guardBoard(watch,feed).records[0].stale,true)
 assert.equal(watch.records[0].deadline,primeDeadline)
})
test('shared business lines preserve multiple names while duplicate contacts merge',()=>{
 const team=contactsFor([contact,{...contact,phone:'(555) 010-0000',email:'estimator@example.org'},{...contact,person:'Estimator B'}])
 assert.equal(team.length,2)
 assert.equal(team[0].email,'estimator@example.org')
 assert.ok(team[1].name.startsWith('Estimator B'))
})
test('only the exact board item gets its estimator, and only for members',()=>{
 const board={id:'project',title:'Station',city:'Town',stage:'Prime bid date',deadline:primeDeadline}
 const snap={base:[],matches:{},enrichment:{},initial:{records:[board]},evidence:[{...contact,projectId:'project'}]}
 const watch={records:[board],sources:[]},feed={rows:[],checks:[]}
 assert.equal(coverage(snap,feed,watch,now).boardCutoffs,1)
 assert.equal(coverage(snap,feed,watch,now).catalogCutoffs,0)
 assert.equal(build(snap,feed,watch,false,now).rows.length,0)
 assert.equal(build(snap,feed,{...watch,records:[{...board,title:'New scope'}]},true,now).rows[0].contacts.length,0)
})
