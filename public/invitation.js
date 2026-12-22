// Keep timezone conversion independent of the viewer's device and server.
const pt=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
export function instant(date,time){
 if(!/^20\d\d-\d\d-\d\d$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return ''
 const values=['-08:00','-07:00'].map(offset=>date+'T'+time+':00'+offset).filter(t=>Number.isFinite(Date.parse(t))&&pt.format(new Date(t))===date+' '+time)
 return values.length===1?values[0]:''
}
// The pasted message is processed here on device. Only suggest a single
// explicit trade cutoff. Prime dates, visits and unzoned times stay blank.
export function suggest(text){
 const lines=text.slice(0,30000).split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 const field=re=>lines.map(l=>l.match(re)?.[1]?.trim()).find(Boolean)||''
 const details={project:field(/^(?:project(?: name)?|job|invitation to bid)\s*[:–-]\s*(.+)/i),company:field(/^(?:general contractor|contractor|gc|invited by|company|builder)\s*[:–-]\s*(.+)/i),scope:field(/^(?:trade|scope(?: of work)?|bid package)\s*[:–-]\s*(.+)/i),contact:field(/^(?:estimator|bid contact|contact)\s*[:–-]\s*([^<@]+)(?:<|$)/i)}
 const mails=[...new Set(text.match(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g)||[])]
 if(mails.length===1)details.email=mails[0]
 const phones=[...new Set(text.match(/(?:\+?1[ .-]?)?\(?[2-9]\d\d\)?[ .-]\d{3}[ .-]\d{4}\b/g)||[])]
 if(phones.length===1)details.phone=phones[0]
 const label=/^(?:sub(?:contractor)?[ -]?bids?|trade (?:bids?|quotes?)|quotes?|proposals?|pricing)\s+(?:(?:are|is)\s+)?(?:due|deadline|cutoff|by)\b/i
 const dates=lines.filter(l=>label.test(l))
 if(dates.length!==1||/cancelled|canceled|withdrawn|postponed|disregard|superseded|extension pending|on hold|no longer accepting|TBD|to be determined/i.test(text))return details
 const line=dates[0].replace(label,'').trim().replace(/^[:–-]\s*/,'')
 const weekday=line.match(/^(Sun(?:day)?|Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?)[,.]?\s+/i)
 const m=line.match(/(?:^|\s|:)(?:(\d\d?)\/(\d\d?)\/(20\d\d)|(20\d\d)-(\d\d)-(\d\d)|([a-z]{3,9})\.? (\d\d?),? (20\d\d))[, ]+(?:at\s+|@\s*)?(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap])\.?m\.?\s+(P[DS]?T|Pacific(?: Time)?)\.?$/i)
 if(!m||line.slice(0,m.index).trim()!==(weekday?.[0].trim()||''))return details
 if(m[7]&&!/^(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)$/i.test(m[7]))return details
 const month=m[1]||m[5]||('jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[7].slice(0,3).toLowerCase())+1)
 const pad=n=>String(n).padStart(2,'0')
 const date=[m[3]||m[4]||m[9],pad(month),pad(m[2]||m[6]||m[8])].join('-')
 const time=pad(+m[10]%12+(/p/i.test(m[12])?12:0))+':'+(m[11]||'00')
 if(weekday&&new Date(date+'T12:00Z').toUTCString().slice(0,3).toLowerCase()!==weekday[1].slice(0,3).toLowerCase())return details
 const value=instant(date,time)
 if(value&&!(/pst/i.test(m[13])&&!value.endsWith('-08:00')||/pdt/i.test(m[13])&&!value.endsWith('-07:00')))Object.assign(details,{date,time})
 return details
}
