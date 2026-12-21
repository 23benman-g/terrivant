// Only use published quotation requests that passed the live schedule checks in classify().
const simpleEmail=/^[a-z0-9_+.-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i
const singleLine=v=>String(v||'').replace(/[\r\n\t]+/g,' ').trim().slice(0,200)
export function needsTime(r,f){
 return !!(f&&r.requests.includes(f)&&!f.quoteDeadline&&!f.historic&&f.role==='Soliciting quotes'&&
  /^https:\/\//.test(f.source)&&!r.dateWarning&&!r.terminal&&!r.bids.some(b=>b.restrictedContact))
}
export function inquiry(r,f,trade=''){
 if(!needsTime(r,f))return
 const ref=singleLine(r.ref||r.bids.find(b=>b.ref)?.ref)
 const job=[singleLine(r.name),singleLine(r.city),ref].filter(Boolean).join(' · ')
 const scope=singleLine(trade)
 const subject=(scope?scope+' quote':'Trade quote')+' timing for '+job
 const body=['Hello '+(singleLine(f.person)||singleLine(f.name)+' team')+',',
  'I’m reviewing '+job+'. Are you still accepting '+(scope?'quotes for '+scope.toLowerCase():'subcontractor quotes')+'?',
  'If so, what date and time (Pacific) do you need pricing, and where should I submit it? Please share the latest plans, addenda and any prequalification or site visit requirements.',
  'Thank you.'].join('\r\n\r\n')
 const mailto=simpleEmail.test(f.email||'')?'mailto:'+f.email+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body):''
 return {subject,body,mailto}
}
