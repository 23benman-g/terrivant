const monthIndex=date=>{
 const match=/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (20\d\d)$/.exec(date||'');
 return match?(+match[2])*12+'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(match[1])/3:0
};
// Public project records and the private profile have separate storage.
const publicStages=['Planned','In review','Approved','Proposed','Construction','Closed'];
const suggestions={
  'Infrastructure':['Concrete','Excavation','Paving','Civil'],
  'Industrial':['Concrete','Steel','Electrical','Fire protection','Roofing'],
  'Parks':['Landscaping','Concrete','Civil'],
  'Housing':['Electrical','Plumbing','Roofing','HVAC','Framing'],
  'Multifamily':['Electrical','Plumbing','HVAC','Fire protection','Framing'],
  'Mixed-use':['Electrical','Plumbing','HVAC','Glazing','Concrete'],
  'Commercial':['Electrical','Plumbing','HVAC','Glazing'],
  'Retail':['Electrical','Plumbing','HVAC','Flooring'],
  'Civic':['Electrical','Concrete','HVAC','Security'],
  'Healthcare':['Electrical','Plumbing','HVAC','Fire protection'],
  'Office':['Electrical','Glazing','HVAC','Flooring'],
  'Hospitality':['HVAC','Electrical','Plumbing','Flooring'],
  'Education':['Electrical','Fire protection','HVAC','Security']
};
const communityNames=Object.keys(cityAnchors).sort();
const sources=[...new Set(records.map(d=>d.publisher))].sort();
const publicJobs=records.map((j,id)=>{
 const [x,y]=cityAnchors[j.city];
 const dateIndex=monthIndex(j.date);
 return {...j,id,x,y,phase:publicStages.indexOf(j.stage),team:[],trades:suggestions[j.type]||[],dateIndex:Number.isFinite(dateIndex)?dateIndex:0};
});
let real=true, jobs=publicJobs, phases=publicStages, sourcesMenu=false;
const number=n=>n.toLocaleString('en-US');
const unitLabel=j=>j.type==='Healthcare'?'units':j.units===1?'home':'homes';
const sizeText=j=>j.units?number(j.units)+' '+unitLabel(j):j.area?number(j.area)+' sf':j.value?'$'+j.value+'M':j.type;
const locationText=j=>[j.address, j.address.toLowerCase().includes(j.city.toLowerCase())?'':j.city,'CA'].filter(Boolean).join(', ');
const outbound=(url,label,k='ExternalLink',cls='btn')=>'<a target="_blank" class="'+cls+'" rel="noopener noreferrer" href="'+esc(url)+'">'+icon(k,17)+esc(label)+'</a>';
function openLocation(j){
 const p=pointFor(j); const query=p&&!p.estimate?p.lat+','+p.lon:locationText(j);
 return outbound('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query),p&&!p.estimate?(['anchor','parcel','address'].includes(p.kind)?'Open reference pin':'Open in Maps'):[4,20].includes(j.id)?'Check address':'Search address','MapPin')
}
function modeButton(){return btn('dataset','East Bay'+icon('ChevronDown',13),'demo dataBtn','aria-label="East Bay data quality"')}
function activeProfile(u){
 if(!real||!u)return u;
 const set=u.eastBay??={saved:[],seen:[],pipe:{},notes:{},searches:[{label:'Approved projects',query:{stage:'Approved'}}]};
 return new Proxy(u,{get(t,k){return Object.hasOwn(set,k)?set[k]:t[k]},set(t,k,v){if(Object.hasOwn(set,k))set[k]=v;else t[k]=v;return true}})
}
function publicInbox(){
 const updates=user.updates?[{id:0,title:'East Bay project inventory',desc:jobs.length+' projects in '+communityNames.length+' communities. See the stage breakdown.',dest:'go:insights'},{id:1,title:'Planning review',desc:jobs.filter(j=>j.stage==='In review').length+' records are marked in review.',dest:'report:stage:1'}]:[];
 return tradeNotices().concat(updates)
}
function publicCard(j){return listingCard(j)}
function publicPhoto(j){
 const kinds={Multifamily:[0,4,8],Housing:[4,8],Office:[1],Retail:[6,10],Healthcare:[5],Industrial:[3],Education:[11],Commercial:[6],Hospitality:[8],'Mixed-use':[0,7,10],Civic:[11]};
 if(!kinds[j.type])return '<span class="civil '+(j.type==='Parks'?'park':'')+'">'+icon(j.type==='Parks'?'Trees':'Construction',38)+'</span>';
 const n=kinds[j.type][j.id%kinds[j.type].length];
 return '<span class="pic"><span><img alt="" loading="eager" src="assets/projects.webp" style="left:-'+(n%4)*100+'%;top:-'+Math.floor(n/4)*100+'%"></span></span><small class="illus">Illustration</small>'
}
function agencyLine(j){return '<div class="agency"><b>'+esc(j.publisher)+'</b><small>'+(j.date?(j.dateIndex?reviewOf(j).check.dateSource?'Related record · ':'Record month · ':'Forecast period ')+esc(j.date):'Record date unavailable')+(j.ref?' · '+esc(j.ref):'')+'</small><div class="sourceBtns">'+outbound(j.source,'View source','ExternalLink','btn primary')+openLocation(j)+'</div></div>'}
function publicDetail(j,tab){
 const notes=user.notes[j.id]||[];
 if(tab==='Contacts')return (reviewOf(j).issue?statusSummary(j):'')+contactTab(j);if(tab==='Timeline')return timeline(j);
 if(tab==='Source')return proofPage(j)+deskEvidence(j)+sourceIndex(j);
 return recordOverview(j)
}
function publicInsights(){
 const active=jobs.filter(j=>j.stage!=='Closed');
 const current=active.filter(j=>!reviewOf(j).issue);
 const team=current.filter(directProject),matched=current.filter(fitsTrade);
 const quick=(id,title,n,sub)=>btn('reviewFilter:'+id,'<span>'+title+'</span><b>'+n+'</b><small>'+sub+icon('ArrowUpRight',14)+'</small>','statLink');
 const cards='<section class="liveStats">'+quick(12,'Recent records',current.length,'Stage checked')+quick(10,'Team contacts',team.length,'Phone or email')+quick(9,'For you',matched.length,esc(myTrade().trade))+'</section>';
 const bars=(values,key,field)=>values.map((name,i)=>{
  const n=(key==='stage'?jobs:active).filter(j=>j[key]===name).length;
  return btn('report:'+field+':'+i,'<span class="row"><b>'+esc(name)+'</b><span>'+n+(n===1?' project':' projects')+'</span></span><span class="bar"><i style="width:'+100*n/(key==='stage'?jobs:active).length+'%"></i></span>','baritem')
 }).join('');
 const top=communityNames.map(c=>[c,active.filter(j=>j.city===c).length]).sort((a,b)=>b[1]-a[1]).slice(0,8);
 return '<div class="wide"><div class="sectionintro"><div><h2>East Bay, CA</h2><p>'+syncLabel()+'</p></div>'+btn('csv',icon('Download',17)+'Export CSV','btn')+'</div>'+cards+'<div class="coverageRow"><span>'+jobs.length+' records · '+communityNames.length+' communities · '+sources.length+' publishers</span>'+btn('quality','Data quality'+icon('ChevronRight',16),'link')+'</div><div class="grid2"><div>'+block('By stage',bars(publicStages,'stage','stage'))+block('By county',bars(['Alameda','Contra Costa'],'county','region'))+block('Most listed projects',top.map(([city,n])=>line('city:'+communityNames.indexOf(city),'MapPin',esc(city),n+(n===1?' project':' projects'))).join(''))+'</div><div>'+block('By project type',bars(types,'type','type'))+'<p class="muted">Stage totals include the archive. All other charts exclude closed projects. Separate phases can share a site. Coverage varies by agency. Select a row for its records.</p></div></div></div>';
}
function indexPage(){return '<div class="wide"><div class="sectionintro"><h2>Record sources <span>· '+sources.length+' publishers</span></h2>'+searchbar('firmquery','Search agencies or cities…',directoryQ)+'</div><p class="muted">Choose a publisher to see its projects. Each record links to the supporting page or document.</p><div id="firms">'+agencyList()+'</div></div>'}
function agencyList(){
 const s=directoryQ.trim().toLowerCase();
 return sources.map((org,i)=>{
 const data=jobs.filter(j=>j.publisher===org),docs=new Set(data.map(j=>j.source)).size,cities=[...new Set(data.map(j=>j.city))].sort();
 if(![org,...cities].join(' ').toLowerCase().includes(s))return '';
 return '<article class="company">'+line('publisher:'+i,'Landmark',esc(org),esc(cities.slice(0,2).join(', '))+(cities.length>2?' +'+(cities.length-2):''))+'<div class="row"><span>'+icon('Files',15)+docs+(docs===1?' document':' documents')+'</span><strong>'+data.length+' '+(data.length===1?'project':'projects')+'</strong></div></article>';
 }).join('')||empty('SearchX','No sources found','Try a city or county name.')
}
const csvText=csv=>'\ufeff'+csv.map(row=>row.map(v=>'"'+((typeof v==='string'&&/^\s*[=+@-]/.test(v))?"'":'')+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
function publicCsv(all){
 const csv=[['Project','Location','Community','County','Type','Status','Units','Area SF','Reported value USD','Source date','Publisher','Reference','Source URL','Scope','Pipeline','Saved','Latitude (published)','Longitude (published)','Contact','Role','Work phone','Work email','Contact source','Published milestones','Follow-up','Review level','Checked fields','Checked on','Evidence URL','Review notes','Review flags','Contact listing checked','Phone matched to filing','Contact type','Map precision','Location source','Date evidence','Source type','Review required','Contact scope','Related IDs','Original contact listing','Location evidence','Record ID','Other references','Supplemental facts','Organizations in filings','Supporting records','Scope keywords','Bid status','Bid reference','Submission deadline','Mandatory meeting','Questions due','Selected firm','Bid checked','Bid conditions','Bid URL'],...all.map(j=>[j.name,j.address,j.city,j.county,j.type,j.stage,j.units,j.area,j.value?Math.round(j.value*1e6):'',j.date,j.publisher,j.ref,j.source,j.scope,steps[user.pipe[j.id]],isSaved(j)?'Yes':'No',pointKind(publicPoint(j))==='Published point'?publicPoint(j).lat:'',pointKind(publicPoint(j))==='Published point'?publicPoint(j).lon:'',...((p)=>[p?.name,p?.role,p?.phone,p?.email,p?.contactSource||p?.source])(preferred(j)),eventsFor(j).map(e=>e.when+' '+e.event).join(' | '),fieldState().due?.[j.id],...((r)=>[r.level,r.check.checked?.join(' | '),r.check.day,r.check.source||j.source,r.check.note||r.check.match,[...r.flags,...(r.issue?[r.label]:[])].join(' | ')])(reviewOf(j)),preferred(j)?.listed,preferred(j)?.phoneMatched,businessRole(preferred(j)),pointKind(publicPoint(j)),publicPoint(j)?.source,reviewOf(j).check.dateSource||j.source,sector(j),reviewOf(j).issue?'Yes':'No',preferred(j)?.historic?'Earlier listing':preferred(j)?.note,(j.related||[]).join(' | '),preferred(j)?.source,publicPoint(j)?.evidence,j.id,...recordExport(j)])];
 download('Terrivant-East-Bay.csv','text/csv;charset=utf-8',csvText(csv));say('Exported '+all.length+' projects')
}

// All counts are computed from the matching records. Do not scatter unknown sites on invented streets.
let locations=[],clusters=[],showLabels=true,paintKey='';
function communityList(rows=searchResults()){
 const byCity=new Map();
 for(const j of rows){
  if(!byCity.has(j.city))byCity.set(j.city,{name:j.city,x:j.x,y:j.y,idx:communityNames.indexOf(j.city),count:0});
  byCity.get(j.city).count++;
 }
 locations=[...byCity.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
 paintKey='';
}
function fitRegion(full=false){
 const m=$('#map'),w=m.clientWidth,h=m.clientHeight;
 let points=locations.length?locations:Object.keys(cityAnchors).map(name=>({name,x:cityAnchors[name][0],y:cityAnchors[name][1]}));
 const focused=points.find(d=>d.name===q.region);
 if(focused&&!full){camera={x:focused.x,y:focused.y,z:mobile?.94:1.15};return drawMap()}
 let x=points.map(v=>v.x),y=points.map(v=>v.y);
 const dx=Math.max(...x)-Math.min(...x),dy=Math.max(...y)-Math.min(...y);
 const compact=mobile&&view==='Split';
 let z=Math.min(1.35,(w-(compact?136:mobile?86:128))/Math.max(1,dx),(h-(compact?154:mobile?116:150))/Math.max(1,dy));
 let cx=(Math.max(...x)+Math.min(...x))/2,cy=(Math.max(...y)+Math.min(...y))/2;
 if(mobile&&view==='Split'&&points.length>12&&!full){
  z=Math.min(.5,Math.max(.24,w/1230));
  cx=858;cy=748;
 }
 camera={x:cx,y:compact?cy:cy-9/z,z};
 drawMap();
}
function drawRegion(){
 const m=$('#map');
 mapWidth=m.clientWidth;mapHeight=m.clientHeight;
 if(!mapWidth||!mapHeight)return
 const min=Math.max(.11,Math.min(Math.max(mapWidth/2280,mapHeight/2050),(mapWidth-64)/1540,(mapHeight-63)/1253))
 const w=mapWidth/2,h=mapHeight/2,z=camera.z=cap(camera.z,min,5);
 camera.x=cap(camera.x,Math.min(w/z,1140),Math.max(1140,2280-w/z));
 camera.y=cap(camera.y,Math.min(h/z,1025),Math.max(1025,2050-h/z));
 const left=w-camera.x*z,top=h-camera.y*z;
 const paint=window.TerrivantMap?.atlas||paintAtlas
 paint($('.land'),left,top,z)
 m.querySelector('[data-act="zoomin"]')?.setAttribute('aria-disabled',String(z>=4.999))
 m.querySelector('[data-act="zoomout"]')?.setAttribute('aria-disabled',String(z<=min+.001))
 const active=q.region,range=mobile?48:59;
 const mark=locations.find(c=>c.name===active);
 const ordered=mark?[mark,...locations.filter(d=>d!==mark)]:locations;
 const cache=[z,active,showLabels,mobile,view,mapWidth,mapHeight].join();
 if(paintKey!==cache){
  clusters=[];paintKey=cache;
  for(const d of ordered){
   const near=clusters.find(g=>Math.hypot(g.x-d.x,g.y-d.y)*z<range);
   if(near){near.members.push(d);near.count+=d.count}
   else clusters.push({...d,members:[d]})
  }
  let used=clusters.map(g=>[g.x*z-22,g.y*z-19,g.x*z+22,g.y*z+19]);
  const pins=$('.pins')
  const html=clusters.map((g,i)=>{
    const title=g.members.map(c=>c.name+' ('+c.count+')').join(', ');
    const grouped=g.members.length>1;
    const txt=g.name+(grouped?' +'+(g.members.length-1):'');
    const a=g.x*z,b=g.y*z,tw=txt.length*3.9+5;
    let place='';
    if(showLabels)for(const [cls,offset] of [['below',22],['above',-41]]){
     const r=[a-tw,b+offset,a+tw,b+offset+15];
     if(!used.some(o=>o[0]<r[2]&&o[1]<r[3]&&o[2]>r[0]&&o[3]>r[1])){place=cls;used.push(r);break}
    }
    const lit=g.members.some(c=>c.name===(active||jobs[sel]?.city));
    return btn('cluster:'+i,'<span>'+g.count+'</span>'+(place?'<b '+(grouped?'':'data-act="city:'+g.idx+'" ')+'class="'+place+'">'+esc(txt)+'</b>':''),'zone '+(grouped?'grouped ':'')+(lit?'lit':''),'data-group="'+i+'" aria-label="'+esc(title)+'" title="'+esc(title)+'"')
  }).join('');
  if(pins.renderedPins!==html){
   const focused=document.activeElement
   if(pins.contains(focused))m.focus({preventScroll:true})
   pins.innerHTML=html
   pins.renderedPins=html
  }
 }
 // Keep labels clear of the view switcher and tools. A pin stays at its
 // community anchor and can be brought out from under a control by panning.
 const frame=m.getBoundingClientRect();
 const exclusions=[$('.switcher'),m.querySelector('.mapTools'),m.querySelector('.legend'),m.querySelector('.mapnotice')]
   .filter(Boolean).map(el=>el.getBoundingClientRect()).filter(rect=>rect.width&&rect.height);
 const covered=(x,y,w,h)=>exclusions.some(r=>frame.left+x+w>r.left&&frame.left+x-w<r.right&&frame.top+y+h>r.top&&frame.top+y-h<r.bottom);
 for(const p of m.querySelectorAll('.zone')){
  const c=clusters[p.dataset.group],x=left+c.x*z,y=top+c.y*z;
  p.style.transform='translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0) translate(-50%,-50%)';
  p.style.visibility=x<15||x>mapWidth-15||y<15||y>mapHeight-15||covered(x,y,16,14)?'hidden':'visible';
  const b=p.querySelector('b');
  if(b){
   const half=b.textContent.length*3.85+3,ty=y+(b.classList.contains('above')?-29:29);
   b.style.visibility=Math.min(x,mapWidth-x)<half||ty<10||ty>mapHeight-10||covered(x,ty,half,9)?'hidden':'inherit'
  }
 }
}
function visitCluster(idx){
 const c=clusters[idx];if(!c)return;
 if(c.members.length===1)return visitCity(c.idx)
 const xs=c.members.map(m=>m.x),ys=c.members.map(m=>m.y)
 const dx=Math.max(...xs)-Math.min(...xs),dy=Math.max(...ys)-Math.min(...ys)
 if(camera.z<4.999&&(dx||dy)){
  const fit=Math.min((mapWidth-112)/Math.max(1,dx),(mapHeight-108)/Math.max(1,dy))
  camera.x=Math.min(...xs)+dx/2;camera.y=Math.min(...ys)+dy/2
  camera.z=Math.min(5,Math.max(camera.z*1.65,Math.min(camera.z*3.5,fit)))
  $('#map')?.focus({preventScroll:true})
  drawRegion()
  return
 }
 sheet(c.count+' projects nearby','<div class="pad">'+c.members.map(s=>line('city:'+s.idx,'MapPin',esc(s.name),s.count+' project'+(s.count===1?'':'s'))).join('')+'</div>')
}
function visitCity(i){
 closePanel();
 if(!onMap()){page='explore';q={}}
 q.region=communityNames[i];sel=searchResults()[0]?.id;
 view='Split';render()
}
function markCity(){
 if(!real)return;
 document.querySelectorAll('.zone').forEach(p=>p.classList.toggle('lit',clusters[p.dataset.group]?.members.some(c=>c.name===jobs[sel]?.city)))
}
function firstBatch(list){
 const end=Math.min(list.length,Math.max(36,list.findIndex(j=>j.id===sel)+1));
 return list.length?list.slice(0,end).map(card).join('')+moreCards(end,list.length):nothing()
}
function moreCards(offset,n){return n>offset?btn('more:'+offset,'Show '+Math.min(36,n-offset)+' more · '+(n-offset)+' left','btn stretch nextCards'):''}
function sourceData(){
 const rows=publicJobs;
 jobs=rows;phases=publicStages;
 types=[...new Set(rows.map(j=>j.type))].sort();
 trades=[...new Set(rows.flatMap(j=>real?[...j.trades,...mentionedTrades(j)]:j.trades))].sort();
 categories={region:['Alameda County','Contra Costa County',...[...new Set(rows.map(j=>j.city))].sort()],type:types,stage:phases,value:['Under $10M','$10M – $25M','$25M – $50M','$50M and up'],trade:trades,updated:['Last 24 hours','Last 48 hours','Last 3 days'],publisher:sources,period:['2026','2025','Before 2025','Undated'],progress:['Before construction','Construction']};
 if(real){categories.layer=mapLayers.slice(1).map(v=>v.title);categories.bid=bidOptions;categories.quality=qualityOptions;categories.period=[...new Set(rows.map(recordPeriod).filter(v=>/^20\d\d$/.test(v)))].sort().reverse().concat(['Before 2025','Forecast period','Undated'])}
 categories.access=['Project contacts','Builder or applicant with checked details','Parcel reference','County address point','Builder, applicant or designer','Checked contact or phone match','Dated milestones','Published points','Any map pin','Updated records','Named organizations','Parcel number','Reported size','Documented trade scope'];
 fields=real?{region:'Location',layer:'Map layer',bid:'Bid status',quality:'Data quality',access:'Available information',progress:'Progress',stage:'Stage',type:'Project type',trade:'Potential trade',publisher:'Source',period:'Record year'}:{region:'Location',type:'Project type',stage:'Stage',value:'Est. value',trade:'Trade',updated:'Updated'};
 modes=real?['Record date','Contacts first','City','Bid deadline','Recently reviewed','Best fit','Most homes','Largest area','Name']:['Newest','Highest value','Largest area','Name'];
 sort=modes[0];navs[3][2]=real?'Network':'Directory';names.directory=navs[3][2];
 document.body.classList.toggle('publicMode',real);
}
function cityResultTag(){
 if(!real||!q.region&&!q.publisher&&!q.progress&&!q.access&&!q.bid&&!q.layer||view==='Map')return '';
 const name=q.layer||q.region||q.publisher||q.progress||q.access||q.bid;
 return btn('clearFocus','<span class="ell">'+esc(name)+'</span>'+icon('X',15),'citytag','aria-label="Remove '+esc(name)+' filter"');
}
function publicPicker(){
 const options=jobs.filter(j=>j.stage!=='Closed'&&!(j.id in user.pipe));
 sheet('Add to pipeline','<div class="pad">'+searchbar('chooselead','Search projects or cities…','')+'<div id="leadChoices">'+choiceRows(options)+'</div></div>')
}
function choiceRows(rows){return rows.slice(0,35).map(j=>line('move:'+j.id,'Building2',esc(j.name),esc(j.city)+' · '+esc(sizeText(j)))).join('')+(rows.length>35?'<p class="muted">Search above for more projects.</p>':'')||'<p>No matching leads.</p>'}

