import {test} from 'node:test'
import assert from 'node:assert/strict'
import {classify,stateOf,day} from '../public/rank.js'
import {specialtyEvidence} from '../lib/specialties.mjs'
import {tradeNotices} from '../lib/trade-notices.mjs'
import {selectTrial} from '../lib/trial.mjs'
import {summary,query} from '../scripts/traffic.mjs'
const now=Date.parse('2026-12-31T14:00Z')
const source='https://example.org/owner',base={name:'School',city:'Richmond',stage:'Planned',ref:'C',trades:[],suggested:[],source,boards:[],changes:[],firms:[],contacts:[],bids:[]}
const bid={kind:'open',due:'2027-01-06T14:00:00-08:00',checked:'2026-12-31',source}
test('unknown times, stale checks and expired dates cannot appear as open bids',()=>{
 for(const due of ['2027-01-07','2027-01-06T13:00','not a date'])assert.equal(stateOf({...bid,due},now),'notice')
 assert.equal(stateOf({...bid,note:'Time unconfirmed'},now),'notice')
 assert.equal(stateOf({...bid,checked:'2026-12-24'},now),'stale')
 assert.equal(stateOf(bid,Date.parse(bid.due)),'closed')
 const row=classify({...base,bids:[bid],boards:[{deadline:bid.due,url:source}]},Date.parse(bid.due))
 assert.deepEqual(row.events,[])
 assert.deepEqual(row.requests,[])
})
test('a late board event cannot revive a closed bid, and date-only notices age out',()=>{
 const row=classify({...base,bids:[{...bid,kind:'cancelled'}],boards:[{deadline:bid.due,url:source}]},now)
 assert.equal(row.status,'cancelled')
 assert.deepEqual(row.events,[])
 assert.equal(classify({...base,signal:true,boards:[{listedDate:'2026-12-30'}]},now).status,'closed')
})
test('a checked scope can support multiple trades without matching exclusions',()=>{
 const record=scope=>specialtyEvidence({...base,scope,audit:{day:'2026-12-31'}}).trades
 assert.deepEqual(record('No electrical work. HVAC by others. Power washing.'),[])
 const result=record('Electrical panels and building automation. Site demolition. Structural steel. Temporary traffic control.')
 for(const trade of ['Electrical','Low voltage & controls','Demolition','Steel','Traffic control'])assert.ok(result.includes(trade))
})
test('ten sourced matches take all ten trial slots and exclude flagged records',()=>{
 const rows=Array.from({length:10},(_,id)=>({...base,id,trades:['Electrical']}))
 rows.push({...base,id:601,city:'Orinda',ref:'0672-6U6265'},{...base,id:589,city:'Berkeley',ref:'27-11815-C'},{...base,id:699,warning:'Source unavailable',trades:['Electrical']})
 assert.deepEqual(selectTrial(rows,'Electrical','',now).map(r=>r[0]).sort(),[0,1,2,3,4,5,6,7,8,9])
})
test('public notices require exact fresh contractor schedule and expose no private data',()=>{
 const source='Overaa bidding schedule'
 const record={source,url:'https://www.overaa.com/subcontractor-bids/kennedy-high-school-phase-2-1-final-gmp/',city:'Richmond',
  deadline:'2027-02-01T14:00:00-08:00',stage:'Prime bid date',summary:'private text',email:'private'}
 const check=(changes={},t=now)=>tradeNotices({at:new Date(now).toISOString(),sources:[{name:source,ok:true}],records:[{...record,...changes}]},t)
 assert.ok(check()[0].scope.Electrical)
 assert.doesNotMatch(JSON.stringify(check()),/private/)
 for(const change of [{city:'El Cerrito'},{disputed:true},{stale:true},{deadline:'2027-02-02T14:00:00-08:00'},{addenda:1},{url:source}])assert.deepEqual(check(change),[])
 assert.deepEqual(check({},now+day),[])
})
test('only successful production page GETs are requested, counts include repeats',()=>{
 const q=query('owner','project','start','end')
 assert.match(q.filter,/environment eq 'production'/)
 assert.match(q.filter,/http_status lt 300/)
 assert.deepEqual(q.scope.projectIds,['project'])
 assert.deepEqual(summary({data:[3,null,5].map(n=>({request_path:'/',vercel_request_count_sum:n}))}),[{page:'/',requests:8}])
 assert.throws(()=>summary({truncated:true,data:[]}))
})
