(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const form = $('#filters'), results = $('#companies'), more = $('#more');
  const params = new URLSearchParams(location.search);
  const byName = new Intl.Collator('en', {numeric:true, sensitivity:'base'}).compare;
  const pageSize = 20;
  let companies = [], matches = [], shown = 0, fallbackQuery = '';

  // Only explicitly identified bid and registration pages get a portal label.
  const portals = new Map([
    ['Overaa Construction','Join bid list'],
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
  const normalize = value => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,' ').trim();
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
    if (!row.name || !row.role || !row.source) return null;
    if (!/^\d{3}-\d{3}-\d{4}$/.test(row.phone)) row.phone = '';
    if (!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(row.email)) row.email = '';
    if (!row.phone && !row.email) return null;
    row.portal = row.url && portals.get(row.name);
    const listed = row.notes.match(/^Alameda County lists (.+)\.$/);
    row.trades = [...new Set([...(listed ? listed[1].split(', ').map(title) : []),...(Array.isArray(item.trades)?item.trades.filter(t=>typeof t==='string'&&t.length<90):[])])].sort(byName);
    if (row.name === 'GSE Construction Company') row.trades = ['Fire protection','Plumbing'];
    if (row.name === 'Power Engineering Construction Company') row.trades = ['Heavy civil','Marine construction'];
    if (row.name === 'McGuire and Hester') row.trades = ['Landscaping','Traffic control'];
    row.note = listed ? row.trades.join(' · ') : row.notes;
    row.search = normalize([row.name,row.role,row.area,row.note,...row.trades,row.phone,row.phone.replaceAll('-',''),row.email,row.portal].join(' '));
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
    a.setAttribute('aria-label',label+' · '+company);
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
    company.append(heading,meta);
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
    if (!row.portal || row.url !== row.source) {
      actions.append(link(countyListing ? row.url : row.source,'reference',
        countyListing ? 'County listing' : 'Contact source',row.name));
    }
    const detail = element('div','trade-detail');
    if(row.trades.length)detail.append(element('div','trade-tags',row.trades.join(' · ')));
    if(!row.note || row.note!==row.trades.join(' · '))detail.append(element('p','note',row.note));
    if(row.role==='General contractor'){
      const history=link('/find-work?view=firms&company='+encodeURIComponent(row.name),'reference','Project history',row.name)
      actions.append(history)
    }
    if(row.checked)actions.append(element('small','checked','Checked '+row.checked));
    article.append(company,detail,contact,actions);
    return article;
  }
  function reset() {
    form.reset();
    fallbackQuery='';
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
  function refine() {
    if ($('#trade').value && fallbackQuery && $('#q').value===fallbackQuery) {
      $('#q').value=(params.get('q')||'').slice(0,140);
      fallbackQuery='';
    }
    $('#directory-hint').hidden = !fallbackQuery || $('#q').value!==fallbackQuery;
    const q = normalize($('#q').value).split(' '), role = $('#role').value, trade = $('#trade').value, area = $('#area').value;
    const bids = $('#bids').checked, email = $('#email').checked;
    matches = companies.filter(row => (!role || row.role===role) && (!trade || row.trades.includes(trade)) &&
      (!area || row.area===area) && (!bids || row.portal) && (!email || row.email) && q.every(t=>row.search.includes(t)));
    matches.sort(compare);
    document.querySelectorAll('#trade-picks button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.trade===trade)));
    for (const box of document.querySelectorAll('.select')) box.classList.toggle('active',!!box.querySelector('select').value);
    const state = new URLSearchParams();
    for (const [key,value] of new FormData(form)) if (value && value!=='default') state.set(key,value);
    $('#clear').hidden = !state.size;
    const query = state.toString();
    const url = location.pathname + (query?'?'+query:'');
    if (location.pathname+location.search!==url) {
      try { history.replaceState(null,'',url); } catch { /* Filtering works without browser history. */ }
    }
    $('#count').textContent = matches.length+(matches.length===1?' company':' companies');
    $('.columns').hidden = !matches.length;
    shown = 0;
    results.replaceChildren();
    if (!matches.length) message('No companies match these filters.','Clear filters',reset);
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
      form.hidden = false;
      refine();
    } catch {
      form.hidden = true;
      message('The directory could not load.','Try again',load);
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
  load();
})();
