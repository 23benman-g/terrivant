import test from 'node:test'
import assert from 'node:assert/strict'
import {caltransTarget,parseCaltrans} from '../lib/caltrans-watch.mjs'

const district='https://ccop.dot.ca.gov/onestopshop/4'
const all='https://ccop.dot.ca.gov/allProjects'
const job='04A7661',road='04-0X7104'
const target=(number,url=district,due)=>caltransTarget(url,{ref:number,bids:[{kind:'open',due}]})
const link=n=>!n.includes('-')?'https://caleprocure.ca.gov/event/2660/'+n:
 'https://cdotprod.service-now.com/cc?id=cc_advertisement_details&ad_id='+n+'&active=true'
const anchor=n=>'<a href="'+link(n)+'" target="_blank">'+n+'</a>'
const date='01/12/2027  2:00PM PST',day='2027-01-20',clock='2027-01-12T14:00:00-08:00'
const card=(n,d,status='')=>'<div class="project-item small-text mb-3" data-event-id="'+n+'">'+
 '<div><p><strong>Project ID:</strong><br />'+anchor(n)+'</p>'+
 '<p><strong>Bid Due Date:</strong><br />'+d+'</p><p><strong>Status:</strong><br />'+status+'</p>'+
 '<span style="display:none;">Alameda,Contra Costa,Marin</span><span class="advertise-date">12/22/2026</span></div></div>'
const table=(n,d,status='')=>'<tr><td class="event-id-column" data-label="Project ID">'+anchor(n)+'</td>'+
 '<td data-label="County">Contra Costa</td><td data-label="Advertise Date">2026-12-21</td>'+
 '<td data-label="Bid Date">'+d+'</td><td data-label="Status">'+status+'\n</tr>'

test('CCOP requests only fixed shared indexes with an unambiguous contract number',()=>{
 for(const row of [{ref:'04A7661'},{scope:'Contract 04A7661.'},{name:'Caltrans 04-A7661'},
  {bids:[{kind:'open',note:'See 04A7661'}]}]){
  assert.equal(caltransTarget(district,row).number,job)
 }
 for(const n of [job,road]){
  const t=caltransTarget(link(n))
  assert.equal(t.url,district)
  assert.equal(t.number,n)
  assert.equal(t.kind,'notice')
 }
 assert.equal(caltransTarget(district),undefined)
 assert.equal(caltransTarget(link(job),{ref:road}),undefined)
 assert.equal(caltransTarget(all,{scope:job+' or '+road}),undefined)
 for(const url of [district+'?redirect=bad',all+'#first',link(job)+'/download?token=123',
  link(road)+'&extra=1',district.replace('.gov','.gov.other.test'),district.replace('/4','/7')]){
  assert.equal(target(job,url),undefined)
 }
})

test('District and statewide rows yield the same agency evidence, keeping date-only offers untimed',()=>{
 for(const [url,entry] of [[district,card],[all,table]]){
  const html=entry(road,day,'Advertised')+entry(job,date)
  const timed=parseCaltrans(html,target(job,url,'2027-01-12T22:00:00Z'))
  assert.equal(timed.noticeDeadline,clock)
  assert.equal(timed.conflict,undefined)
  assert.deepEqual(timed.labels,[])
  assert.equal(timed.documents[0].url,link(job))
  assert.equal(timed.quoteDeadline,undefined)
  const untimed=parseCaltrans(html,target(road,url,'2027-01-21T01:00:00Z'))
  assert.equal(untimed.noticeDeadline,undefined)
  assert.equal(untimed.conflict,undefined)
  assert.deepEqual(untimed.dateHints,[day])
  assert.equal(untimed.kind,'notice')
  assert.equal(parseCaltrans(html,target(job,url,'2027-01-12T21:30:00Z')).conflict,true)
  assert.equal(parseCaltrans(html,target(road,url,'2027-01-21T18:00:00Z')).conflict,true)
 }
})

test('A different posting, malformed deadline, duplicate, withdrawal or wrong county cannot validate a date',()=>{
 for(const [url,entry] of [[district,card],[all,table]]){
  const good=entry(job,date),t=target(job,url)
  for(const html of [entry(road,day,'Advertised'),good+good,entry(job,date,'Withdrawn'),
   good.replace(/Alameda,Contra Costa,Marin|Contra Costa/,'Sonoma'),good.replace(link(job),link(road)),
   good.replace('PST','PDT'),good.replace('2:00PM','25:00PM'),good.replace('01/12','02/31'),
   good.replace(link(job),'https://other.test/'),'<script>'+good+'</script>','x'.repeat(1250001)+good]){
   assert.throws(()=>parseCaltrans(html,t))
  }
  assert.throws(()=>parseCaltrans(entry(road,'2027-02-29','Advertised'),target(road,url)))
  assert.throws(()=>parseCaltrans(entry(road,day,'Forecast'),target(road,url)))
  const july=parseCaltrans(entry(job,'07/12/2027 2:00 PM PDT'),t)
  assert.equal(july.noticeDeadline,'2027-07-12T14:00:00-07:00')
 }
})

import {legacyDistrict} from '../lib/caltrans-watch.mjs'
test('legacy search references resolve only to the official district index, never the saved destination',()=>{
 const base='https://ccop.dot.ca.gov'
 for(const s of ['/onestopshop/04','/search-results','/Search?district=4']){
  const t=legacyDistrict(base+s,{ref:'04A7661'})
  assert.equal(t.url,district)
  assert.equal(t.number,'04A7661')
 }
 for(const s of ['.other.org/','/search?token=bad','/onestopshop/7','@other.org/','/../login'])assert.equal(legacyDistrict(base+s,{ref:job}),undefined)
 assert.equal(legacyDistrict(base+'/Search',{ref:'unknown'}),undefined)
})

test('Headquarters service contracts require the exact ID, county and verified link',()=>{
 const url='https://ccop.dot.ca.gov/onestopshop/13'
 const id='32A0747',t=caltransTarget(url,{ref:id})
 const page=card(id,'01/14/2027 2:00PM PST')
 const r=parseCaltrans(page,t)
 assert.equal(r.noticeDeadline,'2027-01-14T14:00:00-08:00')
 assert.equal(r.quoteDeadline,undefined)
 assert.equal(caltransTarget(url,{ref:job}),undefined)
 assert.equal(caltransTarget(district,{ref:id}),undefined)
 assert.equal(caltransTarget(url,{name:'Alameda EVSE installation'}),undefined)
 assert.throws(()=>parseCaltrans(page.replace(id,'32A0748'),t))
 assert.throws(()=>parseCaltrans(page.replace(link(id),link(job)),t))
})
