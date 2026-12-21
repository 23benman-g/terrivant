import {rank,classify,names,current,datePT,day} from './rank.js'
import {report} from './exports.js'

const $=id=>document.getElementById(id)
const esc=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]))
const src=(url,name='Source')=>/^https:\/\//i.test(url||'')?'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(name)+' ↗</a>':''
const action=(key,title,id='',cls='',extras='')=>'<button type="button" class="'+cls+'" data-do="'+key+'" data-id="'+esc(id)+'" '+extras+'>'+esc(title)+'</button>'
const options=(arr,selected)=>arr.map(([id,title])=>'<option value="'+esc(id)+'" '+(id===selected?'selected':'')+'>'+esc(title)+'</option>').join('')
const tz='America/Los_Angeles'
const fmt=(d,opts)=>d&&Number.isFinite(Date.parse(d))?new Date(d).toLocaleString('en-US',{timeZone:tz,...opts}):''
const when=d=>fmt(d,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' PT'
const short=d=>fmt(d,{month:'short',day:'numeric'})
const dayOf=d=>typeof d==='string'?d.substring(0,10):''
const tags=arr=>arr.filter(Boolean).map(esc).join(' · ')
const title=(text)=>'<h3>'+esc(text)+'</h3>'
const key='terrivant.finder.v2'
const getLocal=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}}
const defaults={trade:'',city:'',sector:'',mode:'all',exact:false,configured:false,saved:[],following:[],reviewedAt:0}
const tabs={brief:'Morning brief',all:'Opportunities',early:'Early leads',changes:'Changes',firms:'Companies',saved:'Saved',reports:'Reports'}
const url=new URL(location.href)
let data,p,rows,results=[],firms=[],view=Object.hasOwn(tabs,url.searchParams.get('view'))?url.searchParams.get('view'):'brief'
let cap=24,saveQueue=Promise.resolve(),timer,now=Date.now(),browseAll=false
const stored=r=>p.saved.includes(String(r.id))||data.workspace.includes(r.id)
const followed=r=>r.firms.some(f=>p.following.includes(f.name))
const get=id=>rows.find(r=>String(r.id)===String(id))
function toast(text){
 $('toast').textContent=text
 clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',3500)
}
function message(text){$('status').textContent=text;$('status').hidden=!text}
function save(success){
 const settings=structuredClone(p)
 if(!data.signed){
  try{localStorage.setItem(key,JSON.stringify(settings));toast(success+' · This browser')}catch{message('Storage is blocked. Your changes will last only until you leave this page.')}
  return
 }
 saveQueue=saveQueue.then(async()=>{
  const r=await fetch('/api/finder',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({settings,version:data.version,owner:data.owner})})
  if(!r.ok)throw Error('Sync failed')
  data.version=(await r.json()).version
  message('');toast(success+' · Synced')
 }).catch(()=>message('Couldn’t sync these changes. Reload to recover the last saved version.'))
}
function modal(kind,name,html){
 $('sheet-body').innerHTML='<div class="trail"><span class="tag">'+esc(kind)+'</span>'+action('close','Close ×')+'</div><h2 id="sheet-title">'+esc(name)+'</h2>'+html
 if(!$('sheet').open)$('sheet').showModal()
 $('sheet').scrollTop=0
}
function configure(){
 const field=(k,label,arr,first)=>'<label>'+label+'<select name="'+k+'">'+options([['',first],...arr.map(a=>[a,a])],p[k])+'</select></label>'
 modal('Set up Find Work','What work do you want?', '<p>Choose your trade and service area. Your morning brief will put matching leads and important dates first.</p>'+
 '<form id="setup">'+field('trade','Trade',data.trades,'All trades')+field('city','Service area',data.cities,'All East Bay cities')+
 field('sector','Project type',data.sectors,'All project types')+
 '<label>Work stage<select name="mode">'+options([['all','All stages'],['early','Early planning'],['bids','Bids and qualifications']],p.mode)+'</select></label>'+
 '<label class="check"><input type="checkbox" name="exact" '+(p.exact?'checked':'')+'>Only include explicit trade matches. Hide suggestions based on project type.</label>'+
 '<p class="muted">'+(data.signed?'These settings sync with your profile.':'Saved on this device. Create a free passkey profile to sync preferences.')+' Email alerts have separate controls under Account.</p>'+
 '<div class="btns"><button class="solid" type="submit">Show my matches</button>'+action('default','Clear preferences')+'</div></form>')
 $('setup').onsubmit=e=>{
  e.preventDefault()
  const f=new FormData(e.target)
  Object.assign(p,{trade:f.get('trade'),city:f.get('city'),sector:f.get('sector'),mode:f.get('mode'),exact:f.has('exact'),configured:true})
  $('sheet').close();save('Preferences saved');recalc();openView('brief')
 }
}
const keyPerson=c=>!c.historic&&(c.email||c.phone)&&!c.agencyReview&&!c.office&&/soliciting quotes|project (?:manager|director|executive|lead|applicant)|estimato|procurement|work package manager|owner.s representative|developer|contract administrator|project sponsor|construction manager|bid contact|bidder-list contact|owner and applicant|entitlement applicant/i.test(c.role||'')
const bid=r=>r.requests.length||['open','restricted','qualification','prime','package','scheduled'].includes(r.status)||(r.status==='board'&&!!r.due)
const byDue=(a,b)=>(Date.parse(a.due)||Infinity)-(Date.parse(b.due)||Infinity)
const byFit=(a,b)=>b.score-a.score||byDue(a,b)||b.firms.length-a.firms.length||a.name.localeCompare(b.name)
const latest=r=>Date.parse(r.changes[0]?.at)||0
const criteria=()=>tags([p.trade||'All trades',p.city||'East Bay',p.sector,p.mode==='early'?'Early planning':p.mode==='bids'?'Bidding':'',p.exact&&p.trade?'Explicit only':''])
const filterModes={
 firms:[['','All roles'],['competitors','Bidders & awards'],['leads','Plan holders & primes'],['watch','Following']],
 changes:[['','Last 30 days'],['new','Since last review'],['saved','Saved or followed'],['deadline','Date changes']],
 default:[['','All opportunities'],['packages','Trade packages'],['quotes','Trade deadlines'],['requests','Quote requests'],['bidders','Documented bids'],['leads','Project leads'],['open','Open bids'],['bids','Bids & qualifications'],['gc','Prime schedules'],['contractors','Contractor contacts'],['bluebook','Blue Book matches'],['bluepeople','Blue Book people'],['pastfirms','Past contractor records'],['contact','Published contacts'],['direct','Trade mentioned'],['watch','Followed companies'],['upcoming','Dates in 14 days']]
}
function openView(next,initial=false){
 view=next;cap=24;browseAll=false
 const requested=initial?url.searchParams.get('filter'):''
 $('filter').innerHTML=options(filterModes[view]||filterModes.default,requested)
 if(initial&&requested&&$('filter').value===requested)browseAll=true
 $('query').value='';$('sort').value=requested==='quotes'?'due':'fit';$('sort').hidden=['changes','firms'].includes(view)
 $('query').placeholder=view==='firms'?'Company, city or project':'Project, company, city or reference'
 const u=new URL(location.href)
 u.searchParams.set('view',view);u.searchParams.delete('project')
 history.replaceState(null,'',u)
 $('tabs').innerHTML=Object.entries(tabs).map(([k,v])=>action('tab',v,k,'',view===k?'aria-current="page"':'')).join('')
 render()
 const chosen=$('tabs').querySelector('[aria-current]')
 $('tabs').scrollLeft=Math.max(0,chosen.offsetLeft-$('tabs').offsetLeft-45)
 if(!initial&&scrollY>$('tabs').offsetTop)$('tabs').scrollIntoView({block:'start'})
}
const bookPerson=c=>!!(c.contractor&&c.bluebook&&c.person&&!c.historic)
function filterRows(){
 const f=$('filter').value,term=$('query').value.trim().toLowerCase()
 const tests={packages:r=>['scheduled','package'].includes(r.status),quotes:r=>r.quotes.length,requests:r=>r.requests.length,bidders:r=>r.firms.some(f=>f.role==='Bidder'),leads:r=>r.contacts.some(keyPerson),saved:r=>r.saved,open:r=>r.status==='open',bids:bid,gc:r=>r.status==='prime',contractors:r=>r.contacts.some(c=>c.contractor&&!c.historic),bluebook:r=>r.contacts.some(c=>c.bluebook&&!c.historic),bluepeople:r=>r.contacts.some(bookPerson),pastfirms:r=>r.contacts.some(c=>c.contractor&&c.historic),contact:r=>r.contact,direct:r=>p.trade?r.direct:r.trades.length,watch:followed,upcoming:r=>Date.parse(r.due)<=now+14*day}
 const order={fit:byFit,due:(a,b)=>byDue(a,b)||byFit(a,b),contact:(a,b)=>b.contact-a.contact||byFit(a,b),recent:(a,b)=>latest(b)-latest(a)||byFit(a,b)}
 return rows.filter(r=>{
  if(view==='saved'&&!r.saved)return false
  if(view==='early'&&!r.early)return false
  if(!browseAll&&!['saved','firms'].includes(view)){
   if(!r.match)return false
   if(view!=='early'&&(p.mode==='early'&&!r.early||p.mode==='bids'&&!bid(r)))return false
  }
  if(view==='brief'&&r.terminal)return false
  if(!['changes','firms'].includes(view)&&tests[f]&&!tests[f](r))return false
  return !term||[r.name,r.city,r.address,r.type,r.ref,r.scope,r.publisher,...r.trades,...r.firms.flatMap(q=>[q.name,q.person,q.role]),...r.bids.map(b=>b.ref),...r.contacts.flatMap(q=>[q.name,q.person,q.role,q.email])].join(' ').toLowerCase().includes(term)
 }).sort(order[$('sort').value])
}
function recalc(){
 now=Date.now()
 rows=data.rows.map(item=>{
  const r=rank(classify(item,now),p,now)
  r.saved=stored(r)
  return r
 })
}
function leadCard(r){
 const e=r.events[0],firmCount=new Set(r.firms.map(x=>x.name)).size
 const trade=p.trade&&r.direct?'Published scope':p.trade&&r.inferred?'Possible lead':r.package?'Interior & exterior finishes':r.signal?'Category · '+r.suggested.join(', '):r.trades.slice(0,2).join(', ')
 const people=$('filter').value==='bluepeople'?[...new Set(r.contacts.filter(bookPerson).map(c=>c.person))]:[]
 const flag=['scheduled','restricted','qualification','stale','closed','cancelled','rejected'].includes(r.status)?' caution':''
 return '<article class="lead"><button type="button" class="score" data-do="score" data-id="'+esc(r.id)+'" aria-label="Explain priority score '+r.score+' out of 100">'+r.score+'<small>of 100</small></button>'+
 '<div><div class="metaLine"><span class="stage'+flag+'">'+esc(names[r.status])+'</span>'+tags([r.city,trade])+'</div><h2>'+action('detail',r.name,r.id)+'</h2>'+
 (people.length?'<p>'+esc(people.slice(0,3).join(' · '))+(people.length>3?' and '+(people.length-3)+' more':'')+'</p>':'')+
 '<p class="next">'+esc(r.nextStep)+'</p><div class="metaLine">'+
 (r.requests.length?action('requests',r.quotes.length?'Trade deadline posted':'Requesting quotes',r.id,'under'):'')+
 (firmCount?action('people',firmCount+' '+(firmCount===1?'organization':'organizations'),r.id,'under'):'')+
 (r.dateWarning?'<span class="stage caution">Verify timing</span>':'')+
 (r.contact?action('contact','View contacts',r.id,'under'):'')+
 (r.recent?'<span>Updated '+short(r.changes[0].at)+'</span>':'')+'</div></div>'+
 '<div class="timing">'+(r.package?'<small>Listed closing date</small><span class="when">'+esc(r.package.bodyDeadline.slice(0,10))+'</span><small>'+esc(r.package.conflict?'Time disputed · check invitation':r.status==='scheduled'?'Opens '+when(r.package.opens):'Confirm latest addenda')+'</small>':e?'<small>'+esc(e.label)+'</small><span class="when">'+when(e.date)+'</span>':'<span class="when">'+esc(r.stage)+'</span><small>No upcoming date confirmed</small>')+
 (data.due[r.id]?'<small>Follow up '+esc(data.due[r.id])+'</small>':'')+'</div>'+
 action('save',r.saved?'Saved':'Save',r.id,'save','aria-pressed="'+r.saved+'" aria-label="'+(r.saved?'Remove from saved':'Save')+' · '+esc(r.name)+'"')+'</article>'
}
function brief(){
 const upcoming=results.flatMap(r=>r.events.map(e=>({...e,r}))).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))
 const first=results[0]
 const due=rows.filter(r=>data.due[r.id]&&data.due[r.id]<=datePT(now+day*6)).sort((a,b)=>data.due[a.id].localeCompare(data.due[b.id]))
 const updates=rows.filter(r=>(r.saved||followed(r))&&latest(r)>Math.max(now-7*day,p.reviewedAt))
 const highlight=(due.length||updates.length)?'<div class="updates">'+
  (due.length?'<strong>Follow up this week</strong>'+due.slice(0,4).map(r=>action('detail',data.due[r.id]+' · '+r.name,r.id,'under')).join(''):'')+
  (updates.length?action('watchUpdates',updates.length+' updated project'+(updates.length===1?'':'s')+' on your watchlist →','','under'):'')+'</div>':''
 if(!first)return highlight
 return highlight+'<div class="brief"><div><span class="tag">First to review · '+esc(first.city)+'</span>'+
 action('detail',first.name,first.id,'lead-title')+'<p>'+esc(first.nextStep)+'</p>'+
 action('detail','Review opportunity →',first.id,'link')+'</div><div><span class="tag">Next dates · Pacific</span>'+
 (upcoming.length?upcoming.slice(0,3).map(e=>'<button class="event" data-do="detail" data-id="'+esc(e.r.id)+'"><time>'+short(e.date)+'</time><span>'+esc(e.label)+'<small>'+esc(e.r.name)+'</small></span></button>').join(''):'<p>No upcoming dates confirmed for these leads.</p>')+
 '</div></div>'
}
const bidderRoles=['Bidder','Ranked proposer','Awarded contractor']
const partnerRoles=['Soliciting quotes','Pre-bid attendee','Prequalified contractor','Plan holder','Prequalified firm','Prequalification attendee','Prime schedule','General contractor']
function companies(){
 const map=new Map(),f=$('filter').value,term=$('query').value.trim().toLowerCase()
 for(const r of results)for(const firm of r.firms){
  if(f==='competitors'&&!bidderRoles.includes(firm.role)||f==='leads'&&!partnerRoles.includes(firm.role)||f==='watch'&&!p.following.includes(firm.name))continue
  if(term&&![firm.name,firm.person,firm.role,r.name,r.city].some(x=>(x||'').toLowerCase().includes(term)))continue
  if(!map.has(firm.name))map.set(firm.name,[])
  map.get(firm.name).push({r,firm})
 }
 firms=Array.from(map,([name,items])=>({name,items,count:new Set(items.map(i=>i.r.id)).size})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name))
 return firms.map((f,i)=>'<article class="firm"><div class="pair"><h2>'+action('company',f.name,i)+'</h2>'+action('follow',p.following.includes(f.name)?'Following':'Follow',f.name,'bordered')+'</div>'+
 '<p>'+tags([f.count+' project'+(f.count===1?'':'s'),...new Set(f.items.map(x=>x.firm.role))])+'</p><p class="muted">'+esc([...new Set(f.items.map(x=>x.r.city))].join(', '))+'</p>'+action('company','View projects and sources →',i,'under')+'</article>')
}
function changeText(h){
 if(h.label)return h.label
 if(h.type==='removed')return 'Left the source board · check the issuer'
 if(h.type==='new')return 'New board listing'
 if(h.fields?.includes('deadline'))return 'Deadline changed · '+(h.before.deadline?when(h.before.deadline):'Undated')+' → '+(h.after.deadline?when(h.after.deadline):'Recheck date')
 return 'Updated · '+(h.fields||[]).join(', ')
}
function changes(){
 const f=$('filter').value
 const items=results.flatMap(r=>r.changes.filter(h=>h.label).map(h=>({...h,r})))
 const idx=new Map(results.map(r=>[r.id,r]))
 for(const h of data.history){
  const r=idx.get(h.project)
  if(r||(!get(h.project)&&(!p.city&&!p.trade&&!p.sector||browseAll)&&(!h.title||h.title.toLowerCase().includes($('query').value.toLowerCase()))))items.push({...h,r})
 }
 return items.filter(h=>f==='new'?Date.parse(h.at)>p.reviewedAt:f==='saved'?h.r&&(h.r.saved||followed(h.r)):f==='deadline'?h.fields?.includes('deadline'):true)
 .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).map(h=>'<div class="line"><small>'+when(h.at)+(h.stale?' · Recheck source':'')+'</small><strong>'+esc(changeText(h))+'</strong><p>'+
 (h.r?action('detail',h.r.name,h.r.id,'under'):esc(h.title))+'</p>'+src(h.url||h.r?.source)+'</div>')
}
function render(){
 const f=$('filter').value
 const here=new URL(location.href)
 if(f)here.searchParams.set('filter',f);else here.searchParams.delete('filter')
 if(p.trade)here.searchParams.set('trade',p.trade);else here.searchParams.delete('trade')
 if(here.href!==location.href)history.replaceState(null,'',here)
 results=filterRows()
 $('quick-trade').value=p.trade
 const scoped=rows.filter(r=>(!r.signal||p.trade&&r.direct)&&(!p.city||r.city===p.city)&&(!p.sector||r.type===p.sector))
 const direct=scoped.filter(r=>r.direct).length, possible=scoped.filter(r=>r.inferred).length
 $('trade-coverage').innerHTML=p.trade
  ?'<strong>'+direct+'</strong> published scope match'+(direct===1?'':'es')+' <span class="coverage-sep">/</span> <strong>'+possible+'</strong> possible lead'+(possible===1?'':'s')+'<small>'+(data.full?'Projects & linked board notices in selected area and type.':'Two-project preview only.')+' Scope is not an open bid.</small>'
  :'<strong>'+scoped.length+'</strong> '+(data.full?'project records':'free project records')+'<small>Select a trade for sourced scope and possible leads.</small>'
 $('trade-directory').href='/directory'+(p.trade?'?trade='+encodeURIComponent(p.trade):'')
 $('profile').textContent=p.configured?'Edit preferences':'Set up my trade'
 $('summary').textContent=(data.full?'':'Free preview · ')+[p.trade||'All trades',p.city||'East Bay',p.sector].filter(Boolean).join(' · ')
 const intro={
  brief:view==='brief'?brief():'',
  all:({pastfirms:'Earlier bid rounds, attendance and closed packages. Expand Historical contacts in the project record to see the original evidence.',contractors:'Contractors with project evidence and a published business contact. Check each role and scope before calling.',bluepeople:'Named people at firms matched to The Blue Book. Check each source for the person’s role. Company staff can help route an inquiry even when the project record names only the firm.',bluebook:'Each match links The Blue Book to a firm with a documented project role. Office contacts can help identify the person handling a package.',packages:'Documented subcontractor packages, including scheduled invitations. Exact scopes and cutoff times must be confirmed in the plans and latest addenda.',quotes:'These contractors published a trade submission time. Confirm addenda and allow time for review. A prime bid deadline alone never qualifies.',requests:'Contractors requesting prices from trades. Where no trade deadline is listed, ask the estimator before pricing.',bidders:'Documented bids include closed and historical packages. A past bid does not establish current interest.',leads:'Project representatives, applicants, developers and estimating contacts with a published email or phone. Check their role before contacting them.'})[f]||'Search by project, reference, company or contact. Check the role and source before reaching out.',
  early:'Projects at proposal, review or planning stage with no listed solicitation beyond a forecast. Contact the project team to ask about preconstruction.',
  changes:'Track project updates and bid changes from the past 30 days. An item leaving a board does not establish a cancellation.',
  firms:'Track competitors, developers, plan holders and award history. A plan holder has requested documents. That alone does not establish a submitted bid.',
  saved:'Your shortlist, including any saved projects from your map. This view shows all trades and cities.',
  reports:'Build a report from the opportunities below. Print a weekly brief or save it as a PDF, export all matches to CSV or add upcoming dates to your calendar.'
 }[view]
 $('briefing').innerHTML=(view==='brief'?intro:'<p class="muted">'+intro+'</p>')+
  (data.full&&['brief','all'].includes(view)?'<div class="shortcuts">'+[['packages','Trade packages'],['quotes','Trade deadlines'],['requests','Quote requests'],['contractors','Contractor contacts'],['leads','Project leads']].map(([k,t])=>action('narrow',t,k,'under','aria-pressed="'+(f===k)+'"')).join('')+'</div>':'')+
  (view==='changes'?'<div class="btns">'+action('review','Mark all reviewed','','bordered')+(p.reviewedAt?'<small>Last review · '+when(new Date(p.reviewedAt).toISOString())+'</small>':'')+'</div>':'')+
  (view==='reports'?'<div class="btns">'+action('export','Print / PDF','print','solid')+action('export','Download CSV','csv')+action('export','Calendar (.ics)','ics')+action('onlySaved','Saved only')+'</div>':'')
 const lines=view==='firms'?companies():view==='changes'?changes():null
 const n=lines?lines.length:results.length
 const limit=view==='brief'?Math.min(n,6):n
 $('meta').innerHTML='<strong>'+(limit<n?'Top '+limit+' of ':'')+n+' '+(view==='firms'?(n===1?'company':'companies'):view==='changes'?(n===1?'update':'updates'):(n===1?'match':'matches'))+'</strong>'+
 '<span class="muted">'+(view==='firms'?'All locations · published roles':view==='saved'?'Across your shortlist':browseAll?'All preferences paused':criteria())+'</span>'
 const empty=view==='saved'&&!rows.some(r=>r.saved)?'Save an opportunity to put it on your shortlist.':view==='changes'?'No updates match this view.':view==='firms'&&f==='watch'?'Follow a company to track its projects here.':'Try another city or trade, or clear your filters.'
 const gated=!data.full&&['requests','quotes','bidders','leads','bluepeople','bluebook','contractors','pastfirms'].includes(f)
 $('results').innerHTML=!n&&gated?'<div class="zero"><h2>Outside this preview</h2><p>The two free projects have no matches for this filter. Sign in to check the full catalog.</p><a class="solid" href="/account">Open account</a> '+action('browse','See free projects','','under')+'</div>':n?(lines?lines.slice(0,cap):results.slice(0,Math.min(limit,cap)).map(leadCard)).join(''):
  '<div class="zero"><h2>No matches here</h2><p>'+empty+(data.full?'':' Your free preview includes two projects.')+'</p>'+action('browse',data.full?'Browse all opportunities':'View free projects','','bordered')+action('config','Edit preferences','','under')+'</div>'
 $('end').innerHTML=(limit<n?action('tab','See all opportunities →','all','bordered'):n>cap?action('more','Show '+Math.min(24,n-cap)+' more','','bordered'):'')+
  (data.full?'<p class="note">'+data.count+' active projects · '+(data.rows.length-data.count)+' additional board listings. Unlinked notices may refer to the same work. Confirm eligibility and addenda with the issuer.</p>':
   '<p class="note">'+data.count+' free project files · '+(data.total-data.count)+' more in the full catalog. <a href="/account">Access and account options →</a></p>')
}
function scorecard(r){
 return '<p>Priority score · <b>'+r.score+' / 100</b>. This ranks what to review first. It does not predict a win or confirm a subcontract.</p>'+
  r.points.map(([name,n])=>'<div class="pair line"><span>'+esc(name)+'</span><b>+'+n+'</b></div>').join('')+
  '<p class="muted">Up to 30 points for trade, 15 for location, 10 for project type, 20 for stage, 10 for a published contact, 10 for an upcoming date and 5 for a change this week. Broad preferences receive partial credit.</p>'
}
function contactLinks(c){
 const seen=new Set()
 return [[c.source,'Role source'],[c.bluebook,'The Blue Book'],[c.notice,'Blue Book notice'],[c.contractorSource,'Project evidence'],[c.contactSource,'Contact source'],[c.routeSource,'Business contact'],[c.nameSource,'Staff listing'],[c.additionalSource,'Supporting source']].map(([url,label])=>{
  if(!url||seen.has(url))return ''
  seen.add(url)
  return src(url,label)
 }).join('')
}
function person(c){
 const shared=c.contractor&&/^(bids?|bidding|inbox|estimating|estimates|info|newbusiness|office|contact|support|bidroom|sales|general|marketing)@/i.test(c.email||'')
 const phone=(c.phone||'').replace(/(?:ext\.?|x)\s*(\d+)/i,',$1').replace(/[^0-9+,]/g,'')
 return '<div class="line"><b>'+esc(c.name||c.role||'Published contact')+'</b><p>'+tags([c.role,c.projectNamed?'Named in project record':c.contractor&&c.office?'Company contact':'',c.historic?'Historical record':'',c.contractor?'Reviewed '+(c.checkedRoute||c.listed):c.listed?'Listed '+c.listed:c.asOf?'Checked '+c.asOf:''])+'</p>'+
 (c.email&&/^[^\s<>@?]+@[^\s<>@?]+$/.test(c.email)?'<a href="mailto:'+esc(c.email)+'">'+(shared?'Shared inbox · ':'')+esc(c.email)+'</a>':'')+
 (phone?'<a href="tel:'+phone+'">'+(c.contractor&&c.office?'Business phone · ':'')+esc(c.phone)+'</a>':'')+(c.note?'<p>'+esc(c.note)+'</p>':'')+
 contactLinks(c)+'</div>'
}
function firmEntry(f){
 return '<div class="line"><div class="pair"><b>'+esc(f.name)+'</b>'+action('follow',p.following.includes(f.name)?'Following ✓':'Follow',f.name,'under')+'</div>'+
 '<p>'+tags([f.role,f.person,f.historic?'Historical':'',dayOf(f.asOf)])+'</p>'+(f.note?'<p>'+esc(f.note)+'</p>':'')+
 src(f.source,'View evidence')+src(f.bluebook,'The Blue Book')+src(f.qualificationSource,'Prequalification')+src(f.additionalSource,'Additional evidence')+'<a href="/directory?q='+encodeURIComponent(f.name)+'">Search directory →</a></div>'
}
function showCompany(i){
 const f=firms[i]
 if(!f)return
 const n=role=>new Set(f.items.filter(e=>e.firm.role===role).map(e=>e.r.id)).size
 modal('Company activity',f.name,'<p>'+f.count+' linked projects · '+n('Bidder')+' documented bids · '+n('Awarded contractor')+' recorded awards</p>'+
  '<p class="muted">Based on the selected records. Coverage varies by issuer. Names are grouped by exact spelling.</p>'+
  f.items.map(x=>'<div class="block">'+action('detail',x.r.name,x.r.id,'under')+'<p>'+tags([x.r.city,x.r.type,x.r.stage])+'</p></div>'+firmEntry(x.firm)).join(''))
}
function detail(r,jump=''){
 const contacts=r.contacts.filter(c=>!c.historic).sort((a,b)=>Number(!!keyPerson(b))-Number(!!keyPerson(a)))
 const historic=r.contacts.filter(c=>c.historic)
 const quotes=r.quotes
 const outreach=r.requests.map(f=>'<div class="line"><b>'+esc(f.name)+'</b><p>'+esc(f.quoteDeadline?(f.planRoom?'Plan room due ':'Submit before ')+when(f.quoteDeadline):'Ask for the trade cutoff')+'</p>'+
  '<p>'+esc(f.note)+'</p>'+(f.person?'<p>'+esc(f.person)+'</p>':'')+src(f.source,'Quote instructions')+src(f.portal,'Contractor plan room')+'</div>').join('')
 const contractors=contacts.filter(c=>c.contractor)
 const filter=$('filter').value
 if(filter==='bluebook'||filter==='bluepeople'){
  const priority=c=>Number(!!c.bluebook)+Number(bookPerson(c))
  contractors.sort((a,b)=>priority(b)-priority(a))
 }
 const people=contacts.filter(c=>!c.contractor&&keyPerson(c)),others=contacts.filter(c=>!c.contractor&&!keyPerson(c))
 const latest=!!r.requests.length
 const restricted=r.bids.some(b=>b.restrictedContact)
 const headline=restricted?'Use the prescribed submission channel only. Do not approach other project parties during this RFQ.':''

 const trade=r.package?'Interior and exterior finishes are advertised. Possible related trades: '+r.suggested.join(', ')+'. Specific trade scopes must be confirmed in the package plans.':r.direct?'Source match for '+p.trade:r.signal?'Board category estimated from the listing · '+r.suggested.join(', '):r.inferred?p.trade+' may be relevant based on project type. No trade package confirmed.':r.trades.length?'Listed trade signals · '+r.trades.join(', '):'Review the plans for trade scope.'
 const evidence=r.clues.filter(c=>!r.direct||c.trade===p.trade)
 const pkg=r.package
 const packageNote=pkg?'<div class="block"><b>Direct trade invitation · '+esc(pkg.firm)+'</b><p>Opening: '+when(pkg.opens)+'</p><p>Notice body closing: '+when(pkg.bodyDeadline)+'</p><p>Listing header closing: '+when(pkg.headingDeadline)+'</p><p>'+esc(pkg.conflict?'Times conflict; no calendar cutoff is offered. Confirm the current invitation before pricing.':'Both fields agree; confirm any later addenda.')+'</p><p>Submission platform: '+esc(pkg.portal)+'</p>'+(pkg.reviewedAt?'<p class="muted">Invitation details reviewed '+when(pkg.reviewedAt)+'. '+(pkg.corroborated?'Alternate listing confirms the date only. ':r.boards.some(b=>b.manualOnly)?'Live listing unavailable. ':'')+'Confirm contacts and latest addenda.</p>':'')+src(pkg.alternate,'Alternate public listing')+src(pkg.award,'County design-build contract evidence')+'</div>':''
 const dates=r.events.map(e=>'<div class="line"><div class="pair"><strong>'+esc(e.label)+'</strong><span>'+when(e.date)+'</span></div>'+src(e.url,'Check source')+'</div>').join('')
 modal(names[r.status],r.name,'<p>'+tags([r.address,r.city,r.ref,r.type])+'</p><p class="muted">'+tags([r.publisher,r.review?'Reviewed '+r.review:''])+'</p>'+
 '<div class="block"><b>Next step</b><p>'+esc(r.nextStep)+'</p></div>'+
 (headline?'<p class="block">'+esc(headline)+'</p>':'')+
 packageNote+(latest?'<div id="requests">'+title('Subcontractor pricing')+outreach+action('contact','View contacts',r.id,'under')+'</div>':'')+
 '<p>'+esc(r.scope)+'</p><div class="btns">'+action('save',r.saved?'Remove from saved':'Save opportunity',r.id,'solid')+
 (data.full&&!r.signal?'<a href="/app?project='+r.id+'">Project file</a><a href="/team?project='+r.id+'">Assign to team</a>':'')+
 src(r.source,'Source record')+action('pdf','Print brief',r.id)+'</div>'+
 '<details><summary>'+r.score+' / 100 · How it fits</summary>'+scorecard(r)+'</details>'+
 title('Trade scope')+'<p>'+esc(trade)+'</p>'+(pkg?'':'<p class="muted">Source mentions do not confirm a live package, assignment or quote deadline.</p>')+evidence.map(c=>'<div>'+src(c.source,c.trade+' · '+c.term)+'</div>').join('')+
 (r.warning?'<p class="block">'+esc(r.warning)+'</p>':'')+title('Deadlines & documents')+
 (r.dateWarning?'<p class="block">'+esc(r.dateWarning)+'</p>':'')+
 (!quotes.length&&!pkg?'<p>Subcontractor quote cutoff unconfirmed. Ask each prime for its deadline before pricing.</p>':'')+
 (dates||'<p class="muted">No upcoming deadline confirmed.</p>')+
 r.bids.map(b=>'<div class="line"><b>'+tags([names[b.status],b.title])+'</b><p>'+esc(b.note)+'</p>'+
 (b.eligibility?'<p>'+esc(b.eligibility)+'</p>':'')+
 '<small>'+tags([b.agency,b.checked?'Checked '+b.checked:''])+'</small>'+src(b.source,'Procurement record')+src(b.addenda,'Documents and addenda')+src(b.detail,'Supporting record')+(b.documents||[]).map(d=>src(d.url,d.title)).join('')+'</div>').join('')+
 r.boards.map(m=>'<div class="line">'+src(m.url,m.source)+'<p>'+esc(m.summary)+'</p><small>'+(m.stale?'Stale · check directly':'Checked '+when(m.checkedAt))+'</small></div>').join('')+
 '<div id="contact">'+title('Published contacts')+
 (contractors.length?'<h3>Contractor contacts ('+contractors.length+')</h3><p class="muted">The role source links the firm to this project. The Blue Book may list the company or its staff on a different job. Confirm the current assignment before pricing.</p>'+contractors.map(person).join(''):'')+
 (people.length?'<p>Project leads and estimating contacts</p>'+people.map(person).join(''):'')+(others.length?(people.length?'<details><summary>Other contacts ('+others.length+')</summary>'+others.map(person).join('')+'</details>':others.map(person).join('')):contacts.length?'':'<p class="muted">No current project contact confirmed. Use the issuer record to request the bid list.</p>')+
 (historic.length?'<details><summary>Historical contacts</summary>'+historic.map(person).join('')+'</details>':'')+'</div>'+
 '<div id="people">'+title('Bidders and project team')+'<p>Only recorded submissions are labeled “Bidder.” Attending a walk, requesting prices or holding plans does not establish a submitted bid.</p>'+
 (r.firms.length?r.firms.map(firmEntry).join(''):'<div class="block">No company role verified here. Ask the issuer for its plan holder list or bid tabulation.</div>')+'</div>'+
 title('Record changes')+(r.changes.map(h=>'<div class="line">'+esc(changeText(h))+'<small>'+when(h.at)+'</small>'+src(h.url||r.source)+'</div>').join('')||'<p>No changes captured in the last 30 days.</p>'))
 if(jump)requestAnimationFrame(()=>$(jump)?.scrollIntoView({block:'start'}))
}
async function changeSaved(r){
 const adding=!r.saved
 if(data.full&&!r.signal){
  try{
   const res=await fetch('/api/shortlist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({owner:data.owner,id:r.id,adding})})
   if(!res.ok)throw Error()
   data.workspace=(await res.json()).saved
   toast(adding?'Saved to your workspace':'Removed from your workspace')
  }catch{message('Couldn’t update the workspace. Refresh and try again.');if($('sheet').open)$('sheet').close();return}
 }else{
  p.saved=adding?[...p.saved,String(r.id)]:p.saved.filter(s=>s!==String(r.id))
  save(adding?'Opportunity saved':'Removed from saved')
 }
 recalc();render()
 if($('sheet').open)detail(get(r.id))
}
function exportNow(format,source=results){
 try{
  const count=report(source,p,format)
  toast(count?format==='print'?'Print preview prepared':count+' items exported':format==='ics'?'No upcoming dates in this selection.':'No rows to export.')
 }catch{message('Export unavailable. Try a smaller selection or refresh.')}
}
function reset(){
 $('filter').value='';$('query').value='';$('sort').value='fit';cap=24;browseAll=false;render()
}
$('profile').onclick=configure
$('quick-trade').onchange=()=>{
 p.trade=$('quick-trade').value;p.configured=true;p.exact=false
 save('Trade preference saved');recalc();openView('all')
}
$('reset').onclick=reset
for(const k of ['query','filter','sort'])$(k).addEventListener(k==='query'?'input':'change',()=>{cap=24;render()})
document.addEventListener('click',async e=>{
 const btn=e.target.closest('button[data-do]')
 if(!btn||btn.disabled)return
 const {do:op,id}=btn.dataset,r=get(id)
 if(op==='narrow'){openView('all');$('filter').value=id;$('sort').value=id==='quotes'?'due':'fit';browseAll=true;render()}
 if(op==='requests'&&r)detail(r,'requests')
 if(op==='tab')openView(id)
 if(op==='watchUpdates'){openView('changes');browseAll=true;$('filter').value='saved';render()}
 if(op==='close')$('sheet').close()
 if(op==='config')configure()
 if(op==='default'){
  Object.assign(p,{city:'',sector:'',trade:'',mode:'all',exact:false,configured:false})
  save('Preferences cleared');$('sheet').close();recalc();openView('brief')
 }
 if(op==='browse'){openView('all');browseAll=true;render()}
 if(op==='more'){cap+=24;render()}
 if(op==='score'&&r)modal('Priority score',r.name,scorecard(r)+action('detail','View opportunity',r.id,'solid'))
 if(['detail','contact','people'].includes(op)&&r)detail(r,op==='detail'?'':op)
 if(op==='save'&&r){btn.disabled=true;await changeSaved(r)}
 if(op==='company')showCompany(+id)
 if(op==='follow'){
  const add=!p.following.includes(id)
  if(add&&p.following.length>=250)return toast('You can follow up to 250 companies.')
  p.following=add?[...p.following,id]:p.following.filter(s=>s!==id)
  btn.textContent=add?'Following ✓':'Follow';save(add?'Company followed':'Company unfollowed');render()
 }
 if(op==='review'){p.reviewedAt=Date.now();save('Updates reviewed');$('filter').value='new';render()}
 if(op==='export')exportNow(id)
 if(op==='onlySaved'){$('query').value='';if(!$('filter').querySelector('[value=saved]'))$('filter').add(new Option('Saved only','saved'));$('filter').value='saved';browseAll=true;render()}
 if(op==='pdf'&&r){$('sheet').close();exportNow('print',[r])}
})
async function init(){
 const res=await fetch('/api/work',{cache:'no-store'})
 if(!res.ok)throw Error()
 data=await res.json()
 const watch=getLocal('terrivant.watch.v1')
 const prefs=data.signed?data.settings:getLocal(key)
 p={...structuredClone(defaults),...prefs}
 if(!prefs&&!data.signed&&watch){
  if(data.cities.includes(watch.city))p.city=watch.city
  if(data.trades.includes(watch.trade))p.trade=watch.trade
 }
 const requestedTrade=url.searchParams.get('trade')
 if(requestedTrade&&data.trades.includes(requestedTrade)&&requestedTrade!==p.trade){p.trade=requestedTrade;p.exact=false}
 if(p.trade&&!data.trades.includes(p.trade))p.trade=''
 $('quick-trade').innerHTML=options([['','All trades'],...data.trades.map(a=>[a,a])],p.trade)
 $('today').textContent=fmt(new Date().toISOString(),{weekday:'short',day:'numeric',month:'short',year:'numeric'})
 $('fresh').textContent=data.healthy+'/'+data.sourceCount+' boards · '+when(data.at)
 $('fresh').classList.toggle('delay',!current(data.at,now,1)||data.healthy!==data.sourceCount)
 if(data.full)$('map').href='/app'
 recalc();openView(view,true)
 $('ready').hidden=false;$('profile').disabled=false
 if(url.searchParams.has('project')){
  const r=get(url.searchParams.get('project'))
  if(r)detail(r)
  else message(data.full?'That record is no longer active.':'That record is outside the free preview. Sign in to your workspace to view it.')
 }
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&data&&Date.now()-now>60000){recalc();render()}})
init().catch(()=>{$('summary').textContent='Unable to open Find Work.';$('status').hidden=false;$('status').innerHTML='Refresh this page to try again or open <a href="/signals">Bid watch</a>.'})
