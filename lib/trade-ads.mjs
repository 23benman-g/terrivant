import {createHash} from 'node:crypto'

// Trade requests are reviewed at the prime/project level. A project or
// owner deadline alone never qualifies. Validate the role, issuer and
// submission instruction together. Unknown edits need a fresh review.
const agencyTime=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',dateStyle:'short',timeStyle:'medium'})
function time(month,day,hour,minute=0){
 const pad=n=>String(+n).padStart(2,'0')
 const wall='2027-'+pad(month)+'-'+pad(day)+'T'+pad(hour)+':'+pad(minute)+':00'
 const candidates=['-08:00','-07:00'].map(z=>wall+z).filter(z=>Number.isFinite(Date.parse(z))&&agencyTime.format(Date.parse(z)).replace(' ','T')===wall)
 return candidates.length===1?candidates[0]:''
}
const jan=(d,h)=>time(1,d,h)
const need=test=>{if(!test)throw Error('Unrecognized invitation')}
const plain=s=>String(s||'').replace(/<!--[\s\S]*?-->|<(script|style|template|s|del|strike)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ')
 .replace(/&(?:nbsp|#160|#xA0);/gi,' ').replace(/&amp;/gi,'&').replace(/&(?:rsquo|apos|#39|#x27);|’/gi,"'").replace(/&quot;/gi,'"').replace(/\s+/g,' ').trim()
const norm=s=>plain(s).toLowerCase().replace(/[^a-z0-9@]+/g,' ').trim()
const closed=/\b(?:cancelled|canceled|withdrawn|rescind(?:ed)?|postponed|closed to bids|no longer accepting|bid(?:ding)? (?:has )?closed|superseded|do not bid|bid date (?:extended|changed)|deadline (?:extended|changed)|submission deadline revised)\b/i
const entries=[]
const types={
 j:['DBE Journal',n=>'https://dbejournal.com/index.php?show_ad='+n,'Find Subcontract Opportunities','Copyright'],
 c:['Compliance News',n=>'https://www.compliancenews.com/trade-journal-detail/1/'+n,'Share on LinkedIn','Back To Trade Journal'],
 s:['Small Business Exchange',n=>'https://www.sbeinc.com/advertising/cms.cfm?fuseaction=classified.detail&classifiedID='+n+'&pageID=52','Media Kit Sub Bid Requests','Email To Friend'],
 n:['NoticeRegistry',n=>'https://www.noticeregistry.com/california/notice/bid-notice-'+n,'','Key points']
}
function reviewed(id,fields,match,opening=''){
 const [publisher,url,start,end]=types[id[0]],link=url(id.slice(1))
 const uid='ad'+id[0]+id.replace(/\D/g,'')
 const channel=publisher+' · '+fields.agency+' · '+fields.ref
 const parse=(html,ctx)=>{
  need(ctx.url===link&&typeof html==='string'&&html.length<=1800000)
  const text=plain(html),from=text.indexOf(start||opening),to=text.indexOf(end,from+1)
  if(closed.test(text)&&from===-1)return []
  need(from!==-1&&to>from&&to-from<32000)
  const body=text.slice(from,to),key=norm(body)
  need(match.slice(0,2).every(s=>key.includes(norm(s))))
  if(closed.test(body.replace(/No Bid may be withdrawn until One Hundred Twenty \(120\) days after the Bid Opening Date/gi,''))||!match.slice(2).every(s=>key.includes(norm(s))))return []
  if(fields.email&&!body.toLowerCase().includes(fields.email.toLowerCase()))return []
  if(!fields.deadline||Date.parse(fields.deadline)<=ctx.now)return []
  return [{uid,...fields}]
 }
 entries.push([uid,channel,link,fields.agency,fields.city,parse])
}

const mh='McGuire and Hester',mhem='estimating@mcguireandhester.com'
const lead='at least 2 hours before the time scheduled for bid opening'
const two='Written quotes are due at least two hours before the published bid opening.'
reviewed('c13713',{
 title:'SFPUC Southeast plant · SEP-7 landscape',city:'San Francisco',agency:mh,ref:'SEP-7 · package 7 V2',
 deadline:jan(19,13),email:mhem,rule:two,
 scope:'Pavers, temporary traffic control, material procurement, trucking and mainline plumbing.',
 eligibility:'The prime requests certified San Francisco LBE participation. Include agency and expiration details.',
 summary:'The package closes at 3 PM. Submit written pricing to McGuire and Hester by 1 PM and separate trucking rates.'
},[mh,'Southeast Water Pollution Control Plant SEP-7','Bid Package #7 V2','01-19-2027 at 03:00 PM','Your quotes must be submitted in writing to this firm '+lead,'Pavers, Traffic Control','Plumbers for Mainline Installation'])

const ghilotti='Ghilotti Construction Company, Inc.'
reviewed('j68751',{
 title:'Coyote Percolation Dam · phase 2',city:'San Jose',agency:ghilotti,ref:'91864011',
 deadline:jan(13,12),email:'KyleMcL@ghilotti.com',rule:'Ghilotti requests quotes by noon on bid day.',
 scope:'Traffic control, bridge removal, excavation, grading, erosion control, rock protection, concrete curb and sidewalk, surveying, trucking and stainless steel fabrication.',
 eligibility:'Certified SBE subcontractors, suppliers and truckers requested. The stated SBE goal is 30%.',
 summary:'Check the estimator’s quantities for the dam and passage structures. Specify equipment, delivery and field installation separately.'
},[ghilotti,'Coyote Percolation Dam','91864011','Bid Date 01/13/2027 at 02:00','Submit quotes by Noon on bid date','Certified SBE subcontractors','CONCRETE CURB & SIDEWALK','stainless steel'])
const flat='Flatiron Dragados Constructors, Inc.',norcal='NORCALBIDS@fdcorp.com'
reviewed('s67911',{
 title:'Coyote Percolation Dam · phase 2',city:'San Jose',agency:flat,ref:'C0720 · 91864011',
 deadline:jan(13,12),email:norcal,rule:'January 13 at noon is the outer cutoff. The estimator warns that quotes received after January 12 may go unreviewed.',
 scope:'Aggregates, electrical, hauling, ready-mix concrete, rebar, sweeping, survey, welding, drainage bypass and erosion control.',
 eligibility:'Target January 12 for review. The solicitation lists a 30% SBE participation goal.',
 summary:'Send pricing by January 12 for review. Confirm the current drawings before costing the bypass and weir work.'
},[flat,'Coyote Percolation Dam Phase 2','91864011','January 13, 2027, at 2:00 PM','Quotes must be received no later than Noon on 01/13/27','QUOTES NOT RECEIVED BY January 12 th , 2027 MAY NOT BE REVIEWED','Electrical, Hauling Services','Bypass Drain'])
reviewed('j68986',{
 title:'Wastewater treatment facility · digester improvements',city:'Burlingame',agency:flat,ref:'86580',
 deadline:jan(21,12),email:norcal,rule:'Flatiron requires pricing by noon, two hours before the owner deadline.',
 scope:'Electrical, HVAC, plumbing, coating, fencing, piling, paving, concrete, steel, masonry, insulation, roofing, instrumentation and controls, shoring and dewatering.',
 eligibility:'DBE and non-DBE firms invited. Include current license and DIR registration details.',
 summary:'Ask for the latest plans and addenda. State the tanks, testing and process interfaces included in your price.'
},[flat,'City of Burlingame','86580','01/21/2027 at 02:00','January 21, 2027, at 2:00 pm','Quotes must be received no later than Noon on 01/21/2027','DBE and NON-DBE','HVAC, Plumbing'])
const andpac='Anderson Pacific Engineering Construction, Inc.'
reviewed('j68959',{
 title:'Wastewater treatment facility · digester improvements',city:'Burlingame',agency:andpac,ref:'86580',
 deadline:jan(21,11),email:'estimating@andpac.com',rule:'The prime lists an 11 AM cutoff for quotes.',
 scope:'Demolition, hazardous materials abatement, excavation, shoring, dewatering, survey, tank cleaning, piping, asphalt paving, site concrete, drainage and fencing.',
 eligibility:'Include the requested CARB statement and evidence of DIR registration. Confirm exceptions to the plans.',
 summary:'Price the demolition and digester conversions separately. Identify dewatering and bypass assumptions before sending the quote.'
},[andpac,'City of Burlingame','86580','01/21/2027 at 02:00','Submit Quotes no later than 11:00 AM on January 21, 2027','hazardous materials abatement','CARB compliance'])
const granite='Granite Construction Company'
reviewed('j68833',{
 title:'Tahoe Cedars water system reconstruction · phase 2',city:'Tahoe City',agency:granite,ref:'GMP 1',
 deadline:jan(12,14),email:'',rule:'Granite publishes one Pacific deadline for all listed work packages.',
 scope:'Tree removal, arborist services, traffic control, trucking, asphalt milling and wildlife biology for water-main replacement.',
 eligibility:'Register for the invitation using Granite’s public notice. Review workforce requirements and SBE or DBE eligibility.',
 summary:'The package area is in El Dorado County. Request the work package through the registration link and return pricing through the invitation.'
},[granite,'Tahoe Cedars','GMP 1','01/12/2027 at 02:00','Bids for all Work Packages are due by January 12th, 2027 at 2:00pm PST','Tree Removal Traffic Control Trucking Asphalt Milling','must register'])
const thompson='Thompson Builders Corporation'
reviewed('c13656',{
 title:'California Health Care Facility · potable water treatment system',city:'Stockton',agency:thompson,ref:'C5613684',
 deadline:jan(7,11),email:'bids@tbcorp.com',rule:'Thompson asks firms to submit directly to its team before 11 AM on bid day.',
 scope:'Concrete forming and reinforcing, metal wall panels, sheet metal, hollow metal doors, gypsum board, concrete flooring, painting, coatings and signage.',
 eligibility:'DVBE outreach. Check registration, bonding and insurance before submitting.',
 summary:'Use the specified material and finish schedules. Send pricing ahead of 11 AM and clearly identify any substitutions.'
},[thompson,'Potable Water Treatment System','C5613684','01-07-2027 at 11:00 AM','Please submit bids to us before 11am on bid day','Metal Wall Panels','Painting and Coating'])
reviewed('s67991',{
 title:'EBMUD effluent meters and Circle regulator replacement',city:'Walnut Creek',agency:'Con-Quest Contractors, Inc.',ref:'EBMUD 2182',
 deadline:jan(12,15),email:'bidday@cqcontractors.com',rule:'Vendor scope letters and quotes are due at 3 PM the day before the January 13 bid.',
 scope:'SWPPP, testing, precast, electrical conduit materials, landscaping, concrete pumping, trucking, surveying, rebar, striping, fencing and traffic control.',
 eligibility:'DBE, MBE, SBE and WBE solicitation. Include registration, license number and applicable certificates.',
 summary:'Submit a scope letter with the quote. Check site-specific delivery and installation requirements across the district.'
},['Con-Quest Contractors','WATER TREATMENT PLANT EFFLUENT METERS','CIRCLE REGULATOR REPLACEMENT','January 13, 2027 at 2:00 P.M.','Vendor scope letters and quotes','no later than January 12 th at 3:00 pm','Concrete Pumping','Roadway Traffic Striping'])
reviewed('s67971',{
 title:'Marin County Office of Education · early HVAC equipment purchase',city:'San Rafael',agency:'CWS Construction Group Inc.',ref:'MCOE · equipment',
 deadline:jan(5,14),email:'estimator@cwsconstructiongroup.com',rule:'CWS sets the due time for this supply-only equipment invitation.',
 scope:'Furnish-only pricing for VRF and split-system HVAC equipment, distribution and factory accessories.',
 eligibility:'Supplier quote only. Verify quantities on M0.2 and M0.3 and note discrepancies.',
 summary:'Compare the CWS takeoff of 6 outdoor units, 11 distribution units and 64 indoor units with the drawings. Exclude labor unless requested.'
},['CWS Construction Group','Marin County Office of Education HVAC Upgrade','furnish-only pricing','Bids Due: January 5, 2027 at 2:00 P.M','6 outdoor units, 11 refrigerant distribution units, 64 indoor units','Please Submit All Proposals To: Charlie Slack'])

reviewed('nnovato-1033334',{
 title:'Lu Sutton and Rancho elementary schools · kitchen upgrades rebid',city:'Novato',agency:'Ridgeview Builders, Inc.',ref:'NUSD · kitchen rebid',
 deadline:jan(19,14),questions:jan(13,14),email:'',rule:'Ridgeview requires emailed proposals by 2 PM on January 19.',
 scope:'Kitchen equipment removal and replacement, wall finishes, fixtures, casework, plumbing, electrical, HVAC and accessible bus drop-off upgrades.',
 eligibility:'Check skilled workforce, registration and bond terms. The notice states a 3% DVBE goal.',
 summary:'Direct all correspondence to Ridgeview. Confirm the estimator address in the bid documents. Price each campus separately and include insurance and warranty costs.'
},['Ridgeview Builders','Lu Sutton Elementary School','Rancho Elementary School','Novato Unified School District','subcontractors and suppliers must submit proposals on or before 2:00pm, Tuesday, January 19, 2027','due by 2:00pm January 13, 2027','plumbing, electrical, and HVAC'],'ADVERTISEMENT RE-BID')
reviewed('nmill-valley-1032553',{
 title:'Mill Valley Middle School · phase 2, increments 1–3',city:'Mill Valley',agency:'FLINT',ref:'MVMS · phase 2',
 deadline:time(2,11,10),walk:jan(12,14),email:'',rule:'FLINT requires its subcontractor bid form through BuildingConnected by 10 AM.',
 scope:'Site demolition, abatement, grading, paving, landscape, steel canopies, utilities, electrical, low voltage, classrooms and library renovations.',
 eligibility:'Check FLINT prequalification and the district’s additional MEP and fire protection requirements. The January 12 conference is optional.',
 summary:'Use the bid form on BuildingConnected. Separate the three increments and coordinate utility runs with the building tie-in limits.'
},['FLINT','Mill Valley Middle School Phase 2','Subcontractor Bid Date: 2/11/2027 @ 10:00 AM','Bid Date and Time: 2/11/2027 @ 10:00 AM','All bids shall be submitted via Building Connected','Non-Mandatory Pre-Bid Date and Time: 1/12/2027 @ 2:00 PM','electrical, and low voltage'],'NOTICE IS HEREBY GIVEN')

const coreURL='https://www.compliancenews.com/assets/outreach_files/13685/1797982214Moellering-Field-Legal-Ad-.pdf'
function core(html,ctx,bytes){
 need(ctx.url===coreURL&&Buffer.isBuffer(bytes)&&bytes.length<500000&&bytes.subarray(0,5).toString()==='%PDF-')
 // Reviewed the two pages, including the quoted time and trade instructions.
 // A different version must be reviewed again before any date is displayed.
 const revision=createHash('sha256').update(bytes).digest('hex')
 const deadline=jan(21,12)
 if(revision!=='7d62a043625cdadd1ffca366c69ca082ed74565be79981b9d58486fb1d2b0001'||Date.parse(deadline)<=ctx.now)return []
 return [{
  uid:'adcore13685',title:'Berkeley Unified · Moellering Field',city:'Berkeley',agency:'CORE Construction',ref:'24-10-009',
  deadline,walk:jan(11,8),questions:jan(13,12),email:'jonnyluna@coreconstruction.com',
  rule:'CORE requests proposals before noon Pacific on January 21 through BuildingConnected or the listed email.',
  scope:'Demolition, survey, earthwork, utilities, asphalt paving, striping, landscaping, sports fields, fences, concrete, painting, fire sprinklers, plumbing, HVAC, electrical, fire alarm and low voltage.',
  eligibility:'Check CORE and district prequalification for your license and the project labor agreement. The January 11 visit is optional.',
  summary:'Bidding is scheduled to open January 4. Separate sports surfaces, field lighting and the new support building. Submit questions by noon on January 13.'
 }]
}
entries.push(['adcore13685','CORE · Moellering Field trade notice',coreURL,'CORE Construction','Berkeley',core])

// The public airport portal exposes open advertisement rows, not just
// dates. Admit trade packages only if the bid instructions independently
// reproduce the ISO clock in local time. No inferred price requests.
const airport='https://procurement.opengov.com/portal/embed/sfoconstruction/project-list?departmentId=all&limit=300&status=open'
function sfo(html,ctx){
 need(ctx.url===airport&&typeof html==='string'&&html.length<2300000)
 const found=html.match(/"govProjects":\{"count":(\d+),"rows":(\[.*?\])\s*[,}]/)
 need(found)
 // Ignore nested arrays inside a row. Stop at the end of the actual list.
 const section=html.slice(html.indexOf(found[0])+found[0].indexOf('['))
 let depth=0,quote=false,end=-1
 for(let i=0;i<section.length;i++){
  const c=section[i]
  if(quote){if(c==='\\')i++;else if(c==='"')quote=false;continue}
  if(c==='"')quote=true
  else if(c==='[')depth++
  else if(c===']'&&--depth===0){end=i+1;break}
 }
 need(end>0)
 const rows=JSON.parse(section.slice(0,end))
 need(rows.length===Number(found[1])&&rows.length<=300)
 const out=[]
 for(const r of rows){
  if(![333193,333200].includes(r.id)||r.status!=='open'||r.isPaused!==false||r.isPrivate!==false||
   r.comingSoon!==false||r.closeOutReason||r.closedSubstatus||r.government?.code!=='sfoconstruction'||
   r.government?.organization?.timezone!=='America/Los_Angeles'||r.template?.title!=='Trade Package Advertisement'||
   r.department?.name!=='Design-Builder'||!Array.isArray(r.addendums)||r.addendums.length)continue
  const roof=r.id===333193,n=roof?'114':'233',desc=plain(r.summary)
  if(r.financialId!=='10071.76 - TP '+n||!/Terminal 3 West Modernization/i.test(r.title)||!desc.includes('TP-'+n)||
    !desc.includes('Turner Construction Company')||!desc.includes('knjohnson@tcco.com')||closed.test(desc)||
    !(roof?/roofing assemblies, insulation, flashings/i:/spray applied fireproofing on designated primary structural steel/i).test(desc))continue
  const lbe=desc.match(/CMD LBE Participation Requirements %\s*:\s*(\d+)%/i)
  if(!lbe||lbe[1] !== (roof?'30':'0'))continue
  const times=[...desc.matchAll(/Trade Package Bid Due Date and Time:\s*(\d\d?)\/(\d\d?)\/2027 by (\d\d?):(\d\d)\s*([AP])M\b/gi)]
  if(times.length!==1||!/^2027-\d\d-\d\dT\d\d:\d\d:00(?:\.000)?Z$/.test(r.proposalDeadline))continue
  const [,month,day,hour,minute,period]=times[0]
  if(+hour<1||+hour>12)continue
  const deadline=time(month,day,+hour%12+(period.toLowerCase()==='p'?12:0),minute)
  if(!deadline||Date.parse(r.proposalDeadline)!==Date.parse(deadline)||Date.parse(deadline)<=ctx.now)continue
  const ref='10071.76 - TP '+n
  if(rows.filter(x=>x.id===r.id||x.financialId===ref).length!==1)continue
  out.push({uid:'adsfo'+n,title:'SFO Terminal 3 West · '+(roof?'east roofing and flashing':'east spray-applied fireproofing'),
   url:'https://procurement.opengov.com/portal/sfoconstruction/projects/'+r.id,
   agency:'Turner Construction Company',city:'San Francisco',ref,deadline,email:'knjohnson@tcco.com',
   rule:'The airport portal closing time matches Turner’s written trade package deadline.',
   scope:roof?'Roofing assemblies, insulation and flashings for the east addition, modifications 3 and 4 and post-security penthouse.':
    'Spray-applied fireproofing on structural steel, surface preparation, patching and repair of damaged coverage.',
   eligibility:'Confirm SFO and Turner prequalification. The notice lists '+lbe[1]+'% CMD LBE participation. Contact Kelli Johnson for package information.',
   summary:roof?'The published package estimate is $3.7 million. Reconcile insulation, flashing and roof transition details before pricing.':
    'The published package estimate is $1.5 million. Confirm required fire ratings and touch-up responsibilities.'})
 }
 return out
}
entries.push(['adsfo','SFO · Turner trade package advertisements',airport,'Turner Construction Company','San Francisco',sfo])
// School LLB package and prime-led proposals. Only the transcribed notice
// is consulted on the newspaper indexes. Their automated summaries and
// masked contact details are not used for any field.
reviewed('nsebastopol-1031252',{
 title:'Analy Stadium and bleachers · phase 2 site improvements',city:'Sebastopol',agency:'FRC, Inc.',ref:'Analy · phase 2',
 deadline:jan(15,14),email:'',rule:'The phase 2 instructions list subcontractor pricing by 2 PM on January 15.',
 scope:'Synthetic turf, track patching and painting, utilities, irrigation and landscape, paving, fencing and gates, concrete stairs and ramps, rails, lighting and restroom accessibility.',
 eligibility:'Check FRC’s workforce, bonding and insurance requirements. The notice states a 3% DVBE goal.',
 summary:'Exclude the closed phase 1 bleacher order. Confirm the final addendum and submission address directly with FRC before emailing the phase 2 price.'
},['FRC, Inc.','Analy Stadium and Bleacher Modernization','West Sonoma County Union HSD','Phase 2 Scope of Work','New landscaping, irrigation and terraced area','Phase# 2 Day Time RFI\'s Due Fri 1/15/27 2:00 PM Final Addendum Issued Fri 1/15/27 2:00 PM Subcontractor Bids Due Fri 1/15/27 2:00 PM','DVBE Goal of 3%'],"INVITATION FOR SUBCONTRACTOR'S BID")
reviewed('nfontana-1031756',{
 title:'Fontana High School · aquatics center replacement',city:'Fontana',agency:'Bernards',ref:'FUSD · aquatics',
 deadline:jan(21,14),walk:jan(5,9),questions:jan(7,14),email:'',rule:'Bernards requests subcontractor pricing for all trades by 2 PM.',
 scope:'Demolition, stainless steel pool, equipment building, shade canopy, bleachers, accessibility, office and locker room improvements, restrooms and storage.',
 eligibility:'MEP and sheet metal applicants must file at least 10 business days before bids and secure approval at least five business days before bids. The January 5 walk is optional.',
 summary:'Check prequalification first. Request the current bid forms from Bernards and separate pool equipment from locker room and site improvements.'
},['Bernards','Fontana HS Aquatics Center Replacement','Seeks subcontractor bids','Bid Date: January 21, 2027 at 2:00 PM','all trades','swimming pool','sheet metal subcontractors','Thursday, January 7, 2027, by 2pm','NonMandatory Job Walk: Tuesday, January 5, 2027 at 9:00 am'],'Seeks subcontractor bids for the following project')
reviewed('s67968',{
 title:'NCC Laguna · multifamily housing and parking garage',city:'Laguna Beach',agency:'Portrait Construction, Inc.',ref:'NCC · 340 St. Ann’s Drive',
 deadline:jan(13,17),email:'cvidrio@portraitconstructioninc.com',rule:'Portrait requests bids directly to its estimator by 5 PM on January 13.',
 scope:'All building trades for 29 apartments on two levels over a parking garage, plus leasing and resident service space.',
 eligibility:'State prevailing wage. Include DIR registration proof and appropriate licenses. MBE and WBE firms encouraged.',
 summary:'Request the plans from Portrait. Identify base pricing and alternates separately and flag lead times against the planned March construction start.'
},['Portrait Construction, Inc.','NCC Laguna','soliciting subcontractor bids','29 family housing units','All building trades and CSI code trades','Bids are due on or before Wednesday, January 13, 2027 by end of day (5:00 PM)','Send Bids to: Chris Vidrio','proof of DIR registration'])
reviewed('s67970',{
 title:'Ontario International Airport · terminals 2 and 4 restrooms',city:'Ontario',agency:'McCarthy Building Companies, Inc.',ref:'ONT · restroom modernization',
 deadline:jan(8,14),email:'GWard@McCarthy.com',rule:'McCarthy requires online bids through BuildingConnected by 2 PM Pacific.',
 scope:'Decorative metal, finish carpentry, roofing, glass, drywall, plaster, tile, terrazzo, resin flooring, paint, signage, toilet partitions, fire protection, plumbing, HVAC, electrical, security and communications.',
 eligibility:'Request the invitation from McCarthy. Include the five required federal forms, check bond and EMR terms and allow 120 days of bid validity.',
 summary:'Use the McCarthy proposal and work category forms. Break out the interim restrooms and permanent remodel for each terminal.'
},['McCarthy Building Companies, Inc.','Restroom Modernization Project Ontario International Airport','terminals 2 and 4','Bid Date: January 8, 2027, at 2:00 pm Pacific Standard Time','Submit bids online via the Building Connected website','Work Category Bid Breakdown Form','Toilet Partitions','Fire Alarm'])
reviewed('s67985',{
 title:'I-5 North Coast Corridor · Encinitas Coastal Rail Trail',city:'Encinitas',agency:'Flatiron-Skanska-Stacy and Witbeck JV',ref:'FSSW · F Street to Santa Fe Drive',
 deadline:time(2,2,14),email:'info@i5northcoast.com',rule:'FSSW must receive the PDF by email by 2 PM on February 2.',
 scope:'Asphalt paving and milling, fencing, electrical, erosion control, landscape and irrigation, concrete, rebar, striping, traffic control, underground work, aggregate, survey, quality testing and trucking.',
 eligibility:'Allow 180 days of bid validity. Check license, registration, insurance and bond requirements with FSSW.',
 summary:'Obtain the documents through BuildingConnected. Separate installation from supply, survey, testing and trucking charges in the emailed proposal.'
},['Flatiron-Skanska-Stacy and Witbeck','Encinitas Coastal Rail Trail Improvements','F Street to Santa Fe Drive','requests proposals from Subcontractors and Suppliers','Quotes must be valid for 180 days','Bids will be received in electronic format (PDF) via email','Bids must be received on or before 2pm on February 2, 2027','Electrical, Erosion Control'])
reviewed('c13680',{
 title:'Sawpit Debris Dam · seismic strengthening',city:'Monrovia',agency:'Mike Bubalo Construction Co., Inc.',ref:'WRDD000033',
 deadline:jan(11,11),email:'',rule:'The prime requests pricing at least 24 hours before the January 12 opening at 11 AM.',
 scope:'Asphalt, rebar, ready-mix and air-placed concrete, corrugated pipe, electrical, masonry, metals, hazardous material removal, hauling, traffic control, mitigation, fencing and aggregate.',
 eligibility:'Submit required project information 48 hours ahead of opening. Check workforce, union and bond terms. Include DIR certification and bond rate.',
 summary:'Prepare the required information before the weekend. Check LA County’s first addendum and confirm the quote route with the prime’s outreach coordinator.'
},['Mike Bubalo Construction Co.','Sawpit Debris Dam Seismic Strengthening','WRDD000033','BID DUE DATE: 01-12-2027 at 11:00 AM','Please provide your proposal at least 24 hours prior to the bid due date and time','at least 48 hours prior to the bid submission deadline','Electrical, CMU Wall'])
reviewed('s67967',{
 title:'Chino Basin · aquifer replenishment site investigations',city:'Rancho Cucamonga / Fontana',agency:'Woodard & Curran, Inc.',ref:'EN25022.02',
 deadline:jan(13,9),email:'lhalla@woodardcurran.com',rule:'Woodard & Curran requests DBE quotes by 9 AM on January 13, ahead of its January 26 proposal.',
 scope:'Geotechnical and utility investigation, potholing, surveying, site security, noise mitigation and traffic control for aquifer replenishment design.',
 eligibility:'Certified DBE firms. Identify the services offered and give examples of relevant regional experience.',
 summary:'Request the design RFP before pricing. Include field assumptions, staffing, access and traffic control needs with your qualifications.'
},['Woodard & Curran, Inc.','Chino Basin Program Aquifer Replenishing Facilities Design Project','EN25022.02','Certified Disadvantaged Business Enterprise','Potholing','Traffic control','Qualified interested firms should provide quotes to Lauren Halla by January 13, 2027, by 9am'])
const monroeURL='https://www.compliancenews.com/assets/outreach_files/13459/179433192701301-INVITATION-TO-BID---Inc-3.pdf'
function monroe(html,ctx,bytes){
 need(ctx.url===monroeURL&&Buffer.isBuffer(bytes)&&bytes.length<500000&&bytes.subarray(0,5).toString()==='%PDF-')
 const revision=createHash('sha256').update(bytes).digest('hex')
 const deadline=jan(14,14)
 if(revision!=='763aeeb0d0941f40e37bafe94566ebc2a12bf97ac17b5ad35d3134638a8e8bc2'||Date.parse(deadline)<=ctx.now)return []
 return [{
  uid:'admonroe13459',title:'Monroe Elementary School · building A reconstruction',city:'Santa Ana',agency:'Balfour Beatty Construction, LLC',ref:'SAUSD · increment 3',
  deadline,questions:jan(4,14),email:'',rule:'Balfour Beatty lists a 2 PM deadline for subcontractor bids through BuildingConnected.',
  scope:'Structural concrete, steel and decking, carpentry, architectural casework, roofing, windows, restrooms, finishes, mechanical, electrical, plumbing and final cleaning.',
  eligibility:'Check prequalification with Balfour Beatty. Listed MEP trades require advance district approval. Verify skilled workforce and community workforce terms.',
  summary:'The earlier increment covered interior and structural demolition. Price rebuilding only. Use BuildingConnected for questions and bids. The notice bars direct district contact.'
 }]
}
entries.push(['admonroe13459','Balfour Beatty · Monroe Elementary trade packages',monroeURL,'Balfour Beatty Construction, LLC','Santa Ana',monroe])

export const adFeeds=entries
