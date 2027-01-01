// Contractor leads and project documents provide context for the owner clock.
// A plan holder, an estimator or a site visitor is not a request for pricing.
import {createHash} from 'node:crypto'

// No new reviewable quote time was published by these rosters.
export const northContractors=[]
export const northContractorEvidence=[]
const bpx='https://www.bpxplanroom.com'
const scp='https://sonomacleanpower.org/solicitations-business-opportunities'
const visit='https://sonomacleanpower.org/uploads/documents/Site-Visit-List-of-Attendees.pdf'
const overaa='https://www.overaa.com/subcontractor-bids/sasm-gravity-thickener-improvement-project/'
const city='https://www.cityofsebastopol.gov/contractors-consultants/'
const docRoot='https://www.cityofsebastopol.gov/wp-content/uploads/2026/12/'
const generators=[
 ['2025-06_AddNo1_2026-12-15_Final_r2.pdf','Addendum 1 · walk and license classes','688633e0bcc6fac6307989d9c5e9af9913878594d8e3976c7cb7c93e55076c2c'],
 ['2025-06_AddNo2_2026-12-21_Final_r2.pdf','Addendum 2 · revised E501 and questions','38388ae712dd904c02da763ff62e1fea11941df166971aef4ca16f35e69d141d']
]
const clean=s=>s.replace(/<!--[\s\S]*?-->|<(script|style|del|s|strike|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
const text=s=>s.replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/&amp;/gi,'&').replace(/&#0*39;/g,"'").replace(/\s+/g,' ').trim()
const stopped=/\b(?:bid(?:ding)? closed|cancelled|canceled|withdrawn|superseded|postponed|suspended|on hold|awarded to)\b/i
const need=x=>{if(!x)throw Error('Project evidence changed or unavailable')}
function evidence(key,name,url,agency,place,parse){
 northContractorEvidence.push([key,name,url,agency,place,(body,ctx,bytes)=>{
  need(ctx.url===url&&typeof body==='string'&&body.length<=2500000)
  const result=parse(body,ctx,bytes)
  return result?[{...result,joinTo:'north-contractors',id:key,url}]:[]
 }])
}
function pdf(key,name,url,agency,place,hash){
 evidence(key,name,url,agency,place,(body,ctx,bytes)=>{
  need(Buffer.isBuffer(bytes)&&bytes.subarray(0,5).toString()==='%PDF-'&&createHash('sha256').update(bytes).digest('hex')===hash)
  return {reviewed:true}
 })
}
function document(row,url,label){
 const docs=row.documents??=[]
 if(!docs.some(d=>d.url===url))docs.push({url,label})
}
function contact(row,company,person,role,source,email='',phone='',extra={}){
 const list=row.people??=[]
 if(!list.some(c=>c.company===company&&c.person===person))list.push({company,person,role,source,...(email?{email}:{}),...(phone?{phone}:{}),...extra})
}
const live=(row,now)=>row?.ownerBid&&!row.invitation&&!row.stale&&!row.disputed&&!row.disposition&&Date.parse(row.deadline)>now

// The public details pages link to the corresponding project-specific roster.
// Limit publication to reviewed contractors, never exchanges or lead brokers.
const boards=[
 {
  key:'nbtam',code:'2367',slug:'tcsd-sewer-improvement-project-phase-g',ref:'TCSD 9279',
  title:'TCSD-Sewer Improvement Project – Phase G',city:'Mill Valley',agency:'Tamalpais Community Services District',
  route:['Nute Engineering','Pippin Cavagnaro','Project engineer','pippin.c@nute-engr.com','415-453-4480 x203'],
  file:'26082',label:'District bid notice · Phase G',estimate:'$840,000',base:true,
  firms:['APB General Engineering','Argonaut Constructors','Glosage Engineering, Inc.','Hardiman Construction/Trenchless Titan',
   'KJ Woods','Kerex Engineering Inc.','Precision Engineering, Inc.','Ranger Pipelines Incorporated','Site Work Solutions','Westland Contractors, Inc']
 },
 {
  key:'nbnfp',code:'2374',slug:'nfpd-fire-station-62-sewer-connection',ref:'NFPD 62',
  title:'NFPD Fire Station 62 Sewer Connection',city:'Novato',agency:'Novato Fire Protection District',
  route:['Nute Engineering','Mark Wilson','Bid questions · engineer','m.wilson@nute-engr.com','415-453-4480 x 208'],
  file:'26126',label:'Bid notice · mandatory site visit',estimate:'$961,000',
  firms:['Ghilotti Bros., Inc.','Glosage Engineering, Inc.','JMB Construction,Inc.','Kerex Engineering Inc.',
   'McGuire and Hester','W. R. Forde Associates, Inc.']
 },
 {
  key:'nbfrank',code:'2371',slug:'rfp-franklin-recreation-center-park-renovations-project',ref:'GVRD · Franklin',
  title:'RFP - Franklin Recreation Center Park Renovations Project',city:'Vallejo',agency:'Greater Vallejo Recreation District',
  route:['GVRD','Chris Andrade','District bid contact','ProjectBids@gvrd.org',''],
  file:'26256',label:'December 29 mandatory meeting · sign-in sheet',
  firms:['American Sports Construction Inc.','Best Construction Inc','E1 ENGINEERING INC',
   'EMTS, Inc. dba Elite Maintenance and Tree Service','Marina Landscape, Inc.','Martin Brothers Construction','McGuire and Hester',
   'Minerva Construction, Inc','O.C. Jones & Sons, Inc.','Pisor Fence Division Inc','TD Sports Group','The Professional Tree Care Co.','pierce electric inc']
 },
 {
  key:'nbamc',code:'2335',slug:'2026-sewer-rehabilitation-project',ref:'WW20-0100',
  title:'2026 Sewer Rehabilitation Project',city:'American Canyon',agency:'City of American Canyon',host:'https://www.amcanplanroom.com',
  route:['City of American Canyon','Ron Ranada','City bid contact','RRanada@americancanyon.gov','707-647-4559'],
  file:'25834',label:'Notice to bidders · WW20-0100',estimate:'$2,300,000'
 }
].map(b=>{
 const host=b.host||bpx
 const url=host+'/projects/'+b.code+'/details/'+b.slug
 return {...b,url,register:url.replace('/details/','/plan-holders/'),path:'/preview/document/'+b.code+'/'+b.file}
})

for(const b of boards.filter(b=>b.firms)){
 evidence('nh'+b.code,b.city+' · '+b.ref+' plan holders',b.register,b.agency,b.city,(body)=>{
  const html=clean(body),page=text(html)
  need(page.includes(b.title+' :: Plan Holders :: BPX Printing & Graphics')&&html.includes('href="'+b.url+'"')&&html.includes('class="company"'))
  if(stopped.test(page))return
  const group=new Set(),holders=[]
  for(const [,block] of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
   const cells=[...block.matchAll(/<td\b[^>]*class="(company|contact)"[^>]*>([\s\S]*?)<\/td>/gi)]
   if(cells.length!==2||cells[0][1]!=='company'||cells[1][1]!=='contact')continue
   const [name,person]=cells.map(c=>text(c[2].match(/<strong>([^<]{1,160})<\/strong>/i)?.[1]||''))
   if(!b.firms.includes(name)||!/^\p{L}[\p{L}.'’-]*(?: [\p{L}.'’-]+){1,5}$/u.test(person)||
     /\b(?:Madrid|estimating|bidder|office|sales|department|manager|division|team)\b/i.test(person))continue
   const tel=text(cells[1][2]).match(/\bTel:\s*([()+\d. -]+)(?=Fax:|$)/i)?.[1]||''
   const digits=tel.replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'')
   if(!/^[2-9]\d{2}[2-9]\d{6}$/.test(digits)||/^(\d)\1{9}$/.test(digits)||group.has(name))continue
   const role=text(cells[1][2].match(/class="op-7[^"]*">([^<]{1,80})<\/div>/)?.[1]||'')
   const title=/^[\p{L} .,&/-]{2,75}$/u.test(role)?role:''
   group.add(name)
   holders.push({name,person,title,phone:digits.replace(/(\d{3})(\d{3})(\d{4})/,'$1-$2-$3'),source:b.register})
  }
  holders.sort((a,b)=>+/(?:estim|bid)/i.test(b.title)- +/(?:estim|bid)/i.test(a.title))
  return {listing:holders}
 })
}

// This runs on the original owner page, during its existing read.
export function northContactDetails(row,body,ctx){
 if(!live(row,ctx.now)||row.url!==ctx.url||typeof body!=='string')return row
 if(ctx.key==='nbscp'&&row.url===scp&&row.ref==='FIGR BESS'){
  const first=clean(body).split('REQUEST FOR QUALIFICATIONS/PROPOSALS')[0]
  const s=text(first)
  if(s.includes('Director of Capital Projects and Engineering, at projects@sonomacleanpower.org'))
   contact(row,'Sonoma Clean Power','','Capital projects and engineering · project questions',scp,'projects@sonomacleanpower.org')
  for(const [file,label] of [['Notice-Inviting-Bids-Contract-Documents-and-Specifications-FIGR-BESS-For-Grid-Resilience.pdf','Contract and BESS specifications'],['Existing-Solar-PV-Drawings-FIGR.pdf','Existing rooftop solar drawings']]){
   const url='https://sonomacleanpower.org/uploads/documents/'+file
   if(first.includes('href="'+url+'"'))document(row,url,label)
  }
  if(first.includes('href="'+visit+'"')&&s.includes('Site Visit- List of Attendees')&&s.includes('December 15, 2026'))
   document(row,visit,'December 15 mandatory site visit · attendees')
  return row
 }
 const b=boards.find(p=>p.key===ctx.key&&p.ref===row.ref&&p.url===row.url&&p.city===row.city&&p.agency===row.agency)
 if(!b)return row
 const html=clean(body),s=text(html)
 if(!s.includes(b.title)||!s.includes('Status Accepting Bids')||stopped.test(s))return row
 const [company,person,role,email,phone]=b.route
 if(s.includes(['Company & Contacts',company,person,phone,email,'Location'].filter(Boolean).join(' ')))
  contact(row,company,person,role,row.url,email,phone)
 if(b.estimate&&s.includes('Estimate')&&s.includes(b.estimate))row.estimate=b.estimate+(b.base?' base bid':'')
 if(!html.includes('href="'+b.path+'"'))return row
 const url=new URL(b.path,row.url).href
 document(row,url,b.label)
 if(b.key==='nbnfp'&&Date.parse(row.deadline)===Date.parse('2027-02-04T15:00:00-08:00')){
  row.walk='2027-01-07T10:00:00-08:00'
  row.requiresWalk=true
  row.eligibility='Mandatory site visit for bidders at Station 62, 450 Atherton Ave. Confirm the prime attended before pricing. See the district notice.'
 }
 if(b.key==='nbfrank'&&s.includes('Prebid Date 12/29/26 9:00am')&&s.includes('PreBid Mtg Sign-in 12.29.26.pdf')){
  row.walk='2026-12-29T09:00:00-08:00'
  row.requiresWalk=true
  row.eligibility='Compare the bidding team against the mandatory sign-in sheet. Plan registration alone does not establish eligibility.'
 }
 return row
}

evidence('nhsasm','Overaa · Mill Valley estimator roster',overaa,'Overaa Construction','Mill Valley',body=>{
 const page=text(clean(body))
 need(page.includes('Bid Details for SASM: Gravity Thickener Improvement Project')&&page.includes('Overaa Construction'))
 const part=page.split('Bid Details for ')[1]?.split('C. Overaa & Co.')[0]||''
 if(stopped.test(part)||!part.includes('Owner Sewerage Agency of Southern Marin (SASM) Bid Time 01/13/2027 2:00 pm Description')||
    !part.includes('Location Mill Valley, CA Amount $1,700,000.')||(part.match(/Bid Time/gi)||[]).length!==1||
    /revised|extended|rescheduled|addendum|addenda\s+(?:no|#|\d)/i.test(part))return
 const list=part.split(' Estimator ')[1]?.split(' Bid Walk ')[0]||''
 const staff=[['Anna Stein','annas'],['Danny Holdren','dannyh'],['Larry Etcheverry','larrye']]
 const estimators=staff.filter(([name,user])=>list.includes(name+' 510 234-0926 '+user+'@overaa.com'))
 const register=part.includes('phone request at (415)-453-4480 or by email request to b.dabney@nute-engr.com')&&part.includes('plan holder list to receive addenda')
 const walk=part.includes('mandatory pre-bid conference will be held at 10:00AM on Wednesday, December 2nd, 2026 at 450 Sycamore Avenue')
 if(estimators.length)return {estimators,register,walk}
})

// Check only the named, separately sourced supply request. The other dates
// in CWS's public iframe could be owner openings.
const cws='https://projects.pipelinesuite.com/ehProjects/dspOpenProjects/id/1378/s/p4Am0GGPdJiO2x1EMaFuPjGEG1d3lsYBlBczSxLWDOI/bg/FFFFFF/pb/FFFFFF/h/F1E5C6/ht/17191B/b/D6C9A7/t/17191B'
evidence('nhcws','CWS · San Rafael pricing check',cws,'CWS Construction Group Inc.','San Rafael',(body,ctx)=>{
 if(ctx.now>=Date.parse('2027-01-05T14:00:00-08:00'))return
 const html=clean(body)
 need(text(html).includes('CWS Construction Group Inc. - Upcoming Projects'))
 const jobs=html.split(/<div\b[^>]*class="openProject panel [^"]*"/i).slice(1).filter(s=>s.includes('/projectID/386851/'))
 if(!jobs.length)return
 const page=text(jobs[0])
 return {agrees:jobs.length===1&&page.includes('Marin County Office of Education HVAC Upgrade - 1111 Las Gallinas Ave. San Rafael, CA 94903 Bid Due Date: 1/5/2027 2:00 PM')&&
  (page.match(/Bid Due Date:/gi)||[]).length===1&&!stopped.test(page)&&!/rescheduled|extended|revised|addendum/i.test(page)}
})

// The city labels both hyperlinks "Addendum 1", but the December 21 PDF is
// headed "Addendum No. 2". Bind its pricing guidance to both documents.
evidence('nhsebindex','Sebastopol · police generator register',city,'City of Sebastopol','Sebastopol',body=>{
 const html=clean(body),s=text(html)
 need(s.includes('Active Construction Projects')&&s.includes('Sebastopol'))
 const part=s.split('Police Station Emergency Generator')[1]?.split('Ives Park')[0]||''
 const files=[...html.matchAll(/href="(https:\/\/www\.cityofsebastopol\.gov\/wp-content\/uploads\/[^"]*2025-06_Add[^"]+\.pdf)"/gi)].map(m=>m[1])
 const matches=files.length===2&&generators.every(([file])=>files.includes(docRoot+file))
 const exact=matches&&part.includes('Bid Opening Jan. 11, 2027')&&(part.match(/ADDENDUM\s+\d+/gi)||[]).length===2&&
  !stopped.test(part)&&!/revised|extension|postponed|amended|new bid date/i.test(part)
 return {exact,files:[...new Set(files.filter(u=>/^https:\/\/www\.cityofsebastopol\.gov\/wp-content\/uploads\/20\d\d\/\d\d\/2025-06_AddNo\d+_[\w.-]+\.pdf$/i.test(u)))].slice(0,10)}
})
generators.forEach(([file,label,sha],i)=>pdf('nhseb'+(i+1),'Sebastopol · '+label,docRoot+file,'City of Sebastopol','Sebastopol',sha))
pdf('nhscp','Sonoma Clean Power · Graton site visit',visit,'Sonoma Clean Power','Rohnert Park','022974479c21200e77e43da055ad46b4a6fb23e91e50cebe721729a00284daaa')

// Publicly rendered Napa procurement events carry Pacific time plus UTC.
// The county's published legal notice independently identifies its scope and contact.
const libraryTitle='Yountville Library Improvement Project'
const library='https://www.capublicnotice.com/advert/-notices_1032218'
const napa='https://procurement.opengov.com/portal/embed/countyofnapa/'
const schedule=napa+'calendar'
const projects=napa+'project-list?departmentId=all&limit=300&status=open'
const libraryDeadline='2027-01-19T19:30:00.000Z'
const countyCheck=(key,label,url,parse)=>evidence(key,'Napa County · Yountville library '+label,url,'County of Napa','Yountville',parse)
countyCheck('nhylib','legal notice',library,body=>{
 const page=text(clean(body))
 need(page.includes(libraryTitle+', PW 26-28')&&page.includes('Published in Napa Valley Register')&&page.includes('COL-CA-103299'))
 const pricing=page.match(/BID DEADLINE AND OPENING:/gi)||[]
 if(stopped.test(page)||pricing.length!==1||!page.includes('BID DEADLINE AND OPENING: Tuesday, January 19, 2027, 11:30 am')||
  !page.includes('DEADLINE FOR QUESTIONS: Tuesday, January 12, 2027, 5:00 pm')||
  !page.includes('6516 Washington Street, Yountville')||!page.includes('demolition of a low wall, replacement of existing lighting fixtures, replacement of existing flooring, specialized moving services')||
  !page.includes('procurement and installation of new furniture')||!page.includes("ENGINEER'S ESTIMATE: $200,000")||
  !page.includes('REQUIRED BIDDER LICENSE CLASS: Class B'))return {conflict:true}
 return {reviewed:true,phone:page.includes('Liang Chin Su is the project contact and may be reached at (707) 259- 8376.')}
})
countyCheck('nhyopen','posting',projects,body=>{
 const rows=body.match(/"govProjects":\{"count":\d+,"rows":(\[\{"releaseProjectDate"[^]*?\}\])\}/)
 need(rows)
 const list=JSON.parse(rows[1])
 const matches=list.filter(r=>r.id===331119&&r.financialId==='PW 26-28'&&r.title===libraryTitle&&r.government?.code==='countyofnapa')
 if(!matches.length)return
 const [p]=matches
 need(Array.isArray(p.addendums)&&p.addendums.every(a=>Number.isSafeInteger(a.id)))
 return {open:matches.length===1&&p.status==='open'&&p.isPaused===false&&p.isPrivate===false&&p.proposalDeadline===libraryDeadline,
  amendments:p.addendums.map(a=>a.id)}
})
countyCheck('nhytime','calendar',schedule,body=>{
 need(body.includes('County of Napa')&&body.includes('Procurement Portal'))
 const events=[]
 for(const [json] of body.matchAll(/\{"start":[^{}]{0,1800}"projectId":331119,[^{}]{0,2100}\}/g)){
  const e=JSON.parse(json)
  if(e.path==='/portal/countyofnapa/projects/331119'&&e.projectTitle===libraryTitle&&e.projectStatus==='open'&&
     e.timezone==='America/Los_Angeles'&&!e.allDay&&e.start===e.end)events.push(e)
 }
 const match=title=>events.filter(e=>e.timelineTitle===title)
 const close=match('Response Submission (Bid Opening) Deadline - Required')
 if(!close.length)return
 const name='Pre-Proposal Meeting / Job Walk '
 const exact=(title,stamp)=>match(title).length===1&&match(title)[0].start===stamp
 const visits=exact(name+'Preregistration','2027-01-05T01:00:00.000Z')&&
  exact(name+'Option 1','2027-01-05T18:00:00.000Z')&&exact(name+'Option 2','2027-01-07T18:00:00.000Z')&&
  match(name+'Option 1')[0].isAttendanceRequired===true&&match(name+'Option 1')[0].location==='6516 Washington Street, Yountville, CA 94599'
 return {visits,agrees:close.length===1&&close[0].start===libraryDeadline,
  questions:exact('Question & Substitution Request Submission Deadline','2027-01-13T01:00:00.000Z')}
})

function libraryCheck(row,get,now){
 const current=get('nhyopen'),calendar=get('nhytime'),profile=get('nhylib')
 if(current)document(row,projects,'Napa County · current solicitations and addenda')
 if(calendar)document(row,schedule,'Official walks, substitutions and bid calendar')
 if(current?.amendments.length)row.addenda='OpenGov addenda · '+current.amendments.join(', ')
 if(profile?.conflict||(current&&!current.open)||(calendar&&!calendar.agrees)||((current||calendar)&&Date.parse(row.deadline)!==Date.parse(libraryDeadline))){
  row.deadline=''
  row.disputed=true
  row.stage='Check timing'
  row.summary='Confirm the Yountville library opening and any changes in Napa County’s procurement portal before quoting.'
  return
 }
 if(!current||current.amendments.length)return
 if(profile?.reviewed){
  document(row,library,'Napa County · PW 26-28 scope and contact')
  row.estimate='$200,000'
  row.summary='Owner bid. Separate demolition, flooring, moving and furniture installation. The newspaper also lists lighting fixtures. Verify that scope in OpenGov. Confirm prime licensing, walk attendance and trade cutoff.'
  if(profile.phone)contact(row,'Napa County Public Works','Liang Chin Su','Project contact · county notice',library,'','707-259-8376')
 }
 if(calendar?.questions){
  row.questions='2027-01-12T17:00:00-08:00'
  row.questionsURL=schedule
 }
 if(calendar?.visits){
  row.walkRegistration='2027-01-04T17:00:00-08:00'
  row.walkURL=schedule
  row.walkOptions=['2027-01-05T10:00:00-08:00','2027-01-07T10:00:00-08:00']
  row.summary='Walk preregistration deadline · January 4 at 5 PM Pacific. '+(row.summary||'')
  row.eligibility='Walk options are January 5 and 7 at 10 AM at 6516 Washington St. Verify the mandatory attendance rule and which session the prime attended. Questions and substitutions go through the county.'
  // The platform marks only the first option mandatory. Avoid marking
  // either appointment individually as required when there are two choices.
  row.walk=now<Date.parse('2027-01-05T10:00:00-08:00')?'2027-01-05T10:00:00-08:00':'2027-01-07T10:00:00-08:00'
 }
}

function proof(results){
 const verified=new Map()
 for(const [key,name,url] of northContractorEvidence){
  const sources=results.filter(s=>s.source?.ok&&s.source.name===name&&(!s.source.url||s.source.url===url))
  if(sources.length!==1)continue
  const rows=sources[0].records.filter(e=>e.joinTo==='north-contractors'&&e.id===key&&e.url===url)
  if(rows.length===1)verified.set(key,rows[0])
 }
 return key=>verified.get(key)
}

function generator(row,get){
 const index=get('nhsebindex')
 if(!index)return
 if(!index.exact||!get('nhseb1')||!get('nhseb2')||Date.parse(row.deadline)!==Date.parse('2027-01-11T14:00:00-08:00')){
  row.addenda='Check the city register · '+index.files.length+' linked generator addenda'
  row.summary='Review the Sebastopol generator addenda and confirm the latest opening before pricing. Earlier plans may have changed.'
  for(const url of index.files)document(row,url,'City register · '+url.split('/').pop().slice(8,-4))
  if(!index.exact){row.disputed=true;row.deadline='';row.stage='Check timing'}
  return
 }
 row.estimate='$1,131,187'
 row.walk='2027-01-05T15:00:00-08:00'
 row.requiresWalk=false
 row.addenda='Addenda 1 and 2 · December 15 and 21'
 row.eligibility='Class B and C-10 bidders accepted. Optional walk outside the police station. Sign and return both addenda with the bid.'
 row.summary='Owner bid. Price Blue Star generator supply, fuel after testing and feeder extensions. Keep existing panels A, B, L and E. Use revised E501. Check for Addendum 3 before pricing the screen wall, temporary power allowance, tank and load bank.'
 for(const [file,label] of generators)document(row,docRoot+file,label)
 contact(row,'City of Sebastopol','','Public Works · project documents',docRoot+generators[1][0],'engineering@cityofsebastopol.gov','707-823-5883')
}
export function reconcileNorthContractors(records,results,now=Date.now()){
 const get=proof(results)
 for(const row of records){
  if(row.invitation&&row.id?.startsWith('ads67971-')&&row.ref==='MCOE · equipment'&&row.city==='San Rafael'&&!row.disputed&&!row.stale&&get('nhcws')){
   if(!get('nhcws').agrees||Date.parse(row.deadline)!==Date.parse('2027-01-05T14:00:00-08:00')){
    row.disputed=true
    row.deadline=''
    row.stage='Check timing'
    row.rule='Confirm the revised supply cutoff with CWS.'
    row.summary='The CWS schedule and the published equipment request need a timing check.'
   }else document(row,'https://cwsconstructiongroup.com/planroom/','CWS bid list · matching project and time')
  }
  if(!live(row,now))continue
  if(row.ref==='Dodge 202600495060'&&row.agency==='County of Napa'&&row.city==='Yountville'){
   libraryCheck(row,get,now)
   continue
  }
  const b=boards.find(p=>p.firms&&row.url===p.url&&row.agency===p.agency&&row.ref===p.ref&&row.city===p.city)
  if(b&&row.documents?.some(d=>d.url===b.register)){
   const roster=get('nh'+b.code)
   if(roster)row.holders=roster.listing
  }
  if(row.ref==='Dodge 202600478731'&&row.city==='Mill Valley'&&row.agency==='Sewerage Agency of Southern Marin'&&
    Date.parse(row.deadline)===Date.parse('2027-01-13T14:00:00-08:00')&&get('nhsasm')){
   const e=get('nhsasm')
   row.estimate='$1,700,000 · Overaa listing'
   document(row,overaa,'Overaa estimators and plan registration')
   for(const [name,user] of e.estimators)contact(row,'Overaa Construction',name,'Estimator · confirm trade pricing time',overaa,user+'@overaa.com','510-234-0926',{contractor:true})
   if(e.register)contact(row,'Nute Engineering','','Plans and addenda registration',overaa,'b.dabney@nute-engr.com','415-453-4480')
   if(e.walk){
    row.requiresWalk=true
    row.walk='2026-12-02T10:00:00-08:00'
    row.eligibility='Verify prime attendance at the December 2 mandatory conference. Ask Overaa for its trade cutoff before pricing.'
   }
  }
  if(row.ref==='Dodge 202600489178'&&row.city==='Sebastopol'&&row.agency==='City of Sebastopol'&&row.documents?.some(d=>d.url===city))generator(row,get)
  if(row.url===scp&&row.ref==='FIGR BESS'&&row.documents?.some(d=>d.url===visit)&&get('nhscp')){
   row.walk='2026-12-15T13:00:00-08:00'
   row.requiresWalk=true
   // Only legible commercial numbers on the sign-in sheet. The sign-in
   // confirms attendance, not intent, prequalification or a trade opening.
   for(const [company,phone] of [['Sonoma Marin Electric','707-396-1147'],['SCC Electric Inc.','415-209-0229'],['Westcoast Solar','707-664-6450']]){
    contact(row,company,'','Mandatory visit attendee · confirm bidding intent',visit,'',phone,{walkAttendee:true,contractor:true,note:'The firm signed in on December 15. Ask whether it plans to bid and what pricing it needs.'})
   }
  }
 }
}
