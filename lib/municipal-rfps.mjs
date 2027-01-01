// Read from Dublin's RFP (pp. 2, 5, 7–9) and Attachment B, and Danville's
// RFP (scope, schedule and delivery sections), January 1, 2027. The times
// below are comparison values only. The board always supplies the deadline.
const dublin='https://www.dublin.ca.gov/bids.aspx?bidID=388'
const danville='https://www.danville.ca.gov/bids.aspx?bidID=143'
const reviews=new Map([
 [dublin,{
  title:'City Banner Program Services',city:'Dublin',trade:'Signage',
  deadline:'2027-02-01T12:00:00-08:00',
  files:[
   [46172,'RFP - Banner Program Services 2026 Web','City RFP · schedule on page 7'],
   [46169,'Attachment A - Contractor Services Agreement','Attachment A · services agreement'],
   [46170,'Attachment B - Price Proposal Form','Attachment B · price form (Word)'],
   [46171,'Attachment C - Pole Location Map','Attachment C · pole map']
  ],
  summary:'About 130 streetlight poles. In Attachment B, include storage and routine banner maintenance in the rotation rate. Price hardware separately.',
  eligibility:'Dublin requires an active C-45 sign license or equivalent. Identify any subcontractors and their licenses.',
  notes:[
   ['2027-01-11T10:00:00-08:00','Tentative Zoom workshop Jan 11, 10 AM PT.'],
   ['2027-01-16T00:00:00-08:00','Email questions by Jan 15. No time listed.']
  ],
  delivery:'Submit by email.'
 }],
 [danville,{
  title:'2027 Downtown Danville Parking Utilization Study',city:'Danville',trade:'Professional services',
  deadline:'2027-01-26T17:00:00-08:00',
  files:[[13679,'2027 Downtown Danville Parking Utilization Study','Town RFP · delivery on page 11']],
  summary:'Budget for hourly parking counts on at least two midweek days, a Friday and a Saturday while school is in session.',
  eligibility:'Include a fee breakdown by task, staff hours and billing rate. Allow for recounts if the Town finds the data unreliable.',
  notes:[['2027-01-15T00:00:00-08:00','Questions due Jan 14. No time listed.']],
  delivery:'Email the PDF by the deadline and postmark three hard copies by Jan 26.'
 }]
])

// Match the complete register, including each attachment's title. A changed
// link, label, status or clock drops these notes pending another review.
export function matchesMunicipalRfp(row,check,page,links,files){
 const review=reviews.get(row.url)
 if(!review||row.title!==review.title||row.city!==review.city||row.deadline!==review.deadline||
    check.noticeDeadline!==review.deadline||check.status!=='checked'||check.conflict||check.labels.length||
    !page.includes('Status: Open ')||(page.match(/\bStatus:/gi)||[]).length!==1||
    /\b(?:addend\w*|amendment|cancelled|canceled|withdrawn|extended|postponed|revised|awarded)\b/i.test(page)||
    files.length!==review.files.length||(links.match(/<a\b/ig)||[]).length!==files.length)return false
 if(row.url===dublin&&!/C-45 Sign Contractor license, or an equivalent CSLB license/i.test(page))return false
 return review.files.every(([id,title])=>files.some(f=>f.path==='/DocumentCenter/View/'+id&&f.title===title))
}

// Date-only question dates and a tentative workshop stay in the notes.
// Never create a trade cutoff or a timed calendar event from those dates.
export function municipalRfp(row,now){
 const check=row.revisionCheck
 if(!check?.municipalRfp||check.status!=='checked'||check.conflict||check.labels.length||
    check.url!==row.url||row.disputed||row.disposition||row.stale)return row
 const review=reviews.get(row.url)
 if(!review||row.city!==review.city||row.title!==review.title||row.deadline!==review.deadline||
    check.noticeDeadline!==review.deadline||!(Date.parse(review.deadline)>now)||
    !(Date.parse(check.at)>now-86400000&&Date.parse(check.at)<=now+60000))return row
 const notes=review.notes.filter(([until])=>now<Date.parse(until)).map(([,label])=>label)
 const documents=review.files.map(([id,,label])=>({url:new URL('/DocumentCenter/View/'+id,row.url).href,label}))
 return {...row,ownerBid:true,stage:'RFP',trade:review.trade,eligibility:review.eligibility,documents,
  summary:[review.summary,...notes,review.delivery].join(' ')}
}
