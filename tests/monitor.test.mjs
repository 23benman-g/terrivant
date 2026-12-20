import {test} from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, localDate, monitor } from '../lib/monitor.mjs';

const at=Date.parse('2026-12-20T21:00:00Z');
const row=(...cells)=>'<tr>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
const campus=row('Project Name','Number','Due');
const alameda=row('Request for Proposal','Deadline');
const cityNotice=(path,heading,due)=>row('<a href="'+path+'">'+heading+'</a>',due);
const plan=(due,link='/projects/123/details',status='bidding')=>`
<a class="project-row tw:flex" href="${link}">
  <div class="notification ${status}">
    <div class="status-dates" data-tooltip="Prebid: 1/5/27 2:00pm
Bid: ${due}"><div class="bid-date">${due}</div></div>
  </div>
  <div class="name">HVAC &amp; electrical upgrade</div>
  <div class="location d-inline-flex-center">Concord, CA</div>
  <div class="description">Replace coils.</div>
</a>`;

test('Pacific dates work independently of process timezone, including noon and midnight',()=>{
  assert.equal(localDate('December 22, 2026 by 12:00 PM').deadline,'2026-12-22T12:00:00-08:00');
  assert.equal(localDate('07/20/2027 12:00am').deadline,'2027-07-20T00:00:00-07:00');
  assert.equal(localDate('7/2/27 2:15 PM').deadline,'2027-07-02T14:15:00-07:00');
  assert.equal(localDate('January 1, 2027 9:05AM PST').deadline,'2027-01-01T09:05:00-08:00');
  assert.ok(!localDate('March 14, 2027 2:15am').deadline);
  assert.ok(!localDate('November 7, 2027 1:30am').deadline);
  assert.ok(!localDate('2/29/27 2:00pm').date);
  assert.ok(!localDate('1/1/27 00:00pm').deadline);
  assert.ok(!localDate('1/1/27 03:68pm').deadline);
  assert.ok(!localDate('January 27, 2027 10)00AM PST').deadline);
  assert.ok(!localDate('January 27, 2027 10:00AM EST').deadline);
  assert.ok(!localDate('1/1/27 2:00pm or 1/2/27 4:00pm').deadline);
});
test('uses the bid date and keeps stable identity when an addendum changes time',()=>{
  const first=plan('1/6/27 11:00am');
  const [a]=parseFeed('ccc',first,at);
  const [b]=parseFeed('ccc',plan('1/15/27 4:00pm'),at);
  assert.equal(a.id,b.id);
  assert.equal(a.city,'Concord');
  assert.equal(a.title,'HVAC & electrical upgrade');
  assert.equal(a.trade,'HVAC');
  assert.equal(a.deadline,'2027-01-06T11:00:00-08:00');
  assert.equal(b.deadline,'2027-01-15T16:00:00-08:00');
  assert.equal(parseFeed('ccc',first+first,at).length,1);
  assert.equal(parseFeed('ccc',first,Date.parse(a.deadline)).length,0);
  assert.equal(parseFeed('dublin',plan('1/15/27 4:00pm','/projects/1','closed'),at).length,0);
});
test('skip expired, cancelled, and awarded solicitations, never infer malformed times',()=>{
  const html=campus+row('HVAC work','112A','December 20, 2026 12:59PM PST')+
    row('Renovation - Cancelled','113A','January 21, 2027 10:00AM PST')+
    row('Painting','112B','January 21, 2027 10:00AM PST','Bidder A')+
    row('Rendering <ul><li>Pre-Bid Attendance Sheet</li></ul>','114A','January 27, 2027 10)00AM PST');
  const records=parseFeed('ucbid',html,at);
  assert.equal(records.length,1);
  assert.equal(records[0].title,'Rendering');
  assert.equal(records[0].deadline,'');
  assert.match(records[0].summary,/2027-01-27/);
  assert.equal(parseFeed('ucpre',html,at)[0].stage,'Prequalification');
  assert.equal(parseFeed('ucrfq',html,at)[0].stage,'RFQ');
});
test('agency links are same-origin and marked-up withdrawn notices are skipped',()=>{
  const due='Thursday, January 7, 2027 by 2:00 PM';
  const html=alameda+cityNotice('https://external.invalid','Building repairs',due)+
    cityNotice('javascript:bad()','Building repairs',due)+
    cityNotice('/contract','<del>Building repairs</del>',due)+
    cityNotice('/contract','Building repairs',due);
  const result=parseFeed('alameda',html,at);
  assert.equal(result.length,1);
  assert.equal(result[0].url,'https://www.alamedaca.gov/contract');
  assert.equal(result[0].deadline,'2027-01-07T14:00:00-08:00');
  assert.throws(()=>parseFeed('ccc',plan('1/6/27 11:00am','//invalid.example/'),at));
});
test('Berkeley list uses UTC field, suppresses dates known to conflict and excludes off-topic procurements',()=>{
  const notice='<th id="view-field-due-date-table-column">Due</th>';
  const html=notice+['26-11796-C','27-00000-C','27-10000-C'].map(ref=>
    row('<a href="/bid">'+(ref.includes('10000')?'Food service':'Road repairs')+'</a>',ref,
        '<time datetime="2027-01-07T22:00:00Z">01/07/2027</time>')).join('');
  const result=parseFeed('berk',html,at);
  assert.equal(result.length,2);
  assert.equal(result[0].deadline,'');
  assert.equal(result[1].deadline,'2027-01-07T14:00:00-08:00');
});
test('opening dates and forecasts never become precise bid deadlines',()=>{
  const rows=row('Plumbing','2199','$5,000,000','January 7, 2027')+
    row('HVAC','2433','$15,000','Closed')+row('Water','2434','$30,000','On Hold');
  const list=label=>row('Project','Specification','Construction Estimate',label)+rows;
  const current=parseFeed('eb',list('Bid Opening Date'),at);
  const forecast=parseFeed('ebplan',list('Anticipated Advertise Date'),at);
  assert.equal(current.length,1);
  assert.equal(forecast.length,1);
  assert.equal(forecast[0].stage,'Forecast');
  assert.equal(forecast[0].deadline,'');
  assert.equal(current[0].deadline,'');
  assert.match(current[0].summary,/opening 2027-01-07/);
});
test('GC dates are identified as prime bid dates and East Bay locations are filtered',()=>{
  const html='<th>Bid Time</th>'+row('<strong>Dublin / Pleasanton Access Improvements</strong><br>BART','January 5, 2027','2:00PM')+
    row('<strong>Santa Rosa Building</strong>','January 6, 2027','2:00PM');
  const a=parseFeed('baycities',html,at);
  assert.equal(a.length,1);
  assert.equal(a[0].city,'Dublin / Pleasanton');
  assert.equal(a[0].stage,'Prime bid date');
  const b=parseFeed('overaa','<table class="subcontractor-bid-list">'+
    row('<a href="/subcontractor-bids/test">Storm drain repairs</a>','Estimating team','', 'Richmond, CA','01/13/2027 2:00 pm','02/14/2027 6:00 am')+'</table>',at);
  assert.equal(b[0].deadline,'2027-01-13T14:00:00-08:00');
  assert.equal(b[0].url,'https://www.overaa.com/subcontractor-bids/test');
});
test('capital projects exclude completed rows and keep official stage',()=>{
  const html='<th id="view-field-phase-table-column">Status</th>'+
    row('<a href="/abc">Park improvements</a>','Park','Design')+
    row('<a href="/def">Completed project</a>','Facility','Completed');
  const result=parseFeed('berkplan',html,at);
  assert.equal(result.length,1);
  assert.equal(result[0].stage,'Design');
  assert.equal(result[0].deadline,'');
  const sample=when=>({attributes:{USER_Recor:'PLN1',USER_Statu:'Under Review',USER_Sta_1:when,USER_Addre:'1 Main Street',USER_Rec_1:'Test'}});
  const json=JSON.stringify({features:[sample(at),sample(at-400*86400000)]});
  assert.equal(parseFeed('oak',json,at).length,1);
  assert.throws(()=>parseFeed('oak','{"features":[],"exceededTransferLimit":true}',at));
});
test('one blocked or malformed source cannot hide successes or disclose internal details',async()=>{
  const request=async url=>{
    if(url.startsWith('https://www.cccplanroom.com/'))return new Response(plan('1/5/27 11:00am'));
    if(url.startsWith('https://www.dublinplanroom.com/'))return new Response('Service unavailable',{status:503});
    if(url.endsWith('/rfq'))throw Error('Do not leak this message');
    return new Response('<html>Enable JavaScript and cookies to continue</html>');
  };
  const {sources,records}=await monitor({request,now:at});
  assert.equal(new Set(sources.map(s=>s.name)).size,sources.length);
  assert.equal(sources.filter(s=>s.ok).length,1);
  assert.equal(records.length,1);
  assert.equal(sources.find(s=>s.ok).name,records[0].source);
  assert.equal(sources.find(s=>s.name.startsWith('Dublin')).error,'HTTP 503');
  assert.ok(!JSON.stringify(sources).includes('Do not leak'));
  assert.ok(Object.values(records[0]).every(x=>typeof x==='string'));
});
