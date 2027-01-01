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
const finderKey='terrivant.finder.v2'
let saving=false,saveRevision=0
function devicePreferences(){
 const prefs=JSON.parse(localStorage.getItem(finderKey)||'{}')
 return prefs&&typeof prefs==='object'&&!Array.isArray(prefs)?prefs:{}
}
function restoreSaves(){
 // References can be missing or shared. Use the same project IDs as Find Work.
 if(data.owner)return [...new Set([...(data.savedIds||[]),...(data.settings?.saved||[])].map(String))]
 const ids=new Set()
 try{
  const prefs=devicePreferences()
  if(Array.isArray(prefs.saved))for(const id of prefs.saved)ids.add(String(id))
  const old=JSON.parse(localStorage.getItem('tv-free-saves')||'[]')
  if(Array.isArray(old)&&old.length&&data.examples.length){
   for(const r of data.examples)if(r.ref&&old.includes(r.ref))ids.add(String(r.id))
   localStorage.setItem(finderKey,JSON.stringify({...prefs,saved:[...ids]}))
   localStorage.removeItem('tv-free-saves')
  }
 }catch{}
 return [...ids]
}
const isSaved=r=>saved.includes(String(r.id))
function saveControls(){
 for(const button of document.querySelectorAll('[data-do^="save:"]')){
  const project=data.examples[Number(button.dataset.do.split(':')[1])]
  if(!project)continue
  button.disabled=saving
  button.setAttribute('aria-pressed',String(isSaved(project)))
 }
}
async function saveRequest(path,body){
 const response=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(!response.ok)throw response
 return response.json()
}
// The first map can render before its separate layer counts arrive. Keep
// the requested trade on links during that window, including a quick tap.
function linkTrade(){
 return layer==='trade'||(loadingLayers&&!counts)?selectedTrade:''
}
function accountLink(city='',anchor=''){
 return '/account?'+new URLSearchParams({trade:linkTrade(),city})+anchor
}
function mapNotice(text=''){
 $('#mapNotice').textContent=text
 $('#mapNotice').hidden=!text
}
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
 '<p>'+(data.trial?'Your trial includes '+data.examples.length+' selected projects. ':data.examples.length===1?'One project file is free. ':data.examples.length+' project files are free. ')+'Professional covers '+data.active+' project records across '+data.regions.length+' communities. Only current, sourced calls appear as open bids.</p>'+
 '<ul>'+['Filter by trade, stage and location','Check bid notices and published contacts','Track follow-ups and save searches'].map(x=>'<li>'+ic('Check',17)+x+'</li>').join('')+'</ul>'+
 '<div class="price">$99 <span>per month</span></div>'+
 '<a class="primary wide" href="'+esc(accountLink(city,'#professional'))+'">Check subscription availability</a>'+
 '<a class="outline wide" href="'+esc(workUrl(city))+'">Browse available projects</a>'+
 '<p class="muted">Sign in to check access, billing options and your email preferences.</p>','plans')
}
// The API only includes individual project files available to this account.
const layers={
 all:['All projects','Current project files across the East Bay.','Map'],
 early:['Early opportunities','Planned, proposed or in review, before a bid notice.','DraftingCompass'],
 awarded:['Awarded','A contract award is recorded.','Check'],
 bids:['Open bids','Current public calls with a future submission date.','CalendarClock'],
 changes:['Recent changes','Project or procurement changes in the last seven days.','Activity'],
 contacts:['Bid contacts','A published phone or email, including past bids.','PhoneCall'],
 construction:['In construction','Construction is the latest reported stage.','Construction'],
 saved:['Saved projects','Projects saved in My Bids.','Bookmark']
};
let selectedTrade=new URL(location.href).searchParams.get('trade')||'',exactTrade=new URL(location.href).searchParams.get('exact')==='1'
let layer='all',counts=null,lookup=new Map(),loadingLayers=false;
const layersFor=r=>data.full?counts?.byId?.[r.id]:data.trial&&counts?.trialById?counts.trialById[r.id]:counts?.examples?.[r.ref]
const inLayer=r=>layer==='all'||(layer==='saved'?isSaved(r):layersFor(r)?.includes(layer));
const filesIn=r=>(r.files||[]).filter(inLayer)
function fileMatches(area,q){
 if(!q||selectedCity||!area.files||/^\d{5}$/.test(q))return []
 return filesIn(area).filter(r=>[r.name,r.address,r.type].join(' ').toLowerCase().includes(q))
}
const totalIn=r=>layer==='all'?r.total:layer==='saved'?(data.full&&r.files?filesIn(r).length:data.examples.filter(x=>x.city===r.city&&inLayer(x)).length):lookup.get(r.city)?.[layer]||0;
const lockedIn=r=>Math.max(0,totalIn(r)-data.examples.filter(m=>m.city===r.city&&inLayer(m)).length);
function layerMenu(){
 const opts=Object.entries(layers).filter(([key])=>counts||['all','saved'].includes(key)).map(([key,[name,hint,glyph]])=>{
  const n=key==='all'?data.active:key==='saved'?(data.full?data.regions.reduce((sum,r)=>sum+(r.files||[]).filter(isSaved).length,0):data.examples.filter(isSaved).length):counts.cities.reduce((sum,r)=>sum+(r[key]||0),0);
  return '<button class="layerChoice" data-do="choose:'+key+'" aria-pressed="'+(key===layer)+'">'+ic(glyph,21)+'<span>'+esc(name)+'<small>'+esc(hint)+'</small></span><strong>'+n+'</strong>'+ic(key===layer?'Check':'ChevronRight',17)+'</button>'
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
  const apply=e.submitter||form.querySelector('button[type=submit]')
  apply.disabled=true;apply.textContent='Loading…'
  await loadLayers()
  if(dialog.open&&dialog.classList.contains('layerSheet')&&counts)chooseLayer(selectedTrade?'trade':'all')
 }
}
function chooseLayer(key,clear=false){
 if(!Object.hasOwn(layers,key)||(!counts&&!['all','saved'].includes(key)))return;
 const dest=new URL(location.href)
 if(['early','bids','changes','contacts','construction','awarded','saved'].includes(key))dest.searchParams.set('layer',key)
 else dest.searchParams.delete('layer')
 if(key==='trade'){dest.searchParams.set('trade',selectedTrade);dest.searchParams.set('exact',exactTrade?'1':'0')}
 else{dest.searchParams.delete('trade');dest.searchParams.delete('exact');selectedTrade='';exactTrade=false;delete layers.trade}
 mapNotice()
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
  if(next.regional)next.trades=[...new Set([...(next.trades||[]),...Object.keys(next.regional)])].sort()
  const unknown=selectedTrade&&!next.trades?.includes(selectedTrade)
  mapNotice(unknown?'That trade is unavailable. Choose a different trade in Layers.':'')
  if(selectedTrade&&!unknown){
   layers.trade=[selectedTrade,exactTrade?'Published scope only':'Published and possible matches','HardHat']
   if(new URL(location.href).searchParams.has('trade'))layer='trade'
  }else{
   selectedTrade='';exactTrade=false;delete layers.trade
   if(layer==='trade')layer='all'
   if(unknown){
    const dest=new URL(location.href)
    dest.searchParams.delete('trade');dest.searchParams.delete('exact')
    history.replaceState(null,'',dest)
   }
  }
  counts=next
 const requested=new URL(location.href).searchParams.get('layer')
 if(!selectedTrade&&['bids','early','changes','contacts','construction','awarded','saved'].includes(requested))layer=requested
 mode=layer==='saved'?'saved':'all'
 lookup=new Map(next.cities.map(r=>[r.city,r]));
 }catch{
  counts=null;lookup.clear();
  if(layer!=='saved'){
   layer='all'
   mapNotice('Layer counts could not load. Showing all projects. Open Layers to retry.')
  }
 }
 loadingLayers=false;
 if(dialog.open&&dialog.classList.contains('layerSheet'))layerMenu();
 if(data)display(false)
}
function projectLink(id,city){
 return '/find-work?'+new URLSearchParams({view:'all',from:'map',city,trade:linkTrade(),exact:exactTrade?'1':'0',project:id})
}
function townFiles(area,list=filesIn(area)){
 return list.map(r=>'<a class="town-file" href="'+esc(projectLink(r.id,area.city))+'"><span><strong>'+esc(r.name)+'</strong><small>'+esc([r.stage,r.type,r.address,r.site?(r.site.kind===2?'Parcel estimate':'Address match'):'Town only'].filter(Boolean).join(' · '))+'</small></span>'+ic('ChevronRight',18)+'</a>').join('')
}
function stageSummary(area){
 if(!area||layer!=='all'||!area.stages||!lockedIn(area))return ''
 const rows=Object.entries(area.stages).sort((a,b)=>b[1]-a[1])
 return '<section class="market"><h2>'+esc(area.city)+' by stage</h2>'+rows.map(([stage,n])=>'<div><span>'+esc(stage)+'</span><strong>'+n+'</strong></div>').join('')+'</section>'
}
function workUrl(city){
 const filter=({early:'planning',bids:'open',awarded:'award',construction:'building',contacts:'bidcontacts',changes:'recent'})[layer]
 return '/find-work?'+new URLSearchParams({view:layer==='saved'?'saved':'all',from:'map',city,trade:linkTrade(),exact:exactTrade?'1':'0',...(filter?{filter}:{})})
}
function focusTown(area){
 if(!area)return
 if(dialog.open)dialog.close()
 if(expanded)enlarge()
 selectedCity=area.city
 $('#find').value=selectedCity
 offset={x:0,y:0,z:2}
 display()
 window.scrollTo({top:0,behavior:'instant'})
 $('.title h1').focus({preventScroll:true})
}
let liveMap
function clearMap(){if(liveMap){liveMap.remove();liveMap=null}}
dialog.addEventListener('close',clearMap)
function geography(){
 clearMap()
 const controls='<form id="radius"><input type="search" list="nearby" placeholder="City or ZIP" aria-label="Center city or ZIP" maxlength="50"><datalist id="nearby">'+Object.keys(areaPoints).map(c=>'<option value="'+esc(c)+'"></option>').join('')+'</datalist><select id="distance" aria-label="Radius"><option value="5">5 mi</option><option value="10" selected>10 mi</option><option value="25">25 mi</option><option value="50">50 mi</option></select><button class="primary">Search</button><select id="measure" aria-label="Distance type"><option value="air">Straight-line miles</option><option value="drive">Driving miles between towns</option></select></form>'
 modal('Explore the East Bay',controls+'<div class="geoTools"><button id="roads" aria-pressed="true">Street</button><button id="photo" aria-pressed="false">Aerial</button><button id="geoFit" aria-label="Fit geographic search">Fit</button><button id="geoLayers">Filters</button><button id="sitePins" aria-pressed="false">Project pins</button></div><div class="territory"><button id="startDraw">Draw area</button><button id="undoArea" hidden>Undo</button><button id="clearArea" hidden>Clear area</button><select id="savedAreas" aria-label="Saved searches"></select><button id="deleteArea" disabled>Delete</button></div><div id="geoHint" role="status"></div><p id="geoMsg" role="status"></p><div id="liveMap" aria-label="East Bay streets and aerial imagery"></div><div id="geoTiles" role="status"></div><small id="geoHelp">Approximate straight-line miles between Census areas. Pins represent communities. Hayward Acres uses its ZIP area.</small><div class="territory"><input id="areaName" aria-label="Name geographic search" maxlength="44" placeholder="Name this search"><button id="saveArea">Save on device</button></div><div id="locations"></div><div id="miniProject"></div>','geo')
 const input=$('#radius input')
 if(pointAt(query()))input.value=$('#find').value
 let center,rad,areas=[],circle,territory,sites=false,modeDrive=false
 const baseRows=()=>data.regions.filter(r=>totalIn(r)&&areaPoints[r.city])
 const pins=()=>baseRows().flatMap(r=>(data.full?filesIn(r):data.examples.filter(f=>f.city===r.city&&inLayer(f))).filter(f=>f.site).map(f=>({city:r.city,pos:f.site.pos,file:f})))
 const countOf=r=>r.file?1:totalIn(r)
 const pinText=r=>r.file.site.kind===2?'Parcel estimate':'Address match'
 const heading=r=>r.file?r.file.name:r.city
 const nameOf=r=>r.file?'<span>'+esc(r.file.name)+'<small>'+esc(r.city)+' · '+pinText(r)+'</small></span>':esc(r.city)
 const attribution='<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>'
 const sources=['https://www.arcgis.com/home/item.html?id=4610acbf49364583986d45ee4106cc3f','https://gis.cityofconcord.org/gsrv1/rest/services/BaseMap/MapServer/22','https://gis.cccounty.us/arcgis/rest/services/CCMAP/Assessment_Parcels_ArcPro/MapServer/0']
 const drawLocations=()=>{
  const count=areas.reduce((n,r)=>n+countOf(r),0)
  $('#geoMsg').textContent=layers[layer][0]+' · '+count+(sites?' mapped':'')+(count===1?' project':' projects')+
   (sites?'':' in '+areas.length+(areas.length===1?' area':' areas'))
  $('#geoHelp').innerHTML=(sites?'Teal pins match an address. Ochre pins estimate a position within the parcel. Unmatched and locked files stay off this layer. ':'Numbers represent communities. ')+(modeDrive?'OSRM road distances between community centers, December 2026. '+attribution:'Straight-line miles from the city or ZIP center.')
  $('#locations').innerHTML=areas.map((r,i)=>'<button type="button" data-region="'+i+'">'+nameOf(r)+(center?' · '+r.miles.toFixed(1)+' mi':'')+'<b>'+(sites?'':totalIn(r))+' →</b></button>').join('')||'<p>No '+(sites?'mapped sites in your accessible files. Switch off Project pins to see community totals.':'locations in this search.')+'</p>'
 }
 let mapView,markers,markerFrame=0
 const point=r=>r.pos
 const queueMarkers=()=>{
  if(!markerFrame)markerFrame=requestAnimationFrame(()=>{
   markerFrame=0
   if(mapView===liveMap)drawMarkers()
  })
 }
 const drawMarkers=()=>{
  const markerFocused=mapView.getContainer().contains(document.activeElement)&&document.activeElement?.matches('.leaflet-marker-icon')
  markers.clearLayers()
  if(markerFocused)mapView.getContainer().focus({preventScroll:true})
  if(territory?.drawing())return
  const clusters=cameraTools.clusters(mapView,areas,point,46)
  const caption=cameraTools.captions(mapView,clusters,[[0,0,53,98],[0,mapView.getSize().y-38,81,mapView.getSize().y]])
  for(const group of clusters){
   const rows=group.rows,many=rows.length>1,sum=rows.reduce((n,r)=>n+countOf(r),0)
   const cities=[...new Set(rows.map(r=>r.city))]
   const name=sites&&!many?heading(rows[0])+' · '+pinText(rows[0]):cities.join(', ')
   const label=name+' · '+sum+(sum===1?' project':' projects')+(many?' · Explore group':'')
   const text=cities[0]+(cities.length>1?' +'+(cities.length-1):'')
   const room=!sites&&caption(group,text)
   const markup=(sites&&!many?ic('pin',31):String(sum))+(room?'<b class="'+room+'">'+esc(text)+'</b>':'')
   const icon=L.divIcon({className:many?'geoPin grouped':sites?'site-pin '+(rows[0].file.site.kind===2?'approx':'exact'):'geoPin',html:markup,iconSize:[36,36]})
   const marker=L.marker(group.pos,{icon,title:label,alt:label}).addTo(markers)
   marker.getElement().setAttribute('aria-label',label)
   marker.on('click',()=>{
    if(!cameraTools.split(mapView,rows,point))showArea(rows)
   })
  }
 }
 const showArea=rows=>{
  const trigger=document.activeElement
  $('#miniProject').innerHTML='<button id="backAreas">← All results</button>'+rows.map(r=>{
   if(r.file)return '<h3>'+esc(r.city)+' · '+pinText(r)+'</h3>'+townFiles(r,[r.file])+link(sources[r.file.site.kind],'Location source')
   const first='<h3>'+esc(r.city)+' · '+totalIn(r)+'</h3>'
   if(data.full)return first+townFiles(r)+'<a href="'+esc(workUrl(r.city))+'">Show matching work →</a>'
   return first+data.examples.filter(e=>e.city===r.city&&inLayer(e)).map(e=>button('show:'+data.examples.indexOf(e),esc(e.name),'mini-open')).join('')+
     stageSummary(r)+(lockedIn(r)?'<p>'+lockedIn(r)+' locked · <a href="'+esc(accountLink(r.city,'#professional'))+'">View Professional</a></p>':'')
  }).join('')
  $('#locations').hidden=true
  $('#backAreas').onclick=()=>{
   $('#miniProject').innerHTML='';$('#locations').hidden=false
   if(trigger?.isConnected&&dialog.contains(trigger))trigger.focus()
   else input.focus()
  }
  $('#backAreas').focus({preventScroll:true});$('#miniProject').scrollIntoView({block:'nearest'})
 }
 $('#locations').onclick=e=>{const b=e.target.closest('button[data-region]');if(b){const r=areas[+b.dataset.region];mapView?.setView(r.pos,Math.max(mapView.getZoom(),sites?16:13),{animate:false});showArea([r])}}
 const invalidArea=message=>{
  areas=[]
  markers?.clearLayers()
  circle?.remove();circle=undefined
  $('#locations').replaceChildren();$('#miniProject').replaceChildren()
  $('#geoMsg').textContent=message
  input.setAttribute('aria-invalid','true')
  input.setAttribute('aria-describedby','geoMsg')
  input.focus()
 }
 const update=(refit=true)=>{
  const q=input.value.trim()
  modeDrive=$('#measure').value==='drive'
  if(modeDrive&&q&&!Number.isFinite(driveDistance(q,q)))return invalidArea('Enter a community name for driving miles. ZIP searches use straight-line miles.')
  center=pointAt(q);rad=Number($('#distance').value)
  if(q&&!center)return invalidArea('Choose an East Bay city or ZIP from this area.')
  input.removeAttribute('aria-invalid')
  input.removeAttribute('aria-describedby')
  $('#miniProject').innerHTML='';$('#locations').hidden=false
  const targets=sites?pins():baseRows().map(r=>({...r,pos:areaPoints[r.city]}))
  areas=targets.filter(r=>territory.includes(r.pos)).map(r=>({...r,miles:!center?0:modeDrive?driveDistance(q,r.city):distanceMiles(center,r.pos)})).filter(r=>r.miles<=rad).sort((a,b)=>a.miles-b.miles||a.city.localeCompare(b.city))
  drawLocations()
  if(!mapView)return
  if(circle&&refit){circle.remove();circle=undefined}
  if(!refit){queueMarkers();return}
  if(center&&modeDrive){
   mapView.fitBounds([center,...areas.map(r=>r.pos)],{padding:[29,29],maxZoom:13,animate:false})
  }else if(center){
   circle=L.circle(center,{radius:rad*1609.344,color:'#178d90',weight:2,fillOpacity:.08}).addTo(mapView)
   mapView.fitBounds(L.latLng(center).toBounds(2*rad*1609.344),{animate:false})
  }else mapView.fitBounds(areas.length?areas.map(point):[[37.46,-122.40],[38.09,-121.59]],{padding:[40,45],maxZoom:sites?16:13,animate:false})
  queueMarkers()
 }
 $('#radius').onsubmit=e=>{e.preventDefault();update()}
 $('#distance').onchange=()=>update()
 $('#measure').onchange=()=>update()
 $('#sitePins').onclick=()=>{
  sites=!sites;$('#sitePins').setAttribute('aria-pressed',String(sites))
  update(false)
 }
 $('#geoLayers').onclick=()=>{clearMap();layerMenu()}
 if(!window.L){territory=mapTerritory(null,update);$('#liveMap').hidden=true;$('#geoFit').disabled=$('#roads').disabled=$('#photo').disabled=true;update();return}
 liveMap=mapView=L.map('liveMap',cameraTools.options(8))
 mapView.attributionControl.setPrefix(false)
 L.control.scale({imperial:true,metric:false,maxWidth:76}).addTo(mapView)
 markers=L.layerGroup().addTo(mapView)
 territory=mapTerritory(mapView,update)
 mapView.on('moveend resize',queueMarkers)
 const resize=new ResizeObserver(()=>{if(mapView===liveMap)mapView.invalidateSize({animate:false})})
 resize.observe($('#liveMap'))
 mapView.once('unload',()=>{resize.disconnect();cancelAnimationFrame(markerFrame)})
 let base
 const background=aerial=>{
  if(base)base.remove()
  $('#geoTiles').textContent='Loading '+(aerial?'aerial imagery':'street map')+'…'
  $('#photo').setAttribute('aria-pressed',String(aerial));$('#roads').setAttribute('aria-pressed',String(!aerial))
  const tile=L.tileLayer(aerial?'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}':'https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    referrerPolicy:'strict-origin-when-cross-origin',maxZoom:20,maxNativeZoom:aerial?16:19,
    attribution:aerial?'<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS The National Map</a>':'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'})
  cameraTools.watchTiles(mapView,tile,state=>{
   if(base!==tile||mapView!==liveMap)return
   const note=$('#geoTiles')
   note.textContent=state==='offline'?'Basemap unavailable. Pins and the area list still work. ':state==='partial'?'Some images did not load. ':''
   if(state!=='ok'){
    const retry=document.createElement('button')
    retry.textContent='Retry'
    retry.onclick=()=>background(aerial)
    note.append(retry)
   }
  })
  base=tile;tile.addTo(mapView)
 }
 $('#photo').onclick=()=>background(true);$('#roads').onclick=()=>background(false)
 $('#geoFit').onclick=()=>update()
 update()
 const picked=areas.find(r=>r.city===selectedCity)
 if(picked)mapView.setView(picked.pos,13,{animate:false})
 else if(!center&&offset.z>1.4){
  // The local SVG is an overview. Hand off to the nearest community center
  // only, never turn a regional anchor into a street address or site point.
  const frame=bounds()
  const x=(frame.W/2-frame.x)/frame.scale,y=(frame.H/2-frame.y)/frame.scale
  const distance=r=>r.point?Math.hypot(x-r.point[0],y-r.point[1]):Infinity
  const nearby=areas.slice().sort((a,b)=>distance(a)-distance(b))[0]
  if(nearby&&distance(nearby)<Math.min(280,frame.W/frame.scale*.62))mapView.setView(nearby.pos,12,{animate:false})
 }
 background(false)
 requestAnimationFrame(()=>{if(mapView===liveMap)mapView.invalidateSize()})
}

