import test from 'node:test'
import assert from 'node:assert/strict'
import {specialtyEvidence} from '../lib/specialties.mjs'
import {deliver} from '../lib/digest.mjs'

const source='https://example.invalid/prime/school'
const reviewed={name:'School modernization',type:'Education',source,audit:{day:'2027-01-01'}}
const evidence=(scope,patch={},info={})=>specialtyEvidence({...reviewed,scope,...patch},info)
const now=Date.parse('2027-01-04T15:12:00Z')

test('scope exclusions override the title and do not return as inferred trades',()=>{
 for(const text of ['No electrical work.','Electrical package excluded.','Electrical panel replacement by others.',
  'Electrical installation is not included.','Electrical work to be performed under a separate contract.',
  'Electrical systems to remain.','HVAC, plumbing and electrical systems by others.','No new electrical panels or switchgear.']){
  const r=evidence(text,{name:'Electrical upgrades'},{suggested:['Electrical']})
  assert(!r.trades.includes('Electrical'),text)
  assert(!r.suggested.includes('Electrical'),text)
 }
 for(const trade of ['Flooring','Drywall']){
  const r=evidence('Exclude flooring and drywall. Supply new plumbing fixtures.')
  assert(!r.trades.includes(trade)&&!r.suggested.includes(trade))
  assert(r.trades.includes('Plumbing'))
 }
 assert.deepEqual(evidence('HVAC and plumbing by others. New structural steel.').trades,['Steel'])
 assert.deepEqual(evidence('Install plumbing, HVAC by others.').trades,['Plumbing'])
 assert.deepEqual(evidence('North Bay electrical panels and HVAC.').trades,['Electrical','HVAC'])
 assert.deepEqual(evidence('No later than January 5, electrical work is required.').trades,['Electrical'])
 assert.deepEqual(evidence('Ceiling tile replacement and damaged roof tile replacement.').trades,['Acoustical ceilings'])
})

test('reviewed electrical terms retain their exact source and a later affirmative clause is not lost',()=>{
 for(const scope of ['Main switchboard','Electrical feeders','Branch-circuit wiring','Emergency generator','Electrical conduit']){
  const r=evidence(scope)
  assert.deepEqual(r.clues,[{trade:'Electrical',term:scope,source}])
  assert.deepEqual(evidence(scope,{audit:{}}).trades,[])
  assert.deepEqual(evidence(scope,{audit:{day:'2027-01-02',flag:'recheck'}}).trades,[])
 }
 const r=evidence('Electrical work by others in Block 1, install new switchgear in Block 2.')
 assert.deepEqual(r.clues,[{trade:'Electrical',term:'switchgear',source}])
 assert.deepEqual(evidence('Design and install electrical panels.').trades,['Electrical'])
 assert.deepEqual(evidence('Design-build electrical systems.').trades,['Electrical'])
})

test('professional design-only procurements cannot imply a construction package',()=>{
 for(const scope of ['Electrical design services only. Review electrical panels.','HVAC assessment only.',
  'Lighting study. Lighting fixtures.','Design only. New HVAC and electrical work in future phase.']){
  const r=evidence(scope)
  assert.deepEqual(r.trades,[],scope)
  assert.deepEqual(r.suggested,[],scope)
 }
 assert.deepEqual(evidence('Low-voltage wiring only.').trades,['Low voltage & controls'])
 assert.deepEqual(evidence('Replace fire alarm devices.').trades,['Low voltage & controls'])
 assert.deepEqual(evidence('Electrical design services only.',{},{suggested:['Professional services','Electrical']}).suggested,['Professional services'])
})

function fixture(t){
 const env={...process.env}
 t.after(()=>{
  for(const k of Object.keys(process.env))if(!(k in env))delete process.env[k]
  Object.assign(process.env,env)
 })
 Object.assign(process.env,{RESEND_API_KEY:'re_local_test_only',ALERT_FROM:'alerts@example.invalid',APP_URL:'https://example.invalid'})
 const rendered=[]
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  rendered.push(JSON.parse(options.body))
  return Response.json({id:'local'})
 })
 return async(trade,records,frequency='daily')=>{
  const account={id:'local',enabled:true,city:'Richmond',trade,frequency,email:'a@example.invalid',unsubscribe:'https://example.invalid/unsubscribe'}
  const before=rendered.length
  await deliver({accounts:[account],now,mark:async()=>true,records:records.map((fields,i)=>({
   title:'School',trade:'General construction',city:'Richmond / San Pablo',changedAt:new Date(now-3600000).toISOString(),
   url:source+'-'+i,stage:'Bid notice',id:'source-'+i,...fields}))})
  return rendered[before]?.text||''
 }
}

test('daily and weekly matching respect exclusions even with a seemingly relevant automatic title or tag',async t=>{
 const render=fixture(t)
 const records=[
  {title:'Electrical panels',summary:'No electrical work on this contract.'},
  {title:'Utility survey',trade:'Electrical',summary:'Electrical wiring by others.'},
  {title:'Lighting design services',trade:'Electrical'},
  {title:'Low-voltage wiring only',trade:'Low voltage & controls'},
  {title:'Electrical audit',trade:'Electrical'},
  {title:'Electrical room painting',trade:'Electrical'},
  {title:'Low-voltage only',trade:'Electrical'},
  {title:'Other trade',keywords:['No electrical work','standalone']},
  {title:'Former bidder',scopeClues:[{trade:'Electrical',term:'Closed work package · 2025'}]},
  {title:'New electrical systems',summary:'Electrical panels are not required.'}
 ]
 for(const f of ['daily','weekly'])assert.equal(await render('Electrical',records,f),'')
 assert.equal(await render('Tile',[{title:'Ceiling tile replacement'},{title:'Roof tile installation'}]),'')
 assert.equal(await render('Plumbing',[{title:'Restroom flooring',trade:'Flooring'}]),'')
 assert.equal(await render('HVAC',[{title:'Mechanical room drywall repair',trade:'HVAC'}]),'')
 assert.ok(await render('Electrical',[{title:'Electrical room',summary:'Replace main switchboard.'}]))
 assert.equal(await render('Striping',[{title:'Crosswalk markings',summary:'Striping by others.'}]),'')
})

test('a secondary trade needs current evidence and remains subject to geographic and freshness rules',async t=>{
 const render=fixture(t)
 const text=await render('Electrical',[
  {title:'Current secondary package',trade:'Paving',scopeClues:[{trade:'Electrical',term:'Electrical subcontract'}]},
  {title:'Past package',trade:'Paving',scopeClues:[{trade:'Electrical',term:'Closed work package',historic:true}]},
  {title:'Different city',city:'Richmond Heights',trade:'Electrical'},
  {title:'Stale source',stale:true,trade:'Electrical'},
  {title:'Revised scope',scopeText:'Install main switchboard.'},
  {title:'Public safety center',summary:'Power distribution and branch circuit wiring.'}
 ])
 for(const title of ['Current secondary package','Revised scope','Public safety center'])assert.ok(text.includes(title))
 for(const title of ['Past package','Different city','Stale source'])assert.ok(!text.includes(title))
})
