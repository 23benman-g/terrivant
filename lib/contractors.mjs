import {createDecipheriv} from 'node:crypto'
import {gunzipSync} from 'node:zlib'

// No substring, domain, proximity, trade, parent company or JV matching.
// An alias has to be explicitly reviewed and must map to exactly one company.
const key = value => String(value||'').normalize('NFKC').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]/g,'')
const digits = s => String(s||'').replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'')
const same = (a,b) => (a??'')===(b??'')
const cardId = p => [p.city,p.name,p.address,p.source,p.ref]
const validLink = s => {
 try { const u=new URL(s); return u.protocol==='https:'&&!u.username&&!u.password }catch{return false}
}
const allowedRoles=new Set(['General contractor','Awarded contractor','Bidder','Plan holder','Prequalified contractor','Soliciting quotes','Design-build contractor','Contractor'])
export function prepareRoutes(data){
 if(data.edition!==1||!Array.isArray(data.projects)||!Array.isArray(data.offices))throw Error('Check contractor edition')
 const projects=new Map(),offices=new Map()
 function check(r){
  if(r.notice&&!validLink(r.notice)||!r.firm||!(r.phone||r.email)||!validLink(r.contactSource)||
   (r.bluebook&&(!validLink(r.bluebook)||!/(^|\.)thebluebook\.com$/.test(new URL(r.bluebook).hostname)))||
   (r.phone&&!/^\d{10,16}$/.test(digits(r.phone)))||
   (r.email&&!/^[^\s<>@?]+@[^\s<>@?]+\.[a-z]+$/i.test(r.email)))throw Error('Invalid contractor contact')
 }
 for(const row of data.projects){
  if(projects.has(row.id)||!Number.isSafeInteger(row.id)||row.identity.length!==5)throw Error('Check project identity')
  for(const r of row.contacts){
   check(r)
   if(!validLink(r.projectSource)||!r.relation||r.nameSource&&!validLink(r.nameSource))throw Error('Check contractor role')
  }
  projects.set(row.id,row)
 }
 for(const r of data.offices){
  check(r)
  if(r.person)throw Error('Directory routing is for shared company channels only')
  for(const alias of [r.firm,...r.aliases]){
   const k=key(alias)
   if(k.length<5||offices.has(k)&&offices.get(k)!==r)throw Error('Ambiguous contractor')
   offices.set(k,r)
  }
 }
 return {projects,offices,checked:data.checked}
}
export function openRoutes(packed,key){
 const box=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),packed.subarray(0,12))
 box.setAuthTag(packed.subarray(12,28))
 const bytes=Buffer.concat([box.update(packed.subarray(28)),box.final()])
 return prepareRoutes(JSON.parse(gunzipSync(bytes,{maxOutputLength:2000000})))
}
const personKey=c=>key(c.person||c.name?.includes(' · ')&&c.name.split(' · ')[0]||'')
const emailKey=c=>c.email?.toLowerCase()
const matches=(a,b,sameFirm)=>{
 const candidate=typeof a.firm==='string'?a.firm:a.name?.split(' · ').at(-1)
 const company=sameFirm(candidate,b.firm)
 if(!company&&!(b.person&&key(a.name)===key(b.person)&&a.email&&emailKey(a)===emailKey(b)))return false
 if(!!a.historic!==!!b.historic)return false
 const x=personKey(a), y=personKey(b)
 const mail=emailKey(a)&&emailKey(a)===emailKey(b)
 if(x&&y&&x!==y)return false
 if(mail)return true
 if(a.email&&b.email&&!mail)return false
 if(x&&y&&x===y&&a.firm&&b.firm&&key(a.firm)===key(b.firm))return true
 return a.phone&&digits(a.phone)===digits(b.phone)&&((!x&&!y)||x===y)
}
// A separate staff directory or an award to a firm does not by itself
// document an individual assignment, even if the employer was selected.
const namedInRecord=r=>!!(r.assigned&&r.person&&!r.nameSource&&!r.guard)
function route(r,checked){
 const named=namedInRecord(r)
 const {person,firm,phone,email,bluebook,title,relation,projectSource,contactSource,nameSource,note,historic,notice}=r
 return {name:[person,firm].filter(Boolean).join(' · '),firm,person,phone,email,bluebook,title,relation,
  role:[relation,title&&key(title)!==key(relation)?title:''].filter(Boolean).join(' · '),
  source:projectSource,contactSource,nameSource,notice,note,historic:!!historic,listed:checked,
  office:!named,direct:named,projectNamed:named,contractor:true,category:'Builder'}
}
export function attachRoutes(index,p,team,people,bids){
 const unchanged={team,contacts:people}
 if(!index||p.stage==='Closed'||bids.some(b=>b.restrictedContact))return unchanged
 const record=index.projects.get(p.id)
 const candidates=record&&cardId(p).every((v,i)=>same(v,record.identity[i]))?
  record.contacts.filter(r=>!r.guard||bids.some(b=>[b.ref,b.kind,b.firm,b.source].every((v,i)=>same(v,r.guard[i])))):[]
 const expanded=[...team],contacts=people.map(c=>({...c}))
 function attach(r){
  const contact=route(r,index.checked)
  const existing=contacts.find(c=>matches(c,contact,sameFirm))
  if(existing){
   // A verified address or office can be added without replacing the original
   // bidder, quote cutoff, phase, primary evidence, name or historical flag.
   const added=(!existing.phone&&contact.phone)||(!existing.email&&contact.email)
   if(!existing.phone&&contact.phone)existing.phone=contact.phone
   if(!existing.email&&contact.email)existing.email=contact.email
   if(added)existing.routeExtended=true
   existing.contractor=true
   if(contact.projectNamed)existing.projectNamed=true
   existing.firm??=r.firm
   existing.relation??=r.relation
   existing.bluebook ||= r.bluebook
   existing.contractorSource ||= r.projectSource
   existing.routeSource ||= r.contactSource
   existing.checkedRoute=index.checked
   existing.nameSource ||= r.nameSource
   existing.notice ||= r.notice
   if(!existing.note)existing.note=r.note
   if(!existing.person&&r.person&&key(existing.name)===key(r.firm)){
    existing.person=r.person;existing.name=contact.name
   }
   return
  }
  contacts.push({...contact,routeAdded:true})
 }
 const sameFirm=(a,b)=>key(a)===key(b)||index.offices.get(key(a))&&index.offices.get(key(a))===index.offices.get(key(b))
 for(const r of candidates){
  attach(r)
  const company=expanded.find(t=>sameFirm(t.name,r.firm)&&(!['Plan holder','Bidder'].includes(r.relation)||t.role===r.relation))
  if(!company)expanded.push({name:r.firm,role:r.relation,source:r.projectSource,asOf:index.checked,historic:!!r.historic,note:r.note,bluebook:r.bluebook})
 }
 // Company fallback only for existing documented roles, on this exact record.
 // Never promote a download or walk to a bid, or transfer a staff assignment.
 for(const t of team){
  if(!allowedRoles.has(t.role)||t.historic||t.individual||!validLink(t.source))continue
  const entry=index.offices.get(key(t.name))
  if(!entry||candidates.some(r=>sameFirm(r.firm,t.name))||contacts.some(c=>!c.historic&&c.contractor&&sameFirm(c.firm,t.name)))continue
  attach({...entry,firm:t.name,relation:t.role,projectSource:t.source,
   note:'Shared company channel. Confirm the package contact with the firm. The role comes from the project record.'})
 }
 return {team:expanded,contacts}
}
export function routeStats(rows){
 const list=rows.flatMap(r=>r.contacts.filter(c=>c.contractor))
 const active=list.filter(c=>!c.historic)
 const book=list.filter(c=>c.bluebook)
 const count=fn=>rows.filter(r=>r.contacts.some(c=>c.contractor&&fn(c))).length
 return {screened:rows.length,linkedProjects:count(()=>true),currentProjects:count(c=>!c.historic),
  activePeople:new Set(active.map(c=>key(c.person)).filter(Boolean)).size,
  bookActivePeople:new Set(active.filter(c=>c.bluebook).map(c=>key(c.person)).filter(Boolean)).size,
  bookPeopleProjects:count(c=>c.bluebook&&c.person&&!c.historic),
  namedByProject:new Set(active.filter(c=>c.projectNamed).map(c=>key(c.person)).filter(Boolean)).size,
  contacts:list.length,active:active.length,people:new Set(list.map(c=>key(c.person)).filter(Boolean)).size,
  firms:new Set(list.map(c=>key(c.firm))).size,added:list.filter(c=>c.routeAdded).length,
  extended:list.filter(c=>!c.routeAdded&&c.routeExtended).length,addedActive:active.filter(c=>c.routeAdded).length,
  changedProjects:count(c=>c.routeAdded||c.routeExtended),firstContact:rows.filter(r=>r.contacts.some(c=>c.routeAdded&&!c.historic)&&!r.contacts.some(c=>!c.routeAdded&&!c.historic&&(c.email||c.phone))).length,
  bookProjects:count(c=>!!c.bluebook),bookLinks:book.length,bookAdded:book.filter(c=>c.routeAdded).length,
  bookActiveAdded:book.filter(c=>!c.historic&&c.routeAdded).length,activeChangedProjects:count(c=>!c.historic&&(c.routeAdded||c.routeExtended)),
  addedHistoric:list.filter(c=>c.historic&&c.routeAdded).length,addedPeople:new Set(list.filter(c=>c.routeAdded).map(c=>key(c.person)).filter(Boolean)).size,
  bookAddedProjects:count(c=>c.bluebook&&c.routeAdded),bookCurrent:book.filter(c=>!c.historic).length,bookCurrentProjects:count(c=>!!c.bluebook&&!c.historic),
  emails:new Set(active.map(emailKey).filter(Boolean)).size,phones:new Set(active.map(c=>digits(c.phone)).filter(Boolean)).size}
}

