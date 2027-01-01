(() => {
 'use strict';
 const $=s=>document.querySelector(s);
 const esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
 const fmt=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Los_Angeles'});
 const date=s=>Number.isFinite(Date.parse(s))?fmt.format(new Date(s))+' PT':'No timestamp';
 const plural=(n,s)=>n+' '+s+(n===1?'':'s');
 const towns=r=>(r.city||'').split(/\s*\/\s*/);
 const unique=values=>[...new Set(values.filter(Boolean))].sort();
 const groups=['All records','Solicitations','Prime dates','Project activity'];
 const category=r=>r.stage==='Prime bid date'?2:['Bid notice','RFP','RFQ','County RFQ','Prequalification','Trade package','Trade invitation','Restricted trade proposal','Date only','Sub-bids only','Proposal listing','Proposal notice','Attendance required'].includes(r.stage)?1:3;
 let data,range=0,limit=20,first=true,loading=false;
 function link(url,label,style='action'){
  try{
   const u=new URL(url);
   if(u.protocol==='https:'&&!u.password&&!u.username)
    return '<a class="'+style+'" href="'+esc(u.href)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>';
  }catch{}
  return '';
 }
 function old(r){return data.expired||data.unavailable||r.stale}
 function board(s,items){
  const stale=!s.ok||data.expired||data.unavailable||items.some(r=>r.stale);
  const counts=new Map();
  for(const r of items)counts.set(r.stage,(counts.get(r.stage)||0)+1);
  const stages=[...counts].map(([k,n])=>n+' × '+esc(k)).join(' · ');
  const cities=unique(items.flatMap(towns));
  // Only a delayed municipal retry can verify a board after the full scan.
  const recovered=s.name.endsWith(' · municipal bid postings')&&Date.parse(s.lastSuccess)>Date.parse(data.at);
  const label=!s.ok?'Check failed':stale?'Needs recheck':recovered?'Recovered':'Checked';
  return '<article><div><h2>'+esc(s.name)+'</h2><div class="meta"><span>'+plural(items.length,'record')+'</span>'+
   (cities.length?'<span>'+esc(cities.join(', '))+'</span>':'')+'</div></div>'+
   '<div><div class="stageLine">'+(stages||(!s.ok?'No saved matches':s.count?'Checked as part of the linked opportunity':'No matches in this check'))+'</div>'+
   '<p class="small">'+esc(unique(items.map(r=>r.trade)).join(' · '))+'</p></div>'+
   '<div><div class="timing '+(stale?'warning':'current')+'">'+label+'</div>'+
   (s.error?'<p class="small warning">'+esc(s.error)+'</p>':'')+
   '<p class="small">'+(!s.ok?'Last success · ':'')+date(s.lastSuccess||(s.ok?data.at:''))+'</p></div>'+
   '<div class="actions">'+link(s.url,'View source')+'</div></article>';
 }
 function member(r){
  const prime=category(r)===2,project=category(r)===3;
  const cityRfp=r.ownerBid&&r.stage==='RFP'&&r.revisionCheck?.municipalRfp&&!old(r)&&!r.disputed&&!r.disposition;
  const hint=r.disputed?'The listing and notice disagree. Check the latest update.':
   r.disposition?'Check the issuer status.':
   r.revisionCheck?.status==='failed'?'Document check failed. Verify the schedule and addenda with the issuer.':
   (cityRfp||r.priorAttendance||r.requiresWalk)&&r.eligibility?esc(r.eligibility):
   r.invitation?esc(r.rule||'Contractor invitation. Confirm scope and eligibility.'):
   r.listedDate&&!r.deadline&&!r.package?'Date only. Confirm the exact time.':
   prime?'Ask the prime for the earlier quote cutoff.':project?'No bid inferred from this record.':'Verify eligibility and addenda.';
  const files=cityRfp?link(r.documents?.[0]?.url,'RFP (PDF)','reference')+
   link(r.documents?.find(d=>d.label.includes('price form'))?.url,'Price form (Word)','reference'):'';
  const when=r.disputed||r.disposition||old(r)?'No actionable time':r.deadline?date(r.deadline):r.package?.listedDate?'Listed closing '+esc(r.package.listedDate)+' · time needs confirmation':r.listedDate?'Listed '+esc(r.listedDate):'No deadline confirmed';
  const projectLink=Number.isSafeInteger(r.catalogId)&&r.catalogId>=0?'<a class="reference" href="/app?project='+r.catalogId+'">Project file</a>':'';
  return '<article><div><h2>'+esc(r.title)+'</h2><div class="meta"><span>'+esc(r.city)+'</span><span>'+esc(r.trade)+'</span></div>'+
   '<p class="small">'+esc(r.source)+(r.ref?' · '+esc(r.ref):'')+'</p></div>'+
   '<div><div class="stageLine">'+esc(r.stage)+'</div><p class="note">'+esc(r.summary)+'</p></div>'+
   '<div>'+(cityRfp?'<div class="small">Agency proposal due</div>':'')+'<div class="timing">'+(old(r)?'<div class="warning">Needs recheck</div>':'')+when+'</div>'+
   (r.previousDeadline?'<p class="small warning">Previously '+date(r.previousDeadline)+'</p>':'')+
   '<p class="small">'+hint+'</p><p class="small">Checked '+date(r.checkedAt||data.at)+'</p></div>'+
   '<div class="actions">'+link(r.url,'View source')+files+projectLink+'<a class="reference" href="/find-work?project='+encodeURIComponent(r.catalogId??r.id)+'">Find Work →</a>'+'</div></article>';
 }
 function render(){
  if(!data)return;
  const words=$('#q').value.trim().toLowerCase().split(/\s+/),q=words[0]||'';
  const search=text=>words.every(w=>text.toLowerCase().includes(w));
  const stage=$('#stage').value,trade=$('#trade').value,city=$('#city').value,dated=$('#dated').checked;
  const extra=!!(stage||trade||city||dated);
  $('#access').href='/account?'+new URLSearchParams({trade,city});
  const timed=r=>!old(r)&&!r.disputed&&!r.disposition&&(data.full?Date.parse(r.deadline)>Date.now():r.deadline==='timed');
  const matches=data.records.filter(r=>(!stage||stage===r.stage)&&(!trade||trade===r.trade||r.scopeClues?.some(c=>c.trade===trade))&&(!city||towns(r).includes(city))&&(!dated||timed(r))&&
   (!q||search([r.title,r.city,r.trade,r.stage,r.source,r.ref,r.agency,r.summary,...(r.scopeClues||[]).map(c=>c.trade)].join(' '))));
  $('#ranges').innerHTML=groups.map((name,i)=>'<button type="button" data-range="'+i+'" aria-pressed="'+(i===range)+'"><strong>'+
   (i?matches.filter(r=>category(r)===i).length:matches.length)+'</strong>'+name+'</button>').join('');
  const rows=matches.filter(r=>!range||category(r)===range);
  const active=extra||q||range;
  $('#clear').hidden=!active;
  for(const el of document.querySelectorAll('.select'))el.classList.toggle('active',!!el.querySelector('select').value);
  let html='';
  if(data.full){
   rows.sort((a,b)=>Number(!!old(a))-Number(!!old(b))||((Date.parse(a.deadline)||Infinity)-(Date.parse(b.deadline)||Infinity))||String(a.title||'').localeCompare(b.title||''));
   html=rows.slice(0,limit).map(member).join('');
   $('#count').textContent=plural(rows.length,'record');
   $('#more').hidden=rows.length<=limit;
  }else{
   $('#more').hidden=true;
   const sources=data.sources.map(s=>({s,items:rows.filter(r=>r.source===s.name)}))
    .filter(x=>x.items.length||(!range&&!extra&&search(x.s.name)));
   html=sources.map(x=>board(x.s,x.items)).join('');
   $('#count').textContent=plural(rows.length,'record')+' · '+plural(sources.length,'source');
  }
  $('#results').innerHTML=html||'<div class="message">No records match these filters.</div>';
 }
 function ready(){
  const failed=data.sources.filter(s=>!s.ok).length;
  $('#review').textContent='Last full scan · '+date(data.at);
  const warning=[data.unavailable?'Live storage unavailable. Showing a saved scan.':'',data.expired?'This scan is over 24 hours old. Recheck every source.':'',failed?plural(failed,'source')+' unavailable. Saved records may be outdated.':''].filter(Boolean).join(' ');
  $('#warning').textContent=warning;$('#warning').hidden=!warning;
  $('#watch').hidden=false;
  const options={stage:unique(data.records.map(r=>r.stage)),trade:unique(data.records.flatMap(r=>[r.trade,...(r.scopeClues||[]).map(c=>c.trade)])),city:unique(data.records.flatMap(towns))};
  for(const [key,values] of Object.entries(options)){
   const select=$('#'+key),value=select.value;
   select.options.length=1;
   for(const v of values)select.add(new Option(v,v));
   if(value&&!values.includes(value))select.add(new Option(value+' (no matches)',value));
   if(value)select.value=value;
  }
  if(first){
   const params=new URLSearchParams(location.search);
   const extra=[];
   for(const key of ['city','trade','stage']){
    const value=(params.get(key)||'').trim().slice(0,100);
    if(!value)continue;
    const exact=options[key].find(item=>item.toLowerCase()===value.toLowerCase());
    if(exact)$('#'+key).value=exact;
    else extra.push(value)
   }
   $('#q').value=[(params.get('q')||'').trim(),...extra].filter(Boolean).join(' ').slice(0,140);
   first=false;
  }
  $('#context').textContent=data.full?
   'Times are Pacific. Records that need a recheck appear last. Planning and forecasts do not confirm an open bid.':
   'The preview groups records by source. Sign in with Professional access for individual notices and dates. Planning and forecasts do not confirm an open bid.';
  const labels=data.full?['Project & location','Stage & scope','Timing','Links']:['Source & coverage','Matching records','Last check','Board'];
  $('.columns').innerHTML=labels.map(v=>'<span>'+v+'</span>').join('');
  $('#boards').hidden=!data.full;
  if(data.full){
   $('#q').placeholder='Project, source, trade or city';
   $('#boards summary').textContent='All '+data.sources.length+' checks · '+failed+' unavailable';
   $('#sourceList').innerHTML=data.sources.map(s=>board(s,data.records.filter(r=>r.source===s.name))).join('');
  }else{
   $('#q').placeholder='Source, trade or city';
   $('#boards').open=false;
   $('#sourceList').replaceChildren();
  }
  render();
 }
 async function load(){
  if(loading)return;
  loading=true;
  $('#error').hidden=true;
  try{
   const res=await fetch('/api/signals',{cache:'no-store'});
   if(!res.ok)throw Error();
   data=await res.json();
   data.expired=data.expired||!Number.isFinite(Date.parse(data.at))||Date.now()-Date.parse(data.at)>86400000;
   ready();
  }catch{
   data=null;
   $('#results').replaceChildren();$('#sourceList').replaceChildren();
   $('#warning').hidden=true;
   $('#review').textContent='Scan unavailable';$('#watch').hidden=true;$('#error').hidden=false;
  }finally{loading=false}
 }
 $('#glass').innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">'+icons.Search+'</svg>';
 $('#ranges').onclick=e=>{
  const b=e.target.closest('[data-range]');if(!b)return;
  range=Number(b.dataset.range);limit=20;render();
  $('#ranges button[aria-pressed=true]').focus({preventScroll:true})
 };
 $('#filters').onsubmit=e=>e.preventDefault();
 $('#filters').oninput=()=>{limit=20;render()};
 $('#filters').onreset=()=>{range=0;limit=20;setTimeout(()=>{render();$('#q').focus()},0)};
 $('#more').onclick=()=>{
  const start=limit;limit+=20;render();
  const heading=$('#results').children[start]?.querySelector('h2');
  if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}
 };
 $('#retry').onclick=load;
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 setInterval(()=>{if(!document.hidden&&!$('#filters').matches(':focus-within'))load()},300000);
 load();
})();
