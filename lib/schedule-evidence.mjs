// Scope reviewed 2027-01-01 PT from public manuals and bid indexes.
// The independent source is never a substitute for a contractor quote date.
// Drop the enrichment when the contractor, location, title or clock changes.
const evidence = []
const add = (key,title,city,prime,ref,url,summary,eligibility,items) => {
 evidence.push({key,title,city,prime:'2027-'+prime+':00-08:00',ref,url,summary,eligibility,items})
}
const builders = (...args) => add('abide',...args)
const diede = (...args) => add('diede',...args)
const bidscope = id => 'https://bidscopeai.com/opportunities/'+id
const higher = path => 'https://www.highergov.com/sl/contract-opportunity/'+path+'/'
const civic = path => 'https://civiciq.com/public-rfp/'+path

builders('Liberty Ranch HS Concession Building Site Work','Galt','01-12T13:00','HMC 3593-002-000',
 'https://www.govcb.com/government-bids/LIBERTY-RANCH-HIGH-SCHOOL-CONCESSION-AND-24067832.htm?cts=4f545',
 'Separate trenching from backfill, asphalt repairs and concrete work. Check the concession building handoff against the site drawings.',
 'Ask Abide to confirm attendance at the required December 22 prime walk. Check which site packages are open.',
 {
  Demolition:'Section 02 41 00 · site removals',
  Electrical:'Div. 26 · raceways, boxes and enclosures',
  Security:'Section 28 31 00 · intrusion alarms',
  'Low voltage & controls':'Section 28 46 00 · fire alarm',
  Excavation:'Section 31 23 33 · excavation and backfill',
  Paving:'Section 32 12 00 · asphalt surfacing',
  Concrete:'Section 32 16 00 · site concrete',
  Fencing:'Section 32 31 13 · chain-link gates and fencing',
  'Water & utilities':'Div. 33 · drainage and underground services'
 })

builders('East Lathrop Water Distribution System Improvements','Lathrop','01-12T14:00','CIP PW 25-10',
 'https://www.govcb.com/government-bids/CIP-PW-EAST-LATHROP-WATER-AND-24067803.htm?cts=f7218',
 'Separate main abandonment, service connections and street restoration. Confirm who carries traffic control and existing meter removal.',
 'Check the current traffic plan and DIR registration requirements with Abide.',
 {
  'Water & utilities':'Water mains, hydrants, valves and meter connections',
  Excavation:'Trenches for water improvements',
  Paving:'Pavement restoration after main work',
  'Traffic control':'Traffic management during utility work'
 })

builders('Vernon Street Fountain Renovations (REBID)','Roseville','01-13T15:00','IFB 13-207',
 bidscope('0386264b-4f6e-4e84-8138-23486867e523'),
 'Use the rebid set. Separate the base splash pad finish from granite pavers and colored concrete alternates.',
 'Check the January 3 question deadline. Confirm who prices spray equipment, balance tank and piping interfaces.',
 {
  Demolition:'Splash pad removals',
  'Water & utilities':'Replacement of piping under the splash pad',
  Concrete:'Broom finish and alternate color pricing'
 })

const school='Confirm that Abide attended the mandatory December 17 prime meeting. Check district qualification rules for mechanical, electrical and plumbing trades before pricing.'
builders('Fairbanks Elementary School Dedicated Drop Off & Restroom Modification Lease-Leaseback Project','Sacramento','01-19T09:00','RFQ-P 27-022',
 higher('ca-request-for-statements-of-qualifications-78080988'),
 'Separate the drop-off and hardcourt work from restroom finishes. Confirm installation responsibility for owner-furnished play equipment and the pricing stage.',
 school+' Verify the January 5 question cutoff at 2 PM PT.',
 {
  Paving:'Parking lot and hardcourt paving',
  Concrete:'Drop-off area flatwork',
  Fencing:'Site fences and gates',
  Landscaping:'Planting and irrigation',
  Electrical:'Site lighting and vehicle charging',
  Flooring:'Interior floor finishes',
  'Millwork & finish carpentry':'Cabinetry or shelving',
  Painting:'Interior coating work',
  Plumbing:'Plumbing changes in affected rooms',
  'Low voltage & controls':'Fire alarm changes'
 })

builders('Dry Creek Elementary School Transitional Kindergarten Expansion and Site Improvements Lease-Leaseback Project','Rio Linda','01-20T09:00','RFQ-P 27-024',
 bidscope('833bd4ca-3790-40f0-af42-1c126a2eff62'),
 'Break out drop-off and parking work from the four-classroom renovation. Check the TK restroom details, rooftop equipment and controls interfaces in the revised drawings.',
 school+' Verify the January 5 question cutoff at 2:30 PM PT.',
 {
  Roofing:'Exhibit B · classroom roof replacement',
  HVAC:'Exhibit B · replacement of classroom HVAC',
  Electrical:'Exhibit B · lighting and EV charging',
  'Low voltage & controls':'Exhibit B · alarm and communications systems',
  Paving:'Exhibit B · asphalt and parking area work',
  Concrete:'Exhibit B · site flatwork',
  Fencing:'Exhibit B · gates and fencing',
  Landscaping:'Exhibit B · irrigation and planting'
 })

