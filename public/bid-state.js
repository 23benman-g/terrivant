// A recorded date is not enough to call an opportunity open. Recheck after
// seven days even when the published deadline has not elapsed.
const bidLabels={open:'Open for bids',restricted:'Eligibility restricted',qualification:'Qualifications due',award:'Contract awarded',forecast:'Forecast only',notice:'Check notice',closed:'Deadline passed',cancelled:'Cancelled',rejected:'Bids rejected',results:'Bids received',stale:'Recheck required',unknown:'No bid confirmed'};
const pacificDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'});
const bidState=(b,now=Date.now())=>{
 if(!b||!bidLabels[b.kind]||!b.source)return 'unknown';
 if(!['open','restricted'].includes(b.kind))return b.kind;
 const due=Date.parse(b.due),checked=Date.parse(b.checked);
 if(!Number.isFinite(due)||!/T.*(?:Z|[+-]\d\d:\d\d)$/.test(b.due))return 'notice';
 if(due<=now)return 'closed';
 if(/malformed time|time unconfirmed|conflicting times/i.test(b.note||''))return 'notice';
 const day=pacificDate.format(now);
 if((!Number.isFinite(checked)||day<b.checked||Date.parse(day)-checked>=7*86400000)&&!(Date.parse(b.clockChecked)<=now&&Date.parse(b.clockChecked)>now-86400000))return 'stale';
 if(['Request for qualifications','Prequalification'].includes(b.method))return 'qualification';
 if(b.kind==='restricted'||Date.parse(b.walk)<=now)return 'restricted';
 return 'open'
};
const bidDate=(d,year=true)=>new Date(d).toLocaleString('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',year:year?'numeric':undefined,hour:'numeric',minute:'2-digit'})+' PT';
const bidDay=d=>d?new Date((d.length===7?d+'-01':d)+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'America/Los_Angeles',month:'short',day:d.length===7?undefined:'numeric',year:'numeric'}):'Undated';
function bidKey(b){return b.ref||b.title}
const confirmTime=b=>/malformed time|time unconfirmed|conflicting times/i.test(b?.note||'');
function bidSchedule(b){
 if(confirmTime(b))return [];
 return [['Required site visit',b.walk],['Questions due',b.questions],['Submission deadline',b.due]].filter(([,d])=>/T.*(?:Z|[+-]\d\d:\d\d)$/.test(d)&&Date.parse(d)<=Date.parse(b.due)).sort((a,c)=>Date.parse(a[1])-Date.parse(c[1]))
}
function bidIcs(b){
 const stamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const safe=s=>String(s).replace(/([\\,;])/g,'\\$1').replace(/[\r\n]+/g,'\\n');
 const fold=line=>{let result='',bytes=0;const enc=new TextEncoder();for(const c of line){let n=enc.encode(c).length;if(bytes+n>74){result+='\r\n ';bytes=1}result+=c;bytes+=n}return result};
 const events=bidSchedule(b).filter(([,d])=>Date.parse(d)>Date.now()).flatMap(([label,d])=>['BEGIN:VEVENT','UID:'+encodeURIComponent([b.source,bidKey(b),label].join('-'))+'@terrivant','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(d),'DURATION:PT15M','SUMMARY:'+safe(label+' · '+b.title),'DESCRIPTION:'+safe('Check current addenda and eligibility. '+b.source),'URL:'+b.source,'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Review bid documents','TRIGGER:-P1D','END:VALARM','END:VEVENT']);
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Terrivant//Bid dates//EN',...events,'END:VCALENDAR',''].map(fold).join('\r\n')
}