function cities(only=null){
 const sorted=data.regions.filter(r=>totalIn(r)&&(!only||only.includes(r.city))).sort((a,b)=>a.city.localeCompare(b.city));
 const n=sorted.reduce((v,r)=>v+totalIn(r),0);
 modal(only?'Projects in this area':'Browse by area',
 '<p class="muted">'+layers[layer][0]+' · '+sorted.length+' '+(sorted.length===1?'community':'communities')+' · '+n+' '+(n===1?'project':'projects')+'</p>'+
 (only?'':'<label class="filterTown">'+ic('Search',18)+'<input type="search" aria-label="Find a community" placeholder="Find a community" id="town"></label>')+
 '<div class="townList">'+sorted.map(r=>button('town:'+data.regions.indexOf(r),'<strong>'+esc(r.city)+'</strong>'+
 '<span>'+(data.full?totalIn(r)+' '+(totalIn(r)===1?'project':'projects'):(totalIn(r)>lockedIn(r)?(totalIn(r)-lockedIn(r))+(data.trial?' trial':' free'):'')+(lockedIn(r)?ic('lock',15)+lockedIn(r):''))+ic('ChevronRight',16)+'</span>','town')).join('')+'</div>'+
 '<p '+(sorted.length?'hidden':'')+' id="noTown">No matching community.</p>'+
 (only?button('areas','See all communities','outline wide'):'')+
 button('layers','Change map layer','outline wide')+(data.full?button('app','Open explorer','primary wide'):button('plans','View Professional · $99/month','primary wide')),'townSheet');
 if(!only)$('#town').onkeydown=e=>{
  if(e.key!=='Enter')return
  const choices=[...dialog.querySelectorAll('.town:not([hidden])')]
  const exact=choices.find(b=>b.querySelector('strong').textContent.toLowerCase()===e.target.value.trim().toLowerCase())
  if(exact||choices.length===1){e.preventDefault();(exact||choices[0]).click()}
 }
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
 modal(r.name,areaImage(r,true)+'<div class="line">'+ic('MapPin')+esc(r.address||r.city)+(!r.address||r.address.includes(r.city)?'':', '+esc(r.city))+'</div><p>'+esc(r.scope)+'</p>'+
 (r.flag?'<p class="warn">'+esc(r.flag)+'</p>':'')+
 '<section data-estimate-id="'+r.id+'" data-trade="'+esc(linkTrade())+'"></section>'+
 '<section class="evidence"><h3>'+esc(bidLabels[state])+'</h3>'+
 (b?'<div class="meta">'+esc(b.agency)+(b.ref?' &nbsp; / &nbsp; '+esc(b.ref):'')+'</div>'+
  '<div class="links">'+link(b.source,'Official notice')+(b.detail&&b.detail!==b.source&&b.detail!==r.source?link(b.detail,'Supporting document'):'')+(b.addenda?link(b.addenda,'Bid documents'):'')+'</div>'+
 (state==='open'?button('calendar:'+j,ic('CalendarPlus')+'Save bid dates','outline'):'')+
 '<p class="muted">Record reviewed '+bidDay(b.checked)+'. Check the latest bid documents before pricing.</p>':'<p>No verified bid notice is on file.</p>')+'</section>'+
 (fit.step?'<section class="fit"><h3>Subcontractor scope</h3>'+tags(r)+
 '<p>'+esc(state==='open'?fit.step:'Confirm the current procurement status with the issuing agency before preparing a quote.')+'</p>'+
 '<p class="muted">Compare the listed scope with the latest invitation and trade cutoff above.</p><a href="/directory">Browse the contractor directory</a></section>':'')+
 (contact?bidPerson(contact,esc):'')+
 '<h3>Project record</h3><p>'+esc([r.publisher,r.date||'Undated',r.ref].filter(Boolean).join(' · '))+'</p>'+(b?.source===r.source?'':link(r.source,'Original source'))+
 '<p class="muted">Pins mark communities. Check the source for the exact site.</p><a class="primary wide" href="'+esc(projectLink(r.id,r.city))+'">Open project details →</a>'+button('save:'+j,ic(isSaved(r)?'BookmarkCheck':'Bookmark')+(isSaved(r)?(data.owner?'Saved to account':'Saved on this device'):'Save project'),'primary wide'),'details');
 saveControls()
 if(keep)dialog.scrollTop=old
}
const zipFit=(city,q)=>!!(areaPoints[city]&&pointAt(q)&&distanceMiles(areaPoints[city],pointAt(q))<=10);
const matchRow=(r,q)=>/^\d{5}$/.test(q)?zipFit(r.city,q):[r.city,r.name,r.address,r.ref,r.type,r.publisher,r.scope,...fitFor(r).tags].join(' ').toLowerCase().includes(q);
const showRow=(r,q)=>inLayer(r)&&(selectedCity?r.city===selectedCity:matchRow(r,q));
const query=()=>$('#find').value.trim().toLowerCase();
const areasVisible=q=>data.regions.filter(r=>totalIn(r)&&(selectedCity?r.city===selectedCity:(/^\d{5}$/.test(q)?zipFit(r.city,q):r.city.toLowerCase().includes(q))));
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
 const town=selectedCity?data.regions.find(r=>r.city===selectedCity):areas.length===1?areas[0]:null;
 const townView=!!town&&!!q
 const indexed=data.full&&townView&&town.files
 const search=data.full&&q&&!areas.length&&!selectedCity?data.regions.map(r=>({area:r,list:fileMatches(r,q)})).filter(m=>m.list.length):[]
 const listing=indexed?townFiles(town):search.length?search.map(m=>townFiles(m.area,m.list)).join(''):data.full&&onlySaved?areas.map(r=>townFiles(r)).join(''):''
 const visible=search.length?search.reduce((sum,m)=>sum+m.list.length,0):ex.length+n
 $('.list').classList.toggle('local',townView)
 $('#geoButton').textContent=/^\d{5}$/.test(q)?'Within 10 mi · adjust':'Street & aerial';
 $('.title h1').textContent=townView?town.city:onlySaved?'Saved projects':q?'Search results':layer==='all'?'East Bay projects':layers[layer][0];
 $('#mapLayers').innerHTML=ic('Layers',18)+(layer==='all'?'Layers':esc(layers[layer][0])+' · '+visible)+ic('ChevronDown',15);
 $('#mapLayers').classList.toggle('active',layer!=='all');
 $('#mapLayers').setAttribute('aria-label','Map layers, '+layers[layer][0]+', '+visible+(visible===1?' project':' projects'));
 $('.legendOpen').hidden=!ex.length||data.full;$('.legendLock').hidden=!n&&!(data.full&&ex.length);$('.legend').hidden=!n&&!ex.length;
 $('.map').classList.toggle('filtered',layer!=='all');
 $('#count').innerHTML=onlySaved?visible+' saved':data.full?visible+' '+(visible===1?'project':'projects'):
  (ex.length?ex.length+(data.trial?' in trial':' free'):'')+(n?(ex.length?'<span class="divide"></span>':'')+ic('lock',15)+n+' locked':'')||'No matches';
 $('#listtools').innerHTML=q||layer!=='all'?button('reset','Show all','textBtn'):button('about','How we verify','textBtn');
 $('.areas').innerHTML='All areas'+ic('ChevronDown',16);
 const tradeLink=$('.trade-entry')
 const currentCity=selectedCity||(town?.city||'')
 tradeLink.href=workUrl(currentCity)
 tradeLink.hidden=!!(townView&&!ex.length&&!data.full)||!!search.length
 tradeLink.querySelector('span').textContent=currentCity?'Find work in '+currentCity:layer==='all'?'Browse by trade':'See matching work'
 $('#results').innerHTML=listing+(indexed||listing?'':ex.map(r=>{
  const b=r.bids[0],state=bidState(b),on=isSaved(r);
  const name=r.ref==='27-11815-C'?'Measure FF curb ramp repairs':r.name;
  return '<article class="'+(townView||data.trial?'compact':'')+'" data-site="'+r.i+'">'+button('show:'+r.i,(townView||data.trial?'':areaImage(r,r.i===0))+
  '<span class="caption"><span class="placeName">'+esc(r.city)+'</span><span class="slash">/</span>'+esc(r.type)+'</span>'+
  '<strong>'+esc(name)+'</strong><span class="when '+state+'">'+ic(state==='open'?'Calendar':'FileText',17)+esc(state==='open'?'Bids due '+bidDate(b.due):bidLabels[state])+'</span>'+
  tags(r)+'<span class="agency">'+esc(r.publisher)+(b?'<span>Checked '+bidDay(b.checked)+'</span>':'')+'</span>','record')+
  button('save:'+r.i,ic(on?'BookmarkCheck':'Bookmark',20),'save'+(on?' marked':''),on?'Remove saved '+r.name:'Save '+r.name)+'</article>'
 }).join(''))+
 (townView&&!data.full?stageSummary(town):'')+
 (ex.length||listing||n?'':'<p class="empty">'+(onlySaved&&!q?'Use the bookmark on a project to save it here.':layer!=='all'?'No matches in this layer. Choose another layer or clear the search.':'No matching records. Try a city, ZIP or project name.')+'</p>')+
 (!onlySaved&&n&&!listing?data.full?'<a class="locked" href="'+esc(tradeLink.href)+'">'+ic('Map',22)+'<span><strong>See matching work</strong><small>Open project files</small></span></a>':button('plans',ic('lock',22)+'<span><strong>'+n+' locked '+(n===1?'project':'projects')+(townView?' in '+esc(town.city):'')+'</strong><small>Explore Professional access</small></span>','locked'):'')+
 '<div class="quickLinks"><a href="'+esc(workUrl(currentCity))+'">'+ic('HardHat',18)+'Find Work</a><a href="/signals">'+ic('Activity',18)+'Bid watch</a><a href="/directory">'+ic('Building2',18)+'Directory</a><a href="'+esc(accountLink(currentCity))+'">'+ic('Bell',18)+'Email alerts</a></div>'+
 '<p class="foot">Locations are grouped by community. Check the original notice for changes before bidding.</p>';
 $('#results').setAttribute('aria-busy','false');
 saveControls()
 if(scroll)$('.list').scrollTop=0;
 gestures.stop()
 prepareMap(q,ex,areas,search)
 draw()
}
// Derive the pin set once per filter or data change. Never search member
// project files during a drag, wheel or pinch frame.
const cameraTools=window.TerrivantMap
const pinNodes=new Map()
let projection,previousFrame,queued=false
function prepareMap(q,examples,areas,search){
 const shared=data.trial&&areas.length===1&&examples.filter(r=>r.city===areas[0].city).length>2
 const grouped=data.full||shared||(data.trial&&!selectedCity&&(!q||areas.length>1))
 const lookup=new Map(data.regions.map((r,i)=>[r.city,{...r,index:i}]))
 const markers=grouped?[]:examples.map(item=>({...lookup.get(item.city),i:item.i,item}))
 const rows=search.length?search.map(m=>({...m.area,n:m.list.length})):
  areas.map(r=>({...r,n:grouped?totalIn(r):lockedIn(r)}))
 const pins=rows.filter(r=>r.n&&Array.isArray(r.point)).sort((a,b)=>b.n-a.n)
 const active=new Set(examples.map(r=>r.city))
 const points=[...markers,...pins].map(r=>r.point)
 const mid=i=>(Math.max(...points.map(p=>p[i]))+Math.min(...points.map(p=>p[i])))/2
 const center=(q||layer!=='all')&&points.length?[mid(0),mid(1)]:[1110,980]
 projection={active,grouped,lookup,markers,pins,center}
}
function bounds(){
 const W=map.clientWidth,H=map.clientHeight,small=W<610
 const overview=Math.min((W-(small?83:121))/1560,(H-(small?78:122))/1250)
 // Fit all community centers, even in tall phone and short landscape views.
 const fit=Math.max(.075,Math.min(Math.max(W/2280,H/2050,overview),(W-64)/1540,(H-63)/1253))
 const scale=fit*offset.z
 const [mx,my]=projection?.center||[1110,980]
 const axis=(extent,span,center)=>span<extent?(extent-span)/2:Math.min(0,Math.max(extent-span,extent/2-center*scale))
 const x=axis(W,2280*scale,mx)+offset.x,y=axis(H,2050*scale,my)+offset.y
 return {W,H,small,scale,x,y,fit}
}
function pinButton(key,cls,action,label,html,x,y){
 let pin=pinNodes.get(key)
 if(!pin){
  const el=document.createElement('button')
  el.type='button'
  $('#pins').append(el);pin={el}
  pinNodes.set(key,pin)
 }
 const el=pin.el
 pin.used=true
 if(pin.cls!==cls){el.className=cls;pin.cls=cls}
 if(el.dataset.do!==action)el.dataset.do=action
 if(pin.label!==label){el.title=label;el.setAttribute('aria-label',label);pin.label=label}
 if(pin.html!==html){el.innerHTML=html;pin.html=html}
 el.style.transform='translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0) translate(-50%,'+(cls==='place'?'0':'-50%')+')'
}
function draw(){
 if(!data||!projection)return
 const frame=bounds(),{W,H,small,scale,x,y,fit}=frame
 if(!W||!H)return
 previousFrame=frame
 const {markers:free,pins,active,grouped,lookup}=projection
 const obstacles=['#mapLayers','.mapView','.controls','.legend','#geoButton'].map(s=>$(s)).filter(el=>el.offsetWidth)
  .map(el=>[el.offsetLeft-5,el.offsetTop-5,el.offsetLeft+el.offsetWidth+5,el.offsetTop+el.offsetHeight+5])
 const clear=(a,b,w,h)=>a>=w&&a<W-w&&b>=h&&b<H-h&&!obstacles.some(([l,t,r,u])=>a+w>l&&a-w<r&&b+h>t&&b-h<u)
 cameraTools.atlas($('#surface'),x,y,scale)
 const locate=r=>({...r,x:x+r.point[0]*scale,y:y+r.point[1]*scale})
 const onMap=r=>r.x>-24&&r.y>-20&&r.x<W+24&&r.y<H+20
 const markers=free.map(locate).filter(onMap)
 if(markers.length===2&&Math.abs(markers[0].x-markers[1].x)<46&&Math.abs(markers[0].y-markers[1].y)<43){
  const mid=(markers[0].x+markers[1].x)/2
  markers[0].x=mid-24;markers[1].x=mid+24
 }
 groups=[]
 const occupied=[]
 const room=(a,b)=>clear(a,b,29,21)&&!occupied.some(([u,v])=>Math.abs(u-a)<(small?60:66)&&Math.abs(v-b)<43)
 const candidates=[[0,0],[0,-47],[0,47],[62,0],[-62,0],[-55,-45],[55,45],[55,-45],[-55,45]]
 for(const m of markers){
  const choice=candidates.find(([dx,dy])=>clear(m.x+dx,m.y+dy,21,21)&&!occupied.some(([u,v])=>Math.abs(u-m.x-dx)<44&&Math.abs(v-m.y-dy)<42))
  if(choice){m.x+=choice[0];m.y+=choice[1]}
  occupied.push([m.x,m.y])
 }
 // Group by true anchors. Any small visual offsets needed to keep a badge
 // out from under a control must not pull unrelated towns into a cluster.
 for(const r of pins.map(locate).filter(onMap)){
  let nearest,distance=Infinity
  for(const c of groups){
   const d=(c.u-r.x)**2+(c.v-r.y)**2
   if(d<distance){nearest=c;distance=d}
  }
  const near=nearest&&Math.abs(nearest.u-r.x)<(small?77:89)&&Math.abs(nearest.v-r.y)<(small?54:62)
  const choice=!near&&candidates.find(([dx,dy])=>room(r.x+dx,r.y+dy))
  if(near||!choice&&distance<115**2){
   nearest.n+=r.n;nearest.cities.push(r.city);continue
  }
  const [dx,dy]=choice||[0,0]
  const a=Math.max(30,Math.min(W-30,r.x+dx)),b=Math.max(22,Math.min(H-22,r.y+dy))
  if(!choice&&!room(a,b)){
   if(nearest&&distance<149**2){nearest.n+=r.n;nearest.cities.push(r.city)}
   continue
  }
  groups.push({...r,x:a,y:b,u:r.x,v:r.y,cities:[r.city]});occupied.push([a,b])
 }
 for(const pin of pinNodes.values())pin.used=false
 for(const m of markers)pinButton('file:'+m.item.id,'freepin','show:'+m.i,
  m.city+(data.trial?' trial':' free')+' project · '+m.item.name,ic('pin',38),m.x,m.y)
 for(const [i,g] of groups.entries()){
  const available=grouped&&!data.full&&g.cities.some(city=>active.has(city))
  const label=g.cities.join(', ')+' · '+g.n+(data.full||available?(g.n===1?' project':' projects'):' locked')+
   (g.cities.length>1?(scale<maxScale?' · Zoom in':' · Browse areas'):'')
  pinButton('area:'+g.city,'lockpin'+(available?' available':''),'group:'+i,label,
   (data.full||available?'':ic('lock',14))+g.n,g.x,g.y)
 }
 const boxes=occupied.map(([a,b])=>[a-29,b-19,a+29,b+19])
 const named=new Set()
 for(const g of [...markers,...groups]){
  if(named.has(g.city))continue
  const label=g.city+(g.cities?.length>1?' +'+(g.cities.length-1):'')
  const w=label.length*3.9+6
  const sides=g.item?[[0,22],[0,-42],[-9,22],[9,22],[-9,-42],[9,-42]]:[[0,21],[0,-41]]
  for(const [dx,d] of sides){
   const a=g.x+dx,b=g.y+d
   if(!clear(a,b+9,w,10)||boxes.some(r=>a-w<r[2]&&a+w>r[0]&&b<r[3]&&b+18>r[1]))continue
   boxes.push([a-w,b,a+w,b+18]);named.add(g.city)
   const multi=g.cities?.length>1
   pinButton('name:'+g.city,'place',multi?'group:'+groups.indexOf(g):'town:'+lookup.get(g.city).index,
    multi?'Browse '+g.cities.join(', '):'Show projects in '+g.city,esc(label),a,b)
   break
  }
 }
 for(const [key,pin] of pinNodes)if(!pin.used){
  if(document.activeElement===pin.el)map.focus({preventScroll:true})
  pin.el.remove();pinNodes.delete(key)
 }
 $('.controls [data-do="zoom:1"]').setAttribute('aria-disabled',String(scale>=maxScale-.001))
 $('.controls [data-do="zoom:0"]').setAttribute('aria-disabled',String(scale<=fit+.0001))
}
const maxScale=5
function scheduleDraw(){
 if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;draw()})}
}
function constrain(){
 const {W,H,scale,x,y}=bounds(),cx=Math.max(0,(W-2280*scale)/2),cy=Math.max(0,(H-2050*scale)/2)
 offset.x+=Math.min(cx,Math.max(W-2280*scale-cx,x))-x
 offset.y+=Math.min(cy,Math.max(H-2050*scale-cy,y))-y
}
function centerAt(mx,my,scale){
 const {fit}=bounds()
 offset={x:0,y:0,z:Math.max(1,Math.min(maxScale,scale)/fit)}
 const after=bounds()
 offset.x=after.W/2-after.x-mx*after.scale
 offset.y=after.H/2-after.y-my*after.scale
 constrain();scheduleDraw()
}
function drill(names){
 const {scale,W,H}=bounds()
 const pts=names.map(name=>projection.lookup.get(name).point)
 const range=i=>{
  const a=pts.map(p=>p[i]),l=Math.min(...a),r=Math.max(...a)
  return [(l+r)/2,r-l]
 }
 const [mx,dx]=range(0),[my,dy]=range(1)
 if(scale>=maxScale-.001||!dx&&!dy)return cities(names)
 const target=Math.min((W-145)/Math.max(1,dx),(H-144)/Math.max(1,dy))
 gestures.stop()
 centerAt(mx,my,Math.max(scale*1.6,Math.min(scale*3.6,target)))
 map.focus({preventScroll:true})
}
function reset(){
 gestures.stop()
 offset={x:0,y:0,z:1};draw()
}
function resizeMap(){
 if(!data||!projection)return
 const before=previousFrame
 if(before&&offset.z>1&&(before.W!==map.clientWidth||before.H!==map.clientHeight)){
  centerAt((before.W/2-before.x)/before.scale,(before.H/2-before.y)/before.scale,before.scale)
 }else{constrain();draw()}
}
const gestures=cameraTools.gestures(map,{
 acceptWheel:e=>expanded||!matchMedia('(max-width:799px)').matches||e.ctrlKey,
 move(dx,dy){offset.x+=dx;offset.y+=dy;constrain();scheduleDraw()},
 scale(f,x,y){
  const before=bounds()
  offset.z=Math.max(1,Math.min(maxScale/before.fit,offset.z*f))
  const after=bounds()
  offset.x+=x-after.x-(x-before.x)*after.scale/before.scale
  offset.y+=y-after.y-(y-before.y)*after.scale/before.scale
  if(offset.z===1&&before.scale>before.fit)offset.x=offset.y=0
  constrain();scheduleDraw()
 },
 fit:reset
})
function enlarge(){
 gestures.stop()
 expanded=!expanded
 document.body.classList.toggle('expandMap',expanded)
 $('header').inert=expanded
 $('.list').inert=expanded
 $('.mapView').innerHTML=button('enlarge',ic(expanded?'X':'expand',19),'square',expanded?'Close expanded map':'Expand map')
 $('.mapView button').focus({preventScroll:true});resizeMap()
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
 if(data&&!dialog.open&&e.key==='Escape'&&expanded)enlarge()
});
document.addEventListener('click',async e=>{
 const target=e.target.closest('[data-do]');if(!target)return
 if(!data){await ready;if(!data||!target.isConnected)return}
 const [a,k]=target.dataset.do.split(':'),i=Number(k);
 if(a==='plans'){const areas=areasVisible(query());const one=areas.length===1&&query()?areas[0]:null;one?plans(one.city,lockedIn(one)):plans()}
 if(a==='layers')layerMenu();
 if(a==='geography')geography();
 if(a==='choose')chooseLayer(k);
 if(a==='retryLayers'){target.disabled=true;target.textContent='Loading…';loadLayers()}
 if(a==='app'){
  if(layer==='trade')return location.assign(workUrl(selectedCity))
  const params=new URLSearchParams({layer:layer==='saved'?'all':layer});
  const areas=areasVisible(query());
  if(areas.length===1)params.set('city',areas[0].city);
  location.assign('/app?'+params)
 }
 if(a==='areas')cities();
 if(a==='town')focusTown(data.regions[i]);
 if(a==='show')sheet(i);
 if(a==='save'){
  if(saving)return
  const r=data.examples[i],adding=!isSaved(r),snapshot=data
  if(!Number.isSafeInteger(r.id)||r.id<0)return
  saving=true
  saveControls()
  try{
   if(data.owner&&data.full){
    const update=await saveRequest('shortlist',{id:r.id,adding,owner:data.owner})
    if(snapshot!==data)return
    data.savedIds=update.saved.map(String)
    if(!adding&&data.settings?.saved?.includes(String(r.id))){
     const settings={...data.settings,saved:data.settings.saved.filter(id=>id!==String(r.id))}
     const pref=await saveRequest('finder',{settings,version:data.version,owner:data.owner})
     if(snapshot!==data)return
     data.version=pref.version;data.settings=settings
    }
    saved=restoreSaves()
   }else{
    const prefs=data.owner?data.settings||{}:devicePreferences()
    const ids=new Set(Array.isArray(prefs.saved)?prefs.saved.map(String):[])
    if(adding)ids.add(String(r.id));else ids.delete(String(r.id))
    const settings={trade:'',city:'',sector:'',mode:'all',exact:false,configured:false,following:[],reviewedAt:0,...prefs,saved:[...ids]}
    if(data.owner){
     const update=await saveRequest('finder',{settings,version:data.version,owner:data.owner})
     if(snapshot!==data)return
     data.version=update.version;data.settings=settings
    }else localStorage.setItem(finderKey,JSON.stringify(settings))
    saved=settings.saved
   }
   saveRevision++
  }catch(error){
   const message=error.status===409?'Your saved projects changed in another window. Refresh before editing.':
    [401,403].includes(error.status)?'Your sign-in changed. Refresh the map before saving.':
    data.owner?'Check your connection and refresh to confirm your saved projects.':'Check that this browser allows storage, then try again.'
   if(dialog.open&&!dialog.contains(target))mapNotice(message)
   else modal('Unable to save','<p>'+esc(message)+'</p>')
   return
  }finally{
   saving=false
   saveControls()
  }
  const focused=document.activeElement===target||document.activeElement===document.body
  display(false)
  if(dialog.open&&dialog.querySelector('[data-do="save:'+i+'"]')){
   sheet(i,true)
   dialog.querySelector('[data-do="save:'+i+'"]').focus({preventScroll:true})
  }else if(!dialog.open&&focused)($('.save[data-do="save:'+i+'"]')||$('#mapLayers')).focus({preventScroll:true})
 }
 if(a==='calendar'){
  const file=data.examples[i],before=file.bids[0]
  try{
   const res=await fetch('/api/preview',{cache:'no-store',signal:AbortSignal.timeout(15000)})
   if(!res.ok)throw Error()
   const latest=await res.json()
   if(latest.owner!==data.owner||latest.trial!==data.trial||latest.full!==data.full){location.reload();return}
   const fresh=latest.examples.find(x=>x.id===file.id&&x.ref===file.ref&&x.name===file.name)
   if(data.examples[i]!==file||!dialog.open||!dialog.querySelector('[data-do="calendar:'+i+'"]'))return
   if(!fresh)throw Error()
   Object.assign(file,fresh)
   const b=fresh.bids[0]
   if(bidState(b)!=='open'||['due','walk','questions','source','addenda'].some(k=>b[k]!==before[k])){
    sheet(i,true)
    dialog.querySelector('h2')?.insertAdjacentHTML('afterend','<p role="alert">The schedule changed. Check the latest dates before downloading.</p>')
    return
   }
  }catch{dialog.querySelector('h2')?.insertAdjacentHTML('afterend','<p role="alert">The schedule could not be verified. No calendar downloaded.</p>');return}
  const url=URL.createObjectURL(new Blob([bidIcs(data.examples[i].bids[0])],{type:'text/calendar'})),el=document.createElement('a');el.href=url;el.download='Terrivant-dates.ics';el.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
 }
 if(a==='group'&&groups[i]){
  const names=groups[i].cities
  if(names.length===1)focusTown(data.regions.find(r=>r.city===names[0]))
  else drill(names)
 }
 if(a==='about')modal('How we verify projects','<h3>Planning and bidding</h3><p>We match projects to public records using the address, project name and contract number. Planning approval alone does not establish an open bid.</p><h3>Deadlines</h3><p>Open calls need a sourced future deadline and a check within the last seven days. Mandatory visits and prequalification may restrict who can submit. Always check the latest addenda.</p><h3>Location and imagery</h3><p>Map markers represent communities. Lock counts combine nearby areas as you zoom out. Images are generated illustrations of the neighborhood or landscape, not survey photos.</p>');
 if(a==='close')dialog.close();
 if(a==='saved'||a==='reset'){
  if(expanded)enlarge();chooseLayer(a==='saved'&&mode!=='saved'?'saved':'all',true);window.scrollTo(0,0)
 }
 if(a==='fit')reset();
 if(a==='zoom'&&target.getAttribute('aria-disabled')!=='true')gestures.zoom(i===1?1.5:1/1.5);
 if(a==='enlarge')enlarge()
});
$('#find').oninput=()=>{
 if(!data)return
 selectedCity=data.regions.find(r=>r.city.toLowerCase()===query())?.city||''
 offset={x:0,y:0,z:selectedCity?2:1}
 display()
};
$('#find').onkeydown=e=>{
 if(!data||e.key!=='Enter')return
 e.preventDefault()
 if(/^\d{5}$/.test(query()))return geography()
 const hits=areasVisible(query()),exact=data.regions.find(r=>r.city.toLowerCase()===query())
 if(exact||hits.length===1)return focusTown(exact||hits[0])
 $('#find').blur()
};
dialog.addEventListener('click',e=>{
 if(e.target!==dialog)return;
 const r=dialog.getBoundingClientRect();
 if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)dialog.close()
});
new ResizeObserver(resizeMap).observe(map);
new ResizeObserver(()=>{$('#find').placeholder=$('#find').clientWidth<240?'City or ZIP':'Search by city, ZIP or project'}).observe($('#find'));
async function init(){
 if(saving)return
 const revision=saveRevision
 try{
  const res=await fetch('/api/preview',{cache:'no-store'});if(!res.ok)throw Error();
  const first=!data;
  const next=await res.json();
  if(!Array.isArray(next.examples)||!Array.isArray(next.regions)||!Number.isSafeInteger(next.active)||
     !next.regions.every(r=>typeof r.city==='string'&&Number.isSafeInteger(r.total))||
     !next.examples.every(r=>Number.isSafeInteger(r.id)&&Array.isArray(r.bids)&&next.regions.some(m=>m.city===r.city&&Array.isArray(m.point))))throw Error();
  if(saving||revision!==saveRevision)return
  if(!first&&(data.owner!==next.owner||data.full!==next.full||data.trial!==next.trial)){location.reload();return}
  if(!first&&dialog.open){
   const button=dialog.querySelector('[data-do^="save:"]')
   if(!button)return
   const i=Number(button.dataset.do.split(':')[1]),file=data.examples[i]
   const fresh=next.examples.find(e=>e.id===file.id&&e.ref===file.ref&&e.name===file.name)
   if(!fresh){dialog.close();data=next;display(false);return}
   if(JSON.stringify(file.bids)!==JSON.stringify(fresh.bids)||file.flag!==fresh.flag){
    Object.assign(file,fresh);sheet(i,true)
   }
   return
  }
  data=next;
  saved=restoreSaves()
  if(first){
   const city=new URL(location.href).searchParams.get('city')
   const match=city&&data.regions.find(r=>r.city.toLowerCase()===city.trim().toLowerCase())
   if(match&&!query()){$('#find').value=match.city;selectedCity=match.city;offset.z=2}
   $('.controls').innerHTML=button('zoom:1',ic('Plus',21),'square','Zoom in')+button('zoom:0',ic('Minus',21),'square','Zoom out')+button('fit',ic('fit',20),'square','Fit map');
   $('.mapView').innerHTML=button('enlarge',ic('expand',19),'square','Expand map');
   $('#searchbox').insertAdjacentHTML('afterbegin',ic('Search',19));
   $('.legendOpen').insertAdjacentHTML('afterbegin',ic('pin',18));
   $('.legendLock').insertAdjacentHTML('afterbegin',ic('lock',15))
  }
  if(data.full){$('.legendLock').textContent='Projects by area';$('.legendOpen').textContent='Project count'}
  if(data.trial){$('.legendOpen').textContent='Includes a trial project';$('.legendLock').textContent='Locked'}
  display(first)
  if(!first)loadLayers()
 }catch{if(!data){
  $('#results').setAttribute('aria-busy','false');
  $('#results').innerHTML='<p>Records could not load. <a href="'+esc(location.pathname+location.search)+'">Try again</a></p>'
 }else mapNotice('The latest project update could not load. Refresh to check for changes.')}
}
const ready=init();loadLayers();
window.addEventListener('storage',e=>{
 if(!data||data.owner||saving||e.key&&e.key!==finderKey)return
 saved=restoreSaves()
 display(false)
 const action=dialog.open&&dialog.querySelector('[data-do^="save:"]')
 if(action)sheet(Number(action.dataset.do.split(':')[1]),true)
})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
setInterval(()=>{if(!document.hidden&&!$('#find').matches(':focus'))init()},300000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&data)init()})
