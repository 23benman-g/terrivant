import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {visible} from '../lib/records.mjs'
import {retryCities} from '../lib/monitor.mjs'

const now=Date.parse('2027-01-01T17:45:00Z')
const at='2027-01-01T17:37:00Z',retry='2027-01-01T17:43:00Z'
const city='City of Dublin · municipal bid postings'
const base={name:city,url:'https://www.dublin.ca.gov/Bids.aspx',ok:true,lastSuccess:retry,count:1}
const row={id:'civdublin-17',stage:'Bid notice',source:city,city:'Dublin',title:'Roofing at the library',trade:'Roofing',
 deadline:'2027-01-26T17:00:00-08:00',checkedAt:retry,url:base.url+'?bidID=17'}
const page=readFileSync('public/signals.js','utf8')
async function display(data){
 const el={}
 const $=key=>el[key]??={options:[],value:'',add(){},replaceChildren(){},focus(){}}
 runInNewContext(page,{
  icons:{Search:''},document:{querySelector:$,querySelectorAll:()=>[]},window:{addEventListener(){}},
  Option:class{},URL,URLSearchParams,location:{search:''},setInterval(){},
  Date:class extends Date{static now(){return now}},
  fetch:async()=>({ok:true,json:async()=>data})
 })
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal($('#error').hidden,true)
 return $
}

