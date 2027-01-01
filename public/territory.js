// Coordinates stay in this browser. All route distances use community reference points.
function insideTerritory([y,x],points){
 let inside=false
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const [ay,ax]=points[i],[by,bx]=points[j]
  if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside
 }
 return inside
}
function driveDistance(origin,destination){
 const start=roadMiles.cities.findIndex(x=>x.toLowerCase()===origin.trim().toLowerCase())
 return roadMiles.mi[start]?.[roadMiles.cities.indexOf(destination)]??Infinity
}
function mapTerritory(mapView,notify){
 const key='terrivant.service.v1.'+(data.owner||'guest')
 let list=[],points=[],drawing=false,shape
 const select=$('#savedAreas'),help=$('#geoHint'),name=$('#areaName')
 const populate=()=>{
  select.replaceChildren(new Option('Saved searches',''),...list.map((o,i)=>new Option(o.name,String(i))))
  $('#deleteArea').disabled=true
 }
 try{
  const raw=JSON.parse(localStorage.getItem(key)||'[]')
  if(Array.isArray(raw))list=raw.filter(o=>typeof o?.name==='string'&&typeof o.origin==='string'&&Array.isArray(o.points)&&o.points.length<=60&&o.points.every(x=>Array.isArray(x)&&x.length===2&&x.every(Number.isFinite))).slice(0,15)
 }catch{}
 populate()
 const draw=()=>{
  if(shape)shape.remove()
  if(points.length)shape=(points.length>=3?L.polygon:L.polyline)(points,{interactive:false,color:'#185e64',weight:3,fillOpacity:.1}).addTo(mapView)
  if(points.length===1){shape.remove();shape=L.circleMarker(points[0],{radius:5,interactive:false,color:'#185e64'}).addTo(mapView)}
  $('#startDraw').textContent=drawing?'Finish area':'Draw area'
  $('#startDraw').setAttribute('aria-pressed',String(drawing))
  $('#undoArea').hidden=!drawing
  $('#clearArea').hidden=!(drawing||points.length)
  $('#saveArea').disabled=drawing
  if(mapView){
   mapView.getContainer().classList.toggle('drawing',drawing)
   if(drawing)mapView.doubleClickZoom?.disable()
   else mapView.doubleClickZoom?.enable()
  }
  help.textContent=drawing?'Tap at least three boundary points, then finish. '+points.length+' selected.':points.length?'Boundary applied. Community counts use town centers. Project pins use mapped sites.':''
 }
 mapView?.on('click',e=>{
  if(!drawing||points.length>=60)return
  points.push([e.latlng.lat,e.latlng.lng]);draw()
 })
 $('#startDraw').disabled=!mapView
 $('#startDraw').onclick=()=>{
  if(drawing&&points.length<3){help.textContent='Add at least three points or clear the area.';return}
  if(!drawing)points=[]
  drawing=!drawing;draw();notify(false)
 }
 $('#undoArea').onclick=()=>{points.pop();draw()}
 $('#clearArea').onclick=()=>{points=[];drawing=false;draw();notify(false)}
 $('#saveArea').onclick=()=>{
  if(drawing){help.textContent='Finish or clear the boundary before saving.';return}
  const origin=$('#radius input').value.trim(),method=$('#measure').value
  if(origin&&(!pointAt(origin)||method==='drive'&&!Number.isFinite(driveDistance(origin,origin)))){help.textContent='Choose a community for driving distance or use straight-line miles.';return}
  const label=name.value.trim()
  if(!label){help.textContent='Name this area to save it.';name.focus();return}
  if(list.some(s=>s.name===label)){help.textContent='Use another name or delete the earlier search.';return}
  if(list.length>=15){help.textContent='Remove a saved search before adding another.';return}
  const value={name:label,points:points.slice(),origin,method,rad:$('#distance').value}
  try{localStorage.setItem(key,JSON.stringify([value,...list]))}catch{help.textContent='Browser storage is unavailable.';return}
  list.unshift(value);populate();select.value='0';$('#deleteArea').disabled=false
  help.textContent='Geographic search saved on this device.';name.value=''
  notify(false)
 }
 $('#deleteArea').onclick=()=>{
  if(!select.value)return
  const kept=list.filter((_,i)=>i!==+select.value)
  try{localStorage.setItem(key,JSON.stringify(kept))}catch{help.textContent='Browser storage is unavailable.';return}
  list=kept;populate();help.textContent='Search removed.'
 }
 select.onchange=()=>{
  $('#deleteArea').disabled=!select.value
  if(!select.value)return
  const v=list[+select.value];drawing=false;points=v.points.slice()
  $('#radius input').value=v.origin;$('#measure').value=v.method;$('#distance').value=v.rad
  draw();notify(true)
  if(mapView&&points.length)mapView.fitBounds(points,{padding:[20,20],maxZoom:16})
 }
 draw()
 return {includes:pos=>drawing||!points.length||insideTerritory(pos,points),drawing:()=>drawing}
}