// The older sealed explorer already consumes this JSON preamble. Regenerate
// only the matching private contact lists. Retain the reviewed application code.
export function explorerWithRoutes(js,rows){
 const prefix='const researchTeams='
 const end=js.indexOf(';\n')
 if(!js.startsWith(prefix)||end<0)return js
 const teams=JSON.parse(js.slice(prefix.length,end))
 for(const p of rows){
  const group=teams[p.id]
  if(!group||!group.identity.every((v,i)=>same(v,cardId(p)[i]))||!p.contacts.some(c=>c.contractor))continue
  group.people=p.contacts.filter(c=>c.contractor||c.projectId!==undefined||c.source&&c.category).map(c=>{
   if(!c.contractor)return c
   const status=c.projectNamed?'Named in project record':c.office?'Company contact':''
   return {...c,role:status?[c.role,status].join(' · '):c.role,direct:c.office?false:c.direct}
  })
  group.roles=p.firms.length
 }
 // Compatibility with the previous sealed release, before the new source link.
 const body=js.slice(end)
 const marker="(p.addendum?sourceButton(p.addendum,'Addendum 1'):'')"
 const client=body.includes("sourceButton(p.bluebook,")?body:body.replace(marker,marker+"+(p.bluebook?sourceButton(p.bluebook,'The Blue Book'):'')+(p.routeSource&&p.routeSource!==p.contactSource?sourceButton(p.routeSource,'Contact record'):'')+(p.contractorSource&&p.contractorSource!==p.source?sourceButton(p.contractorSource,'Project record'):'')+(p.nameSource?sourceButton(p.nameSource,'Staff listing'):'')+(p.notice?sourceButton(p.notice,'Blue Book notice'):'')")
 return prefix+JSON.stringify(teams)+client
}