test('Bid Watch distinguishes a recovered city from a failed city, a stale scan and a regular check',async()=>{
 const sources=[base,{...base,name:'Danville · municipal bid postings',ok:false,error:'Source timeout',lastSuccess:at},
  {...base,name:'Moraga · municipal bid postings',lastSuccess:at},{...base,name:'Separate board'}]
 for(const full of [true,false]){
  const $=await display(visible({at,sources,records:[row]},full,now))
  const cards=$(full?'#sourceList':'#results').innerHTML.split('<article>').slice(1)
  assert.equal(cards.length,4)
  assert.match(cards[0],/Recovered.*9:43 AM PT/)
  assert.match(cards[1],/Check failed.*Source timeout.*Last success/)
  assert.match(cards[2],/current">Checked/)
  assert.match(cards[3],/current">Checked/)
  assert.match($('#warning').textContent,/1 source unavailable/)
  assert.match($('#review').textContent,/Last full scan.*9:37 AM PT/)
 }
 const stale=await display({at,sources:[base],records:[],full:false,expired:true})
 assert.match(stale('#results').innerHTML,/Needs recheck/)
 assert.doesNotMatch(stale('#results').innerHTML,/Recovered/)
})

test('the timed filter includes current notices without exposing private dates, stale or disputed times',async()=>{
 const records=[row,{...row,deadline:'',listedDate:'2027-02-01'},{...row,stale:true},
  {...row,disputed:true},{...row,disposition:'closed'},{...row,deadline:at}].map((r,i)=>({...r,id:'n'+i}))
 for(const full of [true,false]){
  const data=visible({at,sources:[base],records},full,now)
  if(!full){
   assert.deepEqual(data.records.map(r=>r.deadline),['timed','','','',''])
   assert.doesNotMatch(JSON.stringify(data.records),/2027-01-26|library|bidID/i)
  }
  const $=await display(data)
  assert.match($('#count').textContent,/^5 records/)
  $('#dated').checked=true
  $('#filters').oninput()
  assert.match($('#count').textContent,/^1 record\b/)
  assert.match($('#results').innerHTML,full?/Roofing at the library/:/1 × Bid notice/)
  if(!full)assert.doesNotMatch($('#results').innerHTML,/Jan 26|library|bidID/i)
 }
})

const banner={name:city,title:'City Banner Program Services',deadline:'2/1/2027 12:00 PM',id:388,
 files:[[46172,'RFP - Banner Program Services 2026 Web'],[46169,'Attachment A - Contractor Services Agreement'],
  [46170,'Attachment B - Price Proposal Form'],[46171,'Attachment C - Pole Location Map']]}
const study={name:'Danville · municipal bid postings',title:'2027 Downtown Danville Parking Utilization Study',
 deadline:'1/26/2027 5:00 PM',id:143,files:[[13679,'2027 Downtown Danville Parking Utilization Study']]}
async function proposals(inputs,change=x=>x,time=now){
 const sources=inputs.map(({name})=>({name,ok:false,error:'Source timeout'}))
 const scan=await retryCities(sources,{now:time,spacing:0,previous:[],request:async u=>{
  const {title,deadline,id,files}=u.includes('dublin')?banner:study
  if(!u.includes('?'))return new Response('Bid Postings Open Bids <tr><td><a href="bids.aspx?bidID='+id+'">'+title+'</a></td><td>Open<br>'+deadline+'</td></tr>')
  const links=files.map(([i,label])=>'<a href=/DocumentCenter/View/'+i+'>'+label+'</a>').join(' ')
  const description=id===388?'C-45 Sign Contractor license, or an equivalent CSLB license. ':''
  return new Response(change('<meta property="og:url" content="'+u+'"><span class="BidDetailSpec">'+title+
   '</span> Status: Open '+description+'Closing Date/Time: '+deadline+' <div class="relatedDocuments">'+links+'</div>'))
 }})
 return {...scan,at:new Date(time).toISOString()}
}

test('two current RFPs show real scope and agency clocks, never a trade, walk or question cutoff',async()=>{
 const watch=await proposals([banner,study])
 const member=visible(watch,true,now)
 assert.deepEqual(member.records.map(r=>r.trade),['Professional services','Signage'])
 assert.ok(member.records.every(r=>r.ownerBid&&r.stage==='RFP'&&!r.invitation&&!r.meeting&&!r.questions&&!r.proposalDeadline))
 assert.match(member.records[0].summary,/Jan 14.*No time listed.*postmark three hard copies/)
 assert.match(member.records[1].summary,/130 streetlight poles.*Attachment B.*Tentative.*Jan 15.*No time listed/)
 assert.match(member.records[1].eligibility,/C-45/)
 const html=(await display(member))('#results').innerHTML
 assert.equal(html.match(/Agency proposal due/g).length,2)
 assert.match(html,/https:\/\/www.dublin.ca.gov\/DocumentCenter\/View\/46170.*Price form \(Word\)/)
 assert.match(html,/Jan 26, 2027, 5:00 PM PT/)
 assert.match(html,/Feb 1, 2027, 12:00 PM PT/)
 assert.doesNotMatch(JSON.stringify(visible(watch,false,now)),/C-45|DocumentCenter|price form|postmark/)
 const later=Date.parse('2027-01-18T20:00:00Z')
 const refreshed=visible(await proposals([banner,study],x=>x,later),true,later)
 assert.ok(refreshed.records.every(r=>r.ownerBid&&!/Jan 11|Jan 14|Jan 15/.test(r.summary)))
})

test('a changed register, notice or status removes reviewed instructions without erasing a current index',async()=>{
 for(const change of [s=>s.replace('46170','10000'),s=>s.replace('Open','Closed'),s=>s.replace('C-45','C-10'),
  s=>s.replace('Status: Open','Status unknown'),s=>s.replace('2/1/2027','2/5/2027'),
  s=>s.replace('Price Proposal Form','Updated price form'),s=>s+' Closing Date/Time: 2/4/2027 12:00 PM',
  s=>s.replace('</div>','<a href="/DocumentCenter/View/99999">Addendum 1</a></div>'),
  s=>s.replace('</div>','<a href="https://unrelated.example">New file</a></div>')]){
  const [r]=visible(await proposals([banner],change),true,now).records
  assert.equal(r.ownerBid,undefined)
  assert.equal(r.documents,undefined)
  assert.doesNotMatch(r.summary,/Attachment B|Jan 15/)
 }
 const closed=await proposals([banner],s=>s.replace('Open','Closed'))
 assert.equal(visible(closed,false,now).records[0].deadline,'')
 const watch=await proposals([banner])
 assert.equal(visible(watch,true,now+86400000).records[0].ownerBid,undefined)
 assert.equal(visible({...watch,unavailable:true},true,now).records[0].ownerBid,undefined)
 watch.records[0].revisionCheck.status='failed'
 assert.equal(visible(watch,true,now).records[0].ownerBid,undefined)
})

test('restricted trade proposals retain their attendance restriction and are grouped with solicitations',async()=>{
 const records=[{...row,stage:'Restricted trade proposal',invitation:true,priorAttendance:true,
  eligibility:'Prior conference attendance required.'}]
 const $=await display(visible({at,sources:[base],records},true,now))
 $('#ranges').onclick({target:{closest:()=>({dataset:{range:'1'}})}})
 assert.match($('#results').innerHTML,/Prior conference attendance required/)
 assert.doesNotMatch($('#results').innerHTML,/No bid inferred|Agency proposal due/)
})
