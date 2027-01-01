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

import {heldSources} from '../lib/coverage-health.mjs'
import {heldDate,reviewReason} from '../public/estimate-model.js'
test('Held dates stay actionable without publishing project names, URLs or raw warnings',()=>{
 const now=Date.parse('2027-01-01T08:00Z')
 const due='2027-01-06T14:00:00-08:00'
 const row={dateWarning:'Board and project deadlines differ. Internal text',status:'stale',bids:[{kind:'open',due,source:'https://www.example.gov/secret'}]}
 assert.equal(heldDate(row,now),true)
 assert.equal(heldDate(row,Date.parse(due)),false)
 assert.equal(heldDate({...row,dateWarning:''},now),false)
 assert.equal(reviewReason(row,now),row.dateWarning)
 assert.deepEqual(heldSources([row,{...row,partner:true}]),{'Board time · example.gov':1})
})
