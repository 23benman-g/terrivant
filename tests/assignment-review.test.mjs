import test from 'node:test'
import assert from 'node:assert/strict'
import {applyReview,combineReview} from '../lib/field-review.mjs'
import {classify,rank,day} from '../public/rank.js'
import {contactType,matchingLead} from '../public/insights.js'
import {packageCheck,packageDraft,needsTime} from '../public/quote-inquiry.js'
import {pricingSheet,csv,snapshot as reportText} from '../public/exports.js'

const now=Date.parse('2026-12-21T22:00:00Z'),stamp=new Date(now).toISOString()
const dayStamp='2026-12-21'
const source='https://example.org/projects/11'
const entry={name:'Work on the station',city:'Berkeley',source,people:[],clues:[],firms:[]}
const base={...entry,id:11,contacts:[],trades:[],suggested:[],boards:[],bids:[],changes:[]}
const identity={name:'Taylor Project · City',person:'Taylor Project',email:'public@example.org',role:'Project manager',source}
const raw={...identity,person:undefined}
const snapshot={checked:dayStamp,points:{11:['location']},rows:{11:{...entry,people:[{person:'Taylor Project',email:'new@example.org',portalOnly:true}]}},teams:{Team:[{person:'Jo Doe',role:'Manager'}]}}
const patch={checked:dayStamp,rows:{11:{...entry,identities:[identity],people:[{person:'Taylor Project',email:'old@example.org'}]}},teams:{Team:[{person:'JO DOE',role:'Old role'},{person:'Added Contact'}]}}
test('same-day additions preserve previously reviewed restrictions, teams and map data and are idempotent',()=>{
 const merged=combineReview(snapshot,patch)
 assert.deepEqual(merged.points,snapshot.points)
 assert.deepEqual(merged.rows[11].people,snapshot.rows[11].people)
 assert.deepEqual(merged.teams.Team,[...snapshot.teams.Team,{person:'Added Contact'}])
 assert.deepEqual(combineReview(merged,patch),merged)
 assert.deepEqual(combineReview(snapshot,{...patch,checked:'2025-01-01'}),snapshot)
 assert.deepEqual(combineReview(snapshot,{...patch,rows:{11:{...entry,city:'Oakland',identities:[identity]}}}).rows,snapshot.rows)
 assert.equal(snapshot.teams.Team.length,1)
})
test('only an exact reviewed assignment promotes a display name and preserves office routing',()=>{
 const run=(c={},r={},i={})=>{
  const row=structuredClone({...base,contacts:[{...raw,...c}],...r})
  applyReview(row,{checked:dayStamp,rows:{11:{...entry,identities:[{...identity,...i}]}}},now)
  return row.contacts[0]
 }
 const good=run({},{},{shared:true})
 assert.equal(contactType(good),'Project lead')
 assert.equal(good.sharedRoute,true)
 assert.equal(contactType(run({},{},{planning:true})),'Planning contact')
 for(const change of [{role:'Company'},{phone:'changed'},{email:'other@example.org'},{office:true},{historic:true},{portalOnly:true},{name:'Someone else'},{source:source+'a'},{person:'Someone Else'}])
  assert.ok(!run(change).identityReviewed)
 for(const r of [{city:'Newark'},{bids:[{restrictedContact:true}]},{source:'https://example.org/other'}])
  assert.ok(!run({},r).identityReviewed)
})
test('a filing reference is required even when a planning map reuses the title and URL',()=>{
 for(const [ref,n] of [['PLN1',1],['PLN2',0]]){
  const r=structuredClone({...base,signal:true,ref,boards:[{id:11,url:source,ref}]})
  applyReview(r,{rows:{11:{...entry,ref:'PLN1',people:[identity]}}},now)
  assert.equal(r.contacts.length,n)
 }
})
test('a reviewed portal instruction supersedes previously listed contacts and office referrals',()=>{
 const only={...identity,portalOnly:true,portal:source+'/questions'}
 const review={rows:{11:{...entry,people:[only],identities:[identity]}}}
 const r=structuredClone({...base,contacts:[raw,{...raw,office:true}],office:'Public works'})
 applyReview(r,review,now)
 applyReview(r,review,now)
 assert.equal(r.contacts.length,1)
 assert.equal(contactType(r.contacts[0]),'Official portal only')
 assert.equal(r.contacts[0].portal,only.portal)
 assert.equal(r.contacts[0].email,undefined)
 assert.equal(r.office,undefined)
})
const link='https://app.buildingconnected.com/public/111111111111111111111111/projects/222222222222222222222222'
const due='2027-01-14T21:00:00.000Z',prime='2027-01-14T14:00:00-08:00'
const room={id:'board',name:'Builder',agency:'Builder Inc.',source:link,portal:'https://builder.example.org/subs',title:base.name,
 quoteDeadline:due,primeDeadline:prime,primeSource:source,ref:'ABC',reviewedAt:stamp,walk:'2026-12-16T18:00:00Z',
 published:'2026-12-12T15:00:00Z',eligibility:'Verify the mandatory walk.',note:'Reviewed invitation.'}
