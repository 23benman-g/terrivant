import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {networkPricing,withMemberNetwork} from '../lib/contractor-network.mjs'
import {selectTrial,trialFit,trialRows} from '../lib/trial.mjs'
import {firstRequest,directoryLookup,displayEvent} from '../public/start-work.js'
import {classify,day} from '../public/rank.js'
import {withEstimateMount} from '../lib/estimate-access.mjs'
const now=Date.parse('2027-01-01T18:00Z'),at='2027-01-01T17:10:00Z',date='2027-02-01T14:00:00-08:00'
const url='https://www.overaa.com/subcontractor-bids/kennedy-high-school-phase-2-1-final-gmp/'
const board={id:'overaa-0123456789abcdef0123',title:'Kennedy',stage:'Prime bid date',source:'Overaa bidding schedule',city:'Richmond',deadline:date,
 url,checkedAt:at,trade:'Electrical',revisionCheck:{status:'partial',at,proposalDeadline:date,noticeDeadline:date}}
const watch={at,records:[board],sources:[{name:board.source,ok:true}]}
const firm={name:'Overaa',source:url,role:'Soliciting quotes',asOf:'2027-01-01',explicitProposal:true,quoteDeadline:date}
const row={city:board.city,stage:board.stage,id:board.id,source:url,signal:true,name:'Kennedy',boards:[board],firms:[firm],
 contacts:[],changes:[],bids:[],trades:['Electrical'],suggested:['Drywall'],clues:[{trade:'Electrical',term:'Electrical work',source:url}]}
const empty={at,records:[],sources:[]}

