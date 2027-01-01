import {test} from 'node:test'
import assert from 'node:assert/strict'
import {northPublic,dedupeNorth} from '../lib/north-public.mjs'
const start=Date.parse('2027-01-01T09:00:00Z')
function inspect(key,body,now=start){
 const [,name,url,agency,city,parse]=northPublic.find(s=>s[0]===key)
 return parse(body,{key,name,url,agency,city,now})
}
const listing='Sonoma County &gt; Santa Rosa &gt; Phase 2 - Transit Electrification Project Location 55 Stony Point Rd, SANTA ROSA, CA Action Stage Bidding Value $1,000,000 Bid Date 01/19/2027 Details Contacts Documents Products Overview Service Status Bids to Owner Public - Local January 19 at 02:00 PM (PST) Publish Date 12/31/2026'
test('public listings require an explicit owner status, matching date, location and Pacific time',()=>{
 const [r]=inspect('nbsrt',listing)
 assert.equal(r.deadline,'2027-01-19T14:00:00-08:00')
 assert.equal(r.ownerBid,true)
 assert.ok(!r.invitation)
 for(const [from,to] of [['Bids to Owner','Sub bids to Owner'],['(PST)','(PDT)'],['19 at','20 at'],['County','Region'],['Bidding Value','Bid Results Value'],['Stony','Stone'],['02:00','25:90'],['Bids to Owner','Postponed Bids to Owner']]){
  assert.deepEqual(inspect('nbsrt',listing.replace(from,to)),[])
 }
 assert.deepEqual(inspect('nbsrt',listing,Date.parse(r.deadline)),[])
 assert.deepEqual(inspect('nbsrt',listing.replace('02:00 PM','')),[])
 assert.equal(inspect('nbsrt',listing.replace('01/19','03/23').replace('January 19','March 23').replace('PST','PDT'))[0].deadline,'2027-03-23T14:00:00-07:00')
})
test('plan room ignores the prebid appointment and rejects closed, ambiguous, invalid or contradictory dates',()=>{
 const listing='NFPD Fire Station 62 Sewer Connection Plan Holders Status Accepting Bids Prebid Date 12/29/26 9:00am Bid Date 2/4/27 3:00pm Company & Contacts'
 const [r]=inspect('nbnfp',listing)
 assert.equal(r.deadline,'2027-02-04T15:00:00-08:00')
 for(const candidate of [listing+listing,listing.replace('Accepting Bids','Closed'),listing+' Bid Date Changed',listing.replace('2/4','2/30'),listing.replace('3:00pm','3:00')]){
  assert.deepEqual(inspect('nbnfp',candidate),[])
 }
})
test('known day-only listings match only their designated issuer and a mismatch suspends scheduling',()=>{
 const r={...inspect('nbsrt',listing)[0],id:'nbsrt-123'}
 const other={id:'regsonoma-1',url:'https://login.onlineplanservice.com/ca/projects/preview/example-9083062spon',stage:'Date only',listedDate:'2027-01-19'}
 assert.deepEqual(dedupeNorth([other,r]),[r])
 assert.equal(r.corroborated,other.url)
 assert.ok(!r.disputed)
 assert.equal(dedupeNorth([{...other,url:other.url+'7'},r]).length,2)
 const held=dedupeNorth([{...other,listedDate:'2027-01-13'},r])
 assert.equal(held[0].disputed,true)
})
test('district contracts require a current listing, exact county, permitted official event destination and stated clock',()=>{
 const sample='<div class="project-item" data-event-id="04A7634"><a href="https://caleprocure.ca.gov/event/2660/04A7634">04A7634</a><strong>Bid Due Date:</strong> 01/07/2027 2:00PM PST <strong>Status:</strong></p><span>Napa</span><strong>IFB Maintain Existing Planted Areas, Napa County</strong><p class="mb-4 project-description">Test</p></div>'
 assert.equal(inspect('nbdot',sample)[0].deadline,'2027-01-07T14:00:00-08:00')
 for(const [a,b] of [['Napa','Los Angeles'],['2:00PM PST',''],['caleprocure.ca.gov','example.org'],['Status:</strong>', 'Status:</strong>withdrawn']]){
  assert.deepEqual(inspect('nbdot',sample.replace(a,b)),[])
 }
 assert.throws(()=>inspect('nbdot',sample+sample))
})
test('trail requires the reviewed Petaluma amendment and the matching UTC time',()=>{
 const sample='City of Petaluma Lynch Creek Trail Crosstown Connector Project PROPOSALS DUE January 13, 2027, 2:00 pm PST This RFP has changed once.<script>2027-01-13T22:00:00.000Z</script>'
 assert.equal(inspect('nbtrail',sample)[0].deadline,'2027-01-13T14:00:00-08:00')
 for(const [from,to] of [['January 13','January 14'],['once','twice'],['22:00','23:00'],['2:00 pm','3:00 pm']])assert.deepEqual(inspect('nbtrail',sample.replace(from,to)),[])
})
