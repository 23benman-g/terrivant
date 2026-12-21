// Keep source dates, field checks, location precision and user follow-ups independent.
const qualityOptions=['Stage checked','Record reviewed','Text match only','Source only','Needs review','Older than 6 months','No exact month','Funding or hold','My flags','For you','Team contacts','Hidden projects','Recently checked','Trade alerts'];
let researchStamp='',researchKey=-1;
function asOfDay(){
 const key=Math.floor(Date.now()/60000);
 if(researchKey!==key){researchKey=key;researchStamp=calendarDay()}
 return researchStamp
}
const monthAge=j=>{
 const now=asOfDay().split('-');return j.dateIndex?12*(+now[0])+(+now[1])-1-j.dateIndex:null
};
function recordPeriod(j){return !j.date?'Undated':!j.dateIndex?'Forecast period':j.dateIndex<2025*12?'Before 2025':j.date.slice(-4)}
const manualFlag=j=>feedState?.flags?.[j.id]?.category;
const reviewOf=j=>{
 const baseline=evidence[j.id];
 const current=baseline?.base===j.source&&(!j.changed||j.changed===1&&j.id>=records.length)?baseline:null;
 const updated=j.audit?.source===j.source?j.audit:null;
 const check=updated?{previousSource:baseline?.previousSource,previousStage:baseline?.previousStage,...updated}:current||{};
 const flags=[...(baseline?.flags||[])];
 if(updated?.resolved&&(!baseline?.day||updated.day>=baseline.day))flags.length=0;
 if(updated?.flag&&!flags.includes(updated.flag))flags.unshift(updated.flag);
 if(!updated?.resolved&&feedNotes[j.id]?.caution&&filings(j)[0]?.source.split('#')[0]===j.source)flags.unshift(feedNotes[j.id].caution);
 const extra=followupFor(j);
 if(extra?.label==='Conflicting details')flags.unshift(extra.note);
 if(j.id===44&&j.procurement?.some(b=>b.kind==='award'&&b.source===extra?.url)){
  const stale=flags.findIndex(t=>t.includes('No award is confirmed on the page.'));
  if(stale>=0)flags.splice(stale,1);
 }
 if(manualFlag(j))flags.unshift('Your flag · '+manualFlag(j));
 const stageOK=!!check.checked?.includes('stage'),manual=!!check.checked?.length;
 const age=monthAge(j);
 if(age!==null&&age<0)flags.unshift('Future date. Verify the publication month.');
 const old=age!==null&&age>6,unknown=age===null;
 const blocked=flags.some(t=>/unfunded|on hold|awaits funding|no funding|lease.{0,30}terminated|funding (?:gap|pending)/i.test(t));
 const expired=check.day&&asOfDay()>new Date(Date.parse(check.day+'T12:00:00Z')+180*86400000).toISOString().slice(0,10);
 const secondary=!!check.secondary||sector(j)==='Secondary report';
 const issue=secondary||flags.length>0||old||unknown||!!expired||!stageOK||j.stage==='Closed';
 const level=stageOK?'Stage checked':manual?'Record reviewed':check.match?'Text match only':'Source only';
 let label=level,paint=stageOK?'checked':'neutral',glyph=stageOK?'ShieldCheck':'FileText';
 if(old||expired||flags.length||unknown){
  paint='warn';glyph='CircleAlert';
  label=manualFlag(j)?'Your flag':blocked?(flags.some(x=>/on hold/i.test(x))?'On hold':'Check funding'):flags.length?'Check details':old?'Older record':expired?'Recheck stage':j.date?'Forecast only':'Undated record'
 }
 if(secondary&&!flags.length&&!old&&!expired&&!unknown){paint='neutral';label='News report';glyph='FileText'}
 if(j.stage==='Closed'){paint='neutral';label='Closed';glyph='Archive'}
 return {check,secondary,flags,stageOK,manual,level,age,old,unknown,blocked,expired,issue,paint,label,glyph}
};
const contactsByJob=new Map();
function indexPeople(){
 attachReviewedContacts();
 if(typeof researchTeams!=='undefined'){
  const matches=new Set();
  const extra=[];
  for(const [key,set] of Object.entries(researchTeams)){
   const id=Number(key),j=publicJobs[id];
   if(!j||![j.city,j.name,j.address,j.source].every((v,i)=>(v??null)===set.identity[i]))continue;
   matches.add(id);
   for(const c of set.people){
    if(!c.name||!c.role||!c.source||!(c.phone||c.email))continue;
    extra.push({...c,ids:[id],research:true,identity:set.identity,listed:c.asOf||c.listed});
   }
  }
  // Rebuild on live feed changes, keeping original multi-project contacts
  // available for any project whose identity no longer matches this edition.
  fieldData.people=fieldData.people.filter(c=>!c.research).map(c=>{
   const original=c.originalIds||c.ids;
   return {...c,originalIds:original,ids:original.filter(id=>!matches.has(id)||c.liveId===id&&!extra.some(e=>e.ids[0]===id&&e.name===c.name))};
  }).concat(extra);
 }
 contactsByJob.clear();
 for(const p of fieldData.people)for(const id of p.ids){
  if(!contactsByJob.has(id))contactsByJob.set(id,[]);
  contactsByJob.get(id).push(p)
 }
}
indexPeople();
function businessRole(p){
 if(!p)return 'Planning office';
 const r=p.role.toLowerCase();
 if(p.cities)return 'Planning office';
 if(p.filingRole==='Lead/Public Agency'||/\.gov$/i.test(p.email||''))return 'Agency';
 if(p.design||/architect|designer|engineer/.test(r))return 'Design firm';
 if(p.filingRole==='Project Applicant')return 'Applicant or owner';
 if(p.filingRole==='Consulting Firm')return 'Consultant';
 if(/general contractor|design-build contractor|nonprofit builder|builder ·/.test(r))return 'Builder';
 if(/developer|applicant|project owner|project sponsor/.test(r))return 'Applicant or owner';

 if(/agency|planner|public works|city |planning|regulatory|county|community development|project inquiries|environmental analyst|housing analyst|contract administration/.test(r)||/\.gov$/i.test(p.email||''))return 'Agency';
 return 'Project contact'
}
function isTeam(p){return ['Builder','Applicant or owner','Design firm'].includes(businessRole(p))}
function preferred(j){
 const team=teamFor(j);
 return team.find(c=>businessRole(c)==='Builder'&&leadContact(c))||team.find(leadContact)||team.find(c=>businessRole(c)==='Builder')||team.find(isTeam)||team[0]||deskFor(j)
}
function sector(j){
 if(j.sourceType==='secondary'||/YIMBY|What Now|Contra Costa News|AreaMatter|Open Publica|MyTownView|Beyond the Creek|Berkeleyside|Chronicle|East Bay Times|Mercury News|San José Spotlight|Oaklandside|Times Herald|East Bay Express|News24|Diablo Magazine|Local News|Business Times|Diablo Gazette|BizJournals|Berkeley Scanner|Dublin Patch|Pleasanton Weekly|The Independent|Livermore Vine|Richmond Standard|The Real Deal/i.test(j.publisher))return 'Secondary report';
 if(j.sourceType==='company'||/Colliers|MidPen|Resources for Community/.test(j.publisher))return 'Company publication';
 return 'Public agency'
}
function fitsTrade(j){
 const t=myTrade(),r=reviewOf(j);
 return !fieldState().hidden?.includes(j.id)&&!r.issue&&sector(j)!=='Secondary report'&&j.stage!=='Closed'&&(j.trades.includes(t.trade)||mentionedTrades(j).includes(t.trade))&&(!t.region||t.region===j.city||t.region===j.county+' County')&&
 (t.progress==='Construction'?j.stage==='Construction':j.stage!=='Construction')
}
function qualityMatch(j,filter){
 if(!filter)return true;
 if(filter==='Site flags')filter='My flags';
 const r=reviewOf(j);
 if(filter==='For you')return fitsTrade(j);
 if(filter==='Hidden projects')return !!fieldState().hidden?.includes(j.id);
 if(filter==='Team contacts')return directProject(j);
 if(filter==='Recently checked')return !r.issue&&sector(j)!=='Secondary report';
 if(filter==='Trade alerts')return !r.issue&&!fieldState().hidden?.includes(j.id);
 if(filter==='Needs review')return !!r.issue;
 if(filter==='Funding or hold')return r.blocked;
 if(filter==='My flags')return !!manualFlag(j);
 if(filter==='Older than 6 months')return r.old;
 if(filter==='No exact month')return r.unknown;
 return filter===r.level
}
function leadRank(j){
  const r=reviewOf(j);
  const selected=q.trade||myTrade().trade;
  const documented=mentionedTrades(j).includes(selected);
  const actionable=!r.issue&&documented&&bidList(j).some(b=>bidState(b)==='open');
  return (actionable?18:0)+(documented?7:0)+(fitsTrade(j)?24:0)+(r.issue?0:12)+(teamFor(j).some(leadContact)?8:0)+(teamFor(j).some(isTeam)?4:0)+(teamFor(j).some(p=>isTeam(p)&&(p.listed||p.phoneMatched))?2:0)+(j.stage==='Approved'?1:0)
}
function byFit(list){
 const ranks=new Map(list.map(j=>[j.id,leadRank(j)]));
 return list.sort((a,b)=>ranks.get(b.id)-ranks.get(a.id)||b.dateIndex-a.dateIndex||a.name.localeCompare(b.name))
}
const proofBadge=r=>'<span class="confidence '+r.paint+'">'+icon(r.glyph,16)+esc(r.label)+'</span>';
function evidenceBar(){
 if(real&&page==='saved')return savedActions();
 if(!real||page!=='explore')return '';
 const personal=q.quality==='For you',direct=q.quality==='Team contacts';
 const selected=(act,name,on)=>btn(act,name,'lens '+(on?'selected':''),'aria-pressed="'+on+'"');
 return '<div class="evidenceBar">'+selected('allJobs',mobile?'All':'All projects',!q.quality&&!q.bid&&!q.layer)+selected('bidFilter:1',(mobile?'Bids':'Open bids')+' '+publicJobs.filter(j=>j.stage!=='Closed'&&bidMatch(j,bidLabels.open)).length,q.bid===bidLabels.open||q.layer==='Open bids')+selected('tailored','For you',personal)+selected('direct',mobile?'Contacts':'Team contacts',direct)+
 (mobile?btn('changes',icon('Activity',17),'lens changeMobile','aria-label="Project updates" title="Project updates"'):'')+btn('quality',icon(feedState?.unavailable?'CloudOff':'ShieldCheck',17)+(mobile?'':feedState?.unavailable?'Feed offline':'Data quality'),'lens info '+(q.quality&&!personal&&!direct?'selected':''),'aria-label="Data quality and bid status" title="Data quality and bid status"')+'</div>'
}
function projectIcon(j){
 const k={Education:'School',Housing:'House',Parks:'Trees',Industrial:'Factory',Infrastructure:'Route',Civic:'Landmark',Healthcare:'Hospital',Retail:'Store',Hospitality:'Hotel'}[j.type]||'Building2';
 return '<span class="kindTile '+k+'">'+icon(k,23)+'</span>'
}
function priorityContact(j,team){
 if(sort!=='Contacts first')return '';
 const person=bidList(j).find(b=>b.contact)?.contact||team.find(p=>!p.historic&&(p.phone||p.email))||team.find(p=>!p.historic);
 if(!person?.name)return '';
 const methods=[person.phone?'Phone':'',person.email?'Email':''].filter(Boolean);
 return '<span class="contactLine">'+esc(person.name)+(methods.length?'<small> · '+methods.join(' / ')+'</small>':'')+'</span>'
}
function listingTrade(j){
 const trade=q.trade||myTrade().trade;
 if(!mentionedTrades(j).includes(trade))return '';
 return '<span class="listingTrade">'+icon('HardHat',15)+esc(trade)+' in record</span>'
}
function listingCard(j){
 const r=reviewOf(j),team=teamFor(j),label=team.length?businessRole(preferred(j)):'Planning office';
 const how=bidList(j).some(b=>b.contact)?'Bid contact':team.length&&preferred(j)?.historic?'Earlier contact':team.length?(label==='Applicant or owner'?'Owner / applicant':label==='Agency'?'Agency contact':label):'Planning office';
 const info=j.units?number(j.units)+' '+unitLabel(j):j.area?number(j.area)+' sf':j.value?'$'+j.value+'M':'';
 const meta=[j.type,info].filter(Boolean).join(' · ');
 return '<article class="card researchCard '+(j.id===sel?'sel':'')+'" data-id="'+j.id+'">'+
 btn('job:'+j.id,projectIcon(j)+'<div class="cardwords">'+areaImage(j)+'<div class="row status">'+stage(j)+'<span class="when">'+esc(j.date||'Undated')+'</span></div><h3>'+esc(j.name)+'</h3><div class="loc">'+icon('MapPin',15)+esc(j.city)+'<span>·</span>'+esc(meta)+'</div>'+bidTag(j)+listingTrade(j)+priorityContact(j,team)+cardSummary(j)+'</div>','maincard')+
 bookmark(j)+'<div class="researchFoot">'+btn('proof:'+j.id,proofBadge(r),'','aria-label="'+esc(r.label+' · '+j.name)+'"')+
 btn('contactJob:'+j.id,icon(label==='Agency'||!team.length?'Landmark':'ContactRound',16)+esc(how),'')+'</div></article>'
}
function statusSummary(j){
 const r=reviewOf(j);
 const msg=r.flags[0]||(r.secondary?'Local coverage. Check the current status with the agency.':r.old?'Check for a newer filing before outreach.':r.unknown?'The record has no specific publication month.':r.expired?'The last stage check is over 180 days old.':r.check.note||'Confirm the stage with the agency before bidding.');
 return btn('proof:'+j.id,'<span>'+proofBadge(r)+'<small>'+esc(msg)+'</small></span>'+icon('ChevronRight',16),'summaryCheck '+r.paint)
}
function qualityPanel(){
 const all=publicJobs,count=filter=>all.filter(j=>qualityMatch(j,filter)).length;
 const checks=qualityOptions.slice(0,4).map(count);
 const names=['Stage checked','Other fields checked','Text match only','Source only'];
 const descriptions=['The report supports the listed phase.','The review covered details such as the address or scope.','A case number, street address or project name matched the document text.','The listing links to a source. Its details still need review.'];
 const current=feedState?.checks?.[0];
 const n=checks[0]+checks[1];
 const card=(feedState?.unavailable?'<div class="concern">Live updates and saved flags may be missing. Reconnect and refresh before outreach.</div>':'')+'<div class="healthHead"><div><b>'+n+'</b><span> of '+all.length+' records</span></div><p>with at least one field checked</p><div class="spectrum">'+checks.map(c=>'<i style="flex:'+c+'"></i>').join('')+'</div></div>';
 const data=checks.map((n,i)=>!n?'':btn('reviewFilter:'+i,'<i class="legendDot tone'+i+'"></i><span class="al"><b>'+names[i]+'</b><small>'+descriptions[i]+'</small></span><strong>'+n+'</strong>','line scoreLine')).join('');
 const labels=['Needs review','Over six months old','Missing a specific month','Funding or hold issues','My flags'];
 const alerts=btn('reviewFilter:12','<span>Recent with stage checked</span><strong>'+count('Recently checked')+'</strong>','inspect')+labels.map((text,i)=>btn('reviewFilter:'+(i+4),'<span>'+text+'</span><strong>'+count(qualityOptions[i+4])+'</strong>','inspect')).join('');
 const direct=all.filter(j=>j.stage!=='Closed'&&teamFor(j).some(isTeam)).length,checked=all.filter(j=>j.stage!=='Closed'&&teamFor(j).some(c=>c.listed||c.phoneMatched)).length;
 const contacts='<h3>Contact coverage</h3>'+btn('direct','<span>Recent with team contacts</span><strong>'+count('Team contacts')+'</strong>','inspect')+btn('reachFilter:0','<span>Builder, applicant or designer</span><strong>'+direct+'</strong>','inspect')+btn('reachFilter:1','<span>Checked contact or phone match</span><strong>'+checked+'</strong>','inspect')+'<p class="muted">These counts exclude closed records. Listing checks compare published details. A phone match means the name and number appear together in a state filing. An office listing does not establish who awards contracts or whether anyone is accepting bids.</p>';
 const last=current?'<h3>Latest feed check</h3><p>'+syncLabel()+'</p>'+current.sources.map((s,i)=>sourceButton(s,'Record '+(i+1)+' · '+new URL(s).hostname.replace(/^www\./,''))).join(' '):'<p>'+syncLabel()+'</p>';
 sheet('Data quality','<div class="pad health">'+card+data+bidCoverage()+'<h3>Record freshness and flags</h3>'+alerts+'<p class="muted">Counts include archived projects and may overlap. Recent results require a dated record within six months and a stage check within 180 days. We exclude news-only evidence and unresolved flags. Confirm any bid opening with the team.</p>'+contacts+last+'<p class="muted">Daily reviews rotate across agencies. The date on a project refers to its own source, independent of the latest feed check. Counts include individual phases.</p></div>','drawer')
}
function proofPage(j){
 const r=reviewOf(j),p=pointFor(j),e=r.check;
 const tag=e.checked?.map(v=>({name:'Project name',scope:'Scope',address:'Address',stage:'Stage'})[v]).filter(Boolean).join(' · ');
 const notes=(r.secondary?'<div class="concern">Local reporting supports this record. Confirm progress with the permitting agency.</div>':'')+r.flags.map(s=>'<div class="concern">'+icon('TriangleAlert',17)+'<span>'+esc(s)+'</span></div>').join('');
 const dateMessage=r.expired?'This field check is over 180 days old. Review the latest filing.':r.old?'This source is more than six months old. Look for a later filing.':r.unknown?j.date?'The source covers a forecast period. Its exact publication month is unknown.':'The source has no recorded publication month.':'';
 const record='<section class="evidenceBox"><h3>'+esc(r.level)+'</h3>'+(tag?'<p class="checkedFields">'+esc(tag)+'</p>':'')+
 (e.day?'<small>'+(e.match?'Text compared ':'Reviewed ')+prettyDay(e.day)+'</small>':'')+
 '<p>'+esc(e.note||(e.match?'An automated comparison found the '+e.match+' in this document. Its stage still needs review.':'The linked source needs a field-by-field review.'))+'</p>'+
 (e.source&&e.source!==j.source?sourceButton(e.source,'Open evidence'):'')+(e.dateNote?'<p>'+esc(e.dateNote)+'</p>'+sourceButton(e.dateSource,'Dated document'):'')+(e.issueSource?sourceButton(e.issueSource,'Related update'):'')+(e.previousStage?'<p>Prior stage · '+esc(e.previousStage)+'</p>':'')+(e.previousSource?sourceButton(e.previousSource,'Earlier record'):'')+'</section>';
 return notes+(dateMessage?'<div class="concern">'+icon('Clock',16)+esc(dateMessage)+'</div>':'')+record+
 '<h3>Source details</h3>'+agencyLine(j)+label('Source type',sector(j))+label('Reported stage',esc(j.stage))+label('Map precision',pointKind(p))+
 (p?'<p class="muted">'+esc(p.note)+' · '+p.lat.toFixed(5)+', '+p.lon.toFixed(5)+'</p>'+(p.source?sourceButton(p.source,'Location source'):'')+(p.evidence?sourceButton(p.evidence,'Supporting record'):''):'')+
 '<p class="muted">A city approval or timeline does not guarantee funding, an active bid or an available contract.</p>'+
 line('flagCase:'+j.id,'Flag',manualFlag(j)?'Manage flag':'Flag for recheck',esc(manualFlag(j)||'Identify a detail to verify'))+
 line('publisher:'+sources.indexOf(j.publisher),'Landmark','More from this source',esc(j.publisher))
}
function tailoredNote(){
 if(!real||!q.quality||view==='Map')return '';
 if(q.quality==='Team contacts')return btn('quality',icon('ContactRound',17)+'<span><b>Project team listings</b><small>Recent records with a builder, owner or applicant phone or email. Confirm who handles bids.</small></span>','personalNote directNote');
 if(q.quality!=='For you')return btn('reviewClear',esc(q.quality)+icon('X',15),'citytag');
 const t=myTrade();
 return btn('editWatch','<span><b>'+esc(t.trade)+' · '+esc(t.region||'East Bay')+'</b><small>Stage checked · '+(t.progress==='Construction'?'In construction':'Before construction')+' · Within 6 months</small></span>'+icon('SlidersHorizontal',17),'personalNote')
}
function criteriaPanel(j){
 const reasons=['Project stage','Address or pin','Contact details','Funding or timing','Duplicate record','Broken source'];
 pushHistory();
 sheet('Flag for recheck',form('reportIssue','<h3>'+esc(j.name)+'</h3>'+field('category','What needs checking?',manualFlag(j)||reasons[0],reasons.map(d=>[d,d]))+
 '<p class="muted">Only you can see this flag. The project stays out of your recommendations until you clear it.</p><p role="status" id="flagStatus"></p>','Flag project',manualFlag(j)?btn('clearFlag:'+j.id,'Clear flag','link','type="button"'):''),'',true)
}
async function submitFlag(id,reason){
 const el=$('#flagStatus');
 if(!el)return;
 el.textContent='Saving…';
 try{
  const response=await fetch('/api/flags',{method:'POST',headers:{'Content-Type':'application/json','X-Terrivant':'recheck-v1'},body:JSON.stringify({id,category:reason})});
  if(!response.ok)throw Error();
  const data=await response.json();
  if(!data.ok)throw Error();
  feedState={...feedState,flags:data.flags};
  if(el.isConnected){hist.pop();render(false);detail(id,'Source')}
 }catch{el.textContent='Could not save the flag. Refresh your workspace and try again.'}
}
function researchAction(act,i){
 switch(act){
 case 'quality':qualityPanel();break;
 case 'reachFilter':closePanel();page='explore';q={access:i?'Checked contact or phone match':'Builder, applicant or designer'};view='Split';sort='Best fit';sel=undefined;render();break;
 case 'reviewFilter':closePanel();page='explore';q={quality:qualityOptions[i]};sort=[9,10,12].includes(i)?'Best fit':modes[0];view='Split';sel=undefined;render();break;
 case 'reviewClear':delete q.quality;sort=modes[0];render();break;
 case 'allJobs':q={};sort=modes[0];sel=undefined;render();break;
 case 'tailored':page='explore';q={quality:'For you'};sort='Best fit';sel=undefined;view='Split';render();break;
 case 'proof':detail(i,'Source');break;
 case 'flagCase':criteriaPanel(jobs[i]);break;
 case 'clearFlag':submitFlag(i,null);break;
 default:return false
 }
 return true
}
