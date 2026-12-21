import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {classify,rank,stateOf,day} from '../public/rank.js'
import {build,layers,validSettings} from '../lib/discovery.mjs'

const now=Date.parse('2026-12-20T22:00:00Z')
const project={source:'https://example.org/a',city:'Berkeley',ref:'27-11815-C',name:'Repair <A>',address:'Main',stage:'Planned',type:'Civil'}
const b={source:project.source,due:'2027-01-01T12:00:00-08:00',walk:'2026-12-21T08:30:00-08:00',kind:'open',contact:{email:'b@example.org'},checked:'2026-12-20'}
const info={...project,trades:['Concrete'],suggested:['HVAC'],contacts:[],procurement:[b]}
const hidden={...project,ref:'1',name:'protected-name',city:'Orinda',address:'Secret'}
const snap={base:[project,hidden,{...project,stage:'Closed'}],matches:{xx:1},enrichment:[info,{...info,...hidden,procurement:[]}],evidence:[{name:'Hidden builder',projectId:1},{name:'Plan room',projectId:0,role:'Plan holder'}]}
const feed={rows:[],checks:[{at:new Date(now).toISOString(),bidChanges:[0,1]}]}
const watch={at:new Date(now).toISOString(),records:[{id:'xx',title:'Secret listing'},{id:'bb',title:'Prime listing',stage:'Prime bid date',agency:'Prime',trade:'Electrical',deadline:b.due}],sources:[],history:[{id:'xx',before:{title:'Prior private'}}]}
const data=full=>build(snap,feed,watch,full,now)
test('two-record policy also covers real company evidence, history, private scope and board titles',()=>{
 const v=data(false)
 assert.equal(v.count,1)
 assert.equal(v.rows.length,1)
 assert.equal(v.rows[0].id,0)
 assert.equal(v.rows[0].firms[0].role,'Plan holder')
 assert.doesNotMatch(JSON.stringify(v),/protected-name|Secret|Hidden builder|Prior private|Prime listing/)
 assert.equal(data(true).rows.length,3)
 assert.equal(data(true).rows[1].boards[0].id,'xx')
 assert.equal(data(true).rows[1].changes.length,2)
})
test('city layer counts do not include closed opportunities or reveal names',()=>{
 const m=layers(snap,feed,now)
 assert.deepEqual(m.examples[project.ref].sort(),['bids','changes','contacts'])
 assert.equal(m.cities.find(x=>x.city==='Orinda').early,1)
 assert.doesNotMatch(JSON.stringify(m),/protected-name/)
})
test('no attachments follow a renamed project',()=>{
 const changed=build(snap,{...feed,rows:[{...project,name:'New project',id:0}]},watch,true,now)
 const r=changed.rows[0]
 assert.deepEqual([r.firms.length,r.contacts.length,r.bids.length,r.trades.length],[0,0,0,0])
})
test('source match outranks type suggestion, exact filter excludes inferred work',()=>{
 const row=classify(data(true).rows[0],now)
 const p={city:project.city,sector:project.type,trade:'Concrete'}
 const exact=rank(row,p,now)
 assert.equal(exact.score,100)
 assert.equal(exact.points.reduce((s,a)=>s+a[1],0),100)
 const inference=rank(row,{...p,trade:'HVAC',exact:true},now)
 assert.equal(inference.match,false);assert.equal(inference.inferred,true)
 assert.equal(inference.score,80)
 assert.equal(exact.events[0].label,'Site visit')
 assert.equal(exact.events.some(e=>/quote/i.test(e.label)),false)
})
test('prime schedule never creates a subcontract deadline or inferred award',()=>{
 const row=classify(data(true).rows[2],now)
 assert.equal(row.status,'prime');assert.equal(row.events[0].label,'Prime bid due')
 assert.equal(row.firms[0].role,'Prime schedule')
 assert.equal(classify({...row,boards:[{...row.boards[0],stale:true}]},now).events.length,0)
})
test('Find Work states agree with the map including Pacific midnight and mandatory walks',()=>{
 const client=runInNewContext(readFileSync('public/bid-state.js','utf8')+'\n;bidState')
 for(const details of [{},{kind:'restricted'},{method:'Prequalification'},{checked:'2026-12-13'},{due:''},{kind:'forecast'},{checked:'2026-12-14'},{walk:''}]){
  for(const ms of [now,now+day,now+6*day,now+7*day,Date.parse(b.due)]){
   const item={...b,...details}
   assert.equal(stateOf(item,ms),client(item,ms))
  }
 }
})
test('preference schema rejects account overrides, HTML and corrupt timestamps',()=>{
 const p={city:'',sector:'',trade:'',saved:['1'],following:[],mode:'all',configured:false,exact:false,reviewedAt:0}
 assert.equal(validSettings(p),true)
 for(const x of [{owner:true},{city:'<h1>'},{following:[1]},{saved:['../a']},{reviewedAt:now+2*day}])assert.equal(validSettings({...p,...x},now),false)
})
