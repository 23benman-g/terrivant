let deskTerm='',deskFilter='',deskLimit=45;
function deskMenu(){
 const links=(title,rows)=>'<div><small>'+title+'</small>'+rows.map(([id,label])=>id.startsWith('/')?'<a href="'+id+'" class="deskLink">'+label+'</a>':btn(id==='data'?'dataset':id==='team'?'projectTeam':'go:'+id,label+(id===page?' •':''),'deskLink')).join('')+'</div>';
 return '<details class="deskMenu"><summary aria-label="Navigation menu"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path stroke="currentColor" stroke-width="1.7" d="M1 4h18M1 10h18M1 16h18"/></svg><span>Menu</span></summary><nav aria-label="All pages">'+
 links('Workspace',[['/find-work','Find Work'],['/team','Team workspace'],['explore','Project explorer'],['saved','Saved projects'],['pipeline','Pipeline'],['searches','Saved searches'],['alerts','Inbox'],['account','Preferences']])+
 (real?links('Research',[['calendar','Bid calendar'],['tenders','Bid register'],['team','Project contacts'],['checks','Source review'],['data','Data quality'],['insights','Insights']]):'')+
 links('Terrivant',[['/signals','Bid watch'],['/directory','Firm directory'],['directory','Project network'],['/account','Billing &amp; alerts'],['/','Free preview']])+'</nav></details>' 
}
document.addEventListener('click',e=>{const m=document.querySelector('.deskMenu[open]');if(m&&!m.contains(e.target))m.open=false});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const m=document.querySelector('.deskMenu[open]');if(m){m.open=false;m.querySelector('summary').focus()}}});
function comparisonFor(j){
 const d=comparison.projects[j.id];
 return d&&d[0]===j.source&&d[1]===j.name&&d[2]===j.address&&d[3]===(j.ref||'')?d.slice(4):['new',[]]
}
function scanLabel(j){
 const [k,fields]=comparisonFor(j);
 return ({match:'Source text matched',excerpt:'Search excerpt matched',partial:'No exact match in retrieved text',missing:'Source text unavailable',new:'Record needs a new check'})[k]+(fields.length?' · '+fields.join(', '):'')
}
function deskEvidence(j){
 const current=comparisonFor(j)[0]!=='new';
 return '<section class="sourceMemo"><small>Source comparison'+(current?' · Dec 20, 2026':'')+'</small><strong>'+esc(scanLabel(j))+'</strong><p>Text matches help identify the record. Check stage, scope and bidding separately.</p>'+sourceButton(j.source,'Read project source')+'</section>'+alternatePanel(j)
}
function contactEvidence(p){
 const v=comparison.contacts[[p.contactSource||p.source,p.email||'',p.phone||''].join('|')];
 if(!v)return '';
 const missing=['email','phone'].filter(k=>p[k]&&!v[1].includes(k));
 return '<p class="proofNote">Dec 20, 2026 · '+(v[1].length?'Source text contains '+v[1].join(' and ')+'. ':'')+(missing.length?'Recheck '+missing.join(' and ')+(!v[0]?' with the agency. Source text unavailable.':'.'):'Confirm the current assignment.')+'</p>'
}
function dateCheck(j,b){
 const d=comparison.due[j.id];return d&&d[0]===b.source&&d[1]===b.due&&d[2]===b.title?'Submission time matched Dec 20, 2026':''
}
function deskPage(){
 const config={
 calendar:['Upcoming deadlines','Pacific time. Includes required visits, questions and submissions for open notices, restricted notices and qualifications. Confirm addenda before bidding.',['All events','Required site visit','Questions due','Submission deadline']],
 tenders:['Procurement records','Search by project, agency, contractor, reference, contact, phone or email. Contact listings include past notices.',['All records',bidReachLabel,...new Set(jobs.flatMap(j=>bidList(j).map(b=>bidLabels[bidState(b)])))]],
 checks:['Project source review','Original sources were checked for exact identifiers on Dec 20, 2026. Select Additional source for follow-up research, including excerpts and background records. A match does not establish current approval, availability or contact assignment.',['All projects','Additional source',...new Set(Object.values(followupRecords).map(a=>a.label)),'Source unavailable','No exact match','Excerpt only','Text matched','Needs new check','Stage needs review','No bid record','No project contact']]
 }[page];
 return '<section class="wide workDesk"><h2>'+config[0]+'</h2><p>'+config[1]+'</p><div class="deskTools"><input type="search" id="deskQuery" aria-label="Search records" placeholder="Project, city, reference…" value="'+esc(deskTerm)+'"><select aria-label="Filter records" id="deskFilter">'+config[2].map((v,i)=>'<option value="'+esc(i?v:'')+'" '+(deskFilter===v?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></div><div id="deskRows">'+deskRows()+'</div></section>'
}
function deskRows(){
 const rows=[],term=deskTerm.toLowerCase().trim(),now=Date.now();
 for(const j of jobs){
 const base=[j.name,j.city,j.address,j.publisher,j.ref];
 if(page==='checks'){
  const k=comparisonFor(j)[0],r=reviewOf(j),type={missing:'Source unavailable',partial:'No exact match',excerpt:'Excerpt only',match:'Text matched',new:'Needs new check'}[k];
  const a=followupFor(j);
  if(deskFilter&&deskFilter!==type&&deskFilter!==a?.label&&!(deskFilter==="Additional source"&&a)&&!(deskFilter==='Stage needs review'&&r.issue)&&!(deskFilter==='No bid record'&&!bidList(j).length)&&!(deskFilter==='No project contact'&&!teamFor(j).length&&!bidList(j).some(b=>b.contact)))continue;
  if(a)base.push(a.label,a.note,a.fields);
  if(!base.join(' ').toLowerCase().includes(term))continue;
  rows.push({j,rank:['new','missing','partial','excerpt','match'].indexOf(k),title:j.name,tag:a?alternateLabel(a):scanLabel(j),detail:[a&&scanLabel(j),j.stage,r.label,j.ref||j.publisher].filter(Boolean).join(' · '),url:j.source});
 }else bidList(j).forEach((b,i)=>{
  const k=bidState(b),state=bidLabels[k];
  const c=b.contact;
  const digits=term.replace(/\D/g,'');
  const byPhone=digits.length>=7&&/^[+()\d .-]+$/.test(term)&&String(c?.phone||'').replace(/\D/g,'').includes(digits);
  if(!byPhone&&![...base,b.title,b.ref,b.agency,b.firm,c?.name,c?.email,c?.phone,c?.role].join(' ').toLowerCase().includes(term))return;
  const obj={j,b,i,title:b.title,url:b.source,detail:[b.agency,b.ref,b.firm].filter(Boolean).join(' · ')};
  if(page==='calendar'){
   if(!['open','restricted','qualification'].includes(k))return;
   for(const [label,d] of bidSchedule(b))if(Date.parse(d)>now&&(!deskFilter||label===deskFilter))rows.push({...obj,rank:Date.parse(d),tag:label+' · '+state,time:bidDate(d)})
  }else if(!deskFilter||deskFilter===state||(deskFilter===bidReachLabel&&hasBidContact(b)))rows.push({...obj,rank:['open','restricted','qualification'].includes(k)?Date.parse(b.due):5e12-(Date.parse(b.date)||0),tag:state,time:confirmTime(b)?'Verify time':b.due?bidDate(b.due):bidDay(b.date)})
 })
 }
 rows.sort((a,b)=>a.rank-b.rank||a.j.city.localeCompare(b.j.city)||a.title.localeCompare(b.title));
 return '<div class="deskCount" role="status">'+rows.length+' '+(page==='checks'?'projects':page==='calendar'?'events':'records')+'</div>'+
 (rows.length?rows.slice(0,deskLimit).map(({j,b,i,time,title,tag,detail,url})=>'<article class="deskRow"><div><small>'+esc(j.city)+'</small><strong>'+esc(time||j.date||'Undated')+'</strong></div><div><small>'+esc(tag)+'</small>'+btn('job:'+j.id,esc(title),'deskName')+'<p>'+esc(detail)+'</p>'+(page==='tenders'&&b&&hasBidContact(b)?bidPerson(b.contact,esc):'')+(b&&dateCheck(j,b)?'<p>'+dateCheck(j,b)+'</p>':'')+'</div><div>'+sourceButton(url,'Source')+(page==='checks'&&followupFor(j)?sourceButton(followupFor(j).url,'Supporting record'):'')+(b&&page==='calendar'?btn('bidCalendar:'+j.id+':'+i,'Save dates','link'):btn('contactJob:'+j.id,'Contacts','link'))+'</div></article>').join(''):'<p>No matching records. Try another filter or search.</p>')+(rows.length>deskLimit?btn('deskMore','Show more','btn'):'')
}
function deskRefresh(){const el=document.querySelector('#deskRows');if(el)el.innerHTML=deskRows()}
document.addEventListener('input',e=>{if(e.target.id==='deskQuery'){deskTerm=e.target.value;deskLimit=45;deskRefresh()}});
document.addEventListener('change',e=>{if(e.target.id==='deskFilter'){deskFilter=e.target.value;deskLimit=45;deskRefresh()}});
function procurementEvidence(j,b,i){
 const row=bidComparisons[j.id+'|'+i];
 const key=[b.source,b.title,b.amount,b.firm,b.ref,b.contact?.email,b.contact?.phone];
 if(j.id===44&&b.kind==='award'&&b.ref==='2507 · Contract 30693'&&b.amount===622929&&b.source===followupFor(j)?.url)return '<div class="sourceMemo"><small>Bid review · Dec 20, 2026</small><p>County action minutes, item 118. The approved amount excludes the separate allowance.</p></div>';
 if(!row||JSON.stringify(key)!==JSON.stringify(row.slice(0,7)))return '';
 const fields=row[8],hint=dateCheck(j,b);
 const lines=[];
 if(hint)lines.push(hint+'.');
 if(fields.length)lines.push((row[7]==='excerpt'?'Indexed excerpt':'Retrieved text')+' contains '+fields.join(', ')+'.');
 if(b.amount&&[519,520].includes(j.id)&&!fields.includes('amount'))lines.push('The staff memo confirms the recommended $10,548,166 for A26-0067 across both cities. Count it once.');
 if(j.id===611&&followupFor(j))lines.push(followupFor(j).note);
 if(j.id===591)lines.push('Confirm the project manager’s email with Berkeley before sending. The notice lists two spellings.');
 if(j.id===603)lines.push('Caltrans contact matched in the state supplier listing.');
 if(j.id===601)lines.push('Phone matched in the county notice. Use the plan room for the revised deadline.');
 if(!lines.length)lines.push('Check the original notice for the terms and current status.');
 const link=([519,520,600,602,611].includes(j.id)&&followupFor(j)?.url)||row[9]||({603:'https://suppliers.fiscal.ca.gov/psc/psfpd1/SUPPLIER/ERP/c/AUC_MANAGE_BIDS.AUC_RESP_INQ_AUC.GBL',601:'https://www.contracosta.ca.gov/10727/San-Pablo-Dam-Road-Storm-Drain-and-Pavem',599:'https://bpxpress.qiplans.com/projects/2370/details/rfq-powell-street-ss-main-rehab-project'})[j.id];
 return (programEstimates[j.id]?'<p><b>Agency estimate</b> · '+esc(programEstimates[j.id])+'. Confirm current funding and scope.</p>':'')+'<div class="sourceMemo"><small>Bid review · Dec 20, 2026</small><p>'+esc(lines.join(' '))+'</p>'+(link?sourceButton(link,'Supporting source'):'')+'</div>'
}
