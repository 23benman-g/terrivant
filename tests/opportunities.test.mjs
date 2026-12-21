import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {invitationScopes,parseFeed,sourceCount} from '../lib/monitor.mjs'
import {applyReview,siteFor} from '../lib/field-review.mjs'
import {normalizeSubmission,submissions,withSubmissions,toPacificTime} from '../lib/submissions.mjs'
import {urgentEvents,notifyPriority} from '../lib/priority.mjs'
import {selectTrial,trialWork,trialRows} from '../lib/trial.mjs'
import {mapData} from '../lib/records.mjs'
import {build,validPursuits,coverage} from '../lib/discovery.mjs'
import {classify,day} from '../public/rank.js'
import {trackDates,monthlyTotals,contactType,estimateBand,benchmarks,todayList} from '../public/insights.js'
const now=Date.parse('2026-12-21T21:00Z')
const iso=x=>new Date(now+x).toISOString()
const site='https://builder.example/work'
const base={id:12,name:'Test work',stage:'Planned',source:site,city:'Oakland',address:'Test site',contacts:[],firms:[],bids:[],boards:[],trades:['Tile'],suggested:[],clues:[],changes:[]}
const row=opts=>structuredClone({...base,...opts})
const details={company:'Test company',title:'Station tile package',city:'Oakland',trade:'Tile',scope:'Install wall tile at the station.',due:'2026-12-22T12:00',url:site,person:'Ava Sample',email:'desk@example.com',confirm:true,action:'submit'}
const options=async()=>({cities:['Oakland'],trades:['Tile']})
const record={...normalizeSubmission(details,['Oakland'],['Tile'],now),id:'partner-0123456789abcdef0123',by:'secret-id',reviewedAt:iso(-60000),status:'approved'}
const storage=()=>{
 const values={}
 const read=async key=>structuredClone(values[key]||{})
 const write=async(key,value,revision)=>{
  if((values[key]?.revision)!==revision)return false
  values[key]={value:structuredClone(value),revision:(revision||0)+1}
  return true
 }
 return {read,write}
}
const submitter={email:'test@example.org',id:'a'}
const other={email:'test@example.net',id:'b'}
const owner={owner:true,id:'reviewer'}
const call=(db,user,body,auth=true)=>submissions({user,body,get:!body,auth:()=>auth,send:(code,data)=>({code,data}),err:code=>({code}),...db,options,now})
const empty={records:[],sources:[],history:[]}
const snap={base:[],enrichment:{},evidence:[],feed:{rows:[],checks:[]},anchors:{}}
const tagged=async()=>withSubmissions(empty,async()=>({value:[record]}),now)
test('trial prioritizes sourced trade and area while retaining both public examples and never rerolling disappeared slots',()=>{
 const examples=[row({id:589,city:'Berkeley',ref:'27-11815-C'}),row({id:601,city:'Orinda',ref:'0672-6U6265'})]
 const list=[...examples,row({id:1}),...Array.from({length:15},(_,i)=>row({id:i+2,city:'Concord',trades:[]})),row({id:'feed-0123456789abcdef0123',signal:true})]
 const picks=selectTrial(list,'Tile','Oakland',now)
 assert.equal(picks.length,10)
 assert.deepEqual(picks.slice(0,3).map(p=>p[0]),[589,601,1])
 list[2].name='Replacement'
 const preview=trialWork({rows:list,history:[{project:1}],companyContacts:{private:true}},picks)
 assert.equal(preview.rows.length,9)
 assert.deepEqual(preview.history,[])
 assert.ok(!preview.companyContacts)
 assert.deepEqual(trialRows(list,[]),[])
})
test('pins require matching address and city and use a separate parcel type',()=>{
 const hash=createHash('sha256').update(base.city+'\n'+base.address).digest('hex').slice(0,24)
 const index={points:{12:[hash,37.82,-122.2,2]}}
 assert.deepEqual(siteFor(base,index),{pos:[37.82,-122.2],kind:2})
 assert.equal(siteFor(row({city:'Albany'}),index),undefined)
 assert.equal(siteFor(row({address:'New address'}),index),undefined)
 const v=mapData({...snap,base:[base]},snap.feed,false)
 assert.equal(v.regions[0].files,undefined)
 assert.deepEqual(v.examples,[])
})
test('a saved polygon and driving table separate onsite geography from city distances',()=>{
 const code=['road-miles','territory'].map(file=>readFileSync('public/'+file+'.js','utf8')).join('\n')
 const x=runInNewContext(code+'\n;({insideTerritory,driveDistance})')
 assert.ok(x.insideTerritory([1,1],[[0,0],[3,0],[3,3],[0,3]]))
 assert.ok(!x.insideTerritory([1,4],[[0,0],[3,0],[3,3],[0,3]]))
 assert.ok(x.driveDistance('Berkeley','Oakland')>0&&x.driveDistance('Berkeley','Oakland')<40)
 assert.equal(x.driveDistance('00000','Oakland'),Infinity)
})
test('additional plan rooms require explicit trade requests and a locally identified job',()=>{
 assert.ok(sourceCount>=68)
 const p={_id:'1'.repeat(24),location:{city:'Oakland',state:'CA',country:'US'},name:'Work',datePublished:iso(-day),dateBidsDue:iso(day),description:'Site work'}
 const run=()=>parseFeed('bcbhm','BC.publicPage = '+JSON.stringify({company:{_id:'57ee7fc7a731980f0010956e'},projects:[p]})+';',now)
 assert.equal(run().length,0)
 p.description='Subcontractor quotes invited. '+'Project details. '.repeat(70)+'Porcelain tile.'
 assert.equal(run()[0].scopeClues[0].trade,'Tile')
 p.location.city='Fresno'
 assert.equal(run().length,0)
 assert.deepEqual(invitationScopes('No painting. Electrical by others. HVAC excluded. Acoustical tile.'),[])
})
test('supplement follows exact project identity, keeps evidence and honors restricted contacts',()=>{
 const r=row({trades:[],suggested:['Tile']})
 const review={rows:{12:{name:r.name,city:r.city,source:site,people:[{person:'Ava Sample',role:'Project manager',email:details.email,source:site}],clues:[{trade:'Tile',term:'Wall tile',source:site,quantity:25,unit:'sq ft'}]}}}
 const blocked=row({bids:[{restrictedContact:true}]})
 applyReview(blocked,review)
 assert.deepEqual(blocked.contacts,[])
 const changed=row({name:'Another package'})
 applyReview(changed,review)
 assert.deepEqual(changed.clues,[])
 applyReview(r,review);applyReview(r,review)
 assert.deepEqual(r.suggested,[])
 assert.deepEqual(r.trades,['Tile'])
 assert.equal(r.clues.length,1)
 assert.equal(r.contacts.length,1)
 assert.equal(contactType(r.contacts[0]),'Project lead')
})
test('company referrals require a current project role and never establish an individual assignment',()=>{
 const review={teams:{Builder:[{person:details.person,role:'Estimator',email:details.email,referral:true,source:site,office:true}]}}
 const firm={name:'Builder',source:site,role:'Plan holder'}
 const r=row({firms:[firm]})
 applyReview(r,review);assert.equal(r.contacts.length,0)
 r.firms[0].role='General contractor'
 applyReview(r,review)
 assert.equal(contactType(r.contacts[0]),'Company lead')
 assert.equal(contactType({...r.contacts[0],historic:true}),'')
 assert.equal(contactType({...r.contacts[0],role:'Project manager · design review',office:false,projectId:12}),'Named contact')
})
test('submissions reject ambiguous times, private links, past dates, invalid choices and absent consent',()=>{
 for(const t of ['2027-02-30T16:00','2027-03-14T02:00','2027-11-07T01:10'])assert.equal(toPacificTime(t),'')
 assert.equal(toPacificTime('2027-06-01T12:00'),'2027-06-01T12:00:00-07:00')
 for(const edit of [{url:'https://host.local/link'},{url:site+'?token=abc'},{city:'Fresno'},{trade:'Unlisted'},{due:'2026-12-20T11:00'},{confirm:false}]){
  assert.equal(normalizeSubmission({...details,...edit},['Oakland'],['Tile'],now),null)
 }
})
test('pending invitations are private, session-bound and only the owner may publish a checked notice',async()=>{
 const db=storage()
 assert.equal((await call(db,null)).code,401)
 assert.equal((await call(db,submitter,details,false)).code,403)
 assert.equal((await call(db,submitter,details)).code,200)
 assert.equal((await call(db,submitter,details)).code,409)
 const pending=(await call(db,owner)).data.items[0]
 assert.equal(pending.by,undefined)
 assert.deepEqual((await call(db,other)).data.items,[])
 assert.equal((await withSubmissions(empty,db.read,now)).records.length,0)
 const approve={id:pending.id,action:'approve'}
 assert.equal((await call(db,submitter,{...approve,checked:true})).code,403)
 assert.equal((await call(db,owner,approve)).code,422)
 assert.equal((await call(db,owner,{...approve,checked:true})).code,200)
 const watch=await withSubmissions(empty,db.read,now)
 assert.equal(watch.records.length,1)
 assert.equal(watch.records[0].by,undefined)
 assert.equal(build(snap,snap.feed,watch,false,now).rows.length,0)
 const published=build(snap,snap.feed,watch,true,now).rows[0]
 assert.equal(classify(published,now).quotes.length,1)
 assert.equal(coverage(snap,snap.feed,watch,now).boardCutoffs,1)
 assert.equal((await call(db,other,{id:pending.id,action:'withdraw'})).code,403)
 assert.equal((await call(db,submitter,{id:pending.id,action:'withdraw'})).code,200)
 assert.equal((await withSubmissions(empty,db.read,now)).records.length,0)
})
test('review expires after a week, prevents duplicate listings and preserves the monitor on read failure',async()=>{
 const read=async()=>({value:[{...record,deadline:iso(30*day)}]})
 const w=await tagged()
 assert.equal((await withSubmissions(w,read,now)).records.length,1)
 assert.equal((await withSubmissions(empty,read,now+8*day)).records.length,0)
 assert.equal((await withSubmissions(empty,async()=>{throw Error()},now)).submissionsUnavailable,true)
})
test('priority consent, filter matching and sent receipts are independent of daily digests',async()=>{
 const {read,write}=storage()
 const a={id:'a',priority:true,email:'test@example.org',trade:'Tile',city:'Oakland',since:now-day,enabled:false}
 const rows=build(snap,snap.feed,await tagged(),true,now).rows
 assert.equal(urgentEvents(rows,{...a,trial:true,picks:[]},new Set(),now).length,0)
 assert.equal(urgentEvents(rows,{...a,city:'Concord'},new Set(),now).length,0)
 assert.equal(urgentEvents(rows,{...a,city:'Concord'},new Set([record.id]),now)[0].stage,'Quote due within 48 hours')
 let calls=0
 const deliver=async({mark,accounts,records})=>{
  assert.ok(accounts[0].urgent);assert.equal(records.length,1);calls++
  await mark()
  return {sent:1,skipped:0,failed:0,unmarked:0}
 }
 const run=()=>notifyPriority({read,write,deliver,rows,accounts:[a],now})
 await run();assert.equal(calls,0)
 await write('alerts/a',a)
 assert.equal((await run()).sent,1)
 await run();assert.equal(calls,1)
})
test('priority alerts recognize moved deadlines, new bidders and watched changes, suppressing disputes',async()=>{
 const rows=build(snap,snap.feed,await tagged(),true,now).rows
 const a={since:now-day}
 const events=()=>urgentEvents(rows,a,new Set([record.id]),now)
 rows[0].boards[0].previousDeadline=iso(day*2)
 assert.equal(events()[0].stage,'Quote deadline changed')
 rows[0].firms.push({role:'Bidder',name:'Builder',recordedAt:iso(-10000),source:site})
 rows[0].changes.push({at:iso(-1000)})
 assert.equal(events().length,3)
 rows[0].boards[0].disputed=true
 assert.equal(events().length,0)
})
test('morning view prioritizes Pacific cutoffs and caps the list at three',()=>{
 const list=[row({quotes:[]}),row({quotes:[]}),row({quotes:[]}),row({id:42,quotes:[{date:iso(20000)}]})]
 const first=todayList(list,now)
 assert.equal(first[0].id,42);assert.equal(first.length,3)
})
test('monthly counts follow Pacific dates and distinguish submitted from won value',()=>{
 const x={qty:500,low:10,high:14,unit:'sq ft',stage:'Submitted'}
 const prior=trackDates(x,null,'Tile',[{date:'2027-01-01T01:00:00Z'}],now)
 const won=trackDates({...x,stage:'Won',won:5900},prior,'Tile',[],now+20*day)
 assert.ok(validPursuits({12:won}))
 assert.equal(monthlyTotals({won},'2026-12').deadlines,1)
 assert.equal(monthlyTotals({won},'2026-12').submitted,1)
 assert.equal(monthlyTotals({won},'2027-01').value,5900)
 assert.equal(monthlyTotals({prior},'2026-12').high,7000)
 assert.equal(monthlyTotals({won},'2027-01').active,0)
 assert.ok(!validPursuits({12:{...won,started:'2026-02-31'}}))
})
test('pricing excludes whole-project values, nonresponsive bids and unconfirmed rates',()=>{
 const bid={packageTrade:'Tile',source:site,historic:true,role:'Bidder',name:'A',amount:11000}
 const r=row({firms:[bid,{...bid,name:'B',amount:13000},{...bid,name:'C',note:'Disqualified',amount:3000},{amount:900000}]})
 assert.deepEqual(benchmarks(r,'Tile'),[{trade:'Tile',source:site,low:11000,high:13000,n:2}])
 assert.equal(estimateBand({qty:5,low:10},true),null)
 assert.equal(estimateBand({qty:5,low:10,high:13},false).confidence,'Low')
})
