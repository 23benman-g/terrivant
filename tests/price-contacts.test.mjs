import {test} from 'node:test'
import assert from 'node:assert/strict'
import {classify,rank} from '../public/rank.js'
import {bestContact,contactType,firmLeads} from '../public/insights.js'
import {pricingSheet,csv,snapshot} from '../public/exports.js'

const now=Date.parse('2026-12-21T21:00:00Z')
const source='https://bid.example.org/123',due='2027-01-15T22:00:00Z'
const ask={name:'Ridge Construction',role:'Soliciting quotes',source,person:'J. Sample',email:'office@example.org',asOf:'2026-12-21',primeDeadline:due}
const timed={...ask,name:'Estimator & Co',person:'Sam Lee',email:'sam@example.org',quoteDeadline:'2027-01-15T17:30:00Z'}
const bid={source,kind:'open',checked:'2026-12-21',due}
const job={id:1,name:'=Test, parcel',city:'Berkeley',source,stage:'Bidding',firms:[timed,ask],contacts:[],boards:[],bids:[bid],changes:[],clues:[],trades:[],suggested:[]}
const named={source,person:'J. Sample',name:'J. Sample · Ridge Construction',role:'Estimator',email:ask.email,projectNamed:true}

test('separate lists keep a prime deadline out of pricing and put each contractor on the right list',()=>{
 const r=rank(classify(job,now),{},now)
 const q=pricingSheet([r],now)
 const a=pricingSheet([r],now,'ask')
 assert.equal(q.count,1);assert.equal(a.count,1)
 assert.match(q.content,/Sam Lee/);assert.match(q.content,/9:30 AM PST/)
 assert.match(q.content,/"'=Test, parcel"/);assert.doesNotMatch(q.content,/Ridge Construction|2:00 PM/)
 assert.match(a.content,/"Confirm cutoff","",""/)
 assert.doesNotMatch(a.content,/Sam Lee|2027-01-15|2:00 PM/)
 assert.equal(pricingSheet([r],Date.parse(timed.quoteDeadline)).count,0)
 assert.equal(pricingSheet([r],now+8*86400000,'ask').count,0)
})
test('a shared invitation keeps multiple recipients together without borrowing unrelated numbers',()=>{
 const other={...ask,person:'Pat Taylor',email:'pat@example.org'}
 const r={...job,firms:[ask,other,other],contacts:[{...named,phone:'555-0110'},{...named,source:source+'/old',phone:'555-0120'}]}
 const sheet=pricingSheet([r],now,'ask')
 assert.equal(sheet.count,1)
 assert.match(sheet.content,/555-0110/);assert.doesNotMatch(sheet.content,/555-0120/)
 assert.equal(sheet.content.split('Pat Taylor').length,2)
})
test('a separate office route must have contact evidence for the exact firm and source',()=>{
 const office={name:timed.name,office:true,source,contactSource:source+'/staff',phone:'555-0130'}
 const r={...job,contacts:[office]}
 assert.match(pricingSheet([r],now).content,/555-0130/)
 for(const patch of [{source:source+'/other'},{historic:true},{name:'Unrelated'},{contactSource:''},{person:'Other Person'}])
  assert.doesNotMatch(pricingSheet([{...r,contacts:[{...office,...patch}]}],now).content,/555-0130/)
})
test('company search accepts a legacy project contact only with matching firm and source',()=>{
 const r={...job,contacts:[named]}
 assert.equal(firmLeads(r,ask)[0],named)
 assert.deepEqual(firmLeads(r,timed),[])
 for(const patch of [{source:source+'/other'},{historic:true},{name:'Ridge'}])
  assert.deepEqual(firmLeads(r,{...ask,...patch}),[])
 assert.deepEqual(firmLeads({...r,bids:[{...bid,restrictedContact:true}]},ask),[])
 assert.deepEqual(firmLeads({...r,contacts:[{...named,firm:'Other'}]},ask),[])
})
test('portal notices and contact restrictions do not direct an export to a personal inbox',()=>{
 const only={...named,portalOnly:true,portal:source+'/portal',note:'Use the procurement portal.'}
 const r=rank(classify({...job,firms:[],contacts:[only]},now),{},now)
 assert.equal(contactType(only),'Official portal only')
 assert.equal(bestContact(r),undefined)
 assert.match(csv([r],now),/Official portal only/)
 assert.match(snapshot([r],{},now),/Use the procurement portal/)
 assert.doesNotMatch(csv([r],now)+snapshot([r],{},now),/office@example/)
 const locked=rank(classify({...job,bids:[{...bid,restrictedContact:true}],contacts:[named]},now),{},now)
 for(const mode of ['quotes','ask'])assert.equal(pricingSheet([locked],now,mode).count,0)
 assert.doesNotMatch(csv([locked],now)+snapshot([locked],{},now),/(sam|office)@example/)
})
