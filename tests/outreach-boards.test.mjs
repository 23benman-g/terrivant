import test from 'node:test'
import assert from 'node:assert/strict'
import {parseFeed,mergeRequests} from '../lib/monitor.mjs'
import {classify} from '../public/rank.js'
const now=Date.parse('2026-12-21T23:30:00Z')
const read=(key,html)=>parseFeed(key,html,now)
const ad='<a href="https://dbejournal.com/index.php?show_ad=99999"><h2>Example Builder</h2> is soliciting certified <strong>SBEs</strong><div>Project Name</div><strong>Station</strong><div>Bid Date &amp; Time</div><strong>01/13/2027 at 14:00</strong><div>Location</div><strong>Dublin/Pleasanton, CA</strong></a>'
const entry='<h1>SUBNet subcontracting opportunities</h1><tr><td><span class="subnet_title"><a href="/opportunity/library">Library contract</a></span><span class="subnet_business_name">Oakland Construction</span><p>Location: Richmond, Contra Costa, CA.</p></td><td>1/26/2027</td><td></td><td>California</td><td>236220: Construction</td><td>Inquire with contractor</td></tr>'
test('outreach listings are local and date-only even when the index prints a bid time',()=>{
 for(const [key,text,town] of [['dbeoutreach',ad,'Dublin / Pleasanton'],['subnet',entry,'Richmond']]){
  const [m]=read(key,text)
  assert.equal(m.city,town)
  assert.equal(m.stage,'Sub-bids only')
  assert.equal(m.deadline,'')
  assert.equal(m.listedDate.slice(0,7),'2027-01')
  const row=classify({signal:true,boards:[m],contacts:[],bids:[],changes:[],firms:[],stage:m.stage},now)
  assert.equal(row.quotes.length,0)
  assert.equal(row.events.length,0)
  assert.equal(read(key,text.replaceAll('2027','2024')).length,0)
  assert.throws(()=>read(key,'generic error page'))
 }
 assert.equal(read('dbeoutreach',ad.replace('99999','68868')).length,0)
 assert.equal(read('dbeoutreach',ad.replace('Dublin/Pleasanton','San Jose')).length,0)
 assert.equal(read('subnet',entry.replace('Richmond, Contra Costa','Sacramento')).length,0)
 assert.equal(read('subnet',entry.replace('236220','511204')).length,0)
 assert.equal(read('subnet',entry.replace('/opportunity/library','https://elsewhere.example/opportunity/xxx')).length,0)
 assert.equal(read('subnet',entry.replace('California','Virginia')).length,0)
})
test('separate Bay Cities quote needs unique contractor invitation and matching later prime schedule',()=>{
 const name='CDOT 04-9P8123 road project in Alamo'
 const company={_id:'5430e7be5cdc2e0300dd8cb7'}
 const job={_id:'000000000000000000000031',name,number:'86642',location:{city:'Alamo',state:'CA',country:'US'},
  datePublished:'2026-12-18T12:00:00Z',dateBidsDue:'2027-01-20T20:00:00Z'}
 const [req]=read('bcbay','BC.publicPage = '+JSON.stringify({company,projects:[job]})+';')
 const [prime]=read('baycities','<th>Bid Time</th><tr><td><strong>'+name+'</strong>Caltrans</td><td>January 20, 2027</td><td>2:00PM</td></tr>')
 const matches=(r={},q={},duplicate=false)=>mergeRequests([{...prime,...r}],[{...req,...q},...(duplicate?[req]:[])])[0].tradeRequests||[]
 assert.equal(matches()[0].quoteDeadline,new Date(job.dateBidsDue).toISOString())
 assert.equal(matches({city:'Oakland'}).length,0)
 assert.equal(matches({addenda:1}).length,0)
 assert.equal(matches({stale:true}).length,0)
 assert.equal(matches({title:'CDOT 04-9P8124 in Alamo'}).length,0)
 assert.equal(matches({},{deadline:prime.deadline}).length,0)
 assert.equal(matches({},{deadline:'2027-01-19T20:00:00Z'}).length,0)
 assert.equal(matches({},{},true).length,0)
})
