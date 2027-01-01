// Match one solicitation inside a shared agency page. Do not infer a trade
// deadline from the owner's date, a posting stamp, or a date-only record.
import {localDate} from './monitor.mjs'
const port='https://www.portofoakland.com/business/bids-rfp-center'
const calendar='https://gsa.acgov.org/do-business-with-us/contracting-opportunities/'
const need=x=>{if(!x)throw Error('identity')}
const text=s=>s.replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/\s+/g,' ').trim()
const anchors=s=>[...s.matchAll(/<a\b[^>]*\shref\s*=\s*["']([^"'<>]+)["'][^>]*>([\s\S]*?)<\/a>/gi)]
const rows=s=>[...s.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>m[1])
const canonical=path=>path?.replace(/#page=\d+$/i,'')
const publicPort=/^https:\/\/www\.portofoakland\.com\/wp-content\/uploads\/20\d\d\/(?:0[1-9]|1[012])\/(?:[\w.()-]|%20){1,200}\.pdf$/i
export function portTarget(url){
 if(typeof url!=='string')return
 const pdf=canonical(url)
 if(!publicPort.test(pdf)||pdf.includes('..'))return
 return {site:'port',kind:'notice',url:port,pdf}
}
const time=s=>{const v=localDate(s).deadline;if(!v)throw Error('date');return v}
function portPDF(raw){
 try{
  const pdf=new URL(raw,port).href
  if(publicPort.test(pdf))return pdf
 }catch{}
}
function addenda(links){
 const docs=[]
 for(const [url,caption] of links){
  const label=(caption+' '+url.split('/').pop()).replace(/%20|[_-]/ig,' ')
  const m=label.match(/(?:addendum|amendment|addenda)\s*(?:(?:no\.?|number|#)\s*)?(\d{1,3})(?!\d)/i)
  if(m)docs.push({label:(/^amend/i.test(m[0])?'Amendment ':'Addendum ')+Number(m[1]),url})
  else if(/\b(?:addendum|addenda|amendment)\b/i.test(label))docs.push({label:'Addendum document',url})
 }
 return {labels:[...new Set(docs.map(d=>d.label))],documents:docs}
}
export function portNotice(body,t){
 const matches=rows(body).filter(s=>anchors(s).some(a=>portPDF(a[1])===t.pdf))
 need(matches.length===1)
 const row=matches[0],line=text(row)
 need(/\bCurrent\s*$/i.test(line)&&!/\b(cancelled|canceled|withdrawn|postponed)\b/i.test(line))
 const dates=[...line.matchAll(/\b(\d{1,2}\/\d{1,2}\/20\d\d)\s+until\s+(\d{1,2}:\d\d\s*[ap]m)\s*\[Pacific Time\]/gi)]
 need(dates.length===1)
 const stamp=dates[0][1]+' '+dates[0][2]
 const links=anchors(row).map(a=>[portPDF(a[1]),text(a[2])]).filter(a=>a[0])
 const info=addenda(links)
 info.documents.push({url:t.pdf,label:'Port bid notice'})
 return {...info,kind:'notice',dateHints:[stamp],noticeDeadline:time(stamp)}
}
const countyDoc=/^https:\/\/(?:www\.)?alamedacountyca\.gov\/gsaapp\/purchasing\/bidContent_ftp\/rfpDocs\/(\d+)_(?:[\w().,-]|%(?:20|23|25|28|29|2d)){1,350}\.pdf$/i
function countyID(t){return new URL(t.url).searchParams.get('bidid')||t.url.split('=').pop()}
function countyFile(href,t){return countyDoc.exec(href)?.[1]===countyID(t)&&!href.includes('..')}
export function countyPage(body,t){
 const line=text(body),id=countyID(t)
 const identity=line.match(/\bBid Number\s+([A-Z]{2,6})\s*#\s*([A-Z0-9-]+)/i)
 need(identity&&!/\b(?:solicitation|project|bid)\s+(?:is |has been )?(?:cancelled|canceled|withdrawn|postponed)\b/i.test(line))
 const code=identity[2].toUpperCase()
 const links=anchors(body).filter(a=>countyFile(a[1],t)).map(a=>[a[1],text(a[2])])
 const self=body.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1]
 // WordPress may omit the query in its canonical URL. Require the agency's
 // bid-specific file prefix or a matching reference to prove which bid.
 const exact=t.refs?.includes(code)||links.length||id==='3256'&&code==='23068'||id==='3283'&&code==='902822'
 if(self&&self!==t.url){
  const current=new URL(self,t.url)
  if(!exact||current.hostname!=='gsa.acgov.org'||current.search&&current.search!=='?bidid='+id)throw Error('canonical')
 }
 need(exact||self===t.url)
 const dates=[...line.matchAll(/\bDue Date\s*\/\s*Time\s*:?\s*(\d{1,2}\/\d{1,2}\/20\d\d\s+\d{1,2}:\d\d\s*[ap]m)\b/ig)]
 if(dates.length!==1)throw Error('date')
 const stamp=dates[0][1],info=addenda(links)
 const register=links.length>0&&/Project Related Documents/i.test(line)&&/RFP\/Q Addendum/i.test(line)
 return {...info,kind:register?'register':'notice',dateHints:[stamp],noticeDeadline:time(stamp)}
}
export const countyIndex=calendar
export function countyFromIndex(body,t){
 const matches=rows(body).filter(s=>anchors(s).some(a=>{
  try{return new URL(a[1],calendar).href===t.url}catch{return false}
 }))
 need(matches.length===1)
 const line=text(matches[0])
 const times=[...line.matchAll(/\b\d{1,2}\/\d{1,2}\/20\d\d\s+\d{1,2}:\d\d\s*[ap]m\b/ig)]
 need(times.length===1&&!/cancelled|canceled|postponed|withdrawn/i.test(line))
 return {kind:'notice',labels:[],documents:[],dateHints:[times[0][0]],noticeDeadline:time(times[0][0]),backup:true}
}
export function worksPage(body,t){
 const line=text(body)
 const self=body.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1]
 if(self)need(self.toLowerCase()===t.url.toLowerCase()||self.startsWith(t.url.split('/').slice(0,4).join('/')+'/'))
 need(/<h1\b/i.test(body)&&!/\b(?:cancelled|canceled|withdrawn|postponed)\b/i.test(line))
 const due=line.match(/(?:receive|accept)\s+sealed bids[^.]{0,160}?\buntil\s+(\d{1,2}:\d\d\s*[ap]\.?m\.?)\s+on\s+(?:[a-z]+,\s*)?([a-z]+\s+\d{1,2},?\s+20\d\d)/i)
 if(due){
  const stamp=due[2]+' '+due[1]
  return {labels:[],documents:[],dateHints:[stamp],noticeDeadline:time(stamp)}
 }
 const season=line.match(/\bBid Due Date\s*:?\s*((?:Winter|Spring|Summer|Fall|Autumn)\s+20\d\d|TBD|To be determined)\b/i)
 if(season&&!t.due)return {labels:[],documents:[],dateHints:[season[1]],forecast:true}
}
