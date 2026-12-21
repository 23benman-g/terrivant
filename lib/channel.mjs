import {gunzipSync} from 'node:zlib'

function supplement(){
 try{
  const v=process.env.TV_PUBLIC_ROUTES_V2
  if(!v)return {}
  return JSON.parse(gunzipSync(Buffer.from(v,'base64'),{maxOutputLength:90000}).toString('utf8'))
 }catch{console.warn('Public referral supplement unavailable');return {}}
}
const lookup=supplement()
export function localHelp(row,bids){
 if(bids.some(b=>b.restrictedContact))return {}
 const record=lookup.matches?.[row.id]
 const matched=record&&JSON.stringify([row.name,row.city,row.address,row.source])===record.key
 const key=row.city==='Dublin'&&/Scarlett Drive/i.test(row.name)?'Dublin works':row.city
 const office=row.source==='https://www.bart.gov/about/projects/hmc'?{name:'BART switchboard',phone:'510-464-6000',source:'https://www.bart.gov/contact'}:Object.hasOwn(lookup.desks||{},key)&&lookup.desks[key]
 const listed=lookup.reviewed
 return {people:matched?record.people.map(c=>({...c,listed})):[],office:office?{...office,listed,office:true,role:'General department referral',note:'Ask for the file number and current project contact. No project assignment or bid invitation is implied.'}:undefined}
}
const directory={
 'Rodan Builders Inc.':{phone:'650-508-1700',email:'info@rodanbuilders.com',contactSource:'https://rodanbuilders.com/subcontractors/',additionalSource:'https://rodanbuilders.com/contact-us/'},
 'Buhler Commercial':{phone:'415-610-8650',email:'info@buhlercommercial.com',contactSource:'https://buhlercommercial.com/contact-us/'}
}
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
  if(crosswalk.has(row.id)){
   const records=all.filter(p=>p.city===row.city&&crosswalk.get(row.id).test(p.name))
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
  if(f.role!=='Soliciting quotes'||!f.source?.startsWith('https://app.buildingconnected.com/public/'))return f
  const live=activity.find(m=>m.invitation&&m.url===f.source)
  if(live)return f
  const room=f.source.split('/projects/')[0]
  if(!watch.sources.some(s=>s.url===room))return f
  return {...f,role:'Prior quote request',quoteDeadline:undefined,historic:true,note:'This request is no longer confirmed on the public plan room.'}
 })
 for(const m of activity){
  const asOf=(m.checkedAt||'').slice(0,10)
  const checked=m.checkedAt?new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'}).format(new Date(m.checkedAt)):asOf
  for(const h of m.holders||[]){
   if(review.some(f=>f.role==='Plan holder'&&f.phone?.replace(/\D/g,'')===h.phone.replace(/\D/g,'')&&f.person===h.person))continue
   const holder={...h,role:'Plan holder',listed:checked,asOf:checked,historic:!!m.stale,note:[h.title,'Listed for plans only. Confirm bidding intent.'].filter(Boolean).join(' · ')}
   firms.push(holder)
   people.push(holder)
  }
  for(const c of m.people||[])people.push({...c,name:m.agency,listed:checked,projectNamed:true,role:'Notice contact',source:m.url,historic:!!m.stale})
  if(!m.invitation)continue
  const prior=review.findIndex(f=>f.source===m.url&&f.role==='Soliciting quotes')
  const old=review[prior]
  const schedule=!!old?.scheduleOnly
  const item={...old,name:old?.name||m.agency,role:'Soliciting quotes',source:m.url,asOf:checked,planRoom:true,invitation:true,
    quoteDeadline:schedule||m.stale?undefined:m.deadline,historic:!!m.stale,scheduleOnly:schedule?m.deadline:undefined,
    note:schedule?'Plan room schedule only. Confirm the trade cutoff with the contractor.':'Check the current invitation for scope, eligibility and submission instructions.'}
  if(prior>=0)review[prior]=item
  else firms.push(item)
  if(!old&&Object.hasOwn(directory,m.agency))people.push({...directory[m.agency],name:m.agency,role:'Contractor office · confirm who receives quotes',office:true,contractor:true,source:m.url,historic:!!m.stale,listed:'2026-12-20'})
 }
 return {review,people,firms}
}

// Reviewed cross-listings. Require the source fingerprint, the city and the
// catalog title together. A secondary date never supplies a missing time.
const mirrors=[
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
