// The county clock is public. Kerex separately solicits prices and gives an
// estimator for questions, but the ad never specifies a quote deadline.
import {createHash} from 'node:crypto'
const owner='Contra Costa County',title='Norris Canyon Road Slide Repair & Safety Improvements'
const job='ccc-32e838b4b03f55e9f0e1',ad='dbeoutreach-baac85f2fd3ae0e97c01',listing='idxcon-f622b9ecd181ca0b4746'
const plans='https://www.cccplanroom.com/projects/2394/details/norris-canyon-road-slide-repair-safety-improvements'
export const notice='https://www.cccplanroom.com/preview/document/2394/26244'
const estimator='https://dbejournal.com/index.php?show_ad=69019'
const exchange='https://login.onlineplanservice.com/ca/projects/preview/norris-canyon-road-slide-repair-and-safety-improvements-san-ramon-5893062spoc'
const close='2027-01-26T14:00:00-08:00',ref='0662-6U4029'
const sheet='https://www.cccplanroom.com/projects/2394/plan-holders/norris-canyon-road-slide-repair-safety-improvements'
const need=ok=>{if(!ok)throw Error('Source format changed or unavailable')}
const text=s=>s.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()
const digest=s=>createHash('sha256').update(text(s)).digest('hex')
const changed=/<(?:s|del|strike)\b|display\s*:\s*none|\shidden\b|cancel(?:l?ed|lation)|postponed|no longer accepting|withdrawn|superseded|suspended|extended|amendment|new bid date|bid(?:ding)? closed|bid results|addend(?:a|um)\s*(?:#|number|no\.?|\d)/i
const hash=data=>createHash('sha256').update(data).digest('hex')
// The plan room serves the public notice via one temporary redirect. Only
// the reviewed PDF object is permitted. Never store or expose its signed URL.
export async function countyNotice(request,options){
 const r=await request(notice,{...options,redirect:'manual'})
 if(r.status!==302)return r
 await r.body?.cancel?.().catch(()=>{})
 let u
 try{u=new URL(r.headers.get('location'))}catch{need(false)}
 need(u.origin==='https://rc-projects.s3.amazonaws.com'&&!u.username&&!u.password&&!u.hash&&
   hash(u.pathname)==='296f15692113e686e534225c4dfde7e07d302bc834e3db55f37856dbe7a5286c')
 return request(u.href,{...options,redirect:'error'})
}
function county(_,bytes){
 need(Buffer.isBuffer(bytes)&&bytes.subarray(0,5).toString()==='%PDF-')
 // A new document invalidates the editorial notes until reviewed again.
 need(hash(bytes)==='1dabf154b41762fd8a14a8b8e6bf2bf9cb26e9ed5fad4caa34dc0ec648af5a4c')
 return true
}
function documents(html){
 const block=html.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
  .match(/<h1 class="project-name">[^]*?(?=<footer|Copyright)/i)?.[0]
 need(block&&text(block).includes('Norris Canyon Road Slide Repair'))
 const s=text(block)
 return s.includes('Status Accepting Bids Prebid Date 1/14/27 10:00am Bid Date 1/26/27 2:00pm')&&
  s.includes('CCC_NTB_4029.pdf')&&s.includes('$3,590,000')&&s.includes('Prospective bidders attendance is recommended but not mandatory.')&&
  block.includes('href="/preview/document/2394/26244"')&&block.includes(sheet)&&!block.includes('/2394/addenda/')&&
  (s.match(/\bBid Date\b/gi)||[]).length===1&&!/<(?:s|del|strike)\b/i.test(block)&&
  !/cancelled|postponed|withdrawn|bid extended|revised bid date|Addend(?:um|a)/i.test(s)
}
function contractor(html){
 const start='<div class="section_head">Find Subcontract Opportunities',end='<p>Copyright &copy;'
 need(html.split(start).length===2&&html.indexOf(end)>html.indexOf(start))
 const s=html.slice(html.indexOf(start),html.indexOf(end))
 return !changed.test(s)&&digest(s)==='3f2a136025290414df039664dea1bc085088d610c1c42024dccac21416bfac1f'
}
export const norrisEvidence=[
 ['norrisowner','Norris Canyon · county notice',notice,owner,county],
 ['norrisset','Norris Canyon · plans and addenda',plans,owner,documents],
 ['norrisquote','Norris Canyon · Kerex pricing request',estimator,'Kerex Engineering Inc',contractor]
].map(([key,name,url,company,parse])=>[key,name,url,company,'San Ramon',(raw,ctx,bytes)=>{
 need(ctx.url===url&&typeof raw==='string'&&raw.length>0&&raw.length<1500000)
 const ok=parse(raw,bytes)
 return ok&&Number.isFinite(ctx.now)&&ctx.now<Date.parse(close)?[{id:key,joinTo:'norris',url,ref}]:[]
}])
const sourceOK=(list,[key,name,url])=>{
 const rows=list.filter(x=>x.source?.name===name)
 if(rows.length!==1)return false
 const {records,source}=rows[0],r=records[0]
 return source.ok&&source.url===url&&records.length===1&&r.id===key&&r.ref===ref&&r.url===url&&r.joinTo==='norris'&&!r.stale
}
const ready=r=>r&&!r.stale&&!r.disputed&&!r.disposition&&!r.addenda&&!r.detail?.failed&&!r.revisionCheck?.conflict&&r.revisionCheck?.status!=='failed'
const secondary=(r,id,url)=>ready(r)&&r.id===id&&r.url===url&&r.city==='San Ramon'&&!r.deadline&&
 r.listedDate===close.slice(0,10)&&r.title===title.replace('&','and')
export function reconcileNorris(records,results,now){
 const m=records.find(r=>r.id===job)
 if(!ready(m)||m.title!==title||m.agency!==owner||m.url!==plans||m.deadline!==close||
   !(Date.parse(close)>now)||!sourceOK(results,norrisEvidence[0])||!sourceOK(results,norrisEvidence[1]))return
 const idx=records.find(r=>r.id===listing),request=records.find(r=>r.id===ad)
 const copies=secondary(idx,listing,exchange)
 const called=secondary(request,ad,estimator)&&request.agency==='Kerex Engineering Inc'&&sourceOK(results,norrisEvidence[2])
 const links=[{label:'County notice and question rules',url:notice},{label:'Current plan holders',url:sheet}]
 if(copies)links.push({label:'Builders exchange listing',url:exchange})
 // The notice specifies noon on the Thursday before opening. The schedule
 // and document fingerprint must be re-reviewed together after any change.
 Object.assign(m,{ref,ownerBid:true,city:'San Ramon',estimate:'$3,590,000 · county estimate',
  meeting:'2027-01-14T10:00:00-08:00',questions:'2027-01-21T12:00:00-08:00',questionsURL:notice,
  eligibility:'Optional virtual meeting January 14. Get questions to the county before noon January 21. The prime needs Class A at award. Check trade registration and wage requirements.',
  summary:'County bid for a soldier pile wall, grading, storm drainage, paving, railings and erosion control. Price a six-day workweek across 70 working days.'+
   (called?' Kerex seeks pricing for excavation, steel piles, precast concrete lagging, traffic control, fencing, storm drainage, asphalt paving and striping. Confirm its cutoff separately.':''),
  documents:[...links,...(m.documents||[])]})
 if(!called)return
 m.documents.unshift({label:'Kerex subcontractor request',url:estimator})
 m.tradeRequests=[...(m.tradeRequests||[]),{name:'Kerex Engineering Inc',source:estimator,person:'Hector Barajas',
  email:'hector@kerexengineering.com',confirmNotice:true,primeSource:plans,primeDeadline:close,
  eligibility:'Kerex welcomes qualified subs and suppliers. Check the union agreement and local participation requirements.',
  note:'Email the estimator for timing and delivery instructions. The notice lists fax for pricing. January 26 is the county closing, not a Kerex quote deadline.'}]
}

// Group only in the display layer. Each listing keeps its own monitor ID,
// raw status and history, including a separate withdrawal on the trade ad.
export function linkNorris(ids,records,now){
 const parent=records.find(m=>m.id===job)
 if(!ready(parent)||parent.ref!==ref||parent.url!==plans||parent.deadline!==close||!parent.ownerBid||
    !(Date.parse(close)>now)||!(Date.parse(parent.checkedAt)<=now&&now-Date.parse(parent.checkedAt)<86400000))return
 for(const [id,url] of [[listing,exchange],[ad,estimator]]){
  const r=records.find(m=>m.id===id)
  if(ids[id]!=null||!secondary(r,id,url)||!parent.documents?.some(d=>d.url===url)||!(Date.parse(r.checkedAt)<=now&&now-Date.parse(r.checkedAt)<86400000))continue
  if(id===ad&&!parent.tradeRequests?.some(r=>r.confirmNotice&&r.source===url))continue
  ids[id]=ids[parent.id]??parent.id
 }
}
