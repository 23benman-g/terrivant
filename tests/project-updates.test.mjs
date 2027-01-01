import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {build} from '../lib/discovery.mjs'
import {combine,visible} from '../lib/records.mjs'
import {catalogDeltas,feedChanges,applySchedule,versionOf} from '../lib/project-updates.mjs'
import {selectedEstimate,withEstimateMount,withEstimateAssets,mapSchedule} from '../lib/estimate-access.mjs'
import {estimateModel,updateLines,web} from '../public/estimate-model.js'
import {classify,day} from '../public/rank.js'
import {quoteBriefs} from '../lib/quote-briefs.mjs'
const now=Date.parse('2027-01-01T05:00Z'),at=new Date(now).toISOString()
const before=new Date(now-3600000).toISOString()
const source='https://berkeleyca.gov/doing-business/working-city/bid-proposal-opportunities/example'
const due='2027-01-05T14:00:00-08:00',next='2027-01-08T14:00:00-08:00'
const bid={kind:'open',source,due,checked:'2026-12-31',ref:'27-11815-C'}
const p={id:0,name:'Ramp repairs',city:'Berkeley',ref:bid.ref,source,procurement:[bid]}
const snap={base:[p],enrichment:[],evidence:[],matches:{}}
const feed={revision:1,rows:[p],checks:[]}
const update=(num,time=at)=>({signature:String(num),kind:'register',status:'checked',url:source,at:time,labels:['Addendum '+num],documents:[{label:'Addendum '+num,url:'https://berkeleyca.gov/file'+num+'.pdf'}]})
const board={id:'berk-123',url:source,city:p.city,ref:p.ref,source:'Berkeley bid opportunities',title:'not public',summary:'internal',people:[{person:'hidden contact'}],deadline:due,revisionCheck:update(1,before)}
const snapshot=m=>({records:[m],sources:[{name:board.source,ok:true}]})
const old=combine({records:[],sources:[]},snapshot(board),before)
const changed={...board,deadline:next,revisionCheck:update(2)}
function read(m=changed,full=false){
 const watch=visible(combine(old,snapshot(m),at),true,now)
 const w=build(snap,feed,watch,full,now)
 return {watch,w,row:classify(w.rows[0],now)}
}
test('a sourced extension and addendum move together in free, member and map views without leaking board data',()=>{
 for(const full of [false,true]){
  const {row,w}=read(changed,full)
  assert.equal(row.bids[0].originalDue,due)
  assert.equal(row.bids[0].due,next)
  assert.equal(row.events[0].date,next)
  assert.equal(row.quotes.length,0)
  assert.equal(row.dateWarning,'')
  const brief=estimateModel(row,'Concrete',now)
  assert.match(brief.lines.join(' '),/Addendum 1 → Addendum 2/)
  assert.match(brief.lines.join(' '),/Jan 5.*Jan 8/)
  assert.equal(brief.items.length,4)
  assert.match(brief.items[0],/revised sheets/)
  assert.ok(brief.links.some(([s])=>s.endsWith('file2.pdf')))
  if(!full)assert.doesNotMatch(JSON.stringify(w),/hidden contact|not public|internal/)
  const copy=mapSchedule({examples:[{...p,bids:[bid]}]},w,now)
  assert.equal(copy.examples[0].bids[0].due,next)
 }
})
test('newly enabled document checks do not invent changes or repeat them after a failed scan',()=>{
 const start=combine({records:[],sources:[]},snapshot({...board,revisionCheck:undefined}),before)
 const stable=combine(start,snapshot(board),at)
 assert.equal(stable.history.length,0)
 const lost=combine(stable,snapshot({...board,revisionCheck:{...update(1),status:'failed'}}),at)
 assert.equal(lost.history.length,0)
 const restored=combine(lost,snapshot({...board,revisionCheck:update(1)}),at)
 assert.equal(restored.history.length,0)
 const updated=combine(restored,snapshot(changed),at)
 assert.equal(updated.history.length,1)
 assert.equal(combine(updated,snapshot(changed),at).history.length,1)
 assert.notEqual(versionOf(stable,feed),versionOf(stable,{...feed,revision:2}))
})
test('a conflict, source failure or unrelated change cannot replace a protected bid time',()=>{
 for(const patch of [{disputed:true},{revisionCheck:{...update(3),status:'failed'}},{disposition:'Cancelled'}]){
  const {row}=read({...changed,...patch})
  assert.deepEqual(row.events,[])
  assert.equal(row.bids[0].due,due)
  assert.ok(row.dateWarning)
 }
 const r={bids:[bid]}
 applySchedule(r,[{...changed,checkedAt:at}],[],now)
 assert.equal(r.bids[0].due,due)
 const {row}=read()
 assert.equal(classify(row,now+day).events.length,0)
})
test('signed feed notices and rotating sources keep prior values only for the same project',()=>{
 const changes=feedChanges(feed,{rows:[{...p,procurement:[{...bid,due:next,addenda:source+'/2'}]}]},at)
 assert.deepEqual(changes[0].fields,['deadline','addenda'])
 assert.match(updateLines(changes[0]).join(' '),/Jan 5.*Jan 8/)
 assert.equal(feedChanges(feed,{rows:[{...p,name:'Replacement',procurement:[]}]},at).length,0)
 const prev={0:{...update(1),identity:'same'}}
 const changed=catalogDeltas(prev,{0:{...update(2),identity:'same'}},at)
 assert.deepEqual(changed[0].changes[0].fields,['addenda'])
 assert.equal(catalogDeltas(prev,{0:{...update(2),identity:'other'}},at)[0].changes,undefined)
})
test('embedded estimate access stays scoped and uses only safe links',()=>{
 const {w}=read()
 assert.ok(selectedEstimate(w,'0'))
 for(const id of ['00','1','../1','',null,'undefined'])assert.equal(selectedEstimate(w,id),undefined)
 for(const url of ['javascript:alert(1)','data:text/html,abc','https://name@issuer.example.org/a'])assert.equal(web(url),'')
 const client=readFileSync('member/app.js','utf8')
 const script=withEstimateMount(client)
 assert.match(script,/data-estimate-id=/)
 assert.equal(withEstimateMount(script),script)
 assert.doesNotThrow(()=>new Function(script))
 assert.equal(withEstimateMount('unknown release'),'unknown release')
 assert.match(withEstimateAssets('<head></head>'),/estimate-embed.js/)
})
test('Overaa trade time follows matching written instructions, never the prime heading alone',()=>{
 const deadline='2027-02-02T14:00:00-08:00'
 const n={id:'overaa-x',title:'Kennedy',stage:'Prime bid date',source:'Overaa bidding schedule',city:'Richmond',deadline,
  url:'https://www.overaa.com/subcontractor-bids/kennedy-high-school-phase-2-1-final-gmp/',checkedAt:at,trade:'Electrical'}
 function check(revisionCheck){
  const raw={records:[{...n,revisionCheck}],sources:[{name:n.source,ok:true}],at}
  const row=build(snap,feed,raw,true,now).rows.at(-1)
  return [classify(row,now).quotes.length,quoteBriefs(raw,now).length]
 }
 const valid={status:'partial',at,proposalDeadline:deadline,noticeDeadline:deadline}
 assert.deepEqual(check(valid),[1,1])
 for(const patch of [{proposalDeadline:undefined},{conflict:true},{status:'failed'},{at:'2026-12-21'}])assert.deepEqual(check({...valid,...patch}),[0,0])
})
test('public sample clock moves only after the contractor and agency publish the same new date',()=>{
 const url='https://construction-bids.ebmud.com/CurrentorFutureBid.aspx?BidMode=Current'
 const who='EBMUD construction notices',ad='EBMUD 2182 · trade request'
 const source='https://www.dbegoodfaith.com/item.php?ad_adid=68817&item_type=ads'
 const quoteDeadline='2027-01-20T10:00:00-08:00',primeDeadline='2027-01-20T14:00:00-08:00'
 const item={ref:'2182',url,source:who,listedDate:'2027-01-13',adChecked:true,
  tradeRequests:[{name:'A&B Construction',source,primeSource:url,quoteDeadline,primeDeadline}]}
 const run=()=>quoteBriefs({records:[item],sources:[who,ad].map(name=>({name,ok:true})),at},now)
 assert.equal(run().length,0)
 item.listedDate='2027-01-20'
 assert.equal(run()[0].quote,quoteDeadline)
 assert.match(run()[0].change,/January 20, 2027/)
})
import {reviewReason} from '../public/estimate-model.js'
test('the verification list distinguishes a register from incomplete, listing-only and historic records',()=>{
 const {row}=read()
 assert.equal(reviewReason(row,now),'')
 assert.equal(reviewReason({...row,boards:[]},now),'Check the addenda at the source')
 const partial={...row,boards:[{revisionCheck:{...update(1),kind:'notice',status:'partial'}}]}
 assert.equal(reviewReason(partial,now),'Confirm the full document list')
 assert.equal(reviewReason({...partial,status:'closed'},now),'')
 assert.equal(reviewReason({bids:[],status:'early'},now),'')
 assert.equal(reviewReason({bids:[{kind:'open',due:before}],status:'stale'},now),'')
 assert.match(reviewReason({...partial,dateWarning:'Dates disagree'},now),/Dates disagree/)
})
