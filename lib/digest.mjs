// Send only to previously verified, opted-in members. Each POST and each
// idempotency key represents one recipient and one Pacific calendar day.
import {escape,font,table,small,mailHeader,mailButton,mailEnd} from './mail-layout.mjs'
import {createHash} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
import {specialties,matchScope,excludedTrade,studyOnly} from './specialties.mjs'

const zone = 'America/Los_Angeles'
const pacific = new Intl.DateTimeFormat('sv-SE', {timeZone:zone,dateStyle:'short'})
const weekday = new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short'})
const hour = new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'2-digit',hourCycle:'h23'})
const time = new Intl.DateTimeFormat('en-US', {timeZone:zone,month:'short',day:'numeric',
  year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
const dayMs = 86400000
const trim = (s,n=170) => String(s ?? '').replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n)
// Keep the display limit separate from search normalization. Leave room for
// an ellipsis so a shortened scope cannot be mistaken for the whole notice.
function excerpt(value,limit) {
  const text=trim(value,limit+1)
  if(text.length<=limit)return text
  const space=text.lastIndexOf(' ',limit-1)
  const end=space>0?space:limit-1
  return text.slice(0,end).replace(/[\uD800-\uDBFF]$/,'').replace(/[ ·,;:]+$/,'')+'…'
}
// Front-load addenda and eligibility, then prefer a complete sentence to a
// long fragment. The source link always accompanies the excerpt.
function summaryOf(item){
  const value=[item.addenda,item.eligibility,item.summary].filter(Boolean).join(' · ')
  const short=excerpt(value,166)
  if(!short.endsWith('…'))return short
  const endings=[...short.matchAll(/[.!?](?= (?:[A-Z]|·))/g)]
  const last=endings.at(-1)?.index
  return last>=71?short.slice(0,last+1):short
}
const email = s => typeof s === 'string' && s.length <= 254 && /^[^\s<>,;@]+@[^\s<>,;@]+\.[^\s<>,;@]+$/.test(s)

function link(value) {
  try {
    if (typeof value !== 'string' || value.length>2048 || /[<>\x00-\x1f\x7f]/.test(value)) return ''
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href
  } catch {}
  return ''
}

function config() {
  const {RESEND_API_KEY:key, ALERT_FROM:from, APP_URL:site='https://terrivant.vercel.app'} = process.env
  if (!/^re_[\w-]{6,}$/.test(key) || !from || /[\r\n]/.test(from) || !link(site)) return null
  const sender = from.match(/^[^<>]{1,80}<([^<>]+)>$/)?.[1] ?? from
  if (!email(sender) || /@resend\.dev$/i.test(sender)) return null
  return {key,from,settings:new URL('/account',site).href,brief:new URL('/find-work',site).href}
}

export const mailReady = () => Boolean(config())

// A frequency alone never grants consent. Older records have just the daily
// opt-in. Both schedules share lastDay and a provider key so a schedule change
// or a second cron tick cannot send two briefs on the same Pacific date.
const frequency = account => account.frequency===undefined ? 'daily' : account.frequency
export function digestDue(account,now=Date.now()) {
  if(account?.enabled!==true || account.lastDay>=pacific.format(now))return false
  const schedule=frequency(account)
  return schedule==='daily' || (schedule==='weekly' && weekday.format(now)==='Mon' && hour.format(now)==='07')
}

function sameSubscription(account,current,now) {
  return digestDue(current,now) && frequency(current)===frequency(account) &&
    ['id','email','city','trade'].every(key=>current[key]===account[key])
}

const normalize = s => trim(s,1500).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const any = /^(|all|any|all cities|all trades|all areas|east bay)$/
const aliases = {
  tile:specialties.Tile,
  flooring:/\b(?:flooring|carpeting|floor coverings?)\b/,
  drywall:/\b(?:drywall|gypsum board|sheetrock)\b/,
  'millwork finish carpentry':/\b(?:millwork|casework|cabinetry|finish carpentry)\b/,
  electrical:/\b(electrical(?! rooms?\b)|electricians?|generators?|switchgear|power distribution|rewiring|lighting|wiring)\b/,
  hvac:/\b(hvac|mechanical(?! rooms?\b)|cooling|ventilation|chillers?|air conditioning)\b/,
  plumbing:/\b(plumbing|plumbers?|water piping|sanitary piping|water heaters?)\b/,
  concrete:/\b(concrete|sidewalks?|curb ramps?|flatwork)\b/,
  roofing:/\b(roofing|roofs?|reroof\w*|waterproofing)\b/,
  landscaping:/\b(landscap\w*|irrigation|planting|vegetation)\b/,
  civil:/\b(civil|grading|paving|pavement|asphalt|roadway|earthwork)\b/
}
const knownTrades=new Map(Object.keys(specialties).map(trade=>[normalize(trade),trade]))

// Check the actual scope before trusting a title or an automatic board
// category. Keep fields independent: adjacent tokens from two fields
// must not create a new phrase or hide a "by others" qualification.
function relevantTrade(item,trade){
  const category=knownTrades.get(trade)
  const pattern=Object.hasOwn(aliases,trade)?aliases[trade]:specialties[category]
  const declared=normalize(item.trade)
  const description=[item.scopeText,item.summary].map(value=>trim(value,1500)).filter(Boolean).join('. ')
  const subject=trim(item.title,500)
  const text=subject+'. '+description
  const tagged=(' '+declared+' ').includes(' '+trade+' ')
  if(trade!=='professional services'&&studyOnly(text))return false
  const documented=Array.isArray(item.scopeClues)&&item.scopeClues.some(c=>!c?.historic&&normalize(c?.trade)===trade&&
    c?.term&&!/^Closed work package/i.test(c.term)&&(!pattern||matchScope(c.term,pattern)!==null))
  if(pattern){
    const scope=matchScope(description,pattern)
    const heading=matchScope(subject,pattern)
    if(scope===null||!scope&&heading===null)return false
    if(category&&!scope&&(excludedTrade(description,category)||excludedTrade(subject,category)))return false
    if(trade==='electrical'){
      // Low-voltage wiring, fixture design and lighting studies are not
      // by themselves an electrical installation package.
      const direct=matchScope(description,specialties.Electrical)
      const specific=direct===undefined?matchScope(subject,specialties.Electrical):direct
      if(specific===null||!specific&&/\b(?:low[- ]voltage[- ]only|(?:low[- ]voltage|data|telecom|fiber[- ]optic|alarm) wiring)\b/i.test(text))return false
      if(specific)return true
    }
    if(scope||heading)return true
    // A room name in a finish package is not a request for its MEP trade.
    if(!documented&&/\b(?:flooring|tiles?|painting|drywall|ceilings?|door hardware|carpeting)\b/i.test(text)&&(
       trade==='electrical'&&/\belectrical rooms?\b/i.test(text)||
       trade==='hvac'&&/\bmechanical rooms?\b/i.test(text)||
       trade==='plumbing'&&/\brestrooms?\b/i.test(text)))return false
  }
  if(tagged||documented)return true
  const keywords=Array.isArray(item.keywords)?item.keywords:[item.keywords]
  if(keywords.some(v=>normalize(v)===trade||pattern&&matchScope(trim(v,160),pattern)))return true
  if(trade==='tile'||trade==='striping')return false
  return [subject,description].some(field=>(' '+normalize(field)+' ').includes(' '+trade+' '))
}

function match(item,city,trade) {
  if (!any.test(city) && normalize(item.city)!==city && !String(item.city).split(/\s*[/,;|]\s*/).some(s=>normalize(s)===city)) return false
  if (any.test(trade)) return true
  return relevantTrade(item,trade)
}

function select(records,account,now) {
  const city = normalize(account.city)
  const trade = normalize(account.trade)
  // Include changes since last Monday at the same Pacific wall-clock time.
  // The week can be 167 or 169 hours across a daylight-saving transition.
  const prior = now-7*dayMs
  const since = account.frequency==='weekly'
    ? prior+(Number(hour.format(now))-Number(hour.format(prior)))*3600000
    : now-dayMs
  const unique = new Set()
  const matches = []
  for (const item of records) {
    if (!item?.id || unique.has(item.id) || !trim(item.title) || !link(item.url) ||
        !match(item,city,trade) || item.active === false || item.stale || item.disputed || item.disposition ||
        /\b(closed|withdrawn|cancelled|canceled|rejected|awarded|complete|completed|postponed|on hold|suspended|expired)\b/i.test(item.stage)) continue
    const checked = Date.parse(item.checkedAt || item.changedAt)
    const changed = Date.parse(item.changedAt)
    // Stale sources or a time without a zone cannot establish an actionable deadline.
    if (!Number.isFinite(checked) || checked < now - dayMs || checked > now + 60000) continue
    const deadline = item.deadline ? Date.parse(item.deadline) : Infinity
    if (item.deadline && (!/T.*(?:Z|[+-]\d\d:\d\d)$/i.test(item.deadline) || !(deadline>now))) continue
    const listed = item.listedDate || item.summary?.match(/Listed date (20\d\d-\d\d-\d\d)/)?.[1]
    if (listed && (listed<pacific.format(now)||listed===pacific.format(now)&&item.stage!=='Sub-bids only')) continue
    unique.add(item.id)
    const recent = changed > since && changed <= now
    const soon = deadline <= now+7*dayMs
    const stage = trim(item.stage,60) || 'Agency listing'
    const due = Number.isFinite(deadline) ? ' · '+time.format(deadline) : listed?' · '+listed+' · Confirm time':''
    const previous = Date.parse(item.previousDeadline)
    const revised = recent && Number.isFinite(previous) && previous !== deadline ?
      ' · Previously '+time.format(previous) : ''
    matches.push({quote:item.invitation||stage==='Trade quote requested',title:excerpt(item.title,180),url:link(item.url),deadline,changed:changed||0,
      recent,soon,stage,listed,revised:revised.replace(/^ · /,''),where:[trim(item.city,65),trim(item.agency||item.source,85)].filter(Boolean).join(' · '),
      detail:stage+due+revised,summary:summaryOf(item)})
  }
  matches.sort((a,b)=>Number(b.soon)-Number(a.soon)||Number(b.quote)-Number(a.quote)||a.deadline-b.deadline||b.changed-a.changed||a.title.localeCompare(b.title))
  const updates = matches.filter(x=>x.soon||x.recent)
  return updates.length ? updates.slice(0,8) : account.watchlist===false ? [] : matches.slice(0,4)
}

const issueDate = new Intl.DateTimeFormat('en-US',{timeZone:zone,month:'long',day:'numeric',year:'numeric'})
const dayLabel = new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',month:'short',day:'numeric'})
const calendarDate = new Intl.DateTimeFormat('en-US',{timeZone:zone,month:'short',day:'numeric'})
const hourLabel = new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'numeric',minute:'2-digit',timeZoneName:'short'})
function listing(m,day,tomorrow){
  const timed=Number.isFinite(m.deadline)
  const date=timed?pacific.format(m.deadline):''
  const today=date===day
  const relative=today?'Today':date===tomorrow?'Tomorrow':''
  const when=timed?(relative?relative+', '+calendarDate.format(m.deadline):dayLabel.format(m.deadline)+(day.slice(0,4)===date.slice(0,4)?'':', '+date.slice(0,4)))+' · '+hourLabel.format(m.deadline)
    :m.listed?m.listed+' · Confirm time':''
  const stamp=when?'<div style="'+font+'display:inline-block;font-size:15px;line-height:21px;font-weight:700;color:'+
    (today?'#ffffff;background-color:#205c60':'#184c4e;background-color:#e2f4f3')+';border-radius:3px;padding:5px 10px">'+escape(when)+'</div>':''
  const stage='<div style="'+small+'">'+escape(m.stage)+'</div>'
  return '<tr><td class="side" style="padding:23px 34px 0;overflow-wrap:anywhere;word-break:break-word">'+
   table+'<tr><td class="type" style="vertical-align:middle">'+stage+'</td>'+
   (stamp?'<td class="due" align="right" style="vertical-align:middle">'+stamp+'</td>':'')+'</tr></table>'+
   (m.revised?'<p style="'+font+'margin:7px 0 0;font-size:14px;line-height:21px;color:#526669">'+escape(m.revised)+'</p>':'')+
   '<h2 style="'+font+'font-size:21px;line-height:27px;font-weight:600;letter-spacing:-.35px;margin:10px 0 5px">'+
   '<a href="'+escape(m.url)+'" style="text-decoration:none;color:#183f42">'+escape(m.title)+'</a></h2>'+
   (m.where?'<p style="'+font+'margin:0 0 9px;font-size:15px;line-height:22px;color:#246d71;font-weight:600">'+escape(m.where)+'</p>':'')+
   (m.summary?'<p style="'+font+'margin:0;font-size:15px;line-height:23px;color:#42585a">'+escape(m.summary)+'</p>':'')+
   '<div style="padding:2px 0 9px;border-bottom:1px solid #d9e4e4"><a href="'+escape(m.url)+'" style="'+font+'color:#205c60;font-size:15px;line-height:22px;font-weight:600;display:inline-block;padding:11px 0;text-decoration:underline">View original notice</a></div></td></tr>'
}

