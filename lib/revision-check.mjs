// Watch public document indexes, not PDF contents. A register is an explicit
// file list. A notice or an exchange preview may omit later, gated changes.
// Only follow source-specific URLs returned by the scheduled board parsers.
import {createHash} from 'node:crypto'
import {matchesMunicipalRfp} from './municipal-rfps.mjs'

const civicSites={
 civorinda:'www.cityoforinda.gov',civconcord:'www.cityofconcord.org',civdanville:'www.danville.ca.gov',
 civdublin:'www.dublin.ca.gov',civelcerrito:'www.elcerrito.gov',civmoraga:'www.moraga.ca.us'
}
const room=/^https:\/\/www\.(?:ccc|bpx|emeryville|dublin|davis|fairfield)planroom\.com\/projects\/\d{1,9}\/details\/[a-z0-9-]{1,240}$/
const when=ms=>new Date(ms).toISOString()
const plain=html=>(html||'').replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim()
const clean=html=>html.replace(/<!--[^]*?-->|<(script|style|del|s|strike)\b[^>]*>[^]*?<\/\1>/ig,' ')
const key=s=>plain(s).replace(/&(?:#\d+|[a-z]+);/gi,'').toLowerCase().replace(/[^a-z0-9]/g,'')
const need=x=>{if(!x)throw Error('Unconfirmed document list')}
const token=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex').slice(0,24)
function result(url,kind,now,labels=[],documents=[],evidence=[]){
 const ids=[...new Set(labels)].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
 const docs=[...new Map(documents.map(d=>[d.url,d])).values()].sort((a,b)=>a.url.localeCompare(b.url))
 const signature=token([ids,docs,[...new Set(evidence)].sort()])
 return {url,kind,status:kind==='register'?'checked':'partial',at:when(now),signature,
  labels:ids.slice(-40),documents:docs.slice(-40)}
}
// Keep the last evidence across timeouts, without refreshing the last success.
function failed(row,last,now,url,kind){
 const saved=last?.url===row.url&&last.source===row.source&&last.revisionCheck
 row.revisionCheck={url,kind,labels:[],documents:[],...saved,status:'failed',failedAt:when(now)}
 delete row.revisionCheck.proposalDeadline
 delete row.revisionCheck.kennedySchedule
 if(saved?.conflict)row.disputed=true
}
function number(label){
 const s=label.replace(/[_–-]/g,' ')
 const m=s.match(/\b(addendum|addenda|amendment)\s*(?:(?:no\.?|number|#)\s*)?([0-9]{1,3}[a-z]?|[a-z])\b/i)
 return m&&(m[1].toLowerCase()==='amendment'?'Amendment ':'Addendum ')+m[2].toUpperCase()
}
function anchors(body,url){
 const out=[]
 for(const m of body.matchAll(/<a\b[^>]*?\shref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/ig)){
  try{
   const u=new URL((m[1]||m[2]||m[3]).replace(/&amp;/gi,'&'),url)
   if(u.origin!==new URL(url).origin||u.username||u.password||u.search||u.hash||u.href.length>600)continue
   const path=decodeURIComponent(u.pathname)
   if(/[\\\x00-\x1f]/.test(path)||/\/\.\.?(?:\/|$)/.test(path))continue
   out.push({url:u.href,path,title:plain(m[4])})
  }catch{/* Skip an invalid attachment, never fetch it. */}
 }
 return out
}
function files(body,url,kind,now,allowed){
 const docs=[],evidence=[]
 for(const file of anchors(body,url)){
  if(!allowed.test(file.path))continue
  // Ignore ordinary bid documents that happen to mention an amendment.
  const basename=file.path.split('/').pop()
  const label=number(basename)||(!/\b(?:per|see|before|issued with)\b/i.test(file.title)&&number(file.title))
  if(!label)continue
  docs.push({label,url:file.url})
  evidence.push(file.title)
 }
 return result(url,kind,now,docs.map(d=>d.label),docs,evidence)
}
const datePT=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
function compare(check,row,due){
 if(!due)return check
 check.noticeDeadline=due
 check.dateHints=[datePT.format(Date.parse(due))+' PT']
 check.signature=token([check.signature,check.dateHints])
 if(row.deadline&&Date.parse(row.deadline)!==Date.parse(due)||row.listedDate&&row.listedDate!==due.slice(0,10))check.conflict=true
 return check
}
// Validate the entire reviewed schedule separately from the bid clock.
// A shifted walk or RFI date can leave the bid time unchanged. Only a
// boolean goes into the check, never names, addresses or raw notice text.
function kennedySchedule(body){
 const current=body.split(/\bExhibits\s*:/i)[0]
  .replace(/&(?:rsquo|apos|#8217|#39);|['’]/gi,'').replace(/\s*-\s*/g,'-')
 if((current.match(/\bJob Walk\b/gi)||[]).length!==2||
    (current.match(/\bAddendum\b/gi)||[]).length!==1||
    /\b(?:addendum|amendment)\s*(?:(?:no\.?|number|#)\s*)?\d/i.test(body)||
    /\b(?:amendment|addenda|revised|revision|superseded|extended|correction|disregard|updated schedule)\b/i.test(current))return false
 const block=current.match(/\b12\/21\/2026-Invitation to Bidders and supporting documents issued\. (.{80,1200}?) 02\/01\/2027-Before 2:00 PM PST-Bids Due to Overaa\b/i)?.[1]
 if(!block)return false
 const parts=block.split(/ (?=\d{1,2}\/\d{1,2}\/20\d\d\b)/)
 return parts.length===5&&
  /^01\/12\/2027 at 11:00\s*AM-Non-Mandatory Job Walk #1$/i.test(parts[0])&&
  /^01\/14\/2027 at 11:00\s*AM-Non-Mandatory Job Walk #2$/i.test(parts[1])&&
  /^01\/14\/2027 at 5:00\s*PM-all RFIs must be sent by email to: [a-z.]+@overaa\.com & [a-z.]+@overaa\.com$/i.test(parts[2])&&
  /^1\/18\/2027-MEP Sub Prequalifications Due visit https:\/\/www\.wccusd\.net\/[a-z/-]+$/i.test(parts[3])&&
  /^1\/28\/2027-Addendum Issued with RFI Responses$/i.test(parts[4])
}
// A prime schedule is not a subcontractor time. For this specific invitation
// also require a single explicit trade instruction that agrees with both
// public clocks. No historical exhibits or proposed amendments count.
function kennedy(check,row,content,now,localDate){
 if(row.url!=='https://www.overaa.com/subcontractor-bids/kennedy-high-school-phase-2-1-final-gmp/'||
    row.city!=='Richmond'||!row.deadline||!check.noticeDeadline||check.conflict||
    !/requesting price proposals from all trades\b/i.test(content))return check
 const body=content.replace(/&(?:[nm]dash|#821[12]);|[–—]/gi,'-')
 const lines=[...body.matchAll(/\b(\d{1,2}\/\d{1,2}\/20\d\d)\s*-\s*Before\s+(\d{1,2}:\d\d\s*[ap]m)\s+(P[DS]T)\s*-\s*Bids Due to Overaa\s*\(\s*electronic via building\s*connected\s*\)/ig)]
 if(lines.length!==1||(body.match(/\bBids Due to Overaa\b/ig)||[]).length!==1||
    /\b(?:cancelled|canceled|withdrawn|postponed|rescheduled|bid closed|bids closed|bid date extended)\b/i.test(body))return check
 const [,date,time,zone]=lines[0]
 const due=localDate(date+' '+time).deadline
 if(!due||!due.endsWith(zone.toUpperCase()==='PST'?'-08:00':'-07:00'))return check
 if(Date.parse(due)!==Date.parse(check.noticeDeadline)){
  check.conflict=true
  check.dateHints.push('Proposal instruction '+datePT.format(Date.parse(due))+' PT')
  check.signature=token([check.signature,check.dateHints])
 }else if(Date.parse(due)>now&&!row.disputed&&!row.stale&&!row.disposition){
  check.proposalDeadline=due
  if(!check.labels.length&&!check.documents.length&&kennedySchedule(body))check.kennedySchedule=true
 }
 return check
}
function canonical(html,url){
 const href=html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1]
 need(href===url)
}
function parseNotice(row,type,html,now,localDate){
 const {url}=row
 const body=clean(html)
 if(type==='berk'){
  canonical(body,url)
  const table=(body.match(/<table\b[^>]*>[\s\S]*?<\/table>/ig)||[]).find(s=>
   row.ref&&plain(s.match(/<td\b[^>]*class="co-spec-number"[^>]*>([\s\S]*?)<\/td>/i)?.[1])===row.ref)
  need(table&&/\bDocuments\b/i.test(plain(table)))
  const panel=body.match(/<span class="due-date">\s*<time\b[^>]*>([^<]*)<\/time>/i)
  // Berkeley's detail datetime attribute can encode local time as Z.
  // Compare only the displayed Pacific wall clock with the board.
  const due=localDate(plain(panel?.[1])).deadline
  return compare(files(table,url,'register',now,/^\/sites\/default\/files\/.+\.(?:pdf|docx?|xlsx?|zip)$/i),row,due)
 }
 if(type==='alameda'){
  canonical(body,url)
  const header=plain(body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1])
  const panel=body.match(/<h2\b[^>]*>\s*Proposal Due Date\s*<\/h2>([\s\S]{1,900}?)<\/div>/i)
  need(/^Request for Proposals?\b/i.test(header)&&panel)
  const due=localDate(plain(panel[1])).deadline
  return compare(files(body,url,'notice',now,/^\/files\/content\/public\/.+\.(?:pdf|docx?|xlsx?|zip)$/i),row,due)
 }
 if(type==='civic'){
  const self=body.match(/<meta\b[^>]*property="og:url"\s+content="([^"]+)"/i)?.[1]
  const title=body.match(/<span class="BidDetailSpec">([\s\S]*?)<\/span>/i)?.[1]
  need(self?.toLowerCase()===url.toLowerCase()&&key(title)===key(row.title))
  const links=body.match(/<div class="relatedDocuments">([\s\S]*?)<\/div>/i)?.[1]
  const page=plain(body)
  const due=page.match(/\bClosing Date\/Time:\s*(\d{1,2}\/\d{1,2}\/20\d\d\s+\d{1,2}:\d\d\s*[ap]m)\b/i)
  const check=compare(files(links||'',url,links?'register':'notice',now,/^\/DocumentCenter\/View\/\d+(?:\/[^/]+)?$/i),row,localDate(due?.[1]||'').deadline)
  if(/\bStatus:\s*(closed|awarded|cancell?ed|withdrawn|postponed|on hold)\b/i.test(page)||
    (page.match(/\bClosing Date\/Time:/gi)||[]).length>1)check.conflict=true
  if(links&&(body.match(/class="relatedDocuments"/gi)||[]).length===1&&
    matchesMunicipalRfp(row,check,page,links,anchors(links,url)))check.municipalRfp=true
  return check
 }
 if(type==='overaa'){
  const content=plain(body)
  const panel=content.match(/Bid Details for (.{1,340}?) Project \1 Owner .{1,240}? Bid Time (.{1,90}?) Description /i)
  need(panel&&key(panel[1])===key(row.title)&&localDate(panel[2]).deadline)
  // Scheduled RFI answers and historical RFQ references in the narrative
  // are not issued addenda. BuildingConnected documents require sign-in.
  const check=compare(files(body,url,'notice',now,/^\/wp-content\/uploads\/.+\.(?:pdf|docx?|xlsx?|zip)$/i),row,localDate(panel[2]).deadline)
  return kennedy(check,row,content,now,localDate)
 }
 throw Error('Unsupported notice')
}
export function planRegister(html,url,now){
 const body=clean(html)
 const {pathname}=new URL(url)
 need(body.includes('page-project-addenda')&&anchors(body,url).some(a=>a.path===pathname))
 const labels=[],evidence=[]
 for(const match of body.matchAll(/<section\b[^>]*>([\s\S]*?)<\/section>/gi)){
  const section=match[1]
  const heading=plain(section.match(/<button\b[^>]*\bsection__heading\b[^>]*>([\s\S]*?)<\/button>/i)?.[1])
  const label=number(heading)
  const ids=[...section.matchAll(/<tr\s+class="file-(\d+)"/gi)].map(m=>m[1])
  if(label&&ids.length){
   labels.push(label)
   evidence.push([heading,ids.sort().join(',')].join('|'))
  }
 }
 need(labels.length)
 // Link to the public register, not guest download or sign-in handlers.
 return result(url,'register',now,labels,[{label:'Addenda register',url}],evidence)
}
function sourceType(row){
 const id=row.id.split('-')[0],url=row.url
 if(id==='berk'&&/^https:\/\/berkeleyca\.gov\/doing-business\/working-city\/bid-proposal-opportunities\/[a-z0-9-]{1,250}$/.test(url))return id
 if(id==='alameda'&&!row.detailOnly&&/^https:\/\/www\.alamedaca\.gov\/BUSINESS\/Bid-on-City-Contracts\/[\w-]{1,220}$/.test(url))return id
 if(id==='overaa'&&/^https:\/\/www\.overaa\.com\/subcontractor-bids\/[a-z0-9-]{1,240}\/$/.test(url))return id
 if(Object.hasOwn(civicSites,id)&&url.startsWith('https://'+civicSites[id]+'/')&&/^\/bids\.aspx\?bidid=\d+$/i.test(url.slice(url.indexOf('/',8))))return 'civic'
 if(/^(?:bd\d+|ccc|dublin|davis|fairfield)$/.test(id)&&room.test(url))return 'plan'
}
async function planCheck(row,now,read,localDate){
 const register=row.url.replace('/details/','/addenda/')
 let tab,deadline
 if(row.documents){
  tab=row.documents.some(d=>d.url===register)
 }else{
  const body=clean(await read(row.url))
  const title=body.match(/<h1 class="project-name">([\s\S]*?)<\/h1>/i)?.[1]
  need(key(title)===key(row.title)&&/class="item status"/i.test(body))
  tab=anchors(body,row.url).some(a=>a.url===register)
  deadline=localDate(plain(body).match(/\bBid Date\s+(\d+\/\d+\/\d+\s+\d+:\d+\s*[ap]m)/i)?.[1]||'').deadline
 }
 if(!tab)return compare(result(row.url,'notice',now),row,deadline)
 // This register is already a scheduled source. A failed poll cannot be
 // retried invisibly or converted to an empty list of amendments.
 need(!register.includes('/projects/2376/addenda/'))
 return compare({...planRegister(await read(register),register,now),url:row.url},row,deadline)
}
// Compare explicit numbered amendments in the public invitation. This
// never asserts that the contractor's private file register was checked.
export function invitationReview(url,description,now){
 const labels=[]
 for(const m of description.matchAll(/\b(?:addend(?:um|a)|amendment)\s*(?:no\.?\s*|#\s*)?(\d{1,3})\b/gi)){
  if(!+m[1]||/^(?:\s*[-/]\s*\d)/.test(description.slice(m.index+m[0].length)))continue
  const kind=/^amendment/i.test(m[0])?'Amendment':'Addendum'
  labels.push(kind+' '+Number(m[1]))
 }
 return result(url,'notice',now,labels)
}
export function reportedCount(url,count,now){
 if(!/^\d{1,3}$/.test(count))return
 const n=Number(count)
 return {...result(url,'notice',now,n?[n===1?'1 addendum listed':n+' addenda listed']:[],[],[n]),count:n}
}
export function exchangeReview(row,last,now){
 const d=row.detail
 if(!d||d.failed||!Number.isFinite(Date.parse(d.at))){
  failed(row,last,now,row.url,'notice')
  return
 }
 // The public preview may only say "Addendum". Never infer a count.
 row.revisionCheck=result(row.url,'notice',Date.parse(d.at),d.addenda?['Addendum listed']:[])
}

export async function checkRevisions(records,prior,now,read,signal,localDate,schedule=operation=>operation()){
 const old=new Map(prior.map(r=>[r.id,r]))
 const groups=new Map()
 for(const row of records){
  if(row.revisionCheck||row.disposition)continue
  const type=sourceType(row)
  if(!type)continue
  const host=new URL(row.url).hostname
  if(!groups.has(host))groups.set(host,[])
  groups.get(host).push({row,type,last:old.get(row.id)})
 }
 // The main board always has priority. Bound follow-ups inside its existing
 // timeout. Check the least recently attempted eligible records first.
 await Promise.all([...groups.values()].map(async batch=>{
  const age=x=>Date.parse(x.last?.revisionCheck?.failedAt||x.last?.revisionCheck?.at)||0
  batch.sort((a,b)=>age(a)-age(b))
  for(const {row,last} of batch.splice(12)){
   failed(row,last,now,row.url,'notice')
   // A row skipped for capacity retains its place at the front next time.
   row.revisionCheck.failedAt=last?.revisionCheck?.failedAt||''
  }
  let stop=false
  await Promise.all(Array.from({length:2},async()=>{
   while(batch.length){
    const {row,type,last}=batch.shift()
    try{
     const load=async url=>{
      need(!stop&&!signal.aborted)
      const get=()=>schedule(()=>{
       need(!stop&&!signal.aborted)
       return read(url,AbortSignal.any([signal,AbortSignal.timeout(6000)]))
      },signal)
      try{return await get()}catch(e){
       if(e.hold||!/^HTTP (?:502|503|504)$/.test(e.message)||signal.aborted||stop)throw e
       await new Promise(resolve=>setTimeout(resolve,450))
       need(!stop&&!signal.aborted)
       return get()
      }
     }
     const check=type==='plan'?await planCheck(row,now,load,localDate):parseNotice(row,type,await load(row.url),now,localDate)
     row.revisionCheck=check
     if(check.conflict)row.disputed=true
    }catch(error){
     if(error.hold||/^HTTP (?:401|403|429)/.test(error.message))stop=true
     failed(row,last,now,row.url,type==='berk'?'register':'notice')
    }
   }
  }))
 }))
}
