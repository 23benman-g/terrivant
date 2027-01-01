import test from 'node:test'
import assert from 'node:assert/strict'
import {parseFeed} from '../lib/monitor.mjs'
import {mhContacts,mhIndex} from '../lib/mch-calendar.mjs'
const now=Date.parse('2027-01-01T18:00Z')
const fragment='<a href="https://securecc.smartbidnet.com/External/PublicPlanRoom.aspx?Id=885934&e=1">Fine Road and Milton Road Resurfacing</a> Location: - Linden, California Bid Date: 01-07-2027 01:30 PM (PT) Contact: <a href="mailto:estimating@mcguireandhester.com?Subject=Public Project: Fine Road and Milton Road Resurfacing">Estimating Assistant</a>'
const parse=(body,clock=now)=>parseFeed('mhcalendar','SmartBid - Public Projects '+mhIndex+body,clock)

test('M&H dates are prime schedules with a verified estimating route, never a sub cutoff',()=>{
 const [r]=parse(fragment)
 assert.equal(r.deadline,'2027-01-07T13:30:00-08:00')
 assert.equal(r.stage,'Prime bid date')
 assert.equal(r.city,'Linden')
 assert(!r.invitation&&!r.quoteBasis)
 assert.equal(mhContacts(r)[0].email,'estimating@mcguireandhester.com')
 for(const change of [{disputed:true},{stale:true},{agency:'Wrong'},{estimatingOffice:'user@invalid.test'}]){
  assert.deepEqual(mhContacts({...r,...change}),[])
 }
 assert.deepEqual(parse(fragment,Date.parse(r.deadline)),[])
})
test('stop on source drift, and suppress ambiguous schedules or mismatched contact details',()=>{
 assert.throws(()=>parseFeed('mhcalendar',fragment,now))
 for(const altered of [fragment+fragment,fragment+' <b>Extended</b>',fragment.replace('Linden','Unknownville'),
  fragment.replace('(PT)','(ET)'),fragment.replace('mcguireandhester.com','invalid.test'),
  fragment.replace('Subject=Public Project: Fine','Subject=Public Project: Other'),fragment+' Bid Date: 2 PM',
  fragment.replaceAll('Fine Road','Chabot College')])assert.deepEqual(parse(altered),[])
})
