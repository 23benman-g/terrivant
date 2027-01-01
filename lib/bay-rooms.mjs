// Public trade invitations. Only the contractor's room can supply a price time.
// A calendar day on a county exchange may confirm or dispute that date.
import {findCity} from '../public/markets.js'
import {datePT} from '../public/rank.js'
import {quotedConflict} from './regional-bids.mjs'
import {createHash} from 'node:crypto'

const triRoom='https://projects.isqft.com/trinorthbuildersinc'
const tri='Tri-North Builders'
const expired=/\b(?:cancel(?:l?ed|lation)|closed|awarded|withdrawn|rejected|on hold|suspended|postponed|superseded|expired|budget(?:ary)?|pre[- ]?qualif\w*|pricing only|ROM|estimate only|RFQ|RFI|no bid|no longer accepting|test|do not bid|addend(?:um|a)|amended|rescheduled|revised|extended)\b/i
const clean=b=>b.replace(/<[^>]*>/g,' ').replace(/&amp;/gi,'&').replace(/&nbsp;|&#160;/gi,' ').replace(/\s+/g,' ').trim()
const ct=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago',dateStyle:'short',timeStyle:'medium'})
const pad=n=>String(n).padStart(2,'0')
function central(value){
 const m=value.match(/^(\d\d?)\/(\d\d?)\/(20\d\d) (\d\d?):([0-5]\d):00 ([AP])M CT$/)
 if(!m||+m[4]<1||+m[4]>12)return
 const date=m[3]+'-'+pad(m[1])+'-'+pad(m[2])
 const time=pad(+m[4]%12+(m[6]==='P'?12:0))+':'+m[5]+':00'
 // Both missing and repeated hours during the DST transition are unsafe.
 const matches=['-06:00','-05:00'].map(zone=>Date.parse(date+'T'+time+zone))
  .filter(t=>Number.isFinite(t)&&ct.format(t)===date+' '+time)
 if(matches.length===1)return matches[0]
}
const reviewed={
 '6724387':['Fresenius Kidney Care','Stockton','3115 West March Lane','95219'],
 '6726860':['Sweetgreen','San Diego','1011 Union St','92101']
}
function readTri(body,ctx){
 if(ctx.url!==triRoom||typeof body!=='string'||body.length>1600000)throw Error('Source format changed or unavailable')
 const html=body.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
 if(!html.includes('<title>Tri-North Builders</title>')||!html.includes('Currently Bidding Projects')||
    !html.includes('/ProjectPlanRoom/GetGcLogo/10065043')||!html.includes('Powered by iSqFt:'))throw Error('Source format changed or unavailable')
 const groups=[...html.matchAll(/<div class="project">([\s\S]*?)<\/div>/g)]
 if(!groups.length)throw Error('Source format changed or unavailable')
 const ids=new Map(),keys=new Map(),results=[]
 for(const [,block] of groups){
  const links=[...block.matchAll(/<a href="(?:https:)?\/\/app\.isqft\.com\/services\/go\/ppr\/(\d{5,10})">([^<]+)<\/a>/g)]
  for(const [,id] of links)ids.set(id,(ids.get(id)||0)+1)
  if(links.length!==1||expired.test(clean(block))||/<(?:s|strike|del|template)\b|\shidden\b|display\s*:\s*none/i.test(block))continue
  const [,id,raw]=links[0]
  const title=clean(raw)
  const match=title.match(/^([\w][A-Za-z0-9 &'.()#,+/\-]{1,100}?) - ([A-Za-z .'-]+) CA - All Trades$/)
  if(!match)continue
  const [,job,place]=match
  const city=findCity(place)?.name
  if(!city||city!==place||/County$|^North Bay$/.test(city))continue
  const key=title.toLowerCase()
  keys.set(key,(keys.get(key)||0)+1)
  const parts=[...block.matchAll(/<li class="(?:label2?|fixed2?)">([\s\S]*?)<\/li>/g)].map(m=>clean(m[1]))
  const [,address,,person,,,,stamp]=parts
  if(parts.length!==10||parts.filter((v,i)=>i%2===0).join('|')!=='Location|Contact|Phone Number|Bid Date|Fax'||
     !/^[A-Za-z .'-]{2,60}$/.test(person)||clean(block)!==[title,...parts].join(' ').trim().replace(/\s+/g,' '))continue
  const pos=address.match(/^(\d{1,7} [\w .#'&\-]{2,90}), ([A-Za-z .'-]+), California (9\d{4})$/)
  if(!pos||pos[2]!==city)continue
  const proof=reviewed[id]
  if(proof&&[job,city,pos[1],pos[3]].join('|')!==proof.join('|'))continue
  if(!proof&&Object.values(reviewed).some(([name,town])=>name===job&&town===city))continue
  const inbox=[...block.matchAll(/<a href="mailto:([a-z0-9._+-]+@tri-north\.com)" class="mail">[^<]+<\/a>/gi)]
  const at=central(stamp)
  if(inbox.length!==1||!(at>ctx.now&&at<ctx.now+180*86400000))continue
  results.push({id,key,row:{
   uid:'tri-north-'+id,ref:'iSqFt '+id,title:job+' · '+city+' · All trades',
   city,agency:tri,email:inbox[0][1],deadline:new Date(at).toISOString(),scope:'All trades',
   summary:'All-trades solicitation at '+address+'. Select the matching project in the Tri-North room and request the current drawings and addenda from '+person+'.',
   rule:'Tri-North lists '+stamp+' for trade pricing. Terrivant displays the equivalent Pacific time. Confirm submission instructions before pricing.',
   eligibility:'The contractor lists all trades together. Confirm your package, site access and exclusions with the estimator.'}})
 }
 return results.filter(v=>ids.get(v.id)===1&&keys.get(v.key)===1).map(v=>v.row)
}
export const bayRoomFeeds=[['trino','Tri-North Builders · iSqFt all-trades room',triRoom,tri,'',readTri]]
const stockton='https://login.onlineplanservice.com/ca/projects/preview/fresenius-kidney-care-stockton-ca-sub-bids-stockton-2172062spov'
export function reconcileBayRooms(records,results=[]){
 records=withSFOutreach(records,results)
 const active=records.find(r=>r.url===triRoom&&r.agency===tri&&r.ref==='iSqFt 6724387'&&r.city==='Stockton'&&r.invitation)
 const exchange=records.find(r=>r.url===stockton&&r.city==='Stockton'&&r.stage==='Sub-bids only')
 if(!active||!exchange)return records
 active.documents=[{url:stockton,label:'Stockton sub-bid calendar'}]
 if(!active.deadline||datePT(Date.parse(active.deadline))!==exchange.listedDate){
  active.disputed=true
  active.deadline=''
  active.stage='Check timing'
  active.summary='The trade room and the Stockton calendar disagree. Get the current price deadline from the estimator.'
  active.rule=active.summary
 }else active.corroborated=stockton
 return records.filter(r=>r!==exchange)
}

const kenwood='6b25cffc997302e6f42a2b2c',capped='6b2c4cece0a51682097afa08'
const room='https://app.buildingconnected.com/public/565395ced928350a00e70b61/projects/'
const title='Kenwood Fire Station Remodel'
// The two public links carry one contract, walk and deadline. A posting for
// work subject to maximum values supplies additional instructions, never a
// second count. The initial walk is provisional on the capped-scope notice.
export function checkKenwood(info,p,projects,now){
 // A future wording change may make the supplemental notice pass the
 // general invitation matcher. It still isn't a second contract.
 if(p._id===capped||p.name===title+' - Stipulated Max')return false
 if(p._id!==kenwood||info.hold)return
 const list=projects.filter(q=>q?._id===capped||q?.name===title+' - Stipulated Max')
 const q=list[0]
 const valid=x=>x?.number==='26041099'&&x.location?.city==='Kenwood'&&x.location?.state==='CA'&&x.location?.country==='US'&&
  Date.parse(x.datePublished)<=now&&Date.parse(x.dateBidsDue)>now&&Date.parse(x.dateBidsDue)===Date.parse(info.deadline)
 const other=clean(String(q?.description||'')),original=clean(String(p.description||''))
 const stop=/\b(?:closed|cancel(?:led|ed)|withdrawn|postponed|rescheduled|do not bid|on hold|no longer accepting|price deadline|deadline extended|bids? extended|revised bid|pricing extension|(?:bid date|deadline) (?:has been |is )?(?:changed|moved|updated)|(?:quotes?|bids?|pricing|proposals?) (?:are |is )?due(?!\s*:?\s*\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b))\b/i
 if(list.length!==1||q._id!==capped||!valid(q)||!valid(p)||p.name!==title||q.name!==title+' - Stipulated Max'||
    projects.filter(x=>x?._id===kenwood||x?.name===title).length!==1||!other.includes('soliciting bids as a stipulated max')||
    !other.includes('proposals beyond the assigned value will be deemed unresponsive')||stop.test(other+' '+original)||
    quotedConflict(other+' '+original,Date.parse(info.deadline))){
  info.walk=''
  info.hold='Confirm both Swinerton notices for contract 26041099. The pricing terms or timing need review.'
  return
 }
 info.documents=[{url:room+capped,label:'Swinerton · stipulated maximum packages'}]
 info.supplement=' '+other
 info.note='Two invitations share contract 26041099. Confirm whether your scope has a price cap. Separate value engineering options from the base price and protect occupied fire station access.'
 info.eligibility='Check the scope addendum for maximum values before quoting. Swinerton rejects over-limit prices and conflicting qualifications on capped packages.'
 if(!q.dateJobWalk||Date.parse(p.dateJobWalk)!==Date.parse(q.dateJobWalk)||/pending job walk|final date\/time to come/i.test(other+' '+original)){
  info.walk=''
  info.eligibility+=' Verify the walk against the latest addendum before traveling.'
 }
}

// SFPUC publishes the contractor's request separately from the owner's
// calendar. The calendar establishes whether a project is still listed.
// Never turn this day into an invitation, a contractor time or a reminder.
const sfbase='https://webapps.sfpuc.org/bids/'
const sfList=sfbase+'BidList.aspx'
const contractorLink=id=>sfbase+'BidLbeList.aspx?bidid='+id
const filesLink=id=>sfbase+'DocList.aspx?bidid='+id
const sf='San Francisco'
const cratus={agency:'Cratus, Inc.',email:'estimating@cratusinc.com',city:sf,
 signal:'Cratus, Inc. is requesting quotes from certified CMD LBE'}
const localRequests=[
 {...cratus,id:'4622',ref:'WD-2918',published:'11/20/26',posted:'10/19/2026',identify:'8-inch Ductile Iron Water Main',
  title:'Harkness Avenue and nearby streets · water mains, sewer and paving',
  scopes:['Sewer Bypass Pumping','Traffic Control','Paving','Electrical','Trucking','Ductile Iron Pipe'],
  summary:'Cratus seeks certified CMD LBE pricing on water and sewer installation, bypass pumping, paving, electrical, traffic control, trucking and pipe supply. Check the separate micro and small business requirements.'},
 {...cratus,id:'4623',ref:'WW-796',published:'11/06/26',posted:'10/22/2026',identify:'Various Locations Large Diameter Brick Sewer',
  title:'Brick sewer rehabilitation · multiple locations',
  scopes:['Sewer Lining','Spray Mortar','Traffic Control','Dewatering','Concrete Work','Trucking'],
  summary:'Cratus seeks certified CMD LBE pricing on sewer lining, spray mortar work, dewatering, concrete, traffic control and trucking. Check confidentiality requirements before requesting plans.'},
 {id:'4632',ref:'WD-2946',agency:'Kerex Engineering, Inc.',email:'hector@kerexengineering.com',person:'Hector Barajas',
  city:'San Mateo County',published:'12/15/26',posted:'11/17/2026',identify:'Sunset Supply Pipeline Erosion Repair',
  signal:'Kerex Engineering, Inc. is seeking quotes from qualified certified LBE',
  title:'San Mateo Creek · Sunset Supply Pipeline erosion repair',
  scopes:['excavation','shoring','dewatering','precast concrete','trucking','landscaping'],
  summary:'Kerex seeks LBE pricing on excavation, shoring, dewatering, concrete retaining walls, trucking and landscaping. Ask estimating about access and confirm micro, small or PUC eligibility.'}
]
const sfStatus=/\b(?:cancel(?:l?ed|lation)|on hold|postponed|withdrawn|rejected|closed|terminated|bid tabulation|awarded|suspended|no longer|do not bid|superseded|rescinded)\b/i
const signature=v=>createHash('sha256').update(v).digest('hex').slice(0,24)
function expect(value){if(!value)throw Error('Source format changed or unavailable')}
function sfPage(body,action){
 expect(typeof body==='string'&&body.length<400000)
 const html=body.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
 expect(html.includes('San Francisco Public Utilities Commission')&&html.includes('action="'+action+'"'))
 return html
}
function usDay(v){
 const m=/^(\d\d?)\/(\d\d?)\/(20\d\d)$/.exec(v)
 if(!m)return
 const iso=m[3]+'-'+pad(m[1])+'-'+pad(m[2]),d=Date.parse(iso)
 if(Number.isFinite(d)&&new Date(d).toISOString().startsWith(iso))return iso
}
function sfContracts(body,ctx){
 expect(ctx.url===sfList)
 const html=sfPage(body,'BidList.aspx')
 const anchors=[...html.matchAll(/<a\b[^>]*\bhref="bidDetail\.aspx\?bidid=(\d+)"[^>]*>([\s\S]*?)<\/a>/gi)]
 expect(anchors.length&&html.includes('Bid Due'))
 const today=datePT(ctx.now)
 return localRequests.flatMap(d=>{
  const rows=anchors.filter(m=>m[1]===d.id||clean(m[2]).startsWith(d.ref+' '))
  if(rows.length!==1||rows[0][1]!==d.id)return []
  const block=rows[0][2],cells=[...block.matchAll(/<span class="col[1-5]">([\s\S]*?)<\/span>/g)].map(m=>clean(m[1]))
  const [ref,job,raw,start]=cells
  if(cells.length!==5||ref!==d.ref||!job.startsWith(d.identify)||d.posted!==start||sfStatus.test(clean(block))||/<(?:del|s|strike)\b/i.test(block))return []
  const day=usDay(raw)
  if(!day||day<=today||Date.parse(day)>Date.parse(today)+180*86400000)return []
  return [{id:'sfpubids-'+d.id,joinTo:'sfpu-calendar',ref,day}]
 })
}
const sfRequestId=d=>'sfpu'+d.id+'-'+signature('sfpu|'+d.ref+'|'+d.id).slice(0,20)
function sfRequest(body,ctx,d){
 expect(ctx.url===contractorLink(d.id))
 const html=sfPage(body,'BidLbeList.aspx?bidid='+d.id)
 const plain=clean(html)
 expect(plain.includes('SUB REQUESTS'))
 const fields=[...html.matchAll(/<span class="col6">([\s\S]*?)<\/span>/g)].map(m=>clean(m[1]))
 const [contact,scope,posted]=fields
 if(!plain.includes(d.ref+': '+d.identify)||fields.length!==3||!contact.startsWith('Contact: '+d.agency)||
    (contact.match(/[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)||[]).join()!==d.email||
    d.person&&!contact.includes(d.person)||posted!=='Record created: '+d.published||
    !scope.startsWith('Speciality: '+d.signal)||d.scopes.some(s=>!scope.includes(s))||
    sfStatus.test(plain)||/<(?:del|strike|s)\b|<(?:ul|li|span|div)\b[^>]*(?:\shidden\b|display\s*:\s*none)/i.test(html)||
    /\b(?:deadline|due|before|no later than|budget only|exclude[ds]?|excluding|by others)\b/i.test(fields.join(' ')))return []
 const source=ctx.url
 return [{id:sfRequestId(d),agency:d.agency,ref:d.ref,city:d.city,source:ctx.name,url:source,title:d.title,market:'peninsula',
  summary:'Ask the estimator for a quote cutoff. The listed date is SFPUC’s agency closing day. '+d.summary,
  trade:'Water & utilities',stage:'Sub-bids only',agencyDay:true,deadline:'',instructionVersion:signature(fields.join('|')),
  people:[{company:d.agency,person:d.person||'',role:'Contractor estimating',email:d.email,source}],
  documents:[{label:'SFPUC project and owner schedule',url:sfbase+'bidDetail.aspx?bidid='+d.id},
   {label:'SFPUC document index · files require sign-in',url:filesLink(d.id)}]}]
}
// Only the most recent page of document titles is visible. No gated files or
// download links are inspected. Track the newest visible addendum and date.
function sfChanges(body,ctx,d){
 expect(ctx.url===filesLink(d.id))
 const html=sfPage(body,'DocList.aspx?bidid='+d.id)
 const plain=clean(html)
 const rows=[...html.matchAll(/<span class="col_date">\s*([^<]*)<\/span>\s*<span class="col_title">\s*([^<]*)<\/span>/g)]
 const page=plain.match(/\b1-(\d+) of (\d+)\b/)
 expect(page&&+page[1]===rows.length&&rows.length>0&&rows.length<=+page[2]&&plain.includes(d.ref+' '+d.identify))
 let last=datePT(ctx.now)
 const newest=[]
 for(const [,raw,title] of rows){
  const day=usDay(raw.trim()),name=clean(title)
  expect(day&&day<=last&&name.startsWith(d.ref+' - '))
  last=day
  if(sfStatus.test(name))return [{id:ctx.key+'-'+d.id,joinTo:'sfpu-files',ref:d.ref,stop:true}]
  if(!/\b(?:addend|amend)/i.test(name))continue
  const number=name.match(/ - (Addendum|Amendment) (?:No\.? ?|#)?(\d{1,3}[A-Z]?)\b/i)
  expect(number)
  if(newest.length&&day<newest[0][0])continue
  newest.push([day,number[1]+' '+number[2].replace(/^0+(?=\d)/,''),name])
 }
 // Older entries can roll out of this window, which is not a withdrawal.
 if(!newest.length)return []
 return [{id:ctx.key+'-'+d.id,joinTo:'sfpu-files',ref:d.ref,
   check:{url:ctx.url,kind:'notice',status:'partial',at:new Date(ctx.now).toISOString(),signature:signature(JSON.stringify(newest)),
    labels:[...new Set(newest.map(([day,label])=>label+' · '+day))],documents:[]}}]
}
export const bayRoomOutreach=[
 ['sfpubids','SFPUC · active construction calendar',sfList,'SFPUC',sf,sfContracts],
 ...localRequests.flatMap(d=>[
  ['sfpu'+d.id,'SFPUC · '+d.ref+' · '+d.agency+' quote request',contractorLink(d.id),d.agency,d.city,(body,ctx)=>sfRequest(body,ctx,d)],
  ['sfpudoc'+d.id,'SFPUC · '+d.ref+' · recent document titles',filesLink(d.id),'SFPUC',d.city,(body,ctx)=>sfChanges(body,ctx,d)]
 ])
]
function withSFOutreach(records,results){
 const sfResults=results.filter(r=>r.source?.name?.startsWith('SFPUC · '))
 const calendar=sfResults.find(r=>r.source.name===bayRoomOutreach[0][1])
 // Failure of the calendar must never look like withdrawal of every lead.
 // Let combine retain affected prior records as stale until it recovers.
 if(calendar&&!calendar.source.ok){
  for(const r of sfResults)if(r.source.ok&&r.records.some(x=>x.agencyDay)){
   r.source={...r.source,ok:false,error:'SFPUC owner calendar unavailable'}
  }
 }
 const data=sfResults.filter(r=>r.source.ok).flatMap(r=>r.records)
 return records.filter(row=>{
  if(!/^sfpu\d{4}-/.test(row.id))return true
  const d=localRequests.find(r=>row.id===sfRequestId(r)&&r.ref===row.ref)
  if(!d)return false
  const dates=data.filter(r=>r.id==='sfpubids-'+d.id&&r.ref===d.ref&&r.joinTo==='sfpu-calendar')
  const files=data.filter(r=>r.id==='sfpudoc'+d.id+'-'+d.id&&r.ref===d.ref&&r.joinTo==='sfpu-files')
  if(dates.length!==1||files.some(r=>r.stop))return false
  row.listedDate=dates[0].day
  if(files.length===1&&files[0].check)row.revisionCheck=files[0].check
  return true
 })
}
