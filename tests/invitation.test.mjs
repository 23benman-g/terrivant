import {test} from 'node:test'
import assert from 'node:assert/strict'
import {suggest,instant} from '../public/invitation.js'
import {inbox} from '../lib/inbox.mjs'
import {parseFeed} from '../lib/monitor.mjs'
import {visible} from '../lib/records.mjs'

const invitation='Project: West wing\nGC: Example Builders\nScope: Tile\nContact: Sam Lee <sam@example.test>\nQuotes due: January 5, 2027 at 1:30 PM PST'
test('paste suggests only one unambiguous Pacific trade deadline',()=>{
 assert.deepEqual(suggest(invitation),{project:'West wing',company:'Example Builders',scope:'Tile',contact:'Sam Lee',email:'sam@example.test',date:'2027-01-05',time:'13:30'})
 for(const s of ['Prime bids due: 1/5/2027 1 PM PT','Quotes due: 1/5/2027 9 AM','Sub bids due: 1/5/2027 2 PM PDT',invitation+'\nQuotes due: 1/6/2027 2 PM PT','Cancelled\n'+invitation,'Walk: 1/5/2027 3 PM PT'])assert.equal(suggest(s).date,undefined)
 assert.equal(suggest('Subcontractor bids due: 7/12/2027 12:00 PM PT').time,'12:00')
})
test('PT handles summer, winter, impossible dates and DST transitions',()=>{
 assert.equal(instant('2027-07-01','00:00'),'2027-07-01T00:00:00-07:00')
 assert.equal(instant('2027-01-05','13:30'),'2027-01-05T13:30:00-08:00')
 for(const [d,t] of [['2027-03-14','02:30'],['2027-11-07','01:30'],['2027-02-29','12:00'],['2027-01-01','24:00']])assert.equal(instant(d,t),'')
})
const run=()=>{
 const db=new Map(),send=(status,value)=>({status,value})
 return (id,body,auth=true)=>inbox({user:{id},body,get:!body,auth:()=>auth,read:key=>db.get(key)||{},write:(key,value,rev)=>{assert.equal(db.get(key)?.revision,rev);db.set(key,{value,revision:value.version});return true},send,err:send})
}
const save={op:'save',version:0,id:'',confirmed:true,item:{...suggest(invitation),raw:'message must be dropped'}}
test('signed account only, private storage, no raw text, stale writes blocked, edit, deletion',async()=>{
 const call=run()
 assert.equal((await call('')).status,401)
 assert.equal((await call('one',undefined,false)).status,403)
 assert.equal((await call('one',save,false)).status,403)
 const a=await call('one',save)
 assert.equal(a.status,200)
 const first=a.value.items[0],id=first.id
 assert.ok(id&&first.deadline&&!first.raw)
 assert.equal((await call('two')).value.items.length,0)
 assert.equal((await call('two',{...save,id})).status,422)
 assert.equal((await call('one',save)).status,409)
 assert.equal((await call('one',{...save,version:1})).status,409)
 const second=(await call('one',{...save,version:1,id,item:{...first,time:''}})).value.items[0]
 assert.equal(second.previous,first.deadline)
 assert.equal(second.deadline,'')
 assert.equal((await call('one',{op:'delete',id,version:2})).value.items.length,0)
})
test('unconfirmed submissions, unsafe links, time without date and invalid content fail closed',async()=>{
 const call=run()
 assert.equal((await call('a',{...save,confirmed:false})).status,422)
 for(const patch of [{project:''},{company:'<script>'},{date:''},{email:'bad'},{link:'http://example.org'},{link:'https://example.org/?token=123'},{link:'https://example.org/#id'},{note:'y'.repeat(651)}])
  assert.equal((await call('a',{...save,item:{...save.item,...patch}})).status,422)
})
test('new rooms require trade scope and decline prime-only postings',()=>{
 const parse=description=>parseFeed('bcxl','BC.publicPage = '+JSON.stringify({company:{_id:'5430e7ae5cdc2e0300dd7c7e'},projects:[{name:'Testimony Hall',description,_id:'a'.repeat(24),location:{city:'Berkeley',state:'CA',country:'US'},datePublished:'2026-12-18T10:00:00Z',dateBidsDue:'2027-01-05T22:00:00Z'}]})+';\n',Date.parse('2026-12-20T21:00Z'))
 assert.equal(parse('Prime bids due to the district').length,0)
 assert.equal(parse('Seeking bids from trade partners').length,1)
})
test('date-only sub-bid listings remain unconfirmed through their Pacific day',()=>{
 const html='Construction projects filtered by county<tr><td><a href="/ca/projects/preview/a">Tile work (Sub-bids only)</a></td><td>Oakland</td><td>Alameda</td><td>1/6/2027</td><td>School</td></tr>'
 const at='2027-01-07T07:59:59Z',now=Date.parse(at),records=parseFeed('idxala',html,now)
 assert.equal(records[0].deadline,'')
 const data={records,at,sources:[],history:[]}
 assert.equal(visible(data,true,now).records.length,1)
 assert.equal(visible(data,true,now+1000).records.length,0)
 assert.equal(parseFeed('idxala',html,now+1000).length,0)
})
