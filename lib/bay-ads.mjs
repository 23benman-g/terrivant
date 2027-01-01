// Supplemental trade ads use the existing public index and a fresh, linked
// notice. Dates in an index, agency bid dates and office addresses alone
// never establish an estimating cutoff or the location of a project.
import {createHash} from 'node:crypto'
import {findCity} from '../public/markets.js'

const clean=s=>s.replace(/<!--[\s\S]*?-->|<(script|style|template|s|strike|del)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
const plain=html=>clean(html)
 .replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160|#xa0);/gi,' ').replace(/&amp;/gi,'&')
 .replace(/&(?:rsquo|apos|#39);|’/gi,"'").replace(/[\s\u00a0]+/g,' ').trim()
const norm=s=>(s||'').toLowerCase().replace(/\band\b|&/g,' ').replace(/[^a-z0-9]+/g,' ').trim()
const same=(a,b)=>norm(a)===norm(b)&&!!norm(a)
const valid=s=>typeof s==='string'&&s.length>0&&s.length<1800000
const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',dateStyle:'short',timeStyle:'medium'})
const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
const months='January February March April May June July August September October November December'.split(' ')
const pad=n=>String(n).padStart(2,'0')
function date(raw){
 const m=/^(?:(\d{1,2})\/(\d{1,2})\/(20\d\d)|([a-z]+) (\d{1,2})(?:st|nd|rd|th)?,? (20\d\d))$/i.exec(raw)
 if(!m)return
 const month=+m[1]||months.findIndex(t=>t.toLowerCase()===m[4]?.toLowerCase())+1
 const ymd=(m[3]||m[6])+'-'+pad(month)+'-'+pad(+(m[2]||m[5]))
 const check=Date.parse(ymd+'T12:00:00Z')
 return Number.isFinite(check)&&new Date(check).toISOString().startsWith(ymd)?ymd:undefined
}
function wallTime(day,clock,weekday){
 const m=/^(?:noon|(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?m\.?)(?:\s*(PST|PDT|PT))?$/i.exec(clock)
 if(!day||!m||m[1]&&!(+m[1]>0&&+m[1]<=12)||
    weekday&&days[new Date(day+'T12:00Z').getUTCDay()].toLowerCase()!==weekday.toLowerCase())return
 const hh=m[1]?+m[1]%12+(/p/i.test(m[3])?12:0):12
 const stamp=day+'T'+pad(hh)+':'+(m[2]||'00')+':00'
 const times=['-07:00','-08:00'].map(z=>stamp+z).filter(x=>calendar.format(Date.parse(x)).replace(' ','T')===stamp)
 if(times.length!==1||/^p[sd]t$/i.test(m[4])&&!times[0].endsWith(/pst/i.test(m[4])?'-08:00':'-07:00'))return
 return times[0]
}
const changed=/\b(?:cancelled|canceled|suspended|postponed|rescinded|withdrawn|no longer accepting|not accepting|closed|on hold|re[- ]?bid|extended|rescheduled|revised|superseded|tentative|for budgeting|budget only|do not (?:submit|bid)|addend(?:um|a) (?:no\.?|#|\d)|(?:date|time|deadline) (?:change[d]?|moved|updated)|new bid date)\b/i
const napa='https://www.capublicnotice.com/advert/-notices_1032259'
const napaSource='Napa Valley Register · Arntz prequalification and RFIs'
const napaDate='2027-01-13T11:00:00-08:00'
const napaAd='https://www.sbeinc.com/advertising/cms.cfm?fuseaction=classified.detail&classifiedID=67969&pageID=52'
const napaKey='baynapa'
function napaProof(html,ctx){
 if(ctx.now>=Date.parse(napaDate))return []
 if(ctx.url!==napa||!valid(html))throw Error('Source format changed or unavailable')
 const t=plain(html)
 const start='Published in Napa Valley Register on December 17, 2026'
 if(!t.includes('CNPA Public Notices')||!t.includes(start)||!t.includes('Post Date: 12/17/2026'))throw Error('Source format changed or unavailable')
 const body=t.slice(t.indexOf(start),t.lastIndexOf('Post Date:'))
 const ok=!changed.test(t)&&!/\b(?:addend(?:a|um)|amend\w*|extensions?|correction|errat\w*|updated|disregard|invalidated|rescheduled|TBD|TBA)\b/i.test(body)&&[
  'Notice Inviting Subcontractor Bids','ARNTZ BUILDERS, INC.', 'Napa Valley Unified School District',
  'soliciting subcontractor bids for the Napa High School and Vintage High School Weight Rooms',
  'Bids will be received up to, but no later than, 11:00AM, on January 13, 2027.',
  'All bids shall be submitted via email to bid@arntzbuilders.com',
  'Bidders shall not contact the District or Design Team directly.',
  'Mechanical, Plumbing and Electrical subcontractors must submit their prequalification to the District prior to 11:00AM, on December 29, 2026',
  'submitted in writing to bid@arntzbuilders.com no later than 12:00 p.m. on Monday, January 4, 2027.'
 ].every(s=>body.includes(s))&&(t.slice(t.indexOf(start)).match(/\d{1,2}:\d{2}\s*[ap]\.?m/gi)||[]).length===3&&
  (body.match(/\b(?:[a-z]+ \d{1,2},? 20\d\d|\d{1,2}\/\d{1,2}\/\d{2,4})\b/gi)||[]).length===4
 return [{id:'baynapa-1032259',joinTo:'napa-eligibility',ok}]
}
export const bayEvidence=[[napaKey,napaSource,napa,'Arntz Builders, Inc.','Napa',napaProof]]
function hold(r,summary){
 r.disputed=true
 r.deadline=''
 r.stage='Check timing'
 r.summary=summary
 r.rule='Confirm timing and the current documents with the contractor before pricing.'
 delete r.questions
 delete r.walk
 delete r.corroborated
 delete r.quoteEmail
}
function annotateNapa(records,results,now){
 const r=records.find(m=>m.url===napaAd&&m.invitation&&m.city==='Napa'&&m.agency==='Arntz Builders, Inc.'&&!m.disputed&&!m.stale)
 if(!r||now>=Date.parse(napaDate))return
 const proof=results.find(s=>s.source?.name===napaSource&&s.source.ok)?.records.filter(a=>a.id==='baynapa-1032259'&&a.joinTo==='napa-eligibility')
 if(!proof?.length){
  // The live priced notice stands on its own. Do not imply that an
  // unavailable supplementary notice has independently confirmed it.
  r.eligibility='Prior district prequalification is required for mechanical, plumbing and electrical work. Verify eligibility and the RFI schedule with Arntz before pricing.'
  return
 }
 if(proof.length!==1||!proof[0].ok||Date.parse(r.deadline)!==Date.parse(napaDate)){
  hold(r,'The Napa legal notice or the contractor schedule changed. Check Arntz’s latest instructions for both schools.')
  return
 }
 const questions='2027-01-04T12:00:00-08:00'
 r.eligibility='Mechanical, plumbing and electrical firms had to submit district prequalification before 11 AM PT on December 29. Confirm approval before estimating. Check skilled workforce and DVBE requirements.'
 r.rule='Email quotations to Arntz by 11 AM PT on January 13. Direct correspondence only to Arntz. '+(now<Date.parse(questions)?'Written questions are due January 4 at noon PT.':'The January 4 question period has ended. Request the latest written clarifications.')
 r.questions=questions
 r.corroborated=napa
 r.documents=[...(r.documents||[]).filter(d=>d.url!==napa),{label:'Arntz bid notice · qualification and questions',url:napa}]
}

// The two school notices are fingerprinted in trade-ads.mjs. Include the
// actual meeting instructions only while those reviewed notices agree.
// Novato omits the meridiem. Never invent a meeting for its calendar.
function annotateWalks(records,now){
 const kitchen='https://www.capublicnotice.com/advert/-notices_1033334'
 const middle='https://www.capublicnotice.com/advert/-notices_1032553'
 for(const r of records){
  if(!r.invitation||r.stale||r.disputed||r.disposition)continue
  if(r.id?.startsWith('adn1033334-')&&r.url===kitchen&&r.city==='Novato'&&
    r.agency==='Ridgeview Builders, Inc.'&&r.deadline==='2027-01-19T22:00:00.000Z'&&
    r.questions==='2027-01-13T22:00:00.000Z'&&!r.walk&&now<Date.parse('2027-01-12T00:00:00-08:00')){
   r.rule='Email proposals to Ridgeview by 2 PM PT on January 19. The optional January 11 walk starts at Rancho Elementary, then moves to Lu Sutton. The notice says 3:00 without AM or PM. Confirm the time with Ridgeview before traveling.'
  }
  if((r.id?.startsWith('adn1032553-')&&r.url===middle||
    r.id?.startsWith('bcflint-')&&r.corroborated===middle)&&r.city==='Mill Valley'&&
    r.deadline==='2027-02-11T18:00:00.000Z'&&Date.parse(r.walk)===Date.parse('2027-01-12T14:00:00-08:00')&&now<Date.parse(r.walk)){
   r.eligibility='Complete FLINT prequalification. Mechanical, electrical, plumbing and fire protection firms must also prequalify with the district before bidding. Optional conference January 12 at 2 PM PT at 425 Sycamore Avenue, Mill Valley.'
  }
 }
}

// Fetch ad details only from numeric advert identifiers found in these
// two public indexes. No link in a free-text project description is followed.
const dbeRoot='https://www.dbejournal.com/'
const sbeRoot='https://www.sbeinc.com/advertising/sub_bid_requests.cfm'
const dbeLink=id=>'https://dbejournal.com/index.php?show_ad='+id
const sbeLink=id=>'https://www.sbeinc.com/advertising/cms.cfm?fuseaction=classified.detail&classifiedID='+id+'&pageID=52'
const allowedMarkets=new Set(['north','east','delta','peninsula','south'])
function jobLocation(raw){
 const loc=findCity(raw.replace(/^St\.\s+Helena$/i,'St Helena'))
 if(!loc||!allowedMarkets.has(loc.region)||loc.name==='North Bay')return
 return loc
}
const noAuto=/\b(?:Brookside Cottages|135-2505|57RR-112|Dublin\s*\/\s*Pleasanton Access|Miramonte High School Pool|04-2Q5804|Circle Regulator Replacement)\b/i
// These are the highest IDs in the Jan 1 launch review. Existing projects
// already have individual checks or were excluded for conflicting evidence.
// The parser below accepts only newly published notices.
const launchIds={dbeoutreach:69025,sbeindex:67992}
const briefName=s=>typeof s==='string'&&s.length>=2&&s.length<=135&&!/[<>@]|https?:|www\.|[\u0000-\u001F]/i.test(s)
const briefTitle=s=>typeof s==='string'&&s.length>=6&&s.length<=210&&!/[<>@]|https?:|www\.|[\u0000-\u001F]/i.test(s)
const one=(text,re)=>{
 const hits=[...text.matchAll(re)]
 return hits.length===1?hits[0]:undefined
}
function dbeIndex(body,now){
 const out=[]
 for(const [,id,html] of body.matchAll(/<a\b[^>]*?\shref=["']https:\/\/(?:www\.)?dbejournal\.com\/index\.php\?show_ad=([1-9]\d{3,8})["'][^>]*>([\s\S]*?)<\/a>/gi)){
  const agency=plain(one(html,/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)?.[1]||'')
  const hit=/ is soliciting certified .{1,330}? Project Name (.{6,210}?) Bid Date & Time (\d{1,2}\/\d{1,2}\/20\d\d)(?: at (\d{1,2}:\d\d(?: [AP]M)?))? Location ([A-Za-z .-]{2,48}), CA$/i.exec(plain(html))
  if(!hit||!briefName(agency)||!briefTitle(hit[1]))continue
  const loc=jobLocation(hit[4]),listed=date(hit[2])
  if(!loc||!listed||listed<calendar.format(now).slice(0,10)||Date.parse(listed)>now+180*86400000)continue
  out.push({key:'dbeoutreach',id,agency,title:hit[1],loc,listed,listedClock:hit[3],url:dbeLink(id)})
 }
 return out
}
function sbeIndex(body,now){
 const out=[]
 for(const [,tr] of body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
  const cells=[...tr.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>m[1])
  if(cells.length!==3||plain(cells[1])!=='CA')continue
  const link=one(cells[2],/<a\b[^>]*?\shref=["'](?:https:\/\/www\.sbeinc\.com\/advertising\/)?cms\.cfm\?fuseaction=classified\.detail&classifiedID=([1-9]\d{3,8})&pageID=52["'][^>]*>([\s\S]*?)<\/a>/gi)
  if(!link)continue
  const [agency,...titleFields]=plain(link[2]).split(' - '),title=titleFields.join(' - ')
  const posted=date(plain(cells[0]))
  if(!posted||posted>calendar.format(now).slice(0,10)||Date.parse(posted)<now-100*86400000||!briefName(agency)||!briefTitle(title))continue
  const id=link[1]
  out.push({key:'sbeindex',id,title,agency,url:sbeLink(id)})
 }
 return out
}
export function bayAdCandidates(body,feed,now){
 if(!valid(body)||!feed)return []
 const items=feed.key==='dbeoutreach'&&feed.url===dbeRoot?dbeIndex(clean(body),now):
  feed.key==='sbeindex'&&feed.url===sbeRoot?sbeIndex(clean(body).replace(/&amp;/g,'&'),now):[]
 const seen=new Set(),repeats=new Set()
 for(const item of items){
  if(seen.has(item.id))repeats.add(item.id)
  seen.add(item.id)
 }
 return items.filter(c=>+c.id>launchIds[c.key]&&!repeats.has(c.id)&&!changed.test(c.title)&&!noAuto.test(c.title))
}

// Require a full calendar date, an unambiguous local time, and a phrase
// that explicitly requests prices. A bid opening near such a phrase, a date
// in a paragraph header or a relative lead time is insufficient.
const marker=/\b(?:subcontractor (?:bids|proposals)|sub-bids|quotes|quotations) (?:(?:must be (?:submitted|received)|are (?:requested|due)|requested|due) )?(?:no later than|by)\b[: ]*|\b(?:subcontractor (?:bids|proposals)|sub-bids|quotes|quotations) (?:are )?due\b[: ]*(?:on )?|\bsubmit (?:your )?(?:quotes|quotations|sub-bids) (?:no later than|by)\b[: ]*/gi
function exactTime(tail){
 const after=/^(?:(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),? )?([A-Za-z]+ \d{1,2}(?:st|nd|rd|th)?,? 20\d\d|\d{1,2}\/\d{1,2}\/20\d\d),? (?:at |by |@ )?((?:\d{1,2}(?::[0-5]\d)?\s*[ap]\.?m\.?|noon)(?: (?:PST|PDT|PT))?)(?=[.,;\s]|$)/i.exec(tail)
 const before=/^((?:\d{1,2}(?::[0-5]\d)?\s*[ap]\.?m\.?|noon)(?: (?:PST|PDT|PT))?),? (?:on )?(?:(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),? )?([A-Za-z]+ \d{1,2}(?:st|nd|rd|th)?,? 20\d\d|\d{1,2}\/\d{1,2}\/20\d\d)(?=[.,;\s]|$)/i.exec(tail)
 if(!!after===!!before)return
 const rest=tail.slice((after||before)[0].length)
 if(/^[\s,.;]*(?:(?:or|until|through|except)\b|and (?:\d|[A-Z][a-z]+ \d)|(?:[EMCA][SD]?T|UTC|GMT)\b|[-–—]\s*\d)/i.test(rest))return
 return after?wallTime(date(after[2]),after[3],after[1]):wallTime(date(before[3]),before[1],before[2])
}
// DBE Journal sometimes prints afternoon times as “02:00”. Without a
// meridiem, only 13–23 identify a later opening unambiguously here.
function listedOpening(c){
 if(!c.listed||!c.listedClock)return
 const afternoon=/^(1[3-9]|2[0-3]):([0-5]\d)$/.exec(c.listedClock)
 return wallTime(c.listed,afternoon?(+afternoon[1]-12)+':'+afternoon[2]+' PM':c.listedClock)
}
// A&B publishes a fixed clock on the bid date, not an hours-before
// formula. Only accept its complete request and estimator routing with
// one earlier time, corroborated by the matching index and detail header.
function bidDayQuote(c,body){
 if(c.key!=='dbeoutreach'||!/^a b construction(?: inc)?$/.test(norm(c.agency))||
    !/\bA\s*&\s*B Construction (?:is an Equal Opportunity Employer and )?requests Subcontractor Quotes from all qualified subcontractors and suppliers\b/i.test(body)||
    !/\bbids@a-bconstruction\.net is the lead estimator for this project\b/i.test(body)||
    (body.match(/@/g)||[]).length!==1||
    (body.match(/\b(?:midnight|noon|\d{1,2}(?::\d\d)?\s*[ap]\.?m\.?|\d{1,2}:\d\d)(?=\W|$)/gi)||[]).length!==1||
    /\b(?:not|except|unless|instead|previous|old|formerly|only if|no later than|due|alternate|alternative|retract\w*|deadline|ignore|disregard|correction|closing|bid opening|addendum|addenda|amended)\b|\d{1,2}\/\d{1,2}\/\d{2}/i.test(body.replace(/including but not limited to/gi,'')))return
 const request=one(body,/(?:^|[.?!] )All proposals\/quotes should be emailed to the Lead Estimator(?: or faxed to \(510\) 982-3636)? prior to (\d{1,2}:[0-5]\d [AP]M(?: P[DS]?T)?) on the Bid Date\.(?= |$)/gi)
 const opening=listedOpening(c)
 const cutoff=request&&wallTime(c.listed,request[1])
 if(cutoff&&opening&&Date.parse(cutoff)<Date.parse(opening))return cutoff
}
function quoteClock(body,ad){
 const hit=one(body,marker)
 if(!hit)return
 const pre=body.slice(Math.max(0,hit.index-75),hit.index).split(/[.!?] /).at(-1)
 if(/\b(?:not|no|declin\w*|ignore|disregard|previous|old|former|extended|amend\w*|late|after|owners?|agency|prime bid|district|city|county|budget\w*|indicative|preliminary)\b/i.test(pre))return
 const cutoff=exactTime(body.slice(hit.index+hit[0].length,hit.index+hit[0].length+110))
 if(!cutoff)return
 // An index "02:00" may not mean 2 AM. Do not guess. A same-day DBE
 // quote needs the later, fully specified opening in the notice as well.
 const openings=[...body.matchAll(/\b(?:bid (?:date|opening|time)|(?:agency|prime|owner(?:'s)?) (?:bids?|proposals?) (?:are )?due)(?: and time)?(?: is| on)?[\s:@]+/gi)]
 const clocks=body.match(/\b(?:noon|midnight|\d{1,2}(?::[0-5]\d)?\s*[ap]\.?m\.?|\d{1,2}:[0-5]\d)(?=\W|$)/gi)||[]
 if(openings.length>1||clocks.length!==1+openings.length)return
 if(openings.length===1){
  const start=openings[0].index+openings[0][0].length
  const owner=exactTime(body.slice(start,start+110))
  const listed=listedOpening(ad)
  if(!owner||Date.parse(cutoff)>=Date.parse(owner)||ad.listed&&owner.slice(0,10)!==ad.listed||listed&&listed!==owner)return
 }else if(ad.listed===cutoff.slice(0,10))return
 return cutoff
}
function dbeDetail(c,t){
 if(c.url!==dbeLink(c.id)||!t.includes('DBE Journal'))return
 const ad=one(t,/Find Subcontract Opportunities (.{1,17500}?) Copyright/g)?.[1]
 if(!ad||!norm(ad).includes(norm(c.agency)+' is seeking qualified '))return
 const hit=one(ad,/ Project Name (.{6,210}?) Bid\/Contract # (.{0,115}?) ?Awarding Agency (.{1,175}?) Project Location ([A-Za-z .-]+)(?:, [A-Za-z ]+ County)?, CA Bid Date (\d{1,2}\/\d{1,2}\/20\d\d)(?: at (\d{1,2}:\d\d(?: [AP]M)?))? Project Details /gi)
 if(!hit||!same(hit[1],c.title)||!same(hit[4],c.loc?.name)||date(hit[5])!==c.listed||hit[6]!==c.listedClock)return
 return {text:ad.slice(hit.index+hit[0].length),loc:c.loc,ad}
}
function sbeDetail(c,t){
 if(c.url!==sbeLink(c.id))return
 const ad=one(t,/Media Kit Sub Bid Requests (.{1,17500}?) Email To Friend/g)?.[1]
 if(!ad||!norm(ad).endsWith(norm(c.agency+' '+c.title)))return
 // Only an explicit project or jobsite address can place the contractor.
 // Mailing addresses and city names in a contractor's name are ignored.
 const place=one(ad,/\b(?:Project Location|Project Site|Job Site|Jobsite): (?:[^,]{1,115}, )?([a-z .-]{2,48}), (?:CA|California)\b/gi)
 const loc=place&&jobLocation(place[1])
 if(!loc)return
 return {text:ad,loc,ad}
}
function requestedScope(text){
 const list=text.match(/\b(?:Trades (?:needed|requested)|Scopes requested|Subtrades needed|Quotes needed|Requested trades)(?: but not limited to)?: ([^.;@]{3,280})(?=[.;])/i)?.[1]||''
 return /\b(?:not|no|exclude\w*|by others|except|optional)\b|[<>]/i.test(list)?'':list
}
function bidDayScope(text){
 const raw=one(text,/following items of work, including but not limited to: (.{3,850}?) Plans and Specifications\b/gi)?.[1]
 return raw&&!/[<>@]|https?:|\b(?:exclude\w*|optional|by others)\b/i.test(raw)?raw:''
}
export function parseBayAd(c,html,now){
 if(!valid(html)||!c||!briefName(c.agency)||!briefTitle(c.title)||!/^[1-9]\d{3,8}$/.test(c.id))return
 const t=plain(html)
 if(changed.test(t)||noAuto.test(t)||/\b(?:EST|EDT|MST|MDT|CST|CDT|GMT|UTC|Central Time|Eastern Time|Mountain Time|TBD|TBA|pending|correction|retraction|disregard|amendment|extension requested)\b/i.test(t))return
 if(/\b(?:minutes?|hours?|days?) (?:before|prior to|ahead of) (?:the )?(?:bid|opening|close)\b/i.test(t))return
 if(/\b(?:no|not seeking|excluding|excluding all|without|not soliciting) (?:sub-?contractors?|trade partners?)\b|\b(?:materials?|suppliers?|primes?|consultants?) only\b/i.test(t))return
 const d=c.key==='dbeoutreach'?dbeDetail(c,t):c.key==='sbeindex'?sbeDetail(c,t):undefined
 if(!d||!d.loc||!allowedMarkets.has(d.loc.region)||!jobLocation(d.loc.name)||
   !/\b(?:sub-?contractors?|sub-bids|subs and suppliers|trade partners?)\b/i.test(d.text)||
   !/(?:[a-z0-9.+_-]{1,64}@[a-z0-9.-]{2,100}\.[a-z]{2,12}\b|Building ?Connected\b)/i.test(d.text))return
 const bidDay=bidDayQuote(c,d.text)
 if(!bidDay&&!/\b(?:email|e-mail|submit|send|fax|upload|deliver)\b/i.test(d.text))return
 const deadline=bidDay||quoteClock(d.text,c)
 if(!deadline||!(Date.parse(deadline)>now&&Date.parse(deadline)<=now+180*86400000)||c.listed&&deadline.slice(0,10)>c.listed)return
 const label=c.key==='dbeoutreach'?'DBE Journal':'Small Business Exchange'
 return {uid:c.url,url:c.url,title:c.title,agency:c.agency,city:d.loc.name,deadline,
  ref:label+' '+c.id,scope:bidDay?bidDayScope(d.text):requestedScope(d.text),
  version:createHash('sha256').update(d.ad).digest('hex').slice(0,24),
  rule:bidDay?'Send pricing to A&B’s lead estimator before the displayed Pacific cutoff on bid day. Review the subcontract, insurance and bonding requirements.':
   'The contractor specifies a quote time in its '+label+' request. Check the linked notice for delivery instructions and confirm the latest addenda.',
  eligibility:'Check license, certification and walk requirements before pricing.',
  summary:'Subcontractor pricing requested by '+c.agency.replace(/\.$/,'')+'. Verify the work package, exclusions and bid documents in the published invitation.'}
}

// Check prior discoveries first. Give fresh North Bay listings priority and
// rotate the rest to avoid repeatedly loading the same unsuccessful ads.
// Never renew a prior cutoff on network failure or for an unchecked ad.
export async function discoverBayAds({body,feed,records,now,previous=[],signal,read,tradeNotice}){
 const list=bayAdCandidates(body,feed,now)
 if(!list.length)return records
 const prior=new Map(previous.filter(r=>r.source===feed.name&&r.bayAd).map(r=>[r.url,r]))
 const fresh=list.filter(c=>!prior.has(c.url)).sort((a,b)=>Number(b.id)-Number(a.id))
 const pinned=list.filter(c=>prior.has(c.url)).sort((a,b)=>Number(!prior.get(a.url).deadline)-Number(!prior.get(b.url).deadline))
 const north=c=>c.loc?.region==='north'||/\b(?:Marin|Sonoma|Napa|Novato|Petaluma|Santa Rosa|San Rafael|Mill Valley|Kenwood|Sebastopol|Calistoga|Rohnert Park)\b/i.test(c.title)
 function rotate(rows){
  const n=Math.floor(now/1800000)%Math.max(rows.length,1)
  return [...rows.slice(n),...rows.slice(0,n)]
 }
 const queue=[...pinned,...rotate(fresh.filter(north)),...rotate(fresh.filter(c=>!north(c)))].slice(0,8)
 const rows=new Map(records.map(r=>[r.url,r]))
 const discovered=new Map()
 const abort=AbortSignal.timeout(11000)
 const budget=signal?AbortSignal.any([signal,abort]):abort
 await Promise.all(Array.from({length:Math.min(queue.length,2)},async()=>{
  while(queue.length&&!budget.aborted){
   const c=queue.shift()
   let html
   try{
    html=await read(c.url,AbortSignal.any([budget,AbortSignal.timeout(4800)]))
   }catch(e){
    // Respect a publisher's denial, retry interval or rate limit for the
    // remaining details on that host. Existing confirmations still age out.
    if(e?.hold||/^HTTP (?:401|403|429)/.test(e?.message))queue.length=0
    continue
   }
   if(budget.aborted)return
   const item=parseBayAd(c,html,now)
   if(!item)continue
   const old=prior.get(c.url)
   if(old&&(!same(item.agency,old.agency)||!same(item.city,old.city)||!same(item.title,old.title)))continue
   const checked=tradeNotice(()=>[item])('',{...feed,url:c.url,agency:item.agency,city:item.city,now})
   if(checked.length===1)discovered.set(c.url,{...checked[0],bayAd:true,instructionVersion:item.version})
  }
 }))
 for(const c of list){
  if(discovered.has(c.url))rows.set(c.url,discovered.get(c.url))
  else if(prior.has(c.url)){
   const old=prior.get(c.url)
   if(!old.deadline&&!old.heldUntil||Date.parse(old.deadline||old.heldUntil)<=now)continue
   const r={...old,heldUntil:old.deadline||old.heldUntil}
   hold(r,'The current notice could not confirm the earlier trade cutoff. Recheck the contractor’s request before relying on it.')
   delete r.checkedAt
   delete r.stale
   rows.set(c.url,r)
  }
 }
 return [...rows.values()]
}

const contractor=s=>norm(s).replace(/\b(?:inc|co|llc|lp|company|corporation|corp|incorporated)\b/g,'').replace(/\s+/g,' ').trim()
const identity=(a,b)=>!!a.agency&&!!b.agency&&contractor(a.agency)===contractor(b.agency)&&same(a.city,b.city)
const overlap=(a,b)=>{
 if(a.url===b.url)return true
 if(!identity(a,b))return false
 if(a.deadline&&b.deadline&&Date.parse(a.deadline)===Date.parse(b.deadline))return true
 const x=norm(a.title),y=norm(b.title)
 if(x===y||Math.min(x.length,y.length)>=15&&(x.includes(y)||y.includes(x)))return true
 const keys=s=>new Set(s.split(' ').filter(w=>w.length>3&&!/^(project|contract|improvements|construction|with|phase)$/.test(w)))
 const left=keys(x),right=keys(y)
 const common=[...left].filter(w=>right.has(w)).length
 return common>=2&&common>=Math.min(left.size,right.size)*.75
}
export function reconcileBayAds(records,results,now=Date.now()){
 annotateNapa(records,results,now)
 annotateWalks(records,now)
 const dedicated=records.filter(r=>!r.bayAd&&r.invitation)
 const additions=[]
 for(const item of records.filter(r=>r.bayAd)){
  // A reviewed plan room always wins over a rediscovered ad. Never count
  // the same closing twice or use an ad to move a reviewed portal clock.
  if(dedicated.some(m=>overlap(m,item)))continue
  const prior=additions.find(m=>overlap(m,item))
  if(!prior){additions.push(item);continue}
  if(prior.disputed||item.disputed||Date.parse(prior.deadline)!==Date.parse(item.deadline)){
   hold(prior,'Public notices identify different quote times. Ask the contractor for the revised cutoff.')
  }else if(item.url!==prior.url){
   prior.corroborated=item.url
   prior.documents=[...(prior.documents||[]),{label:'Additional quote notice',url:item.url}]
  }
 }
 if(!records.some(r=>r.bayAd))return records
 const covered=new Set([...additions,...dedicated].map(m=>m.url))
 return records.filter(m=>!m.bayAd&&(m.invitation||m.stage!=='Sub-bids only'||!covered.has(m.url))).concat(additions)
}
