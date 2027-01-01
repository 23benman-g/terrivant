// CCOP is a shared public index, not an addenda register. Match an exact
// contract ID, its official destination and the East Bay county in one row.
// Never request a linked Cal eProcure / Contractor's Corner session.
import {localDate} from './monitor.mjs'

const district='https://ccop.dot.ca.gov/onestopshop/4'
const headquarters='https://ccop.dot.ca.gov/onestopshop/13'
const statewide='https://ccop.dot.ca.gov/allProjects'
const event='https://caleprocure.ca.gov/event/2660/'
const corner='https://cdotprod.service-now.com/cc?id=cc_advertisement_details&ad_id='
const direct=n=>!n.includes('-')?event+n:corner+n+'&active=true'
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'})
const need=v=>{if(!v)throw Error('Unconfirmed Caltrans notice')}
const plain=s=>s.replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/\s+/g,' ').trim()
function refs(s){
 const field=String(s||'').slice(0,8000)
 const services=[...field.matchAll(/(?<![a-z0-9])(?:22|32|56|59)[-– ]?A[- ]?\d{4}(?![a-z0-9])/gi)].map(m=>m[0].toUpperCase().replace(/[-– ]/g,''))
 return services.concat([...field.matchAll(/(?<![a-z0-9])04[-– ]?(A[- ]?\d{4}|\d[A-Z]\d{4})(?![a-z0-9])/gi)]
  .map(m=>m[1].toUpperCase().replace(/[- ]/g,'')).map(x=>(x.startsWith('A')?'04':'04-')+x))
}
// Legacy project records use several district search/result paths.
 // Never request a stored search URL. Resolve to the fixed district list,
 // and still require a unique contract number from the catalog record.
export function legacyDistrict(url,row){
 if(typeof url!=='string'||!/^https:\/\/ccop\.dot\.ca\.gov\//.test(url)||url.length>600)return
 const u=new URL(url)
 if(/redirect|token|signature|session|login|password/i.test(url))return
 if(/^\/onestopshop\/\d+\/?$/i.test(u.pathname)&&!/^\/onestopshop\/0?4\/?$/i.test(u.pathname))return
 return caltransTarget(district,{...row,source:url})
}
export function caltransTarget(url,row={}){
 if(typeof url!=='string'||url.length>180)return
 const list=[district,statewide,headquarters,headquarters+'/',district+'/',statewide+'/','https://ccop.dot.ca.gov/','https://ccop.dot.ca.gov'].includes(url)
 const codes=refs(url)
 if(!list&&(codes.length!==1||url!==direct(codes[0])))return
 const bids=(row.bids||[]).filter(b=>['open','restricted','qualification','notice'].includes(b.kind))
 const references=new Set([url,row.ref,row.name,row.scope,row.source,row.address,
  ...bids.flatMap(b=>[b.ref,b.title,b.note,b.source,b.detail,b.addenda,b.eligibility,
    ...(b.documents||[]).map(d=>d.url)])].flatMap(refs))
 if(references.size!==1)return
 const [number]=references
 const office=!number.startsWith('04')
 if((url===headquarters||url===headquarters+'/')&&!office||office&&(url===district||url===district+'/'))return
 const times=[...new Set(bids.map(b=>b.originalDue||b.due).filter(Boolean))]
 if(times.length>1)return
 return {site:'caltrans',kind:'notice',url:url===statewide||url===statewide+'/'?statewide:office?headquarters:district,number,due:times[0]}
}

function districtRows(body,number){
 const chunks=body.split(/<div\b(?=[^>]*\bclass=["']project-item\b)/i).slice(1)
 return chunks.filter(s=>s.match(/^[^>]*\bdata-event-id=["']([^"']+)["']/i)?.[1]===number).map(s=>{
  const part=s.split(/<hr\b/i)[0]
  const text=plain(part)
  const header=text.match(/^.*?Project ID:\s*(\S+) Bid Due Date:\s*(.{1,65}?) Status:\s*/i)
  need(header&&header[1]===number)
  const state=part.match(/<strong>\s*Status:\s*<\/strong>([^]*?)<\/p>\s*<span\b[^>]*>([^]*?)<\/span>/i)
  need(state)
  return {anchor:part.split(/<\/p>/i)[0],date:header[2],county:plain(state[2]),status:plain(state[1])}
 })
}
function tableRows(body,number){
 const out=[]
 for(const m of body.matchAll(/<tr\b[^>]*>([^]*?)<\/tr>/gi)){
  const fields={}
  for(const cell of m[1].matchAll(/<td\b[^>]*data-label=["']([^"']+)["'][^>]*>([^]*?)(?:<\/td>|$)/gi)){
   if(Object.hasOwn(fields,cell[1]))throw Error('Ambiguous Caltrans row')
   fields[cell[1]]=cell[2]
  }
  if(plain(fields['Project ID']||'')!==number)continue
  need(Object.hasOwn(fields,'Status'))
  out.push({anchor:fields['Project ID'],date:plain(fields['Bid Date']||''),county:plain(fields.County||''),status:plain(fields.Status)})
 }
 return out
}
export function parseCaltrans(html,t,now=Date.now()){
 need(t?.site==='caltrans'&&[district,statewide,headquarters].includes(t.url)&&/^(?:04(?:A\d{4}|-\d[A-Z]\d{4})|(?:22|32|56|59)A\d{4})$/.test(t.number))
 need(typeof html==='string'&&html.length<=1250000)
 const body=html.replace(/<!--[^]*?-->|<(script|style|del|strike|s)\b[^>]*>[^]*?<\/\1>/gi,' ')
 const rows=(t.url===statewide?tableRows:districtRows)(body,t.number)
 need(rows.length===1)
 const [{anchor,date,county,status}]=rows
 const links=[...anchor.matchAll(/<a\b[^>]*\shref=["']([^"']+)["'][^>]*>([^]*?)<\/a>/gi)]
 const url=direct(t.number)
 need(links.length===1&&links[0][1].replace(/&amp;/gi,'&')===url&&plain(links[0][2])===t.number)
 need(county.split(',').some(c=>/^(Alameda|Contra Costa)$/i.test(c.trim())))
 const timed=!t.number.includes('-')
 need(status==='Advertised'||timed&&status==='')
 let noticeDeadline
 if(timed){
  need(/^\d{1,2}\/\d{1,2}\/20\d\d \d{1,2}:[0-5]\d ?[ap]m P[DS]T$/i.test(date))
  noticeDeadline=localDate(date).deadline
  need(noticeDeadline?.endsWith(/PST$/i.test(date)?'-08:00':'-07:00'))
 }else{
  need(/^20\d\d-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date)
 }
 const baseline=Date.parse(t.due)
 const conflict=!!t.due&&(!Number.isFinite(baseline)||!(/T.*(?:Z|[+-]\d\d:\d\d)$/i.test(t.due))||
  (timed?baseline!==Date.parse(noticeDeadline):today.format(baseline)!==date))
 const label=timed?'Cal eProcure · '+t.number:"Contractor’s Corner notice"
 return {kind:'notice',labels:[],documents:[{url,label}],dateHints:[date],...(noticeDeadline?{noticeDeadline}:{}),...(conflict?{conflict:true}:{})}
}
