const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const customIcons={
 lock:'<rect x="5" y="10" width="14" height="11" rx="1.6"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
 expand:'<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
 fit:'<circle cx="12" cy="12" r="7.5"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/><circle cx="12" cy="12" r="2"/>',
 pin:'<path fill="currentColor" stroke="white" stroke-width="1.2" d="M12 23c-2-2.5-9-9.2-9-13a9 9 0 0 1 18 0c0 3.8-7 10.5-9 13Z"/><circle stroke="none" fill="white" cx="12" cy="10" r="3.6"/>'
};
const ic=(k,n=18)=>'<svg width="'+n+'" height="'+n+'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">'+(customIcons[k]||icons[k]||'')+'</svg>';
const button=(id,text,cls='',label='')=>'<button data-do="'+id+'" class="'+cls+'" '+(label?'aria-label="'+esc(label)+'"':'')+'>'+text+'</button>';
const link=(href,title)=>!/^https:\/\//i.test(href||'')?'':'<a href="'+esc(href)+'" rel="noreferrer noopener" target="_blank">'+esc(title)+ic('ExternalLink',16)+'</a>';
let data,mode='all',selectedCity='',saved=[],groups=[],offset={x:0,y:0,z:1},expanded=false;
const dialog=$('dialog'),map=$('#map');
try{const v=JSON.parse(localStorage.getItem('tv-free-saves'));if(Array.isArray(v))saved=v}catch{}
function modal(title,body,k=''){
 if(k!=='geo')clearMap()
 dialog.className=k;
 dialog.innerHTML='<div class="bar"><h2 id="detailTitle">'+esc(title)+'</h2>'+button('close',ic('X',22),'square','Close')+'</div><div class="inside">'+body+'</div>';
 if(!dialog.open)dialog.showModal();else if(!k||k!=='details')dialog.querySelector('.bar button').focus({preventScroll:true});
 dialog.scrollTop=0
}
function plans(city='',localCount=0){
 const n=data.active-data.examples.length;
 modal('Terrivant Professional',(city?'<p class="places">'+esc(city)+'</p>':'')+
 '<h3>'+(localCount?localCount+' locked '+(localCount===1?'project':'projects')+' here':n.toLocaleString('en-US')+' more East Bay projects')+'</h3>'+
 '<p>Preview two project files for free. Professional covers '+data.active+' project records across '+data.regions.length+' communities. Only current, sourced calls appear as open bids.</p>'+
 '<ul>'+['Filter by trade, stage and location','Check bid notices and published contacts','Track follow-ups and save searches'].map(x=>'<li>'+ic('Check',17)+x+'</li>').join('')+'</ul>'+
 '<div class="price">$99 <span>per month</span></div>'+
 '<a class="primary wide" href="/account">Check subscription availability</a>'+
 '<a class="outline wide" href="/app">Open the member explorer</a>'+
 '<p class="muted">Sign in to check access, billing options and your email preferences.</p>','plans')
}
// Only the two public records have matching IDs. Other locations are city totals.
const layers={
 all:['All projects','Current project files across the East Bay.','Map'],
 early:['Early opportunities','Planned, proposed or in review, before a bid notice.','DraftingCompass'],
 awarded:['Awarded','A contract award is recorded.','Check'],
 bids:['Open bids','Current public calls with a future submission date.','CalendarClock'],
 changes:['Recent changes','Project or procurement changes in the last seven days.','Activity'],
 contacts:['Bid contacts','A published phone or email, including past bids.','PhoneCall'],
 construction:['In construction','Construction is the latest reported stage.','Construction'],
 saved:['Saved projects','Your saved preview projects.','Bookmark']
};
let selectedTrade=new URL(location.href).searchParams.get('trade')||'',exactTrade=new URL(location.href).searchParams.get('exact')==='1'
let layer='all',counts=null,lookup=new Map(),loadingLayers=false;
const inLayer=r=>layer==='all'||(layer==='saved'?saved.includes(r.ref):counts?.examples[r.ref]?.includes(layer));
const totalIn=r=>layer==='all'?r.total:layer==='saved'?data.examples.filter(x=>x.city===r.city&&inLayer(x)).length:lookup.get(r.city)?.[layer]||0;
const lockedIn=r=>Math.max(0,totalIn(r)-data.examples.filter(m=>m.city===r.city&&inLayer(m)).length);
function layerMenu(){
 const opts=Object.entries(layers).filter(([key])=>counts||['all','saved'].includes(key)).map(([key,[name,hint,glyph]])=>{
  const n=key==='all'?data.active:key==='saved'?saved.length:counts.cities.reduce((sum,r)=>sum+r[key],0);
  return '<button class="layerChoice" data-do="choose:'+key+'" aria-pressed="'+(key===layer)+'">'+ic(glyph,21)+'<span>'+name+'<small>'+hint+'</small></span><strong>'+n+'</strong>'+ic(key===layer?'Check':'ChevronRight',17)+'</button>'
 }).join('');
 const select=counts?.trades?'<form id="trade-layer"><label for="map-trade">Filter by trade</label><select id="map-trade"><option value="">All trades</option>'+counts.trades.map(t=>'<option '+(selectedTrade===t?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select><label class="exact"><input type="checkbox" id="exact-trade" '+(exactTrade?'checked':'')+'> Published scope only</label><button class="primary" type="submit">Apply</button></form>':''
 modal('Map layers',select+'<p class="muted">Trade counts include possible matches unless you select published scope only.</p>'+opts+
  (counts?'':loadingLayers?'<p role="status">Checking current counts…</p>':'<p class="muted">Current layer counts are unavailable. You can still browse all projects.</p>'+button('retryLayers','Reload layers','outline wide'))+
  '<p class="foot">Pins mark communities. Zoom in to separate nearby areas or choose All areas to browse by name.</p>','layerSheet')
 const form=$('#trade-layer')
 if(form)form.onsubmit=async e=>{
  e.preventDefault()
  if(loadingLayers)return
  selectedTrade=$('#map-trade').value;exactTrade=$('#exact-trade').checked
  e.submitter.disabled=true;e.submitter.textContent='Loading…'
  await loadLayers()
  if(dialog.open&&dialog.classList.contains('layerSheet')&&counts)chooseLayer(selectedTrade?'trade':'all',true)
 }
}
function chooseLayer(key,clear=false){
 if(!Object.hasOwn(layers,key)||(!counts&&!['all','saved'].includes(key)))return;
 const dest=new URL(location.href)
 if(['early','bids','changes','contacts','construction','awarded'].includes(key))dest.searchParams.set('layer',key)
 else dest.searchParams.delete('layer')
 if(key==='trade'){dest.searchParams.set('trade',selectedTrade);dest.searchParams.set('exact',exactTrade?'1':'0')}
 else{dest.searchParams.delete('trade');dest.searchParams.delete('exact')}
 history.replaceState(null,'',dest)
 layer=key;mode=key==='saved'?'saved':'all';
 dialog.close();
 if(clear||!query()){selectedCity='';$('#find').value=''}
 offset={x:0,y:0,z:1};display();
}
async function loadLayers(){
 if(loadingLayers)return;
 loadingLayers=true;
 
 try{
  const response=await fetch('/api/layers'+(selectedTrade?'?'+new URLSearchParams({trade:selectedTrade,exact:exactTrade?'1':'0'}):''),{cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw Error();
  const next=await response.json();
  if(!next?.examples||!Array.isArray(next.cities)||!next.cities.every(r=>typeof r.city==='string'&&
     ['early','bids','changes','contacts','construction'].every(key=>Number.isSafeInteger(r[key])&&r[key]>=0)))throw Error();
  if(selectedTrade&&next.trades?.includes(selectedTrade)){
   layers.trade=[selectedTrade,exactTrade?'Published scope only':'Published and possible matches','HardHat']
   if(new URL(location.href).searchParams.has('trade'))layer='trade'
  }else{selectedTrade='';delete layers.trade}
  counts=next
 const requested=new URL(location.href).searchParams.get('layer')
 if(!selectedTrade&&['bids','early','changes','contacts','construction','awarded'].includes(requested))layer=requested
 lookup=new Map(next.cities.map(r=>[r.city,r]));
 }catch{
  counts=null;lookup.clear();
  if(layer!=='saved')layer='all'
 }
 loadingLayers=false;
 if(dialog.open&&dialog.classList.contains('layerSheet'))layerMenu();
 if(data)display(false)
}
async function memberLocations(container,cities){
 const title=container.querySelector('.area-detail')
 if(!data.full||!title)return
 try{
  const [work,ranking]=await Promise.all([fetch('/api/work',{cache:'no-store'}).then(r=>r.json()),import('/rank.js')])
  if(!title.isConnected)return
  if(!work.full){title.textContent='Sign in again to see your projects.';return}
  const list=work.rows.filter(r=>!r.signal&&cities.includes(r.city)).map(r=>ranking.classify(r))
  const fits={
   trade:r=>r.trades.includes(selectedTrade)||!exactTrade&&r.suggested.includes(selectedTrade),
   early:r=>r.early,bids:r=>r.bids.some(b=>b.status==='open'),awarded:r=>r.status==='award',
   contacts:r=>r.bids.some(b=>b.source&&(b.contact?.email||b.contact?.phone)),
   changes:r=>r.changes.some(h=>ranking.current(h.at,Date.now())),construction:r=>r.stage==='Construction',
   saved:r=>work.workspace.includes(r.id)||work.settings?.saved?.includes(String(r.id))
  }
  const matching=list.filter(fits[layer]||(()=>true)).sort((a,b)=>b.quotes.length-a.quotes.length||Number(b.status==='open')-Number(a.status==='open'))
  title.innerHTML=matching.map(r=>{
   const project=r.contacts.find(c=>!c.historic&&(c.phone||c.email))
   const at=r.quotes[0]||r.events[0]
   const date=at?at.label+' · '+new Date(at.date).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Los_Angeles'})+' PT':''
   return '<details><summary>'+esc(r.name)+'</summary><p>'+esc([ranking.names[r.status],r.address,date].filter(Boolean).join(' · '))+'</p><p>'+esc(r.scope)+'</p>'+
    (project&&!r.bids.some(b=>b.restrictedContact)?'<p>'+esc([project.name,project.role,project.phone,project.email].filter(Boolean).join(' · '))+'</p>':'')+
    '<a href="/find-work?project='+encodeURIComponent(r.id)+'">Full record →</a></details>'
  }).join('')||'No projects currently match this layer.'
 }catch{if(title.isConnected)title.textContent='Open Find Work to view project details.'}
}

let liveMap
function clearMap(){if(liveMap){liveMap.remove();liveMap=null}}
dialog.addEventListener('close',clearMap)
function geography(){
 clearMap()
 const controls='<form id="radius"><input type="search" list="nearby" placeholder="City or ZIP" aria-label="Center city or ZIP" maxlength="50"><datalist id="nearby">'+Object.keys(areaPoints).map(c=>'<option value="'+esc(c)+'"></option>').join('')+'</datalist><select aria-label="Radius"><option value="5">5 mi</option><option value="10" selected>10 mi</option><option value="25">25 mi</option><option value="50">50 mi</option></select><button class="primary">Search</button></form>'
 modal('Explore the East Bay',controls+'<div class="geoTools"><button id="roads" aria-pressed="true">Street</button><button id="photo" aria-pressed="false">Aerial</button><button id="geoLayers">Filters</button></div><p id="geoMsg" role="status"></p><div id="liveMap"></div><small id="geoHelp">Approximate straight-line miles between Census areas. Pins represent communities. Hayward Acres uses its ZIP area.</small><div id="locations"></div><div id="miniProject"></div>','geo')
 const input=$('#radius input')
 if(pointAt(query()))input.value=$('#find').value
 let center,rad,areas=[],circle
 const drawLocations=()=>{
  const count=areas.reduce((n,r)=>n+totalIn(r),0)
  $('#geoMsg').textContent=layers[layer][0]+' · '+count+' projects in '+areas.length+' areas'
  $('#locations').innerHTML=areas.map((r,i)=>'<button type="button" data-region="'+i+'">'+esc(r.city)+(center?' · '+r.miles.toFixed(1)+' mi':'')+'<b>'+totalIn(r)+' →</b></button>').join('')
 }
 let mapView,markers
 const drawMarkers=()=>{
  markers.clearLayers()
  const clusters=[]
  for(const a of areas){
   const xy=mapView.latLngToLayerPoint(a.pos)
   const group=clusters.find(g=>g.point.distanceTo(xy)<39)
   if(group)group.rows.push(a)
   else clusters.push({point:xy,rows:[a]})
  }
  for(const group of clusters){
   const rows=group.rows,many=rows.length>1,sum=rows.reduce((n,r)=>n+totalIn(r),0)
   const name=rows.map(r=>r.city).join(', '),label=name+' · '+sum+' projects'
   const icon=L.divIcon({className:many?'geoPin grouped':'geoPin',html:String(sum),iconSize:[34,34]})
   const marker=L.marker(rows[0].pos,{icon,title:label,alt:label}).addTo(markers)
   marker.on('click',()=>{
    if(many&&mapView.getZoom()<16)mapView.fitBounds(rows.map(r=>r.pos),{maxZoom:mapView.getZoom()+3,padding:[35,35]})
    else showArea(rows)
   })
  }
 }
 const showArea=rows=>{
  $('#miniProject').innerHTML='<button id="backAreas">← All results</button>'+rows.map(r=>{
   const params=new URLSearchParams({view:'all',city:r.city,trade:layer==='trade'?selectedTrade:'',exact:exactTrade?'1':'0'})
   if(['early','bids','awarded','construction','contacts','changes'].includes(layer))params.set('filter',({early:'planning',bids:'open',awarded:'award',construction:'building',contacts:'bidcontacts',changes:'recent'})[layer])
   return '<h3>'+esc(r.city)+' · '+totalIn(r)+'</h3>'+data.examples.filter(e=>e.city===r.city&&inLayer(e)).map(e=>button('show:'+data.examples.indexOf(e),esc(e.name),'mini-open')).join('')+
    (data.full?'<a href="/find-work?'+esc(params.toString())+'">Show matching work →</a>':lockedIn(r)?'<p>'+lockedIn(r)+' member records · <a href="/account">Sign in</a></p>':'')
  }).join('')
  if(data.full){
   $('#miniProject').insertAdjacentHTML('beforeend','<div class="area-detail">Looking up projects…</div>')
   memberLocations($('#miniProject'),rows.map(r=>r.city))
  }
  $('#locations').hidden=true
  $('#backAreas').onclick=()=>{$('#miniProject').innerHTML='';$('#locations').hidden=false}
  $('#backAreas').focus({preventScroll:true})
 }
 $('#locations').onclick=e=>{const b=e.target.closest('button[data-region]');if(b){const r=areas[+b.dataset.region];mapView?.setView(r.pos,13);showArea([r])}}
 const update=()=>{
  const q=input.value.trim()
  center=pointAt(q);rad=Number($('#radius select').value)
  if(q&&!center){$('#geoMsg').textContent='Choose an East Bay city or ZIP from this area.';return}
  $('#miniProject').innerHTML='';$('#locations').hidden=false
  areas=data.regions.filter(r=>totalIn(r)&&areaPoints[r.city]).map(r=>({...r,pos:areaPoints[r.city],miles:center?distanceMiles(center,areaPoints[r.city]):0})).filter(r=>r.miles<=rad).sort((a,b)=>a.miles-b.miles||a.city.localeCompare(b.city))
  drawLocations()
  if(!mapView)return
  if(circle)circle.remove()
  if(center){
   circle=L.circle(center,{radius:rad*1609.344,color:'#178d90',weight:2,fillOpacity:.08}).addTo(mapView)
   mapView.fitBounds(L.latLng(center).toBounds(2*rad*1609.344),{animate:false})
  }else mapView.fitBounds([[37.46,-122.40],[38.09,-121.59]],{padding:[6,6]})
  drawMarkers()
 }
 $('#radius').onsubmit=e=>{e.preventDefault();update()}
 $('#radius select').onchange=update
 $('#geoLayers').onclick=()=>{clearMap();layerMenu()}
 if(!window.L){$('#liveMap').hidden=true;$('#roads').disabled=$('#photo').disabled=true;update();return}
 liveMap=mapView=L.map('liveMap',{minZoom:8,maxZoom:17,scrollWheelZoom:false,attributionControl:true})
 mapView.attributionControl.setPrefix(false)
 markers=L.layerGroup().addTo(mapView)
 mapView.on('zoomend',drawMarkers)
 let base
 const background=aerial=>{
  if(base)base.remove()
  $('#photo').setAttribute('aria-pressed',String(aerial));$('#roads').setAttribute('aria-pressed',String(!aerial))
  const tile=L.tileLayer(aerial?'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}':'https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    referrerPolicy:'strict-origin-when-cross-origin',maxZoom:17,maxNativeZoom:aerial?16:17,
    attribution:aerial?'<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS The National Map</a>':'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'})
  let loaded=0
  tile.on('tileload',()=>{if(base===tile){loaded++;if($('#liveMap'))$('#liveMap').classList.remove('offline')}})
  tile.on('tileerror',()=>{if(!loaded&&base===tile&&$('#liveMap'))$('#liveMap').classList.add('offline')})
  base=tile;tile.addTo(mapView)
 }
 $('#photo').onclick=()=>background(true);$('#roads').onclick=()=>background(false)
 update();background(false)
 requestAnimationFrame(()=>{if(liveMap)liveMap.invalidateSize()})
}

function cities(only=null){
 const sorted=data.regions.filter(r=>totalIn(r)&&(!only||only.includes(r.city))).sort((a,b)=>a.city.localeCompare(b.city));
 const n=sorted.reduce((v,r)=>v+lockedIn(r),0);
 modal(only?'Projects in this area':'Browse by area',
 '<p class="muted">'+layers[layer][0]+' · '+sorted.length+' '+(sorted.length===1?'community':'communities')+' · '+n+(data.full?' more ':' locked ')+(n===1?'project':'projects')+'</p>'+
 (only?'':'<label class="filterTown">'+ic('Search',18)+'<input type="search" aria-label="Find a community" placeholder="Find a community" id="town"></label>')+
 '<div class="townList">'+sorted.map(r=>button('town:'+data.regions.indexOf(r),'<strong>'+esc(r.city)+'</strong>'+
 '<span>'+(totalIn(r)>lockedIn(r)?(totalIn(r)-lockedIn(r))+(data.full?' featured':' free'):'')+(lockedIn(r)?(data.full?'':ic('lock',15))+lockedIn(r):'')+'</span>','town')).join('')+'</div>'+
 '<p '+(sorted.length?'hidden':'')+' id="noTown">No matching community.</p>'+
 (only?button('areas','See all communities','outline wide'):'')+
 button('layers','Change map layer','outline wide')+(data.full?button('app','Open explorer','primary wide'):button('plans','View Professional · $99/month','primary wide')),'townSheet');
 if(!only)$('#town').oninput=e=>{
  const q=e.target.value.toLowerCase().trim();
  let hits=0;
  dialog.querySelectorAll('.town').forEach((el,i)=>{
   el.hidden=!sorted[i].city.toLowerCase().includes(q);
   if(!el.hidden)hits++
  });
  $('#noTown').hidden=!!hits
 }
}
// These two interpretations describe work in the source scope. They do not
// imply a separate invitation, a subcontractor deadline or a named prime.
function fitFor(r){
 if(r.city==='Berkeley'&&r.ref==='27-11815-C')return {
  tags:['Concrete','Paving','Drainage'],
  step:'Request the current planholder list and ask bidding primes who is pricing the ramps, gutter work and warning surfaces. Confirm their quote cutoff.'
 };
 if(r.city==='Orinda'&&r.ref==='0672-6U6265')return {
  tags:['Dewatering','Pipe work','Striping'],
  step:'Review the latest addenda and pipe ramming requirements. Ask the prime about separate pricing for dewatering, concrete and striping.'
 };
 return {tags:[],step:''}
}
const tags=r=>'<span class="trades">'+fitFor(r).tags.map(t=>'<span>'+esc(t)+'</span>').join('')+'</span>';
function sheet(j,keep=false){
 const r=data.examples[j],b=r.bids[0],state=bidState(b),old=dialog.scrollTop;
 const contact=b?.contact,fit=fitFor(r);
 modal(r.name,areaImage(r,true)+'<div class="line">'+ic('MapPin')+esc(r.address)+(r.address.includes(r.city)?'':', '+esc(r.city))+'</div><p>'+esc(r.scope)+'</p>'+
 (r.flag?'<p class="warn">'+esc(r.flag)+'</p>':'')+
 '<section class="evidence"><h3>'+esc(bidLabels[state])+'</h3>'+
 (b?'<div class="meta">'+esc(b.agency)+(b.ref?' &nbsp; / &nbsp; '+esc(b.ref):'')+'</div>'+bidSchedule(b).map(([t,d])=>'<div class="date"><span>'+t+'</span><b>'+bidDate(d)+'</b></div>').join('')+
  '<div class="links">'+link(b.source,'Official notice')+(b.detail&&b.detail!==b.source&&b.detail!==r.source?link(b.detail,'Supporting document'):'')+(b.addenda?link(b.addenda,'Bid documents'):'')+'</div>'+
 (state==='open'?button('calendar:'+j,ic('CalendarPlus')+'Save bid dates','outline'):'')+
 '<p>'+esc(b.note)+'</p><p class="muted">Checked '+bidDay(b.checked)+'. Review the latest addenda before pricing.</p>':'<p>No verified bid notice is on file.</p>')+'</section>'+
 (fit.step?'<section class="fit"><h3>Subcontractor scope</h3>'+tags(r)+
 '<p>'+esc(state==='open'?fit.step:'Confirm the current procurement status with the issuing agency before preparing a quote.')+'</p>'+
 '<p class="muted">These trade matches come from the scope. No separate subcontractor invitation or quote deadline has been confirmed.</p><a href="/directory">Browse the contractor directory</a></section>':'')+
 (contact?bidPerson(contact,esc):'')+
 '<h3>Project record</h3><p>'+esc([r.publisher,r.date||'Undated',r.ref].filter(Boolean).join(' · '))+'</p>'+(b?.source===r.source?'':link(r.source,'Original source'))+
 '<p class="muted">Pins mark communities. The image illustrates the surrounding area.</p>'+button('save:'+j,ic(saved.includes(r.ref)?'BookmarkCheck':'Bookmark')+(saved.includes(r.ref)?(data.owner?'Saved to account':'Saved on this device'):'Save project'),'primary wide'),'details');
 if(keep)dialog.scrollTop=old
}
const zipFit=(city,q)=>!!(areaPoints[city]&&pointAt(q)&&distanceMiles(areaPoints[city],pointAt(q))<=10);
const matchRow=(r,q)=>/^\d{5}$/.test(q)?zipFit(r.city,q):[r.city,r.name,r.address,r.ref,r.type,r.publisher,r.scope,...fitFor(r).tags].join(' ').toLowerCase().includes(q);
const showRow=(r,q)=>inLayer(r)&&(selectedCity?r.city===selectedCity:matchRow(r,q));
const query=()=>$('#find').value.trim().toLowerCase();
const areasVisible=q=>mode==='all'?data.regions.filter(r=>totalIn(r)&&(selectedCity?r.city===selectedCity:(/^\d{5}$/.test(q)?zipFit(r.city,q):r.city.toLowerCase().includes(q)))):[];
function display(scroll=true){
 const state=new URL(location.href)
 if(selectedCity)state.searchParams.set('city',selectedCity)
 else state.searchParams.delete('city')
 if(state.href!==location.href)history.replaceState(null,'',state)
 for(const el of document.querySelectorAll('#fast-layers button')){
  const key=el.dataset.do.split(':')[1]
  el.disabled=key!=='all'&&!counts
  el.setAttribute('aria-pressed',String(key===layer))
 }
 const q=query(),onlySaved=mode==='saved';
 const ex=data.examples.map((r,i)=>({...r,i})).filter(r=>showRow(r,q));
 const areas=areasVisible(q),n=areas.reduce((s,r)=>s+lockedIn(r),0);
 const town=areas.length===1?areas[0]:null;
 $('#geoButton').textContent=/^\d{5}$/.test(q)?'Within 10 mi · adjust':'Street & aerial';
 $('.title h1').textContent=onlySaved?'Saved projects':q?town?town.city:'Search results':layer==='all'?'East Bay projects':layers[layer][0];
 $('#mapLayers').innerHTML=ic('Layers',18)+(layer==='all'?'Layers':esc(layers[layer][0])+' · '+(ex.length+n))+ic('ChevronDown',15);
 $('#mapLayers').classList.toggle('active',layer!=='all');
 $('#mapLayers').setAttribute('aria-label','Map layers, '+layers[layer][0]+', '+(ex.length+n)+' projects');
 $('.legendOpen').hidden=!ex.length;$('.legendLock').hidden=!n;$('.legend').hidden=!n&&!ex.length;
 $('.map').classList.toggle('filtered',layer!=='all');
 $('#count').innerHTML=onlySaved?ex.length+' saved':data.full?(ex.length+n)+' projects':ex.length+' free'+(n?'<span class="divide"></span>'+ic('lock',15)+n+' locked':'');
 $('#listtools').innerHTML=q||layer!=='all'?button('reset','Show all','textBtn'):button('about','How we verify','textBtn');
 $('.areas').innerHTML='All areas'+ic('ChevronDown',16);
 const tradeLink=$('.trade-entry')
 const currentCity=selectedCity||(town?.city||'')
 tradeLink.href='/find-work?'+new URLSearchParams({view:'all',...(layer==='trade'?{trade:selectedTrade,exact:exactTrade?'1':'0'}:{}),...{city:currentCity},...({bids:{filter:'open'},early:{filter:'planning'},changes:{filter:'recent'}}[layer]||{})})
 tradeLink.querySelector('span').textContent=currentCity?'Find work in '+currentCity:layer==='all'?'Browse by trade':'See matching work'
 $('#results').innerHTML=ex.map(r=>{
  const b=r.bids[0],state=bidState(b),on=saved.includes(r.ref);
  const name=r.ref==='27-11815-C'?'Measure FF curb ramp repairs':r.name;
  return '<article data-site="'+r.i+'">'+button('show:'+r.i,areaImage(r,r.i===0)+
  '<span class="caption"><span class="placeName">'+esc(r.city)+'</span><span class="slash">/</span>'+esc(r.type)+'</span>'+
  '<strong>'+esc(name)+'</strong><span class="when '+state+'">'+ic(state==='open'?'Calendar':'FileText',17)+esc(state==='open'?'Bids due '+bidDate(b.due):bidLabels[state])+'</span>'+
  tags(r)+'<span class="agency">'+esc(r.publisher)+(b?'<span>Checked '+bidDay(b.checked)+'</span>':'')+'</span>','record')+
  button('save:'+r.i,ic(on?'BookmarkCheck':'Bookmark',20),'save'+(on?' marked':''),on?'Remove saved '+r.name:'Save '+r.name)+'</article>'
 }).join('')+(ex.length?'':'<p class="empty">'+(onlySaved&&!q?'Use the bookmark on a project to save it here.':n?'These projects are available in the member explorer.':layer!=='all'?'No matches in this layer. Choose another layer or clear the search.':'No matching city or free file. Try a city, trade or bid number.')+'</p>')+
 (!onlySaved&&n?data.full?button('app',ic('Map',22)+'<span><strong>'+(layer==='trade'?'See matching work':'Open this view in Explorer')+'</strong><small>View member project files</small></span>','locked'):button('plans',ic('lock',22)+'<span><strong>'+n+(data.full?' more ':' locked ')+(n===1?'project':'projects')+'</strong><small>Explore Professional access</small></span>','locked'):'')+
 '<div class="quickLinks"><a href="/find-work">'+ic('HardHat',18)+'Find Work</a><a href="/signals">'+ic('Activity',18)+'Bid watch</a><a href="/directory">'+ic('Building2',18)+'Directory</a><a href="/account">'+ic('Bell',18)+'Email alerts</a></div>'+
 '<p class="foot">Locations are grouped by community. Check the original notice for changes before bidding.</p>';
 $('#results').setAttribute('aria-busy','false');
 if(scroll)$('.list').scrollTop=0;
 draw()
}
function bounds(){
 const W=map.clientWidth,H=map.clientHeight,small=W<610;
 const overview=Math.min((W-(small?83:121))/1560,(H-(small?78:122))/1250);
 const fit=Math.max(.1,W/2280,H/2050,overview);
 const scale=fit*offset.z;
 const portrait=W/fit<1440;
 let mx=portrait?Math.min(1110,530+W/fit*.32):1110,my=980;
 const q=query();
 if(data&&(q||layer!=='all')){
  const picks=data.examples.filter(r=>showRow(r,q)).map(r=>r.city);
  const points=areasVisible(q).concat(data.regions.filter(r=>picks.includes(r.city))).map(r=>r.point).filter(Array.isArray);
  if(points.length){
   const mid=i=>(Math.max(...points.map(p=>p[i]))+Math.min(...points.map(p=>p[i])))/2;
   mx=mid(0);my=mid(1)
  }
 }
 const x=Math.min(0,Math.max(W-2280*scale,W/2-mx*scale-(small?11:0)))+offset.x;
 const y=Math.min(0,Math.max(H-2050*scale,H/2-my*scale-(small?9:0)))+offset.y;
 return {W,H,small,scale,x,y,fit}
}
function draw(){
 if(!data)return;
 const {W,H,small,scale,x,y}=bounds(),q=query();
 paintAtlas($('#surface'),x,y,scale);
 const locate=([a,b])=>({x:x+a*scale,y:y+b*scale});
 const markers=data.examples.map((j,i)=>({...locate(data.regions.find(r=>r.city===j.city).point),i,city:j.city,item:j})).filter(r=>showRow(r.item,q)&&r.x>0&&r.y>0&&r.x<W&&r.y<H);
 if(markers.length===2&&Math.abs(markers[0].x-markers[1].x)<45&&Math.abs(markers[0].y-markers[1].y)<43){
  const mid=(markers[0].x+markers[1].x)/2;
  markers[0].x=mid-23;markers[1].x=mid+23
 }
 const left=areasVisible(q).filter(r=>Array.isArray(r.point)).map(r=>({...r,...locate(r.point),n:lockedIn(r)})).filter(r=>r.n).sort((a,b)=>b.n-a.n);
 groups=[];
 const occupied=markers.map(m=>[m.x,m.y]);
 // On wider maps leave room directly below the two free markers for labels.
 for(const [i,m] of markers.entries())occupied.push([m.x,m.y+(small&&i===1?-21:19)]);
 const candidates=[[0,0],[0,-44],[0,44],[59,0],[-59,0],[-54,-40],[54,40],[54,-40],[-54,40]];
 const bottom=H-(small?65:80),layerW=$('#mapLayers').offsetWidth+(small?11:20),layerH=small?56:68;
 for(const r of left){
  if((offset.z>1||expanded||W/H<.76||W/H>2.12)&&(r.x<-30||r.x>W+30||r.y<-22||r.y>H+22))continue;
  let nearest,distance=Infinity;
  for(const candidate of groups){
   const d=(candidate.x-r.x)**2+(candidate.y-r.y)**2;
   if(d<distance){nearest=candidate;distance=d}
  }
  const near=nearest&&Math.abs(nearest.x-r.x)<(small?76:92)&&Math.abs(nearest.y-r.y)<(small?48:61);
  const free=(x,y)=>!occupied.some(([u,v])=>Math.abs(u-x)<(small?59:63)&&Math.abs(v-y)<(small?37:41));
  const place=candidates.map(([dx,dy])=>[r.x+dx,r.y+dy]).find(([a,b])=>a>28&&a<W-28&&b>22&&b<H-23&&!(b<layerH+20&&a<layerW+30)&&!(b>bottom&&a<(small?249:303))&&!(b<222&&a>W-(small?80:99))&&free(a,b));
  if(near||!place&&nearest){
   nearest.n+=r.n;nearest.cities.push(r.city);continue
  }
  const [x,y]=place||[Math.max(29,Math.min(W-29,r.x)),Math.max(23,Math.min(H-23,r.y))];
  groups.push({...r,x,y,cities:[r.city]});occupied.push([x,y])
 }
 const pos=(a,b)=>'style="left:'+Math.round(a)+'px;top:'+Math.round(b)+'px"';
 let html=markers.map(m=>'<button class="freepin" data-do="show:'+m.i+'" aria-label="'+esc(m.city)+' free project" '+pos(m.x,m.y)+'>'+ic('pin',38)+'</button>').join('');
 for(const [i,g] of groups.entries()){
  const label=g.cities.join(', ')+' · '+g.n+(data.full?' projects':' locked');
  html+='<button class="lockpin" data-do="group:'+i+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" '+pos(g.x,g.y)+'>'+(data.full?'':ic('lock',14))+g.n+'</button>'
 }
 const boxes=[...markers,...groups].map(({x:a,y:b})=>[a-27,b-18,a+27,b+18]);
 for(const g of [...markers,...groups.filter(x=>!markers.some(m=>m.city===x.city))]){
  const label=g.city+(g.cities?.length>1?' +'+(g.cities.length-1):'');
  const w=label.length*3.82+5;
  const sides=g.item?[[0,20],[0,-40],[-6,20],[6,20],[-6,-40],[6,-40]]:[[0,20],[0,-40]];
  for(const [dx,d] of sides){
   const a=g.x+dx,b=g.y+d;
   if(a<w||a+w>=W||b<3||b+18>=H||b<layerH&&a-w<layerW||b>bottom-11&&a<290||b<207&&a+w>W-70||boxes.some(r=>a-w<r[2]&&a+w>r[0]&&b<r[3]&&b+18>r[1]))continue;
   boxes.push([a-w,b,a+w,b+18]);html+='<span class="place" '+pos(a,b)+'>'+esc(label)+'</span>';break
  }
 }
 $('#pins').innerHTML=html
}
let drag=null,queued=false;
// Coalesce trackpad wheel and touch movement into one layout per frame.
function scheduleDraw(){
 if(queued)return;
 queued=true;
 requestAnimationFrame(()=>{queued=false;draw()})
}
const pointers=new Map();
const gesture=()=>{
 const [a,b]=pointers.values();
 return !a?null:!b?a:{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}
};
const constrain=()=>{
 const {W,H,scale,x,y}=bounds(),cx=Math.max(0,(W-2280*scale)/2),cy=Math.max(0,(H-2050*scale)/2);
 offset.x+=Math.min(cx,Math.max(W-2280*scale-cx,x))-x;
 offset.y+=Math.min(cy,Math.max(H-2050*scale-cy,y))-y
};
function zoom(f,x=map.clientWidth/2,y=map.clientHeight/2){
 const before=bounds();
 offset.z=Math.max(1,Math.min(2.5/before.fit,offset.z*f));
 const after=bounds();
 offset.x+=x-after.x-(x-before.x)*after.scale/before.scale;
 offset.y+=y-after.y-(y-before.y)*after.scale/before.scale;
 if(offset.z===1&&before.scale>before.fit)offset.x=offset.y=0;
 constrain();scheduleDraw()
}
map.addEventListener('pointerdown',e=>{
 if(e.button!==0||e.target.closest('button'))return;
 map.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});drag=gesture()
});
map.addEventListener('pointermove',e=>{
 if(!drag||!pointers.has(e.pointerId))return;
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 const n=gesture(),rect=map.getBoundingClientRect();
 if(drag.d&&n.d)zoom(n.d/drag.d,drag.x-rect.left,drag.y-rect.top);
 offset.x+=n.x-drag.x;offset.y+=n.y-drag.y;constrain();drag=n;scheduleDraw()
});
for(const name of ['lostpointercapture','pointerup','pointercancel'])map.addEventListener(name,e=>{pointers.delete(e.pointerId);drag=gesture()});
map.addEventListener('wheel',e=>{
 if(!expanded&&matchMedia('(max-width:799px)').matches&&!e.ctrlKey)return;
 e.preventDefault();
 const rect=map.getBoundingClientRect();
 zoom(Math.exp(-Math.min(135,Math.max(-135,e.deltaY))*.0025),e.clientX-rect.left,e.clientY-rect.top)
},{passive:false});
const reset=()=>{offset={x:0,y:0,z:1};draw()};
function enlarge(){
 expanded=!expanded;
 document.body.classList.toggle('expandMap',expanded);
 $('header').inert=expanded;
 $('.list').inert=expanded;
 $('.mapView').innerHTML=button('enlarge',ic(expanded?'X':'expand',19),'square',expanded?'Close expanded map':'Expand map');
 $('.mapView button').focus({preventScroll:true});reset()
}
function light(i,active){
 const el=$('#pins [data-do="show:'+i+'"]'),article=$('article[data-site="'+i+'"]');
 el?.classList.toggle('lit',active);article?.classList.toggle('lit',active)
}
for(const event of ['pointerover','pointerout','focusin','focusout'])document.addEventListener(event,e=>{
 const t=e.target.closest('article,.freepin');
 if(t&&!t.contains(e.relatedTarget))light(t.dataset.site??t.dataset.do.split(':')[1],event==='pointerover'||event==='focusin')
});
document.addEventListener('keydown',e=>{
 if(!data||dialog.open)return;
 if(e.key==='Escape'&&expanded){enlarge();return}
 if(!map.contains(e.target)||e.metaKey||e.altKey||e.ctrlKey)return;
 const pan={ArrowLeft:[95,0],ArrowRight:[-95,0],ArrowUp:[0,95],ArrowDown:[0,-95]}[e.key];
 if(pan){
  e.preventDefault();offset.x+=pan[0];offset.y+=pan[1];constrain();
  $('.mapView button').focus({preventScroll:true});scheduleDraw()
 }
 if(e.key==='+'||e.key==='='||e.key==='-'){e.preventDefault();zoom(e.key==='-'?1/1.36:1.36)}
});
document.addEventListener('click',async e=>{
 const target=e.target.closest('[data-do]');if(!target||!data)return;
 const [a,k]=target.dataset.do.split(':'),i=Number(k);
 if(a==='plans'){const areas=areasVisible(query());const one=areas.length===1&&query()?areas[0]:null;one?plans(one.city,lockedIn(one)):plans()}
 if(a==='layers')layerMenu();
 if(a==='geography')geography();
 if(a==='choose')chooseLayer(k);
 if(a==='retryLayers'){target.disabled=true;target.textContent='Loading…';loadLayers()}
 if(a==='app'){
  if(layer==='trade')return location.assign('/find-work?'+new URLSearchParams({view:'all',trade:selectedTrade,exact:exactTrade?'1':'0',city:selectedCity||''}))
  const params=new URLSearchParams({layer:layer==='saved'?'all':layer});
  const areas=areasVisible(query());
  if(areas.length===1)params.set('city',areas[0].city);
  location.assign('/app?'+params)
 }
 if(a==='areas')cities();
 if(a==='town'){
  const area=data.regions[i];if(!area)return;
  if(data.full&&areaPoints[area.city]){
   geography()
   $('#radius input').value=area.city;$('#radius').requestSubmit()
   Array.from($('#locations').children).find(b=>b.textContent.startsWith(area.city+' ·'))?.click()
   return
  }
  dialog.close();selectedCity=area.city;$('#find').value=area.city;
  if(expanded)enlarge();
  offset={x:0,y:0,z:2};display();
  window.scrollTo(0,0);$('.areas').focus({preventScroll:true})
 }
 if(a==='show')sheet(i);
 if(a==='save'){
  const r=data.examples[i],adding=!saved.includes(r.ref)
  const refs=adding?[...saved,r.ref]:saved.filter(x=>x!==r.ref)
  const key='terrivant.finder.v2'
  target.disabled=true
  try{
   const prefs=data.owner?data.settings||{}:JSON.parse(localStorage.getItem(key)||'{}')
   const ids=new Set(prefs.saved||[])
   if(Number.isSafeInteger(r.id)&&r.id>=0){
    if(adding)ids.add(String(r.id));else ids.delete(String(r.id))
   }
   const settings={trade:'',city:'',sector:'',mode:'all',exact:false,configured:false,following:[],reviewedAt:0,...prefs,saved:[...ids]}
   if(data.owner){
    const body=data.full?{id:r.id,adding,owner:data.owner}:{settings,version:data.version,owner:data.owner}
    const response=await fetch(data.full?'/api/shortlist':'/api/finder',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    if(!response.ok)throw Error()
    const update=await response.json()
    if(!data.full){data.version=update.version;data.settings=settings}
   }else{
    localStorage.setItem('tv-free-saves',JSON.stringify(refs))
    localStorage.setItem(key,JSON.stringify(settings))
   }
   saved=refs
  }catch{
   target.disabled=false
   modal('Unable to save','<p>Refresh and try again. If you’re signed out, check that browser storage is available.</p>')
   return
  }
  display(false);
  if(dialog.open){
   sheet(i,true);
   dialog.querySelector('[data-do="save:'+i+'"]').focus({preventScroll:true})
  }else ($('.save[data-do="save:'+i+'"]')||$('#mapLayers')).focus({preventScroll:true})
 }
 if(a==='calendar'){
  if(bidState(data.examples[i].bids[0])!=='open'){sheet(i,true);return}
  const url=URL.createObjectURL(new Blob([bidIcs(data.examples[i].bids[0])],{type:'text/calendar'})),el=document.createElement('a');el.href=url;el.download='Terrivant-dates.ics';el.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
 }
 if(a==='group'&&groups[i])cities(groups[i].cities);
 if(a==='about')modal('How we verify projects','<h3>Planning and bidding</h3><p>We match projects to public records using the address, project name and contract number. Planning approval alone does not establish an open bid.</p><h3>Deadlines</h3><p>Open calls need a sourced future deadline and a check within the last seven days. Mandatory visits and prequalification may restrict who can submit. Always check the latest addenda.</p><h3>Location and imagery</h3><p>Map markers represent communities. Lock counts combine nearby areas as you zoom out. Images are generated illustrations of the neighborhood or landscape, not survey photos.</p>');
 if(a==='close')dialog.close();
 if(a==='saved'||a==='reset'){
  if(expanded)enlarge();chooseLayer(a==='saved'&&mode!=='saved'?'saved':'all',true);window.scrollTo(0,0)
 }
 if(a==='fit')reset();
 if(a==='zoom')zoom(i===1?1.36:1/1.36);
 if(a==='enlarge')enlarge()
});
$('#find').oninput=()=>{selectedCity='';if(data){offset={x:0,y:0,z:1};display()}};
$('#find').onkeydown=e=>{if(e.key==='Enter')/^\d{5}$/.test(query())?geography():$('#find').blur()};
dialog.addEventListener('click',e=>{
 if(e.target!==dialog)return;
 const r=dialog.getBoundingClientRect();
 if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)dialog.close()
});
new ResizeObserver(()=>{if(data){constrain();draw()}}).observe(map);
new ResizeObserver(()=>{$('#find').placeholder=$('#find').clientWidth<240?'City or ZIP':'Search cities, ZIP or free projects'}).observe($('#find'));
async function init(){
 try{
  const res=await fetch('/api/preview',{cache:'no-store'});if(!res.ok)throw Error();
  const first=!data;
  const next=await res.json();
  if(!Array.isArray(next.examples)||!Array.isArray(next.regions)||!Number.isSafeInteger(next.active)||
     !next.regions.every(r=>typeof r.city==='string'&&Number.isSafeInteger(r.total))||
     !next.examples.every(r=>next.regions.some(m=>m.city===r.city&&Array.isArray(m.point))))throw Error();
  data=next;
  if(data.owner)saved=data.saved||[]
  else try{saved=JSON.parse(localStorage.getItem('tv-free-saves')||'[]');if(!Array.isArray(saved))saved=[]}catch{saved=[]}
  saved=saved.filter(ref=>data.examples.some(r=>r.ref===ref));
  if(first){
   const city=new URL(location.href).searchParams.get('city')
   if(city&&data.regions.some(r=>r.city===city)){$('#find').value=city;selectedCity=city}
   $('.controls').innerHTML=button('zoom:1',ic('Plus',21),'square','Zoom in')+button('zoom:0',ic('Minus',21),'square','Zoom out')+button('fit',ic('fit',20),'square','Fit map');
   $('.mapView').innerHTML=button('enlarge',ic('expand',19),'square','Expand map');
   $('#searchbox').insertAdjacentHTML('afterbegin',ic('Search',19));
   $('.legendOpen').insertAdjacentHTML('afterbegin',ic('pin',18));
   $('.legendLock').insertAdjacentHTML('afterbegin',ic('lock',15))
  }
  if(data.full){$('.legendLock').textContent='Projects by area';$('.legendOpen').textContent='Featured'}
  display(first);loadLayers()
 }catch{if(!data){
  $('#results').setAttribute('aria-busy','false');
  $('#results').innerHTML='<p>Records could not load. <a href="/map">Try again</a></p>'
 }}
}
init();
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
setInterval(()=>{if(!document.hidden&&!dialog.open&&!$('#find').matches(':focus'))init()},300000);
