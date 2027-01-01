import test from 'node:test'
import assert from 'node:assert/strict'
import {coverageGaps} from '../lib/coverage-health.mjs'
test('coverage reports distinguish listing, detail and register without URLs or partner records',()=>{
 const now=Date.now(),at=new Date(now).toISOString(),due=new Date(now+50000).toISOString()
 const url='https://www.example.gov/bid-details/private-name?code=never',r={bids:[{source:url,due,kind:'open'}]}
 const good={at,url,kind:'notice',status:'partial'}
 const gaps=coverageGaps([{r,b:false,c:[]},{r,b:true,c:[{...good,status:'failed'}]},
  {r,b:true,c:[good]},{r,b:true,c:[{...good,status:'checked',kind:'register'}]},
  {r:{...r,boards:[{partner:true}]},b:false,c:[]}],now)
 assert.deepEqual(gaps,{'Board only · example.gov':1,'Check failed · example.gov':1,'Notice only · example.gov':1,'Unmonitored · example.gov':1})
})