const board={id:room.id,url:link,title:room.title,city:entry.city,agency:room.agency,walk:room.walk,published:room.published,checkedAt:stamp,deadline:due,invitation:true}
const bid={kind:'restricted',ref:room.ref,source,due:prime,checked:dayStamp}
const firm={name:'Builder',source:link,portal:room.portal,primeDeadline:prime,asOf:dayStamp,scheduleOnly:due,role:'Soliciting quotes',invitation:true,planRoom:true}
function check({m={},b={},f={},t={},c=[]}={}){
 const row=structuredClone({...base,firms:[{...firm,...f}],bids:[{...bid,...b}],boards:[{...board,...m}],contacts:c})
 applyReview(row,{rows:{11:{...entry,room:{...room,...t}}}},now)
 return rank(classify(row,now),{},now)
}
test('trade time is earlier than the owner deadline and retains the prime restriction through export',()=>{
 const r=check()
 assert.equal(r.status,'restricted')
 assert.deepEqual(r.quotes.map(x=>x.date),[due])
 assert.deepEqual(r.events.map(x=>x.date),[due,prime])
 assert.match(r.nextStep,/mandatory walk/)
 assert.equal(pricingSheet([r],now,'ask').count,0)
 const csv=pricingSheet([r],now)
 assert.equal(csv.count,1)
 assert.match(csv.content,/1:00 PM PST/)
 assert.doesNotMatch(csv.content,/2:00 PM PST/)
 assert.match(csv.content,/mandatory walk/)
 assert.equal(pricingSheet([r],now+day+1).count,0)
})
test('conditional room confirmation fails closed on changed or expired evidence',()=>{
 for(const m of [{stale:true},{disputed:true},{disposition:'Cancelled'},{checkedAt:'2026-12-10'},{title:'Another project'},{published:'other'},{agency:'other'},{addenda:'revised'},{walk:'changed'},{id:'new'},{url:link+'b'},{deadline:prime}])
  assert.equal(check({m}).quotes.length,0)
 for(const b of [{ref:'different'},{source:source+'2'},{restrictedContact:true},{due:due},{kind:'award'},{checked:'2026-10-02'}])
  assert.equal(check({b}).quotes.length,0)
 for(const t of [{eligibility:''},{reviewedAt:'2026-12-12'},{portal:''},{reviewedAt:'2026-12-22'}])
  assert.equal(check({t}).quotes.length,0)
 assert.equal(check({c:[{portalOnly:true}]}).quotes.length,0)
 const unconfirmed=check({m:{deadline:'2027-01-14T20:15:00Z'}})
 assert.ok(needsTime(unconfirmed,unconfirmed.requests[0]))
})
const recipient={name:'Builder',person:'Example Manager',email:'team@example.org',source}
const finish={firm:'Builder',bodyDeadline:due,headingDeadline:prime,opens:'2026-12-20T20:00:00Z',conflict:true,contacts:[recipient]}
function pack(p={},m={},c=[]){
 const pkg={...finish,...p}
 const row={...base,signal:true,package:pkg,contacts:c,boards:[{id:11,url:source,checkedAt:stamp,package:pkg,...m}]}
 return rank(classify(row,now),{},now)
}
test('a disputed closing time has a separate clarification path without an event or quoted time in CSV',()=>{
 const r=pack()
 assert.equal(packageCheck(r,now),'Builder')
 const draft=packageDraft(r,'Tile',now)
 assert.equal(draft.links.length,1)
 assert.equal(new URL(draft.links[0].href).searchParams.get('body'),draft.body)
 assert.match(draft.body,/tile/)
 assert.equal(r.quotes.length,0);assert.deepEqual(r.events,[])
 const csv=pricingSheet([r],now,'ask')
 assert.equal(csv.count,1);assert.match(csv.content,/team@example.org/)
 assert.doesNotMatch(csv.content,/2027-01-14|1:00 PM|2:00 PM/)
 assert.equal(pricingSheet([r],now).count,0)
 assert.equal(packageDraft(pack({contacts:[{...recipient,email:'a@b.net?cc=z@example.org'}]}),'',now).links.length,0)
 for(const b of [{manualOnly:true},{stale:true},{disputed:true},{url:source+'b'},{detail:{failed:true}},{checkedAt:'2026-10-01'}])
  assert.equal(packageCheck(pack({},b),now),undefined)
 assert.equal(packageDraft(pack({},{},[{portalOnly:true}]),'',now),undefined)
 assert.equal(pricingSheet([r],Date.parse(due),'ask').count,0)
})
test('only an open, current and consistent trade package joins verified quotes',()=>{
 const p={conflict:false,headingDeadline:due}
 const r=pack(p,{deadline:due})
 assert.equal(r.quotes.length,1)
 assert.equal(pricingSheet([r],now).count,1)
 assert.equal(pricingSheet([r],now,'ask').count,0)
 for(const m of [{deadline:prime},{deadline:due,manualOnly:true},{deadline:due,checkedAt:'2026-11-01'}])
  assert.equal(pack(p,m).quotes.length,0)
 assert.equal(pack({...p,opens:'2027-01-02T20:00:00Z'},{deadline:due}).quotes.length,0)
})
test('school instructions are accessible without suggesting an unrestricted email or creating a trade deadline',()=>{
 const published={...identity,noticeOnly:true,portalOnly:true,portal:source+'/bids',note:'Read the official submission requirements.'}
 const row=structuredClone({...base,signal:true,contacts:[raw],boards:[{id:11,url:source,listedDate:'2027-01-21',checkedAt:stamp}]})
 const review={rows:{11:{...entry,listing:'2027-01-21',people:[published]}}}
 const other=structuredClone(row)
 other.boards[0].listedDate='2027-01-22'
 applyReview(other,review,now)
 assert.ok(!other.contacts[0].portalOnly)
 applyReview(row,review,now)
 const offer=rank(classify(row,now),{},now)
 assert.equal(offer.nextStep,published.note)
 assert.equal(contactType(offer.contacts[0]),'District instructions only')
 assert.deepEqual(offer.events,[])
 assert.equal(pricingSheet([offer],now).count,0)
 const file=csv([offer],now)
 assert.ok(file.includes(published.portal))
 assert.match(file,/District instructions only/)
 assert.ok(!file.includes(identity.email)&&!reportText([offer],{},now).includes(identity.email))
})
test('a regional master developer contact remains a company referral, even with several developments',()=>{
 const published={...identity,office:true,referral:true,fieldReview:true,role:'Vice president, development'}
 for(const [status,label,match]of [[false,'Master developer · California properties office',true],[false,'Former master developer',false],[true,'Master developer · California properties office',false]]){
  const row=structuredClone({...base,firms:[{name:'Example',role:label,source,historic:status}]})
  applyReview(row,{rows:{},teams:{Example:[published]}},now)
  assert.equal(row.contacts.length,Number(match))
  if(match)assert.equal(contactType(row.contacts[0]),'Company lead')
 }
})
test('lead searches only match a person who qualifies for the chosen filter on the same project',()=>{
 const active={...identity,projectNamed:true}
 const past={...identity,name:'Pat Former',person:'Pat Former',historic:true}
 const office={...identity,name:'Bill Price',person:'Bill Price',role:'Estimator',email:'desk@example.org',office:true}
 const row={...base,contacts:[active,past,office],firms:[{name:'Old Company',historic:true,person:past.person}]}
 for(const filter of ['assigned','decision']){
  assert.equal(matchingLead(row,filter,past.person),undefined)
  assert.equal(matchingLead(row,filter,'Old Company'),undefined)
  assert.equal(matchingLead(row,filter,'station'),active)
  assert.equal(matchingLead(row,filter,row.city),active)
  assert.equal(matchingLead({...row,bids:[{restrictedContact:true}]},filter,active.person),undefined)
  assert.equal(matchingLead({...row,contacts:[office,{...active,portalOnly:true}]},filter,office.person),undefined)
 }
 assert.equal(matchingLead(row,'decision','BILL PRICE'),office)
 assert.equal(matchingLead(row,'assigned','Bill Price'),undefined)
 assert.equal(matchingLead(row,'assigned',office.email),undefined)
 assert.equal(matchingLead(row,'assigned',active.email),active)
})
