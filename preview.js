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
const link=(href,title)=>'<a href="'+esc(href)+'" rel="noreferrer noopener" target="_blank">'+esc(title)+ic('ExternalLink',16)+'</a>';
let data,mode='all',planCity='',planCount=0,saved=[],annual=false,groups=[],offset={x:0,y:0,z:1},expanded=false;
const dialog=$('dialog'),map=$('#map');
try{const v=JSON.parse(localStorage.getItem('tv-free-saves'));if(Array.isArray(v))saved=v}catch{}
function modal(title,body,k=''){
 dialog.className=k;
 dialog.innerHTML='<div class="bar"><h2 id="detailTitle">'+esc(title)+'</h2>'+button('close',ic('X',22),'square','Close')+'</div><div class="inside">'+body+'</div>';
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0
}
function plans(city='',localCount=0){
 planCity=city;planCount=localCount;
 const n=data.active-data.examples.length;
 modal('Terrivant Professional',(city?'<p class="places">'+esc(city)+'</p>':'')+
 '<h3>'+(localCount?localCount+' locked '+(localCount===1?'project':'projects')+' here':n.toLocaleString('en-US')+' more East Bay projects')+'</h3>'+
 '<p>Free access includes two complete project files. Professional covers all '+data.active+' active projects in '+data.regions.length+' communities.</p>'+
 '<ul>'+['Bid notices, awards and published contacts','Search by city, trade, project stage or deadline','Follow-ups, saved searches and CSV exports'].map(x=>'<li>'+ic('Check',17)+x+'</li>').join('')+'</ul>'+
 '<div class="period" role="group" aria-label="Pricing period">'+['Monthly','Annual'].map((v,i)=>button('period:'+i,v,!!i===annual?'on':'')).join('')+'</div><div class="price">'+(annual?'$490 <span>per year</span>':'$49 <span>per month</span>')+'</div>'+
 '<p class="muted">Proposed prices. Enrollment is closed, and no payment is required to use this preview.</p>'+button('close','Back to projects','primary wide'),'plans')
}
function sheet(j,keep=false){
 const r=data.examples[j],b=r.bids[0],state=bidState(b),old=dialog.scrollTop;
 const contact=b?.contact;
 modal(r.name,areaImage(r,true)+'<div class="line">'+ic('MapPin')+esc(r.address)+(r.address.includes(r.city)?'':', '+esc(r.city))+'</div><p>'+esc(r.scope)+'</p>'+
 (r.flag?'<p class="warn">'+esc(r.flag)+'</p>':'')+
 '<section class="evidence"><h3>'+esc(bidLabels[state])+'</h3>'+
 (b?'<div class="meta">'+esc(b.agency)+(b.ref?' &nbsp; / &nbsp; '+esc(b.ref):'')+'</div>'+bidSchedule(b).map(([t,d])=>'<div class="date"><span>'+t+'</span><b>'+bidDate(d)+'</b></div>').join('')+
 '<p>'+esc(b.note)+'</p><p class="muted">Checked '+bidDay(b.checked)+'. Review the latest addenda before pricing.</p>'+
 '<div class="links">'+link(b.source,'Official notice')+(b.detail&&b.detail!==b.source&&b.detail!==r.source?link(b.detail,'Supporting document'):'')+(b.addenda?link(b.addenda,'Bid documents'):'')+'</div>'+
 (state==='open'?button('calendar:'+j,ic('CalendarPlus')+'Save bid dates','outline'):''):'<p>No verified bid notice is on file.</p>')+'</section>'+
 (contact?bidPerson(contact,esc):'')+
 '<h3>Project record</h3><p>'+esc([r.publisher,r.date||'Undated',r.ref].filter(Boolean).join(' · '))+'</p>'+(b?.source===r.source?'':link(r.source,'Original source'))+
 '<p class="muted">Map pins show communities. The image illustrates the area and does not document site conditions.</p>'+button('save:'+j,ic(saved.includes(r.ref)?'BookmarkCheck':'Bookmark')+(saved.includes(r.ref)?'Saved on this device':'Save project'),'primary wide'),'details');
 if(keep)dialog.scrollTop=old
}
const matchRow=(r,q)=>[r.city,r.name,r.address,r.ref,r.type,r.publisher,r.scope].join(' ').toLowerCase().includes(q);
const showRow=(r,q)=>(mode==='all'||saved.includes(r.ref))&&matchRow(r,q);
const query=()=>$('#find').value.trim().toLowerCase();
const areasVisible=q=>mode==='all'?data.regions.filter(r=>r.city.toLowerCase().includes(q)):[];
function display(scroll=true){
 const q=query(),onlySaved=mode==='saved';
 const ex=data.examples.map((r,i)=>({...r,i})).filter(r=>showRow(r,q));
 const n=areasVisible(q).reduce((s,r)=>s+r.total-data.examples.filter(e=>e.city===r.city).length,0);
 $('.title h1').textContent=onlySaved?'Saved projects':q?'Search results':'East Bay projects';
 $('#count').innerHTML=onlySaved?ex.length+' saved on this device':ex.length+' free'+(n?'<span class="divide"></span>'+ic('lock',15)+n+' locked':'');
 $('#listtools').innerHTML=q||onlySaved?button('reset','Show all','textBtn'):button('about','How we verify','textBtn');
 $('#actions').innerHTML=button('saved',ic(onlySaved?'BookmarkCheck':'Bookmark',20)+'<span>Saved'+(saved.length?' ('+saved.length+')':'')+'</span>',onlySaved?'saved on':'saved','Saved projects')+
 (data.full?'<a href="/" class="return" aria-label="Workspace" title="Workspace">'+ic('PanelsTopLeft',20)+'<span>Workspace</span></a>':'')+button('plans','View plans','plan');
 $('.saved').setAttribute('aria-pressed',String(onlySaved));
 $('#results').innerHTML=ex.map(r=>{
  const b=r.bids[0],state=bidState(b),on=saved.includes(r.ref);
  const name=r.ref==='27-11815-C'?'Measure FF curb ramp repairs':r.name;
  return '<article data-site="'+r.i+'">'+button('show:'+r.i,areaImage(r,r.i===0)+
  '<span class="caption"><span class="placeName">'+esc(r.city)+'</span><span class="slash">/</span>'+esc(r.type)+'</span>'+
  '<strong>'+esc(name)+'</strong><span class="when '+state+'">'+ic(state==='open'?'Calendar':'FileText',17)+esc(state==='open'?'Bids due '+bidDate(b.due):bidLabels[state])+'</span>'+
  '<span class="agency">'+esc(r.publisher)+(b?'<span>Checked '+bidDay(b.checked)+'</span>':'')+'</span>','record')+
  button('save:'+r.i,ic(on?'BookmarkCheck':'Bookmark',20),'save'+(on?' marked':''),on?'Remove saved '+r.name:'Save '+r.name)+'</article>'
 }).join('')+(ex.length?'':'<p class="empty">'+(onlySaved&&!q?'Use the bookmark on a project to save it here.':n?'Only locked projects match this area.':'No projects match this search.')+'</p>')+
 (!onlySaved&&n?button('plans',ic('lock',22)+'<span><strong>'+n+' locked '+(n===1?'project':'projects')+'</strong><small>Explore Professional access</small></span>','locked'):'')+
 '<p class="foot">Locations are grouped by community. Check the original notice for changes before bidding.</p>';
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
 if(data&&(q||mode==='saved')){
  const picks=data.examples.filter(r=>showRow(r,q)).map(r=>r.city);
  const points=data.regions.filter(r=>picks.includes(r.city)||mode==='all'&&r.city.toLowerCase().includes(q)).map(r=>r.point);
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
 const left=areasVisible(q).map(r=>({...r,...locate(r.point),n:r.total-data.examples.filter(m=>m.city===r.city).length})).filter(r=>r.n).sort((a,b)=>b.n-a.n);
 groups=[];
 const occupied=markers.map(m=>[m.x,m.y]);
 // On wider maps leave room directly below the two free markers for labels.
 for(const [i,m] of markers.entries())occupied.push([m.x,m.y+(small&&i===1?-21:19)]);
 const candidates=[[0,0],[0,-44],[0,44],[59,0],[-59,0],[-54,-40],[54,40],[54,-40],[-54,40]];
 const bottom=H-(small?56:72);
 for(const r of left){
  if((offset.z>1||expanded||W/H<.76||W/H>2.12)&&(r.x<-30||r.x>W+30||r.y<-22||r.y>H+22))continue;
  const nearest=groups.slice().sort((a,b)=>Math.hypot(a.x-r.x,a.y-r.y)-Math.hypot(b.x-r.x,b.y-r.y))[0];
  const near=nearest&&Math.abs(nearest.x-r.x)<(small?76:92)&&Math.abs(nearest.y-r.y)<(small?48:61);
  const free=(x,y)=>!occupied.some(([u,v])=>Math.abs(u-x)<(small?59:63)&&Math.abs(v-y)<(small?37:41));
  const place=candidates.map(([dx,dy])=>[r.x+dx,r.y+dy]).find(([a,b])=>a>28&&a<W-28&&b>22&&b<H-23&&!(b>bottom&&a<(small?249:303))&&!(b<(small?197:221)&&a>W-(small?79:99))&&free(a,b));
  if(near||!place&&nearest){
   nearest.n+=r.n;nearest.cities.push(r.city);continue
  }
  const [x,y]=place||[Math.max(29,Math.min(W-29,r.x)),Math.max(23,Math.min(H-23,r.y))];
  groups.push({...r,x,y,cities:[r.city]});occupied.push([x,y])
 }
 const pos=(a,b)=>'style="left:'+Math.round(a)+'px;top:'+Math.round(b)+'px"';
 let html=markers.map(m=>'<button class="freepin" data-do="show:'+m.i+'" aria-label="'+esc(m.city)+' free project" '+pos(m.x,m.y)+'>'+ic('pin',38)+'</button>').join('');
 for(const [i,g] of groups.entries()){
  const label=g.cities.join(', ')+' · '+g.n+' locked';
  html+='<button class="lockpin" data-do="group:'+i+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" '+pos(g.x,g.y)+'>'+ic('lock',14)+g.n+'</button>'
 }
 const boxes=[...markers,...groups].map(({x:a,y:b})=>[a-27,b-18,a+27,b+18]);
 for(const g of [...markers,...groups.filter(x=>!markers.some(m=>m.city===x.city))]){
  const label=g.city+(g.cities?.length>1?' +'+(g.cities.length-1):'');
  const w=label.length*3.82+5;
  const sides=g.item?[[0,20],[0,-40],[-6,20],[6,20],[-6,-40],[6,-40]]:[[0,20],[0,-40]];
  for(const [dx,d] of sides){
   const a=g.x+dx,b=g.y+d;
   if(a<w||a+w>=W||b<3||b+18>=H||b>bottom-11&&a<290||b<(small?187:203)&&a+w>W-70||boxes.some(r=>a-w<r[2]&&a+w>r[0]&&b<r[3]&&b+18>r[1]))continue;
   boxes.push([a-w,b,a+w,b+18]);html+='<span class="place" '+pos(a,b)+'>'+esc(label)+'</span>';break
  }
 }
 $('#pins').innerHTML=html
}
let drag=null;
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
 constrain();draw()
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
 offset.x+=n.x-drag.x;offset.y+=n.y-drag.y;constrain();drag=n;draw()
});
for(const name of ['lostpointercapture','pointerup','pointercancel'])map.addEventListener(name,e=>{pointers.delete(e.pointerId);drag=gesture()});
map.addEventListener('wheel',e=>{
 if(!expanded&&map.clientWidth<610&&!e.ctrlKey)return;
 e.preventDefault();
 const rect=map.getBoundingClientRect();
 zoom(Math.exp(-Math.min(135,Math.max(-135,e.deltaY))*.0025),e.clientX-rect.left,e.clientY-rect.top)
},{passive:false});
const reset=()=>{offset={x:0,y:0,z:1};draw()};
function enlarge(){
 expanded=!expanded;
 document.body.classList.toggle('expandMap',expanded);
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
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&expanded&&!dialog.open)enlarge()});
document.addEventListener('click',e=>{
 const target=e.target.closest('[data-do]');if(!target||!data)return;
 const [a,k]=target.dataset.do.split(':'),i=Number(k);
 if(a==='plans')plans();
 if(a==='period'){annual=!!i;plans(planCity,planCount);dialog.querySelector('.on').focus()}
 if(a==='show')sheet(i);
 if(a==='save'){
  const r=data.examples[i];saved=saved.includes(r.ref)?saved.filter(x=>x!==r.ref):[...saved,r.ref];
  try{localStorage.setItem('tv-free-saves',JSON.stringify(saved))}catch{}
  display(false);if(dialog.open)sheet(i,true)
 }
 if(a==='calendar'){
  if(bidState(data.examples[i].bids[0])!=='open'){sheet(i,true);return}
  const url=URL.createObjectURL(new Blob([bidIcs(data.examples[i].bids[0])],{type:'text/calendar'})),el=document.createElement('a');el.href=url;el.download='Terrivant-dates.ics';el.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
 }
 if(a==='group')plans(groups[i].cities.join(' · '),groups[i].n);
 if(a==='about')modal('How we verify projects','<h3>Planning and bidding</h3><p>We match projects to public records using the address, project name and contract number. Planning approval alone does not establish an open bid.</p><h3>Deadlines</h3><p>Open calls need a sourced future deadline and a check within the last seven days. Mandatory visits and prequalification may restrict who can submit. Always check the latest addenda.</p><h3>Location and imagery</h3><p>Map markers represent communities. Lock counts combine nearby areas as you zoom out. Images are generated illustrations of the neighborhood or landscape, not survey photos.</p>');
 if(a==='close')dialog.close();
 if(a==='saved'||a==='reset'){
  mode=a==='saved'&&mode!=='saved'?'saved':'all';$('#find').value='';
  if(expanded)enlarge();reset();display();window.scrollTo(0,0)
 }
 if(a==='fit')reset();
 if(a==='zoom')zoom(i===1?1.36:1/1.36);
 if(a==='enlarge')enlarge()
});
$('#find').oninput=()=>{if(data){reset();display()}};
new ResizeObserver(()=>{if(data){constrain();draw()}}).observe(map);
async function init(){
 try{
  const res=await fetch('/preview.json',{cache:'no-store'});if(!res.ok)throw Error();
  const first=!data;
  data=await res.json();
  saved=saved.filter(ref=>data.examples.some(r=>r.ref===ref));
  if(first){
   $('.controls').innerHTML=button('zoom:1',ic('Plus',21),'square','Zoom in')+button('zoom:0',ic('Minus',21),'square','Zoom out')+button('fit',ic('fit',20),'square','Fit map');
   $('.mapView').innerHTML=button('enlarge',ic('expand',19),'square','Expand map');
   $('#searchbox').insertAdjacentHTML('afterbegin',ic('Search',19));
   $('.legendOpen').insertAdjacentHTML('afterbegin',ic('pin',18));
   $('.legendLock').insertAdjacentHTML('afterbegin',ic('lock',15))
  }
  display(first)
 }catch{$('#results').innerHTML='<p>Records could not load. <a href="/">Try again</a></p>'}
}
init();
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
setInterval(()=>{if(!document.hidden&&!dialog.open&&!$('#find').matches(':focus'))init()},300000);
