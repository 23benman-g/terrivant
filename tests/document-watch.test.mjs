import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fileWatch,attachFileUpdates} from '../lib/document-watch.mjs'
import {estimateModel,reviewReason} from '../public/estimate-model.js'
const now=Date.parse('2027-01-01T05:00:00Z')
const url='https://berkeleyca.gov/sites/default/files/repair_Addendum%201.pdf'
const row={id:1,bids:[{kind:'open',addenda:url,due:'2027-02-01T10:00:00-08:00'}],boards:[],changes:[]}
const request=version=>async (path,opts)=>{
 assert.equal(path,url)
 assert.equal(opts.headers.Range,'bytes=0-7')
 assert.equal(opts.redirect,'error')
 return new Response('%PDF-1.7',{status:206,headers:{'content-range':'bytes 0-7/42001','content-type':'application/pdf','etag':'"'+version+'"'}})
}
test('same-address PDF replacement triggers one check, no false alert on first, stable or failed scan',async()=>{
 const run=(previous,n,step)=>fileWatch({rows:[row],now:now+step,previous,request:n?request(n):async()=>new Response('',{status:403})})
 const original=await run({},1,0)
 assert.ok(original[url].at)
 assert.ok(!original[url].changedAt)
 const down=await run(original,0,100)
 assert.equal(down[url].at,original[url].at)
 assert.ok(down[url].failed)
 const restored=await run(down,1,200)
 assert.ok(!restored[url].changedAt)
 const moved=await run(restored,2,300)
 const fileChecks=await run(moved,2,400)
 assert.equal(Date.parse(fileChecks[url].changedAt),now+300)
 const project=structuredClone(row)
 attachFileUpdates(project,{fileChecks},now+500)
 assert.equal(project.changes.length,1)
 assert.ok(project.changes[0].fields.includes('addenda'))
 assert.match(estimateModel(project,'',now+500).lines[0],/PDF metadata/)
 assert.equal(reviewReason(project,now+500),'Compare the replacement PDF')
})
test('only public allowlisted PDF links on active files, no third-party or private addresses',async()=>{
 const urls=[url+'?signature=private',url.replace('.gov','.gov.example.org'),url.replace('files','%2e%2e'),url.replace('https','http'),url.replace('files','files/%2F'),url.replace('.pdf','.html')]
 let calls=0
 await fileWatch({rows:[...urls.map(addenda=>({bids:[{...row.bids[0],addenda}]})),{...row,partner:true},{bids:[{...row.bids[0],kind:'award'}]}],request:async()=>{calls++},now})
 assert.equal(calls,0)
})
test('malformed metadata never establishes a new PDF version',async()=>{
 const checks=await fileWatch({rows:[row],now,request:async()=>new Response('Not a PDF',{status:200,headers:{'content-type':'text/html','content-length':'9','etag':'"wrong"'}})})
 assert.equal(checks[url].failed,true)
 assert.ok(!checks[url].at)
})
