import {gunzipSync} from 'node:zlib'

function supplement(v){
 try{
  if(!v)return {}
  return JSON.parse(gunzipSync(Buffer.from(v,'base64'),{maxOutputLength:90000}).toString('utf8'))
 }catch{console.warn('Public referral supplement unavailable');return {}}
}
const lookup=supplement(process.env.TV_PUBLIC_ROUTES_V2)
const updates=supplement(process.env.TV_PROJECT_ROUTES_DEC20)
export function reviewedTeam(row,bids,index=updates){
 const r=index[row.id]
 if(!r||row.stage==='Closed'||bids.some(b=>b.restrictedContact)||!Array.isArray(r.people))return []
 if(JSON.stringify([row.city,row.name,row.address,row.source,row.ref].map(v=>v||''))!==JSON.stringify(r.key))return []
 return r.people.filter(p=>p.name&&p.role&&(p.email||p.phone)&&[p.source,p.contactSource||p.source].every(s=>/^https:\/\//.test(s))).map(c=>({...c}))
}
export function localHelp(row,bids){
 if(bids.some(b=>b.restrictedContact))return {}
 const record=lookup.matches?.[row.id]
 const matched=record&&JSON.stringify([row.name,row.city,row.address,row.source])===record.key
 const key=row.city==='Dublin'&&/Scarlett Drive/i.test(row.name)?'Dublin works':row.city
 const office=row.source==='https://www.bart.gov/about/projects/hmc'?{name:'BART switchboard',phone:'510-464-6000',source:'https://www.bart.gov/contact'}:Object.hasOwn(lookup.desks||{},key)&&lookup.desks[key]
 const listed=lookup.reviewed
 return {people:[...reviewedTeam(row,bids),...(matched?record.people.map(c=>({...c,listed})):[])],office:office?{...office,listed,office:true,role:'General department referral',note:'Ask for the file number and current project contact. No project assignment or bid invitation is implied.'}:undefined}
}
const directory={
 'Huff Construction Co.':{phone:'209-545-7505',email:'info@huffcon.com',contactSource:'https://www.huffcon.com/contact-us/'},
 'Sunseri Construction, Inc.':{phone:'530-891-6444',email:'info@sunsericonstruction.com',contactSource:'https://www.sunsericonstruction.com/currently-bidding',portal:'https://www.sunsericonstruction.com/currently-bidding'},
 'Nibbi Brothers General Contractors':{phone:'510-940-9799',contactSource:'https://www.nibbi.com/contact/contact-us/',portal:'https://www.nibbi.com/subcontractor-prequal/'},
 'James E. Roberts-Obayashi Corp.':{phone:'925-820-0600',contactSource:'https://www.jerocorp.com/contact'},
 'Rodan Builders Inc.':{phone:'650-508-1700',email:'info@rodanbuilders.com',contactSource:'https://rodanbuilders.com/subcontractors/',additionalSource:'https://rodanbuilders.com/contact-us/'},
 'Buhler Commercial':{phone:'415-610-8650',email:'info@buhlercommercial.com',contactSource:'https://buhlercommercial.com/contact-us/'}
}
import {bindNotice} from './project-updates.mjs'
export function boardLinks(snap,all,watch){
 const matches={...snap.matches}
 const candidates=new Map()
 function match(url,id){
  if(url?.startsWith('https://'))candidates.set(url,!candidates.has(url)||candidates.get(url)===id?id:null)
 }
 for(const p of all){
  match(p.source,p.id)
  for(const b of p.procurement||[])match(b.source,p.id)
 }
 for(const f of snap.evidence)if(f.role==='Soliciting quotes'&&Number.isInteger(f.projectId))match(f.source,f.projectId)
 for(const row of [...watch.records,...(watch.history||[])]){
  bindNotice(matches,candidates,row)
  const property=({'949-moraga-road':'saha949','sierra-garden-redevelopment':'saha150','thornton-avenue-housing':'saha6347','3135-san-pablo':'saha3135'})[row.url?.split('/').at(-2)]
  const code=row.id.startsWith('saha-')&&property||row.id
  if(crosswalk.has(code)){
   const records=all.filter(p=>p.city===row.city&&crosswalk.get(code).test(p.name))
   if(records.length===1)matches[row.id]=records[0].id
  }
  if(row.source?.endsWith(' · public invitations')||row.id?.startsWith('bd')){
   const id=candidates.get(row.url)
   if(id!=null)matches[row.id]=id
  }
 }
 return matches
}
export function boardTeams(activity,evidence,watch){
 const people=[],firms=[]
 const review=evidence.map(f=>{
  if(f.role==='Soliciting quotes'&&f.name==='A&B Construction'&&activity.some(m=>m.adChecked&&!m.tradeRequests?.some(t=>t.name===f.name)))return {...f,role:'Prior quote request',historic:true,quoteDeadline:undefined,note:'The latest ad no longer confirms the published time.'}
  if(f.role!=='Soliciting quotes'||!f.source?.startsWith('https://app.buildingconnected.com/public/'))return f
  const live=activity.find(m=>m.invitation&&m.url===f.source)
  if(live)return f
  const room=f.source.split('/projects/')[0]
  if(!watch.sources.some(s=>s.url===room))return f
  return {...f,role:'Prior quote request',quoteDeadline:undefined,historic:true,note:'This request is no longer confirmed on the public plan room.'}
 })
 for(const m of activity){
  const asOf=(m.checkedAt||'').slice(0,10)
  const verified=m.reviewed||m.detail?.at?.slice(0,10)
  const checked=m.checkedAt?new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'}).format(new Date(m.checkedAt)):asOf
  if(m.permit&&!m.stale)for(const firm of m.team||[]){
   firms.push({...firm,asOf:m.permitDay||asOf,note:'Listed on the permit. Confirm who handles procurement and which packages are still open.'})
  }
  for(const h of m.holders||[]){
   if(review.some(f=>f.role==='Plan holder'&&f.phone?.replace(/\D/g,'')===h.phone.replace(/\D/g,'')&&f.person===h.person))continue
   const holder={...h,role:'Plan holder',listed:checked,asOf:checked,historic:!!m.stale,note:[h.title,'Listed for plans only. Confirm bidding intent.'].filter(Boolean).join(' · ')}
   firms.push(holder)
   people.push(holder)
  }
  for(const c of m.people||[])people.push({...c,...(m.partner?{contractor:true}:{}),name:c.company||m.agency,listed:verified||checked,projectNamed:true,role:c.role||'Notice contact',source:c.source||m.url,historic:!!m.stale})
  if(m.id.startsWith('alten-')&&m.agency==='Alten Construction'){
   const source='https://www.altenconstruction.com/bid-room.html'
   firms.push({name:m.agency,role:'Trade forecast',source:m.url,asOf:checked,note:'Contractor outlook only',qualificationSource:source})
   for(const [person,role,ext] of [['Erik Andresen','Chief estimator',15],['Karin Romeo','Bid coordinator',26]]){
    people.push({name:m.agency,person,role,source:m.url,contactSource:source,phone:'510-234-4200 ext. '+ext,email:ext===15?'eandresen@altenconstruction.com':'kromeo@altenconstruction.com',office:true,contractor:true,historic:!!m.stale,listed:'2026-12-21'})
   }
  }
  if(m.id.startsWith('saha-')||m.developerURL){
   const source=m.developerURL||m.url
   firms.push({name:'Satellite Affordable Housing Associates',role:'Developer',source,asOf:checked,historic:!!m.stale})
   people.push({name:'SAHA',role:'Developer office',source,contactSource:'https://www.sahahomes.org/properties-in-development/',phone:'510-647-0700',office:true,listed:checked,historic:!!m.stale})
   for(const f of m.team||[]){
    const route=Object.hasOwn(directory,f.name)&&directory[f.name]
    firms.push({...f,source,asOf:checked,historic:!!m.stale,portal:route?.portal,note:'Listed by developer. Confirm purchasing status.'})
    if(route)people.push({...route,name:f.name,role:'Contractor office',contractor:true,source,office:true,listed:'2026-12-20',historic:!!m.stale})
   }
  }
  if(!m.stale&&!m.disputed&&!m.disposition)for(const entry of m.tradeRequests||[]){
   const i=review.findIndex(f=>!f.historic&&f.name===entry.name&&f.role==='Soliciting quotes')
   const item={...(i>=0?review[i]:{}),...entry,role:'Soliciting quotes',asOf:checked,verifiedOn:m.id}
   if(i>=0)review[i]=item
   else {firms.push(item);people.push({...item,listed:checked,contractor:true,office:!item.person,projectNamed:!!item.person})}
  }
  if(m.revisionCheck?.proposalDeadline&&!m.stale&&!m.disputed&&!m.disposition&&
     m.revisionCheck.status!=='failed'&&m.source==='Overaa bidding schedule'&&m.city==='Richmond'&&
     m.url==='https://www.overaa.com/subcontractor-bids/kennedy-high-school-phase-2-1-final-gmp/'&&
     Date.parse(m.deadline)===Date.parse(m.revisionCheck.proposalDeadline)){
   firms.push({name:'Overaa',role:'Soliciting quotes',asOf:checked,source:m.url,explicitProposal:true,
    quoteDeadline:m.revisionCheck.proposalDeadline,note:'Submit trade pricing through BuildingConnected. Confirm prequalification and review the latest addenda.'})
  }
  if(!m.invitation)continue
  if(m.id==='bcbuhler-757d846143ada7c21cb3'&&m.city==='Orinda'&&!m.stale&&m.title.startsWith('Miramonte High School Pool Repair')&&m.deadline==='2027-01-05T16:00:00.000Z'){
   const source='https://www.constructionbidsource.com/ads/21251'
   const name='Wickman Development & Construction'
   firms.push({name,role:'Soliciting quotes',person:'Jonathan Wickman',source,asOf:'2026-12-20',outreach:m.id,note:'Pool finishes, concrete, demolition, plumbing and electrical work. Check union rules and request the trade cutoff directly. The published bid time is not a separate quote cutoff.'})
   people.push({name,person:'Jonathan Wickman',phone:'415-239-4500',source,projectNamed:true,contractor:true,role:'Quote request contact',listed:'2026-12-20'})
  }
  if(m.agency==='Rodan Builders Inc.'&&m.url?.startsWith('https://app.buildingconnected.com/public/5430e7cf5cdc2e0300dd9ceb/projects/')){
   people.push({name:m.agency,person:'Gary Chen',role:'Senior estimator · company referral only',email:'gchen@rodanbuilders.com',office:true,contractor:true,historic:!!m.stale,source:m.url,contactSource:'https://rodanbuilders.com/teams/gary-chen/',listed:'2026-12-21'})
  }
  const prior=review.findIndex(f=>f.source===m.url&&f.role==='Soliciting quotes')
  const old=review[prior]
  const schedule=!!old?.scheduleOnly
  const item={...old,name:old?.name||m.agency,role:'Soliciting quotes',source:m.url,asOf:checked,planRoom:true,invitation:true,
    quoteDeadline:schedule||m.stale?undefined:m.deadline,historic:!!m.stale,scheduleOnly:schedule?m.deadline:undefined,
    note:schedule?'Plan room schedule only. Confirm the trade cutoff with the contractor.':'Check the current invitation for scope, eligibility and submission instructions.'}
  if(m.quoteBasis&&!schedule&&!m.stale){
   item.note=m.rule||item.note
   item.quoteBasis=m.quoteBasis
   if(m.priorAttendance||m.requiresWalk&&m.walk&&Date.parse(m.walk)<=Date.parse(m.checkedAt))item.priorAttendance=true
   if(m.eligibility)item.eligibility=m.eligibility
   if(m.quoteEmail){
    item.email=m.quoteEmail
    people.push({name:m.agency,role:'Invitation contact · verify submission route',email:m.quoteEmail,source:m.url,contractor:true,projectNamed:true,listed:checked})
   }
  }
  if(m.pricingRule&&!m.stale){
   const {minutes,prime,email}=m.pricingRule
   Object.assign(item,{leadMinutes:minutes,email,primeDeadline:prime,note:m.rule||m.summary})
   people.push({name:m.agency,role:'Estimating office',email,source:m.url,office:true,contractor:true,listed:checked})
  }
  if(prior>=0)review[prior]=item
  else firms.push(item)
  if(!old&&Object.hasOwn(directory,m.agency))people.push({...directory[m.agency],name:m.agency,role:'Contractor office · confirm who receives quotes',office:true,contractor:true,source:m.url,historic:!!m.stale,listed:'2026-12-20'})
 }
 return {review,people,firms}
}

// Reviewed cross-listings. Require the source fingerprint, the city and the
// catalog title together. A secondary date never supplies a missing time.
const mirrors=[
 ['saha949',/^Sunflower Hill supportive housing$/],
 ['saha150',/^Sierra Gardens$/],
 ['saha6347',/^Thornton Avenue Apartments$/],
 ['saha3135',/^3135 San Pablo Avenue$/],
 ['idxala-5ad2e51a55276117338f',/^Four-year on-call painting maintenance$/i],
 ['idxala-6ff62938339c85310e9d',/^Measure FF curb ramp repairs, FY 2027$/i],
 ['idxala-1126ff5c871a9ff7c549',/^Port of Oakland gantry crane repairs$/i],
 ['idxala-b652dd5eabb2646e8ebc',/^Powell Street sanitary sewer design RFQ$/i],
 ['idxala-059f905a32d4061d0255',/^On-call roadway marking and traffic safety work$/i],
 ['idxala-a3054649f0d84fa305b0',/^Curb ramp and sidewalk repairs, FY 2027$/i],
 ['idxala-b43bcca319265e3bafd8',/^Zachary.s Corner safety improvements$/i],
 ['idxcon-ddf95fdddf052370790a',/^Dougherty Valley and Northwest San Ramon vegetation/i],
 ['idxcon-b6b2570554ab0becf6a6',/^597 Center Avenue HVAC replacement$/i]
]
const crosswalk=new Map(mirrors)