function message(account,items,cfg,day) {
  const unsubscribe=link(account.unsubscribe)
  const area=trim(account.city,60)||'All markets'
  const trade=trim(account.trade,55)||'All trades'
  const weekly=!account.urgent && account.frequency==='weekly'
  const heading=account.urgent?'Priority bid update':weekly?'Your weekly brief':items.some(m=>m.soon)?'Upcoming deadlines':
    items.some(m=>m.recent)?'New and updated listings':'Your watchlist'
  const sample=account.sample===true
  const issue=Date.parse(day+'T12:00:00Z')
  const tomorrow=pacific.format(issue+dayMs)
  const count=d=>items.filter(m=>Number.isFinite(m.deadline)&&pacific.format(m.deadline)===d).length
  const stats=[[items.length,items.length===1?'Listing':'Listings']]
  if(weekly)stats.push([items.filter(m=>m.soon).length,'Due within 7 days'],[items.filter(m=>m.quote).length,'Trade requests'])
  else if(items.some(m=>m.soon))stats.push([count(day),'Due today'],[count(tomorrow),'Due tomorrow'])
  else stats.push([items.filter(m=>m.quote).length,'Trade requests'],[items.filter(m=>Number.isFinite(m.deadline)).length,'Timed deadlines'])
  const overview=stats.map(([n,label])=>n+' '+label.toLowerCase()).join(' · ')
  const intro=area+' · '+trade+' · '+issueDate.format(issue)
  const note='Check the original notice for addenda and eligibility. Subcontractor quotes may be due before the prime bid.'
  const reason=account.urgent?'You enabled priority updates for your filters and saved projects.':sample?'This is your requested test. Your alert settings have not changed.':weekly?'You chose a weekly brief on Mondays for your area and trade.':'You received this brief because you enabled daily alerts.'
  const lines=items.map(m=>[m.detail,m.title,m.where,m.summary,m.url].filter(Boolean).join('\n'))
  const text=['Terrivant · '+heading,intro,overview,...lines,note,(weekly?'View matching projects at ':'Open your morning brief at ')+cfg.brief,reason,
    'Manage alerts at '+cfg.settings,...(sample?[]:['Unsubscribe at '+unsubscribe])].join('\n\n')
  const cells=stats.map(([n,label],i)=>'<td width="33%" align="center" style="'+font+(i?'border-left:1px solid #b9d9d8;':'')+
      'vertical-align:top;color:#205c60"><div style="font-size:29px;font-weight:400;line-height:34px">'+n+'</div>'+
      '<div style="font-size:14px;line-height:20px;margin-top:3px">'+label+'</div></td>').join('')
  const html=mailHeader({site:cfg.settings,title:weekly?'Terrivant weekly brief':'Terrivant daily brief',preview:overview+' · '+trade+' · '+items[0].title,
    date:issueDate.format(issue),label:area+' · '+trade,heading})+
    '<tr><td class="stats" bgcolor="#e8f6f5" style="padding:0 20px 24px;background-color:#e8f6f5">'+table+'<tr>'+cells+'</tr></table></td></tr>'+
    items.map(m=>listing(m,day,tomorrow)).join('')+
    '<tr><td class="side" style="padding:25px 34px 28px">'+
    mailButton(cfg.brief,weekly?'View matching projects':'Open my morning brief')+
    '<p style="'+font+'font-size:14px;line-height:21px;color:#526669;margin:17px 0 0">'+note+'</p></td></tr>'+
    '<tr><td class="side" bgcolor="#f2f7f7" style="padding:21px 34px 26px;'+font+'font-size:14px;line-height:21px;background-color:#f2f7f7;color:#526669">'+
    '<strong style="color:#205c60">Terrivant Commercial Intelligence</strong><br>'+reason+
    '<div style="margin-top:10px"><a style="color:#205c60;text-decoration:underline" href="'+escape(cfg.settings)+'">Manage alerts</a>'+
    (sample?'':' &nbsp;·&nbsp; <a style="color:#205c60;text-decoration:underline" href="'+escape(unsubscribe)+'">Unsubscribe</a>')+
    '</div>'+mailEnd
  return {from:cfg.from,to:[account.email],subject:(sample?'[Test] ':'')+'Terrivant · '+heading+' in '+area,html,text,
    ...(sample?{}:{headers:{'List-Unsubscribe':'<'+unsubscribe+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}})}
}

