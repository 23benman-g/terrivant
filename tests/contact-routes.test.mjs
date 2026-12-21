import test from 'node:test'
import assert from 'node:assert/strict'
import {applyReview} from '../lib/field-review.mjs'
import {contactCoverage} from '../lib/discovery.mjs'
import {rank,classify} from '../public/rank.js'
import {contactType,matchingLead,leader} from '../public/insights.js'
import {referralDraft} from '../public/quote-inquiry.js'
import {csv} from '../public/exports.js'

const now=Date.parse('2026-12-21T23:00:00Z')
const source='https://example.org/jobs/19'
const base={id:19,name:'Library & shops',city:'Dublin',address:'600 Main',ref:'BUILD-26',stage:'Planned',source,
 contacts:[],boards:[],bids:[],changes:[],firms:[],trades:[],suggested:[],clues:[]}
const desk={person:'Jess Case',role:'Project manager',source,programReferral:true,office:true,agencyReview:true,matchAddress:base.address,
 email:'civil@example.org',contactSource:'https://example.org/directory',note:'Ask the city for an introduction.'}
function check(data={},person=desk){
 const record=structuredClone({...base,...data})
 applyReview(record,{checked:'2026-12-21',rows:{19:{...base,people:[person]}}},now)
 return rank(classify(record,now),{},now)
}
test('routing contact is useful without acquiring assignment, leader or scoring credit',()=>{
 const row=check(),[c]=row.contacts
 assert.equal(contactType(c),'Referral only')
 assert.equal(leader(c),false)
 assert.equal(matchingLead(row,'decision','Jess'),undefined)
 assert.equal(c.projectNamed,false)
 assert.equal(row.referralOnly,true)
 assert.ok(!row.points.some(([key])=>key==='Published contact'))
 assert.match(csv([row],now),/Referral only/)
 const msg=referralDraft(row,c)
 const mail=new URL(msg.mailto)
 assert.equal(mail.pathname,desk.email)
 assert.match(mail.searchParams.get('subject'),/Library & shops.*BUILD-26/)
 assert.match(mail.searchParams.get('body'),/600 Main/)
 assert.equal(referralDraft(row,{...c}),undefined)
 assert.ok(!referralDraft({...row,terminal:true},c))
})
test('report contacts and direct routes have distinct counts and exports',()=>{
 const a=check(),b=check({},{...desk,programReferral:false,reportContact:true,office:false})
 const d=check({contacts:[{person:'Alex Smith',role:'Project manager',projectNamed:true,source,phone:'510-555-0114'}]})
 assert.equal(d.contacts.length,1)
 assert.equal(contactType(d.contacts[0]),'Project lead')
 assert.equal(contactType(b.contacts[0]),'Report contact')
 assert.match(csv([b],now),/Report contact/)
 assert.deepEqual(contactCoverage([a,b,d,{contacts:[{historic:true,email:'old@example.org'}]}]),
  {referralOnly:1,reportOnly:1,otherPublishedContacts:1,noPublishedContact:1})
})
test('address change, missing proof, portals and protected solicitations suppress routing',()=>{
 assert.equal(check({address:'A different site'}).contacts.length,0)
 assert.equal(check({},{...desk,contactSource:''}).contacts.length,0)
 assert.equal(check({bids:[{restrictedContact:true}]}).contacts.length,0)
 const portal=check({contacts:[{name:'Issuer',portalOnly:true,source}]})
 assert.equal(portal.contacts.length,1)
 assert.equal(portal.contacts[0].email,undefined)
 const row=check()
 assert.equal(referralDraft({...row,bids:[{restrictedContact:true}]},row.contacts[0]),undefined)
 const tel=check({},{...desk,email:'invalid?@example.org',phone:'510-555-0114'})
 assert.equal(referralDraft(tel,tel.contacts[0]).mailto,'')
})
