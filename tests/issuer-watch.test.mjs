import assert from 'node:assert/strict'
import {test} from 'node:test'
import {catalogWatch} from '../lib/catalog-watch.mjs'
import {checkRevisions} from '../lib/revision-check.mjs'
import {applyNoticeClock,publicCheck} from '../lib/project-updates.mjs'
import {localDate} from '../lib/monitor.mjs'
import {classify} from '../public/rank.js'

const now=Date.parse('2027-01-01T04:00:00Z')
const due='2027-01-05T12:00:00-08:00',step=1800000
const port='https://www.portofoakland.com/business/bids-rfp-center'
const pdf='https://www.portofoakland.com/wp-content/uploads/2026/11/202611M1-AD-COPY-rev.pdf'
const portRow=(link,day=5)=>'<tr><td>Notice</td><td><a href="'+link+'">Repair</a></td><td>01/0'+day+'/2027 until 12:00 pm [Pacific Time]</td><td>Current</td></tr>'
const county='https://gsa.acgov.org/do-business-with-us/contracting-opportunities/'
const one=(source,id=1,when=due)=>({id,source,bids:[{source,due:when,kind:'open',checked:'2026-12-31'}],boards:[],changes:[],contacts:[],firms:[]})
const html=body=>new Response(body,{headers:{'Content-Type':'text/html'}})
const watch=(row,body,previous={},at=now)=>catalogWatch({rows:[row],previous,now:at,request:async()=>html(body)})
test('Port calendar binds only to the exact bid PDF and carries a verified extension through a transient failure',async()=>{
 const r=one(pdf),src=portRow(pdf)+portRow(pdf.replace('M1','M2'),7)
 const a=await watch(r,src)
 assert.equal(a[1].url,port)
 assert.equal(a[1].noticeDeadline,due)
 assert.equal(a[1].baselineDue,due)
 for(const body of [src+src,src.replace(pdf,'other.pdf'),src.replace('Current','Closed'),src.replace('Pacific Time','Mountain Time')]){
  const bad=await watch(r,body,a,now+step)
  assert.equal(bad[1].status,'failed')
  assert.equal(bad[1].at,a[1].at)
 }
 const first=await watch(r,portRow(pdf,6))
 assert.equal(first[1].conflict,true)
 const failed=await watch(r,'denied',a,now+step)
 const b=await watch(r,portRow(pdf,6),failed,now+2*step)
 r.catalogCheck=publicCheck(b[1])
 applyNoticeClock(r,b[1],now+2*step)
 assert.equal(r.bids[0].due,'2027-01-06T12:00:00-08:00')
 assert.equal(r.bids[0].originalDue,due)
 assert.equal(classify(r,now+2*step).events.length,1)
 const unsafe=await catalogWatch({rows:[pdf+'?secret=1',pdf.replace('.com/','.com.invalid/'),pdf.replace('2026','..')].map((url,i)=>one(url,i)),now,request:()=>{throw Error()}})
 assert.deepEqual(unsafe,{})
})
test('Alameda County validates the bid key and accepts only that bid’s public addenda',async()=>{
 const url=county+'current-bid/?bidid=3256',r=one(url,1,'2027-01-29T14:00:00-08:00')
 const prefix='https://alamedacountyca.gov/gsaapp/purchasing/bidContent_ftp/rfpDocs/'
 const page='<link rel="canonical" href="'+county+'current-bid/"><h2>Bid Number RFPQ #23068</h2> Due Date/Time 01/29/2027<br>2:00 PM Contact Person <div>Project Related Documents</div>RFP/Q Addendum '+
  '<a href="'+prefix+'3256_RFPQ%2323068-RehabilitationAddendum01.pdf">File</a><a href="'+prefix+'3300_WrongAddendum02.pdf">Wrong</a>'
 const a=await watch(r,page)
 assert.equal(a[1].kind,'register')
 assert.deepEqual(a[1].labels,['Addendum 1'])
 assert.equal(a[1].noticeDeadline,r.bids[0].due)
 const wrong=await watch(r,page.replaceAll('3256','3355').replace('23068','12345'))
 assert.equal(wrong[1].status,'failed')
 const b=await catalogWatch({rows:[r],now,request:async u=>u===url?html('Not available'):html('<tr><td><a href="'+url+'">RFPQ #23068</a></td><td>01/29/2027 2:00 PM</td></tr>')})
 assert.equal(b[1].kind,'notice')
 assert.equal(b[1].backup,true)
 assert.equal(b[1].baselineDue,undefined)
})
test('county public works distinguishes a published cutoff from a season and preserves an undated forecast',async()=>{
 const url='https://www.contracosta.ca.gov/10737/Project'
 const content='<h1>Notice to Bidders</h1> Director will receive sealed bids through the Public Works Online Planroom until 2:00 p.m. on Tuesday, January 26, 2027.'
 const a=await watch(one(url,1,'2027-01-26T14:00:00-08:00'),content)
 assert.equal(a[1].noticeDeadline,'2027-01-26T14:00:00-08:00')
 const winter='<h1>Project</h1> Bid Due Date: Winter 2027'
 const b=await watch(one(url),winter)
 assert.equal(b[1].status,'failed')
 const c=await watch({id:3,bids:[{kind:'notice',source:url}]},winter)
 assert.equal(c[3].forecast,true)
 assert.equal(c[3].noticeDeadline,undefined)
})
test('project in an Overaa title is not a field separator and a transient upstream error is retried once',async()=>{
 const title='Example Project – Improvements For Basins (1) & (2)'
 const r={title,id:'overaa-basin',url:'https://www.overaa.com/subcontractor-bids/test/',deadline:due}
 let calls=0
 await checkRevisions([r],[],now,async()=>{
  if(!calls++)throw Error('HTTP 503')
  return 'Bid Details for '+title+' Project '+title+' Owner Agency Bid Time 01/05/2027 12:00 PM Description Details'
 },AbortSignal.timeout(3000),localDate)
 assert.equal(calls,2)
 assert.equal(r.revisionCheck.status,'partial')
 assert.equal(r.revisionCheck.noticeDeadline,due)
})

