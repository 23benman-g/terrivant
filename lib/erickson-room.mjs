// A subcontractor portal and two independent checks of the district's
// public schedule. An owner closing alone never creates a trade deadline.
import {createHash} from 'node:crypto'

const company='Erickson-Hall Construction Co.',city='San Diego',district='San Diego Unified School District'
const ref='LB27-0411-50-00-G1',slug='/san-diego-usd-lb27-0411-50-00-g1'
const root='https://www.sandiegousdplans.com/projects/936/'
const owner=root+'details'+slug,register=root+'addenda'+slug
const room='https://ericksonhall.com/Bid-Center/'
const submit='https://app.buildingconnected.com/projects/6af1ebc1d5c50d7624344d04/info'
const name='Erickson-Hall · Morse HS subcontractor portal'
const deadline='2027-01-12T14:00:00-08:00'
const active=now=>now>=Date.parse('2026-12-23T11:02:52-08:00')&&now<Date.parse(deadline)
const requireSource=ok=>{if(!ok)throw Error('Source format changed or unavailable')}
const clean=s=>s.replace(/<!--[\s\S]*?-->|<(script|style|template|s|del|strike)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
const plain=s=>s.replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160|#xA0);/gi,' ').replace(/&amp;/gi,'&').replace(/\s+/g,' ').trim()
const sha=s=>createHash('sha256').update(s).digest('hex')
const held=/\b(?:cancel(?:l)?ed|withdrawn|award(?:ed)?|closed|on hold|postponed|superseded|rescheduled|suspended|rebid|no longer accepting)\b/i
const title='Morse High School · campus modernization phase 4'
const eligibility='District proposals are restricted to eligible Group J primes. Verify the prime’s November 5 walk attendance, trade prequalification and project labor requirements before pricing.'
const rule='Submit through BuildingConnected by January 12 at 2 PM PT. Check Addenda 1–7 and the revised attachments. January 14 at 2 PM is the separate district deadline.'
function portal(html,ctx){
 const page=clean(html),body=plain(page)
 requireSource(ctx.url===room&&body.includes('Bid Center - Erickson Hall Construction')&&
   body.includes('Subcontractor Portal')&&body.includes('Current Bid Opportunities'))
 if(!active(ctx.now)||held.test(body.split('Current Bid Opportunities').at(-1).split('Join Our Bid List')[0]))return []
 const segments=page.split(/<div class="child-toggle">/i).slice(1)
 const matches=segments.filter(s=>/Morse HS|6905 Skyline Drive|LB27-0411/i.test(plain(s)))
 if(matches.length!==1)return []
 const block=matches[0].split('</table>')[0],text=plain(block)
 const links=[...block.matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi)].map(m=>m[1])
 if(!text.includes('Morse HS Whole Site Modernization Phase 4 | Bids Due: 1/12/2027')||
   !text.includes('6905 Skyline Drive, San Diego, CA 92114')||!text.includes('Bid Date: 1/12/2027 @ 2:00 PM')||
   !text.includes('Bid Submission: Please submit all bids via BuildingConnected')||!links.includes(submit)||
   held.test(text)||/\b(?:addend(?:um|a)|revised|extended)\b/i.test(text)||
   sha(text+'\n'+links.join('\n'))!=='0ffe3de291041c260e080535e46abe2b6299df4eb01d71d285cd3202784e6efe')return []
 return [{uid:'morse-phase-4',title,ref,agency:company,city,deadline,rule,eligibility,
   scope:'Electrical work, mechanical work, fire alarm devices, underground utilities, ornamental fencing and gates, tennis courts, softball field.',
   summary:'Remove the Building 600 boiler and coordinate mechanical and electrical work. Check new fire alarm devices by building, the underground utility limits and entry fencing. Request plans at planroom@ericksonhall.com. Submit only in BuildingConnected.'}]
}
function proof(ctx){
 return [{id:ctx.key,url:ctx.url,joinTo:'morse-check',ref}]
}
function schedule(html,ctx){
 const page=clean(html)
 requireSource(ctx.url===owner&&page.includes('San Diego USD - '+ref)&&page.includes('project-details'))
 if(!active(ctx.now)||held.test(plain(page)))return []
 const details=page.split('<div class="project-details ">')
 if(details.length!==2||!plain(page).includes('Morse High School Whole Site Modernization Ph. IV (LLB)'))return []
 const body=plain(details[1].split('</section>')[0])
 if(!body.includes('Accepting Bids')||!body.includes('Bid Date 1/14/27 2:00pm')||
    !body.includes('January 14, 2027, at 2:00 p.m.')||held.test(body)||
    sha(body)!=='313ea8b208ba3228d6f733b63156a06d7be9bf9a3c933f326aa2ca0603285f43')return []
 return proof(ctx)
}
// A new section can appear before the district uploads its first attachment.
// Verify the ordered headings independently of the existing file rows.
export function reviewedMorseSections(body){
 const headings=[...body.matchAll(/\bAddendum\s+(\d+)\s+\(click to expand\/collapse\)/gi)]
 const numbers=[...body.matchAll(/\bAddend(?:um|a)\s+(?:No\.?\s*|#\s*)?(\d+)/gi)]
 return headings.map(m=>m[1]).join(',')==='1,2,3,4,5,6,7'&&
   numbers.every(m=>/^[1-7]$/.test(m[1]))
}
function addenda(html,ctx){
 const page=clean(html)
 requireSource(ctx.url===register&&page.includes('San Diego USD - '+ref+' :: Addenda')&&page.includes('page-project-addenda'))
 const body=plain(page)
 if(!active(ctx.now)||!reviewedMorseSections(body)||held.test(body))return []
 // Hash the public register, including the A7 workbook and sizes. A new
 // revision or replaced file needs fresh review. No login or private plans.
 const files=[...page.matchAll(/<tr\s+class="file-(\d+)"[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>m[1]+':'+plain(m[2]))
 if(files.length!==27||!files[24].includes('Add No. 6 Extend Proposal Due Date')||
   !files[26].includes('Addendum 7 12.22.26')||
   sha(files.join('\n'))!=='3d05be94d75fb756334f7c0c0be5c503b5fec1352a533a7734a10070f8e7c578')return []
 return proof(ctx)
}
export const ericksonTrades=[['ehmorse',name,room,company,city,portal]]
export const ericksonEvidence=[
 ['sdmclock','San Diego Unified · Morse HS district closing',owner,district,city,schedule],
 ['sdmregister','San Diego Unified · Morse HS addenda',register,district,city,addenda]
]

export function reconcileErickson(records,results,now){
 const direct=results.filter(item=>item.source?.name===name)
 const confirmed=direct.length===1&&direct[0].source?.ok&&direct[0].source.url===room&&
  direct[0].records?.length===1&&!direct[0].records[0].stale&&
  ericksonEvidence.every(([key,label,url])=>{
  const group=results.filter(item=>item.source?.name===label)
  if(group.length!==1||!group[0].source.ok||group[0].source.url!==url||group[0].records?.length!==1)return false
  const [check]=group[0].records
  return !check.stale&&check.id===key&&check.url===url&&check.ref===ref&&check.joinTo==='morse-check'
 })
 return records.filter(r=>{
  if(!r.id?.startsWith('ehmorse-'))return true
  if(!confirmed||direct[0].records[0].id!==r.id||!active(now)||!r.invitation||r.stale||r.disputed||r.disposition||r.priorAttendance||
     r.source!==name||r.agency!==company||r.city!==city||r.url!==room||r.ref!==ref||r.title!==title||
     Date.parse(r.deadline)!==Date.parse(deadline)||r.rule!==rule||r.eligibility!==eligibility)return false
  r.quoteBasis='portal'
  r.documents=[{url:submit,label:'BuildingConnected submission · sign-in required'},
   {url:register,label:'District addenda · check for changes'},{url:owner,label:'District schedule and prime eligibility'}]
  return true
 })
}
