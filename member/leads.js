// Public-record tools keep contact logs separate from the source evidence.
function leadContact(p){
 const checked=p.listed||p.phoneMatched;
 if(!checked||p.historic||p.design||p.direct===false||checked>asOfDay())return false;
 const days=(Date.parse(asOfDay())-Date.parse(checked))/86400000;
 return days>=0&&days<=180&&['Builder','Applicant or owner'].includes(businessRole(p))&&!!(p.email||p.phone)
}
function directProject(j){
 return !reviewOf(j).issue&&teamFor(j).some(p=>leadContact(p)&&(!j.changed||p.source===j.source))
}
function sourceTag(j){
 const e=reviewOf(j);
 if(e.flags.length)return 'Check the flagged details before outreach.';
 if(e.secondary)return 'Local reporting. Check with the agency.';
 if(!e.stageOK)return 'Stage needs a source check.';
 if(e.old||e.unknown||e.expired)return 'Recheck the date and project stage.';
 return 'Stage checked against a published record.'
}
function contactHistory(j){
 const notes=user.notes[j.id]||[];
 if(!notes.length)return '';
 return '<div class="lastTouch"><b>Latest note · '+esc(notes[0].date)+'</b><p>'+esc(notes[0].body)+'</p>'+btn('jobnotes:'+j.id,'View notes','link')+'</div>'
}
function activityForm(j){
 pushHistory();
 const options=[...new Set(teamFor(j).map(p=>p.name).concat([deskFor(j)?.name]).filter(Boolean))];
 const method=['Phone call','Voicemail','Email','Meeting','Site visit','Other'];
 const status=user.pipe[j.id],target=status==null||status===0?1:status;
 const d=fieldState().due?.[j.id];
 sheet('Log activity',form('activityForm',
 '<h3>'+esc(j.name)+'</h3><p class="formIntro">Save an internal record of a conversation or site visit. No message will be sent.</p>'+
 field('method','Activity',method[0],method.map(x=>[x,x]))+
 field('party','Contact','',[['No contact selected',''],...options.map(x=>[x,x])])+
 '<label class="field">Notes<textarea name="body" maxlength="720" placeholder="What did you learn? What happens next?" rows="3"></textarea></label>'+
 field('stage','Pipeline stage',String(target),steps.map((s,i)=>[s,String(i)]))+
 '<label class="field">Next follow-up (optional)<input name="due" type="date" min="2000-01-01" max="2099-12-31" value="'+esc(d||'')+'"></label>'+
 '<p class="muted">This updates your pipeline, notes and reminder for this project.</p>','Save activity'),'',true)
}
function logActivity(v){
 const id=detailId;if(!Number.isInteger(id)||!jobs[id])return;
 const body=[v.method,v.party,v.body].filter(Boolean).join(' · ');
 (user.notes[id]??=[]).unshift({body,date:prettyDay(calendarDay())});
 user.pipe[id]=Number(v.stage);
 if(v.due){(fieldState().due??={})[id]=v.due;user.seen=user.seen.filter(x=>x!==5000000+id)}
 else if(fieldState().due)delete fieldState().due[id];
 persist();hist.pop();render(false);detail(id,'Notes');say('Activity saved')
}
function agenda(){
 const upcoming=followRows();
 if(!upcoming.length)return '';
 const late=upcoming.filter(t=>t.title.startsWith('Overdue')).length;
 return '<section class="agenda"><div class="agendaTitle"><h3>Follow-ups'+(late?' · '+late+' overdue':'')+'</h3>'+btn('calendarAll',icon('CalendarPlus',16)+'Calendar file','link')+'</div>'+
 upcoming.slice(0,5).map(row=>btn(row.dest,'<span class="al"><b>'+esc(row.title)+'</b><small>'+esc(row.desc)+'</small></span>'+icon('CalendarClock',17),'line')).join('')+
 (upcoming.length>5?btn('go:alerts','View all '+upcoming.length+' follow-ups','link'):'')+'</section>'
}
function calendarData(ids){
 const row=v=>String(v).replaceAll('\\','\\\\').replaceAll(';','\\;').replaceAll(',','\\,').replace(/\r\n?|\n/g,'\\n');
 const date=dt=>dt.replaceAll('-','');
 const stamp=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Terrivant//Follow-up//EN','CALSCALE:GREGORIAN'];
 for(const id of ids){
  const j=jobs[id],due=fieldState().due?.[id];if(!due||!j)continue;
  const next=new Date(Date.parse(due+'T12:00:00Z')+864e5).toISOString().slice(0,10);
  lines.push('BEGIN:VEVENT','UID:terrivant-'+mem.uid+'-'+id+'@terrivant.local','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+date(due),'DTEND;VALUE=DATE:'+date(next),
  'SUMMARY:'+row('Follow up · '+j.name),'LOCATION:'+row(locationText(j)),'DESCRIPTION:'+row('Review source and call project team. '+j.source),'TRANSP:TRANSPARENT','END:VEVENT')
 }
 lines.push('END:VCALENDAR');
 const enc=new TextEncoder();
 return lines.map(s=>{
  let out='',n=0;
  for(const ch of s){const size=enc.encode(ch).length;if(n+size>74){out+='\r\n ';n=1}out+=ch;n+=size}
  return out
 }).join('\r\n')+'\r\n'
}
function brief(j){
 const r=reviewOf(j);
 const copy=['Terrivant · '+j.name,locationText(j),[j.stage,j.type,j.date||'Record date unknown'].join(' · '),sourceTag(j),...r.flags.filter(f=>!f.startsWith('Your flag · ')),j.scope,
 ...briefExtra(j),j.ref?'Case '+j.ref:'',j.publisher+' · '+j.source,r.check.source&&r.check.source!==j.source?'Additional source · '+r.check.source:'',
 'Contacts',...publicBriefContacts(j),
 'Check availability with the project team.'].filter(Boolean).join('\n');
 pushHistory();
 sheet('Project brief','<div class="pad"><p class="formIntro">Includes a review for your selected trade and public source links. Private notes and flag categories stay in your workspace.</p><textarea rows="13" id="draftmsg" aria-label="Project brief" readonly>'+esc(copy)+'</textarea><div class="reachacts">'+btn('copy',icon('Copy',16)+'Copy brief','btn primary')+btn('getBrief:'+j.id,icon('Download',16)+'Save text','btn')+'</div></div>','',true)
}
function leadAction(act,i){
 const j=jobs[i];
 switch(act){
 case 'callSheet':callSheet();break;
 case 'outCsv':exportOutreach();break;
 case 'activity':detailId=i;activityForm(j);break;
 case 'calendarAll':case 'calendarOne':download('Terrivant-reminders.ics','text/calendar;charset=utf-8',calendarData(j?[i]:Object.keys(fieldState().due||{})));break;
 case 'brief':brief(j);break;
 case 'getBrief':download('Terrivant-'+j.id+'.txt','text/plain;charset=utf-8',$('#draftmsg').value);break;
 case 'direct':closePanel();page='explore';q={quality:'Team contacts'};sel=undefined;view='Split';sort='Best fit';render();break;
 case 'sameSite':pushHistory();detail(i);break;
 case 'hideLead':{
  const f=fieldState();f.hidden??=[];
  const h=f.hidden.includes(i);f.hidden=h?f.hidden.filter(x=>x!==i):[...f.hidden,i];persist();
  if(!h&&q.quality==='For you'){closePanel();render(false)}else{render(false);detail(i,'Overview',true)}
  say(h?'Restored to recommendations':'Removed from For you');break
 }
 default:return false
 }
 return true
}
function relatedRecords(j){
 const list=(j.related||[]).map(id=>publicJobs[id]).filter(Boolean);
 return list.length?'<h3>Related records</h3><p class="muted">'+esc(j.relatedNote||'Check for different phases at this site before counting the records separately.')+'</p>'+list.map(k=>line('sameSite:'+k.id,'Files',esc(k.name),esc(k.city)+' · '+esc(k.stage))).join(''):''
}
function leadTools(j){
 const hidden=fieldState().hidden?.includes(j.id);
 return '<div class="actionStrip">'+btn('compare:'+j.id,icon('Columns2',16)+'Compare','link')+
 btn('hideLead:'+j.id,icon(hidden?'Eye':'EyeOff',16)+(hidden?'Restore to For you':'Hide from For you'),'link')+'</div>'+contactHistory(j)+relatedRecords(j)
}
function quickContactPanel(j){
 const c=preferred(j);
 if(!c)return '';
 const company=teamFor(j).includes(c);
 const name=company?businessRole(c):'Planning office';
 return '<section class="contactPreview"><small>'+esc(name)+'</small><b>'+esc(c.name)+'</b><p>'+esc(company?((c.historic?'Earlier listing · ':'')+c.role):'Request the latest record and applicant details.')+'</p>'+
 btn('contactJob:'+j.id,icon('ContactRound',16)+'View '+(teamFor(j).length>1?'all contacts':'contact details'),'link')+'</section>'
}

