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
let filter=Object.hasOwn(labels,params.get('kind'))?params.get('kind'):'all'
let data,layer,chart,tiles,loading=0,locations=[],first=true,siteMode=false,focus='',trade=params.get('trade')||''
const url=(city='',id='',kind=filter)=>'/find-work?'+new URLSearchParams({view:'all',market,from:'map',city,trade,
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
$('#map').innerHTML='<div id="north-map"></div><div id="north-mode"><button id="n-zoom">Fit</button><button id="n-street" aria-pressed="false">Streets</button></div>'
$('.heading').querySelectorAll(':scope > :not(#bay-switch)').forEach(el=>el.remove())
$('.heading').insertAdjacentHTML('beforeend','<h1>'+escape(areaName)+' projects</h1><p id="north-head" role="status">Checking project locations…</p><div class="n-fields"><label>Area<select id="n-city"></select></label><label>Trade<select id="n-trade"></select></label></div><div class="n-tabs" role="group" aria-label="Project types"></div><p class="n-status" id="n-desc"></p><p class="n-status"><a id="n-work">Browse '+escape(areaName)+' files →</a><button id="n-reset">Reset</button></p><p class="n-status" id="n-msg" role="status"></p>')
$('#results').textContent='Loading '+areaName+' records…'
function mapSetup(){
 if(!window.L){$('#map').hidden=true;return}
 chart=L.map('north-map',{minZoom:7,maxZoom:17,scrollWheelZoom:false,attributionControl:true,zoomSnap:.25})
 chart.attributionControl.setPrefix(false)
 chart.attributionControl.addAttribution('<a href="https://www.census.gov/geographies/mapping-files/time-series/geo/carto-boundary-file.html">US Census</a>')
 for(const [name,polygon] of Object.entries(outlines)){
  const active=counties.includes(name)
  L.polygon(polygon.map(([lng,lat])=>[lat,lng]),{interactive:false,fillOpacity:1,weight:1,color:'#b6ccc7',fillColor:active?'#f3f6f0':'#e6ebe5'}).addTo(chart)
 }
 const labelLayer=L.layerGroup().addTo(chart)
 for(const [name,p] of Object.entries({'Sonoma':[38.53,-123.11],'Napa':[38.59,-122.255],'Marin':[38.04,-122.78],'Solano':[38.31,-121.99],'Lake':[39.08,-122.64],'San Mateo':[37.47,-122.33],'Santa Clara':[37.23,-121.8],'San Francisco':[37.765,-122.436]})){
  L.tooltip({permanent:true,direction:'center',className:'n-label',opacity:.85,pane:'overlayPane',interactive:false}).setLatLng(p).setContent(name).addTo(labelLayer)
 }
 layer=L.layerGroup().addTo(chart)
 chart.on('zoomend',pins)
 chart.fitBounds(({north:[[37.84,-123.23],[38.79,-122.16]],south:[[37,-122.2],[37.5,-121.5]],peninsula:[[37.39,-122.5],[37.82,-122.1]],delta:[[38,-122.35],[38.5,-121.63]]})[market],{padding:[20,20]})
 const streets=$('#n-street')
 const revert=()=>{
  if(tiles)chart.removeLayer(tiles)
  tiles=null;streets.setAttribute('aria-pressed','false')
 }
 streets.onclick=()=>{
  if(tiles)return revert()
  let failed=0,ok=0
  const next=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',zIndex:430})
  const pane=chart.getPane('streetTiles')||chart.createPane('streetTiles')
  pane.style.zIndex=430;pane.style.pointerEvents='none';next.options.pane='streetTiles'
  next.on('tileload',()=>ok++).on('tileerror',()=>failed++).on('load',()=>{
   if(!ok&&failed&&next===tiles){revert();$('#n-msg').textContent='Street tiles unavailable. Showing county boundaries.'}
  })
  tiles=next;streets.setAttribute('aria-pressed','true');next.addTo(chart)
 }
 $('#n-zoom').onclick=fit
 new ResizeObserver(()=>chart.invalidateSize({pan:false})).observe($('#north-map'))
}
function fit(){
 if(!chart)return
 const pts=locations.map(pos).filter(Boolean)
 if(pts.length)chart.fitBounds(pts,{padding:[44,49],maxZoom:siteMode?15:11,animate:false})
 pins()
}
function show(i){
 const a=locations[i],p=pos(a)
 if(!chart||!p)return
 const title=a.name||a.city
 const body='<strong>'+escape(title)+'</strong><br>'+escape(a.name?(a.pos?'Source map point':'Area marker only')+(a.date?' · '+date(a.date):''):plural(a.total,'record')+' · Area marker')+
  '<br><a class="n-view" href="'+escape(url(a.city,a.id))+'">Open in Find Work →</a>'
 chart.setView(p,Math.max(chart.getZoom(),a.pos?14:10),{animate:false})
 chart.openPopup(body,p,{autoPanPadding:[28,28]})
}
function pins(){
 if(!layer)return
 layer.clearLayers()
 const occupied=[]
 const clusters=[]
 const sorted=locations.map((a,i)=>({a,i})).filter(x=>pos(x.a)).sort((x,y)=>(y.a.total||1)-(x.a.total||1))
 for(const {a,i} of sorted){
  const point=chart.latLngToLayerPoint(pos(a))
  const found=clusters.find(c=>c.point.distanceTo(point)<39)
  if(found){found.items.push(a);found.sum+=a.total||1;continue}
  clusters.push({point,a,i,items:[a],sum:a.total||1})
 }
 for(const {a,i,items,sum,point} of clusters){
  const multi=items.length>1
  const name=multi?plural(sum,'record'):a.name||a.city
  const room=!multi&&!siteMode&&!occupied.some(v=>Math.abs(v.x-point.x)<92&&Math.abs(v.y-point.y)<54)&&!clusters.some(c=>c.point!==point&&Math.abs(c.point.x-point.x)<57&&c.point.y>point.y&&c.point.y-point.y<54)
  if(room)occupied.push(point)
  const icon=L.divIcon({className:'n-point'+(items.some(r=>r.quotes||r.kind==='quotes')?' quotes':''),
   iconSize:[34,34],iconAnchor:[17,17],html:'<span>'+sum+'</span>'+(room?'<b>'+escape(a.city)+'</b>':'')})
  const marker=L.marker(pos(a),{title:name,icon,alt:name}).addTo(layer)
  marker.getElement()?.setAttribute('aria-label',name+(!multi?' · '+sum:''))
  marker.on('click',()=>{
   if(multi){
    const distinct=new Set(items.map(x=>pos(x).join(',')))
    if(distinct.size>1&&chart.getZoom()<16){chart.fitBounds(items.map(pos),{padding:[48,48],maxZoom:chart.getZoom()+3,animate:false});return}
    const list=items.map(x=>'<a class="n-view" href="'+escape(url(x.city,x.id))+'">'+escape(x.name||x.city)+'</a>').join('<br>')
    chart.openPopup('<strong>'+plural(sum,'record')+'</strong><br>'+list,pos(a),{maxHeight:180});return
   }
   if(!a.name){$('#n-city').value=a.city;render();return}
   show(i)
  })
 }
}
function render(){
 if(!data)return
 chart?.closePopup()
 const city=current(),q=$('#find').value.trim().toLowerCase()
 const areas=data.areas.filter(a=>(!city||a.city===city)&&(!q||a.city.toLowerCase().includes(q)))
 const files=(data.projects||[]).filter(a=>(!city||a.city===city)&&(!q||[a.name,a.city,a.address,a.publisher,a.ref].join(' ').toLowerCase().includes(q)))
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
 $('#north-head').textContent=plural(n,'record')+' across '+byCity.size+(byCity.size===1?' area':' areas')+' · '+plural(total(visible,'quotes'),'quote request')
 $('.n-tabs').innerHTML=Object.entries(labels).filter(([kind])=>kind==='all'||total(data.areas,kind)||kind===filter).map(([kind,label])=>'<button data-kind="'+kind+'" aria-pressed="'+(filter===kind)+'">'+label+' · '+total(candidates,kind)+'</button>').join('')
 const mix=data.pricing
 const terms=mix&&filter==='quotes'&&!city&&!q?[mix.published&&mix.published+' published trade',mix.supply&&mix.supply+' supply only',mix.lead&&mix.lead+' by lead time',mix.nearbyLake&&mix.nearbyLake+' in nearby Lake County'].filter(Boolean).join(' · '):''
 $('#n-desc').textContent=(terms?terms+'. ':'')+(data.full?'Source map points where published. Other markers show the area only.':'Area totals are public. Member files include project names and available site locations.')+(trade&&filter!=='quotes'?' Includes possible trade matches.':'')+(unmapped?' '+unmapped+' without a map point.':'')
 $('#n-work').href=url(city)
 const state=new URL(location.href)
 for(const [k,v] of Object.entries({city,trade,kind:filter==='all'?'':filter})){if(v)state.searchParams.set(k,v);else state.searchParams.delete(k)}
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
 fit()
}
function reset(){
 $('#find').value='';$('#n-city').value='';$('#n-trade').value='';filter='all'
 if(trade){trade='';load()}else render()
}
async function load(){
 const key=++loading
 const city=first?params.get('city'):current()
 try{
  const res=await fetch('/api/north-map?'+new URLSearchParams({market,trade}),{cache:'no-store',signal:AbortSignal.timeout(18000)})
  if(!res.ok)throw Error()
  const next=await res.json()
  if(key!==loading)return
  if(!Array.isArray(next.areas)||!Array.isArray(next.trades)||next.trade!==trade||next.market!==market)throw Error()
  if(data&&data.full!==next.full){location.reload();return}
  data=next
  const choices=[...new Set(data.areas.map(a=>a.city))].sort()
  put('#n-city',choices,'All areas',city)
  put('#n-trade',[...new Set([...data.trades,...(trade?[trade]:[])])].sort(),'All trades',trade)
  $('#find').placeholder=next.full?'City, project or agency':'Search '+areaName+' areas'
  $('#n-msg').textContent=(city&&!choices.includes(city)?'No records for that area. Showing all matching areas. ':'')+(next.at?'Last scan · '+date(next.at):'')
  first=false;render()
 }catch(e){
  if(key!==loading)return
  $('#n-msg').innerHTML='Unable to refresh. <button id="n-retry">Try again</button>'
  if(!data||data.trade!==trade||Date.now()-Date.parse(data.at)>86400000){data=null;locations=[];$('.n-tabs').replaceChildren();$('#north-head').textContent=areaName+' map unavailable.';$('#results').textContent='Open Find Work to check the latest listings.';layer?.clearLayers()}
 }
}
$('#n-work').href=url()
$('#n-msg').onclick=e=>{if(e.target.id==='n-retry')load()}
$('#n-reset').onclick=reset
$('#n-city').onchange=render
$('#n-trade').onchange=e=>{trade=e.target.value;load()}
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
setInterval(()=>{if(!document.hidden)load()},300000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