builders('Parkway ES Electric Vehicle Chargers','Sacramento','01-25T14:00','SCUSD 0272-485',
 bidscope('79897466-6990-49c6-8ec8-564d2d895832'),
 'Price four chargers. Include the utility survey, trench restoration and record drawings where assigned. Confirm who patches and restripes the parking lot.',
 'The prime must attend the January 7 conference and walk at 2:30 PM PT. Check the January 12 prequalification deadline and send questions to Abide ahead of January 14.',
 {
  Electrical:'Manual p. 132 · four vehicle chargers',
  Excavation:'Manual p. 132 · trenches, compaction and backfill',
  Concrete:'Manual p. 132 · patch concrete after trenching',
  Paving:'Manual p. 132 · asphalt repairs',
  Striping:'Manual p. 132 · restore lot markings',
  Demolition:'Manual p. 132 · removal work for the package'
 })

builders('Prospect Hill Park Shade Structures Project','Rancho Cordova','02-02T14:00','Prospect Hill Park · shade',
 'https://www.cordovarpd.gov/AgendaCenter/ViewFile/Agenda/_12162026-190#page=42',
 'District planning records separate picnic and playground shade. Confirm which structures appear in this bid and whether foundations are included.',
 'The district report is planning context. Ask Abide for the current drawings before taking off quantities.',{})

builders('Yuba College 100B Renovation Project','Marysville','03-10T13:00','YCCD 26-12',
 higher('ca-yuba-college-building-100b-renovation-p-78447080'),
 'Separate demolition from the classroom and restroom rebuild. Check the specified roof warranty and fire alarm testing requirements.',
 'Confirm that Abide attended a required campus session and is prequalified. Check the manufacturer certification rules for roofing and fire alarm work.',
 {
  Demolition:'Interior removals and vault demolition',
  HVAC:'Rooftop units, controls and ductwork',
  Insulation:'Hydronic piping insulation',
  Electrical:'Service, panels and feeders',
  'Low voltage & controls':'Fire alarm relocation and testing',
  'Doors & hardware':'New doors and automatic operators',
  Flooring:'Interior flooring replacement',
  Roofing:'Repairs and roof access equipment'
 })

const parkRef='WT24050'
const parkUrl='https://www.stocktonca.gov/bid_detail_T22_R1209.php'
const parkScope={
 Demolition:'Existing site removals',
 Excavation:'Site clearing and grading',
 'Water & utilities':'Drainage work',
 Landscaping:'Park planting and irrigation',
 Concrete:'Concrete paths',
 Electrical:'Site distribution and solar pathway lights'
}
const parkNote='Check the revised park documents before pricing. Separate paths and site work from recreation equipment and alternates.'
const parkGate='Confirm bid forms, federal funding conditions and current addenda. Each contractor lists a different time for trade pricing.'
builders('Van Buskirk Park Revitalization','Stockton','01-21T14:00',parkRef,parkUrl,parkNote,parkGate,parkScope)
diede('717 STOCKTON VAN BUSKIRK PARK REVITALIZATION PROJECT NO. WT24050','Stockton','01-21T13:00',parkRef,parkUrl,parkNote,parkGate,parkScope)

diede('718 CALAVERAS COUNTY ANIMAL SHELTER BUILDING ITB NO. 26-1040-09-909','San Andreas','01-14T13:00','ITB 26-1040-09-909',
 higher('ca-construction-of-calaveras-county-animal-78019774'),
 'Separate kennel ventilation and wash-down requirements from office spaces. Confirm the controls and access hardware interfaces.',
 'Check that Diede is on the county’s qualified bidder list and confirm which packages remain open.',
 {
  HVAC:'Specialized ventilation and climate systems',
  Security:'Building security and access control',
  'Water & utilities':'Site utility work and wash-down systems'
 })

diede('719 Novato Go Store It Self Storage 121 Hamilton Drive','Novato','01-13T16:00','Diede 719 · 121 Hamilton',
 bidscope('1acb830f-e566-4459-ae0f-53aca9d705e4'),
 'Separate the main storage building, smaller buildings and leasing office. Check gate controls and the fire access route before pricing work near the drives.',
 'Confirm the latest civil drawings with Diede and identify the limits of site work by building.',
 {
  Excavation:'Site grading at 121 Hamilton Drive',
  'Water & utilities':'Drainage and utility work',
  Fencing:'Perimeter fencing and gates',
  Landscaping:'Site landscape work',
  Electrical:'Lighting plans'
 })

diede('720 Mountain House Two Quad Restroom Nipoti Ranch Road','Mountain House','01-07T14:00','Diede 720 · C & D',
 civic('city-of-mountain-house-two-quad-restrooms-nipoti-ranch-road-park-bid-2027'),
 'Two quad restroom buildings, C and D. Separate common site costs from per-building pricing and check for shared utility runs.',
 'Confirm the two-building drawing set with Diede. Building B has a separate invitation.',{})

diede('721 Mountain House Dual Restroom Nipoti Ranch Road','Mountain House','01-07T14:00','Diede 721 · B',
 civic('mountain-house-city-of-mountain-house-dual-restroom-nipoti-ranch-road-park-2027'),
 'One dual restroom building, B, with two accessible rooms and a service room. Check masonry wall dimensions, openings and penetrations.',
 'Confirm the single-building drawing set with Diede. Buildings C and D have a separate invitation.',
 {Masonry:'Building B · concrete masonry unit construction'})

export function scheduleEvidence(key,title,city,prime){
 const entry=evidence.find(r=>r.key===key&&r.title===title&&r.city===city&&r.prime===prime)
 if(!entry)return
 const {ref,url,summary,eligibility,items}=entry
 return {ref,url,summary,eligibility,scopeClues:Object.entries(items).map(([trade,term])=>({trade,term:ref+' · '+term,source:url}))}
}
