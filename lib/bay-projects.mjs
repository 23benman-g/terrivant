// Public project intelligence. Filing dates, costs and contractor roles do
// not establish a solicitation. Only explicitly commercial records enter.
import {findCity} from '../public/markets.js'

const marin='https://data.marincounty.gov/resource/mkbn-caye.json'
const sf='https://data.sf.gov/resource/i98e-djp9.json'
const sj='https://data.sanjoseca.gov/api/public/catalog/resources/01a2587e-73a3-7115-a05e-75d0f16f4692/download?format=csv'
const sjpublic='https://data.sanjoseca.gov/dataset/last-30-days-building-permits'
const cityWorks='https://geo.sanjoseca.gov/server/rest/services/OPN/OPN_OpenDataService/MapServer/534'
const contactFile='https://data.sf.gov/resource/3pee-9qhc.json'
const query=(base,fields,filter,sort,limit)=>base+'?'+new URLSearchParams({$select:fields,$where:filter,$order:sort,$limit:limit})
const marinDays=90
const sfIndex=query(sf,'permit_number,record_id,street_number,street_name,street_suffix,description,status,status_date,filed_date,estimated_cost,existing_use,proposed_use,proposed_units,location,data_as_of',
 "status in ('filed','approved','issued','plancheck') AND filed_date IS NOT NULL AND primary_address_flag='Y' AND location IS NOT NULL AND estimated_cost::number >= 500000 AND proposed_use NOT IN ('1 family dwelling','2 family dwelling')",
 'filed_date DESC,record_id DESC',400)
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',dateStyle:'short'})
// The county publishes floating calendar dates. Start from the Pacific date
// and shift whole calendar days, so neither DST nor a UTC midnight moves the
// filter. Rebuild at each scan and enforce the same window again in marinFiles.
export function marinIndex(now){
 const today=Date.parse(day.format(now))
 const bound=n=>new Date(today+n*86400000).toISOString().slice(0,-1)
 return query(marin,'permit_tracking_id,issued_date,received_date,address,city_town,construction_value,construction,description,contractor,most_recent_issued_received_date,latitude,longitude,type_permit',
  "type_permit='COMMERCIAL' AND construction_value >= 10000 AND most_recent_issued_received_date >= '"+bound(1-marinDays)+"' AND most_recent_issued_received_date < '"+bound(1)+"'",
  'most_recent_issued_received_date DESC,permit_tracking_id DESC',350)
}
const dollars=new Intl.NumberFormat('en-US',{currency:'USD',style:'currency',maximumFractionDigits:0})
const date=v=>typeof v==='string'?v.slice(0,10):''
function recent(v,now,days=90){
 const d=date(v)
 return /^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d&&
 d<=day.format(now)&&d>new Date(Date.parse(day.format(now))-days*86400000).toISOString().slice(0,10)
}
const check=b=>{if(!b)throw Error('Source format changed or unavailable')}
const clean=(s,n=220)=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&(?:amp|nbsp|ndash|rsquo|quot|#160);/gi,' ')
 .replace(/[\x00-\x1f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,n)
const prose=s=>clean(s).replace(/\b(?:contact|call|cell|phone|email|e-mail|applicant)\s*[:#]?.*$/i,'').replace(/\S+@\S+|(?:\(?\d{3}\)?[. -]?)?\d{3}[-. ]\d{4}\b/g,'').trim()
const unsuitable=s=>/\b(?:single[- ]family|duplex|single dwelling|sfd|adu|residence only|residential home|withdrawn|cancel(?:l)?ed|expired|void|superseded|denied|permit extension|permit renewal|permit to complete|work completed|work already done|as[- ]built|legalize|revision to|revis(?:ion|e) only|no (?:construction|physical work|work)|administrative only|submittal only)\b/i.test(s)
const org=s=>{
 const value=clean(s,125)
 if(!value||/owner.?builder|homeowner|[<>@]|\d{3}[- ]\d{4}/i.test(value))return ''
 const firm=value.match(/^(.+?\b(?:llc|l\.l\.c|incorporated|inc|corp|corporation|company|ltd|llp|lp|limited)\b\.?)/i)?.[1]
 return firm||(/\b(?:construction|builders|contractors|contracting|engineering|mechanical|roofing|electric|plumbing|masonry|systems|steel|solutions|architects|architecture)(?: co\.?)?$/i.test(value)&&!value.includes('  ')?value:'')
}
const contractor=(name,url)=>org(name)?[{name:org(name),role:'Contractor on permit',source:url}]:[]
const label=s=>clean(s).toLowerCase().replace(/\b\w/g,m=>m.toUpperCase()).replace(/\b(?:Hwy|Us|Ca|Blvd|St|Rd|Dr|Ave|Ln|Way|Ct)\b/g,m=>['Us','Ca'].includes(m)?m.toUpperCase():m)
const file=(s,n=100)=>clean(s,n).replace(/[<>]/g,'')
const activeValue=n=>Number.isFinite(+n)&&+n>0&&+n<1e10
function grouped(list){
 const groups=new Map()
 for(const d of list){
  const site=d.city+'|'+d.address.toLowerCase().replace(/[^a-z0-9]/g,'')
  if(!groups.has(site))groups.set(site,new Map())
  groups.get(site).set(d.ref,d)
 }
 return [...groups.values()].map(pack=>{
  const [v,...related]=[...pack.values()].sort((a,b)=>b.day.localeCompare(a.day)||b.value-a.value||a.ref.localeCompare(b.ref))
  const note=related.length?' '+related.length+' additional filing'+(related.length===1?'':'s')+' at this address.':''
  const summary=v.note+' · '+v.day+' · '+dollars.format(v.value)+' permit valuation. '+v.scope+note
  return {...v,uid:v.ref,permit:true,summary,documents:related.slice(0,5).map(r=>({label:'Same site · '+r.ref,url:r.url}))}
 })
}
function marinFiles(body,{now}){
 const rows=JSON.parse(body)
 check(Array.isArray(rows)&&rows.length&&rows.some(r=>r.permit_tracking_id&&r.type_permit==='COMMERCIAL'))
 const list=[]
 for(const r of rows){
  const ref=r.permit_tracking_id,city=findCity(r.city_town),value=+r.construction_value,changed=r.most_recent_issued_received_date
  if(!/^[A-Z]?\d{4,10}$/.test(ref)||r.type_permit!=='COMMERCIAL'||city?.region!=='north'||!recent(changed,now,marinDays)||!activeValue(value)||value<10000)continue
  const issued=!!r.issued_date
  if(!recent(issued?r.issued_date:r.received_date,now,marinDays))continue
  const address=label(clean(r.address).split(',')[0].replace(/^(100 COMMODORE WEBSTER DR)\b.*/i,'$1'))
  const scope=prose(r.description||r.construction).replace(/^[\s()\d.;]+/,'')
  if(!/^\d+\s/.test(address)||!scope||unsuitable(scope))continue
  const url=marin+'?permit_tracking_id='+ref
  const lat=+r.latitude,lng=+r.longitude
  const geo=lat>=37.8&&lat<38.34&&lng>=-123.07&&lng< -122.38?{lat,lng}:{}
  const first=scope.split(/[.;]/)[0].trim()
  const title=first.length>80?first.slice(0,80).replace(/\s+\S*$/,'')+'…':first
  list.push({ref,city:city.name,market:'north',address,url,...geo,value,day:date(changed),scope,
   phase:issued?'Permit issued':'Permit review',team:contractor(r.contractor,url),
   note:issued?'Marin County issued a commercial permit':'Marin County received an application',
   title:(title.length<10?'Commercial permit':title)+' · '+address})
 }
 return grouped(list)
}
const uses=new Map(Object.entries({
 office:'Office',apartments:'Multifamily','food/beverage hndlng':'Food service','clinics-medic/dental':'Medical office',
 'retail sales':'Retail','tourist hotel/motel':'Hotel','prkng garage/public':'Public garage','recreation bldg':'Recreation',
 'lending institution':'Bank',school:'School','warehouse,no frnitur':'Warehouse','health studios & gym':'Fitness',
 manufacturing:'Manufacturing','auto repairs':'Auto repair',club:'Club','filling/service stn':'Service station',hospital:'Hospital',
 'day care home gt 12':'Childcare','theater':'Theater','public assmbly other':'Public assembly',wholesale:'Wholesale'
}))
function sfFiles(body,{now}){
 const rows=JSON.parse(body)
 check(Array.isArray(rows)&&rows.length&&rows.some(r=>r.permit_number&&r.filed_date&&r.record_id))
 const list=[]
 for(const r of rows){
  const ref=r.permit_number,use=uses.get(r.proposed_use),value=+r.estimated_cost
  if(!/^\d{12}$/.test(ref)||!use||!recent(r.filed_date,now)||!activeValue(value)||value<500000||
    !['filed','approved','issued','plancheck'].includes(r.status)||use==='Multifamily'&&!(+r.proposed_units>=5))continue
  const scope=prose(r.description),address=[r.street_number,r.street_name,r.street_suffix].filter(Boolean).map(s=>file(s,60)).join(' ')
  if(!/^\d+\s+\w/.test(address)||!scope||unsuitable(scope)||r.location?.type!=='Point')continue
  const [lng,lat]=r.location.coordinates||[]
  if(!(lat>=37.7&&lat<=37.84&&lng>=-122.53&&lng< -122.34))continue
  const issued=r.status==='issued'
  list.push({ref,city:'San Francisco',market:'peninsula',address,lat,lng,url:sf+'?permit_number='+ref,value,day:date(r.filed_date),scope,
    phase:issued?'Permit issued':'Permit review',note:'Permit status · '+r.status+' · filed',team:[],
    title:use+' · '+address})
 }
 return grouped(list)
}
// Read just organization names for the current permit identifiers, never a
// person's address, license number, phone, or individual applicant details.
export async function sfTeams(records,read){
 const permits=new Map(records.filter(r=>/^\d{12}$/.test(r.ref)).map(r=>[r.ref,r]))
 const ids=[...permits.keys()].sort()
 const batches=[]
 for(let i=0;i<ids.length;i+=60)batches.push(ids.slice(i,i+60))
 await Promise.all(batches.slice(0,4).map(async batch=>{
  const url=query(contactFile,'permit_number,firm_name,role,from_date,to_date',
    "firm_name IS NOT NULL AND to_date IS NULL AND role in ('contractor','architect','engineer') AND permit_number IN ("+
    batch.map(id=>"'"+id+"'").join(',')+')','permit_number,role,firm_name',700)
  try{
   const data=JSON.parse(await read(url))
   check(Array.isArray(data)&&data.length<700)
   for(const entry of data){
    const ref=entry.permit_number,row=permits.get(ref)
    if(!batch.includes(ref)||!row||entry.to_date||!['contractor','architect','engineer'].includes(entry.role))continue
    const name=org(entry.firm_name),role=entry.role[0].toUpperCase()+entry.role.slice(1)+' on permit'
    if(!name||row.team.length>=6||row.team.some(c=>c.name===name&&c.role===role))continue
    row.team.push({name,role,source:contactFile+'?'+new URLSearchParams({permit_number:ref,$select:'permit_number,firm_name,role,from_date,to_date'})})
   }
  }catch{for(const ref of batch)permits.get(ref).permitTeamsUnavailable=true}
 }))
}

// The city publishes a CSV with embedded commas and quoted line breaks.
// Reject a partial row or a shifted header rather than pairing an address
// with a different contractor or valuation.
function csv(body){
 const out=[]
 let quoted=false,field='',row=[]
 for(let i=0;i<body.length;i++){
  const c=body[i]
  if(c==='"'){
   if(quoted&&body[i+1]==='"'){field+='"';i++}
   else quoted=!quoted
  }else if(!quoted&&(c===','||c==='\n')){
   row.push(field.trim());field=''
   if(c==='\n'){if(row.length>1)out.push(row);row=[]}
  }else field+=c
 }
 check(!quoted)
 if(row.length){row.push(field.trim());out.push(row)}
 const names=out.shift()
 check(names?.includes('FOLDERNUMBER')&&names.includes('FOLDERDESC')&&names.includes('ISSUEDATE')&&names.includes('FINALDATE')&&names.includes('gx_location')&&names.includes('CONTRACTOR')&&out.length)
 return out.map(values=>{
  check(values.length===names.length)
  return Object.fromEntries(values.map((v,i)=>[names[i],v]))
 })
}
function sjFiles(body,{now}){
 const list=[]
 for(const r of csv(body)){
  if(r.FOLDERDESC!=='Commercial/Industrial'||r.Status!=='30'||r.FINALDATE||!/^20\d\d-\d{5,9}-CI$/.test(r.FOLDERNUMBER))continue
  const dateParts=r.ISSUEDATE.match(/^(\d\d?)\/(\d\d?)\/(20\d\d)\b/)
  if(!dateParts)continue
  const at=dateParts[3]+'-'+dateParts[1].padStart(2,'0')+'-'+dateParts[2].padStart(2,'0')
  const value=+r.PERMITVALUATION
  if(!recent(at,now,31)||!activeValue(value)||value<100000||!/,\s*SAN JOSE CA\b/i.test(r.gx_location))continue
  const address=label(r.gx_location.split(',')[0])
  if(!/^[1-9]\d*\s+/.test(address))continue
  const ref=r.FOLDERNUMBER
  const scope=prose(r.FOLDERNAME.replace(/\((?:ST[A-Z]+|[BEPM ]+(?:100%)?)\)/g,'')).replace(/^(?:SRP|STAR) /,'')
  if(unsuitable(scope)||!/^(?:ReRoof|Tenant Improvement|Additions\/Alterations|New Construction|Demolition)$/i.test(r.WORKDESCRIPTION))continue
  const type=file(r.SUBTYPEDESCRIPTION,50)||'Commercial'
  list.push({ref,city:'San Jose',market:'south',address,url:sjpublic,value,day:at,
   scope:r.WORKDESCRIPTION+'. '+scope+' Search the city CSV for '+ref+'.',team:contractor(r.CONTRACTOR,sjpublic),
   phase:'Permit issued',note:'Commercial permit issued',title:type+' · '+address})
 }
 return grouped(list)
}
function sjDesign(body,{now}){
 const data=JSON.parse(body)
 check(!data.error&&!data.exceededTransferLimit&&data.geometryType==='esriGeometryPoint'&&data.spatialReference?.wkid===4326&&Array.isArray(data.features)&&data.features.length&&data.features[0].attributes?.PRJID)
 const found=new Map()
 for(const {attributes:r,geometry:g} of data.features){
  if(!r||!['Phase III - Design','Phase I - Project Feasibility'].includes(r.PHASE)||!/^\d{3,8}$/.test(r.PRJID)||
    !Number.isFinite(r.LASTREVIEWEDUTC)||r.LASTREVIEWEDUTC>now||now-r.LASTREVIEWEDUTC>120*86400000||
    !(g?.y>37.1&&g.y<37.55&&g.x> -122.1&&g.x< -121.57))continue
  const note=prose(r.CURRENTSTATUS),title=clean(r.PRJNAME,150)
  if(!note||!title||/^(?:REVIEW|ADMIN):|support services|condition assessment|feasibility study/i.test(title)||/\b(?:awarded|cancelled|canceled|rejected|on hold|suspended|no longer|closed|inactive|postponed|construction (?:is )?(?:underway|complete)|bids? (?:were |was )?opened|closeout|complete[sd]? construction)\b/i.test(note))continue
  const ref=r.PRJID,url=cityWorks+'/query?where=PRJID%3D%27'+ref+'%27&outFields=PRJID,PRJNAME,PHASE,DESCRIPTION,CURRENTSTATUS,LASTREVIEWEDUTC,DIVISION&returnGeometry=false&f=html'
  const address=clean(r.LOCATION).split(/https?:|, San Jose/i)[0].trim()
  const phase=r.PHASE.includes('Design')?'Design':'Planning'
  const row={uid:ref,ref,market:'south',city:'San Jose',lat:g.y,lng:g.x,title,phase,url,
   address:address.length<105?address:'',summary:'City review · '+day.format(r.LASTREVIEWEDUTC)+'. '+note+' '+prose(r.DESCRIPTION).slice(0,142)+' Verify the procurement phase before pricing.'}
  if(!found.has(ref))found.set(ref,row)
  else if(found.get(ref).address!==row.address)Object.assign(found.get(ref),{address:'Multiple sites',lng:null,lat:null})
 }
 return [...found.values()]
}

export const bayProjects=[
 ['marinpermit','Marin County · commercial building permits',marin,'Marin County','Marin County',marinFiles],
 ['sfpermit','DataSF · commercial and multifamily permits',sfIndex,'San Francisco Department of Building Inspection','San Francisco',sfFiles],
 ['sjpermit','San José · recent commercial permits',sj,'City of San José','San Jose',sjFiles],
 ['sjdesign','San José · capital projects in design',cityWorks+'/query?where=1%3D1&outFields=*&outSR=4326&f=json','City of San José','San Jose',sjDesign]
]
