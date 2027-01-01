import test from 'node:test'
import assert from 'node:assert/strict'
import {monitor,localDate,parseFeed} from '../lib/monitor.mjs'
import {checkRevisions,exchangeReview,planRegister,reportedCount} from '../lib/revision-check.mjs'
const now=Date.parse('2027-01-01T04:00Z')
const base='https://berkeleyca.gov/doing-business/working-city/bid-proposal-opportunities'
const url=base+'/ramp-project'
const board='<table class="view-field-due-date-table-column"><tr><td><a href="'+url+'">Curb ramp repairs</a></td><td>27-11815-C</td><td><time datetime="2027-01-05T22:00:00Z">01/05/2027</time></td></tr></table>'
const notice=links=>'<link rel="canonical" href="'+url+'"><span class="due-date"><time datetime="2027-01-05T14:00:00Z">Tuesday, January 5, 2027 - 2:00 pm</time></span><table><th>Documents</th><td class="co-spec-number">27-11815-C</td><td>'+links+'</td></table>'
const attachment=n=>'<a href="/sites/default/files/27-11815-C_Addendum%20'+n+'.pdf">Addendum '+n+'</a>'
async function check(source,body,previous=[],at=now){
 const row={...source}
 const calls=[]
 await checkRevisions([row],previous,at,async url=>{
  calls.push(url)
  if(!body)throw Error('HTTP 403')
  return body
 },AbortSignal.timeout(1000),localDate)
 return {row,check:row.revisionCheck,calls}
}
test('a scheduled Berkeley scan binds same-origin attachments and reads the displayed local clock',async()=>{
 const calls=[]
 const r=await monitor({now,request:async (dest,opts)=>{
  if(dest!==base&&dest!==url)return new Response('',{status:503})
  calls.push(dest)
  assert.equal(opts.redirect,'error')
  return new Response(dest===base?board:notice(attachment(1)+attachment(2)+attachment(1)+
   '<a href="https://example.org/files/Addendum4.pdf">Addendum 4</a><del>'+attachment(3)+'</del><a href="/sites/default/files/plans.pdf">Plans per Addendum 2</a>'))
 }})
 assert.deepEqual(calls,[base,url])
 assert.equal(r.records.length,1)
 const [row]=r.records
 assert.equal(row.revisionCheck.status,'checked')
 assert.deepEqual(row.revisionCheck.labels,['Addendum 1','Addendum 2'])
 assert.equal(row.revisionCheck.documents.length,2)
 assert.equal(row.revisionCheck.noticeDeadline,'2027-01-05T14:00:00-08:00')
 assert.equal(row.disputed,undefined)
 assert.equal(row.addenda,undefined)
})
test('a changed attachment or time changes the signature, a failed check cannot erase the last evidence',async()=>{
 const [row]=parseFeed('berk',board,now)
 const html=notice(attachment(1))
 const a=await check(row,html)
 const b=await check(row,html+'<p>New navigation</p>',[a.row],now+3000)
 assert.equal(a.check.signature,b.check.signature)
 for(const changed of [html.replace('1.pdf','1-revised.pdf'),notice(attachment(1)+attachment('B')),notice('')]){
  const next=await check(row,changed)
  assert.notEqual(next.check.signature,a.check.signature)
 }
 const later=await check(row,html.replace('2:00 pm','3:00 pm'))
 assert.equal(later.row.disputed,true)
 assert.notEqual(later.check.signature,a.check.signature)
 for(const broken of [null,'Access denied',html.replace('27-11815-C','different'),html.replace('canonical','other')]){
  const bad=await check(row,broken,[a.row],now+3000)
  assert.equal(bad.check.status,'failed')
  assert.equal(bad.check.at,a.check.at)
  assert.equal(bad.check.signature,a.check.signature)
  assert.deepEqual(bad.check.documents,a.check.documents)
 }
 for(const unsafe of [url+'?next=bad',url+'/../test',url.replace('.gov','.gov.example.com')]){
  assert.equal((await check({...row,url:unsafe},html)).calls.length,0)
 }
})
const school={id:'overaa-school',source:'Overaa bidding schedule',city:'Richmond',title:'Kennedy High School Phase 2.1 – FINAL GMP',
 url:'https://www.overaa.com/subcontractor-bids/kennedy-high-school-phase-2-1-final-gmp/',deadline:'2027-02-01T14:00:00-08:00'}
