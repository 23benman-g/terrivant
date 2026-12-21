// Each tender is independent of the underlying planning phase.
const bidList=j=>j.procurement||[];
const bidReachLabel='Bid contact listed';
const hasBidContact=b=>!!b.source&&(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.contact?.email||'')||String(b.contact?.phone||'').replace(/\D/g,'').length>=10);
const bidOptions=['All bid records',...Object.values(bidLabels),bidReachLabel];
function bidMatch(j,label){
 if(!label)return true;
 const list=bidList(j);
 if(label===bidReachLabel)return list.some(hasBidContact);
 if(label===bidOptions[0])return !!list.length;
 return list.length?list.some(b=>bidLabels[bidState(b)]===label):label===bidLabels.unknown
}
const bidRank=j=>Math.min(Infinity,...bidList(j).filter(b=>['open','restricted','qualification'].includes(bidState(b))).map(b=>Date.parse(b.due)));
function bidTag(j){
 const list=bidList(j);
 if(!list.length)return '';
 const b=(q.bid===bidReachLabel&&list.find(hasBidContact))||list.find(x=>bidLabels[bidState(x)]===q.bid)||list.find(x=>['open','restricted','qualification'].includes(bidState(x)))||list[0],k=bidState(b);
 return '<span class="bidTag '+k+'">'+icon(k==='open'?'CalendarClock':'Files',15)+esc(bidLabels[k])+(['open','restricted','qualification'].includes(k)?' · '+(confirmTime(b)?'Verify time':bidDate(b.due,false)):list.length>1?' · '+list.length+' packages':k==='award'&&b.firm?' · '+esc(b.firm):'')+'</span>'
}
function bidDetail(j,b,i){
 const k=bidState(b),c=b.contact,timed=k==='open'||k==='restricted'||k==='qualification';
 const dates=bidSchedule(b);
 const warning=({qualification:'This deadline is for qualifications. Check the agency instructions before preparing a submission.',restricted:'Check who may submit. A required event may have passed or participation may be limited.',stale:'This notice needs a fresh check. Confirm the deadline and any addenda first.',open:'Check licenses, site visits and the latest addenda before submitting.',forecast:'Schedule estimate only. No open tender confirmed.',notice:'Read the linked record before relying on dates or eligibility.',results:'Bid results alone do not confirm a contract award.'})[k];
 const doc=(url,text)=>url?outbound(url,text,'ExternalLink','smallRef'):'';
 return '<div class="bidItem"><strong class="bidTag '+k+'">'+esc(bidLabels[k])+'</strong>'+
 '<h4>'+esc(b.title)+'</h4><div class="bMeta">'+esc([b.agency,b.ref,b.method].filter(Boolean).join(' · '))+'</div>'+
 (b.firm?'<p><b>'+esc(b.firm)+'</b></p>':'')+
 (b.amount?'<div class="bDatum"><span>'+esc(b.amountLabel||'Award amount')+'</span><b>$'+b.amount.toLocaleString('en-US',{maximumFractionDigits:2})+'</b></div>':'')+
 '<p>'+esc(b.note)+'</p>'+[b.estimate,b.eligibility].filter(Boolean).map(v=>'<p>'+esc(v)+'</p>').join('')+
 dates.map(([t,d])=>'<div class="bDatum"><span>'+t+(Date.parse(d)<=Date.now()?' · past':'')+'</span><b>'+bidDate(d)+'</b></div>').join('')+
 (c?bidPerson(c,esc):'')+procurementEvidence(j,b,i)+
 '<div class="bMeta">Source · '+bidDay(b.date)+' · Checked '+bidDay(b.checked)+'</div>'+
 (warning?'<p class="bCaution">'+esc(warning)+'</p>':'')+
 '<div class="bLinks">'+doc(b.source,'View source')+doc(b.detail,(b.detail?.includes('constructionbidsource.com')||b.detail?.includes('civiciq.com'))?'Eligibility listing · secondary':'Supporting record')+doc(b.addenda,'Bid documents')+(b.documents||[]).map(d=>doc(d.url,d.title)).join('')+
 (timed&&dates.length?btn('bidCalendar:'+j.id+':'+i,icon('CalendarClock',15)+'Save dates','smallRef'):'')+'</div></div>'
}
function bidPanel(j){
 const list=bidList(j),board=bidPortals[j.city];
 return '<section class="bidPanel"><h3>Procurement</h3><a class="smallRef" href="/find-work?project='+j.id+'">View trade quotes and contractor evidence →</a>'+
 (list.length?list.map((b,i)=>bidDetail(j,b,i)).join(''):'<div class="bidItem quiet"><strong>No bid confirmed</strong><p>We have no verified solicitation for this project. Private invitations may never appear on a public board.</p></div>')+
 (board?'<details><summary>Where to check in '+esc(j.city)+'</summary><p>General listings for this area. Check the issuing agency for project-specific terms.</p>'+outbound(board.url,board.title,'ExternalLink','smallRef')+'</details>':'')+'</section>'
}
function bidCoverage(){
 const live=publicJobs.filter(j=>j.stage!=='Closed');
 return '<h3>Procurement</h3><p class="muted">Project counts across the active map. Each package has its own status. A project can have more than one package.</p>'+
 bidOptions.map((label,i)=>{
  const n=live.filter(j=>bidMatch(j,label)).length;
  return n||i===1?btn('bidFilter:'+i,'<span>'+esc(label)+'</span><strong>'+n+'</strong>','inspect'):''
 }).join('')+'<p class="muted">Bid contact listed includes past packages. Open calls require a source, a future deadline and a check within seven days. Mandatory walks and deadlines use Pacific time. A closed call may still lead to subcontract work.</p>'
}
function bidAction(a,i,w){
 if(a==='bidFilter'&&bidOptions[i]){
  closePanel();page='explore';q={bid:bidOptions[i]};sort='Bid deadline';sel=undefined;view='Split';render();return true
 }
 if(a==='bidCalendar'){
  const b=bidList(publicJobs[i])[Number(w)];
  if(confirmTime(b)||!['open','restricted','qualification'].includes(bidState(b))){say('Recheck the notice before saving dates.');return true}
  download('Terrivant-'+(b.ref||'bid-'+i).replace(/[^a-z0-9-]/gi,'-')+'.ics','text/calendar;charset=utf-8',bidIcs(b));
  return true
 }
 return false
}
function bidExport(j){
 const list=bidList(j),part=f=>list.map(f).join(' | ');
 return [part(b=>bidLabels[bidState(b)])||bidLabels.unknown,part(b=>b.ref||b.title),part(b=>b.due||''),part(b=>b.walk||''),part(b=>b.questions||''),part(b=>b.firm||''),part(b=>b.checked),part(b=>b.note),part(b=>b.source)]
}

