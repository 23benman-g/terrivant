const $=s=>document.querySelector(s);
const app=$('#app'), panel=$('#panel'),popup=$('#popup');
const icon=(k,size=19,more='')=>'<svg class="ic '+more+'" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[k]||'')+'</svg>';
const esc=s=>String(s??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const money=v=>'$'+(+v.toFixed(1))+'M';
const ageText=j=>j.age<24?j.age+'h ago':Math.floor(j.age/24)+'d ago';
const photo=j=>real?publicPhoto(j):'<span class="pic"><span><img alt="" src="assets/projects.webp" style="left:-'+(j.id%4*100)+'%;top:-'+Math.floor(j.id/4)*100+'%"></span></span>';
const brand='<span class="brand"><img class="brandmark" src="assets/wordmark-light.svg?v=coastal2" alt="Terrivant" width="166" height="29"></span>';
const stage=j=>'<span class="badge b'+j.phase+'">'+phases[j.phase]+'</span>';
const btn=(a,body,cl='',attr='')=>'<button class="'+cl+'" data-act="'+a+'" '+attr+'>'+body+'</button>';
const ib=(a,k,label,cls='',n=20)=>btn(a,icon(k,n),'square '+cls,'aria-label="'+esc(label)+'" title="'+esc(label)+'"');
const avatar=(name,cl='')=>'<span class="ava '+cl+'">'+esc(name.trim().split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase())+'</span>';
const mem={uid:null,accounts:[],resume:true};
let user=null, page='explore', q={}, sort='Newest', view='Split', mobile=innerWidth<800, sel=undefined, stageFilter='All', directoryQ='',dirFilter='All';
let detailId=null, hist=[], timeout, pane=null, mapStyle='Light',detailTab='Overview',sideScroll=0,locked=false, renderedMobile=mobile;

const navs=[['explore','Compass','Explore'],['saved','Bookmark','Saved'],['pipeline','Columns3','Pipeline'],['directory','ContactRound','Directory'],['insights','ChartNoAxesCombined','Insights'],['account','CircleUserRound','Account']];
let types,trades,categories,fields,modes;
const names={calendar:'Bid calendar',tenders:'Bid register',checks:'Source review',explore:'Project explorer',saved:'Saved projects',pipeline:'Pipeline',directory:'Directory',insights:'Market insights',account:'Preferences',alerts:'Updates',searches:'Saved searches',subscription:'Subscription'};
const onMap=()=>['explore','saved'].includes(page);
function say(s){clearTimeout(timeout);let t=$('#toast');t.textContent=s;t.classList.add('on');timeout=setTimeout(()=>t.classList.remove('on'),2600)}
// Apply the same predicate to community counts, site pins, results and exports.
const mapLayers=[
 {title:'All projects',icon:'Map',hint:'Keep the current search and other filters.'},
 {title:'Early opportunities',icon:'DraftingCompass',hint:'Planned, proposed or in review, before a bid notice.',test:j=>['Proposed','Planned','In review'].includes(j.stage)&&bidList(j).every(b=>b.kind==='forecast')},
 {title:'Open bids',icon:'CalendarClock',hint:'Current public calls with a future submission date.',test:j=>bidList(j).some(b=>bidState(b)==='open')},
 {title:'Restricted calls',icon:'ClipboardCheck',hint:'Eligibility limits, mandatory visits or qualifications.',test:j=>bidList(j).some(b=>['restricted','qualification'].includes(bidState(b)))},
 {title:'Recent changes',icon:'Activity',hint:'Project or procurement changes in the past seven days.',test:j=>changedThisWeek().has(j.id)},
 {title:'Bid contacts',icon:'PhoneCall',hint:'A published phone or email, including past bids.',test:j=>bidList(j).some(hasBidContact)},
 {title:'In construction',icon:'Construction',hint:'Construction is the latest reported stage.',test:j=>j.stage==='Construction'},
 {title:'Saved projects',icon:'Bookmark',hint:'Active projects saved in this workspace.',test:j=>isSaved(j)}
];
let recentSet,changeList,changeMinute;
function changedThisWeek(){
 const now=Date.now(),minute=Math.floor(now/60000);
 if(!recentSet||changeList!==feedState?.checks||changeMinute!==minute){
  changeList=feedState?.checks;changeMinute=minute;
  recentSet=new Set((changeList||[]).filter(c=>Date.parse(c.at)<=now&&now-Date.parse(c.at)<604800000)
   .flatMap(c=>[...(c.changed||[]),...(c.bidChanges||[])]))
 }
 return recentSet
}
const layerRule=title=>mapLayers.find(layer=>layer.title===title);
function layerSheet(){
 const rows=searchResults({...q,layer:''});
 const items=mapLayers.map((opt,i)=>{
  const n=i?rows.filter(j=>j.stage!=='Closed'&&opt.test(j)).length:rows.length;
  const chosen=i?opt.title===q.layer:!q.layer;
  return btn('chooseLayer:'+i,icon(opt.icon,20)+'<span>'+opt.title+'<small>'+opt.hint+'</small></span><strong>'+n+'</strong>'+icon(chosen?'Check':'ChevronRight',17),'chooseLayer','aria-pressed="'+chosen+'"')
 }).join('');
 const styles=['Light','Blueprint'].map((name,i)=>btn('layer:'+i,name,'btn','aria-pressed="'+(mapStyle===name)+'"')).join('');
 sheet('Map layers','<div class="pad layerMenu"><p class="muted">Choose a layer to filter projects and pins together. Map markers group nearby communities.</p>'+items+
 '<h3>Map appearance</h3><div class="appearance">'+styles+btn('layer:2',showLabels?'Hide place names':'Show place names','btn')+'</div></div>')
}
function openMapLink(){
 const params=new URL(location.href).searchParams;
 const key=params.get('layer'),city=params.get('city');
 const index=['all','early','bids','restricted','changes','contacts','construction','saved'].indexOf(key);
 if(index<0&&!communityNames.includes(city))return;
 q={};sort=modes[0];
 if(index>0)q.layer=mapLayers[index].title;
 if(index===2||index===3)sort='Bid deadline';
 if(communityNames.includes(city))q.region=city;
}
function searchResults(query=q,subset=page==='saved'){
 const layerTest=layerRule(query.layer)?.test;
 const list=jobs.filter(j=>(!layerTest||j.stage!=='Closed'&&layerTest(j))&&(!subset||user.saved.includes(j.id))&&(!real||(bidMatch(j,query.bid)&&qualityMatch(j,query.quality)&&fieldFilter(j,query)&&(j.stage!=='Closed'||subset||query.stage==='Closed'||!!query.quality||query.access==='Updated records'||!!query.search||!!query.publisher)))&&
 (!query.search||matchesProject(j,query.search))&&
 (!query.region||j.city===query.region||j.county+' County'===query.region)&&
 (!query.type||j.type===query.type)&&(!query.stage||phases[j.phase]===query.stage)&&
 (!query.value||categories.value[j.value<10?0:j.value<25?1:j.value<50?2:3]===query.value)&&
 (!query.trade||j.trades.includes(query.trade)||(real&&mentionedTrades(j).includes(query.trade)))&&
 (!query.publisher||query.publisher===j.publisher)&&
 (!query.period||recordPeriod(j)===query.period)&&
 (!query.progress||j.stage!=='Closed'&&(query.progress==='Construction')===(j.stage==='Construction'))&&
 (!query.updated||j.age<=24*(1+categories.updated.indexOf(query.updated))));
 if(real&&sort==='City')return list.sort((a,b)=>a.city.localeCompare(b.city)||a.name.localeCompare(b.name));
 if(real&&sort==='Contacts first'){
  const rank=new Map(list.map(j=>[j,bidList(j).some(b=>b.contact)?3:teamFor(j).some(p=>!p.historic&&(p.email||p.phone))?2:teamFor(j).length?1:0]));
  return list.sort((a,b)=>rank.get(b)-rank.get(a)||b.dateIndex-a.dateIndex||a.name.localeCompare(b.name))
 }
 if(real&&sort==='Bid deadline'){
  const ranks=new Map(list.map(j=>[j,bidRank(j)]));
  return list.sort((a,b)=>ranks.get(a)-ranks.get(b)||a.name.localeCompare(b.name))
 }
 if(real&&sort==='Recently reviewed')return list.sort((a,b)=>reviewTime(b)-reviewTime(a)||b.dateIndex-a.dateIndex||a.name.localeCompare(b.name));
 if(real&&sort==='Best fit')return byFit(list);
 return list.sort((a,b)=>sort==='Highest value'?b.value-a.value:sort==='Largest area'?(b.area||0)-(a.area||0):sort==='Name'?a.name.localeCompare(b.name):sort==='Most homes'?(b.units||0)-(a.units||0):real?b.dateIndex-a.dateIndex||a.name.localeCompare(b.name):a.age-b.age)
}
function noticeList(){return (user.digest?user.searches.map((s,i)=>({id:100+i,title:s.label,desc:searchResults(s.query,false).length+' matching projects in your saved search.',dest:'load:'+i})):[]).concat(publicInbox())}
const unread=()=>noticeList().filter(n=>!user.seen.includes(n.id)).length;
const bell=()=>ib('go:alerts','Bell','Updates, '+unread()+' unread',unread()?'bell unread':'bell',21);
const isSaved=j=>user.saved.includes(j.id);
const bookmark=(j,cl='')=>ib('star:'+j.id,'Bookmark',(isSaved(j)?'Unsave ':'Save ')+j.name,'bookmark '+cl+(isSaved(j)?' marked':''),19);
const mastLogo=brand.replace('wordmark-light.svg?v=coastal2','wordmark.svg?v=coastal2');
function side(){
 return '<aside>'+btn('go:explore',brand,'brandbt','aria-label="Terrivant home"')+'<div class="workspace"><span class="worklabel">WORKSPACE</span><a class="nav" href="/find-work" title="Find Work" aria-label="Find Work">'+icon('HardHat',20)+'Find Work</a>'+
 navs.slice(0,5).map(([id,k,n])=>btn('go:'+id,icon(k,20)+n+(id==='saved'?'<span class="count" id="scount">'+user.saved.length+'</span>':''),'nav '+(page===id?'chosen':''),page===id?'aria-current="page"':'')).join('')+
 '<a class="nav" title="Team workspace" aria-label="Team workspace" href="/team">'+icon('Users',20)+'Team workspace</a><div class="sep"></div><div class="worklabel row">SAVED SEARCHES'+ib('go:searches','Settings2','Manage saved searches','smanage',16)+'</div>'+
 user.searches.slice(0,3).map((s,i)=>btn('load:'+i,icon('Search',16)+'<span class="ell">'+esc(s.label)+'</span>','nav ssearch')).join('')+btn('allsearch',icon('CirclePlus',16)+'New search','nav ssearch add')+'</div>'+
 '<div class="bottomside"><a class="nav freeLink" href="/">'+icon('Map',19)+'Free preview</a><a class="nav freeLink" href="/account">'+icon('CreditCard')+'Billing &amp; alerts</a>'+btn('go:account',icon('Settings')+'Preferences','nav '+(page==='account'?'chosen':''))+
 btn('go:account',avatar(user.name)+'<span class="al"><strong class="ell">'+esc(user.name)+'</strong><small class="ell">'+esc(user.company)+'</small></span>'+icon('ChevronsUpDown',16),'userline')+'</div></aside>'
}
function navbar(){return '<nav class="bottom">'+navs.filter(x=>x[0]!=='insights').map(([id,k,n])=>btn('go:'+id,icon(k,21)+n,'tab '+(page===id?'live':''),page===id?'aria-current="page"':'')).join('')+'</nav>'}
function head(){
 return '<header class="mast">'+deskMenu()+'<div class="desktop titleline"><h1>'+names[page]+'</h1>'+modeButton()+'</div>'+
 '<div class="mobile titleline">'+(page==='explore'?btn('go:explore',mastLogo,'brandbt'):'<h1>'+names[page]+'</h1>')+(page==='explore'?modeButton():'')+'</div>'+
 '<div class="row headerActions"><a href="/find-work" class="mobile mobileWork">Find Work</a>'+(real?newsButton():'')+ '<a class="btn quickphone" href="/signals">'+icon('Activity',18)+'Bid watch</a>' +(onMap()?'<span class="desktop">'+btn('csv',icon('Download',17)+'Export','btn')+'</span>':'')+(page==='alerts'?'':bell())+btn('go:account',avatar(user.name),'mobile avatarbutton','aria-label="Account"')+'</div></header>'
}
function searchbar(id,ph,val){return '<label class="finder">'+icon('Search',19)+'<input type="search" autocomplete="off" aria-label="'+ph+'" id="'+id+'" maxlength="280" placeholder="'+ph+'" value="'+esc(val||'')+'">'+(!mobile&&!val?'<kbd>/</kbd>':'')+'</label>'}
function toolbar(){const n=Object.keys(q).filter(k=>q[k]&&k!=='search'&&k!=='quality').length;return '<div class="toolbar">'+searchbar('search',real?(mobile?'Search projects':'Search projects, addresses, permits or firms'):'Search projects, cities…',q.search)+
 btn('filters',icon('SlidersHorizontal',18)+(n?'Filters ('+n+')':'Filters'),'btn mobiFilter '+(n?'on':''),'aria-label="Filters"')+
 '<div class="subtools">'+['region','type','stage'].map(k=>btn('filter:'+k,(k==='region'?icon('MapPin',17):'')+'<span class="ell">'+esc(q[k]||(k==='region'?'East Bay, CA':fields[k]))+'</span>'+icon('ChevronDown',15),'btn '+(q[k]?'on':'')+' '+k)).join('')+
 btn('filters',icon('SlidersHorizontal',17)+(n?'Filters ('+n+')':'Filters'),'btn more '+(n?'on':''))+'</div>'+
 btn('saveSearch',icon('BookmarkPlus',18)+'<span>Save search</span>','btn primary saveS','aria-label="Save search" title="Save search"')+'</div>'}
function card(j){return publicCard(j)}
function viewSwitch(){return '<div class="switcher">'+[['List','List'],['Split','Columns2'],['Map','Map']].map(([k,i])=>btn('view:'+k,icon(i,16)+(k==='Split'&&mobile?'Both':k),view===k?'toggled':'','aria-pressed="'+(view===k)+'"')).join('')+'</div>'}
const empty=(iconName,title,body,a='',act='')=>'<div class="empty">'+icon(iconName,30)+'<h3>'+title+'</h3><p>'+body+'</p>'+(act?btn(act,a,'btn'):'')+'</div>';
function resultsBar(list){return '<div class="resbar"><div class="resn"><b>'+list.length+' project'+(list.length!==1?'s':'')+'</b>'+((Object.keys(q).filter(k=>q[k]).length)?btn('clear','Clear','link reset'):'')+'</div>'+btn('sort',icon('ArrowDownUp',15)+sort+icon('ChevronDown',14),'subbtn sort')+viewSwitch()+'</div>'+cityResultTag()+tailoredNote()}
let displayedRows=[];
function explorer(){
 let list=displayedRows=searchResults();if(!list.some(j=>j.id===sel))sel=real?undefined:list[0]?.id;
 return '<div class="work v'+view+'">'+(view==='List'?'':mapHTML())+'<section class="sideResults">'+resultsBar(list)+'<div class="cards scroller">'+firstBatch(list)+'</div></section></div>'
}
function nothing(){
 if(real&&!q.search&&page==='explore'&&Object.values(q).filter(Boolean).length===1&&q.quality==='For you')
  return empty('Search','No recent matches','Try a wider service area or look at projects already in construction.','Change trade preferences','editWatch');
 return page==='saved'&&!user.saved.length?empty('Bookmark','Save your first lead','Bookmark projects in Explore to keep them here.','Explore projects','go:explore'):empty('SearchX','No projects found','Try another city, stage or trade.','Clear filters','clear')}
function refreshResults(){
 const list=displayedRows=searchResults(); if(!list.some(j=>j.id===sel))sel=real?undefined:list[0]?.id;
 $('.sideResults').innerHTML=resultsBar(list)+'<div class="cards scroller">'+firstBatch(list)+'</div>';
 watchResults();
 if($('.pins')){$('#peek').replaceChildren();drawPins(true);if(!real&&list.length===1)centerJob(list[0]);else fitMap()}
}
function mapHTML(){return '<section id="map" class="'+(mapStyle==='Blueprint'?'blueprint':'')+'" aria-label="East Bay project map"><div class="land"></div><div class="pins"></div><div class="mapTools">'+ib('fit','Scan','Fit all projects')+'<div>'+ib('zoomin','Plus','Zoom in')+ib('zoomout','Minus','Zoom out')+'</div></div><div class="legend">'+btn('layers',icon('Layers',17)+'<span>'+esc(q.layer||'Layers')+'</span>','mapbtn layerToggle'+(q.layer?' set':''),'aria-haspopup="dialog" aria-label="Map layers'+(q.layer?', '+esc(q.layer):'')+'"')+(real?btn('street:-1',icon('MapPinned',17)+'Site pins','mapbtn sitesBtn'):'')+'</div><span class="mapnotice">'+(real?'Projects by community':'Illustrative map')+'</span><div id="peek"></div></section>'}
let camera={x:866,y:860,z:1}, mapWidth=0,mapHeight=0, labelMode='Value', timers=[], touches=new Map(), moving=false;
const cap=(v,l,h)=>Math.max(l,Math.min(h,v));
function fitMap(){if(real)return fitRegion();
 const m=$('#map');if(!m)return;
 let list=searchResults(); if(!list.length)list=jobs;
 const bounds=a=>[Math.min(...a),Math.max(...a)], [x1,x2]=bounds(list.map(j=>j.x)),[y1,y2]=bounds(list.map(j=>j.y));
 const w=m.clientWidth,h=m.clientHeight;
 if(mobile&&view==='Split'&&list.length>5){
   camera={x:833,y:770,z:Math.max(w/1460,Math.min(w/827,h/530))};
 } else {
   camera={x:(x1+x2)/2+15,y:(y1+y2)/2-4,z:Math.min((w-105)/Math.max(1,x2-x1),(h-112)/Math.max(1,y2-y1),list.length<3?1.4:1.22)};
 }
 drawMap()
}
function centerJob(j){if(!$('#map'))return;camera.x=j.x;camera.y=j.y;drawMap()}
function drawPins(fitting=false){
 const node=$('.pins');if(!node)return;
 if(view==='Map'&&!displayedRows.length)$('#peek').innerHTML='<div class="noPins">'+nothing()+'</div>';
 if(real){communityList(displayedRows);if(!fitting)drawMap();return}
 node.innerHTML=searchResults().map(j=>btn('pin:'+j.id,labelMode==='Value'?money(j.value):icon('Building2',15),'pin '+(sel===j.id?'hit':''),'data-id="'+j.id+'" aria-label="'+esc(j.name)+', '+money(j.value)+'" title="'+esc(j.name)+'"')).join('');
 drawMap()
}
function drawMap(){if(real)return drawRegion();
 const m=$('#map');if(!m)return;
 mapWidth=m.clientWidth;mapHeight=m.clientHeight;
 const w=mapWidth/2,h=mapHeight/2,z=camera.z=cap(camera.z,Math.max(mapWidth/1500,mapHeight/1500,.42),2.18);
 camera.x=cap(camera.x,w/z,1500-w/z); camera.y=cap(camera.y,h/z,1500-h/z);
 const left=w-camera.x*z,top=h-camera.y*z;
 $('.land').style.transform='translate3d('+left+'px,'+top+'px,0) scale('+z+')';
 let points=[];
 for(const pin of [...m.querySelectorAll('.pin')].sort((a,b)=>(+b.dataset.id===sel)-(+a.dataset.id===sel))){
   const j=jobs[+pin.dataset.id];let x=left+j.x*z,y=top+j.y*z;
   const half=pin.offsetWidth/2, dy=mobile?30:35;
   for(let t=0;t<5;t++){
     const clash=points.find(pt=>Math.abs(x-pt.x)<half+pt.half+3&&Math.abs(y-pt.y)<dy);
     if(!clash)break;
     const dx=half+clash.half+4-Math.abs(x-clash.x);
     if(dx<16&&x+(x<clash.x?-dx:dx)>half&&x+(x<clash.x?-dx:dx)<mapWidth-half)x+=x<clash.x?-dx:dx;
     else y=clash.y+(y<clash.y?-dy:dy);
   }
   points.push({x,y,half});
   pin.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0) translate(-50%,-115%)';
 }
}
let mapFrame=0;
function scheduleMap(){
 if(!mapFrame)mapFrame=requestAnimationFrame(()=>{mapFrame=0;if($('#map'))drawMap()})
}
function zoomBy(factor,x=mapWidth/2,y=mapHeight/2,defer=false){
 const min=Math.max(.11,Math.min(Math.max(mapWidth/2280,mapHeight/2050),(mapWidth-64)/1540,(mapHeight-63)/1253))
 const old=camera.z, next=cap(old*factor,real?min:Math.max(mapWidth/1500,mapHeight/1500,.42),real?5:2.18);
 camera.x+=(x-mapWidth/2)*(1/old-1/next);
 camera.y+=(y-mapHeight/2)*(1/old-1/next);
 camera.z=next;if(!defer)scheduleMap()
}
function bindMap(fit=true){
 touches.clear();moving=false;const m=$('#map');if(!m)return;drawPins(fit);if(fit)fitMap();
 if(real&&window.TerrivantMap){
  window.TerrivantMap.gestures(m,{
   move(dx,dy){
    if(!m.isConnected)return
    camera.x-=dx/camera.z;camera.y-=dy/camera.z;scheduleMap()
   },
   scale(f,x,y){if(m.isConnected)zoomBy(f,x,y)},
   fit(){fitRegion(true)}
  })
  return
 }
 let last=null,span=0;
 const geo=()=>{const a=[...touches.values()],p=a[0],b=a[1]||p;return {x:(p.x+b.x)/2,y:(p.y+b.y)/2,d:Math.hypot(p.x-b.x,p.y-b.y)}};
 m.onpointerdown=e=>{if(e.target.closest('button,#peek,.mapTools')||e.button!==0)return;m.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY});last=geo();moving=false};
 m.onpointermove=e=>{if(!touches.has(e.pointerId))return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});const n=geo();if(!last){last=n;return}
   if(last.d&&n.d){let r=m.getBoundingClientRect();zoomBy(n.d/last.d,n.x-r.left,n.y-r.top,true)}
   camera.x-=(n.x-last.x)/camera.z;camera.y-=(n.y-last.y)/camera.z;last=n;moving=true;scheduleMap()};
 m.onpointercancel=m.onpointerup=e=>{touches.delete(e.pointerId);last=touches.size?geo():null;};
 m.onwheel=e=>{e.preventDefault();const r=m.getBoundingClientRect();zoomBy(e.deltaY>0?.91:1.1,e.clientX-r.left,e.clientY-r.top)};
}
function selectJob(id,peek){
 const previous=sel;sel=id;markCity();document.querySelectorAll('.pin').forEach(p=>p.classList.toggle('hit',+p.dataset.id===id));
 if(previous!==id){
  $('.cards .card.sel')?.classList.remove('sel');
  $('.cards .card[data-id="'+id+'"]')?.classList.add('sel')
 }
 const c=$('.cards .sel');if(peek&&c&&view!=='Map'){c.scrollIntoView({block:'nearest',behavior:'smooth'})}
 if(peek&&$('#peek')){if(mobile&&view==='Split'){return}$('#peek').innerHTML=card(jobs[sel])+ib('unpeek','X','Close map card','hidePeek',15)}
}
function navTo(where){
 if(['calendar','tenders','checks'].includes(where)){deskTerm='';deskFilter='';deskLimit=45}

 if(where!==page){q={};sort=modes[0];sel=undefined;directoryQ='';dirFilter='All';stageFilter='All';view='Split';if(where==='explore')initialView()}
 closePanel();page=where;render()
}
let batchObserver;
function watchResults(){
 batchObserver?.disconnect();
 const root=$('.cards'),more=root?.querySelector('.nextCards');
 if(!more||!real||!('IntersectionObserver' in window))return;
 const watcher=batchObserver=new IntersectionObserver(entries=>{
  if(watcher!==batchObserver||!more.isConnected||!entries.some(e=>e.isIntersecting)||document.activeElement===more)return;
  if(root.scrollTop>0)appendResults(more,Number(more.dataset.act.split(':')[1]))
 },{root,rootMargin:'0px 0px 420px 0px'});
 watcher.observe(more)
}
function appendResults(el,i){
 if(!el.isConnected)return;
 const rows=displayedRows.slice(i,i+36);
 el.outerHTML=rows.map(card).join('')+moreCards(i+rows.length,displayedRows.length);
 watchResults()
}
function retainResults(fit=false){
 const list=$('.cards');
 const top=list?.scrollTop||0;
 const count=list?.querySelectorAll('.card').length||0;
 const edge=list?.getBoundingClientRect().top;
 const focus=top?Array.from(list.querySelectorAll('.card')).find(c=>c.getBoundingClientRect().bottom>edge):null;
 const offset=focus?focus.getBoundingClientRect().top-list.getBoundingClientRect().top:0;
 render(fit);
 const next=$('.cards');
 if(!next||!top)return;
 const i=focus?displayedRows.findIndex(j=>j.id===+focus.dataset.id):-1;
 const end=Math.min(displayedRows.length,Math.max(count,i+1));
 if(end>next.querySelectorAll('.card').length)next.innerHTML=displayedRows.slice(0,end).map(card).join('')+moreCards(end,displayedRows.length);
 const target=i>=0?next.querySelectorAll('.card')[i]:null;
 next.scrollTop=target?target.getBoundingClientRect().top-next.getBoundingClientRect().top-offset:top;
 watchResults()
}
function render(reset=true){
 popup.replaceChildren();
 document.title='Terrivant · '+(names[page]||'Workspace');
 document.body.classList.toggle('compactView',!!user?.compact);
 if(mem.resume&&cloud.phase==='loading'){app.innerHTML='<section class="entry"><div>'+brand+'<p role="status">Opening your private workspace…</p></div></section>';return}
 if(!user){app.innerHTML='<section class="entry"><div>'+brand+'<h1>Workspace unavailable</h1><p>Check your connection and try again.</p>'+btn('reloadProfile','Retry','btn primary')+' <a class="btn" href="/account">View account</a></div></section>';return}
 const contents=onMap()?toolbar()+evidenceBar()+explorer():'<section class="scroller content">'+({pipeline,directory,account,insights,alerts,searches,...(real?{checks:deskPage,tenders:deskPage,calendar:deskPage}:{})}[page]||account)()+'</section>';
 app.innerHTML=side()+'<main>'+head()+(privateUser()?'<button id="cloudProblem" class="cloudAlert" data-act="recover" hidden>Changes are waiting to sync. Review options.</button>':'')+contents+'</main>'+navbar();
 reflectCloud();bindMap(reset);watchResults();
 const tab=$('.content .scrolltabs button.active');
 if(tab)tab.parentNode.scrollLeft=Math.max(0,tab.offsetLeft-tab.parentNode.offsetLeft-30)
}


