import {isDeepStrictEqual} from 'node:util'

// A correction applies only to the precise version of a procurement we read.
// Later editor changes, cancellations, and replacement project IDs take precedence.
export function corrected(feed,fixes=[],catalog={}){
 const byId=new Map(fixes.map(f=>[f.id,f]))
 return {...feed,rows:feed.rows.map(p=>{
  const fix=byId.get(p.id),ref=catalog[p.id]
  if(!fix||!ref||!p.procurement||['name','city','source','address'].some(k=>ref[k]!==p[k]))return p
  return {...p,procurement:p.procurement.map(b=>b.ref===fix.ref&&isDeepStrictEqual(b,fix.before)?{...b,...fix.fields}:b)}
 })}
}

export function contactLabel(c){
 return c.person&&!c.name?.includes(c.person)?[c.person,c.name].filter(Boolean).join(' · '):c.name
}
const text=v=>String(v||'').toLowerCase().normalize('NFKC').trim()
const dial=v=>String(v||'').replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'')
export function contactsFor(people){
 const seen=new Map(),out=[]
 for(const person of people){
  const c={...person,name:contactLabel(person)}
  // Shared estimating inboxes and office lines can serve distinct people.
  const personKey=text(c.person||c.name?.split(' · ')[0])
  const keys=[c.email&&'@'+text(c.email),c.phone&&'#'+dial(c.phone)].filter(Boolean).map(k=>k+'|'+personKey+'|'+!!c.historic)
  if(!keys.length)keys.push(text(c.name)+'|'+c.role+'|'+!!c.historic)
  const found=keys.map(k=>seen.get(k)).find(Boolean)
  if(!found){
   out.push(c)
   for(const k of keys)seen.set(k,c)
  }else{
   for(const k of ['phone','email'])if(!found[k]&&c[k]){
    found[k]=c[k];found.contactSource=c.contactSource||c.source
   }
  }
 }
 return out
}

// The raw board remains available to the monitor for change detection.
export function guardBoard(watch,feed){
 const warnings=new Map()
 for(const row of feed.rows)for(const b of row.procurement||[])if(b.conflictBoard)warnings.set(b.conflictBoard,b.note)
 if(!warnings.size)return watch
 return {...watch,records:watch.records.map(m=>warnings.has(m.id)?{...m,deadline:'',summary:warnings.get(m.id),stale:true}:m)}
}
