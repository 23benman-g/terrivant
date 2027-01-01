// A date on the prime's index is useful for planning. It is never a
// subcontractor cutoff, an invitation, an award or proof of attendance.
import {findCity} from '../public/markets.js'

export const mhIndex='https://securecc.smartbidnet.com/External/PublicBidProjects.aspx?Id=pB6eidYxLxgXDw'
export const mhRoom='https://sites.google.com/mcguireandhester.com/plan-room/plan-room'
const clean=value=>value.replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/ig,' ').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim()
const stop=/\b(?:postponed|suspended|cancelled|canceled|withdrawn|superseded|closed|results|extended|on hold|awarded|pending|addendum)\b/i
const shape=ok=>{if(!ok)throw Error('Unrecognized prime schedule')}
export function mhSchedule(html,ctx,record){
 shape(ctx.url===mhIndex&&html.length<1500000)
 const body=html.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
 shape(/SmartBid\s*-\s*Public Projects/i.test(body)&&body.includes('PublicBidProjects.aspx?Id=pB6eidYxLxgXDw'))
 const starts=[...body.matchAll(/<a href="https:\/\/securecc\.smartbidnet\.com\/External\/PublicPlanRoom\.aspx\?Id=(\d{5,10})&(?:amp;)?e=1"[^>]*>([^<]{5,245})<\/a>/gi)]
 shape(starts.length>0&&starts.length<=120&&starts.length===(body.match(/PublicPlanRoom\.aspx\?Id=/gi)||[]).length)
 const ids=new Map(),items=[]
 for(const m of starts)ids.set(m[1],(ids.get(m[1])||0)+1)
 for(const [i,m] of starts.entries()){
  const raw=body.slice(m.index,starts[i+1]?.index??body.length)
  const title=clean(m[2])
  if(ids.get(m[1])!==1||/<(?:del|s|strike)\b|display\s*:\s*none|\bhidden\b/i.test(raw)||stop.test(clean(raw)))continue
  const fields=clean(raw)
  const source=fields.match(/\bLocation:\s*-\s*(.{2,56}?)\s*,\s*California\s+Bid Date:\s*(\d{2}-\d{2}-20\d\d \d{2}:\d{2} [AP]M) \(PT\)\s+Contact:/)
  const contacts=[...raw.matchAll(/href="mailto:([a-z0-9._-]+@mcguireandhester\.com)\?Subject=Public Project: ([^"]+)"/gi)]
  if(!source||contacts.length!==1||clean(contacts[0][2])!==title||(fields.match(/Bid Date:/gi)||[]).length!==1)continue
  const cities=source[1].split(' / ').map(findCity)
  if(cities.some(c=>!c||c.region!==cities[0].region)||cities.length>2)continue
  const city=cities.map(c=>c.name).join(' / ')
  // Chabot College and the office city on this listing disagree.
  if(/Chabot College/i.test(title)&&city!=='Hayward')continue
  const {deadline}=ctx.localDate(source[2].replaceAll('-','/'))
  const due=Date.parse(deadline)
  if(!(due>ctx.now&&due<=ctx.now+180*86400000))continue
  const url='https://securecc.smartbidnet.com/External/PublicPlanRoom.aspx?Id='+m[1]+'&e=1'
  const line=record(ctx,{uid:'mch-'+m[1],title,city,url,deadline,stage:'Prime bid date',
   summary:'McGuire and Hester lists this bid date. Ask estimating which packages are available and when quotes are due. Registered subcontractors can request access to plans.'})
  if(line)items.push({...line,market:cities[0].region,calendarSource:mhIndex,estimatingOffice:contacts[0][1],
   documents:[{label:'Public bid calendar',url:mhIndex},{label:'Registration and plan access',url:mhRoom}]})
 }
 return items
}
export function mhContacts(m){
 if(m.calendarSource!==mhIndex||m.agency!=='McGuire and Hester'||m.stage!=='Prime bid date'||m.stale||m.disposition||m.disputed||
   !/^[a-z0-9._-]+@mcguireandhester\.com$/i.test(m.estimatingOffice)||!m.id?.startsWith('mhcalendar-'))return []
 return [{name:m.agency,role:'Estimating · request the trade cutoff',email:m.estimatingOffice,source:mhIndex,
   contactSource:mhIndex,listed:m.checkedAt?.slice(0,10),office:true,contractor:true}]
}