// Update deadline-sensitive results while an estimator keeps the tab open.
let previousDeadlines='';
function refreshBidClock(){
 if(!real||!feedState)return;
 const signature=(q.layer==='Recent changes'?changedThisWeek().size+';':'')+publicJobs.flatMap(j=>bidList(j).filter(b=>b.due).map(b=>bidState(b)+bidSchedule(b).filter(d=>Date.parse(d[1])<=Date.now()).length)).join(',');
 const changed=previousDeadlines&&signature!==previousDeadlines;
 previousDeadlines=signature;
 if(!changed)return;
 if(['calendar','tenders'].includes(page))deskRefresh();
 if(pane==='detail'&&detailTab==='Overview'&&detailId!=null)detail(detailId,'Overview',true);
 else if(!panel.open&&onMap()&&!document.activeElement?.matches('input,select,textarea'))retainResults()
}

function tenderContacts(j){
 const notices=uniqueBy(bidList(j).filter(b=>b.contact),b=>b.contact.name+b.contact.email+b.contact.phone);
 if(!notices.length)return '';
 return '<h3>Procurement contacts</h3>'+notices.map(b=>{
  const c=b.contact;
  return '<section class="bidItem">'+bidPerson(c,esc)+'<div class="bMeta">'+esc(b.agency)+' · Checked '+bidDay(b.checked)+'</div><p class="bMeta">'+esc(bidKey(b))+' · '+esc(bidLabels[bidState(b)])+'</p>'+sourceButton(b.source,'Contact source')+'</section>'
 }).join('')+'<p class="muted">Use the instructions in the original notice. Some calls require additional recipients or a specific submission portal.</p>'
}
