// Match bid scopes separately from a company's own trade classifications.
// A GC accepting electrical prices is not automatically an electrical contractor.
export const normalize=value=>String(value??'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,' ').trim()
// A company link carries its complete name. Do not turn initials into
// independent substring hits across unrelated trades, addresses and notes.
const companyKey=value=>normalize(value).replace(/\s+and\s+/g,' ')
export function companyMatches(companies,query){
 const q=companyKey(query)
 if(!q)return companies
 const exact=companies.filter(c=>companyKey(c.name)===q)
 if(exact.length)return exact
 const group=q.match(/(?:^| )([a-z0-9](?: [a-z0-9])+)(?= |$)/)
 const keyword=(group?q.replace(group[1],' '):q).split(' ').filter(Boolean)
 return companies.filter(c=>{
  if(group&&!(' '+companyKey(c.name)+' ').includes(' '+group[1]+' '))return false
  return keyword.every(t=>c.search.includes(t))
 })
}
const words=value=>normalize(value)
 .replace(/\ba (?:and )?b\b/g,'abcompany')
 .replace(/\b(electrical contractors?|electricians?)\b/g,'electrical')
 .replace(/\broofers?\b/g,'roofing')
 .replace(/\bplumbers?\b/g,'plumbing')
 .replace(/\bpainters?\b/g,'painting')
export function bidMatches(items,query){
 const term=words(query)
 if(!term)return items
 const exact=items.filter(b=>words(b.buyer)===term)
 if(exact.length)return exact
 const tokens=term.split(' ')
 return items.filter(b=>{
  const text=words([b.buyer,b.title,b.area,...b.cities,...b.trades].join(' '))
  return tokens.every(t=>t.length<2?text.split(' ').includes(t):text.includes(t))
 })
}
// A plan-room time alone never becomes a quote reminder. Recheck both
// clocks again when the user actually downloads the calendar file.
export function reminder(b,now=Date.now()){
 const ms=Date.parse(b?.date)
 if(!['quote','package'].includes(b?.kind)||!b.title||!b.buyer||!(b.expires>now&&ms>now))return
 const raw=b.links?.[0]?.[1]
 let u
 try{u=new URL(raw)}catch{return}
 if(u.protocol!=='https:'||u.username||u.password||/[\r\n]/.test(raw))return
 const href=u.href
 const label=b.kind==='quote'?'Quote to '+b.buyer:'Trade package for '+b.buyer
 const r={name:b.title,city:b.area,id:b.project,nextStep:[b.timing,b.description].filter(Boolean).join('\n')}
 return {ms,href,label,r,key:JSON.stringify([b.project??b.title,label,ms,href])}
}