// Shared controls and workspace pages
const block=(title,inside,cls='')=>'<div class="block '+cls+'"><h2>'+title+'</h2>'+inside+'</div>';
const label=(a,b)=>'<div class="kv"><span>'+a+'</span><strong>'+b+'</strong></div>';
const line=(a,k,title,body='',tail=icon('ChevronRight',17))=>btn(a,'<span class="tile">'+icon(k,20)+'</span><span class="al"><b>'+title+'</b>'+(body?'<small>'+body+'</small>':'')+'</span>'+tail,'line');
const goBack=()=>ib('back','ChevronLeft','Back');
function total(list){if(real)return list.length+' '+(list.length===1?'project':'projects');return money(list.reduce((n,j)=>n+j.value,0))}
function breakdown(list){return list.length+' project'+(list.length!==1?'s':'')+' · '+total(list)+' est. value'}
function shortJob(j){return btn('job:'+j.id,(real?projectIcon(j):'<span class="thumb">'+photo(j)+'</span>')+'<span class="al"><b>'+esc(j.name)+'</b><small>'+esc(j.city)+' · '+(real?sizeText(j):money(j.value))+'</small></span>'+icon('ChevronRight',16),'line')}
function scrolltabs(options,active,fn){return '<div class="scrolltabs">'+options.map((k,i)=>btn(fn+':'+i,k,active===k?'active':'')).join('')+'</div>'}
function pipeline(){
 let list=jobs.filter(j=>j.id in user.pipe),active=list.filter(j=>user.pipe[j.id]<4);
 const vals=['All',...steps].map((s,i)=>s+' <em>'+(i===0?list.length:list.filter(j=>user.pipe[j.id]===i-1).length)+'</em>');
 const group=steps.map((s,i)=>{let subset=list.filter(j=>user.pipe[j.id]===i);if(stageFilter!=='All'&&stageFilter!==s)return '';
 return '<section class="bucket"><div class="bhead"><span class="sbullet b'+i+'"></span><b>'+s+'</b><small>'+total(subset)+'</small></div>'+
 (subset.map(j=>'<div class="deal">'+shortJob(j)+(real&&fieldState().due?.[j.id]?btn('timeJob:'+j.id,icon('Calendar',15)+prettyDay(fieldState().due[j.id]),'link dueLine'):'')+'<div class="row">'+btn('jobnotes:'+j.id,icon('NotebookPen',16)+(user.notes[j.id]?.length===1?'1 note':user.notes[j.id]?.length?user.notes[j.id].length+' notes':'Notes'),'subbtn')+btn('move:'+j.id,'Move'+icon('ChevronDown',15),'btn mini')+'</div></div>').join('')||'<p class="muted center">No projects here</p>')+'</section>'}).join('');
 const intro=real?'<h2>'+active.length+' active '+(active.length===1?'lead':'leads')+'</h2><p>Track contacts, estimates and bids.</p>':'<h2>'+total(active)+'<span> in active projects</span></h2><p>Estimated construction value across '+active.length+(active.length===1?' project':' projects')+'. Trade bids may be smaller.</p>';return '<div class="wide"><div class="sectionintro pipelineIntro"><div>'+intro+'</div><div class="workactions">'+(real?btn('callSheet',icon('PhoneCall',16)+'Call sheet','btn'):'')+btn('addJob',icon('Plus',17)+'Add project','btn primary')+'</div></div>'+
 (real?agenda():'')+scrolltabs(vals,vals[steps.indexOf(stageFilter)+1],'pfilter')+'<section class="buckets '+(stageFilter==='All'?'':'single')+'">'+group+'</section></div>'
}
function directory(){return networkHTML()}
function directoryList(){return networkRows()}
function insights(){return publicInsights()}
function toggle(k,t,sub){return '<button role="switch" aria-checked="'+user[k]+'" data-act="toggle:'+k+'" class="line"><span class="al"><b>'+t+'</b><small>'+sub+'</small></span><span class="tog"></span></button>'}
function alerts(){return '<div class="narrow">'+(real?inboxHeader():'')+block('Inbox'+(unread()?btn('read','Mark all read','link'):''),
 noticeList().map(n=>btn('notice:'+n.id,'<span class="tile">'+icon(n.id<100?'Building2':'Search')+'</span><span class="al"><b>'+esc(n.title)+'</b><small>'+esc(n.desc)+'</small></span>'+(user.seen.includes(n.id)?icon('ChevronRight',16):'<i class="dot"></i>'),'line')).join('')||empty('BellOff','Your inbox is clear','Change your notification settings in Account.','Account','go:account'))+'</div>'}
