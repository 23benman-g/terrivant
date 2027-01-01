import test from 'node:test'
import assert from 'node:assert/strict'
import {estimateScope} from '../public/estimate-scope.js'
import {specialties,specialtyEvidence} from '../lib/specialties.mjs'
import {classify,rank} from '../public/rank.js'

const source='https://example.org/public-plan'
const project={source,type:'Education',name:'Test school',stage:'Planned',audit:{day:'2026-12-29'}}
const clue=(trade,term,fields={})=>({trade,term,source,...fields})

test('each published trade and additional board category has its own three estimating questions',()=>{
 const trades=new Set([...Object.keys(specialties),'Civil','Concrete','Elevators','Excavation','Fencing',
  'Final cleaning','Framing','General construction','Professional services','Security','Signage',
  'Thermal storage','Water & utilities','Roofing & waterproofing','Hauling & trucking'])
 const sets=new Set()
 for(const trade of trades){
  const scope=estimateScope({trades:[trade]})
  assert.equal(scope.trade,trade)
  assert.equal(scope.items.length,3)
  assert.equal(new Set(scope.items).size,3)
  assert.ok(scope.items.every(q=>q.endsWith('?')&&q.length<=104))
  sets.add(scope.items.join('|'))
 }
 assert.equal(sets.size,trades.size)
})

test('projects without a listed package get sector-specific prompts, including a generic fallback',()=>{
 const sectors=['Civic','Commercial','Education','Healthcare','Hospitality','Housing','Industrial',
  'Infrastructure','Mixed-use','Multifamily','Office','Parks','Retail',undefined]
 const sets=new Set()
 for(const type of sectors){
  const result=estimateScope({type,suggested:['Painting','Flooring']})
  assert.equal(result.trade,'Project scope')
  assert.equal(result.items.length,3)
  sets.add(result.items.join('|'))
 }
 assert.equal(sets.size,sectors.length)
 assert.deepEqual(estimateScope(null),estimateScope({}))
})

test('user trade takes precedence and only matching sourced item references can appear',()=>{
 const r={trades:Object.freeze(['Civil','Concrete','Painting']),clues:[
  clue('Civil','culverts'),clue('Concrete','Item 10, PCC sidewalk',{fieldReview:true,quantity:12500}),
  clue('Concrete','Item 11, curb and gutter',{fieldReview:true,quantity:120}),
  clue('Painting','Item 24, painted curb',{fieldReview:true,quantity:300}),
  clue('Concrete','Item 28, other line',{source:'',fieldReview:true}),
  clue('Concrete','Item 15, unreviewed')]}
 const scope=estimateScope(r)
 assert.equal(scope.trade,'Concrete')
 assert.match(scope.basis,/items 10 and 11/)
 assert.match(scope.items[0],/ramp concrete/)
 assert.doesNotMatch(JSON.stringify(scope),/24|28|15|12500|120|300/)
 const civil=estimateScope(r,'Civil')
 assert.match(civil.items[0],/culverts/)
 assert.doesNotMatch(civil.basis,/items 10/)
 scope.items[0]='mutated'
 assert.notEqual(estimateScope(r).items[0],scope.items[0])
})

test('suggested trades, planning records and unmatched filters never imply a published package',()=>{
 const scope='Lighting fixtures. Drywall excluded.'
 const fields=specialtyEvidence({...project,scope})
 const r=classify({...project,...fields,scope,boards:[],bids:[],changes:[],contacts:[],firms:[]})
 const result=trade=>estimateScope(rank(r,{trade}),trade)
 assert.match(result('Electrical').items[0],/fixture counts/)
 assert.match(result('Electrical').basis,/preliminary/)
 assert.match(result('Flooring').basis,/Possible trade/)
 assert.match(result('Flooring').items[0],/if any/)
 assert.match(result('Plumbing').basis,/No source match/)
 assert.match(estimateScope({suggested:['HVAC'],signal:true}).basis,/Possible trade/)
})

test('status caveats travel with the checklist, including a historical package on an active project',()=>{
 const r={trades:['HVAC'],status:'open',clues:[clue('HVAC','Closed work package · published results')]}
 assert.match(estimateScope(r).basis,/Historical/)
 const current={...r,trades:['HVAC','Electrical'],clues:[...r.clues,clue('Electrical','switchgear')]}
 assert.equal(estimateScope(current).trade,'Electrical')
 assert.match(estimateScope(current,'HVAC').basis,/Historical/)
 for(const status of ['closed','cancelled','award','rejected','results']){
  assert.match(estimateScope({...current,status}).basis,/Historical/)
 }
 for(const status of ['restricted','qualification']){
  assert.match(estimateScope({...current,status}).basis,/eligibility/)
 }
 for(const patch of [{dateWarning:'conflict'},{warning:'blocked'},{status:'stale'},{boards:[{stale:true}]},
  {boards:[{disputed:true}]},{boards:[{detail:{failed:true}}]}]){
  assert.match(estimateScope({...current,...patch}).basis,/Recheck/)
 }
})

test('arbitrary row text, contact details and unsupported trade names are never copied to the output',()=>{
 const raw='private@example.org <script>'
 const r={trades:['Plumbing',raw],type:'__proto__',clues:[null,clue('Plumbing',raw)],warning:raw,scope:raw,contacts:[{name:raw}]}
 for(const trade of ['Plumbing','__proto__','toString',raw]){
  assert.doesNotMatch(JSON.stringify(estimateScope(r,trade)),/private|script|@|__proto__|toString/)
 }
})
