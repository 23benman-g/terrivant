import test from 'node:test'
import assert from 'node:assert/strict'
import {adFeeds} from '../lib/trade-ads.mjs'

const [key,name,url,agency,city,parse]=adFeeds.find(([k])=>k==='adsfo')
const ctx={key,name,url,agency,city,now:Date.parse('2027-01-01T08:00Z')}
function packageData(){
 return {id:990000,status:'open',isPaused:false,isPrivate:false,comingSoon:false,
  government:{code:'sfoconstruction',organization:{timezone:'America/Los_Angeles'}},
  template:{title:'Trade Package Advertisement'},department:{name:'Design-Builder'},addendums:[],
  releaseProjectDate:'2026-12-29T12:00:00.000Z',financialId:'10071.76 - TP 989',
  title:'Terminal 3 West Modernization - TP 989 - Test package',
  proposalDeadline:'2027-01-22T20:30:00.000Z',
  summary:'Design-Builder Firm Name: Turner Construction Company Project Overview: Terminal 3 West Modernization Example. '+
  'Trade Package No.: TP-989 Trade Package Title: Test package Description of the Trade Package Scope of Work: '+
  'Install interior test panels for the sample project. Trade Package Bid Due Date and Time: 01/22/2027 by 12:30 PM '+
  'Estimated Cost: $100,000 Main Trades of the Trade Package: Carpentry CMD LBE Participation Requirements % : 10% '+
  'Design-Builder requirements or prequalification criteria: Please reach out to Test Estimator at test@tcco.com for SFO and Turner prequalification criteria for this package. '+
  'Contact for Trade Package information: Test Estimator email: test@tcco.com'}
}
const portal=(...rows)=>'window.demo='+JSON.stringify({govProjects:{count:rows.length,rows}})
const read=(...rows)=>parse(portal(...rows),ctx)
test('an additional public Turner trade package requires matching scope, agency, number and clock',()=>{
 const r=packageData()
 const [first]=read(r)
 assert.equal(first.uid,'adsfo989')
 assert.equal(first.scope,'Carpentry')
 assert.equal(first.deadline,'2027-01-22T12:30:00-08:00')
 assert.equal(first.email,'test@tcco.com')
 assert.equal(first.agency,'Turner Construction Company')
 assert.equal(first.url,'https://procurement.opengov.com/portal/sfoconstruction/projects/990000')
 assert.deepEqual(read(),[])
 assert.deepEqual(parse(portal(r),{...ctx,now:Date.parse(r.proposalDeadline)}),[])
 assert.deepEqual(read(r,r),[])
 assert.deepEqual(read(r,{...r,id:990001}),[])
})
test('a changed clock only takes effect when the written instructions agree, including Pacific daylight time',()=>{
 const r=packageData()
 r.proposalDeadline='2027-04-09T17:45:00.000Z'
 assert.deepEqual(read(r),[])
 r.summary=r.summary.replace('01/22/2027 by 12:30 PM','04/09/2027 by 10:45 AM')
 assert.equal(read(r)[0].deadline,'2027-04-09T10:45:00-07:00')
 r.summary=r.summary.replace('04/09/2027 by 10:45 AM','03/14/2027 by 2:30 AM')
 r.proposalDeadline='2027-03-14T10:30:00.000Z'
 assert.deepEqual(read(r),[])
})
test('owner, private, ambiguous, paused, newly amended, withdrawn and misdirected packages stay off the board',()=>{
 const r=packageData()
 for(const change of [
  {template:{title:'Owner bid'}},{department:{name:'Facilities'}},{government:{code:'other'}},
  {status:'closed'},{isPrivate:true},{isPaused:true},{comingSoon:true},{closeOutReason:'withdrawn'},
  {closedSubstatus:'awarded'},{id:'990000'},{id:333193},{title:'Test package'},
  {releaseProjectDate:'2027-01-07T00:00:00Z'},{addendums:[{id:1}]},{addendums:null},
  {financialId:'10071.76 - TP 988'},{proposalDeadline:'2027-01-22T12:30:00.000Z'},
  ...[['tcco.com','example.org'],['TP-989','TP-998'],['Test package','Other package'],
     ['Test package','CANCELED'],['Example','Mandatory walk'],['Example','Due date extended'],
     ['Test Estimator','Other person'],['Turner Construction Company','Unrelated firm'],
     ['01/22/2027','02/30/2027'],['12:30 PM','00:30 PM'],['12:30 PM','12:30'],['10%','130%'],
     ['Example','Trade Package Bid Due Date and Time: 01/22/2027 by 12:30 PM']].map(([old,now])=>({summary:r.summary.replace(old,now)}))
 ]) assert.deepEqual(read({...r,...change}),[],Object.keys(change).join(','))
 assert.throws(()=>parse(portal(r),{...ctx,url:'https://example.invalid'}))
 assert.throws(()=>parse('not a portal',ctx))
 assert.throws(()=>parse(portal(r).replace('"count":1','"count":3'),ctx))
})
