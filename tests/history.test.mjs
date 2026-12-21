import {test} from 'node:test'
import assert from 'node:assert/strict'
import {combine,visible} from '../lib/records.mjs'
import {monitor,parseFeed} from '../lib/monitor.mjs'

const start='2026-12-21T01:00:00.000Z'
const later='2026-12-21T01:30:00.000Z'
const end='2026-12-21T02:00:00.000Z'
const source='Agency'
const snapshot=(records,ok=true)=>({sources:[{name:source,ok}],records})
const row={source,id:'1',ref:'28-99',city:'Berkeley',title:'Test paving',deadline:'2026-12-23T11:30:00-08:00',stage:'Bid notice'}
const fresh=records=>combine({sources:[],records:[]},snapshot(records),start)
test('establishes a baseline on the first successful source check, including recovery',()=>{
 const initial=fresh([row])
 assert.deepEqual(initial.history,[])
 assert.equal(initial.records[0].changedAt,undefined)
 const down=combine({sources:[],records:[]},snapshot([],false),start)
 const recovered=combine(down,snapshot([row]),later)
 assert.deepEqual(recovered.history,[])
 const empty=combine(recovered,snapshot([]),end)
 assert.equal(empty.history[0].type,'removed')
 assert.equal(empty.history[0].before.deadline,row.deadline)
 assert.equal(empty.history[0].after.deadline,'')
 const reopened=combine(empty,snapshot([row]),'2026-12-21T02:30:00.000Z')
 assert.deepEqual(reopened.history.map(x=>x.type),['new','removed'])
})
test('same-board unique references preserve IDs on title and time corrections, with before and after fields',()=>{
 const initial=fresh([row])
 const revised={...row,id:'hashAfterCorrection',title:'Updated title',deadline:'2026-12-28T09:00:00-08:00'}
 const next=combine(initial,snapshot([revised,revised]),later)
 assert.equal(next.records.length,1)
 assert.equal(next.records[0].id,row.id)
 assert.equal(next.history.length,1)
 const [event]=next.history
 assert.equal(event.id,row.id)
 assert.equal(event.type,'changed')
 assert.equal(event.at,later)
 assert.equal(event.before.deadline,row.deadline)
 assert.equal(event.after.deadline,revised.deadline)
 assert.equal(event.before.title,row.title)
 assert.deepEqual(event.fields,['deadline','title'])
 const unchanged=combine(next,snapshot([revised]),end)
 assert.deepEqual(unchanged.history,next.history)
 assert.equal(unchanged.records[0].changedAt,later)
 assert.equal(unchanged.records[0].checkedAt,end)
 assert.equal(unchanged.records[0].previousDeadline,row.deadline)
 const member=visible(unchanged,true,Date.parse(end))
 assert.equal(member.history[0].stale,false)
 const publicResult=visible(unchanged,false,Date.parse(end))
 assert.ok(!('history' in publicResult))
 for(const value of [row.title,revised.title,row.ref,row.deadline,revised.deadline]){
  assert.ok(!JSON.stringify(publicResult).includes(value))
 }
})
test('matching references in multiple packages cannot merge into one listing',()=>{
 const initial=fresh([row,{...row,id:'2'}])
 const next=combine(initial,snapshot([{...row,id:'3'}]),later)
 assert.deepEqual(next.records.map(r=>r.id),['3'])
 assert.deepEqual(next.history.map(h=>h.type),['new','removed','removed'])
})
test('failed checks mark affected history stale without recording false removals or new listings',()=>{
 const initial=fresh([])
 const news=combine(initial,snapshot([row]),later)
 const failed=combine(news,snapshot([],false),end)
 const result=visible(failed,true,Date.parse(end))
 assert.equal(result.history.length,1)
 assert.equal(result.history[0].stale,true)
 assert.equal(result.records[0].stale,true)
 const back=combine(failed,snapshot([row]),'2026-12-21T02:30:00.000Z')
 assert.equal(back.history.length,1)
 assert.equal(visible(back,true,Date.parse(back.at)).history[0].stale,false)
})
test('history is bounded to 500 changes and expires in 30 days even when polling stops',()=>{
 const initial=fresh([])
 const rows=Array.from({length:510},(_,i)=>({...row,id:String(i),ref:String(i)}))
 const next=combine(initial,snapshot(rows),later)
 assert.equal(next.history.length,500)
 const muchLater=Date.parse(later)+30*86400000
 assert.equal(visible(next,true,muchLater).history.length,0)
 assert.equal(combine(next,snapshot(rows),new Date(muchLater).toISOString()).history.length,0)
})
test('a date-only listing expires at local midnight and old snapshots are marked stale',()=>{
 const s=fresh([{...row,deadline:'',listedDate:'2026-12-21'},{...row,id:'2',deadline:'2026-12-24T10:00:00'}])
 assert.equal(visible(s,true,Date.parse('2026-12-21T07:59:59Z')).records.length,1)
 assert.equal(visible(s,true,Date.parse('2026-12-21T08:00:00Z')).records.length,0)
 assert.equal(visible({...fresh([row]),at:'invalid'},true,Date.parse(later)).records[0].stale,true)
 assert.equal(visible({...fresh([row]),unavailable:true},true,Date.parse(later)).records[0].stale,true)
})
const board='https://www.alamedaca.gov/BUSINESS/Bid-on-City-Contracts'
const index='<tr><td>Project</td><td>Deadline</td></tr>'+['repair','painting'].map(s=>
 '<tr><td><a href="'+board+'/'+s+'">Request for Proposals for '+s+'</a></td><td>December 23, 2026 by 1:00 pm</td></tr>').join('')
const panel='<h2 class="side-box-title">Proposal Due Date</h2><div><p>Proposal Due Date</p><p>December 28, 2026 by 2:00 PM</p></div>'
const detail=(url,body)=>'<link rel="canonical" href="'+url+'"><h1>Request for Proposals for repair</h1>'+body
test('Alameda detail confirmation updates one notice without asserting full coverage, duplication or external requests',async()=>{
 const previous=parseFeed('alameda',index,Date.parse(start))
 const saved=combine({sources:[],records:[]},{sources:[{name:previous[0].source,ok:true}],records:previous},start)
 const urls=[]
 const request=async(url,{headers,redirect})=>{
  if(!url.startsWith(board))return new Response('',{status:503})
  urls.push([url,headers['User-Agent'],redirect])
  if(url===board)return new Response('',{status:503})
  return new Response(detail(url,url.endsWith('/repair')?panel:panel+panel))
 }
 const scan=await monitor({previous:[...previous,{...previous[0],url:board+'/../another'}],request,now:Date.parse(later)})
 assert.equal(urls.length,3)
 assert.ok(urls.every(([,agent,redirect])=>agent.startsWith('Terrivant/')&&redirect==='error'))
 const agency=scan.sources.find(s=>s.url===board)
 assert.equal(agency.ok,false)
 assert.equal(agency.count,1)
 assert.match(agency.error,/notice checked individually/)
 const current=combine(saved,scan,later)
 const result=visible(current,true,Date.parse(later))
 assert.equal(result.records.length,2)
 assert.equal(result.records[0].detailOnly,true)
 assert.equal(result.records[0].stale,false)
 assert.equal(result.records[0].deadline,'2026-12-28T14:00:00-08:00')
 assert.equal(result.records[1].stale,true)
 assert.equal(result.history.length,1)
 assert.equal(result.history[0].stale,false)
 assert.equal(result.history[0].type,'changed')
 assert.equal(result.history[0].before.deadline,previous[0].deadline)
})
