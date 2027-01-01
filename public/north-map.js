import {centers,outlines} from './north-geography.js?v=bay3'

const $=s=>document.querySelector(s)
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const params=new URLSearchParams(location.search)
const areasByRegion={north:['North Bay',['Sonoma','Napa','Marin','Lake']],south:['South Bay',['Santa Clara']],peninsula:['SF & Peninsula',['San Francisco','San Mateo']],delta:['Solano & Delta',['Solano']]}
const market=Object.hasOwn(areasByRegion,params.get('market'))?params.get('market'):'north'
const [areaName,counties]=areasByRegion[market]
const labels={all:'All',quotes:'Trade quotes',agency:'Agency bids',permits:'Permits',forecasts:'Trade forecasts',planning:'Planning & design',construction:'Construction',other:'Other notices'}
const plural=(n,name)=>n+' '+name+(n===1?'':'s')
const date=ms=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(ms))+' PT'
const pos=a=>a.pos||centers[a.city]
const current=()=>document.querySelector('#n-city').value
let exact=params.get('exact')==='1'&&!!params.get('trade')
let filter=Object.hasOwn(labels,params.get('kind'))?params.get('kind'):'all'
let data,layer,chart,tiles,loading=0,locations=[],first=true,siteMode=false,focus='',trade=params.get('trade')||''
const url=(city='',id='',kind=filter)=>'/find-work?'+new URLSearchParams({view:'all',market,from:'map',city,trade,...(trade?{exact:exact?'1':'0'}:{}),
 ...(id?{project:id}:{}),filter:({quotes:'tradesonly',agency:'agencytimes',permits:'permits',forecasts:'forecasts',planning:'regionalplans',construction:'building'})[kind]||''})