// Keep related phases visible while avoiding repeated calls to the same office.
function outreachQueue(){
 const selected=jobs.filter(j=>j.id in user.pipe?user.pipe[j.id]<4:isSaved(j));
 const due=fieldState().due||{},fingerprints=new Map(),result=[];
 for(const j of byFit(selected).sort((a,b)=>(due[a.id]||'9999').localeCompare(due[b.id]||'9999'))){
  const stopped=reviewOf(j).issue;
  const p=stopped?deskFor(j):preferred(j);
  const key=(p?.phone||'').replace(/\D/g,'')||p?.email?.toLowerCase()||p?.name||String(j.id);
  if(!fingerprints.has(key)){const item={contact:p,records:[],key};fingerprints.set(key,item);result.push(item)}
  fingerprints.get(key).records.push({j,due:due[j.id],stopped,person:p})
 }
 return result
}
function callSheet(){
 const queue=outreachQueue();
 if(!queue.length){sheet('Call sheet',empty('Bookmark','No projects to follow up','Save a project or add a prospect to your pipeline.','Explore projects','go:explore'));return}
 const count=queue.reduce((n,a)=>n+a.records.length,0);
 const body=queue.map(({contact:p,records})=>{
  const phone=p?.phone,mail=p?.email;
  const same=records.every(t=>t.person?.name===p?.name);
  return '<article class="outgroup"><div class="outid"><b>'+esc(same?p?.name:'Shared office number')+'</b><small>'+esc(same?businessRole(p):records.length+' contacts')+'</small></div>'+
   (phone?'<a class="directline" href="tel:'+dialString(phone)+'">'+icon('Phone',16)+esc(phone)+'</a>':mail?'<a class="directline" href="mailto:'+esc(mail)+'">'+icon('Mail',16)+esc(mail)+'</a>':'')+
   records.map(({j,due,stopped,person})=>{
    const last=user.notes[j.id]?.[0];
    return '<div class="outproject">'+btn('job:'+j.id,esc(j.name)+icon('ChevronRight',16),'outname')+
     '<small>'+esc(j.city)+' · '+esc(steps[user.pipe[j.id]]||'Saved')+(due?' · '+(due<calendarDay()?'Overdue · ':'')+prettyDay(due):'')+'</small>'+
     (same?'':'<p>'+esc(person?.name)+'</p>')+
     '<p class="'+(stopped?'caution':'')+'">'+esc(outreach(j)[0])+'</p>'+
     (last?'<p class="outnote">'+esc(last.body)+'</p>':'')+
     '<div class="outlinks">'+btn('contactJob:'+j.id,'Contacts','link')+btn('proof:'+j.id,'Source','link')+btn('activity:'+j.id,'Log activity','link')+'</div></div>'
   }).join('')+'</article>'
 }).join('');
 sheet('Call sheet','<div class="pad outreachSheet"><div class="outid"><b>'+count+' '+(count===1?'project':'projects')+' · '+queue.length+' '+(queue.length===1?'contact':'contacts')+'</b>'+btn('outCsv',icon('Download',15)+'CSV','link')+'</div><p class="muted">Saved projects and active leads, grouped by phone or email. Follow-ups come first. For uncertain records, start with the planning office. Confirm who handles bids.</p>'+body+'</div>','drawer')
}
function exportOutreach(){
 const rows=[['Project','City','Pipeline','Next follow-up','Who to contact','Role','Published phone','Published email','Question','Source','Contact listing','Project URL']];
 for(const group of outreachQueue())for(const {j,due,person:p} of group.records){
  rows.push([j.name,j.city,steps[user.pipe[j.id]]||'Saved',due,p?.name,businessRole(p),p?.phone,p?.email,outreach(j)[0],p?.source,p?.contactSource||p?.source,j.source])
 }
 download('Terrivant-call-sheet.csv','text/csv;charset=utf-8',csvText(rows));
 say('Call sheet exported without private notes')
}