function searches(){return '<div class="narrow">'+block('Saved searches'+ib('allsearch','Plus','New search'),user.searches.map((o,i)=>'<div class="savedrow">'+line('load:'+i,'Search',esc(o.label),searchResults(o.query,false).length+' matches · '+esc(Object.values(o.query).filter(Boolean).join(' · ')||'East Bay, CA'))+ib('delete:'+i,'Trash2','Remove saved search','right',18)+'</div>').join('')||empty('Search','No saved searches','Save a filter to quickly return to it.','Create search','allsearch'))+'</div>'}
function closePanel(){if(street){street.remove();street=null}if(panel.open)panel.close();popup.replaceChildren();pane=null;hist=[];detailId=null}
function sheet(title,body,cls='',back=false){
 popup.replaceChildren();panel.className=cls;panel.innerHTML='<div class="ptop">'+(back?goBack():'')+'<h2 id="panelTitle">'+esc(title)+'</h2>'+ib('close','X','Close','',22)+'</div><div class="pbody">'+body+'</div>';
 if(!panel.open)panel.showModal();$('.pbody').scrollTop=0;
}
function detail(id,tab='Overview',stay=false){
 const scroll=stay?$('.pbody')?.scrollTop||0:0;
 detailTab=tab;detailId=id;pane='detail';const j=jobs[id],status=user.pipe[id],notes=user.notes[id]||[];
 let summary=tab==='Notes'?'':publicDetail(j,tab);
 if(real&&tab==='Overview'&&j.stage!=='Closed')summary='<nav class="workActions" aria-label="Project actions"><a href="/find-work?project='+j.id+'">'+icon('HardHat',18)+'Find Work</a><a href="/team?project='+j.id+'">'+icon('Users',18)+'Team workspace</a></nav>'+summary;
 if(tab==='Notes')summary='<form id="noteform"><label for="newnote">Private project note</label><textarea id="newnote" rows="3" name="body" required maxlength="800" placeholder="Add an update or follow-up…"></textarea><button class="btn primary">Save note</button></form>'+notes.map((n,i)=>'<article class="note"><div class="row"><b>'+esc(user.name)+' · '+esc(n.date)+'</b>'+ib('delnote:'+i,'Trash2','Remove note','',16)+'</div><p>'+esc(n.body)+'</p></article>').join('')+(!notes.length?'<p class="muted">Notes stay with this workspace.</p>':'');
 const tabs=real?publicTabs:['Overview','Team','Notes'];
 const facts=real?summaryFacts(j):[['Est. value',money(j.value)],['Size',j.area?.toLocaleString('en-US')+' sf'],['Type',j.type]];
 sheet(real?'Project record':'Project details','<div class="pinner">'+(real?areaImage(j):'<div class="cover">'+photo(j)+'<small>Illustration</small></div>')+'<div class="pinfo"><div class="row">'+stage(j)+(real?'<span class="recordKind">'+esc(j.county)+' County</span>':'')+bookmark(j)+'</div><h2>'+esc(j.name)+'</h2><div class="loc">'+icon('MapPin',16)+esc(locationText(j))+'</div><div class="numbers">'+facts.map(([k,v])=>'<div><small>'+k+'</small><b>'+esc(v)+'</b></div>').join('')+'</div>'+scrolltabs(tabs,tab,'dtab')+'<div class="tabbody">'+summary+'</div></div></div>','drawer',hist.length>0);
 panel.insertAdjacentHTML('beforeend','<div class="pfoot">'+(real?btn('activity:'+id,icon('NotebookPen',16)+'Log activity','btn'):'')+btn('move:'+id,status===undefined?icon('Plus')+'Add to pipeline':icon('Columns3')+'Pipeline · '+steps[status]+icon('ChevronDown',17),'btn primary stretch')+'</div>');
 const sc=$('.pbody'),tabsEl=$('.pinfo .scrolltabs'),focus=tabsEl.querySelector('button.active');
 if(focus)tabsEl.scrollLeft=Math.max(0,focus.offsetLeft-tabsEl.offsetLeft-36);
 sc.scrollTop=tab==='Overview'?scroll:scroll||tabsEl.getBoundingClientRect().top-sc.getBoundingClientRect().top-8
}
function pushHistory(){if(pane==='detail')hist.push(['job',detailId,detailTab]);pane=null}
function back(){const old=hist.pop();if(!old){closePanel();return}old[0]==='updates'?reviewLog():old[0]==='compare'?compareSaved():old[0]==='job'?detail(old[1],old[2]):closePanel()}
function move(id){pushHistory();const prev=user.pipe[id];sheet('Pipeline stage','<div class="pad"><h3>'+esc(jobs[id].name)+'</h3>'+steps.map((k,i)=>btn('setstage:'+id+':'+i,'<span class="sbullet b'+i+'"></span>'+k+(prev===i?icon('Check',18):''),'line')).join('')+(prev===undefined?'':btn('setstage:'+id+':remove',icon('Minus')+'Remove from pipeline','line danger'))+'</div>','',hist.length)}
function field(key,title,val='',list=null){return '<label class="field"><span>'+title+'</span>'+(list?'<span class="select"><select name="'+key+'">'+list.map(([t,v])=>'<option '+(v===val?'selected':'')+' value="'+esc(v)+'">'+esc(t)+'</option>').join('')+'</select>'+icon('ChevronDown',17)+'</span>':'<input required name="'+key+'" maxlength="42" autocomplete="off" value="'+esc(val)+'">')+'</label>'}
function form(id,inside,submit,more=''){return '<form id="'+id+'" class="pad">'+inside+'<div class="formend">'+more+'<button class="btn primary">'+submit+'</button></div></form>'}
function filterSheet(freshSearch=false){const old=freshSearch?{}:q;sheet(freshSearch?'New saved search':'Project filters',form(freshSearch?'newsearch':'filters',(freshSearch?field('label','Search name'):'')+Object.entries(fields).map(([k,t])=>field(k,t,old[k],[['All '+(k==='region'?'East Bay':k==='bid'?'bid statuses':k==='updated'?'dates':k==='value'?'values':k==='progress'?'stages':k==='access'||k==='quality'?'records':t.toLowerCase()+'s'),''],...categories[k].map(v=>[v,v])])).join(''),freshSearch?'Save search':'Show projects',freshSearch?'':btn('clear','Reset','link','type="button"')))}
function dropdown(anchor,opts,cur,action){
 if(popup.firstChild){popup.replaceChildren();return}
 let p=document.createElement('div');p.className='popover scroller';p.innerHTML=opts.map((z,i)=>btn(action+':'+i,z+(z===cur?icon('Check',16):''),z===cur?'selopt':'')).join('');popup.append(p);let b=anchor.getBoundingClientRect();p.style.left=Math.max(8,Math.min(b.left,innerWidth-p.offsetWidth-8))+'px';p.style.top=(innerHeight-b.bottom<p.offsetHeight+10?Math.max(8,b.top-5-p.offsetHeight):b.bottom+6)+'px'
}
function exportCSV(){return publicCsv(page==='insights'?jobs:searchResults())}
function download(name,mime,content){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type:mime}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}
function run(a,el){
 const [act,v,w]=a.split(':'),i=+v, j=jobs[i];
 if(!['sort','filter','layers'].includes(act)||popup.dataset.origin!==a)popup.replaceChildren();popup.dataset.origin=a;
 if(workspaceAction(act,i))return;
 if(real&&ledgerAction(act,i))return;
 if(real&&(bidAction(act,i,w)||leadAction(act,i)||researchAction(act,i)||fieldAction(act,i,w)))return;
 switch(act){
 case 'dataset':qualityPanel();break;
 case 'cluster':visitCluster(i);break;
 case 'city':visitCity(i);break;
 case 'clearFocus':if(q.layer){delete q.layer;if(sort==='Bid deadline')sort=modes[0]}else if(q.region)delete q.region;else if(q.publisher)delete q.publisher;else if(q.progress)delete q.progress;else if(q.access)delete q.access;else delete q.bid;render();break;
 case 'publisher':closePanel();page='explore';q={publisher:sources[i]};view='Split';sel=undefined;render();break;
 case 'more':appendResults(el,i);break;
 case 'labelToggle':showLabels=!showLabels;drawMap();break;

 case 'deskMore':deskLimit+=45;deskRefresh();break;
 case 'projectTeam':networkTab=1;navTo('directory');break;
 case 'go':
 if(v==='subscription'){location.assign('/account');return}
 if(v==='brand'){sheet('About Terrivant','<div class="pad"><div class="identity">'+brand+'</div><h3>Commercial Intelligence</h3><p>Find East Bay construction projects and the teams behind them.</p><p class="muted">Coverage includes Contra Costa and Alameda counties. Check the linked filing and confirm the bid schedule with the team. City counts include separate phases.</p><a class="btn" download="Terrivant.svg" href="assets/wordmark.svg?v=coastal2">'+icon('Download',17)+'Download logo</a></div>');return}
 navTo(v);break;
 case 'job':pushHistory();detail(i);break;
 case 'jobnotes':detail(i,'Notes');break;

 case 'locate':if(real){closePanel();q={region:j.city};sel=j.id;page='explore';view='Split';render();let cl=$('.cards .sel');if(cl)cl.scrollIntoView({block:'nearest'});break}closePanel();q={};page='explore';view='Map';sel=i;render();camera.z=1.42;centerJob(j);selectJob(i,true);break;
 case 'copy':{let t=$('#draftmsg');t.focus();t.select();let ok=false;try{ok=document.execCommand('copy')}catch{}el.textContent=ok?'Copied':'Text selected · Copy to continue';break}
 case 'move':move(i);break;
 case 'setstage':if(w==='remove')delete user.pipe[i];else user.pipe[i]=+w;persist();back();if(page==='pipeline'||page==='account')render();if(!panel.open)say(w==='remove'?'Removed from pipeline':'Moved to '+steps[+w]);break;
 case 'addJob':if(real){publicPicker();break}sheet('Add to pipeline','<div class="pad">'+(jobs.filter(j=>!(j.id in user.pipe)).map(j=>line('move:'+j.id,'Building2',j.name,j.city+' · '+money(j.value))).join('')||'All projects are in your pipeline.')+'</div>');break;
 case 'dtab':detail(detailId,(real?publicTabs:['Overview','Team','Notes'])[i]);break;
 case 'delnote':user.notes[detailId].splice(i,1);persist();detail(detailId,'Notes',true);if(page==='pipeline')render();break;
 case 'pfilter':stageFilter=i?steps[i-1]:'All';render();break;
 case 'dfilter':dirFilter=['All','Developer','General contractor','Architect'][i];render();break;
 case 'notice':{const n=noticeList().find(n=>n.id===i);if(!n){render();return}if(!user.seen.includes(i))user.seen.push(i);persist();render();run(n.dest);break}
 case 'read':user.seen=noticeList().map(n=>n.id);persist();render();break;
 case 'toggle':user[v]=!user[v];persist();{let y=$('.content').scrollTop;render();$('.content').scrollTop=y}break;
 case 'star':{let was=isSaved(j);if(was)user.saved=user.saved.filter(n=>n!==i);else user.saved.push(i);persist();
 if(page==='saved'||page==='account'||q.layer==='Saved projects'){retainResults()}else{
 document.querySelectorAll('[data-act="star:'+i+'"]').forEach(b=>b.outerHTML=bookmark(j));if($('#scount'))$('#scount').textContent=user.saved.length}
 if(panel.open){if(page==='saved'||page==='account'||q.layer==='Saved projects')detail(i,detailTab,true)}else say(was?'Removed from saved':'Project saved');break}
 case 'pin':if(i===sel&&mobile&&view==='Split')detail(i);else selectJob(i,true);break;
 case 'unpeek':$('#peek').replaceChildren();break;
 case 'zoomin':zoomBy(1.23);break;case 'zoomout':zoomBy(1/1.23);break;case 'fit':if(mobile&&view==='Split'){view='Map';render();break}if(real)fitRegion(true);else fitMap();if(searchResults().length)$('#peek').replaceChildren();break;
 case 'layers':if(real)layerSheet();else dropdown(el,['Light','Blueprint','Value labels','Building icons'],mapStyle,'layer');break;
 case 'chooseLayer':{
  if(!mapLayers[i])break;
  if(i)q.layer=mapLayers[i].title;else delete q.layer;
  if(['Open bids','Restricted calls'].includes(q.layer))sort='Bid deadline';else if(sort==='Bid deadline')sort=modes[0];
  sel=undefined;closePanel();render();$('.layerToggle')?.focus({preventScroll:true});break
 }
 case 'layer':if(real)closePanel();if(i<2){mapStyle=i?'Blueprint':'Light';$('#map').classList.toggle('blueprint',i===1)}else if(real){showLabels=!showLabels;drawMap()}else{labelMode=i===2?'Value':'Icon';drawPins()}break;
 case 'view':if(view!==v){view=v;retainResults(true)}break;
 case 'sort':dropdown(el,modes,sort,'orderby');break;
 case 'orderby':sort=modes[i];sel=undefined;render(false);break;
 case 'filter':dropdown(el,[v==='region'?'East Bay, CA':'All '+fields[v].toLowerCase()+'s',...categories[v]],q[v]||(v==='region'?'East Bay, CA':'All '+fields[v].toLowerCase()+'s'),'setfilter:'+v);break;
 case 'setfilter':q[v]=+w?categories[v][+w-1]:'';render();break;
 case 'report':closePanel();page='explore';view='Split';sel=undefined;q={[v]:categories[v][+w]};render();break;
 case 'clear':q={};if(['Best fit','Bid deadline'].includes(sort))sort=modes[0];closePanel();render();break;
 case 'filters':filterSheet();break;
 case 'saveSearch':sheet('Save search',form('saveform',field('label','Name',Object.values(q).filter(Boolean).join(' · ').slice(0,42)||'East Bay projects')+'<p>'+searchResults(q,false).length+' matches across Explore. Find this search in your workspace and see matches in Updates.</p>','Save search'));break;
 case 'allsearch':filterSheet(true);break;
 case 'load':closePanel();page='explore';q={...user.searches[i].query};sort=['Team contacts','For you'].includes(q.quality)?'Best fit':modes[0];view='Split';render();say(user.searches[i].label);break;
 case 'delete':sheet('Remove this search?','<div class="pad"><p>'+esc(user.searches[i].label)+'</p>'+btn('removed:'+i,'Remove search','btn danger')+'</div>');break;
 case 'removed':user.searches.splice(i,1);user.seen=user.seen.filter(k=>k<100||k>=5000000);persist();closePanel();render();break;
 case 'edit':sheet('Edit profile',form('userform',field('name','Display name',user.name)+field('company','Company',user.company)+field('role','Role',user.role)+field('trade','Trade',user.trade,trades.map(t=>[t,t])),'Save changes'));break;
 case 'back':back();break;
 case 'close':closePanel();break;
 case 'csv':exportCSV();break
 }
}
document.addEventListener('click',e=>{let el=e.target.closest('[data-act]');if(!el){popup.replaceChildren();if(e.target===panel){let b=panel.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closePanel()}if(e.target.closest('#map')&&$('#peek')&&!$('.noPins'))$('#peek').replaceChildren();return}run(el.dataset.act,el)});
let searchFrame=0;
document.addEventListener('input',e=>{
 if(e.target.id==='search'){q.search=e.target.value.slice(0,280);let k=$('kbd');if(k)k.hidden=!!q.search;
  cancelAnimationFrame(searchFrame);
  searchFrame=requestAnimationFrame(()=>{if(e.target.isConnected&&$('.sideResults'))refreshResults()})}
 if(e.target.id==='chooselead')$('#leadChoices').innerHTML=choiceRows(searchResults({search:e.target.value},false).filter(j=>!(j.id in user.pipe)));
 if(e.target.id==='firmquery'){directoryQ=e.target.value;$('#firms').innerHTML=directoryList()}
});
panel.addEventListener('submit',e=>{
 e.preventDefault();let v=Object.fromEntries([...new FormData(e.target)].map(([k,x])=>[k,x.trim()]));
 if([...e.target.querySelectorAll('input[required],textarea[required]')].some(x=>!x.value.trim()))return;
 if(workspaceSubmit(e.target.id,v))return;
 if(real&&e.target.id==='activityForm'){logActivity(v);return}
 if(real&&e.target.id==='reportIssue'){submitFlag(detailId,v.category);return}
 if(real&&fieldSubmit(e.target.id,v))return;
 if(e.target.id==='noteform'){(user.notes[detailId]??=[]).unshift({date:prettyDay(calendarDay()),body:v.body});persist();detail(detailId,'Notes');if(page==='pipeline')render();return}
 if(e.target.id==='filters'){q={search:q.search||'',...v};if(['For you','Team contacts'].includes(q.quality))sort='Best fit';closePanel();render();return}
 else if(e.target.id==='userform'){if(real&&user.trade!==v.trade)fieldState().watchTrade=v.trade;Object.assign(user,v);say('Profile updated')}
 else {let label=v.label;delete v.label;user.searches.unshift({label,query:e.target.id==='saveform'?{...q}:v});user.seen=user.seen.filter(id=>id<100||id>=5000000);say('Search saved');if(e.target.id==='newsearch')page='searches'}
 persist();closePanel();render()
});
panel.addEventListener('cancel',e=>{e.preventDefault();closePanel()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')popup.replaceChildren();if(!panel.open&&e.key==='/'&&!e.target.closest('input,textarea')&&$('.finder input')){e.preventDefault();$('.finder input').focus()}});
document.addEventListener('pointerover',e=>{if(e.pointerType!=='mouse'||!window.matchMedia('(hover:hover) and (pointer:fine)').matches)return;let c=e.target.closest('.cards .card');if(c&&+c.dataset.id!==sel&&view!=='List'&&!$('#peek')?.firstChild)selectJob(+c.dataset.id,false)});
window.addEventListener('resize',()=>{let changed=mobile!==(innerWidth<800);mobile=innerWidth<800;if(changed)render();else if($('#map'))scheduleMap();popup.replaceChildren()});
sourceData();initialView();render();setInterval(refreshBidClock,30000);window.addEventListener('focus',()=>{refreshBidClock();if(!panel.open)checkFeed()});setInterval(()=>{if(!document.hidden&&!panel.open)checkFeed()},15*60000);
loadProfile();
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
window.addEventListener('beforeunload',e=>{if(privateUser()&&['saving','error','conflict'].includes(cloud.phase)){e.preventDefault();e.returnValue=true}});

window.addEventListener('storage',event=>{
 if(event.key==='terrivant.session-change')location.reload()
})
