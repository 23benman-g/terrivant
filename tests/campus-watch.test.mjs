import assert from 'node:assert/strict'
import test from 'node:test'
import {campusCheck} from '../lib/campus-watch.mjs'
import {revisionDelta} from '../lib/project-updates.mjs'

const now=Date.parse('2027-01-01T05:00Z')
const campus='https://capitalstrategies.berkeley.edu'
const ctx={url:campus+'/current-bids',now}
const due='2027-01-12T14:00:00-08:00'
const drive=id=>'https://drive.google.com/file/d/'+id.repeat(30)+'/view'
const a=(u,s)=>'<a href="'+u+'">'+s+'</a>'
const main=a(drive('A')+'?usp=sharing','Campus renovation')
const pre=a(drive('B'),'Pre-Bid Attendance Sheet')
const row=(body,ref='16400A',date='January 12, 2027<br>2:00PM PST')=>[body,ref,date]
const get=(html,deadline=due)=>campusCheck(row(html),ctx,deadline)
const amendment=(id,n=1)=>a(drive(id),'Addendum No. '+n)
test('campus listings link public files, deduplicate a joint solicitation and preserve the agency clock',()=>{
 const body=main+'<br>'+main+'<ul>'+pre+a(drive('C'),'2nd Virtual Pre-Bid Attendance Sheet')+'</ul>'
 const c=campusCheck(row(body,'12879A<br>19072A<br>19104A'),ctx,due)
 assert.equal(c.kind,'notice')
 assert.equal(c.status,'partial')
 assert.deepEqual(c.labels,[])
 assert.deepEqual(c.documents,[])
 assert.deepEqual(c.attachments,[{url:drive('A'),label:'Campus bid notice'},{url:drive('B'),label:'Pre-bid attendance sheet'},{url:drive('C'),label:'2nd Pre-bid attendance sheet'}])
 assert.equal(c.noticeDeadline,due)
 assert.equal(c.proposalDeadline,undefined)
 assert.equal(c.quoteDeadline,undefined)
 assert.deepEqual(c.dateHints,['Jan 12, 2027, 2:00 PM PT'])
 assert.equal(c.signature,get(main).signature)
 assert.notDeepEqual(c.attachments,get(main).attachments)
 assert.equal(revisionDelta(get(main),c),undefined)
})
test('ordinary public file changes, amendment changes and closing dates stay distinct',()=>{
 const first=get(main+'<ul>'+amendment('D')+'</ul>')
 const second=get(main+'<ul>'+amendment('D')+amendment('E',2)+'</ul>')
 assert.deepEqual(second.labels,['Addendum 1','Addendum 2'])
 assert.deepEqual(revisionDelta(first,second).fields,['addenda'])
 assert.deepEqual(revisionDelta(first,get(main+amendment('F'))).fields,['addenda'])
 assert.deepEqual(revisionDelta(first,get(main)).fields,['addenda'])
 assert.equal(get(main+amendment('E',2)+amendment('D')).signature,second.signature)
 const moved=campusCheck(row(main,'16400A','January 12, 2027 3:00PM PST'),ctx,due.replace('14:','15:'))
 assert.deepEqual(revisionDelta(get(main),moved).fields,['noticeDates'])
 assert.equal(get(main,'').noticeDeadline,undefined)
 assert.equal(campusCheck(row(main,'16400A','January 12, 2027 2:00PM PDT'),ctx,due).conflict,true)
})
test('restrict campus notices to public project files in the same row and ignore prospective addenda',()=>{
 for(const href of [drive('X')+'?token=secret',drive('X')+'#external',drive('X').replace('.com/','.com.evil.net/'),
  'https://other.net/file.pdf','javascript:alert(1)','/sites/default/files/../secrets.pdf','/sites/default/files/a%2fb.pdf',
  campus+'/sites/default/files/x.pdf?key=token','https://login@capitalstrategies.berkeley.edu/sites/default/files/x.pdf']){
  assert.equal(get(a(href,'Addendum 3')),undefined)
 }
 const c=get(main+'<ul><li>'+a('/sites/default/files/one%20file.pdf','Addendum #1')+'</li>'+
  '<li>'+a(drive('Q'),'Addendum 2 to be issued')+'</li><!--'+amendment('W',6)+'--><script>'+amendment('Z',4)+'</script></ul>')
 assert.deepEqual(c.documents,[{url:campus+'/sites/default/files/one%20file.pdf',label:'Addendum 1'}])
 assert.deepEqual(c.labels,['Addendum 1'])
 assert.equal(get(main+'<del>'+amendment('Y')+'</del>'),undefined)
 assert.equal(get(main+amendment('A')),undefined)
 assert.equal(get(main+amendment('D',1)+amendment('D',2)),undefined)
 assert.equal(campusCheck(row(main),{...ctx,url:campus+'/current-bids?next=elsewhere'},due),undefined)
 assert.equal(campusCheck(row(main,'Number'),ctx,due),undefined)
 assert.equal(campusCheck([...row(main),'Contract awarded'],ctx,due),undefined)
 assert.equal(campusCheck([...row(main),'To Be Announced'],{...ctx,url:campus+'/rfq'},due).attachments[0].label,'Campus RFQ')
 assert.equal(campusCheck(row(main),{...ctx,url:campus+'/prequalifications'},due).attachments[0].label,'Prequalification notice')
})
