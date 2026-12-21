// Send only to previously verified, opted-in members. Each POST and each
// idempotency key represents one recipient and one Pacific calendar day.
import {createHash} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'

const zone = 'America/Los_Angeles'
const pacific = new Intl.DateTimeFormat('sv-SE', {timeZone:zone,dateStyle:'short'})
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
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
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

const normalize = s => trim(s,1500).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const any = /^(|all|any|all cities|all trades|all areas|east bay)$/
const aliases = {
  tile:/\b(?:tiles?|tiling|porcelain|ceramic)\b/,
  flooring:/\b(?:flooring|carpeting|floor coverings?)\b/,
  drywall:/\b(?:drywall|gypsum board|sheetrock)\b/,
  'millwork finish carpentry':/\b(?:millwork|casework|cabinetry|finish carpentry)\b/,
  electrical:/\b(electrical|wiring|lighting|generators?|switchgear|power distribution)\b/,
  hvac:/\b(hvac|mechanical|cooling|ventilation|chillers?|air conditioning)\b/,
  plumbing:/\b(plumbing|plumbers?|restrooms?|water piping|sanitary piping)\b/,
  concrete:/\b(concrete|sidewalks?|curb ramps?|flatwork)\b/,
  roofing:/\b(roofing|roofs?|reroof\w*|waterproofing)\b/,
  landscaping:/\b(landscap\w*|irrigation|planting|vegetation)\b/,
  civil:/\b(civil|grading|paving|pavement|asphalt|roadway|earthwork)\b/
}

function match(item,city,trade) {
  if (!any.test(city) && !String(item.city).split(/\s*[/,;|]\s*/).some(s=>normalize(s)===city)) return false
  if (any.test(trade)) return true
  const words = normalize([item.trade,item.title,item.summary,item.keywords].join(' '))
  return (' '+words+' ').includes(' '+trade+' ') || Boolean(Object.hasOwn(aliases,trade) && aliases[trade].test(words))
}

function select(records,account,now) {
  const city = normalize(account.city)
  const trade = normalize(account.trade)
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
    const recent = changed > now-dayMs && changed <= now
    const soon = deadline <= now+7*dayMs
    const stage = trim(item.stage,60) || 'Agency listing'
    const due = Number.isFinite(deadline) ? ' · '+time.format(deadline) : listed?' · '+listed+' · Confirm time':''
    const previous = Date.parse(item.previousDeadline)
    const revised = recent && Number.isFinite(previous) && previous !== deadline ?
      ' · Previously '+time.format(previous) : ''
    matches.push({quote:item.invitation||stage==='Trade quote requested',title:excerpt(item.title,180),url:link(item.url),deadline,changed:changed||0,
      recent,soon,where:[trim(item.city,65),trim(item.agency||item.source,85)].filter(Boolean).join(' · '),
      detail:stage+due+revised,summary:excerpt([item.addenda,item.eligibility,item.summary].filter(Boolean).join(' · '),230)})
  }
  matches.sort((a,b)=>Number(b.soon)-Number(a.soon)||Number(b.quote)-Number(a.quote)||a.deadline-b.deadline||b.changed-a.changed||a.title.localeCompare(b.title))
  const updates = matches.filter(x=>x.soon||x.recent)
  return updates.length ? updates.slice(0,8) : account.watchlist===false ? [] : matches.slice(0,4)
}

function message(account,items,cfg,day) {
  const unsubscribe = link(account.unsubscribe)
  const area = trim(account.city,60)||'East Bay'
  const trade = trim(account.trade,55)||'All trades'
  const heading = items.some(m=>m.soon) ? 'Upcoming deadlines' :
    items.some(m=>m.recent) ? 'New and updated listings' : 'Your watchlist'
  const intro = area+' · '+trade+' · '+day
  const note = 'Check the source for addenda and eligibility. A prime bid date may be later than the subcontractor quote deadline.'
  const lines = items.map(m=>[m.title,m.where,m.detail,m.summary,m.url].filter(Boolean).join('\n'))
  const text = ['Terrivant · '+heading,intro,...lines,note,'Open your morning brief at '+cfg.brief,'Manage your alerts at '+cfg.settings,
    'Unsubscribe at '+unsubscribe].join('\n\n')
  const parts = items.map(m=>'<div style="padding:18px 0;border-top:1px solid #ced5d1">'+
    '<a style="font:600 19px Georgia,serif;color:#163d35" href="'+escape(m.url)+'">'+escape(m.title)+'</a>'+
    '<p style="margin:5px 0">'+escape(m.where)+'</p><strong>'+escape(m.detail)+'</strong>'+
    (m.summary?'<p style="margin:5px 0">'+escape(m.summary)+'</p>':'')+'</div>')
  const html = '<div style="font:16px/1.5 Arial,sans-serif;color:#223733;max-width:620px;margin:auto;padding:24px">'+
    '<strong>Terrivant</strong><h1 style="font:30px Georgia,serif">'+heading+'</h1><p>'+escape(intro)+'</p>'+
    parts.join('')+'<p><a href="'+escape(cfg.brief)+'">Open your morning brief</a></p><p>'+note+'</p><p style="font-size:14px">You opted into daily project alerts. '+
    '<a href="'+escape(cfg.settings)+'">Manage alerts</a> · <a href="'+escape(unsubscribe)+'">Unsubscribe</a></p></div>'
  return {from:cfg.from,to:[account.email],subject:'Terrivant · '+heading+' in '+area,html,text,
    headers:{'List-Unsubscribe':'<'+unsubscribe+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}}
}

export async function deliver({accounts,records,now=Date.now(),mark}) {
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
    if (account?.enabled!==true || !account.id || seen.has(account.id) || !email(account.email) ||
        !link(account.unsubscribe) || account.lastDay>=day) {result.skipped++;continue}
    seen.add(account.id)
    const items = select(records,account,Number(now))
    if (!items.length) {result.skipped++;continue}
    const id = createHash('sha256').update(String(account.id)).digest('hex')
    const brief=new URL(cfg.brief)
    brief.search=new URLSearchParams({view:'brief',from:'watch',city:account.city||'',trade:account.trade||''})
    const payload = message(account,items,{...cfg,brief:brief.href},day)
    try {
      if (next>Date.now()) await sleep(next-Date.now())
      next=Date.now()+120
      const response = await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',
        signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+cfg.key,'Content-Type':'application/json',
          'Idempotency-Key':'terrivant/daily/'+day+'/'+id},body:JSON.stringify(payload)})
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
