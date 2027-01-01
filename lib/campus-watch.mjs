// The campus publishes solicitation and attendance links in the project-name
// cell. A row is a public notice, not an exhaustive register. Do not fetch
// Drive files or treat the agency's due time as a subcontractor quote time.
import {createHash} from 'node:crypto'

const campus='https://capitalstrategies.berkeley.edu'
const allowed=new Set(['current-bids','rfq','prequalifications'].map(p=>campus+'/'+p))
const plain=s=>s.replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/\s+/g,' ').trim()
const datePT=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
function attachment(href){
 // Keep only the canonical file view. Never forward a token or a redirect.
 const drive=href.match(/^https:\/\/drive\.google\.com\/file\/d\/([\w-]{20,80})\/view(?:\?usp=(?:sharing|drive_link))?$/)
 if(drive)return 'https://drive.google.com/file/d/'+drive[1]+'/view'
 const path=href.startsWith(campus+'/')?href.slice(campus.length):href
 if(/^\/sites\/default\/files\/[\w./()%-]+\.(?:pdf|docx?|xlsx?|zip)$/i.test(path)&&
   !/(?:%|\/\/|\.\.)/.test(path.replace(/%20|%28|%29|%2c|%2d/ig,'')))return campus+path
}

const byUrl=(a,b)=>a.url.localeCompare(b.url)
export function campusCheck(cells,ctx,deadline){
 if(!allowed.has(ctx?.url)||!Number.isFinite(ctx.now)||!Array.isArray(cells)||cells.length<3||
   !cells.every(c=>typeof c==='string')||!/^\d[\w -]*$/.test(plain(cells[1]))||
   !plain(cells[2])||cells[3]&&!/^(?:To Be Announced|TBD)?$/i.test(plain(cells[3])))return
 if(cells[0].length>60000||/<(?:del|strike|s|tr|td)\b/i.test(cells.join('')))return
 const body=cells[0].replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/ig,' ')
 const base=new Map(),revisions=new Map(),firstList=body.search(/<ul\b|$/i)
 const type=ctx.url.endsWith('/rfq')?'Campus RFQ':ctx.url.endsWith('/prequalifications')?'Prequalification notice':'Campus bid notice'
 for(const m of body.matchAll(/<a\b[^>]*?\shref\s*=\s*(?:"([^"]{1,560})"|'([^']{1,560})')[^>]*>([\s\S]*?)<\/a>/ig)){
  const url=attachment(m[1]||m[2])
  const name=plain(m[3]).replace(/\s*\(link is external\)$/i,'')
  if(!url||!name)continue
  const rev=name.match(/^(addendum|addenda|amendment)\s*(?:(?:no\.?|number|#)\s*)?(\d{1,3}[a-z]?|[a-z])(?:\s*\.pdf)?$/i)
  if(rev){
   const label=(/^amend/i.test(rev[1])?'Amendment ':'Addendum ')+rev[2].toUpperCase()
   if(revisions.has(url)&&revisions.get(url).label!==label)return
   revisions.set(url,{url,label})
  }else{
   const sheet=name.match(/^(?:(\d{1,2}(?:st|nd|rd|th))\s+)?(?:virtual\s+)?pre[- ]?bid\s+(?:attendance|attenance|sign[- ]?in)\s*(?:sheet|list)?$/i)
   const title=sheet?(sheet[1]?sheet[1]+' ':'')+'Pre-bid attendance sheet':m.index<firstList?type:'Campus attachment'
   if(base.has(url)&&base.get(url).label!==title)return
   base.set(url,{url,label:title})
  }
  if(base.size+revisions.size>40)return
 }
 if(!base.size&&!revisions.size)return
 // A link repeated under two different headings is ambiguous.
 if([...revisions.keys()].some(url=>base.has(url)))return
 const documents=[...revisions.values()].sort(byUrl)
 const labels=[...new Set(documents.map(v=>v.label))].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
 const info={kind:'notice',status:'partial',at:new Date(ctx.now).toISOString(),url:ctx.url,
  labels,documents,attachments:[...base.values()].sort((a,b)=>Number(b.label===type)-Number(a.label===type)||byUrl(a,b))}
 // Ordinary links go to row.documents and are diffed as documents. Only a
 // change in issued amendment links should generate an addendum event.
 if(/^\d{4}-\d{2}-\d{2}T\d\d:\d\d:00-0[78]:00$/.test(deadline)&&Number.isFinite(Date.parse(deadline))){
  const zone=plain(cells[2]).match(/\b(P[DS]T)$/i)?.[1]?.toUpperCase()
  if(zone&&zone!==(deadline.endsWith('-08:00')?'PST':'PDT'))info.conflict=true
  else{
   info.noticeDeadline=deadline
   info.dateHints=[datePT.format(Date.parse(deadline))+' PT']
  }
 }
 info.signature=createHash('sha256').update(JSON.stringify([documents,info.dateHints])).digest('hex').slice(0,24)
 return info
}