import {retryCities} from '../lib/monitor.mjs'
test('a recovered city listing also restores its public register, without refreshing other issuers',async()=>{
 const source='City of Dublin · municipal bid postings',calls=[]
 const url='https://www.dublin.ca.gov/Bids.aspx?bidID=17'
 const request=async u=>{
  calls.push(u)
  if(u===url)return html('<meta property="og:url" content="'+url+'"><span class="BidDetailSpec">Roofing</span> Closing Date/Time: 1/12/2027 2:00 PM <div class="relatedDocuments"><a href="/DocumentCenter/View/22">Addendum 1</a></div>')
  return html('Bid Postings Open Bids<table><tr><td><a href="Bids.aspx?bidID=17">Roofing</a></td><td>Open<br>1/12/2027 2:00 PM</td></tr></table>')
 }
 const next=await retryCities([{name:source,ok:false,error:'Source timeout'}],{request,now,previous:[]})
 assert.equal(calls.length,2)
 assert.equal(next.records[0].revisionCheck.status,'checked')
 assert.deepEqual(next.records[0].revisionCheck.labels,['Addendum 1'])
})

import {estimateModel,reviewReason} from '../public/estimate-model.js'
import {handoff} from '../public/estimate-panel.js'
test('Historical county qualification evidence never creates an active bid or review obligation',async()=>{
 const source='https://www.contracosta.ca.gov/10697/District-3-Youth-Center'
 const r=one(source,1,null)
 r.bids[0].kind='notice'
 const path='/projects/2290/addenda/rfq-fs90-district-3-youth-center-project'
 const link='<a href="'+path+'">Addenda</a>'
 const detail='<h1 class="project-name">RFQ - FS90 &amp; District 3 Youth Center Project</h1><div class="item status"><h3>Bidding Closed</h3></div> Bid Date 8/18/26 2:00pm '+link
 const docs='page-project-addenda '+link+[1,2].map(i=>'<section><button class="section__heading">Addendum '+i+'</button><tr class="file-'+i+'"></tr></section>').join('')
 const run=body=>catalogWatch({rows:[r],now,request:async url=>html(url.endsWith(path)?docs:body)})
 const a=(await run(detail))[1]
 assert.equal(a.priorRound,true)
 assert.equal(a.noticeDeadline,undefined)
 assert.deepEqual(a.labels,['Addendum 1','Addendum 2'])
 r.catalogCheck=publicCheck(a)
 const row=classify(r,now),m=estimateModel(row,'Concrete',now)
 assert.equal(m.dates.length+m.quotes.length,0)
 assert.match(m.coverage,/historical/)
 assert.match(m.action,/closed/)
 assert.equal(reviewReason(row,now),'')
 for(const body of [detail.replace('Bidding Closed','Open'),detail.replace('FS90','FS91'),detail.replace('8/18/26','8/18/27')]){
  assert.equal((await run(body))[1].status,'failed')
 }
})
test('Estimate copy is scoped to public details and shows the actual time of the register scan',()=>{
 const r=one(pdf),at=new Date(now).toISOString()
 Object.assign(r,{name:'Bid',tracking:{low:987654,notes:'do not include'},contacts:[{email:'private@example.com'}],
  boards:[{checkedAt:at,revisionCheck:{status:'checked',kind:'notice',at}}],catalogCheck:{kind:'register',status:'checked',at:'2027-01-01T02:00:00Z'}})
 const m=estimateModel(r,'Concrete',now)
 assert.match(m.coverage,/6:00 PM PT/)
 const result=handoff(r,m,new Set([0]),now)
 assert.match(result,/\[x\]/)
 assert.match(result,/does not update/)
 assert.doesNotMatch(result,/987654|do not include|private@example/)
 r.fileIncomplete=true
 assert.match(estimateModel(r,'Concrete',now).fileStatus,/incomplete/)
 r.catalogCheck.conflict=true
 assert.match(estimateModel(r,'Concrete',now).coverage,/incomplete/)
})
