// Fixed across devices, sessions, and filters. A closed project leaves an
// empty slot rather than silently unlocking a different record.
const selection=[
 [589,'Berkeley','27-11815-C'], [601,'Orinda','0672-6U6265'],
 [567,'Pleasant Hill','Project 01-24'], [585,'San Leandro','RFPQ 23068'],
 [588,'Richmond','135-2505'], [598,'Emeryville','19594A'],
 [605,'Brentwood','0672-6D9M03'], [608,'Discovery Bay','0672-6U2128'],
 [610,'Antioch','0662-6R4166'], [611,'Walnut Creek','2182']
]
export const trialLimit=selection.length
export function trialRows(rows){
 const byId=new Map(rows.filter(r=>!r.signal&&r.stage!=='Closed').map(r=>[r.id,r]))
 return selection.map(([id,city,ref])=>{
  const r=byId.get(id)
  return r?.city===city&&String(r.ref)===ref?r:null
 }).filter(Boolean)
}
export function trialWork(work){
 const rows=trialRows(work.rows),ids=new Set(rows.map(r=>r.id))
 return {full:false,trial:true,trialLimit,rows,count:rows.length,total:work.total,at:work.at,healthy:work.healthy,
  sourceCount:work.sourceCount,revision:work.revision,cities:work.cities,trades:work.trades,sectors:work.sectors,
  history:work.history.filter(h=>ids.has(h.project))}
}
export function trialAlerts(workRows,records){
 const rows=trialRows(workRows)
 const board=new Set(rows.flatMap(r=>r.boards.map(b=>b.id)))
 return records.filter(r=>board.has(r.id)||rows.some(p=>r.id==='reviewed-'+p.id||r.id?.startsWith('quote-'+p.id+'-')))
}

// Mailbox equivalence is used for trial claims only. Never merge sessions,
// profiles, billing accounts or project data belonging to different logins.
export function mailbox(address){
 const [local,domain]=address.trim().toLowerCase().split('@')
 if(domain==='gmail.com'||domain==='googlemail.com')return local.split('+')[0].replaceAll('.','')+'@gmail.com'
 if(['outlook.com','hotmail.com','live.com','icloud.com','proton.me','protonmail.com'].includes(domain))return local.split('+')[0]+'@'+domain
 return null
}
