// Supplemental checks for a single public solicitation per catalog project.
// These are change signals, never trade pricing deadlines. No document bytes,
// page bodies, contact names or third-party download tokens are persisted.
import {createHash} from 'node:crypto'
import {planRegister} from './revision-check.mjs'

import {caltransTarget,legacyDistrict,parseCaltrans} from './caltrans-watch.mjs'
import {countyPage,countyFromIndex,countyIndex,portTarget,portNotice,worksPage} from './issuer-watch.mjs'
import {localDate} from './monitor.mjs'
const center='https://www.contracosta.ca.gov/10697/District-3-Youth-Center'
const rfq='https://www.cccplanroom.com/projects/2290/details/rfq-fs90-district-3-youth-center-project'
const day=86400000
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
export function watchIdentity(r){
 return digest([r.id,r.name,r.city,r.ref,r.source,r.address,(r.bids||[]).map(b=>[b.ref,b.source,b.detail,b.addenda])])
}
const civic=new Set(['www.cityoforinda.gov','www.cityofconcord.org','www.danville.ca.gov',
 'www.dublin.ca.gov','www.elcerrito.gov','www.moraga.ca.us','www.sanleandro.org','www.pleasanthillca.gov',
 'www.ci.richmond.ca.us','www.contracosta.ca.gov'])
const rfps=new Set(['www.cityofmartinez.org','www.livermoreca.gov','www.brentwoodca.gov','www.walnutcreekca.gov'])
const rooms=new Set(['www.cccplanroom.com','www.bpxplanroom.com','www.dublinplanroom.com',
 'www.emeryvilleplanroom.com','bpxpress.qiplans.com'])
function target(url,row){
 const specialty=row&&(caltransTarget(url,row)||legacyDistrict(url,row)||portTarget(url))
 if(specialty)return specialty
 // Require the entire canonical URL including every permitted query key.
 if(typeof url!=='string'||url.length>460||!/^https:\/\/[a-z0-9.-]+\/[a-zA-Z0-9._/?=-]+$/.test(url))return
 let u
 try{u=new URL(url)}catch{return}
 if(u.href!==url||url.includes('..'))return
 const {hostname}=u,path=u.pathname+u.search
 const notice={kind:'notice',url}
 if(civic.has(hostname)&&/^\/bids\.aspx\?bidid=[1-9]\d{0,8}$/i.test(path))return {...notice,site:'civic'}
 if(hostname==='berkeleyca.gov'&&/^\/doing-business\/working-city\/bid-proposal-opportunities\/[\w-]+\/?$/.test(path))return {...notice,site:'berkeley'}
 if(hostname==='www.alamedaca.gov'&&/^\/BUSINESS\/Bid-on-City-Contracts\/[\w-]+\/?$/i.test(path))return {...notice,site:'alameda'}
 if(hostname==='gsa.acgov.org'&&/^\/do-business-with-us\/contracting-opportunities\/current-bid\/?\?bidid=[1-9]\d{0,8}$/i.test(path))return {...notice,site:'county'}
 if(rfps.has(hostname)&&/^\/Home\/Components\/RFP\/RFP\/[1-9]\d{0,6}\/\d{1,6}\/?$/i.test(path))return {...notice,site:'rfp'}
 if(hostname==='www.contracosta.ca.gov'&&/^\/\d{4,6}\/[\w-]{3,100}$/.test(path))return {...notice,site:'works'}
 if(rooms.has(hostname)){
  const match=path.match(/^\/projects\/([1-9]\d{0,7})\/(details|addenda)\/[\w-]+\/?$/)
  if(match)return {...notice,kind:match[2]==='details'?'notice':'register',site:'plan',number:match[1]}
 }
}
export function watchStatus(row,now){
 const b=row.bids.find(x=>Date.parse(x.due)>now)
 const matched=candidate(row,now)
 if(matched)return 'waiting'
 if(!b?.source?.startsWith('https://ccop.dot.ca.gov'))return ''
 if(!caltransTarget('https://ccop.dot.ca.gov/allProjects',row))return 'contract missing or ambiguous'
 if(!/^https:\/\/ccop\.dot\.ca\.gov(?:\/?|\/(?:onestopshop\/(?:4|13)|allProjects)\/?)$/.test(b.source))return 'alternative index'
 if(!caltransTarget(b.source,row))return 'contract match'
 return 'ambiguous notice'
}
function candidate(row,now,last){
 if(!Number.isSafeInteger(row.id)||row.id<0||row.signal||row.partner||row.boards?.some(b=>b.partner||b.revisionCheck&&!b.url)||
   /^(?:closed|complete[d]?|awarded|cancelled|canceled|results|rejected|withdrawn)$/i.test(row.stage))return
 const bids=row.bids||[]
 const open=bids.filter(b=>{
  if(!['open','restricted','notice','qualification'].includes(b.kind))return false
  const due=Date.parse(b.originalDue||b.due)
  // Give a just-expired notice a short grace period for late extensions.
  const extended=last?.identity===watchIdentity(row)&&last?.baselineDue===(b.originalDue||b.due)&&Date.parse(last.noticeDeadline)>now-3*day
  return Number.isFinite(due)?due>=now-3*day||extended:!(Date.parse(b.checked||row.review||row.date)<now-90*day)
 })
 if(bids.length&&!open.length||!bids.length&&Date.parse(row.review||row.date)<now-90*day)return
 const options=open.flatMap(b=>[b.source,b.detail,b.addenda]).map(url=>target(url,row)).filter(Boolean)
 if(!options.length&&bids.length<=1)options.push(target(row.source,row))
 let first=options.find(t=>t&&(t.site!=='works'||open.length))
 if(!first)return
 // The capital dashboard has no bid time. Monitor only the county's
 // separate RFQ for this facility. It is not an open trade package.
 if(first.url===center&&open.every(b=>!b.due&&!b.originalDue))first={...target(rfq),priorRound:true}
 if(row.boards?.some(b=>!b.stale&&b.revisionCheck&&
   (b.url===first.url||b.revisionCheck.url===first.url||b.revisionCheck.kind==='register'&&b.revisionCheck.status==='checked')))return
 const refs=[...new Set([row.ref,...open.map(b=>b.ref)].flatMap(v=>String(v||'').toUpperCase().match(/\b[0-9]{4,9}\b/g)||[]))]
 // Never mix multiple procurement rounds or ambiguous cross-project pages.
 if(new Set(open.map(b=>b.source)).size>1)return
 return {...first,refs,due:open[0]?.originalDue||open[0]?.due,id:row.id,identity:watchIdentity(row),priority:open.some(b=>b.kind!=='notice')?0:1}
}

