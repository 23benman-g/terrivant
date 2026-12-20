// Each supplement is a reference to its own filing. Never promote it to a current stage or contact.
const filingCache=new Map(),projectIndex=new Map(),tradeIndex=new Map();
function resetLedger(){filingCache.clear();projectIndex.clear();tradeIndex.clear()}
function filings(j){
 if(!real||!j)return [];
 const base=records[j.id],item=feedNotes[j.id],key=base||item?.match;
 if(!key||['name','address','city'].some(k=>key[k]!==j[k])||(!base&&key.ref!==j.ref))return [];
 if(!filingCache.has(j.id))filingCache.set(j.id,base?recordNotes[j.id]||[]:[item]);
 return filingCache.get(j.id)
}
function uniqueBy(list,key){
 const seen=new Set();return list.filter(x=>{const k=key(x);if(seen.has(k))return false;seen.add(k);return true})
}
const plainKey=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const firmKey=p=>plainKey(p.name)+' '+plainKey(p.role);
const firmsIn=j=>uniqueBy(filings(j).flatMap(s=>(s.team||[]).map(p=>({...p,source:s.source,date:s.date}))),firmKey);
const caseRefs=j=>uniqueBy(filings(j).map(s=>s.ref).filter(ref=>ref&&plainKey(ref)!==plainKey(j.ref)),plainKey);
function allMilestones(j,base){
 const entries=filings(j).flatMap(s=>(s.milestones||[]).map(m=>({...m,source:s.source})));
 return uniqueBy([...base,...entries],e=>plainKey(e.when)+' '+plainKey(e.event))
}
const workWords={
 Electrical:/\b(electrical|electricals|substations?|lighting|switchgear|generators?|ev charg\w*|transformers?|rewiring|photovoltaic|solar panels?)\b/i,
 HVAC:/\b(hvac|ventilation|air conditioning|chillers?|ductwork|heat pumps?|air handl\w+)\b/i,
 Plumbing:/\b(plumbing|water lines?|water mains?|sewer laterals?|restroom\w*|water heaters?)\b/i,
 Concrete:/\b(concrete|shotcrete|precast)\b/i,
 Excavation:/\b(grading|excavation|earthwork|trenching)\b/i,
 Roofing:/\b(roofing|reroof\w*|roof replacement|roof repairs?)\b/i,
 Landscaping:/\b(landscaping|landscape improvements|irrigation|plantings?|tree removal)\b/i,
 Paving:/\b(paving|repaving|pavement|asphalt|resurfacing)\b/i,
 Steel:/\b(structural steel|steel frame\w*|steel repair\w*)\b/i,
 'Fire protection':/\b(fire sprinklers?|fire suppression|fire alarms?|fire protection)\b/i,
 Flooring:/\b(flooring|floor finishes)\b/i,
 Glazing:/\b(glazing|window replacement|curtain wall)\b/i,
 Security:/\b(security|access control|surveillance)\b/i,
 Civil:/\b(civil engineering|culverts?|storm drains?|stormwater|curb ramps?|pavement|street improvements?|sewer mains?|road repairs?)\b/i,
 Framing:/\b(framing|wood frame|wood-framed|metal stud[s]?)\b/i,
 Painting:/\b(painting|repainting|paint work|protective coatings?)\b/i,
 Elevators:/\b(elevators?|escalators?)\b/i,
 Waterproofing:/\b(waterproofing|waterproof membranes?)\b/i,
 Fencing:/\b(fencing|security fence|perimeter fence)\b/i,
 Insulation:/\b(insulation|insulating)\b/i,
 'Traffic control':/\b(traffic control|striping|pavement markings?|traffic signals?)\b/i,
 Demolition:/\b(demolish\w*|demolition|razing)\b/i
};
function mentionedTrades(j){
 if(!tradeIndex.has(j.id)){
  const scope=[j.scope,...filings(j).flatMap(s=>s.facts)].join(' ');
  tradeIndex.set(j.id,Object.keys(workWords).filter(k=>workWords[k].test(scope)))
 }
 return tradeIndex.get(j.id)
}
function searchIndex(j){
 if(!projectIndex.has(j.id)){
  const pieces=[j.city,j.name,j.address,j.type,j.county,j.ref,j.publisher,j.scope,j.changeNote,followupFor(j)?.note,...bidList(j).flatMap(b=>[b.title,b.ref,b.agency,b.firm,b.note,b.contact?.name,b.contact?.phone,b.contact?.email]),...teamFor(j).flatMap(p=>[p.name,p.role,p.email,p.phone]),...j.trades,...mentionedTrades(j),...firmsIn(j).flatMap(f=>[f.name,f.role]),...filings(j).flatMap(s=>[s.ref,...s.facts]),...eventsFor(j).map(e=>e.event)];
  const normalized=plainKey(pieces.filter(Boolean).join(' '));
  projectIndex.set(j.id,{text:normalized,ids:[j.ref,...bidList(j).map(b=>b.ref),...caseRefs(j),j.address,...filings(j).flatMap(s=>s.facts)].map(a=>plainKey(a).replaceAll(' ','')).join('|')})
 }
 return projectIndex.get(j.id)
}
function matchesProject(j,term){
 const q=plainKey(term);
 if(!q)return !term.trim();
 if(!real)return plainKey([j.city,j.name,j.address,j.type,j.county,j.ref,j.publisher,j.scope,...j.trades,...j.team.map(fi=>firms[fi].name)].join(' ')).includes(q);
 const row=searchIndex(j);
 if(/\d{3}/.test(q.replaceAll(' ',''))&&row.ids.includes(q.replaceAll(' ','')))return true;
 return q.split(' ').every(word=>row.text.includes(word))
}
function reviewTime(j){return Date.parse(j.reviewed||reviewOf(j).check.day)||0}
function summaryFacts(j){
 return [['Type',j.type],j.units?[j.type==='Healthcare'?'Care units':'Homes',number(j.units)]:j.area?['Floor area',number(j.area)+' sf']:['Sources',String(sourcesFor(j).length)],['Record',j.date||'Undated']]
}
function sourcesFor(j){
 const check=reviewOf(j).check,point=publicPoint(j);
 const refs=[[j.source,j.publisher],[followupFor(j)?.url,'Additional research'],...bidList(j).flatMap(b=>[[b.source,b.agency],[b.detail,'Procurement record'],[b.addenda,'Bid documents']]),[check.source,'Field check'],[check.issueSource,'Record clarification'],[check.dateSource,'Publication date'],...filings(j).map(s=>[s.source,s.publisher]),
 ...eventsFor(j).map(e=>[e.source,'Milestone']),...teamFor(j).flatMap(p=>[[p.source,'Team listing'],[p.contactSource,'Contact verification']]),[point?.source,'Location reference'],[check.previousSource,'Earlier record']];
 return uniqueBy(refs.filter(([url])=>/^https:\/\//.test(url||'')),x=>x[0])
}
function sourceIndex(j){
 const list=sourcesFor(j);
 return '<section class="documents"><h3>Source documents</h3>'+list.map(([url,n])=>outbound(url,n+' · '+new URL(url).hostname.replace(/^www\./,''),'ExternalLink','docLink')).join('')+'</section>'
}
function organizationPanel(j){
 const firms=firmsIn(j);
 return firms.length?'<section class="orgPanel"><h3>Organizations on file</h3>'+firms.map(p=>'<div class="orgRow"><span><b>'+esc(p.name)+'</b><small>'+esc([p.role,p.date].filter(Boolean).join(' · '))+'</small></span>'+sourceButton(p.source,'Filing')+'</div>').join('')+'<p class="muted">Roles are from the cited filings. Confirm current responsibilities before outreach.</p></section>':''
}
function recordNotesHTML(j){
 const sections=filings(j).map(s=>{
  const detail=s.facts.filter(t=>plainKey(t)!==plainKey(j.scope));
  const ref=s.ref&&plainKey(s.ref)!==plainKey(j.ref)?s.ref:'';
  if(!detail.length&&!ref)return '';
  return '<section class="filing">'+(ref?'<p class="refText">'+esc(ref)+'</p>':'')+detail.map(t=>'<p>'+esc(t)+'</p>').join('')+sourceButton(s.source,escSourceName(s))+'</section>'
 }).join('');
 return sections?'<h3>Record details</h3>'+sections:''
}
function escSourceName(s){return [s.publisher,s.date||'Undated'].join(' · ')}
// Trade clues point to a published document. A package must be confirmed separately.
function tradeEvidence(j,trade){
 const words=workWords[trade];
 if(!words)return null;
 const records=[
  {text:j.scope,url:j.source,label:'Project scope'},
  ...filings(j).map(f=>({text:f.facts.join(' '),url:f.source,label:f.date?'Filing · '+f.date:'Filing'}))
 ];
 for(const r of records){
  const match=words.exec(r.text);
  if(match)return {...r,term:match[0]}
 }
 return null
}
function priorityPackage(j){
 const score={open:1,restricted:2,qualification:3,stale:4,notice:5,forecast:6,award:7,results:8};
 return bidList(j).slice().sort((a,b)=>(score[bidState(a)]||9)-(score[bidState(b)]||9)||Date.parse(a.due)-Date.parse(b.due))[0]
}
const packageQuestion={
 Electrical:'Who carries utility connections, equipment feeds and controls?',
 HVAC:'Are equipment, ductwork, controls and balancing being priced together?',
 Plumbing:'Where does the plumbing scope meet the site utilities?',
 Excavation:'Who carries export, disposal and trench protection?',
 Concrete:'Which pours, formwork and reinforcing are in the package?',
 Framing:'Are structural framing, backing and openings in one package?',
 Steel:'Are fabrication, delivery and erection being bid together?',
 Glazing:'Which assemblies, flashing and sealants are included?',
 Landscaping:'Are planting, irrigation and maintenance being priced together?',
 Paving:'Who is responsible for base preparation, striping and restoration?',
 Roofing:'Which tear-off, flashing and warranty requirements apply?',
 'Fire protection':'Who carries engineered drawings, testing and inspections?',
 Demolition:'Are removals, hauling and hazardous material surveys separate?',
 Painting:'What preparation, coating systems and access equipment are included?',
 Flooring:'Who carries floor preparation and moisture testing?',
 Security:'Are cabling, hardware and commissioning separate scopes?',
 Civil:'Which site improvements will be subcontracted?'
};
function subcontractPlan(j){
 const trade=myTrade().trade, hit=tradeEvidence(j,trade);
 const other=mentionedTrades(j).filter(t=>t!==trade);
 const b=priorityPackage(j),state=bidState(b);
 const fit=hit?'Scope match':j.trades.includes(trade)?'Possible fit':'Scope unconfirmed';
 const source=hit?'The record mentions “'+hit.term+'”.':j.trades.includes(trade)?'The project type suggests this trade. Check the plans for a defined scope.':'No direct match in the scope or supporting filing notes.';
 const r=reviewOf(j);
 const route=j.stage==='Closed'?'Archived. Check for a subsequent phase before contacting anyone.':
  r.blocked||manualFlag(j)?'Resolve the flagged details before spending time on a quote.':
  state==='open'&&b.method==='Design RFQ'?'The issuer is seeking design services. Follow the designer selection and watch for a separate construction package.':
  state==='open'&&['Services RFQ','Maintenance services','On-call services'].includes(b.method)?'Confirm the service agreement allows subcontracting and ask which firms are preparing responses.':
  ({
   open:'Ask the plan holders which primes are pricing this scope. Confirm their quote cutoffs separately from the agency deadline.',
   restricted:'Get the eligible bidder list and check whether prequalification or a site visit applies to your trade.',
   qualification:'This call is for qualifications. Ask the issuer when shortlisted teams can invite trade partners.',
   award:b?.firm?'Ask '+b.firm+' which packages remain. Confirm the award scope first.':'Confirm the awarded firm before asking about remaining packages.',
   results:'Check the award decision before treating a bidder as the prime.',
   forecast:'Watch for a formal solicitation and the prequalification calendar.',
   closed:'The recorded cutoff passed. Check for an extension or an award before pricing.',
   stale:'Confirm the current notice and addenda with the issuer before pricing.',
   cancelled:'Check for a replacement solicitation before pricing.',
   rejected:'Check the agency’s rebid decision before pricing.',
   notice:'Confirm eligibility and dates in the official documents before pricing.'
  })[state]||(r.issue?'Confirm the current stage with the issuer before outreach.':
   j.stage==='Construction'?'Ask the builder about unassigned scopes or later phases.':
   'Request the contractor selection timeline and ask who manages trade invitations.');
 return {trade,hit,other,b,state,fit,source,route,question:hit&&b?.method!=='Design RFQ'&&j.stage!=='Closed'&&!r.blocked&&!manualFlag(j)&&!['closed','stale','cancelled','rejected','qualification'].includes(state)?packageQuestion[trade]:''}
}
function subcontractPanel(j){
 const {trade,hit,other,b,state,fit,source,route,question}=subcontractPlan(j);
 const deadline=b&&['open','restricted','qualification'].includes(state);
 const condition=b?.eligibility||'';
 return '<section class="subplan"><small>Subcontractor review</small><h3>'+esc(trade)+' · '+fit+'</h3>'+
 '<p>'+esc(source)+' '+(hit?sourceButton(hit.url,hit.label):'')+'</p>'+
 (other.length?'<p class="otherScope">Also mentioned · '+esc(other.join(', '))+'</p>':'')+
 '<div class="scopeRoute"><b>What to check next</b><p>'+esc(route)+'</p>'+
 (condition?'<p>'+esc(condition)+'</p>':'')+
 (question?'<p><strong>Ask the estimator</strong> “'+esc(question)+'”</p>':'')+'</div>'+
 (deadline?'<p class="cutoff">A separate trade quote deadline has not been confirmed.</p>':'')+
 '<div class="scopeActions">'+btn('contactJob:'+j.id,icon('ContactRound',16)+'Find contacts','btn')+
 (b?sourceButton(b.addenda||b.source,b.addenda?'Bid documents':'Procurement record'):sourceButton(j.source,'Source record'))+'</div></section>'
}

function recordOverview(j){
 const ref=j.ref?'<p class="caseRef">'+icon('Files',15)+esc(j.ref)+'</p>':'';
 const measures=[j.value?label('Reported value','$'+j.value+'M'):'',j.area&&j.units?label('Reported area',number(j.area)+' sf'):''].join('');
 const events=eventsFor(j);

 const reminder=fieldState().due?.[j.id]?'Reminder':'Follow up';
 const place=pointFor(j);
 const mil=events[0];
 return '<div class="recordTop">'+ref+'<p class="leadScope">'+esc(j.scope)+'</p>'+measures+'</div>'+
 projectDecision(j)+'<div class="recordBtns">'+btn('timeJob:'+j.id,icon('CalendarClock',17)+reminder,'btn primary')+btn('brief:'+j.id,icon('Files',16)+'Project brief','btn')+'</div>'+
 statusSummary(j)+subcontractPanel(j)+bidPanel(j)+'<details class="evidenceFold"><summary>Source comparison and supporting records</summary>'+deskEvidence(j)+'</details><section class="recordSections">'+recordNotesHTML(j)+
 (mil?'<h3>On the record</h3><div class="eventLead"><b>'+esc(mil.when)+'</b><p>'+esc(mil.event)+'</p>'+sourceButton(mil.source,'Source')+'</div>':'')+
 line('timeJob:'+j.id,'CalendarClock',mil?'Timeline & reminders':outreach(j)[0],fieldState().due?.[j.id]?'Follow up '+prettyDay(fieldState().due[j.id]):events.length?events.length+' published '+(events.length===1?'milestone':'milestones'):'Set a follow-up')+
 (firmsIn(j).length?organizationPanel(j):'') +
 '<h3>Site &amp; records</h3>'+line('street:'+j.id,'MapPinned',place?'Site map':'Locate site',pointKind(place))+agencyLine(j)+
 line('proof:'+j.id,'BookOpenCheck','Review sources',sourcesFor(j).length+' linked '+(sourcesFor(j).length===1?'record':'records'))+leadTools(j)+line('locate:'+j.id,'Map','Show community on map',esc(j.city))+'</section>'
}
function recordExport(j){
 return [caseRefs(j).join(' | '),filings(j).map(s=>[escSourceName(s),...s.facts].join(' · ')).join(' | '),firmsIn(j).map(p=>p.name+' ('+p.role+')').join(' | '),sourcesFor(j).map(x=>x[0]).join(' | '),mentionedTrades(j).join(' | '),...bidExport(j)]
}
function briefExtra(j){
 const r=reviewOf(j),plan=subcontractPlan(j);
 return ['Subcontractor review · '+plan.trade+' · '+plan.fit,plan.source,plan.hit?.url,plan.route,plan.question,'',j.units?number(j.units)+' '+unitLabel(j):'',j.area?number(j.area)+' sf':'',j.value?'Reported value $'+j.value+'M':'',r.check.day?'Record checked '+r.check.day+' · '+r.level:'',r.check.note||'','Procurement',...(bidList(j).length?bidList(j).flatMap(b=>[b.title+' · '+bidLabels[bidState(b)],b.agency+' · Checked '+b.checked,b.ref,b.firm,b.amount?(b.amountLabel||'Amount')+' · $'+b.amount.toLocaleString('en-US'):'',b.note,b.eligibility,b.estimate,[b.contact?.name,b.contact?.role,b.contact?.phone,b.contact?.email].filter(Boolean).join(' · '),...bidSchedule(b).map(([k,d])=>k+(Date.parse(d)<=Date.now()?' (past)':'')+' · '+bidDate(d)),b.source]):['No bid confirmed',bidPortals[j.city]?.url]),followupFor(j)?.note,...filings(j).flatMap(s=>['',escSourceName(s),s.ref||'',...s.facts,...(s.team||[]).map(t=>t.role+' · '+t.name),s.source]),...eventsFor(j).map(e=>e.when+' · '+e.event+' · '+e.source),...sourcesFor(j).filter(([url])=>url!==j.source&&!filings(j).some(s=>s.source===url)).map(([url,title])=>title+' · '+url)]
}
function cardSummary(j){
 const show=q.search&&plainKey(q.search);
 const ids=[j.ref,...caseRefs(j)].filter(Boolean);
 const id=show&&ids.find(t=>plainKey(t).replaceAll(' ','').includes(show.replaceAll(' ','')));
 const firm=show&&firmsIn(j).find(t=>plainKey(t.name).includes(show));
 const passage=show&&filings(j).flatMap(s=>s.facts).find(t=>plainKey(t).includes(show));
 const match=id||firm?.name||passage;
 const text=match||j.scope;
 return '<span class="cardScope'+(match?' foundIn':'')+'">'+esc(text)+'</span>'
}
function newsButton(){
 const last=feedState?.checks?.[0];
 const date=last?new Date(last.at).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/Los_Angeles'}):'';
 return btn('changes',icon(feedState?.unavailable?'CloudOff':'Activity',18)+'<span>'+(feedState?.unavailable?'Feed offline':'Record updates')+'</span>'+(date?'<time>'+date+'</time>':''),'desktop updateLink','aria-label="Project updates"')
}
function reviewLog(){
 const changes=publicJobs.filter(j=>j.changed).sort((a,b)=>b.changed-a.changed||a.city.localeCompare(b.city));
 pane=null;
 const log=changes.map(j=>btn('logOpen:'+j.id,'<small>'+esc(j.city)+' · '+esc(new Date(j.reviewed).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Los_Angeles'}))+'</small><b>'+esc(j.name)+'</b><p>'+esc(j.changeNote)+'</p>','updateItem')).join('');
 const records=(feedState?.checks||[]).slice(0,6).map(f=>'<div class="reviewDay"><b>'+esc(new Date(f.at).toLocaleString('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))+'</b><span>'+f.sources.length+' sources · '+(f.audited||[]).length+' checked · '+f.count+' changed · '+(f.bidChanges||[]).length+' bid files</span></div>').join('');
 sheet('Project updates','<div class="pad logBook"><p class="muted">'+syncLabel()+'</p>'+(records?'<details><summary>Recent reviews · Pacific time</summary>'+records+'</details>':'')+(log?btn('feedResults',icon('Map',17)+'Explore '+changes.length+' updated projects','btn primary stretch')+log:'<p class="muted">Project additions and changes will appear here after the next review.</p>')+'</div>','drawer')
}
function savedActions(){
 return user.saved.length?'<div class="evidenceBar savedActions">'+btn('compare',icon('Columns2',17)+'Compare','lens')+btn('callSheet',icon('PhoneCall',17)+'Call sheet','lens')+btn('csv',icon('Download',16)+'CSV','lens info')+'</div>':''
}
let compared=[];
function compareSaved(){
 pane=null;
 const live=compared.map(i=>publicJobs[i]).filter(Boolean);
 const current=searchResults(q,page==='saved');
 const byName=(a,b)=>a.name.localeCompare(b.name)||a.city.localeCompare(b.city);
 const options=uniqueBy([...live,...user.saved.map(i=>publicJobs[i]).filter(Boolean).sort(byName),...current.sort(byName),...[...publicJobs].sort(byName)],j=>j.id);
 const selects=[0,1].map((p)=>'<label class="field"><span>Project '+(p?'B':'A')+'</span><span class="select"><select data-comparison="'+p+'">'+options.filter(j=>j.id!==compared[1-p]).map(j=>'<option value="'+j.id+'" '+(compared[p]===j.id?'selected':'')+'>'+esc(j.name)+' · '+esc(j.city)+'</option>').join('')+'</select></span></label>').join('');
 const fact=(label,fn)=>'<div class="comparisonRow"><small>'+label+'</small>'+live.map(j=>'<span>'+esc(fn(j)||'Not listed')+'</span>').join('')+'</div>';
 const grid='<div class="compareInputs">'+selects+'</div><div class="compareLinks">'+live.map(j=>btn('compareOpen:'+j.id,esc(j.name)+icon('ChevronRight',15),'link')).join('')+'</div>'+
 fact('Location',j=>locationText(j))+fact('Reported stage',j=>j.stage+' · '+(j.date||'Undated'))+fact('Evidence',j=>reviewOf(j).label+' · '+j.publisher)+fact('Scope',j=>j.scope)+
 fact('Size',j=>[j.units?number(j.units)+' '+unitLabel(j):'',j.area?number(j.area)+' sf':''].filter(Boolean).join(' · '))+
 fact('Team or planning office',j=>preferred(j)?.name)+fact('Case or parcel',j=>[j.ref,...caseRefs(j)].filter(Boolean).join(' · '))+fact('Milestone',j=>{const e=eventsFor(j)[0];return e&&e.when+' · '+e.event})+fact('Before outreach',j=>reviewOf(j).flags[0]||outreach(j)[0]);
 sheet('Compare projects','<div class="pad comparison">'+grid+'</div>','compareSheet',!!hist.length);
 for(const select of panel.querySelectorAll('[data-comparison]'))select.addEventListener('change',()=>{const p=+select.dataset.comparison;compared[p]=+select.value;compareSaved();panel.querySelectorAll('[data-comparison]')[p].focus()})
}
function ledgerAction(a,i){
 switch(a){
 case 'changes':reviewLog();break;
 case 'logOpen':hist.push(['updates']);detail(i);break;
 case 'feedResults':closePanel();q={access:'Updated records'};sort='Recently reviewed';view='Split';page='explore';sel=undefined;render();break;
 case 'compare':{
  if(Number.isInteger(i))pushHistory();
  compared=[...new Set([i,...user.saved,...searchResults().slice(0,3).map(j=>j.id),...publicJobs.slice(0,3).map(j=>j.id)].filter(k=>publicJobs[k]))].slice(0,2);
  compareSaved();break
 }
 case 'compareOpen':hist.push(['compare']);detail(i);break;
 default:return false
 }
 return true
}

// Use the next outstanding event, even if it precedes the submission deadline.
function projectDecision(j){
 const now=Date.now(),bids=bidList(j);
 const active=bids.filter(b=>['open','restricted','qualification'].includes(bidState(b,now)));
 const events=active.flatMap(b=>bidSchedule(b).filter(([,d])=>Date.parse(d)>now).map(([label,d])=>({label,d,b}))).sort((a,b)=>Date.parse(a.d)-Date.parse(b.d));
 const next=events[0],b=next?.b||bids.find(x=>bidState(x,now)==='stale')||bids[0];
 const state=bidState(b,now);
 const contacts=teamFor(j),direct=contacts.filter(p=>p.phone||p.email);
 const primary=preferred(j);
 const person=b?.contact||direct.find(p=>p===primary&&!p.historic)||direct.find(p=>!p.historic)||direct[0]||primary;
 const title=j.stage==='Closed'?'Archived project':next?next.label+' · '+bidDate(next.d):bidLabels[state];
 const note=j.stage==='Closed'?'Check the source for later work at this address.':({
  open:'Check the latest addenda and submission instructions.',
  restricted:'Confirm eligibility before preparing a response.',
  qualification:'This deadline covers qualifications. Check eligibility before responding.',
  forecast:'Watch for the solicitation. No firm deadline is listed.',
  stale:'Recheck the notice before relying on a date.',
  results:'Check with the agency for a final award.',
  rejected:'Check the agency for a new solicitation.',
  cancelled:'Look for a replacement notice.',
  closed:'Check for results or an extension with the issuer.',
  award:[b?.firm,b?.amount?(b.amountLabel||'Award amount')+' · $'+b.amount.toLocaleString('en-US',{maximumFractionDigits:2}):''].filter(Boolean).join(' · ')||'Check the award record for contractor details.',
  notice:'Review the notice for current availability.',
  unknown:contacts.length?'Ask the project team about trade packages and invitations.':'Ask the planning office for the applicant or public case file.'
 })[state];
 const role=person&&person===b?.contact?'Bid record contact':!contacts.includes(person)?'Planning office':person.historic?'Earlier listing':person.role;
 return '<section class="decision"><div><small>'+esc(next?bidLabels[state]:'Procurement status')+'</small><strong>'+esc(title)+'</strong><p>'+esc(note)+'</p></div>'+
 (person?btn('contactJob:'+j.id,'<span><small>'+esc(role)+'</small><strong>'+esc(person.name)+'</strong></span>'+icon('ContactRound',20),'decisionContact'):'')+'</section>'
}
function publicBriefContacts(j){
 const team=teamFor(j),office=deskFor(j);
 return [...team,...(office?[office]:[])].flatMap(p=>[
 [p===office?'Planning office':p.historic?'Earlier listing':'',p.name,p.role,p.phone,p.email].filter(Boolean).join(' · '),p.note,p.source,p.contactSource])
}
