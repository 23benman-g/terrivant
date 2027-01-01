function showStreet(j){
 const rows=j?[j]:searchResults();
 streetPick=null;streetEdit=false;streetMarker=null;
 streetRows=rows.filter(k=>pointFor(k));
 if(street){street.remove();street=null}
 const pts=streetRows.map(k=>pointFor(k));
 const body='<div class="streetWrap"><div id="streetMap" aria-label="Street map"></div><div class="keymap"><span>Published</span><span>Estimated</span><span class="parcelKey">County / area</span><span>Yours</span></div><small id="tileNote" role="status"></small><div id="streetCard"></div></div>';
 sheet(j?'Site location':pts.length+' of '+rows.length+' mapped',body,'drawer streetDialog',!!j);
 if(j)$('#panelTitle').parentNode.querySelector('[data-act="back"]').dataset.act='mapDetail:'+j.id;
 const tools=window.TerrivantMap
 if(!window.L){
  $('#streetMap').hidden=true
  $('#tileNote').textContent='Street map unavailable. The address and source are in each project file.'
  return
 }
 street=L.map('streetMap',{zoomControl:true,preferCanvas:true,...(tools?.options(8)||{maxZoom:19})})
 const view=street
 view.attributionControl.setPrefix(false)
 const streetBounds=()=>{
  if(pts.length)view.fitBounds(pts.map(p=>[p.lat,p.lon]),{maxZoom:j?16:14,padding:[39,41],animate:false})
  else if(j)view.setView([38.175-j.y/2500,(j.x-1080)/2000-122],12)
  else view.setView([37.88,-122.09],9)
 }
 streetBounds()
 const loadTiles=()=>{
  const base=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:20,maxNativeZoom:19,referrerPolicy:'strict-origin-when-cross-origin',attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'})
  tools?.watchTiles(view,base,state=>{
   if(view!==street||!$('#tileNote'))return
   const note=$('#tileNote')
   note.textContent=state==='offline'?'Street tiles unavailable. Use the address in the project file. ':state==='partial'?'Some streets did not load. ':''
   if(state!=='ok'){
    const retry=document.createElement('button')
    retry.textContent='Retry'
    retry.onclick=()=>{note.textContent='Loading street map…';base.remove();loadTiles()}
    note.append(retry)
   }
  })
  base.addTo(view)
 }
 loadTiles()
 L.control.scale({imperial:true,metric:false,maxWidth:75}).addTo(view)
 const fit=L.control({position:'topright'})
 fit.onAdd=()=>{
  const b=L.DomUtil.create('button','fitStreet')
  b.type='button';b.textContent='Fit';b.setAttribute('aria-label','Fit site pins')
  L.DomEvent.disableClickPropagation(b)
  b.onclick=streetBounds
  return b
 }
 fit.addTo(view)
 const markers=L.layerGroup().addTo(view)
 const mapped=streetRows.map(item=>({item,p:pointFor(item)}))
 const point=r=>[r.p.lat,r.p.lon]
 let frame=0
 function redraw(){
  frame=0
  if(view!==street)return
  if(document.activeElement?.matches('#streetMap .leaflet-marker-icon'))view.getContainer().focus({preventScroll:true})
  markers.clearLayers()
  const groups=tools?tools.clusters(view,mapped,point,42):mapped.map(a=>({rows:[a],pos:point(a)}))
  for(const {rows,pos} of groups){
   const {item,p}=rows[0],many=rows.length>1
   const mode=many?'group':p.custom?'mine':['anchor','parcel','address'].includes(p.kind)?'area':p.estimate?'estimate':'published'
   const title=many?rows.length+' projects nearby':item.name
   const icon=L.divIcon({className:'streetPoint '+mode,iconSize:[36,36],html:'<span>'+(many?rows.length:'')+'</span>'})
   const marker=L.marker(pos,{icon,title,alt:title}).addTo(markers)
   marker.getElement().setAttribute('aria-label',title)
   marker.on('click',()=>{
    if(streetEdit||tools?.split(view,rows,point))return
    chooseStreet(item.id,false)
    if(many&&rows.some(a=>a.p.lat!==p.lat||a.p.lon!==p.lon)){
     const list=rows.map(a=>btn('streetPick:'+a.item.id,esc(a.item.name),'link')).join('')
     view.openPopup('<strong>Nearby projects</strong><br>'+list,pos,{maxHeight:125,maxWidth:220})
    }
   })
  }
 }
 const queue=()=>{if(!frame)frame=requestAnimationFrame(redraw)}
 view.on('moveend resize',queue)
 const observer=new ResizeObserver(()=>{if(street===view)view.invalidateSize({animate:false})})
 observer.observe(view.getContainer())
 view.once('unload',()=>{observer.disconnect();cancelAnimationFrame(frame)})
 redraw()
 if(j)chooseStreet(j.id,false);
 else if(streetRows.length){
  const first=streetRows.find(k=>k.id===sel)||streetRows[0];
  chooseStreet(first.id,false)
 }else $('#streetCard').innerHTML='<p>This selection has no confirmed or estimated points. Open a project to set your own pin.</p>';
 requestAnimationFrame(()=>street?.invalidateSize());
}
function chooseStreet(id,pan){
 const j=jobs[id],p=pointFor(j);
 streetPick=id;
 if(streetMarker){streetMarker.remove();streetMarker=null}
 streetEdit=false;
 if(p){
  streetMarker=L.circleMarker([p.lat,p.lon],{radius:13,weight:2.5,color:'#112839',fillOpacity:0,interactive:false}).addTo(street);
  if(pan){street.closePopup();street.setView([p.lat,p.lon],Math.max(16,street.getZoom()),{animate:false})}
 }
 const opt=streetRows.length>1?'<select aria-label="Select location" id="pickPlace">'+streetRows.map(k=>'<option value="'+k.id+'" '+(k.id===id?'selected':'')+'>'+esc(k.name)+' · '+esc(k.city)+'</option>').join('')+'</select>':'<h3>'+esc(j.name)+'</h3>';
 const shared=p?streetRows.filter(k=>k.id!==id&&pointFor(k).lat===p.lat&&pointFor(k).lon===p.lon):[];
 const other=shared.length?'<div class="sharedSite"><small>Same point</small>'+shared.map(k=>btn('streetPick:'+k.id,esc(k.name),'link')).join('')+'</div>':'';
 $('#streetCard').innerHTML=opt+other+'<p>'+esc(locationText(j))+'</p><b>'+pointKind(p)+'</b><p>'+(p?esc(p.note)+' · '+p.lat.toFixed(5)+', '+p.lon.toFixed(5):'Only the community is known. Tap Set pin to mark the site.')+'</p><div class="reachacts">'+btn('mapDetail:'+id,'Project details','btn primary')+openLocation(j)+(p?.source?sourceButton(p.source,'Pin source'):'')+'</div><div class="reachacts">'+btn('mapEdit:'+id,icon('MapPin',16)+(p?'Adjust pin':'Set pin'),'link')+(p?.custom?btn('clearPoint:'+id,'Remove my pin','link'):'')+'</div>';
 if($('#pickPlace'))$('#pickPlace').onchange=e=>chooseStreet(+e.target.value,true)
}
function startPin(j){
 streetEdit=true;if(streetMarker)streetMarker.remove();
 streetMarker=L.marker(street.getCenter(),{draggable:true,icon:L.divIcon({className:'dropPin',iconSize:[20,20]})}).addTo(street);
 street.on('click',e=>{if(streetEdit)streetMarker.setLatLng(e.latlng)});
 $('#streetCard').innerHTML='<h3>'+esc(j.name)+'</h3><p>'+esc(locationText(j))+'</p><p>Tap the map or drag the purple pin. The pin is private to your workspace.</p><div class="reachacts">'+btn('savePoint:'+j.id,'Save my pin','btn primary')+btn('streetPick:'+j.id,'Cancel','btn')+'</div>'
}
function savePoint(j){
 if(!streetEdit||streetPick!==j.id)return;
 const p=streetMarker.getLatLng();if(!Number.isFinite(p.lng)||!Number.isFinite(p.lat))return;
 (fieldState().pins??={})[j.id]={lat:p.lat,lon:p.lng,custom:true,note:'Marked by you'};
 persist();showStreet(j)
}
function applyLive(feed){
 if(!feed||!Array.isArray(feed.rows))return;
 feedState=feed;
 for(const change of feed.rows){
  const id=change.id,original=publicJobs[id];
  if(!cityAnchors[change.city]||(!original&&id!==publicJobs.length))continue;
  const [x,y]=cityAnchors[change.city];
  const item={...original,...change,x,y,team:[],phase:publicStages.indexOf(change.stage),dateIndex:monthIndex(change.date),trades:suggestions[change.type]||[]};
  if(change.changed&&records[id]&&change.scope!==records[id].scope){
   for(const field of ['units','area','value'])if(!Object.hasOwn(change,field))delete item[field]
  }
  publicJobs[id]=item;
  if(change.ref==='ZP2026-0039'&&publicJobs[250]?.ref==='ZP2024-0126'){
   item.related=[250];publicJobs[250].related=[id];
   item.relatedNote=publicJobs[250].relatedNote='The withdrawn 65-home proposal covered both parcels. The approved permit covers only 2298 Durant Avenue.'
  }
  if(change.contact){
   const prior=fieldData.people.find(p=>p.liveId===id);
   if(prior)Object.assign(prior,change.contact);
   else if(!teamFor(item).some(p=>p.name===change.contact.name&&p.phone===change.contact.phone&&p.email===change.contact.email))
    fieldData.people.unshift({...change.contact,ids:[id],liveId:id})
  }
  if(!sources.includes(item.publisher))sources.push(item.publisher);
  if(change.milestone&&!fieldData.dates.some(e=>e.ids.includes(id)&&e.event===change.milestone.event&&e.when===change.milestone.when))fieldData.dates.unshift({...change.milestone,ids:[id],source:change.milestone.source||change.source})
 }
 sources.sort();installAdditionalContacts();indexPeople();resetLedger();previousDeadlines="";refreshBidClock();
}
async function checkFeed(){
 try{
  const res=await fetch('/api/feed',{cache:'no-store'});
  if(res.status===401||res.status===403)return signedOut();
  if(!res.ok||!res.headers.get('content-type')?.includes('application/json'))throw Error();
  const data=await res.json();
  if(!feedState?.unavailable&&feedState?.revision===data.revision&&JSON.stringify(feedState?.flags)===JSON.stringify(data.flags))return;
  if(user&&(panel.open||document.activeElement?.matches('input,textarea,select'))){setTimeout(checkFeed,15000);return}
  const prev=feedState;applyLive(data);
  if(real&&user){const order=sort;sourceData();if(modes.includes(order))sort=order;if(prev!==data)retainResults()}
 }catch{const down=feedState?.unavailable;feedState={...(feedState||{}),unavailable:true};if(!down&&real&&user&&!panel.open&&!document.activeElement?.matches('input,textarea,select'))retainResults()}
}