export async function deliver({accounts,records,now=Date.now(),mark,readPreference}) {
  const day = pacific.format(now)
  const cfg = config()
  const result = {configured:Boolean(cfg),day,sent:0,skipped:0,failed:0,unmarked:0}
  if (!cfg || typeof mark!=='function' || !Array.isArray(records)) {
    result.skipped=accounts.length
    return result
  }
  const seen = new Set()
  let next = 0
  for (const account of accounts) {
    // Priority delivery checks its own consent and event receipts before
    // entering this function. A weekly brief must never delay a priority alert.
    if (account?.enabled!==true || !account.id || seen.has(account.id) || !email(account.email) ||
        !link(account.unsubscribe) || (!account.urgent && !digestDue(account,now))) {result.skipped++;continue}
    seen.add(account.id)
    const items = select(account.trial ? account.trialRecords||[] : records,account.urgent?{city:'',trade:''}:account,Number(now))
    if (!items.length) {result.skipped++;continue}
    const id = createHash('sha256').update(String(account.id)).digest('hex')
    const brief=new URL(cfg.brief)
    // The morning view shows only three projects. A weekly brief can include eight.
    const view=!account.urgent&&account.frequency==='weekly'?'all':'brief'
    brief.search=new URLSearchParams({view,from:'watch',city:account.city||'',trade:account.trade||''})
    const payload = message(account,items,{...cfg,brief:brief.href},day)
    try {
      if (next>Date.now()) await sleep(next-Date.now())
      // Settings can change while the scheduler is selecting and queuing matches.
      if (readPreference && !account.urgent && !sameSubscription(account,await readPreference(account.id),now)) {
        result.skipped++
        continue
      }
      next=Date.now()+120
      const response = await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',
        signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+cfg.key,'Content-Type':'application/json',
          'Idempotency-Key':account.urgent?'terrivant/priority/'+id+'/'+account.urgent:'terrivant/daily/'+day+'/'+id},body:JSON.stringify(payload)})
      if (!response.ok || !(await response.json())?.id) {result.failed++;continue}
    } catch { result.failed++;continue }
    result.sent++
    // Never mark an email before the provider acknowledges it. A repeated
    // attempt uses the same provider idempotency key even if storage failed.
    try {
      const saved = await mark(account.id,day)
      if (saved===false || saved?.ok===false) result.unmarked++
    } catch { result.unmarked++ }
  }
  return result
}
