// Account state belongs to the authenticated session. Never cache a workspace on disk.
const privateIndex=0;
const privateUser=()=>mem.uid===privateIndex;
let cloud={phase:'loading',revision:0,updatedAt:null,queued:false};
function persist(){if(privateUser())saveProfile()}
function cloudText(){
 switch(cloud.phase){
 case 'loading':return 'Checking workspace';
 case 'saving':return 'Saving changes…';
 case 'conflict':return 'New version available';
 case 'error':return 'Not synced · Retry';
 case 'ready':return mem.accounts[privateIndex]?'Saved privately':'Create your workspace'
 }
 return 'Account'
}
function signedOut(){
 ++loadSequence;
 cloud={phase:'expired',queued:false};
 mem.accounts=[];mem.uid=null;user=null;closePanel();
 app.replaceChildren();panel.replaceChildren();
 location.replace('/account')
}
function reflectCloud(){
 app.inert=cloud.phase==='loading'&&(privateUser()||!!mem.resume);
 app.setAttribute('aria-busy',String(app.inert));
 document.querySelectorAll('[data-cloud-label]').forEach(el=>el.textContent=cloudText());
 const alert=$('#cloudProblem');
 if(alert)alert.hidden=!(privateUser()&&['conflict','error'].includes(cloud.phase));
}
let loadSequence=0;
let requestedJob=new URL(location.href).searchParams.get('project');
async function loadProfile(){
 if(cloud.phase==='saving')return;
 const seq=++loadSequence;
 cloud.phase='loading';reflectCloud();
 try{
  const [res]=await Promise.all([fetch('/api/workspace',{cache:'no-store'}),checkFeed()]);
  if(seq!==loadSequence)return;
  if(res.status===401||res.status===403)return signedOut();
  if(!res.ok)throw Error();
  const data=await res.json();
  if(seq!==loadSequence||cloud.phase!=='loading')return;
  if(!data.profile||!data.owner||!Number.isInteger(data.revision))throw Error();
  cloud={phase:'ready',owner:data.owner,revision:data.revision,updatedAt:data.updatedAt,queued:false};
  mem.accounts[privateIndex]=data.profile;mem.uid=privateIndex;
  user=activeProfile(data.profile);
  sourceData();initialView();openMapLink();render();
  if(requestedJob!==null){
   const id=/^(0|[1-9]\d{0,5})$/.test(requestedJob)?Number(requestedJob):-1;
   requestedJob=null;
   if(jobs[id])detail(id);else say('This project could not be found. Check the record link or refresh.')
  }
 }catch{
  if(seq===loadSequence){cloud.phase='error';render(false)}
 }
 reflectCloud()
}
async function saveProfile(){
 if(!mem.accounts[privateIndex]||cloud.phase==='conflict'||cloud.phase==='loading')return;
 if(cloud.phase==='saving'){cloud.queued=true;return}
 cloud.phase='saving';reflectCloud();
 try{
  do{
   cloud.queued=false;
   const res=await fetch('/api/workspace',{method:'PUT',headers:{'Content-Type':'application/json','X-Terrivant':'profile-v1'},body:JSON.stringify({owner:cloud.owner,revision:cloud.revision,profile:mem.accounts[privateIndex]})});
   if(res.status===401||res.status===403)return signedOut();
   if([422,413].includes(res.status)){cloud.problem=res.status===413?'This workspace is full. Export your data and shorten saved notes.':'One of your edits could not be saved. Check your dates, pins and profile fields.';throw Error()}
   if(res.status===409){cloud.phase='conflict';break}
   if(!res.ok)throw Error();
   const result=await res.json();
   cloud.revision=result.revision;cloud.updatedAt=result.updatedAt
  }while(cloud.queued);
  if(cloud.phase==='saving'){cloud.phase='ready';delete cloud.problem}
 }catch{cloud.phase='error'}
 reflectCloud()
}
function cloudRecovery(){
 const conflict=cloud.phase==='conflict';
 sheet('Private workspace','<div class="pad recover"><p>'+(conflict?'A change was saved on another device. Export this copy before loading the newer one to keep both versions.':esc(cloud.problem||'')+' Your latest edits are still in this tab. Retry saving or keep a backup before closing it.')+'</p>'+
 btn('backup',icon('Download',16)+'Export this copy','btn')+
 btn(conflict?'confirmReload':'retrySave',conflict?'Use server copy':'Retry save','btn primary')+'</div>')
}
function account(){
 const active=Object.values(user.pipe).filter(n=>n<4).length;
 const alert=myTrade();
 const intro='<section class="acctHero"><div class="acctLabel">Private workspace</div><div class="acctPerson">'+avatar(user.name,'big')+
 '<div class="al"><h2>'+esc(user.name)+'</h2><p>'+esc(user.role)+' · '+esc(user.company)+'</p></div>'+
 btn('edit',icon('Pencil',16)+'Edit','btn')+'</div>'+
 '<div class="accountStats">'+[['saved','Saved',user.saved.length],['pipeline','Active leads',active],['alerts','Follow-ups',followRows().length]].map(([dest,label,n])=>btn('go:'+dest,'<b>'+n+'</b><small>'+label+'</small>')).join('')+'</div></section>';
 const links=(url,k,title,body)=>'<a class="line" href="'+url+'"><span class="tile">'+icon(k,20)+'</span><span class="al"><b>'+title+'</b><small>'+body+'</small></span>'+icon('ChevronRight',17)+'</a>';
 const territory=line('editWatch','MapPinned','Trade and service area',esc(alert.trade)+' · '+esc(alert.region||'East Bay'))+
 line('layout','PanelsTopLeft','Start page and layout',esc(user.defaultView||'All projects')+' · '+(user.compact?'Compact':'Standard'))+
 line('go:searches','Search','Saved searches',user.searches.length+' saved')+line('quality','ShieldCheck','Data quality','Sources, dates and flagged records')+
 line('reviewFilter:11','EyeOff','Hidden from For you',(fieldState().hidden?.length||0)+' projects')+line('go:insights','ChartNoAxesCombined','Market insights');
 const data='<div class="privateLine">'+icon('Cloud',18)+'<span data-cloud-label>'+cloudText()+'</span></div>'+
 line('backup','Download','Download workspace','Profile, saved searches, pipeline, notes and reminders')+
 line('go:brand','Component','About Terrivant','Coverage and brand assets');
 return '<div class="wide accountPage">'+intro+'<div class="accountGrid"><div>'+block('Preferences',territory)+block('Inbox',toggle('digest','Trade and search updates','Matches in your Terrivant inbox')+toggle('updates','Project activity','Record changes and market summaries')+line('go:alerts','Bell','View inbox',unread()+' unread'))+
 '</div><div>'+block('Account',links('/account','CreditCard','Billing, email alerts &amp; sign out','Manage delivery and account access')+links('/signals','Activity','Bid watch','Monitor agency notices and deadlines')+links('/directory','HardHat','Firm directory','Find general contractors and developers'))+block('Workspace and data',data)+'</div></div></div>'
}
function layoutOptions(){
 sheet('Workspace preferences',form('layoutForm',field('home','Open Explore on',user.defaultView||'All projects',['All projects','For you','Team contacts'].map(x=>[x,x]))+
 field('compact','Result spacing',user.compact?'yes':'no',[['Standard','no'],['Compact','yes']])+
 '<p class="muted">The Team contacts view shows recent records with a checked builder or applicant listing. For you also considers your trade, location and preferred stage.</p>','Save preferences'))
}
function initialView(){
 q={};sort=modes[0];sel=undefined;view='Split';
 if(real&&user&&['For you','Team contacts'].includes(user.defaultView)){q.quality=user.defaultView;sort='Best fit'}
}
function workspaceAction(act,i){
 switch(act){

 case 'recover':cloudRecovery();break;
 case 'retrySave':closePanel();saveProfile();break;
 case 'confirmReload':sheet('Load saved workspace?','<div class="pad"><p>Your unsynced changes in this tab will be replaced with the last saved copy.</p>'+btn('reloadProfile','Load saved copy','btn primary')+'</div>');break;
 case 'reloadProfile':closePanel();loadProfile(true);break;
 case 'backup':download('Terrivant-workspace-'+calendarDay()+'.json','application/json',JSON.stringify({exported:new Date().toISOString(),profile:mem.accounts[mem.uid]},null,2));say('Workspace exported');break;
 case 'layout':layoutOptions();break;
 default:return false
 }
 return true
}
function workspaceSubmit(id,v){

 if(id==='layoutForm'){
  user.compact=v.compact==='yes';user.defaultView=v.home;persist();closePanel();render(false);say('Preferences saved');return true
 }
 return false
}
