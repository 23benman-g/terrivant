import assert from 'node:assert/strict'
import {test} from 'node:test'
import {marinIndex} from '../lib/bay-projects.mjs'
import {monitor,parseFeed} from '../lib/monitor.mjs'

const now=Date.parse('2027-01-01T16:37:00Z')
const base='https://data.marincounty.gov/resource/mkbn-caye.json'
const record={permit_tracking_id:'P12345',type_permit:'COMMERCIAL',construction_value:'150000',
 city_town:'San Rafael',address:'111 EXAMPLE ST',description:'Replace commercial switchgear. Contact: 415-555-0100',
 contractor:'Example Electric Inc',latitude:'37.98',longitude:'-122.51',received_date:'2024-01-01',
 issued_date:'2026-12-15',most_recent_issued_received_date:'2026-12-15'}
const parse=rows=>parseFeed('marinpermit',JSON.stringify(rows),now)

test('Marin queries the parser’s 90 Pacific calendar days on each side of DST and New Year',()=>{
 for(const [instant,first,until] of [
  ['2027-01-02T07:59:59Z','2026-10-04','2027-01-02'],['2027-01-02T08:00:00Z','2026-10-05','2027-01-03'],
  ['2027-03-15T06:59:59Z','2026-12-15','2027-03-15'],['2027-03-15T07:00:00Z','2026-12-16','2027-03-16'],
  ['2027-11-08T07:59:59Z','2027-08-10','2027-11-08'],['2027-11-08T08:00:00Z','2027-08-11','2027-11-09']]){
  const url=new URL(marinIndex(Date.parse(instant))),params=url.searchParams
  assert.equal(url.origin+url.pathname,base)
  assert.equal(params.get('$where'),"type_permit='COMMERCIAL' AND construction_value >= 10000 AND most_recent_issued_received_date >= '"+first+"T00:00:00.000' AND most_recent_issued_received_date < '"+until+"T00:00:00.000'")
  assert.equal(params.get('$order'),'most_recent_issued_received_date DESC,permit_tracking_id DESC')
  assert.equal(params.get('$limit'),'350')
  assert(!params.get('$select').split(',').includes('permit_number'))
 }
})

test('Marin retains the same projects, roles and links without trusting the remote date filter',()=>{
 const filing=(ref,at,patch={})=>({...record,permit_tracking_id:ref,address:ref.slice(1)+' EXAMPLE ST',
   issued_date:undefined,received_date:at,most_recent_issued_received_date:at,...patch})
 const first=filing('P1111','2026-10-04'),last=filing('P2222','2027-01-01T12:00:00.000')
 const others=[filing('P3333','2026-10-03T23:59:59.999'),filing('P4444','2027-01-02'),
  filing('P5555','2026-12-20',{construction_value:'9999'}),filing('P6666','2026-12-20',{type_permit:'RESIDENTIAL'}),
  filing('P7777','2026-12-20',{issued_date:'2026-10-03'})]
 const results=parse([record,first,last])
 assert.deepEqual(parse([record,first,last,...others].map(r=>({...r,permit_number:'unused'}))),results)
 assert.equal(results.length,3)
 assert(results.every(r=>r.permit&&!r.deadline&&!r.invitation&&!r.ownerBid))
 assert.equal(results[0].stage,'Permit issued')
 assert.equal(results[0].url,base+'?permit_tracking_id=P12345')
 assert.equal(results[0].team[0].name,'Example Electric Inc')
 assert.doesNotMatch(results[0].summary,/415-555/)
 assert.equal(results[1].stage,'Permit review')
 for(const invalid of [[],{error:'Unavailable'},[{unknown:true}]])assert.throws(()=>parse(invalid))
})

test('Marin reuses the normal retry budget, keeps refusals final and reports the actual dated URL',async()=>{
 for(const status of [503,429]){
  const seen=[]
  const result=await monitor({now,request:async url=>{
   if(!url.startsWith(base))return new Response('',{status:403})
   seen.push(url)
   return seen.length===1?new Response('',{status}):Response.json([record])
  }})
  const source=result.sources.find(s=>s.name==='Marin County · commercial building permits')
  assert.equal(source.url,marinIndex(now))
  assert.deepEqual(seen,status===503?[source.url,source.url]:[source.url])
  assert.equal(source.ok,status===503)
  assert.equal(source.count,status===503?1:0)
  if(status===429)assert.equal(source.error,'HTTP 429')
 }
})
