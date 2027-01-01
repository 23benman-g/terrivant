// The Santa Rosa maintenance building was moved from January 6 to January 13.
// Earlier contractor ads still circulate. Accept only the time on Overaa's
// subcontractor schedule while its detail and the Caltrans date agree.
const detail='https://www.overaa.com/subcontractor-bids/caltrans-maintenance-building-santa-rosa/'
const schedule='https://www.overaa.com/subcontractors/bidding-opportunities/'
const district='https://ccop.dot.ca.gov/onestopshop/4'
const agency='Overaa Construction',city='Santa Rosa',ref='04-2Q5804'
const source='Overaa · Santa Rosa maintenance building'
const districtName='Caltrans · Santa Rosa contract date'
const due='2027-01-13T12:00:00-08:00'
const valid=ctx=>ctx.now<Date.parse(due)
const html=s=>String(s).replace(/<!--[\s\S]*?-->|<(script|style|template|s|strike|del)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
const text=s=>s.replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/gi,' ').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim()
const held=s=>/\b(?:revised|amended|addend(?:um|a)|postponed|rescheduled|extended|cancelled|canceled|closed|withdrawn|hold|superseded|no longer accepting)\b/i.test(s)
function requireSource(yes){if(!yes)throw Error('Source format changed or unavailable')}
function proof(id){return [{id,joinTo:'overaa-santarosa-proof',ref}]}
export function northSchedule(body,ctx){
 if(ctx.url!==schedule||!valid(ctx))return []
 const raw=html(body),plain=text(raw)
 if(!plain.includes('Please submit your bids to: bids@overaa.com')||!plain.includes('Overaa Construction seeks qualified subcontractors and suppliers'))return []
 const rows=[...raw.matchAll(/<tr\b[^>]*>([^]*?)<\/tr>/gi)].map(m=>m[1]).filter(r=>r.includes('Caltrans Maintenance Building, Santa Rosa'))
 if(rows.length!==1||!rows[0].includes('href="'+detail+'"')||held(text(rows[0])))return []
 const fields=[...rows[0].matchAll(/<td\b[^>]*>([^]*?)<\/td>/gi)].map(m=>text(m[1]))
 if(fields.length!==6||fields[0]!=='Caltrans Maintenance Building, Santa Rosa'||!fields[1].includes('larrye@overaa.com')||
   !fields[3].includes('224 Lincoln Street, Santa Rosa')||fields[4]!=='01/13/2027 12:00 pm')return []
 return proof('north-overaa-quote')
}
function confirmation(body,ctx){
 if(!valid(ctx))return []
 const raw=html(body)
 requireSource(ctx.url===district&&raw.includes('Caltrans Contracting Opportunities Portal')&&raw.includes('District 4 Projects'))
 const blocks=raw.split(/<div\b[^>]*class="project-item\b/i).slice(1).filter(s=>s.split('>')[0].includes('data-event-id="'+ref+'"'))
 if(blocks.length!==1)return []
 const part=blocks[0].split(/<hr\b/i)[0]
 const line=text(part)
 if(!line.includes('Project ID: 04-2Q5804 Bid Due Date: 2027-01-13 Status: Advertised Sonoma')||
  !line.includes('224 Lincoln Street And 3251 Brickway Boulevard')||
  !line.includes('JPCP')||held(line)||(line.match(/Bid Due Date:/gi)||[]).length!==1)return []
 return proof('north-caltrans-04-2Q5804')
}
function invitation(body,ctx){
 if(!valid(ctx))return []
 const s=text(html(body))
 requireSource(ctx.url===detail&&s.includes('Overaa Construction')&&s.includes('Bid Details for Caltrans Maintenance Building, Santa Rosa'))
 const part=s.split('Bid Details for ')[1]?.split('C. Overaa & Co.')[0]||''
 if((s.match(/Bid Details for /gi)||[]).length!==1||(part.match(/\bBid Time\b/gi)||[]).length!==1||held(part)||
  !part.includes('Owner Caltrans Bid Time 01/13/2027 12:00 pm Description')||
  !part.includes('Building work, JPCP, roadway Exc & security metal fence')||
  !part.includes('ad_id=04-2Q5804')||!part.includes('224 Lincoln Street')||
  !part.includes('NDA required')||!part.includes('bids@overaa.com')||
  !part.includes('Small Business Enterprise 5 percent minimum')||!part.includes('unit price basis')||
  !part.includes('larrye@overaa.com')||(part.match(/\b\d{1,2}:\d{2}\s*[ap]m\b/gi)||[]).length!==1)return []
 return [{uid:'overaa-caltrans-04-2Q5804',agency,city,ref,deadline:due,email:'bids@overaa.com',
  title:'Caltrans Santa Rosa maintenance building · two locations',
  scope:'Jointed plain concrete pavement, roadway excavation, building work and metal fencing.',
  summary:'Separate the two work sites and list unit prices. Check the boulevard spelling against Caltrans plans. The current agency posting supersedes older January 6 listings.',
  eligibility:'Request the NDA for BuildingConnected. Check the 5% small business requirement and DVBE participation.',
  rule:'Overaa lists noon for bids on its subcontractor page. Confirm the latest addenda, unit prices and delivery instructions with its estimator before submitting.'}]
}
export const northTrades=[['northsrtrade',source,detail,agency,city,invitation]]
export const northEvidence=[['northsrverification',districtName,district,'Caltrans',city,confirmation]]
export const northRooms=[]
export function reconcileNorthTrades(records,results){
 checkFlint(records,results)
 const active=records.find(r=>r.source===source&&r.ref===ref&&r.url===detail&&r.invitation)
 if(!active)return
 const confirmed=(name,id)=>results.some(r=>r.source?.ok&&r.source.name===name&&r.records.some(w=>w.joinTo==='overaa-santarosa-proof'&&w.id===id&&w.ref===ref))
 if(!confirmed('Overaa bidding schedule','north-overaa-quote')||!confirmed(districtName,'north-caltrans-04-2Q5804')||Date.parse(active.deadline)!==Date.parse(due)){
  active.disputed=true
  active.deadline=''
  active.stage='Check timing'
  active.summary='Recheck the Caltrans contract date and Overaa’s current trade schedule. Older solicitations may have a superseded date.'
  active.rule='Confirm timing directly with Overaa before pricing.'
  return
 }
 active.documents=[{url:schedule,label:'Overaa submission instructions'},{url:district,label:'Caltrans District 4 · 04-2Q5804'}]
 active.ownerSource=district
 active.corroborated=schedule
}

// Contractor ads are supplementary to the plan room. A matching ad can add
// instructions to the existing file but cannot create a second quote event.
const room='https://app.buildingconnected.com/public/56bcde5ca86f880a003ab19d/projects/'
const flint=[
 ['68972','2671','Petaluma','6b2569253df1d2542e95db5c','01/12/2027','2027-01-12T18:00:00Z',
  ['McDowell School DLIA Design-Build Fire Suppression Bid','Petaluma City Schools','Petaluma, Sonoma County','FLINT is selecting subcontractors for Fire Suppression.']],
 ['68974','2308','Mill Valley','6ad287fd3b3ddf889011a5ea','02/11/2027','2027-02-11T18:00:00Z',
  ['Mill Valley Middle School - Phase 2','Mill Valley School District','425 Sycamore Avenue','All bids shall be submitted via Building Connected.']]
].map(([id,ref,city,job,date,deadline,terms])=>({
 id,ref,city,job,date,deadline,terms,url:'https://dbejournal.com/index.php?show_ad='+id,
 name:'FLINT · '+city+' subcontractor notice'
}))
for(const f of flint){
 const parse=(body,ctx)=>{
  if(ctx.now>=Date.parse(f.deadline))return []
  const s=text(html(body))
  requireSource(ctx.url===f.url&&s.includes('DBE Journal')&&s.includes('Bid/Contract # '+f.ref)&&s.includes('Project Details'))
  const term=s.split('Project Name ')[1]||''
  const times=term.match(/Bid Date \S+ at [^]*? Project Details/ig)||[]
  const changed=held(term)||times.length!==1||times[0]!=='Bid Date '+f.date+' at 10:00 Project Details'
  const valid=term.includes('https://flintbuilders.com/bidding/')&&f.terms.every(t=>term.includes(t))
  return [{id:'north-flint-'+f.id,joinTo:'north-flint-proof',ref:f.ref,changed,valid}]
 }
 northEvidence.push(['northflint'+f.id,f.name,f.url,'FLINT',f.city,parse])
}
function checkFlint(records,results){
 for(const f of flint){
  const project=records.find(r=>r.invitation&&r.url===room+f.job&&r.city===f.city&&r.ref===f.ref&&!r.disputed)
  const evidence=results.find(s=>s.source?.ok&&s.source.name===f.name)?.records.find(t=>t.id==='north-flint-'+f.id&&t.joinTo==='north-flint-proof'&&t.ref===f.ref)
  if(!project||!evidence)continue
  if(evidence.changed||Date.parse(project.deadline)!==Date.parse(f.deadline)){
   project.disputed=true
   project.deadline=''
   project.stage='Check timing'
   project.summary='Reconcile the FLINT invitation and the subcontractor notice before pricing.'
   project.rule='Confirm the current cutoff through FLINT’s plan room.'
   continue
  }
  if(!evidence.valid)continue
  project.documents=[...(project.documents||[]),{label:'FLINT subcontractor notice · '+f.ref,url:f.url},
   {label:'FLINT plan room and prequalification',url:'https://flintbuilders.com/bidding/'}]
  if(f.ref==='2671'){
   project.rule='FLINT lists 10 AM Pacific for the design-build fire suppression package. Confirm the bid form in BuildingConnected.'
   project.eligibility='Fire suppression only. Verify design, calculations, fire service tie-in and acceptance testing with FLINT.'
  }
 }
}
