// Owner calendars. No entry here creates a solicitation to subcontractors.
// Date-only records remain unscheduled, even if an older source has a time.
const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',dateStyle:'short',timeStyle:'medium'})
function localDate(raw){
 const m=raw.match(/^(?:(\d{1,2})\/(\d{1,2})\/(20\d\d|\d\d)|([A-Za-z]+) (\d{1,2}), (20\d\d)) (\d{1,2}):([0-5]\d)\s*([ap])m$/i)
 if(!m||+m[7]<1||+m[7]>12)return {}
 const pad=n=>String(n).padStart(2,'0')
 const date=(2000+(+(m[3]||m[6])%100))+'-'+pad(m[1]||month.indexOf(m[4])+1)+'-'+pad(m[2]||m[5])
 const time=pad(+m[7]%12+(m[9].toLowerCase()==='p'?12:0))+':'+m[8]+':00'
 const candidates=['-08:00','-07:00'].map(zone=>date+'T'+time+zone).filter(t=>Number.isFinite(Date.parse(t))&&local.format(Date.parse(t))===date+' '+time)
 return candidates.length===1?{deadline:candidates[0]}:{}
}


const plain=body=>body.replace(/<!--[\s\S]*?-->|<(script|style|svg|del|strike|s|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
 .replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160|#xA0);/gi,' ').replace(/&amp;/gi,'&').replace(/&gt;/gi,'>').replace(/[\s\u00a0]+/g,' ').trim()
const stop=/\b(?:cancelled|canceled|postponed|withdrawn|rejected|bidding closed|no longer accepting|award(?:ed)? to|indefinitely delayed|on hold|suspended)\b/i
const required=v=>{if(!v)throw Error('Source format changed or unavailable')}
const read=(html,ctx)=>{
 required(typeof html==='string'&&html.length<2500000&&typeof ctx.now==='number')
 return plain(html)
}
const month='January February March April May June July August September October November December'.split(' ')
function clock(raw,abbr){
 const {deadline}=localDate(raw)
 if(!deadline||abbr&&abbr!==(deadline.endsWith('-08:00')?'PST':'PDT'))return
 return deadline
}
const fresh=(at,now)=>Date.parse(at)>now&&Date.parse(at)-now<366*86400000
const entry=(ctx,info,deadline)=>{
 if(!fresh(deadline,ctx.now))return []
 const {city,agency,url,key}=ctx
 const market=['Vallejo','Fairfield','Solano County'].includes(city)?'delta':'north'
 return [{uid:key,agency,url,city,market,ownerBid:true,...info,deadline,
  summary:'Owner bid. '+info.summary+' Confirm the latest addenda and any earlier pricing deadline with the bidding contractor.'}]
}
const bpx='https://www.bpxplanroom.com/projects/'
const scopes=[
 ['nbtam','Mill Valley','Tamalpais Community Services District',bpx+'2367/details/tcsd-sewer-improvement-project-phase-g',
  /TCSD-Sewer Improvement Project . Phase G/i,'Tamalpais sewer improvements · Phase G','TCSD 9279',
  'Pipe bursting, laterals, inspection, paving and landscape restoration. Review handling requirements for asbestos cement pipe.'],
 ['nbnfp','Novato','Novato Fire Protection District',bpx+'2374/details/nfpd-fire-station-62-sewer-connection',
  /NFPD Fire Station 62 Sewer Connection/i,'Fire Station 62 sewer connection','NFPD 62',
  'Price the pump station, force main, trenching, controls and pavement restoration. Check the notice for the engineer’s question deadline.'],
 ['nbamc','American Canyon','City of American Canyon','https://www.amcanplanroom.com/projects/2335/details/2026-sewer-rehabilitation-project',
  /2026 Sewer Rehabilitation Project/i,'Sewer rehabilitation along SR 29 and Andrew Road','WW20-0100',
  'Review two pipe-bursting reaches separately. The city describes 2,870 feet of 18-inch replacement and 1,760 feet of 8-inch replacement.'],
 ['nbfrank','Vallejo','Greater Vallejo Recreation District',bpx+'2371/details/rfp-franklin-recreation-center-park-renovations-project',
  /Franklin Recreation Center Park Renovations Project/i,'Franklin Recreation Center park renovation','GVRD · Franklin',
  'Synthetic turf, courts, paving, concrete, utilities and irrigation. Check the December 29 sign-in sheet before assuming eligibility.']
]
const planFeeds=scopes.map(([key,city,agency,url,test,title,ref,summary])=>[
 key,agency+' · '+ref+' plan room',url,agency,city,(html,ctx)=>{
  const s=read(html,ctx)
  required(ctx.url===url&&test.test(s)&&/Plan Holders/i.test(s)&&/\bStatus\b/.test(s))
  if(stop.test(s)||!/Status Accepting Bids/i.test(s))return []
  const dates=[...s.matchAll(/\bBid Date (\d{1,2}\/\d{1,2}\/\d{2,4} \d{1,2}:\d\d\s*[ap]m) Company & Contacts/ig)]
  if(dates.length!==1||/\b(?:new bid date|extension of time|extended to|bid date changed|rescheduled)\b/i.test(s))return []
  if(key==='nbamc'&&(!s.includes('WW20-0100')||!s.includes('2,870')||!s.includes('1,760')))return []
  const deadline=clock(dates[0][1])
  const questions=key==='nbnfp'&&/5:00pm on Thursday, January 28, 2027/i.test(s)?'2027-01-28T17:00:00-08:00':undefined
  const documents=[]
  const log=url.replace('/details/','/addenda/')
  const planholders=url.replace('/details/','/plan-holders/')
  if(html.includes('href="'+new URL(log).pathname+'"')||html.includes('href="'+log+'"'))documents.push({label:'Addenda register',url:log})
  if(html.includes('href="'+planholders+'"'))documents.push({label:'Plan holders',url:planholders})
  return entry(ctx,{title,summary,ref,documents,...(questions&&Date.parse(questions)<Date.parse(deadline)?{questions}:{})},deadline)
 }
])
// Public exchange records expose a date in the location panel and a separate
// time in the owner status. Both must agree. No sub-bid, RFQ or estimated dates.
const exchange=[
 ['sasm','Marin','Mill Valley','Sewerage Agency of Southern Marin','gravity-sludge-thickener-unit-improvements-project-202600478731',
  'Gravity Sludge Thickener Unit Improvements Project','450 Sycamore Ave','Local','Review the wastewater plant’s thickener work and shutdown sequence. The original December bid was extended.'],
 ['srt','Sonoma','Santa Rosa','City of Santa Rosa','phase-2-transit-electrification-202600457747',
  'Phase 2 - Transit Electrification','55 Stony Point Rd','Local','C02507 covers electric vehicle charging at the transit facility. Earlier schedules were extended. Check the current city documents.'],
 ['sra','Sonoma','Santa Rosa','California Military Department','exterior-armory-repairs-santa-rosa-armory-202600497101',
  'Exterior Armory Repairs Santa Rosa Armory','1500 Armory Dr','State','Check building access, exterior repair details and staging against the military department’s IFB 135260.'],
 ['ylib','Napa','Yountville','County of Napa','yountville-library-improvement-project-202600495060',
  'Yountville Library Improvement Project','6516 Washington St','Local','PW 26-28. Verify the mandatory site walk requirement with the prime. County notice lists January 5 and 7 at 10 AM.'],
 ['play','Sonoma','Santa Rosa','City of Santa Rosa','santa-rosa-playground-rubberized-surfacing-replacement-202600506891',
  'Santa Rosa Playground Rubberized Surfacing Replacement','Various Locations','Local','Confirm surface depths, preparation, edge transitions and closures separately for each playground.'],
 ['boil','Sonoma','Santa Rosa','California Department of General Services','boiler-maintenance-202600505458',
  'Boiler Maintenance','50 D St','State','Maintenance contract for the Rattigan State Building. Check service intervals, response times and parts allowances.'],
 ['ada','Sonoma','Santa Rosa','County of Sonoma','ada-ev-parking-stalls-santa-rosa-202600503879',
  'ADA/EV Parking Stalls - Santa Rosa','3880 Brickway Blvd','Local','Confirm prime attendance at the mandatory January 6 walk. Review grading, drainage, flatwork, markings and signs against BLD26-4712.'],
 ['sebp','Sonoma','Sebastopol','City of Sebastopol','police-station-emergency-generator-electrical-improvements-202600489178',
  'Police Station Emergency Generator & Electrical Improvements','6850 Laguna Park Way','Local','Review generator connections, transfer equipment and shutdowns under contract 2025-06. City posted two addenda.'],
 ['eoc','Lake','Lakeport','County of Lake','lake-county-eoc-drainage-improvement-202500354004',
  'Lake County - EOC Drainage Improvement','1375 Hoyt Ave','Local','Check trenching, tie-ins and paving restoration for the emergency operations center.'],
 ['soda','Lake','Lake County','County of Lake','south-main-street-and-soda-bay-road-corridor-improvements-202600440190',
  'South Main Street and Soda Bay Road Corridor Improvements','Various Locations','Local','The December date was extended. Review paving, drainage and traffic control by segment.'],
 ['vmaint','Solano','Vallejo','City of Vallejo','on-call-commercial-building-maintenance-services-iqc-202600497393',
  'On-Call Commercial Building Maintenance Services IQC','555 Santa Clara St','Local','Service contract. Check call-out rates and response coverage. Confirm each work location with the owner.'],
 ['rol','Solano','Fairfield','Local public owner · Fairfield','rolling-hills-pump-station-power-improvements-202500092421',
  'Rolling Hills Pump Station Power Improvements','','Local','Confirm the contracting agency, power isolation, temporary service and commissioning requirements.']
]
const exchanges=exchange.map(([id,county,city,agency,slug,title,address,kind,note])=>{
 const url='https://www.construction.com/projects/'+slug
 return ['nb'+id,'Dodge · '+title,url,agency,city,(html,ctx)=>{
  const s=read(html,ctx)
  required(ctx.url===url&&s.includes('Project Location')&&s.includes('Action Stage')&&s.includes('Service Status'))
  const loc=s.indexOf(title+' Project Location ')
  if(loc<0||!s.slice(Math.max(0,loc-120),loc).includes(county+' County >'))return []
  const details=s.slice(loc+title.length).trim().split(' Publish Date ')
  const part=details[0]
  if(details.length!==2||stop.test(part)||/\b(?:sub ?bids?|results|prequalification|rfq|sources sought)\b/i.test(part))return []
  const location=part.match(/^Project Location (.{1,150}?) Action Stage (?:GC )?Bidding Value [^<>]{1,80}? Bid Date (\d\d)\/(\d\d)\/(20\d\d) Details Contacts /i)
  if(!location||address&&!location[1].startsWith(address+',')||city!=='Lake County'&&!location[1].toLowerCase().endsWith(city.toLowerCase()+', ca'))return []
  const service=part.match(/Service Status (?:Add planholders - )?(?:Bid date extended from [A-Za-z]+ \d{1,2} - )?(?:GC )?Bids to Owner Public - (State|Local) ([A-Za-z]+) (\d\d?) at (\d{1,2}:\d\d [AP]M) \((PST|PDT)\)$/)
  if(!service||service[1]!==kind||month[+location[2]-1]!==service[2]||+location[3]!==+service[3])return []
  const deadline=clock(location.slice(2,5).join('/')+' '+service[4],service[5])
  const data={title,ref:'Dodge '+slug.slice(-12),summary:'Dodge lists the owner time. '+note}
  if(id==='sebp')data.documents=[{label:'City documents and addenda',url:'https://www.cityofsebastopol.gov/contractors-consultants/'}]
  if(id==='srt')data.documents=[{label:'City bid portal',url:'https://www.srcity.org/165/Bids-Proposals'}]
  if(address&&address!=='Various Locations'&&id!=='vmaint')data.address=address+', '+city+', CA'
  return entry(ctx,data,deadline)
 }]
})
const scp='https://sonomacleanpower.org/solicitations-business-opportunities'
function battery(html,ctx){
 const s=read(html,ctx).split('REQUEST FOR QUALIFICATIONS/PROPOSALS')[0]
 required(ctx.url===scp&&/Solicitations & Business Opportunities/i.test(s))
 const title='Federated Indians of Graton Rancheria BESS for Grid Resilience'
 if(!s.includes(title)||!s.includes('4528 Langner Ave, Rohnert Park')||!s.includes('90KWh')||!s.includes('mandatory Pre-Bid Site Visit')||
  !s.includes('December 15, 2026')||stop.test(s)||/addend(?:a|um)|amended|revised|extended to/i.test(s))return []
 const m=s.match(/receive sealed Bids up to but not later than (\d{1,2}:\d\d [ap]m) on [a-z]+, ([a-z]+ \d{1,2}, 20\d\d) ,?\s*according to the clock/i)
 if(!m)return []
 return entry(ctx,{title,ref:'FIGR BESS',address:'4528 Langner Ave, Rohnert Park, CA',
  eligibility:'The December 15 site visit was mandatory. Verify the bidding prime’s attendance.',
  summary:'90 kWh battery storage, control system, backup panel, disconnects and conduit. Verify the prime attended the mandatory December 15 site visit.'},clock(m[2]+' '+m[1]))
}
const dot='https://ccop.dot.ca.gov/onestopshop/4'
function district(html,ctx){
 required(ctx.url===dot&&/data-event-id=/.test(html)&&/Bid Due Date:/.test(html))
 const chunks=html.split(/<div\b(?=[^>]*\bclass=["']project-item\b)/i).slice(1)
 const listings=[]
 const ids=new Set()
 for(const chunk of chunks){
  const ref=chunk.match(/^[^>]*data-event-id="(04A\d{4})"/)?.[1]
  if(!ref)continue
  const body=chunk.split(/<hr\b/i)[0]
  const url='https://caleprocure.ca.gov/event/2660/'+ref
  if(!body.includes('href="'+url+'"')||!body.includes('>'+ref+'</a>'))continue
  if(ids.has(ref))throw Error('Ambiguous district award')
  ids.add(ref)
  const text=plain(body)
  const when=text.match(/Bid Due Date: (\d\d?\/\d\d?\/20\d\d \d\d?:\d\d\s*[ap]m) (PST|PDT) Status: /i)
  const counties=body.match(/<strong>\s*Status:\s*<\/strong>([^]*?)<\/p>\s*<span\b[^>]*>([^]*?)<\/span>/i)
  if(!when||!counties||!['','Advertised'].includes(plain(counties[1]))||stop.test(text))continue
  const places=plain(counties[2]).split(',').map(c=>c.trim())
  if(places.length>9||!places.every(c=>['Sonoma','Marin','Napa','Solano','Alameda','Contra Costa','Santa Clara','San Francisco','San Mateo'].includes(c)))continue
  const north=places.filter(c=>['Marin','Napa','Sonoma'].includes(c))
  if(!north.length&&!places.includes('Solano'))continue
  const raw=plain(body.match(/<strong>([^<]+)<\/strong>\s*<p\b[^>]+class="[^"]*project-description/)?.[1]||'')
  if(!raw||!/repair|construct|painting|planted areas|paving|drainage|fencing|rehabilitat|installation/i.test(raw)||/design services|request for qualifications|engineer(?:s|ing) services/i.test(raw))continue
  const city=north.length===1?north[0]+' County':north.length?'North Bay':'Solano County'
  const title=ref==='04A7689'?'Property maintenance and repairs · certified SB/MB or DVBE only':
   ref==='04A7661'?'Compressor and pressure tank repairs · Alameda, San Francisco and Solano':
   ref==='04A7634'?'Planted area maintenance · Napa County':raw.slice(0,180)
  const deadline=clock(when[1],when[2])
  if(!fresh(deadline,ctx.now))continue
  listings.push({uid:ref,ref,agency:ctx.agency,url,city,title,market:north.length?'north':'delta',ownerBid:true,deadline,
   summary:'Caltrans owner bid. '+places.join(', ')+' '+(places.length===1?'County.':'counties.')+' Verify licensing, any certified-business restrictions and addenda on Cal eProcure. Ask the bidding contractor for its earlier trade time.'})
 }
 return listings
}
const petaluma='https://rfpgo.ai/leads/lynch-creek-trail-crosstown-connector-project-gjdjsg'
function trail(html,ctx){
 const s=read(html,ctx).split('WHAT THEY WANT')[0]
 const title='Lynch Creek Trail Crosstown Connector Project'
 required(ctx.url===petaluma&&s.includes('City of Petaluma')&&s.includes(title))
 // This reviewed notice has one amendment and a completed mandatory walk.
 // A changed deadline or new amendment requires confirmation from the issuer.
 if(stop.test(s)||!s.includes('This RFP has changed once.')||
    !s.includes(title+' PROPOSALS DUE January 13, 2027, 2:00 pm PST')||
    !html.includes('2027-01-13T22:00:00.000Z'))return []
 return entry(ctx,{title,ref:'C14502114',eligibility:'Confirm prime attendance at the December 17 mandatory visit.',
  summary:'Concrete path, lighting, conduit, fencing and accessible ramps. RFPGo lists the owner time. Confirm the mandatory December walk and check the latest city amendment.'},'2027-01-13T14:00:00-08:00')
}
export const northPublic=[...planFeeds,...exchanges,
 ['nbtrail','RFPGo · Petaluma trail closing',petaluma,'City of Petaluma','Petaluma',trail],
 ['nbscp','Sonoma Clean Power · battery storage',scp,'Sonoma Clean Power','Rohnert Park',battery],
 ['nbdot','Caltrans · North Bay district service contracts',dot,'Caltrans','North Bay',district]]
// Only collapse a known match of a date-only listing to an active owner
// notice. Where sources disagree the time is held out of the calendar.
const matches=new Map(Object.entries({
 nbtrail:'0004062spon',nbtam:'4173062spoc',nbnfp:'1183062spoc',nbamc:'0413062spon',nbfrank:'8814062spon',
 nbsasm:'5173062spoc',nbsrt:'9083062spon',nbsra:'1604062spon',nbylib:'1314062spon',
 nbboil:'3124062spon',nbada:'2024062spon',nbsebp:'3704062spon',nbvmaint:'5314062spon',nbscp:'2983062spon'
}))
export function dedupeNorth(records){
 const removed=new Set()
 for(const r of records){
  const slug=matches.get(r.id?.split('-')[0])
  if(!slug||r.stale||r.disputed||!r.deadline||r.invitation)continue
  const match=records.find(x=>x.stage==='Date only'&&x.id?.startsWith('reg')&&
    x.url?.startsWith('https://login.onlineplanservice.com/ca/projects/preview/')&&x.url.endsWith('-'+slug))
  if(!match)continue
  if(match.listedDate!==r.deadline.slice(0,10)){
   r.disputed=true
   r.stage='Check timing'
   r.summary='The exchange and the owner listing show different bid dates. Verify the latest addenda and written time before bidding.'
  }else r.corroborated=match.url
  removed.add(match)
 }
 return records.filter(r=>!removed.has(r))
}
