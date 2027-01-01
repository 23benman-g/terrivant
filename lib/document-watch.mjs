// A publisher can replace a public PDF without changing its link. Compare
// file validators, not PDF contents. No redirects, signed links or form data.
import {createHash} from 'node:crypto'
import {current} from '../public/rank.js'
const hosts=new Set(['berkeleyca.gov','www.alamedaca.gov','www.contracosta.ca.gov','www.sanleandro.org',
 'www.dublin.ca.gov','www.moraga.ca.us','www.cityofconcord.org','www.elcerrito.gov','www.danville.ca.gov',
 'www.cityoforinda.gov','www.cityofpleasantonca.gov','www.pleasanthillca.gov','www.oaklandca.gov',
 'www.ci.richmond.ca.us','construction-bids.ebmud.com','www.bart.gov','www.portofoakland.com',
 'www.overaa.com','gsa.acgov.org','capitalstrategies.berkeley.edu','www.wccusd.net'])
function documentUrl(link){
 if(typeof link!=='string'||link.length>600)return
 const url=link.replace(/#page=\d+$/i,'')
 if(!/^https:\/\/[a-z0-9.-]+\/[\w./()%-]+\.pdf$/i.test(url)||/%(?!20|28|29|2c|2d)/i.test(url)||url.includes('..'))return
 try{
  const u=new URL(url)
  if(u.href===url&&hosts.has(u.hostname)&&/^\/(?:sites\/default\/files|files|wp-content\/uploads|projects\/spec\d+|documentcenter\/view|documents|uploads|assets)\//i.test(u.pathname))return url
 }catch{}
}
function documents(r,now){
 const urls=new Map()
 const add=(link,addendum=true)=>{
  const url=documentUrl(link)
  if(url)urls.set(url,urls.get(url)||addendum||/addend|amend/i.test(url))
 }
 if(r.partner||r.boards?.some(m=>m.partner))return urls
 for(const b of r.bids||[]){
  if(!['open','restricted','qualification','notice'].includes(b.kind)||!(Date.parse(b.due)>now||!b.due&&current(b.checked,now,90)))continue
  add(b.addenda)
  for(const d of b.documents||[])if(/addend|amend/i.test(d.title||d.label||d.url))add(d.url)
  add(b.source,false)
  add(b.detail,false)
 }
 for(const b of r.boards||[])if(!b.stale&&!b.disputed&&!b.disposition){
  for(const d of b.revisionCheck?.documents||[])add(d.url)
 }
 for(const d of r.catalogCheck?.documents||[])add(d.url)
 return urls
}
async function metadata(url,request,signal,now){
 const res=await request(url,{method:'GET',redirect:'error',signal,headers:{Range:'bytes=0-7',Accept:'application/pdf','Accept-Encoding':'identity'}})
 try{
  if(![200,206].includes(res.status)||!/^application\/pdf\b/i.test(res.headers.get('content-type')||''))return
  const size=Number(res.status===206?res.headers.get('content-range')?.match(/^bytes 0-7\/(\d+)$/i)?.[1]:res.headers.get('content-length'))
  if(!(size>8&&Number.isSafeInteger(size)))return
  const m=Date.parse(res.headers.get('last-modified'))
  const modified=Number.isFinite(m)&&m<now+60000?m:0
  const tag=res.headers.get('etag')||''
  const validator=/^"[^"]{1,160}"$/.test(tag)?createHash('sha256').update(tag).digest('hex').slice(0,24):''
  if(!modified&&!validator)return
  return {size,modified,validator}
 }finally{try{await res.body?.cancel()}catch{}}
}
export async function fileWatch({rows,previous={},now=Date.now(),request=fetch,signal=AbortSignal.timeout(12000)}){
 const links=new Map(),output={},at=new Date(now).toISOString()
 for(const row of rows)for(const [url,addendum] of documents(row,now))links.set(url,links.get(url)||addendum)
 const queue=Array.from(links.keys())
 for(const url of queue)if(previous[url])output[url]=previous[url]
 const age=u=>Date.parse(previous[u]?.attemptedAt)||0
 queue.sort((a,b)=>age(a)-age(b)||Number(links.get(b))-Number(links.get(a)))
 const blocked=new Set(),busy=new Set()
 let remaining=10
 async function worker(){
  while(!signal.aborted&&remaining>0){
   const i=queue.findIndex(u=>!blocked.has(new URL(u).host)&&!busy.has(new URL(u).host))
   if(i<0)return
   const [url]=queue.splice(i,1),host=new URL(url).host,prior=previous[url]||{}
   busy.add(host)
   remaining--
   try{
    const next=await metadata(url,request,AbortSignal.any([signal,AbortSignal.timeout(3500)]),now)
    if(!next)throw Error()
    const moved=prior.size&&(prior.size!==next.size||
     prior.modified&&next.modified&&prior.modified!==next.modified||
     prior.validator&&next.validator&&prior.validator!==next.validator)
    output[url]={...next,attemptedAt:at,at,changedAt:moved?at:prior.changedAt}
   }catch{
    output[url]={...prior,attemptedAt:at,failed:true}
    blocked.add(host)
   }finally{busy.delete(host)}
  }
 }
 await Promise.all([worker(),worker()])
 return output
}
export function attachFileUpdates(row,watch,now){
 if(!watch.fileChecks)return
 const added=[],verified=[]
 for(const [url,isAddendum] of documents(row,now)){
  const proof=watch.fileChecks[url]
  if(!proof)continue
  if(!proof.failed&&current(proof.at,now,1))verified.push(proof.at)
  else row.fileIncomplete=true
  if(!current(proof.changedAt,now,30))continue
  added.push({project:row.id,at:proof.changedAt,local:true,type:'changed',url,fields:isAddendum?['pdfUpdate','addenda']:['pdfUpdate','documents'],before:{},after:{}})
 }
 if(verified.length)row.fileChecked=verified.sort()[0]
 if(added.length)row.changes=[...added,...row.changes].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
}