const line='02/01/2027- Before 2:00 PM PST &ndash; Bids Due to Overaa (electronic via building connected)'
const schoolPage='<h2>Bid Details for '+school.title+'</h2><h5>Project</h5>'+school.title+' Owner WCCUSD Bid Time 02/01/2027 2:00 pm Description Requesting price proposals from all trades. Jan 28 – Addendum Issued with RFI Responses. '+line
test('Kennedy trade time requires the specific instructions and matching clocks, never a scheduled addendum',async()=>{
 const a=await check(school,schoolPage)
 assert.equal(a.check.status,'partial')
 assert.deepEqual(a.check.labels,[])
 assert.equal(a.check.proposalDeadline,school.deadline)
 for(const body of [schoolPage.replace('PST','PDT'),schoolPage.replace('all trades','the prime'),schoolPage.replace('Before','By'),schoolPage+line,schoolPage+' Cancelled',null]){
  assert.equal((await check(school,body,[a.row])).check.proposalDeadline,undefined)
 }
 for(const body of [schoolPage.replace('2:00 PM','1:00 PM'),schoolPage.replace('2:00 pm','4:00 pm')]){
  const b=await check(school,body)
  assert.equal(b.row.disputed,true)
  assert.equal(b.check.proposalDeadline,undefined)
 }
 assert.equal((await check(school,schoolPage,[],Date.parse(school.deadline))).check.proposalDeadline,undefined)
})
test('plan rooms require a project-specific register with files, and link to the register only',async()=>{
 const path='/projects/2381/addenda/shelters'
 const url='https://www.cccplanroom.com'+path
 const html='<body class="page-project-addenda"><a href="'+path+'">Addenda</a><section><button class="section__heading">Addendum 1</button><tr class="file-126"></tr></section>'
 const a=planRegister(html,url,now)
 assert.deepEqual(a.labels,['Addendum 1'])
 assert.deepEqual(a.documents,[{label:'Addenda register',url}])
 assert.notEqual(planRegister(html.replace('126','127'),url,now).signature,a.signature)
 assert.throws(()=>planRegister(html.replace('2381','2384'),url,now))
 assert.throws(()=>planRegister(html.replace('file-','x-'),url,now))
 const row={id:'ccc-summary',url:url.replace('/addenda/','/details/'),documents:[]}
 const prior=await check(row,null)
 assert.equal(prior.check.status,'partial')
 assert.equal(prior.calls.length,0)
 const after=await check({...row,documents:[{url}]},html)
 assert.equal(after.check.url,prior.check.url)
 assert.deepEqual(after.calls,[url])
 assert.equal(after.check.status,'checked')
})
test('contractor counts and exchange notices never imply access to gated documents',()=>{
 const reported=reportedCount(url,'2',now)
 assert.equal(reported.count,2)
 assert.equal(reported.status,'partial')
 assert.equal(reportedCount(url,'',now),undefined)
 const r={url,detail:{at:new Date(now-60000).toISOString(),addenda:'Addendum shown'}}
 exchangeReview(r,null,now)
 assert.equal(r.revisionCheck.at,r.detail.at)
 assert.equal(r.revisionCheck.count,undefined)
 assert.deepEqual(r.revisionCheck.labels,['Addendum listed'])
 assert.deepEqual(r.revisionCheck.documents,[])
})
test('a delayed unrelated board cannot starve a finished issuer’s document check',async()=>{
 let release,first=false
 const paused=new Promise(resolve=>{release=resolve})
 const timer=setTimeout(()=>release(false),800)
 try{
  const out=await monitor({now,timeoutMs:1400,request:async dest=>{
   if(dest===base)return new Response(board)
   if(dest===url){
    release(true)
    return new Response(notice(attachment(1)))
   }
   if(dest==='https://www.cccplanroom.com/projects/public')first=await paused
   return new Response('',{status:503})
  }})
  assert.equal(first,true)
  assert.deepEqual(out.records[0].revisionCheck.labels,['Addendum 1'])
 }finally{clearTimeout(timer)}
})
test('the document budget rotates and a denied source is never retried within the same run',async()=>{
 const [row]=parseFeed('berk',board,now)
 const batch=()=>Array.from({length:15},(_,i)=>({...row,id:'berk-'+i,url:url+i}))
 const run=async (rows,prior,at,deny=false)=>{
  const calls=[]
  await checkRevisions(rows,prior,at,async u=>{
   calls.push(u)
   if(deny)throw Error('HTTP 429')
   return notice(attachment(1)).replace(url,u)
  },AbortSignal.timeout(1000),localDate)
  return calls
 }
 const a=batch(),b=batch()
 assert.equal((await run(a,[],now)).length,12)
 assert.equal(a[14].revisionCheck.status,'failed')
 const rotated=await run(b,a,now+1800000)
 assert.ok(rotated.includes(url+14))
 assert.equal(b[14].revisionCheck.status,'checked')
 const denied=await run(batch(),b,now+3600000,true)
 assert.ok(denied.length<=2)
 assert.equal(new Set(denied).size,denied.length)
})
