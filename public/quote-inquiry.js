import {current} from './rank.js'
// Only use published quotation requests that passed the live schedule checks in classify().
const simpleEmail=/^[a-z0-9_+.-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i
const singleLine=v=>String(v||'').replace(/[\r\n\t]+/g,' ').trim().slice(0,200)
export function needsTime(r,f){
 return !!(f&&r.requests.includes(f)&&!f.quoteDeadline&&!f.historic&&f.role==='Soliciting quotes'&&
  /^https:\/\//.test(f.source)&&!r.dateWarning&&!r.terminal&&!r.bids.some(b=>b.restrictedContact)&&!r.contacts.some(c=>c.portalOnly&&!c.historic))
}
export function inquiry(r,f,trade=''){
 if(!needsTime(r,f))return
 const ref=singleLine(r.ref||r.bids.find(b=>b.ref)?.ref)
 const job=[singleLine(r.name),singleLine(r.city),ref].filter(Boolean).join(' · ')
 const scope=singleLine(trade)
 const subject=(scope?scope+' quote':'Trade quote')+' timing for '+job
 const body=['Hello '+(singleLine(f.person)||singleLine(f.name)+' team')+',',
  'I’m reviewing '+job+'. Are you still accepting '+(scope?'quotes for '+scope.toLowerCase():'subcontractor quotes')+'?',
  ...(f.checkYear?['The county and your current invitation show January 13, 2027. The other notice asks for four hours of review but prints a different year. Should pricing arrive by 10 a.m. Pacific on January 13, 2027?']:[]),
  (f.checkYear?'Where should I submit pricing?':'If so, what date and time (Pacific) do you need pricing, and where should I submit it?')+' Please share the latest plans, addenda and any prequalification or site visit requirements.',
  'Thank you.'].join('\r\n\r\n')
 const mailto=simpleEmail.test(f.email||'')?'mailto:'+f.email+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body):''
 return {subject,body,mailto}
}

// A conflicting notice can justify a clarification, never a calendar event.
export function packageCheck(r,now=Date.now()){
 const p=r.package
 if(!p?.conflict||r.contacts.some(c=>c.portalOnly&&!c.historic)||!p.firm||!r.signal||r.terminal||!['scheduled','package'].includes(r.status)||r.boards.length!==1||
    r.bids.length||!r.source?.startsWith('https://')||!r.dateWarning||r.quotes.length)return
 const m=r.boards[0]
 if(m.id!==r.id||m.url!==r.source||m.deadline||m.stale||m.disputed||m.disposition||m.manualOnly||
    m.detail?.failed||!current(m.checkedAt,now,1)||!m.package?.conflict||m.package.firm!==p.firm||
    ![p.bodyDeadline,p.headingDeadline].every(t=>Date.parse(t)>now)||Date.parse(p.bodyDeadline)===Date.parse(p.headingDeadline)||
    m.package.bodyDeadline!==p.bodyDeadline||m.package.headingDeadline!==p.headingDeadline)return
 return p.firm
}
export function packageDraft(r,trade='',now=Date.now()){
 const firm=packageCheck(r,now)
 if(!firm)return
 const subject='Confirm trade bid time for '+[r.name,r.city,r.ref].map(singleLine).filter(Boolean).join(' · ')
 const body=['Hello '+singleLine(firm)+' team,','I’m reviewing '+singleLine(r.name)+' in '+singleLine(r.city)+
  (trade?' for '+singleLine(trade).toLowerCase():'')+'. The notice and listing show different closing times.',
  'Could you confirm the current Pacific deadline and share the latest invitation, addenda and requirements for joining the bidder list?',
  'Thank you.'].join('\r\n\r\n')
 const links=[]
 for(const c of r.package.contacts||[]){
  if(c.name!==firm||c.portalOnly||c.historic||!c.person||c.source!==r.source||!simpleEmail.test(c.email||'')||
     !r.boards[0].package.contacts?.some(p=>p.person===c.person&&p.email===c.email&&p.name===firm&&p.source===r.source&&!p.portalOnly&&!p.historic)||
     links.some(p=>p.person===c.person))continue
  links.push({person:c.person,href:'mailto:'+c.email+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)})
 }
 return {firm,subject,body,links}
}

// A directory or report contact can route a question, not receive pricing.
// Build a local draft only for a channel in this exact visible record.
export function referralDraft(r,c){
 if(!r?.contacts?.includes(c)||r.signal||r.terminal||!r.name||!r.city||
    r.bids.some(b=>b.restrictedContact)||r.contacts.some(p=>!p.historic&&p.portalOnly)||
    !c.fieldReview||c.historic||c.portalOnly||!(c.programReferral||c.reportContact||c.filingContact)||
    !c.source?.startsWith('https://')||c.programReferral&&!c.contactSource?.startsWith('https://')||
    c.matchAddress&&c.matchAddress!==r.address||!(c.phone||simpleEmail.test(c.email||'')))return
 const job=[r.name,r.city,r.ref].map(singleLine).filter(Boolean).join(' · ')
 const subject='Project contact for '+job
 const address=singleLine(r.address)
 const verify=c.nameMatch?'A public filing for '+job+' lists '+singleLine(c.person)+'. Does this filing concern your office?':
  c.filingContact?'I found your office in the application materials for '+job+'. Is your team still involved?':''
 const body=['Hello'+(c.person&&!c.sharedRoute?' '+singleLine(c.person):'')+',',
   verify||'I’m looking for the current team for '+job+(address?' at '+address:'')+'.',
   'Could you point me to the person handling this project or the public project page? If there is a separate process for contractor inquiries, where can I find the instructions?',
   'Thank you.'].join('\r\n\r\n')
 const mailto=simpleEmail.test(c.email||'')?'mailto:'+c.email+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body):''
 return {subject,body,mailto}
}
