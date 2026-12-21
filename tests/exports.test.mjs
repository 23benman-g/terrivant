import test from 'node:test'
import assert from 'node:assert/strict'
import {csv,snapshot,agenda,calendar,report} from '../public/exports.js'

const now=Date.parse('2026-12-12T00:00:00Z')
const event={date:'2026-12-16T09:00:00-08:00',label:'Bid due',url:'https://agency.example/notice'}
const row={id:0,name:'=Some "Place"\nEND:VEVENT',address:'Road, East',city:'Demo',source:'https://agency.example/',
 status:'open',score:88,points:[['Trade in source',30]],contacts:[{name:'Test',phone:'+1',role:'Owner'}],
 events:[event],bids:[],changes:[],clues:[],firms:[],scope:'<script>alert()</script>',ref:'＠bad'}

test('CSV quotes cells, protects formulas and keeps one physical line per record',()=>{
 const out=csv([row],now)
 assert.ok(out.includes('"\'=Some ""Place"" END:VEVENT"'))
 assert.ok(out.includes('"\'+1"'))
 assert.ok(out.includes('"\'＠bad"'))
 assert.equal(out.split('\n').length,3)
})

test('calendar uses UTC, drops ambiguous and past dates, deduplicates events, and preserves distinct cutoffs',()=>{
 const list=agenda([{...row,events:[event,event,{...event,label:'Site visit'},
  {...event,date:'2026-12-17T10:00:00'},{...event,date:'2026-12-01T10:00:00Z'}]}],now)
 assert.equal(list.length,2)
 const out=calendar(list,now)
 assert.ok(out.includes('DTSTART:20261216T170000Z'))
 assert.ok(out.includes('TRIGGER:-P1D'))
 assert.equal(out.split('\r\nEND:VEVENT').length,3)
 assert.ok(out.endsWith('END:VCALENDAR\r\n'))
 assert.ok(calendar(agenda([{...row,name:'é🌲'.repeat(75)}],now),now).split('\r\n').every(line=>Buffer.byteLength(line)<=75))
 assert.equal(report([{...row,events:[]}],{},'ics'),0)
})

test('print includes linked sources and a bounded digest, and escapes source text',()=>{
 const formatted=snapshot(Array.from({length:80},(_,id)=>({...row,id,source:'javascript:alert()'})),{city:'<b>bad</b>'},now)
 assert.ok(formatted.includes('Showing 12 of 80'))
 assert.equal(formatted.split('<section>').length,13)
 assert.ok(formatted.includes('href="https://agency.example/notice"'))
 assert.doesNotMatch(formatted,/<script>|<b>bad|javascript:/)
})