const put=(id,list,title,value)=>{
 const select=$(id)
 select.replaceChildren(new Option(title,''))
 for(const name of list)select.add(new Option(name,name))
 select.value=list.includes(value)?value:''
}
document.body.classList.add('north-active')
document.title=areaName+' construction map · Terrivant'
$('#map-link').href='/map?market='+market
$('#find').placeholder='Search by city or project'
$('#find').setAttribute('aria-label','Search '+areaName)
$('#map').setAttribute('aria-label',areaName+' project map')
$('#map').innerHTML='<div id="north-map"></div><div id="north-mode"><button id="n-zoom" aria-label="Fit map">Fit</button><button id="n-street" aria-pressed="false">Streets</button><button id="n-expand" aria-expanded="false">Expand</button></div><div id="n-tile-status" role="status"></div>'
$('.heading').querySelectorAll(':scope > :not(#bay-switch)').forEach(el=>el.remove())
$('.heading').insertAdjacentHTML('beforeend','<h1>'+escape(areaName)+' projects</h1><p id="north-head" role="status">Checking project locations…</p><div class="n-fields"><label>Area<select id="n-city"></select></label><label>Trade<select id="n-trade"></select></label></div><label id="n-exact-label" hidden><input type="checkbox" id="n-exact">Published trade scope only</label><div class="n-tabs" role="group" aria-label="Project types"></div><p class="n-status" id="n-desc"></p><p class="n-status"><a id="n-work">Browse '+escape(areaName)+' files →</a><button id="n-reset">Reset</button></p><p class="n-status" id="n-msg" role="status"></p>')
$('#results').textContent='Loading '+areaName+' records…'
const cameraTools=window.TerrivantMap
const cartography={north:[[37.84,-123.23],[38.79,-122.16]],south:[[37,-122.2],[37.5,-121.5]],peninsula:[[37.39,-122.5],[37.82,-122.1]],delta:[[38,-122.35],[38.5,-121.63]]}
let chartFrame=0,chartExpanded=false,selectedPin
const liveMarkers=new Map()
function queuePins(){
 if(!chartFrame)chartFrame=requestAnimationFrame(()=>{chartFrame=0;pins()})
}
function mapSetup(){
 if(!window.L){$('#map').hidden=true;return}
 chart=L.map('north-map',cameraTools.options(7))
 chart.getContainer().setAttribute('aria-label',areaName+' map. Use arrows to pan, plus and minus to zoom.')
 chart.attributionControl.setPrefix(false)
 chart.attributionControl.addAttribution('<a href="https://www.census.gov/geographies/mapping-files/time-series/geo/carto-boundary-file.html">US Census</a>')
 L.control.scale({imperial:true,metric:false,maxWidth:78}).addTo(chart)
 for(const [name,polygon] of Object.entries(outlines)){
  const active=counties.includes(name)
  L.polygon(polygon.map(([lng,lat])=>[lat,lng]),{interactive:false,fillOpacity:1,weight:1,color:'#b6ccc7',fillColor:active?'#f3f6f0':'#e6ebe5'}).addTo(chart)
 }
 const labelLayer=L.layerGroup().addTo(chart)
 for(const [name,p] of Object.entries({'Sonoma':[38.53,-123.11],'Napa':[38.59,-122.255],'Marin':[38.04,-122.78],'Solano':[38.31,-121.99],'Lake':[39.08,-122.64],'San Mateo':[37.47,-122.33],'Santa Clara':[37.23,-121.8],'San Francisco':[37.765,-122.436]})){
  L.tooltip({permanent:true,direction:'center',className:'n-label',opacity:.85,pane:'overlayPane',interactive:false}).setLatLng(p).setContent(name).addTo(labelLayer)
 }
 layer=L.layerGroup().addTo(chart)
 chart.on('moveend resize',queuePins)
 chart.on('popupclose',()=>{selectedPin=null;queuePins()})
 chart.fitBounds(cartography[market],{padding:[20,20]})
 const streets=$('#n-street'),note=$('#n-tile-status')
 const revert=()=>{
  const old=tiles
  tiles=null;streets.setAttribute('aria-pressed','false')
  if(old)chart.removeLayer(old)
  note.textContent=''
 }
 streets.onclick=()=>{
  if(tiles)return revert()
  const pane=chart.getPane('streetTiles')||chart.createPane('streetTiles')
  pane.style.zIndex=430;pane.style.pointerEvents='none'
  const next=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
   maxZoom:20,maxNativeZoom:19,pane:'streetTiles',referrerPolicy:'strict-origin-when-cross-origin',
   attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'})
  cameraTools.watchTiles(chart,next,state=>{
   if(next!==tiles)return
   if(state==='offline'){
    revert()
    note.textContent='Streets unavailable. Showing county map.'
   }else note.textContent=state==='partial'?'Some streets did not load.':''
  })
  tiles=next;streets.setAttribute('aria-pressed','true')
  note.textContent='Loading street map…';next.addTo(chart)
 }
 $('#n-zoom').onclick=fit
 const expand=$('#n-expand')
 const enlarge=()=>{
  chartExpanded=!chartExpanded
  document.body.classList.toggle('expandMap',chartExpanded)
  $('header').inert=chartExpanded
  $('.list').inert=chartExpanded
  expand.textContent=chartExpanded?'Close':'Expand'
  expand.setAttribute('aria-expanded',String(chartExpanded))
  chart.invalidateSize({animate:false})
  expand.focus({preventScroll:true})
 }
 expand.onclick=enlarge
 document.addEventListener('keydown',e=>{if(chartExpanded&&e.key==='Escape')enlarge()})
 new ResizeObserver(()=>chart.invalidateSize({animate:false})).observe($('#north-map'))
}
function fit(){
 if(!chart)return
 chart.closePopup()
 const pts=locations.map(pos).filter(Boolean)
 const actualSites=siteMode&&locations.some(r=>r.pos)
 chart.fitBounds(pts.length?pts:cartography[market],{
  paddingTopLeft:[40,73],paddingBottomRight:[40,51],maxZoom:actualSites?15:11,animate:false})
 queuePins()
}
function show(i){
 const a=locations[i],p=a&&pos(a)
 if(!chart||!p)return
 const title=a.name||a.city
 const body='<strong>'+escape(title)+'</strong><br>'+escape(a.name?(a.pos?'Source map point':'Area marker only')+
  (a.date?' · '+(a.kind==='quotes'?'Trade quote':'Agency bid')+' '+date(a.date):''):plural(a.total,'record')+' · Area marker')+
  '<br><a class="n-view" href="'+escape(url(a.city,a.id))+'">Open in Find Work →</a>'
 chart.setView(p,Math.max(chart.getZoom(),a.pos?14:10),{animate:false})
 chart.openPopup(body,p,{autoPanPaddingTopLeft:[24,66],autoPanPaddingBottomRight:[24,26],maxWidth:Math.min(chart.getSize().x-86,274),offset:[0,-14]})
 selectedPin=a
 queuePins()
}
function pins(){
 if(!layer)return
 const groups=cameraTools.clusters(chart,locations,pos,48)
 const width=chart.getSize().x
 const caption=cameraTools.captions(chart,groups,[[0,0,54,98],[width-213,0,width,65]])
 const used=new Set()
 for(const group of groups){
  const {rows,index}=group,a=rows[0],multi=rows.length>1
  const sum=rows.reduce((n,x)=>n+(x.total||1),0)
  const key=a.name?'file:'+a.id:'area:'+a.city
  const cities=[...new Set(rows.map(r=>r.city))]
  const text=cities[0]+(cities.length>1?' +'+(cities.length-1):'')
  const quotes=rows.some(r=>r.quotes||r.kind==='quotes')
  const room=!siteMode&&caption(group,text)
  const name=(!multi&&a.name?a.name:cities.join(', '))+' · '+plural(sum,'record')+
    (quotes?' · Includes trade quotes':'')+(multi?' · Explore group':'')
  const cls='n-point'+(quotes?' quotes':'')+(multi?' grouped':'')+(rows.includes(selectedPin)?' selected':'')
  const html='<span>'+sum+'</span>'+(room?'<b class="'+room+'">'+escape(text)+'</b>':'')
  used.add(key)
  let entry=liveMarkers.get(key)
  if(!entry){
   entry={}
   entry.marker=L.marker(group.pos,{title:name,alt:name})
   liveMarkers.set(key,entry)
   entry.marker.on('click',()=>{
    const {rows,index,pos:anchor}=entry.group
    if(cameraTools.split(chart,rows,pos))return
    if(rows.length===1)return show(index)
    const list=rows.map(x=>'<a class="n-view" href="'+escape(url(x.city,x.id))+'">'+escape(x.name||x.city)+'</a>').join('<br>')
    chart.openPopup('<strong>'+plural(rows.reduce((n,x)=>n+(x.total||1),0),'record')+'</strong><br>'+list,anchor,
     {maxHeight:Math.min(210,chart.getSize().y-160),maxWidth:Math.min(width-86,274),autoPanPaddingTopLeft:[20,66]})
   })
  }
  const {marker}=entry
  entry.group=group
  if(entry.icon!==cls+html){
   entry.icon=cls+html
   marker.setIcon(L.divIcon({className:cls,iconSize:[38,38],iconAnchor:[19,19],html}))
  }
  if(!marker.getLatLng().equals(group.pos))marker.setLatLng(group.pos)
  if(!layer.hasLayer(marker))marker.addTo(layer)
  const el=marker.getElement()
  el.setAttribute('aria-label',name);el.title=name
 }
 for(const [key,{marker}] of liveMarkers)if(!used.has(key)){
  if(document.activeElement===marker.getElement())chart.getContainer().focus({preventScroll:true})
  layer.removeLayer(marker);liveMarkers.delete(key)
 }
}
function render(keepCamera=false){
 if(!data)return
 if(keepCamera!==true)chart?.closePopup()
 const city=current(),q=$('#find').value.trim().toLowerCase()
 $('#n-exact-label').hidden=!trade
 $('#n-exact').checked=exact
 const rows=exact?data.areas.filter(a=>a.explicit).map(a=>({...a,total:a.explicit})):data.areas
 const areas=rows.filter(a=>(!city||a.city===city)&&(!q||a.city.toLowerCase().includes(q)))
 const files=(data.projects||[]).filter(a=>(!exact||a.explicit)&&(!city||a.city===city)&&(!q||[a.name,a.city,a.address,a.publisher,a.ref].join(' ').toLowerCase().includes(q)))
 siteMode=data.full
 const candidates=siteMode?files:areas
 const total=(list,kind)=>list.reduce((s,x)=>s+(!kind||kind==='all'||x.kind===kind?x.total||1:0),0)
 const visible=candidates.filter(a=>filter==='all'||a.kind===filter)
 const n=total(visible)
 const byCity=new Map()
 for(const a of visible){
  const row=byCity.get(a.city)||{city:a.city,total:0,counts:{},quotes:0}
  row.total+=a.total||1;row.counts[a.kind]=(row.counts[a.kind]||0)+(a.total||1)
  row.quotes+=a.kind==='quotes'?a.cutoffs||1:0
  byCity.set(a.city,row)
 }
 locations=siteMode?visible.slice().sort((a,b)=>(Date.parse(a.date)||Infinity)-(Date.parse(b.date)||Infinity)||a.name.localeCompare(b.name)):
  [...byCity.values()].sort((a,b)=>b.total-a.total||a.city.localeCompare(b.city))
 const unmapped=locations.filter(a=>!pos(a)).reduce((s,a)=>s+(a.total||1),0)
 $('#north-head').textContent=plural(n,'record')+' across '+byCity.size+(byCity.size===1?' area':' areas')+' · '+plural(total(visible,'quotes'),'record')+' with trade quotes'
 $('.n-tabs').innerHTML=Object.entries(labels).filter(([kind])=>kind==='all'||total(rows,kind)||kind===filter).map(([kind,label])=>'<button data-kind="'+kind+'" aria-pressed="'+(filter===kind)+'">'+label+' · '+total(candidates,kind)+'</button>').join('')
 const mix=data.pricing
 const terms=mix&&filter==='quotes'&&!city&&!q?[mix.published&&mix.published+' published trade',mix.supply&&mix.supply+' supply only',mix.lead&&mix.lead+' by lead time',mix.nearbyLake&&mix.nearbyLake+' in nearby Lake County'].filter(Boolean).join(' · '):''
 $('#n-desc').textContent=(terms?terms+'. ':'')+(data.full?'Source map points where published. Other markers show the area only.':'Area totals are public. Member files include project names and available site locations.')+(total(visible,'quotes')?' Ochre markers include trade quotes.':'')+(trade&&!exact&&filter!=='quotes'?' Includes possible trade matches.':'')+(unmapped?' '+unmapped+' without a map point.':'')
 $('#n-work').href=url(city)
 const state=new URL(location.href)
 for(const [k,v] of Object.entries({city,trade,exact:exact?'1':'',kind:filter==='all'?'':filter})){if(v)state.searchParams.set(k,v);else state.searchParams.delete(k)}
 if(state.href!==location.href)history.replaceState(null,'',state)
 $('#results').setAttribute('aria-busy','false')
 $('#results').innerHTML=locations.map((a,i)=>{
  const heading=a.name||a.city
  const detail=a.name?[a.address,a.ref,a.valuation?'Permit valuation $'+a.valuation.toLocaleString('en-US'):'',a.publisher].filter(Boolean).join(' · '):Object.entries(a.counts).map(([k,v])=>labels[k]+' '+v).join(' · ')
  const kind=a.name?[a.city,a.phase,trade&&!a.explicit?'Possible trade':''].filter(Boolean).join(' · '):''
  const due=a.date?'<p class="n-due">'+(a.kind==='quotes'?'Trade quote':'Agency bid')+' · '+date(a.date)+'</p>':''
  return '<article class="n-card">'+(kind?'<p class="n-kicker">'+escape(kind)+'</p>':'')+
   '<button class="n-jump" data-pin="'+i+'" '+(!pos(a)?'disabled':'')+'>'+escape(heading)+'<strong>'+(a.total||'↗')+'</strong></button>'+due+
   '<p>'+escape(detail)+'</p><a href="'+escape(url(a.city,a.id))+'">'+(a.name?'View file →':'Browse this area →')+'</a>'+
   (!a.name&&a.quotes?'<a href="'+escape(url(a.city,'','quotes'))+'">'+plural(a.quotes,'trade quote')+' →</a>':'')+'</article>'
 }).join('')||'<div class="n-empty">No current records match these filters.<button class="outline" id="n-clear">Show all '+escape(areaName)+' records</button></div>'
 if(keepCamera===true)queuePins()
 else fit()
}
function reset(){
 $('#find').value='';$('#n-city').value='';$('#n-trade').value='';filter='all';exact=false
 if(trade){trade='';load()}else render()
}
async function load(refresh=false){
 const key=++loading
 const city=first?params.get('city'):current()
 try{
  const res=await fetch('/api/north-map?'+new URLSearchParams({market,trade}),{cache:'no-store',signal:AbortSignal.timeout(18000)})
  if(!res.ok)throw Error()
  const next=await res.json()
  if(key!==loading)return
  if(!Array.isArray(next.areas)||!Array.isArray(next.trades)||next.trade!==trade||next.market!==market)throw Error()
  if(data&&data.full!==next.full){location.reload();return}
  const preserve=refresh===true&&data&&data.trade===next.trade
  if(data&&JSON.stringify(next)===JSON.stringify(data)&&preserve&&!$('#n-retry'))return
  if(preserve)chart?.closePopup()
  data=next
  const choices=[...new Set(data.areas.map(a=>a.city))].sort()
  put('#n-city',choices,'All areas',city)
  put('#n-trade',[...new Set([...data.trades,...(trade?[trade]:[])])].sort(),'All trades',trade)
  $('#find').placeholder=next.full?'City, project or agency':'Search '+areaName+' areas'
  $('#n-msg').textContent=(city&&!choices.includes(city)?'No records for that area. Showing all matching areas. ':'')+(next.at?'Last scan · '+date(next.at):'')
  first=false;render(preserve)
 }catch(e){
  if(key!==loading)return
  $('#n-msg').innerHTML='Unable to refresh. <button id="n-retry">Try again</button>'
  if(!data||data.trade!==trade||Date.now()-Date.parse(data.at)>86400000){data=null;locations=[];$('.n-tabs').replaceChildren();$('#north-head').textContent=areaName+' map unavailable.';$('#results').textContent='Open Find Work to check the latest listings.';chart?.closePopup();layer?.clearLayers();liveMarkers.clear()}
 }
}
$('#n-work').href=url()
$('#n-msg').onclick=e=>{if(e.target.id==='n-retry')load()}
$('#n-reset').onclick=reset
$('#n-city').onchange=render
$('#n-trade').onchange=e=>{trade=e.target.value;if(!trade)exact=false;load()}
$('#n-exact').onchange=e=>{exact=e.target.checked;render()}
$('#find').oninput=()=>{if(data)render()}
$('.n-tabs').onclick=e=>{if(e.target.dataset.kind){filter=e.target.dataset.kind;render()}}
$('#results').onclick=e=>{
 if(e.target.id==='n-clear')return reset()
 const target=e.target.closest('[data-pin]')
 if(!target)return
 document.querySelector('.n-card.focused')?.classList.remove('focused')
 target.closest('.n-card').classList.add('focused')
 show(+target.dataset.pin)
 if(innerWidth<800)$('#map').scrollIntoView({block:'start'})
}
try{mapSetup()}catch{$('#map').hidden=true}
load()
setInterval(()=>{if(!document.hidden)load(true)},300000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load(true)})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
