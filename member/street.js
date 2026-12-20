function showStreet(j){
 const rows=j?[j]:searchResults();
 streetPick=null;streetEdit=false;streetMarker=null;
 streetRows=rows.filter(k=>pointFor(k));
 if(street){street.remove();street=null}
 const pts=streetRows.map(k=>pointFor(k));
 const body='<div class="streetWrap"><div id="streetMap" aria-label="Street map"></div><div class="keymap"><span>Published</span><span>Estimated</span><span class="parcelKey">County / area</span><span>Yours</span></div><small id="tileNote" role="status"></small><div id="streetCard"></div></div>';
 sheet(j?'Site location':pts.length+' of '+rows.length+' mapped',body,'drawer streetDialog',!!j);
 if(j)$('#panelTitle').parentNode.querySelector('[data-act="back"]').dataset.act='mapDetail:'+j.id;
 street=L.map('streetMap',{zoomControl:true,attributionControl:true,preferCanvas:true});
 street.attributionControl.setPrefix(false);
 const base=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin',attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(street);
 let loaded=0;base.on('tileload',()=>{loaded++;if($('#tileNote'))$('#tileNote').textContent=''});
 base.on('tileerror',()=>{if(!loaded&&$('#tileNote'))$('#tileNote').textContent='Street tiles unavailable. Use the project’s address link.'});
 if(pts.length)street.fitBounds(pts.map(p=>[p.lat,p.lon]),{maxZoom:j?16:14,padding:[26,26]});
 else if(j)street.setView([38.175-j.y/2500,(j.x-1080)/2000-122],12);
 else street.setView([37.88,-122.09],9);
 const byPosition=new Map();
 for(const item of streetRows){
  const p=pointFor(item),key=p.lat+','+p.lon;
  if(!byPosition.has(key))byPosition.set(key,[]);
  byPosition.get(key).push(item)
 }
 for(const group of byPosition.values()){
  const item=group[0],p=pointFor(item);
  const marker=L.circleMarker([p.lat,p.lon],{radius:j||group.length>1?10:7,weight:2,color:'#fff',fillColor:p.custom?'#8651bd':['anchor','parcel','address'].includes(p.kind)?'#ad5700':p.estimate?'#205a99':'#008065',fillOpacity:.98}).addTo(street);
  marker.bindTooltip(group.length>1?group.length+' records at this point':esc(item.name));marker.on('click',()=>{if(!streetEdit)chooseStreet(item.id,false)})
 }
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
  if(pan)street.setView([p.lat,p.lon],16)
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
