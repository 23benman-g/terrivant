import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {reminder,bidMatches,companyMatches,normalize} from '../public/network-tools.js'
import {calendar} from '../public/exports.js'
const now=Date.parse('2027-01-01T18:00:00Z')
const a={title:'EBMUD meter upgrades',buyer:'A&B Construction',area:'Contra Costa County · Spec 2182',
 cities:['Richmond','El Sobrante'],trades:['Electrical','Traffic control'],kind:'quote',
 date:'2027-01-13T10:00:00-08:00',expires:now+86400000,links:[['Request','https://example.org/requests/2182']]}
const b={...a,buyer:'Overaa Construction',title:'Kennedy High School',area:'Richmond',cities:['Richmond'],trades:['Plumbing','Electrical'],links:[['Bid notice','https://example.org/kennedy']]}
test('company names with initials stay distinct, while trade and location can be entered in either order',()=>{
 const items=[a,b]
 for(const q of ['A&B Construction','a+b construction','A & B construction','A and B','A&B'])assert.deepEqual(bidMatches(items,q),[a])
 assert.deepEqual(bidMatches(items,'Richmond electrician'),items)
 assert.deepEqual(bidMatches(items,'plumbers Richmond'),[b])
 assert.deepEqual(bidMatches(items,'traffic control El Sobrante'),[a])
 assert.deepEqual(bidMatches(items,'Manson'),[])
 assert.deepEqual(bidMatches(items,''),items)
})
test('every directory profile opens just that firm, including names with punctuation and initials',()=>{
 const list=JSON.parse(readFileSync('public/contacts.json','utf8')).map(c=>({...c,search:normalize(Object.values(c).join(' '))}))
 const names=q=>companyMatches(list,q).map(c=>c.name)
 for(const c of list)assert.deepEqual(names(c.name),[c.name])
 assert.deepEqual(names('a and b construction'),['A&B Construction'])
 assert.deepEqual(names('a & b').sort(),['A & B Mechanical, Inc.','A&B Construction'].sort())
 assert.deepEqual(names('McGuire & Hester'),['McGuire and Hester'])
 assert.deepEqual(names('Kelly Blythe'),['Manson Construction'])
 assert(names('Richmond electrical').length>0)
 assert.equal(names('').length,list.length)
})
test('calendar downloads preserve the selected buyer, link and Pacific time with a stable reminder ID',()=>{
 const ev=reminder(a,now)
 const text=calendar([ev],now).replace(/\r\n /g,'')
 assert.equal((text.match(/BEGIN:VEVENT/g)||[]).length,1)
 assert.match(text,/DTSTART:20270113T180000Z/)
 assert.match(text,/Quote to A&B Construction/)
 assert.match(text,/SUMMARY:.*EBMUD meter upgrades/)
 assert.match(text,/Snapshot only/)
 assert.match(text,/URL:https:\/\/example.org\/requests\/2182/)
 assert.equal(reminder(a,now+1200).key,ev.key)
 assert.notEqual(reminder(b,now).key,ev.key)
 assert.equal(reminder({...a,kind:'package'},now).label,'Trade package for A&B Construction')
})
test('a generic posting, inaccessible source or expired date never becomes a downloadable quote',()=>{
 for(const diff of [{kind:'listed'},{kind:'notice'},{kind:'unknown'},{expires:now},{date:new Date(now).toISOString()},
  {links:[]},{links:[['Notice','https://example.org/\r\nDTSTART:20270112']]},{links:[['Bad','javascript:void(0)']]}]){
   assert.equal(reminder({...a,...diff},now),undefined)
 }
 const html=readFileSync('public/directory.html','utf8')
 assert.match(html,/type="module" src="\/directory\.js"/)
 assert.match(html,/id="bid-shortcut"/)
})
