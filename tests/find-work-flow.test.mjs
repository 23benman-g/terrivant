import test from 'node:test'
import assert from 'node:assert/strict'
import {accountPath,previewMessage,resolveScope,syncScope,tradeOptions,agencyBidExample} from '../public/find-work-filters.js'

const saved={trade:'Concrete',city:'Berkeley',sector:'Commercial',exact:true,mode:'bids'}
const extras=['Final cleaning','Professional services','Signage','Thermal storage','Water & utilities']
const regional=Object.fromEntries([...extras,'Concrete'].map(name=>[name,{published:1,possible:2}]))
const data={trades:tradeOptions({trades:['Concrete','Electrical','Striping'],regional}),cities:['Berkeley','Alamo','San Leandro'],sectors:['Commercial']}
const resolve=values=>resolveScope(new URLSearchParams(values),saved,data)

test('homepage trade overrides saved Concrete even when only the public totals expose its name',()=>{
 assert.equal(data.trades.length,8)
 for(const trade of [...data.trades,'']){
  const {filters,missing}=resolve({from:'home',trade,view:'all'})
  assert.deepEqual(missing,[])
  assert.deepEqual(filters,{trade,city:'',sector:'',exact:false,mode:'all'})
 }
 assert.deepEqual(resolve({}).filters,saved)
})

test('account handoff preserves only the selected trade and city, including explicit resets',()=>{
 for(const trade of ['Striping','Water & utilities','']){
  for(const city of ['San Leandro','']){
   const url=new URL(accountPath({...saved,trade,city,query:'private',owner:'secret'},true),'https://terrivant.com')
   assert.equal(url.pathname,'/account')
   assert.equal(url.hash,'#entry')
   assert.deepEqual(Object.fromEntries(url.searchParams),{trade,city})
   for(const from of ['trial','watch']){
    assert.deepEqual(resolve({from,...Object.fromEntries(url.searchParams)}).filters,{trade,city,sector:'',mode:'all',exact:false})
   }
  }
 }
 assert.equal(accountPath({trade:'',city:''}),'/account?trade=&city=')
 assert.deepEqual(resolve({from:'trial'}).filters,{trade:'',city:'',sector:'',mode:'all',exact:false})
})

test('explicit map options survive a reload and clearing preserves an empty pair',()=>{
 const params=new URLSearchParams({from:'map',view:'all',filter:'tradesonly',trade:'Striping',city:'Alamo',exact:'1'})
 const {filters}=resolve(params)
 assert.deepEqual(filters,{trade:'Striping',city:'Alamo',sector:'',mode:'all',exact:true})
 syncScope(params,{...filters,exact:false})
 assert.equal(resolve(params).filters.exact,false)
 syncScope(params,{...filters,trade:'',city:''})
 params.delete('from')
 assert.equal(params.has('exact'),false)
 assert.equal(params.get('filter'),'tradesonly')
 assert.equal(resolve(params).filters.trade,'')
 assert.equal(resolve(params).filters.city,'')
 assert.equal(resolve(params).filters.mode,'all')
 assert.equal(resolve(params).filters.sector,'')
 syncScope(params,saved)
 assert.deepEqual(resolve(params).filters,saved)
})

test('stale or unrecognized input never silently substitutes saved Concrete or passes arbitrary values through',()=>{
 const {filters,missing}=resolve({from:'home',trade:'Unknown',city:'Unknown',exact:'1'})
 assert.deepEqual(missing,['trade','city'])
 assert.equal(accountPath(filters),'/account?trade=&city=')
 assert.equal(filters.exact,false)
})

test('zero matches distinguish regional availability, trade cutoffs, and the selected trial',()=>{
 const totals={count:2,marketQuoteCount:11}
 const free=previewMessage(totals,'tradesonly','Striping')
 assert.match(free.title,/No matching trade cutoffs in the free preview/)
 assert.match(free.body,/2 projects.*all trades and cities.*11 verified trade cutoffs/)
 assert.match(free.body,/Agency bid dates and contractor quote times are tracked separately/)
 const trial=previewMessage({...totals,trial:true,count:1},'','Striping')
 assert.match(trial.body,/1 project\. .*Striping/)
 assert.doesNotMatch(trial.body,/11|free preview/)
 assert.doesNotMatch(previewMessage({count:0},'tradesonly','').body,/undefined|NaN|verified trade cutoffs/)
})

test('agency example requires an accessible, open, sourced match and a future time',()=>{
 const now=Date.parse('2027-01-03T16:00:00Z')
 const bid={status:'open',source:'https://agency.example/bids',due:'2027-01-04T11:00:00-08:00'}
 const row={id:7,name:'Road repairs',match:true,direct:true,status:'open',quotes:[],bids:[bid]}
 const scope={trade:'Striping',mode:'all'}
 const unsuitable=[
  {match:false},{direct:false},{status:'stale'},{dateWarning:'Conflicting dates'},
  {quotes:[{}]},{bids:[]},{bids:[{...bid,status:'restricted'}]},
  {bids:[{...bid,source:''}]},{bids:[{...bid,due:'2027-01-04'}]}
 ].map(patch=>({...row,id:8,...patch}))
 assert.equal(agencyBidExample(unsuitable,scope,now),undefined)
 assert.equal(agencyBidExample([row],scope,Date.parse(bid.due)),undefined)
 assert.equal(agencyBidExample([row],{...scope,mode:'early'},now),undefined)
 assert.deepEqual(agencyBidExample([...unsuitable,row],scope,now),{id:7,name:'Road repairs',due:bid.due})
})
