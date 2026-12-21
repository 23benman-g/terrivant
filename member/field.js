// Trade outreach and map overlays. Private notes, filters and reminders belong to the signed-in workspace.
const publicTabs=['Overview','Contacts','Timeline','Notes','Source'];
const deskFor=j=>j.id===80?fieldData.desks[0]:fieldData.desks.find(d=>d.cities.includes(j.city));
const teamFor=j=>{
 const list=(contactsByJob.get(j.id)||[]).filter(p=>!p.identity||(j.city===p.identity[0]&&j.name===p.identity[1]&&j.address===p.identity[2]));
 if(!j.changed||!records[j.id]||records[j.id].address===j.address&&records[j.id].source===j.source)return list;
 return list.filter(p=>p.identity||p.source===j.source||p.additional&&followupFor(j))
};
const eventsFor=j=>allMilestones(j,fieldData.dates.filter(d=>d.ids.includes(j.id)&&(!j.changed||!records[j.id]||j.address===records[j.id].address||j.source===d.source)));
const fieldState=()=>user.eastBay;
const publicPoint=j=>j.changed&&records[j.id]&&records[j.id].address!==j.address?undefined:fieldData.points[j.id];
const pointFor=j=>fieldState().pins?.[j.id]||publicPoint(j);
const calendarDay=(plus=0)=>new Date(Date.now()+plus*86400000).toLocaleDateString('sv-SE',{timeZone:'America/Los_Angeles'});
const prettyDay=d=>new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
const pointKind=p=>p?.custom?'Your pin':p?.kind==='address'?'County address point':p?.kind==='parcel'?'Assessor parcel':p?.kind==='anchor'?'Area reference':p?.estimate?'Street estimate':p?'Published point':'Area only';
let networkTab=0,street=null,streetRows=[],streetPick=null,streetEdit=false,streetMarker=null,feedState=null;
const netTabs=['Contractors','Project teams','Planning','Sources'];
const dialString=number=>String(number||'').replace(/(?:ext\.?|x)\s*(\d+)/i,',$1').replace(/[^0-9+,]/g,'');
const sourceButton=(url,label)=>outbound(url,label,'ExternalLink','smallRef');
function contactBlock(p,j=null,kind='person',idx=0){
 const linked=kind==='person'&&!j?p.ids.map(id=>publicJobs[id]).filter(Boolean):[];
 const tag=kind==='partner'?p.area:kind==='desk'&&!j?p.cities.join(' · '):p.role;
 const phone=dialString(p.phone);
 return '<article class="reach"><div class="rtitle"><span class="tile">'+icon(kind==='desk'?'Landmark':kind==='partner'?'HardHat':'ContactRound',20)+'</span><div><b>'+esc(p.name)+'</b><small>'+esc(tag)+'</small>'+(p.listed?'<small class="listCheck">'+icon('BookOpenCheck',13)+' Listing checked '+prettyDay(p.listed)+'</small>':p.phoneMatched?'<small class="listCheck">'+icon('FileText',13)+' Name and phone matched to filing · '+prettyDay(p.phoneMatched)+'</small>':'<small class="unconfirmed">Confirm details with the source</small>')+'</div></div>'+
 contactEvidence(p)+(linked.length?'<div class="connections">'+linked.map(t=>btn('job:'+t.id,esc(t.name)+' · '+esc(t.city),'link')).join('')+'</div>':'')+
 (kind==='person'&&p.historic?'<p class="concern">Earlier listing. Confirm that this contact is still involved.</p>':'')+
 (p.note?'<p class="sourceNote">'+esc(p.note)+'</p>':'')+'<div class="touch">'+(p.phone?'<a href="tel:'+phone+'">'+icon('Phone',16)+esc(p.phone)+(p.alternatePhone?' · M/T/Th':'')+'</a>':'')+(p.alternatePhone?'<a href="tel:'+p.alternatePhone.replace(/\D/g,'')+'">'+icon('Phone',16)+esc(p.alternatePhone)+' · W/F</a>':'')+(p.email?'<a href="mailto:'+esc(p.email)+'">'+icon('Mail',16)+esc(p.email)+'</a>':'')+'</div>'+
 '<div class="reachacts">'+(kind==='partner'?outbound(p.source,'Trade partner info','ClipboardCheck','btn primary'):'')+
 btn('compose:'+(j?.id??-1)+':'+kind+'-'+idx,icon('PencilLine',16)+(p.email?'Draft email':p.phone?'Call script':'Draft introduction'),kind==='partner'?'btn':'btn primary')+
 (kind!=='partner'?sourceButton(p.source,!p.phone&&!p.email?'Contact page':'Source'):'')+(p.addendum?sourceButton(p.addendum,'Addendum 1'):'')+(p.bluebook?sourceButton(p.bluebook,'The Blue Book'):'')+(p.routeSource&&p.routeSource!==p.contactSource?sourceButton(p.routeSource,'Contact record'):'')+(p.contractorSource&&p.contractorSource!==p.source?sourceButton(p.contractorSource,'Project record'):'')+(p.nameSource?sourceButton(p.nameSource,'Staff listing'):'')+(p.notice?sourceButton(p.notice,'Blue Book notice'):'')+(p.contactSource&&p.contactSource!==p.source?sourceButton(p.contactSource,'Office'):'')+'</div></article>'
}
function intro(j,which){
 const [kind,num]=which.split('-'),p=kind==='partner'?fieldData.firms[num]:kind==='desk'?fieldData.desks[num]:fieldData.people[num];
 if(!p)return;
 j=j||((p.ids?.length===1)?publicJobs[p.ids[0]]:null);
 const trade=myTrade().trade.toLowerCase();
 const subject=(j?j.name:'Trade partner registration')+' · '+myTrade().trade;
 const ref=j?' for '+j.name+' at '+j.address+', '+j.city+(j.ref?' ('+j.ref+')':''):'';
 const ask=kind==='desk'||businessRole(p)==='Agency'?'Could you point me to the public project file and the applicant or project manager'+ref+'? I’m looking for the current status and any published construction schedule.':kind==='partner'?'How do we join your East Bay bid list for '+trade+' work? I can provide references and qualifications.':'Who is managing subcontractor bids'+ref+'? We’re interested in the '+trade+' scope. Could you share the prequalification process and any upcoming bid dates?';
 const msg='Hello,\n\n'+ask+'\n\nThank you,\n'+(privateUser()?user.name+'\n'+user.company:'[Your name]\n[Your company]');
 pushHistory();
 sheet(p.email||!p.phone?'Draft an introduction':'Call script','<div class="pad"><h3>'+esc(p.name)+'</h3><p>'+esc(p.email||p.phone||'')+'</p><label class="field"><span>Message</span><textarea id="draftmsg" rows="9">'+esc(msg)+'</textarea></label><p class="muted">Review your introduction before sharing it. You decide when to call or send.</p><div class="reachacts">'+btn('copy',icon('Copy',16)+'Copy','btn')+(p.email?'<a id="sendIntro" class="btn primary">Open email</a>':p.phone?'<a class="btn primary" href="tel:'+dialString(p.phone)+'">Call office</a>':sourceButton(p.contactSource||p.source,'Contact page'))+'</div></div>','',!!hist.length);
 const update=()=>{if(p.email)$('#sendIntro').href='mailto:'+p.email+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent($('#draftmsg').value)};
 update();$('#draftmsg').oninput=update;
}
function contactTab(j){
 const first=preferred(j),people=teamFor(j).slice().sort((a,b)=>Number(b===first)-Number(a===first)),d=deskFor(j);
 return '<a class="btn primary" href="/find-work?project='+j.id+'">Trade deadlines, bidders and project team →</a>'+tenderContacts(j)+organizationPanel(j)+'<h3>Project contacts</h3>'+(people.length?'<p class="muted">Published contacts may have changed. Check who handles bids before sending an introduction.</p>'+people.map(p=>contactBlock(p,j,'person',fieldData.people.indexOf(p))).join(''):'<p class="muted">No project team is listed yet. Ask the planning office for the applicant or public case file.</p>')+
 (d?'<h3>Local planning office</h3><p class="muted">'+([356,447].includes(j.id)?'For local context only. Contact the regional lead agency for this project.':'Ask about public records and permits. This office does not award private bids.')+'</p>'+contactBlock(d,j,'desk',fieldData.desks.indexOf(d)):'')+
 line('partnerList','HardHat','Find general contractors','Browse trade partner registration pages')
}
function networkHTML(){
 const notes=['Find a general contractor’s trade registration page. Confirm project assignments directly with each firm.','Find a project contact by name, role, project or city. Tap the project name to see its records.','Ask for a case file or a permit update. County desks cover unincorporated areas.','Select a publisher to see its projects.'];
 return '<div class="wide"><div class="sectionintro"><div><h2>East Bay network</h2><a href="/directory" class="link">Contractor and developer directory</a></div>'+searchbar('firmquery','Search names, projects, cities…',directoryQ)+'</div>'+scrolltabs(netTabs,netTabs[networkTab],'network')+'<p class="muted">'+notes[networkTab]+'</p><div id="firms">'+networkRows()+'</div></div>'
}
function networkRows(max=24){
 if(networkTab===3)return agencyList();
 const arr=[fieldData.firms,fieldData.people,fieldData.desks][networkTab],term=directoryQ.toLowerCase().trim();
 const results=arr.map((p,i)=>{
 const names=(p.ids||[]).map(id=>publicJobs[id]?.name+' '+publicJobs[id]?.city);
 if(![p.name,p.role,p.area,p.email,p.phone,...(p.cities||[]),...names].join(' ').toLowerCase().includes(term))return '';
 return i
 }).filter(i=>Number.isInteger(i)&&(networkTab!==1||arr[i].ids.length));
 return results.slice(0,max).map(i=>contactBlock(arr[i],null,['partner','person','desk'][networkTab],i)).join('')+
  (results.length>max?btn('moreContacts:'+max,'Show more · '+(results.length-max)+' remaining','btn networkMore'):'')||empty('Search','No matches','Try another name or city.')
}
function outreach(j){
 const calls=bidList(j).map(b=>bidState(b));
 if(calls.includes('open'))return ['Review the bid documents','Check addenda, licenses and required site visits before preparing a response.'];
 if(calls.includes('restricted'))return ['Check eligibility','The prime bid may be limited to qualified firms or attendees. Check the official documents for subcontracting options.'];
 if(calls.includes('award'))return ['Check the awarded scope','Review the selected firm and contract limits. Further trade work is unconfirmed.'];
 if(calls.length)return ['Check the latest notice','There is no confirmed open call for this package. Check with the issuing agency before pricing.'];
 const r=reviewOf(j);
 if(r.issue&&j.stage!=='Closed')return ['Confirm status first',esc(r.flags[0]||'Ask the agency for the latest record and confirm this project is moving ahead.')];
 return ({
 Proposed:['Find the applicant','Ask who is leading design and whether they need early cost input.'],
 Planned:['Introduce your trade','Ask the developer for the design team and the expected bid calendar.'],
 'In review':['Check the next hearing','Ask the planner what is under review. Ask the project team when they will begin qualifying trades.'],
 Approved:['Ask for the bid list','Confirm the permit status and ask who is collecting subcontractor pricing.'],
 Construction:['Check for open scopes','Ask the builder about remaining packages, change work or later phases.'],
 Closed:['Check the final record','Confirm the outcome before making plans.']
 })[j.stage]||['Check status','Check the published source for updates.']
}
function timeline(j){
 const a=outreach(j),ls=eventsFor(j),due=fieldState().due?.[j.id],progress=['Proposed','Planned','In review','Approved','Construction'];
 return '<div class="stageTrack" aria-label="Reported phase">'+progress.map(p=>'<span class="'+(p===j.stage?'current':'')+'" title="'+p+'"></span>').join('')+'</div><h3>'+esc(j.stage)+'</h3><div class="advice"><small>Suggested outreach</small><b>'+a[0]+'</b><p>'+a[1]+'</p>'+btn('contactJob:'+j.id,'View contacts','link')+'</div>'+
 '<form id="followForm" class="follow"><label for="whenFollow">My follow-up</label><div class="reachacts"><input id="whenFollow" type="date" min="2000-01-01" max="2099-12-31" name="when" required value="'+esc(due||calendarDay(7))+'"><button class="btn primary">'+(due?'Update':'Remind me')+'</button>'+(due?ib('doneFollow:'+j.id,'Check','Mark done','',19):'')+'</div><small>'+(due?'In your inbox · '+prettyDay(due):'Reminders appear in your Terrivant inbox.')+'</small></form>'+
 (due?btn('calendarOne:'+j.id,icon('CalendarPlus',16)+'Save reminder to calendar','link'):'')+'<h3>Published milestones</h3>'+(ls.length?ls.map(e=>'<div class="milestone"><b>'+esc(e.when)+'</b><p>'+esc(e.event)+'</p>'+sourceButton(e.source,'Record')+'</div>').join(''):'<p class="muted">No published milestone dates on file. The record date is not a bid deadline.</p>')+
 '<p class="muted">Targets can move. Confirm dates with the project team.</p>'
}
function quickActions(j){
 const c=teamFor(j).length,point=pointFor(j);
 return '<div class="quickRow">'+btn('contactJob:'+j.id,icon('ContactRound',18)+(c?'Contacts · '+c:'Planning office'),'btn primary')+btn('street:'+j.id,icon('MapPin',17)+(point?'Site map':'Locate site'),'btn')+'</div>'+line('timeJob:'+j.id,'CalendarClock',outreach(j)[0],fieldState().due?.[j.id]?'Follow up '+prettyDay(fieldState().due[j.id]):'Timeline & reminders')
}
function followRows(){
 return Object.entries(fieldState().due||{}).filter(([id])=>jobs[id]).sort((a,b)=>a[1].localeCompare(b[1])).map(([id,date])=>({id:5000000+Number(id),title:(date<calendarDay()?'Overdue · ':date===calendarDay()?'Today · ':'Follow up · ')+jobs[id].name,desc:prettyDay(date)+' · '+jobs[id].city,dest:'timeJob:'+id}))
}
function myTrade(){
 const f=fieldState(),trade=f.watchTrade||user.trade;
 return {trade,region:f.watchCity||'',progress:f.watchPhase||''}
}
function tradePrefs(){
 const t=myTrade();
 sheet('Trade preferences',form('watchForm',field('specialty','Trade',t.trade,trades.map(a=>[a,a]))+field('place','Location',t.region,[['Entire East Bay',''],...categories.region.map(a=>[a,a])])+field('progress','Progress',t.progress,[['All stages in inbox',''],...categories.progress.map(a=>[a,a])])+'<p class="muted">Your inbox highlights matching changes. For you prioritizes recent, stage-checked projects and defaults to preconstruction. Trades are estimated from the project type. No emails are sent.</p>','Save preferences'))
}
function tradeNotices(){
 let query=myTrade(),matches=searchResults(query,false).filter(j=>!reviewOf(j).issue&&!fieldState().hidden?.includes(j.id));
 const n=matches.filter(j=>j.changed).sort((a,b)=>b.changed-a.changed);
 const items=n.slice(0,25).map(j=>({id:10000000+j.changed*100000+j.id,title:j.name,desc:query.trade+' · '+j.city+' · '+j.changeNote,dest:'job:'+j.id}));
 return [...followRows(),...(user.digest?[{id:7000000,title:query.trade+' records',desc:matches.length+' possible matches · '+(query.region||'East Bay')+' · '+(query.progress||'All stages'),dest:'myTrade'},...items]:[])]
}
function inboxHeader(){
 return '<div class="advice"><small>Trade alerts</small><b>'+esc(myTrade().trade)+' · '+esc(myTrade().region||'East Bay')+'</b><div class="quickRow">'+btn('myTrade','See matches','btn primary')+btn('editWatch','Edit alerts','btn')+'</div><p class="muted">'+syncLabel()+'</p><a href="/account" class="link">Manage daily email alerts</a></div>'
}
function syncLabel(){
 if(feedState?.unavailable)return 'Feed offline · Showing the last available records';
 const f=feedState?.checks?.[0];
 return f?'Latest review · '+esc(new Date(f.at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Los_Angeles'}))+' · '+f.sources.length+(f.sources.length===1?' source page':' source pages')+' · '+f.count+(f.count===1?' change':' changes'):feedState?.unavailable?'Using saved records. Refresh to retry the update feed.':'Base inventory · Dec 20, 2026'
}
function fieldFilter(j,r){
 if(r.access==='Additional filing details')return filings(j).length>0; // Older saved searches
 if(r.access==='Named organizations')return firmsIn(j).length>0;
 if(r.access==='Parcel number')return /\b(?:APN|parcel (?:number|no\.|#)|assessor.s parcel)/i.test([j.ref,...filings(j).map(s=>s.ref)].join(' '));
 if(r.access==='Reported size')return Boolean(j.units||j.area);
 if(r.access==='Documented trade scope')return r.trade?mentionedTrades(j).includes(r.trade):mentionedTrades(j).length>0;
 if(!r.access)return true;
 if(r.access==='Builder or applicant with checked details')return teamFor(j).some(leadContact);
 if(r.access==='County address point')return publicPoint(j)?.kind==='address';
 if(r.access==='Parcel reference')return publicPoint(j)?.kind==='parcel';
 if(r.access==='Published points')return pointKind(publicPoint(j))==='Published point';
 if(r.access==='Builder, applicant or designer')return teamFor(j).some(isTeam);
 if(r.access==='Checked contact or phone match')return teamFor(j).some(p=>p.listed||p.phoneMatched);
 return r.access==='Project contacts'?teamFor(j).length>0:r.access==='Dated milestones'?eventsFor(j).length>0:r.access==='Updated records'?!!j.changed:!!pointFor(j)
}
function fieldAction(act,i,w){
 const j=jobs[i];
 switch(act){
 case 'moreContacts':$('#firms').innerHTML=networkRows(i+24);break;
 case 'network':networkTab=i;directoryQ='';render();break;
 case 'partnerList':networkTab=0;directoryQ='';navTo('directory');break;
 case 'contactJob':detail(i,'Contacts');break;
 case 'timeJob':detail(i,'Timeline');break;
 case 'compose':intro(j,w);break;
 case 'editWatch':tradePrefs();break;
 case 'myTrade':navTo('explore');q={...myTrade(),quality:'Trade alerts'};view='Split';sel=undefined;render();break;
 case 'doneFollow':delete fieldState().due[i];persist();render(false);detail(i,'Timeline');break;
 case 'street':showStreet(j);break;
 case 'streetPick':chooseStreet(i,true);break;
 case 'mapEdit':startPin(j);break;
 case 'savePoint':savePoint(j);break;
 case 'clearPoint':delete fieldState().pins[i];persist();detail(i);break;
 case 'mapDetail':detail(i);break;
 default:return false
 }
 return true
}
function fieldSubmit(id,v){
 const f=fieldState();
 if(id==='followForm'){
  (f.due??={})[detailId]=v.when;user.seen=user.seen.filter(k=>k!==5000000+detailId);persist();render(false);detail(detailId,'Timeline');return true
 }
 if(id==='watchForm'){
  f.watchTrade=v.specialty;f.watchCity=v.place;f.watchPhase=v.progress;user.trade=v.specialty;user.seen=user.seen.filter(k=>k!==7000000);persist();closePanel();render();say('Trade preferences saved');return true
 }
 return false
}
