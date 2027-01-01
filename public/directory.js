import {normalize,companyMatches,bidMatches,reminder} from './network-tools.js';
(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const form = $('#filters'), results = $('#companies'), more = $('#more');
  const params = new URLSearchParams(location.search);
  const byName = new Intl.Collator('en', {numeric:true, sensitivity:'base'}).compare;
  const pageSize = 20;
  let companies = [], matches = [], shown = 0, fallbackQuery = '';
  let panel=['opportunities','confirmed'].includes(params.get('view'))?params.get('view'):'all';
  let feed, expiry, loading=false;
  const stamp=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
  const active=()=>feed?.available?feed.items.filter(x=>x.expires>Date.now()&&Date.parse(x.date)>Date.now()):[];
  const workLink='/find-work?view=all&filter=tradesonly';

  // Only explicitly identified bid and registration pages get a portal label.
  const portals = new Map([
    ['Overaa Construction','Join bid list'],
    ['Diede Construction','Bid schedule'],
    ['Manson Construction','Vendor portal'],
    ['McGuire and Hester','Plan room'],
    ['James E. Roberts-Obayashi Corporation','Join bid list'],
    ['Bay Cities Paving & Grading','Bid calendar'],
    ['Cahill Contractors','Join bid list'],
    ['Alten Construction','Bid room'],
    ['Anvil Builders','Register'],
    ['Webcor','Bid board'],
    ['Turner Construction','Prequalify'],
    ['Nibbi Brothers','Prequalify'],
    ['Swinerton','Prequalify'],
    ['Clark Construction','Prequalify'],
    ['Tilton Pacific Construction','Prequalify']
  ]);
  const title = text => text[0].toUpperCase()+text.slice(1);
  function webURL(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }
  function prepare(item) {
    const row = {};
    for (const key of ['name','area','role','phone','email','url','source','notes','checked']) {
      row[key] = typeof item?.[key] === 'string' ? item[key].trim() : '';
    }
    row.source = webURL(row.source);
    row.url = webURL(row.url);
    row.schedule = item.schedule?webURL(item.schedule):'';
    if (!row.name || !row.role || !row.source) return null;
    if (!/^\d{3}-\d{3}-\d{4}$/.test(row.phone)) row.phone = '';
    if (!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(row.email)) row.email = '';
    if (!row.phone && !row.email) return null;
    row.portal = row.url && portals.get(row.name);
    // Only the submitted company profile qualifies. A public notice, a
    // public email or even a plan holder record never upgrades a listing.
    row.confirmed = item.listing==='company-confirmed'&&row.name==='Manson Construction'&&
      row.source==='https://www.mansonconstruction.com/'&&row.email.toLowerCase()==='proposals@mansonconstruction.com';
    if(row.confirmed){
      row.estimator=item.estimator;
      row.territory=item.territory;
      for(const key of ['workSource','vendorProgram','officeSource'])row[key]=webURL(item[key]);
    }
    const listed = row.notes.match(/^Alameda County lists (.+)\.$/);
    row.trades = [...new Set([...(listed ? listed[1].split(', ').map(title) : []),...(Array.isArray(item.trades)?item.trades.filter(t=>typeof t==='string'&&t.length<90):[])])].sort(byName);
    if (row.name === 'GSE Construction Company') row.trades = ['Fire protection','Plumbing'];
    if (row.name === 'Power Engineering Construction Company') row.trades = ['Heavy civil','Marine construction'];
    if (row.name === 'McGuire and Hester') row.trades = ['Landscaping','Traffic control'];
    row.note = listed ? row.trades.join(' · ') : row.notes;
    row.search = normalize([row.name,row.role,row.area,row.note,...row.trades,row.phone,row.phone.replaceAll('-',''),row.email,row.portal,
      row.estimator,row.territory,row.confirmed?'maritime marine construction pier wharf terminal marina potential prime':''].join(' '));
    return row;
  }
  function element(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }
  function icon(name,size=17) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    const attrs = {width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.7,
      'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'};
    for (const [key,val] of Object.entries(attrs)) svg.setAttribute(key,val);
    if (typeof icons !== 'undefined') svg.innerHTML = icons[name] || '';
    return svg;
  }
  function link(url, cls, label, company) {
    const a = element('a',cls,label);
    a.href = url;
    if(company&&company!==label)a.setAttribute('aria-label',label+' · '+company);
    if (url.startsWith('https://')) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.append(icon('ArrowUpRight',16));
    }
    return a;
  }
  function card(row) {
    const article = element('article'), company = element('div'), meta = element('p','meta');
    meta.append(element('span','',row.role),element('span','',row.area));
    const heading = element('h2','',row.name);
    heading.tabIndex = -1;
    company.append(heading,meta,element('span','listing-type','Public listing'));
    const contact = element('div','contact'), actions = element('div','actions');
    if (row.phone) {
      const call = link('tel:+1'+row.phone.replaceAll('-',''),'phone',row.phone,row.name);
      call.prepend(icon('Phone',16));
      contact.append(call);
    }
    if (row.email) {
      const mail = link('mailto:'+row.email,'email',row.email,row.name);
      mail.prepend(icon('Mail',16));
      contact.append(mail);
    }
    const countyListing = row.url && row.url.split('#')[0] === row.source && row.url.includes('#:~:text=');
    if (row.portal || (row.url && !countyListing && row.url !== row.source)) {
      actions.append(link(row.url,row.portal?'action bid':'action',row.portal || 'Company site',row.name));
    }
    if(row.schedule)actions.append(link(row.schedule,'reference','Prime calendar',row.name));
    if (!row.portal || row.url !== row.source) {
      actions.append(link(countyListing ? row.url : row.source,'reference',
        countyListing ? 'County listing' : 'Contact source',row.name));
    }
    const detail = element('div','trade-detail');
    if(row.trades.length)detail.append(element('div','trade-tags',row.trades.join(' · ')));
    if(!row.note || row.note!==row.trades.join(' · '))detail.append(element('p','note',row.note));
    if(row.role==='General contractor'){
      const history=link('/find-work?view=firms&company='+encodeURIComponent(row.name),'reference','Check history',row.name)
      actions.append(history)
    }
    if(row.checked)actions.append(element('small','checked','Checked '+row.checked));
    article.append(company,detail,contact,actions);
    article.dataset.company=row.name;
    updateBidLink(article,row);
    return article;
  }
  function reset() {
    form.reset();
    fallbackQuery='';
    if(panel==='confirmed')panel='all';
    refine();
    $('#q').focus();
  }
  function message(text,label,action) {
    const p = element('p','message',text), button = element('button','',label);
    button.type = 'button';
    button.addEventListener('click',action);
    p.append(button);
    results.replaceChildren(p);
  }
  function drawPage(focusNew=false) {
    const fragment = document.createDocumentFragment();
    for (const item of matches.slice(shown,shown+pageSize)) fragment.append(card(item));
    const first = fragment.querySelector('h2');
    shown += fragment.childElementCount;
    results.append(fragment);
    more.hidden = shown >= matches.length;
    more.textContent = 'Show '+Math.min(pageSize,matches.length-shown)+' more';
    $('#topLink').hidden = shown < 4;
    if (focusNew) first?.focus({preventScroll:true});
  }
  function compare(a,b) {
    const mode = $('#sort').value;
    let cmp = 0;
    if (mode === 'default') return Number(!!b.portal)-Number(!!a.portal);
    if (mode === 'trade') cmp = byName(a.trades[0]||'\uffff', b.trades[0]||'\uffff');
    else cmp = byName(a[mode],b[mode]);
    return cmp || byName(a.name,b.name);
  }
  function shortcut(){
    const a=$('#bid-shortcut');
    const term=[$('#q').value.trim(),$('#trade').value].filter(Boolean).join(' ').slice(0,140);
    const found=panel==='all'&&term&&!$('#role').value&&!$('#area').value&&!$('#email').checked&&!$('#bids').checked?
      bidMatches(active(),term):[];
    a.hidden=!found.length;
    if(a.hidden)return;
    a.href='/directory?view=opportunities&q='+encodeURIComponent(term);
    a.textContent='See '+found.length+' matching bid notice'+(found.length===1?'':'s')+' →';
  }
  function refine() {
    if ($('#trade').value && fallbackQuery && $('#q').value===fallbackQuery) {
      $('#q').value=(params.get('q')||'').slice(0,140);
      fallbackQuery='';
    }
    $('#directory-hint').hidden = !fallbackQuery || $('#q').value!==fallbackQuery;
    const q = normalize($('#q').value).split(' '), role = $('#role').value, trade = $('#trade').value, area = $('#area').value;
    const bids = $('#bids').checked, email = $('#email').checked;
    const bidView=panel==='opportunities';
    $('#listings').hidden=bidView;
    $('#current-bids').hidden=!bidView;
    $('#tune').hidden=bidView||!companies.length;
    if(bidView)toggleFilters(false);
    $('#q').placeholder=bidView?'Contractor, trade, city or project':'Company, trade or city';
    $('#q').setAttribute('aria-label','Search by '+$('#q').placeholder.toLowerCase());
    for(const b of document.querySelectorAll('[data-panel]'))b.setAttribute('aria-pressed',String(b.dataset.panel===panel));
    matches = companyMatches(companies,$('#q').value).filter(row => (panel!=='confirmed'||row.confirmed)&&(!role || row.role===role) && (!trade || row.trades.includes(trade)) &&
      (!area || row.area===area) && (!bids || row.portal) && (!email || row.email));
    matches.sort(compare);
    document.querySelectorAll('#trade-picks button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.trade===trade)));
    for (const box of document.querySelectorAll('.select')) box.classList.toggle('active',!!box.querySelector('select').value);
    const state = new URLSearchParams();
    for (const [key,value] of new FormData(form)) if (value && value!=='default') state.set(key,value);
    $('#clear').hidden = !state.size&&panel!=='confirmed';
    if(panel!=='all')state.set('view',panel);
    const query = state.toString();
    const url = location.pathname + (query?'?'+query:'');
    if (location.pathname+location.search!==url) {
      try { history.replaceState(null,'',url); } catch { /* Filtering works without browser history. */ }
    }
    shortcut();
    if(bidView){showBids(q);return}
    if(!companies.length){
      form.hidden=true;
      message('Company contacts are temporarily unavailable. Current bids can still be checked.','Retry contacts',load);
      return;
    }
    const confirmed=matches.find(r=>r.confirmed);
    $('#featured').hidden=!confirmed;
    if(confirmed)feature(confirmed);
    matches=matches.filter(r=>!r.confirmed);
    $('#count').textContent = matches.length?matches.length+(matches.length===1?' public listing':' public listings'):'';
    $('.results-head').hidden=$('#legend').hidden=!matches.length;
    $('.columns').hidden = !matches.length;
    shown = 0;
    results.replaceChildren();
    if (!matches.length&&!confirmed) message('No companies match these filters.','Clear filters',reset);
    drawPage();
  }
  async function load() {
    results.setAttribute('aria-busy','true');
    results.replaceChildren(element('p','message','Loading the directory…'));
    try {
      const response = await fetch('/contacts.json');
      if (!response.ok) throw new Error('Directory unavailable');
      companies = (await response.json()).map(prepare).filter(Boolean);
      if (!companies.length) throw new Error('Directory empty');
      for (const field of ['role','area','trade']) {
        const values = [...new Set(companies.flatMap(c=>field==='trade'?c.trades:c[field]))].sort(byName);
        const select = $('#'+field);
        select.length = 1;
        for (const value of values) select.add(new Option(value,value));
      }
      for (const control of form.elements) {
        const v = params.get(control.name);
        if (!v) continue;
        if (control.type==='checkbox') control.checked = ['on','1','true'].includes(v);
        else if (control.type==='search') control.value = v.slice(0,140);
        else if (control.options) {
          const match = [...control.options].find(opt=>opt.value.toLowerCase()===v.trim().toLowerCase());
          if (match) control.value = match.value;
        }
      }
      // Find Work and the directory use different trade lists. Keep the requested scope visible.
      const tradeQuery = (params.get('trade')||'').trim();
      if (tradeQuery && !$('#trade').value) {
        fallbackQuery = [tradeQuery,$('#q').value].join(' ').trim().slice(0,140);
        $('#q').value = fallbackQuery;
        $('#directory-hint').textContent = 'This trade has no separate listing. Showing keyword matches. Confirm each company’s scope directly.';
      }
      const dates = new Set(companies.map(c=>c.checked));
      if (dates.size===1 && /^\d{4}-\d{2}-\d{2}$/.test(companies[0].checked)) {
        const day = new Date(companies[0].checked+'T12:00Z');
        $('#review').textContent = 'Sources checked '+day.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
      }
      const picks=['Tile','Flooring','Drywall','Acoustical ceilings','Millwork & finish carpentry','Doors & hardware','Glazing','Waterproofing'];
      $('#trade-picks').replaceChildren();
      for(const trade of picks){
        const count=companies.filter(c=>c.trades.includes(trade)).length;
        if(!count)continue;
        const b=element('button','specialty');b.type='button';b.dataset.trade=trade;
        b.append(element('span','',trade),element('strong','',String(count)),element('small','','Listed companies'));
        b.addEventListener('click',()=>{
          $('#trade').value=$('#trade').value===trade?'':trade;
          refine();
        });
        $('#trade-picks').append(b);
      }
      $('#trade-browse').hidden=false;
      $('#network-tabs').hidden=false;
      if(panel==='opportunities'){
        const key=$('#q').value||params.get('trade')||'';
        form.reset();$('#q').value=key;fallbackQuery='';
      }else if(['trade','role','bids','email','sort','area'].some(k=>params.has(k)))toggleFilters(true);
      form.hidden = false;
      refine();
    } catch {
      companies=[];
      $('#network-tabs').hidden=false;
      $('#q').value=(params.get('q')||'').slice(0,140);
      form.hidden=panel!=='opportunities';
      refine();
    } finally {
      results.setAttribute('aria-busy','false');
    }
  }
  document.querySelectorAll('[data-icon]').forEach(el=>el.append(icon(el.dataset.icon,el.dataset.icon==='Search'?20:16)));
  form.addEventListener('input',event=>{
    if(event.target===$('#q'))fallbackQuery='';
    refine();
  });
  form.addEventListener('submit',event=>{event.preventDefault(); $('#q').blur(); refine()});
  $('#clear').addEventListener('click',reset);
  more.addEventListener('click',()=>drawPage(true));
  function feature(row){
    const box=$('#featured');
    if(!box.hasChildNodes()){
      const about=element('div','co-about');
      const title=element('h2');
      title.append(link('/directory?q=Manson%20Construction','',row.name,row.name));
      about.append(element('span','confirmation','Company confirmed'),title,
        element('p','specialism','Heavy civil marine construction'),
        element('p','co-meta','Potential prime · '+row.area+' office · '+row.territory),
        element('p','bid-state'));
      const contact=element('div','co-estimating');
      const person=element('p','person',row.estimator);
      person.append(element('span','',' · Estimating'));
      const email=link('mailto:'+row.email,'email',row.email,row.name);
      const copy=element('button','copy','Copy email');
      copy.type='button';
      copy.onclick=async()=>{
        try{await navigator.clipboard.writeText(row.email);copy.textContent='Copied'}
        catch{const range=document.createRange();range.selectNodeContents(email);window.getSelection()?.removeAllRanges();window.getSelection()?.addRange(range);copy.textContent='Select and copy'}
        setTimeout(()=>{copy.textContent='Copy email'},3000);
      };
      copy.setAttribute('aria-live','polite');
      const tools=element('div','co-actions');
      tools.append(link(row.url,'vendor','Vendor portal',row.name),copy);
      contact.append(person,email,tools);
      const details=element('details','co-more');
      details.append(element('summary','','How to work with Manson'));
      const steps=element('div','co-steps');
      for(const [head,body] of [
        ['Check the fit','Manson works on piers, wharves, terminals, marinas and bridges. For future work, tell estimating your trade, service area and relevant marine experience.'],
        ['Register your business','Small businesses can start a profile in Manson’s vendor portal. Manson sends requests selectively and doesn’t maintain a general bid list.'],
        ['Before you price','Wait for a project-specific invitation. Verify the scope, latest addenda, eligibility, submission method and subcontractor cutoff with the estimator.']
      ]){
        const step=element('div');
        step.append(element('strong','',head),element('p','',body));steps.append(step);
      }
      const sources=element('div','co-links');
      for(const [key,label] of [['source','Company site'],['workSource','Marine work'],['officeSource','Richmond office'],['vendorProgram','Small business program']]){
        if(row[key])sources.append(link(row[key],'',label,row.name));
      }
      details.append(steps,sources,element('p','co-note','Manson supplied its profile and estimating contact on December 30, 2026. This confirms the listing only. It doesn’t indicate a partnership or promise of work.'));
      box.append(about,contact,details);
    }
    const status=box.querySelector('.bid-state');
    // Only a reviewed invitation attributed to this company can replace
    // this state. Never infer an open bid from an office or plan holder.
    const direct=active().filter(b=>b.buyer===row.name&&b.kind!=='listed'&&b.links.some(([,url])=>{
      const host=new URL(webURL(url)||location.href).hostname;
      return host==='mansonconstruction.com'||host.endsWith('.mansonconstruction.com');
    }));
    if(direct.length)status.replaceChildren(link('/directory?view=opportunities&q=Manson','bid-match','View Manson bid instructions →',row.name));
    else status.textContent=feed?.available?'No verified Manson invitation listed here.':loading?'Checking for invitations…':'Live invitation status unavailable.';
    if(!box.dataset.opened&&/manson|kelly blythe/i.test($('#q').value)){
      box.querySelector('details').open=true;box.dataset.opened='yes';
    }
  }
  function showBids(tokens){
    const section=$('#current-bids');
    const opened=new Set(Array.from(section.querySelectorAll('details[open]'),d=>d.dataset.notice));
    section.replaceChildren();
    if(!feed?.available){
      const note=element('p','message',loading?'Checking project dates…':'Current invitations could not be verified.');
      if(!loading){
        const retry=element('button','','Check again');retry.type='button';retry.onclick=fetchBids;
        note.append(retry);
      }
      section.append(note);
      return;
    }
    const items=bidMatches(active(),tokens.join(' '));
    const info=element('div','bid-intro');
    info.append(element('p','', (feed.access==='full'?'Current notices':feed.access==='trial'?'Trial and public notices':'Free public notices')+' · '+items.length+' shown. Check the prime’s instructions before pricing.'),
      link(workLink,'','Find Work →','Subcontractor deadlines'));
    section.append(info);
    if(!items.length){
      const p=element('p','message',tokens.some(Boolean)?'No current notices match your search.':'No current notices to show.');
      if(tokens.some(Boolean)){
        const clear=element('button','','See all notices');clear.type='button';clear.onclick=reset;p.append(clear);
      }
      section.append(p);
    }
    for(const b of items){
      const entry=element('section','opportunity');
      const scope=element('div');
      const heading=element('h2','',b.title);
      const co=companies.find(c=>c.name===b.buyer);
      const firm=co?link('/directory?q='+encodeURIComponent(co.name),'co-ref',b.buyer,co.name):element('strong','',b.buyer);
      const trades=element('p','services',b.trades.join(' · '));
      const place=element('div','byline');
      place.append(firm,element('span','',b.area));
      scope.append(place,heading,trades);
      const next=element('div','due-date');
      const when=element('time','',stamp.format(Date.parse(b.date))+' PT');when.dateTime=b.date;
      next.append(element('span','',b.kind==='listed'?'Listed bid time · confirm sub cutoff':b.kind==='package'?'Trade package due':b.kind==='notice'?'Trade notice · check submission terms':'Quote to '+b.buyer+' before'),when,
        element('p','',b.timing));
      const actions=element('div','bid-actions');
      const [[,url],...extra]=b.links;
      if(webURL(url))actions.append(link(webURL(url),'vendor','Bid instructions',b.title));
      if(b.email)actions.append(link('mailto:'+b.email,'co-ref','Invitation contact',b.buyer));
      if(co)actions.append(link('/directory?q='+encodeURIComponent(co.name),'co-ref','Company contact →',b.buyer));
      if(b.project!==undefined)actions.append(link('/find-work?project='+encodeURIComponent(b.project),'co-ref','Project file →',b.title));
      const details=element('details','bid-details');
      details.dataset.notice=JSON.stringify([url,b.title,b.date]);
      details.open=opened.has(details.dataset.notice);
      details.append(element('summary','',b.project!==undefined&&!b.scope&&!extra.length?'Eligibility & scope':'Scope & sources'));
      const notes=Object.entries(b.scope||{}).filter(([trade,note])=>b.trades.includes(trade)&&typeof note==='string');
      const relevance=([trade])=>Number(normalize(trade).split(' ').some(t=>tokens.includes(t)));
      notes.sort((a,b)=>relevance(b)-relevance(a));
      for(const [trade,note] of notes){
        const line=element('p');
        line.append(element('strong','',trade+' · '),note);
        details.append(line);
      }
      if(b.description)details.append(element('p','',b.description));
      const refs=element('div','co-links');
      for(const [name,url] of extra)if(webURL(url))refs.append(link(webURL(url),'',name,b.title));
      if(reminder(b)){
        const download=element('button','export-time','Download deadline (.ics)');
        download.type='button';
        download.setAttribute('aria-label','Download deadline for '+b.title+' · '+b.buyer+' (.ics)');
        download.onclick=async()=>{
          download.disabled=true;
          try{
            const {calendar}=await import('./exports.js');
            const now=Date.now(),event=reminder(b,now);
            if(!event||!active().includes(b)){download.textContent='Refresh to check this date';return}
            const file=new Blob([calendar([event],now)],{type:'text/calendar;charset=utf-8'});
            const save=document.createElement('a');
            save.download='Terrivant-'+b.title.replace(/[^a-z0-9]+/gi,'-').slice(0,56)+'.ics';
            save.href=URL.createObjectURL(file);
            document.body.append(save);save.click();save.remove();
            setTimeout(()=>URL.revokeObjectURL(save.href),60000);
            download.disabled=false;
          }catch{download.textContent='Try download again';download.disabled=false}
        };
        refs.append(download);
      }
      details.append(refs);
      entry.append(scope,next,actions);
      if(b.description||refs.childElementCount||notes.length)entry.append(details);
      section.append(entry);
    }
    section.append(element('p','legend','Dates are Pacific. Published invitations don’t indicate a Terrivant partnership. Last source refresh '+stamp.format(Date.parse(feed.at))+' PT.'));
  }
  async function fetchBids(){
    if(loading)return;
    loading=true;
    clearTimeout(expiry);
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),15000);
    try{
      const response=await fetch('/api/network',{cache:'no-store',signal:controller.signal});
      if(!response.ok)throw Error();
      const result=await response.json();
      if(!Array.isArray(result.items)||!result.available||!Number.isFinite(Date.parse(result.at)))throw Error();
      feed=result;
    }catch{feed={available:false,items:[]}}
    finally{loading=false;clearTimeout(timeout)}
    function update(){
      const items=active();
      shortcut();
      $('#bid-total').textContent=feed.available?String(items.length):'';
      if(panel==='opportunities')showBids(normalize($('#q').value).split(' '));
      if(companies.length){
        if(panel!=='opportunities'&&!$('#featured').hidden)feature(companies.find(r=>r.confirmed));
        for(const row of results.querySelectorAll('[data-company]'))updateBidLink(row,companies.find(r=>r.name===row.dataset.company));
      }
      const next=Math.min(...items.map(b=>Math.min(b.expires,Date.parse(b.date))));
      expiry=setTimeout(next-Date.now()<5*60000?update:fetchBids,Math.max(30,Math.min(5*60000,next-Date.now()+2)));
    }
    update();
  }
  function updateBidLink(article,row){
    const detail=article.querySelector('.trade-detail');
    if(!row||!detail)return;
    const previous=detail.querySelector('.bid-match');
    const listings=active().filter(v=>v.buyer===row.name);
    if(!listings.length){previous?.remove();return}
    const label=listings.length===1?'View bid instructions →':'View '+listings.length+' bid notices →';
    if(previous){previous.textContent=label;return}
    detail.prepend(link('/directory?view=opportunities&q='+encodeURIComponent(row.name),'bid-match',label,row.name));
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)fetchBids()});
  window.addEventListener('pageshow',e=>{if(e.persisted)fetchBids()});
  function toggleFilters(open){
    $('#advanced').hidden=!open;
    $('#tune').setAttribute('aria-expanded',String(open));
    $('#tune').textContent=open?'Hide filters':'Filters';
  }
  $('#tune').onclick=()=>toggleFilters($('#advanced').hidden);
  for(const b of document.querySelectorAll('[data-panel]'))b.onclick=()=>{
    const was=panel;
    panel=b.dataset.panel;
    if(was===panel)return;
    form.hidden=!companies.length&&panel!=='opportunities';
    const query=panel==='confirmed'||was==='confirmed'?'':[$('#q').value.trim(),$('#trade').value].filter(Boolean).join(' ').slice(0,140);
    form.reset();fallbackQuery='';$('#q').value=query;
    toggleFilters(false);refine();
  };
  load();
  fetchBids();
})();
