import {events} from '../public/rank.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {parseFeed,assemble} from '../lib/monitor.mjs'
import {sfTeams} from '../lib/bay-projects.mjs'
import {northMap} from '../lib/north-map.mjs'
import {build} from '../lib/discovery.mjs'
import {selectTrial,trialRows} from '../lib/trial.mjs'
import {workPayload} from '../lib/work-response.mjs'
import {combine,visible} from '../lib/records.mjs'
const now=Date.parse('2027-01-01T08:10Z')
const sf={permit_number:'202612019876',record_id:'1',filed_date:'2026-12-01',estimated_cost:500000,
 street_number:'10',street_name:'Example',street_suffix:'St',proposed_use:'office',status:'filed',
 description:'Replace HVAC. Call 415-555-0000',location:{type:'Point',coordinates:[-122.4,37.78]}}
const permits=(...other)=>parseFeed('sfpermit',JSON.stringify([sf,...other.map(d=>({...sf,...d}))]),now)
function catalog(records){
 const res=assemble([{source:{name:records[0].source,ok:true},records}],now)
 const w=visible(combine({records:[],sources:[]},res,new Date(now).toISOString()),true,now)
 return build({base:[],enrichment:{},matches:{},evidence:[],primes:[]},{rows:[],checks:[]},w,true,now).rows
}
test('permit grouping retains the latest primary reference with no solicitation clock',()=>{
 const rows=permits({permit_number:'202612039877',filed_date:'2026-12-03'},{street_number:'11',status:'expired'},
  {street_number:'12',filed_date:'2027-01-03'},{street_number:'13',proposed_use:'apartments',proposed_units:'2'},{street_number:'14',description:'revision to plans'},{street_number:'15',filed_date:'2025-12-31'},{street_number:'16',location:{type:'Point',coordinates:[-122.38,38.3]}})
 assert.equal(rows.length,1)
 assert.equal(rows[0].ref,'202612039877')
 assert.equal(rows[0].documents.length,1)
 assert.doesNotMatch(rows[0].summary,/415-555/)
 assert.ok(!rows[0].deadline&&!rows[0].ownerBid&&!rows[0].invitation)
 const found=catalog(rows)
 const view=northMap(found,{now,market:'peninsula'})
 assert.equal(view.counts.permits,1)
 assert.equal(view.counts.quotes,0)
 assert.equal(view.counts.sites,1)
 assert.equal(view.projects,undefined)
 assert.doesNotMatch(JSON.stringify(view),/Example|202612039877|permit_number|122\.4/)
 assert.equal(northMap(found,{full:true,market:'peninsula',now}).projects[0].valuation,500000)
 assert.equal(northMap(found,{now}).counts.records,0)
})
test('company match requires the exact permit, eligible role, current affiliation and a business name',async()=>{
 const rows=permits()
 const firm={permit_number:sf.permit_number,firm_name:'Example Buildings LLC',role:'contractor'}
 await sfTeams(rows,async()=>JSON.stringify([firm,firm,{...firm,to_date:'2026-01-01'},{...firm,firm_name:'Person Name'},
  {...firm,permit_number:'202612019877',firm_name:'Unrelated LLC'},{...firm,role:'applicant'}]))
 assert.deepEqual(rows[0].team.map(t=>t.name),['Example Buildings LLC'])
 assert.equal(catalog(rows)[0].firms[0].name,firm.firm_name)
 const fallback=permits()
 await sfTeams(fallback,async()=>{throw Error('unavailable')})
 assert.equal(fallback[0].permitTeamsUnavailable,true)
 assert.equal(fallback[0].team.length,0)
})
test('regional trial is bound to the exact public project, the match and the original identity',()=>{
 const rows=catalog(permits())
 const pick=selectTrial(rows,'','San Francisco',now)
 assert.equal(pick.length,1)
 assert.equal(trialRows(rows,pick).length,1)
 assert.deepEqual(selectTrial(rows,'','Novato',now),[])
 assert.deepEqual(selectTrial(rows,'','',now),[])
 for(const change of [{name:'Different'},{ref:'x'},{source:'https://example.org'},{city:'Novato'},{partner:true},{boards:[{...rows[0].boards[0],stale:true}]}])
  assert.deepEqual(trialRows([{...rows[0],...change}],pick),[])
})
test('San Jose commercial CSV supports commas and newlines and rejects malformed records, completed permits and private houses',()=>{
 const header='FOLDERNUMBER,FOLDERDESC,ISSUEDATE,FINALDATE,gx_location,CONTRACTOR,Status,PERMITVALUATION,FOLDERNAME,WORKDESCRIPTION,SUBTYPEDESCRIPTION'
 const line='2026-123456-CI,Commercial/Industrial,12/23/2026,,"10 Example St, San Jose CA","Company, Inc.",30,100000,"Add steel,\nstorefront",Tenant Improvement,Office'
 const parse=(...rows)=>parseFeed('sjpermit',[header,...rows].join('\n'),now)
 const [r]=parse(line)
 assert.equal(r.valuation,100000)
 assert.ok(!r.point)
 assert.equal(r.team[0].name,'Company, Inc.')
 assert.throws(()=>parse(line+',shifted'))
 assert.throws(()=>parse(line+'"'))
 assert.deepEqual(parse(line.replace(',,',',12/31/2026,'),line.replace('Commercial/Industrial','Residential')),[])
})
test('San Jose planning records need current reviews, active phases and valid map references',()=>{
 const record={PRJID:'1200',PHASE:'Phase III - Design',PRJNAME:'Pump station replacement',CURRENTSTATUS:'Design under review',LASTREVIEWEDUTC:now-86400000}
 const parse=(changes={},other={})=>parseFeed('sjdesign',JSON.stringify({geometryType:'esriGeometryPoint',spatialReference:{wkid:4326},features:[{attributes:{...record,...changes},geometry:{x:-121.9,y:37.3}}],...other}),now)
 assert.equal(parse()[0].phase,'Design')
 for(const item of [{CURRENTSTATUS:'Awarded'},{LASTREVIEWEDUTC:now+1},{PHASE:'Complete'}])assert.deepEqual(parse(item),[])
 assert.throws(()=>parse({},{exceededTransferLimit:true}))
})
test('the full project response respects browser negotiation and is lossless',()=>{
 const rows={rows:['Sample with accents · José '.repeat(15000)]}
 const plain=JSON.stringify(rows)
 for(const encoding of ['gzip','br, GZip; q=0.7, deflate'])assert.equal(gunzipSync(workPayload(rows,encoding)).toString(),plain)
 for(const encoding of ['gzip;q=0,br','gzip;q=0.00',undefined,'x-gzip','gzip; q=1.4','gzip;q=0,gzip'])assert.equal(workPayload(rows,encoding),plain)
 assert.equal(workPayload({},'gzip'),'{}')
})