const plain=s=>s.replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim()
const rev=/\b(addendum|addenda|amendment|bulletin)\s*(?:(?:no\.?|number|#)\s*)?(\d{1,3})(?!\d)/i
function label(text){
 const match=text.replace(/[_-]+/g,' ').match(rev)
 if(match)return (/^amend/i.test(match[1])?'Amendment':/^bulletin/i.test(match[1])?'Bulletin':'Addendum')+' '+Number(match[2])
}
function documentLink(path,source){
 let u
 try{u=new URL(path.replace(/&amp;/gi,'&'),source.url)}catch{return}
 if(u.origin!==new URL(source.url).origin||u.username||u.password||u.href.length>500||u.hash||u.search&&!/^\?bidid=\d*$/i.test(u.search))return
 const p=u.pathname
 if(/%(?!20|28|29|2c)|\/\//i.test(p))return
 if(source.site==='rfp'&&/^\/Home\/ShowDocument\/?\d+\/?$/i.test(p))return u.href
 if(/^\/(?:sites\/default\/files|files|wp-content\/uploads|DocumentCenter\/View|DocumentCenter\/Home\/ViewFile)\//i.test(p)&&
   (/\.(?:pdf|docx?|xlsx?|zip)$/i.test(p)||/^\/DocumentCenter\/(?:View|Home\/ViewFile)\/\d+(?:\/[\w-]+)?$/i.test(p)))return u.href
}
// Capture only the text immediately following an explicit closing field.
// A pre-bid walk, download timestamp or publication date cannot set this value.
const dateField=/(?<!\bpre[- ]?)(?<!\bquestions? )(?<!\bRFI )(?<!\bpre[- ]bid )\b(?:Clos(?:ing|e) Date(?:\s*\/\s*Time)?|(?:Proposal |Submission |Bid )?Due Date(?:\s*\/\s*Time)?|Bid Date|Bids? Due|Submission Deadline|Bid Deadline)\s*:?\s*(?:[a-z]{3,9},\s*)?((?:[a-z]{3,9}\.?\s+\d{1,2},?\s+20\d\d|\d{1,2}\/\d{1,2}\/(?:20)?\d\d|20\d\d-\d\d-\d\d)\b(?:\s*(?:at|by|[-–,])?\s*\d{1,2}(?::\d\d)?\s*[ap]\.?m\.?(?:\s+P[DS]?T\b)?)?)/gi
function parse(html,t,now){
 const body=html.replace(/<!--[\s\S]*?-->|<(script|style|del|strike|s)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
 const text=plain(body)
 if(/<title[^>]*>\s*(?:access denied|sign in|log in|please wait|error|not found|just a moment)|<input\b[^>]*type=["']password["']/i.test(body))throw Error()
 if(t.priorRound){
  const title=plain(body.match(/<h1 class="project-name">([\s\S]*?)<\/h1>/i)?.[1]||'')
  const state=plain(body.match(/class="item status">[\s\S]*?<h3>([^<]+)<\/h3>/i)?.[1]||'')
  if(title!=='RFQ - FS90 & District 3 Youth Center Project'||state!=='Bidding Closed')throw Error('identity')
 }
 if(t.site==='port')return portNotice(body,t)
 if(t.site==='caltrans')return parseCaltrans(body,t,now)
 if(t.site==='county')return countyPage(body,t)
 if(t.site==='calendar')return countyFromIndex(body,{...t,url:t.original})
 if(t.site==='works'){
  const published=worksPage(body,t)
  if(published)return published
 }
 if(t.kind==='register')return {...planRegister(body,t.url,now),dateHints:[]}
 const canonical=body.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1]
 if(t.site!=='works'&&canonical&&canonical.toLowerCase()!==t.url.toLowerCase())throw Error('canonical')
 const self=body.match(/<meta\b[^>]*property=["']og:url["'][^>]*content=["']([^"']+)["']/i)?.[1]
 if(t.site==='civic'&&self&&self.toLowerCase()!==t.url.toLowerCase())throw Error()
 const links=new Map(),labels=new Set()
 const dates=[...new Set([...text.matchAll(dateField)].map(m=>m[1]))]
 const valid=t.site==='rfp'?/Close Date/i.test(text):
  t.site==='works'?/Bid Due Date/i.test(text):
  t.site==='civic'?/BidDetail|Closing Date\/Time/i.test(body):
  t.site==='county'?/Due Date|Solicitation Number|Bid Number/i.test(text):
  t.site==='plan'?/class=["'][^"']*project-name|Bid Date/i.test(body):
  /<h1\b/i.test(body)&&/bid|proposal|solicitation|rfq/i.test(text)
 if(!valid)throw Error('shape')
 let next
 for(const a of body.matchAll(/<a\b[^>]*\shref\s*=\s*["']([^"'<>]{1,600})["'][^>]*>([\s\S]*?)<\/a>/gi)){
  if(t.site==='plan'){
   const expected=t.url.replace('/details/','/addenda/')
   if(a[1]===expected||a[1]===new URL(expected).pathname)next=target(expected)
  }
  const url=documentLink(a[1],t)
  if(!url)continue
  const title=plain(a[2]).replace(/[_-]+/g,' '),name=decodeURIComponent(new URL(url).pathname.split('/').at(-1)).replace(/[_-]+/g,' ')
  const description=/\b(?:per|see|before|issued with|including|prior to)\b/i.test(title)?'':title
  const item=label(name)||label(description)||(/\b(?:addend(?:um|a)|amendment)\b/i.test(description+' '+name)?'Addendum document':'')
  if(item){links.set(url,item);labels.add(item)}
 }
 // Empty or malformed fields are never proof of an absent revision.
 if(!dates.length&&!labels.size)throw Error('date')
 const noticeDeadline=dates.length===1?localDate(dates[0]).deadline:undefined
 return {labels:[...labels],documents:[...links].map(([url,label])=>({url,label})),dateHints:dates,next,noticeDeadline}
}
async function read(t,request,signal,now){
 const res=await request(t.url,{method:'GET',redirect:'error',credentials:'omit',headers:{Accept:'text/html,application/xhtml+xml','User-Agent':'Terrivant/1.0 (+https://terrivant.com/signals)'},signal})
 if(res.status!==200)throw Error('HTTP '+res.status)
 if(res.redirected||res.url&&res.url!==t.url||!/^text\/html(?:;|$)/i.test(res.headers.get('content-type')||'')||
  Number(res.headers.get('content-length'))>1250000)throw Error()
 let size=0
 const chunks=[]
 for await(const c of res.body){
  size+=c.length
  if(size>1250000)throw Error()
  chunks.push(c)
 }
 return parse(Buffer.concat(chunks).toString('utf8'),t,now)
}
function proof(first,second){
 const evidence=[first,second].filter(Boolean)
 const labels=[...new Set(evidence.flatMap(e=>e.labels))].sort()
 const docs=new Map(evidence.flatMap(e=>e.documents).map(d=>[d.url,d]))
 const documents=[...docs.keys()].sort().map(k=>docs.get(k))
 const dateHints=[...new Set(evidence.flatMap(e=>e.dateHints))].sort()
 const signature=digest([labels,documents,dateHints,second?.signature||first.signature])
 return {signature,labels:labels.slice(0,30),documents:documents.slice(0,30),dateHints:dateHints.slice(0,4)}
}
export async function catalogWatch({rows,previous={},request=fetch,now=Date.now(),signal}){
 const at=new Date(now).toISOString(),output={},byURL=new Map()
 for(const r of rows){
  const t=candidate(r,now,previous[r.id])
  if(!t)continue
  const key=t.url+'|'+(t.site==='caltrans'?t.number:t.pdf||'')
  if(byURL.has(key)){byURL.set(key,null);continue}
  byURL.set(key,t)
 }
 const queue=[]
 for(const t of byURL.values()){
  if(!t)continue
  const old=previous[t.id]
  if(old?.identity===t.identity&&old.url===t.url){
   output[t.id]=old
   t.last=Date.parse(old.attemptedAt||old.at)||0
   if(old.status!=='failed'&&!old.backup&&t.last<=now&&now-t.last<25*60000)continue
  }
  queue.push(t)
 }
 queue.sort((a,b)=>(a.last||0)-(b.last||0)||a.priority-b.priority||a.id-b.id)
 const limit=AbortSignal.timeout(16000)
 const stop=signal?AbortSignal.any([signal,limit]):limit
 let remaining=12
 const busy=new Set()
 async function worker(){
  while(remaining>0&&!stop.aborted){
   const i=queue.findIndex(t=>!busy.has(new URL(t.url).hostname))
   if(i<0)return
   const [t]=queue.splice(i,1)
   const host=new URL(t.url).hostname
   busy.add(host)
   remaining--
   const old=output[t.id]
   const seed=old||{identity:t.identity,at:'',kind:t.kind,url:t.url,signature:'',labels:[],documents:[],dateHints:[]}
   const get=x=>read(x,request,AbortSignal.any([stop,AbortSignal.timeout(x.site==='county'||x.site==='works'?8500:5500)]),now)
   try{
    let first
    try{first=await get(t)}catch(err){
     if(remaining<=0||stop.aborted||/^HTTP (?:401|403|429)/.test(err.message)||old?.kind==='register')throw err
     if(t.site==='caltrans'){
      remaining--
      const alt=!t.url.endsWith('allProjects')?'https://ccop.dot.ca.gov/allProjects':t.number.startsWith('04')?'https://ccop.dot.ca.gov/onestopshop/4':'https://ccop.dot.ca.gov/onestopshop/13'
      first={...await get({...t,url:alt}),listURL:alt}
     }else if(t.site==='county'){
      remaining--
      first=await get({...t,site:'calendar',url:countyIndex,original:t.url})
      first.reason=/^(?:identity|date|shape|canonical)$/.test(err.message)?err.message:'unavailable'
     }else throw err
    }
    let second
    if(first.next&&remaining>0&&!stop.aborted){
     remaining--
     try{second=await get(first.next)}catch{}
    }
    if(first.next&&!second||!first.dateHints.length&&old?.dateHints?.length||old?.noticeDeadline&&!first.noticeDeadline&&t.due){
     output[t.id]={...seed,attemptedAt:at,status:'failed'}
    }else{
     const kind=second?.kind||first.kind||t.kind
     const result={identity:t.identity,kind,url:t.url,at,attemptedAt:at,status:'checked',...proof(first,second)}
     // Only carry an extension if this exact notice previously agreed with
     // the reviewed agency timestamp. A mismatch on first sight is held.
     if(t.priorRound){
      if(!first.noticeDeadline||Date.parse(first.noticeDeadline)>=now||!second)throw Error('date')
      result.priorRound=true
     }else if(first.noticeDeadline){
      result.noticeDeadline=first.noticeDeadline
      const exact=['port','county','caltrans','works','plan','civic','berkeley','alameda'].includes(t.site)&&!first.backup
      const matches=Date.parse(first.noticeDeadline)===Date.parse(t.due)
      if(exact&&t.due&&(matches||old?.baselineDue===t.due))result.baselineDue=t.due
      if(t.due&&!matches&&!result.baselineDue)result.conflict=true
     }else if(first.conflict)result.conflict=true
     if(first.forecast)result.forecast=true
     if(first.listURL)result.listURL=first.listURL
     if(first.backup){result.backup=true;result.reason=first.reason;result.listURL=countyIndex}
     output[t.id]=result
    }
   }catch(error){
    const type=/^(?:HTTP \d{3}|shape|identity|canonical|date)$/.test(error.message)?error.message:
     error.name==='TimeoutError'?'timeout':'response'
    output[t.id]={...seed,attemptedAt:at,status:'failed',failure:type}
   }finally{busy.delete(host)}
  }
 }
 await Promise.all([worker(),worker(),worker()])
 return output
}