test('network distinguishes the single confirmed profile from public entries and links only the supplied estimating address',()=>{
 const list=JSON.parse(readFileSync('public/contacts.json','utf8'))
 const confirmed=list.filter(r=>r.listing==='company-confirmed')
 assert.deepEqual(confirmed.map(r=>r.name),['Manson Construction'])
 assert.equal(confirmed[0].estimator,'Kelly Blythe')
 assert.equal(confirmed[0].email,'Proposals@mansonconstruction.com')
 assert.equal(new URL(confirmed[0].url).hostname,'mvp.mansonconstruction.com')
 assert.equal(new Set(list.map(c=>c.name)).size,list.length)
 for(const name of ['Overaa Construction','Turner Construction','A&B Construction','Diede Construction'])assert(list.some(r=>r.name===name))
 assert.equal(directoryLookup('A&B / Oakland'),'/directory?q=A%26B%20%2F%20Oakland')
 for(const slug of ['account','index','map','signals','submit','find-work','directory','team']){
  const page=readFileSync('public/'+slug+'.html','utf8')
  assert.match(page,/class="dir-nav" href="\/directory" aria-label="Contractor Network"/)
 }
})
test('network on the member explorer is idempotent and leaves unknown releases untouched',()=>{
 const js=['app','field'].map(k=>readFileSync('member/'+k+'.js','utf8')).join('\n')
 const mounted=withMemberNetwork(withEstimateMount(js))
 assert.match(mounted,/data-contractor-network/)
 assert.match(mounted,/directory\?q=Manson%20Construction/)
 assert.equal(mounted,withMemberNetwork(mounted))
 assert.equal(withMemberNetwork('unknown'),'unknown')
 assert.doesNotThrow(()=>new Function(mounted))
})
test('entitled openings require the correct firm, source and fresh written response, never a buyer’s schedule alone',()=>{
 const paid=networkPricing(empty,[{...row,privateNote:'NEVER EXPOSE'}],now)
 assert.equal(paid.items.length,1)
 assert.equal(paid.items[0].date,date)
 assert.equal(paid.items[0].buyer,'Overaa Construction')
 assert.equal(paid.items[0].project,row.id)
 assert(!JSON.stringify(paid).includes('NEVER EXPOSE'))
 assert.equal(networkPricing(empty,[],now).items.length,0)
 const combined=networkPricing(watch,[row],now)
 assert.equal(combined.items.length,1)
 assert.equal(combined.items[0].buyer,'Overaa Construction')
 assert.equal(combined.items[0].project,row.id)
 assert.equal(networkPricing(watch,[],now).items[0].project,undefined)
 assert.equal(networkPricing(watch,[{...row,partner:true}],now).items[0].project,undefined)
 for(const x of [{stale:true},{partner:true},{disputed:true},{disposition:'Removed'},{detail:{failed:true}},{revisionCheck:null}]){
  assert.equal(networkPricing(empty,[{...row,boards:[{...board,...x}]}],now).items.length,0)
 }
 for(const patch of [{priorAttendance:true},{priceProposal:true},{historic:true},{source:'javascript:void(0)'},{scheduleOnly:true}]){
  assert.equal(networkPricing(empty,[{...row,firms:[{...firm,...patch}]}],now).items.length,0)
 }
 for(const bad of [null,{...empty,at:''},{...empty,unavailable:true},{...empty,at:new Date(now-day).toISOString()}]){
  assert.deepEqual(networkPricing(bad,[row],now),{available:false,items:[]})
 }
})
test('a current airport package offers the public SFO index alongside the project-specific portal',()=>{
 const source='SFO · Turner trade package advertisements'
 const url='https://procurement.opengov.com/portal/sfoconstruction/projects/333193'
 const record={url,ref:'10071.76 - TP 114',source,agency:'Turner Construction Company',city:'San Francisco',
  checkedAt:at,invitation:true,quoteBasis:'notice',scopeClues:[{trade:'Roofing'}],deadline:'2027-01-15T01:00:00Z'}
 const [item]=networkPricing({at,sources:[{name:source,ok:true}],records:[record]},[],now).items
 assert.equal(item.links[0][1],url)
 assert.match(item.links[1][0],/TP 114/)
 assert.match(item.links[1][1],/sfoconstruction\/project-list\?.*status=open$/)
 assert.equal(networkPricing({at,sources:[{name:source,ok:false}],records:[record]},[],now).items.length,0)
})
test('new trial can select an exact, current East Bay solicitation. No additional file is authorized by a summary',()=>{
 const selected=selectTrial([row],'Electrical','Richmond',now)
 assert.equal(selected.length,1)
 assert.equal(trialRows([row],selected)[0],row)
 assert.deepEqual(trialFit([row],'Electrical','Richmond',now),{files:1,matches:1,possible:0,dated:1})
 assert.deepEqual(selectTrial([row],'Drywall','Richmond',now),[])
 assert.deepEqual(selectTrial([row],'Electrical','Oakland',now),[])
 assert.deepEqual(selectTrial([row],'','',now),[])
 for(const patch of [{stale:true},{partner:true},{detail:{failed:true}},{id:'mismatch'},{city:'Hayward'},{restrictedContact:true},{revisionCheck:null}]){
  assert.deepEqual(selectTrial([{...row,boards:[{...board,...patch}]}],'Electrical','Richmond',now),[])
 }
 assert.deepEqual(trialRows([{...row,name:'Changed'}],selected),[])
})
test('first work action excludes planning dates, contact restrictions, historic and inferred scope, and expired previews',()=>{
 const priced=classify(row,now)
 assert.equal(firstRequest([priced],[],{trade:'Electrical'},now).buyer,firm.name)
 assert.equal(firstRequest([priced],[],{trade:'Drywall'},now),undefined)
 assert.equal(firstRequest([{...priced,bids:[{restrictedContact:true}]}],[],{},now),undefined)
 assert.equal(firstRequest([{...priced,clues:[{trade:'Electrical',historic:true}]}],[],{trade:'Electrical'},now),undefined)
 const [b]=networkPricing(watch,[],now).items
 const sample={...b,quote:b.date}
 assert.equal(firstRequest([],[sample],{city:'Livermore'},now),undefined)
 assert.equal(firstRequest([],[sample],{trade:'Electrical'},now).buyer,b.buyer)
 assert.equal(firstRequest([],[sample],{market:'north'},now),undefined)
 assert.equal(firstRequest([],[sample],{mode:'early'},now),undefined)
 assert.equal(firstRequest([],[{...sample,expires:now}],{},now),undefined)
 assert.equal(firstRequest([],[{...sample,id:'santarosa'}],{},now),undefined)
 assert.equal(displayEvent('Bid due'),'Prime bid due')
 assert.equal(displayEvent('Questions due'),'Questions due')
})