test('walk registration and alternative visits are separate milestones, with no duplicate walk or subcontractor price',()=>{
 const board={ownerBid:true,deadline:'2027-01-19T19:30:00Z',walk:'2027-01-05T10:00:00-08:00',walkRegistration:'2027-01-04T17:00:00-08:00',walkOptions:['2027-01-05T10:00:00-08:00','2027-01-07T10:00:00-08:00'],walkURL:'https://example.gov/calendar'}
 const row={bids:[],boards:[board]}
 const times=events(row,now)
 assert.equal(times.length,4)
 assert.equal(times[0].label,'Walk registration due')
 assert.equal(times[1].url,board.walkURL)
 assert.ok(times.every(t=>!t.quote))
 assert.equal(events(row,Date.parse(board.walk)).length,2)
 assert.deepEqual(events({bids:[],boards:[{...board,stale:true}]},now),[])
})

test('Caltrans service dates retain the state procurement link and also open the public calendar used for the time',()=>{
 const url='https://caleprocure.ca.gov/event/2660/04A7689'
 const record={id:'nbdot-12345678901234567890',title:'Service repairs',agency:'Caltrans',ref:'04A7689',stage:'Bid notice',source:'Caltrans · North Bay district service contracts',url,ownerBid:true,market:'north',city:'North Bay',summary:'Owner bid',deadline:'2027-01-07T14:00:00-08:00'}
 const [r]=catalog([record])
 assert.equal(r.source,url)
 const [e]=events(r,now)
 assert.equal(e.url,'https://ccop.dot.ca.gov/onestopshop/4')
 assert.ok(!e.quote)
 assert.match(r.boards[0].documents[0].label,/04A7689/)
 assert.equal(catalog([{...record,ref:'04A7688'}])[0].boards[0].verifiedCalendar,undefined)
})
