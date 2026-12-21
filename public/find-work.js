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
const tabs={brief:'Today',all:'All work',early:'Early leads',changes:'Changes',firms:'Companies',saved:'Saved',reports:'Reports'}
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
const keyPerson=c=>!c.historic&&(c.email||c.phone)&&!c.agencyReview&&!c.office&&/notice contact|soliciting quotes|project (?:manager|director|executive|lead|applicant)|estimato|procurement|work package manager|owner.s representative|developer|contract administrator|project sponsor|construction manager|bid contact|bidder-list contact|owner and applicant|entitlement applicant/i.test(c.role||'')
const bid=r=>r.requests.length||['open','restricted','qualification','prime','package','scheduled'].includes(r.status)||(r.status==='board'&&!!r.due||r.status==='listing')
const byDue=(a,b)=>(Date.parse(a.due)||Infinity)-(Date.parse(b.due)||Infinity)
const byFit=(a,b)=>Number(b.quotes.length>0)-Number(a.quotes.length>0)||(a.quotes.length&&b.quotes.length?Date.parse(a.quotes[0].date)-Date.parse(b.quotes[0].date):0)||b.score-a.score||byDue(a,b)||b.firms.length-a.firms.length||a.name.localeCompare(b.name)
const latest=r=>Date.parse(r.changes[0]?.at)||0
const criteria=()=>tags([p.trade||'All trades',p.city||'East Bay',p.sector,p.mode==='early'?'Early planning':p.mode==='bids'?'Bidding':'',p.exact&&p.trade?'Explicit only':''])
const filterModes={
 saved:[['','Saved & tracked'],['tracking','All tracked'],...['Watching','Contacted','Bidding','Submitted','Won','Lost'].map(v=>[v,v])],
 firms:[['','All roles'],['competitors','Bidders & awards'],['leads','Plan holders & primes'],['watch','Following']],
 changes:[['','Last 30 days'],['new','Since last review'],['saved','Saved or followed'],['deadline','Date changes'],['addenda','Addenda'],['result','Awards and cancellations']],
 default:[['','All opportunities'],['packages','Trade packages'],['quotes','Trade deadlines'],['requests','Quote requests'],['bidders','Documented bids'],['leads','Project leads'],['open','Open bids'],['bids','Bids & qualifications'],['gc','Prime schedules'],['contractors','Contractor contacts'],['bluebook','Blue Book matches'],['bluepeople','Blue Book people'],['pastfirms','Past contractor records'],['contact','Published contacts'],['direct','Trade mentioned'],['watch','Followed companies'],['week','Dates in 7 days'],['upcoming','Dates in 14 days'],['listing','Listed date only']]
}
function openView(next,initial=false){
 view=next;cap=24;browseAll=false
 const requested=initial?url.searchParams.get('filter'):''
 $('filter').innerHTML=options(filterModes[view]||filterModes.default,requested)
 if(initial&&requested&&$('filter').value===requested&&!p.trade&&!p.city)browseAll=true
 $('query').value='';$('sort').value=requested==='quotes'?'due':'fit';$('sort').hidden=['changes','firms'].includes(view)
 $('query').placeholder=view==='firms'?'Company, city or project':'Search projects, cities or companies'
 const u=new URL(location.href)
 u.searchParams.set('view',view);u.searchParams.delete('project')
 history.replaceState(null,'',u)
 document.dispatchEvent(new Event('work-view'))
 $('tuning').hidden=!requested&&view!=='reports'
 $('filters').setAttribute('aria-expanded',String(!$('tuning').hidden))
 $('tabs').innerHTML=Object.entries(tabs).filter(([key])=>['brief','all','saved',view].includes(key)).map(([k,v])=>action('tab',v,k,'',view===k?'aria-current="page"':'')).join('')
 render()
 if(data.manager&&view==='changes')$('tabs').insertAdjacentHTML('beforeend',action('queue','Requests','','under'))
 if(!initial&&scrollY>$('tabs').offsetTop)$('tabs').scrollIntoView({block:'start'})
}
const bookPerson=c=>!!(c.contractor&&c.bluebook&&c.person&&!c.historic)
function filterRows(){
 const f=$('filter').value,term=$('query').value.trim().toLowerCase()
 const tests={packages:r=>r.requests.length||r.stage==='Sub-bids only'||['scheduled','package'].includes(r.status),week:r=>Date.parse(r.due)<now+7*day,tracking:r=>tracking()[r.id],listing:r=>r.status==='listing',quotes:r=>r.quotes.length,requests:r=>r.requests.length,bidders:r=>r.firms.some(f=>f.role==='Bidder'),leads:r=>r.contacts.some(keyPerson),saved:r=>r.saved,open:r=>r.status==='open',bids:bid,gc:r=>r.status==='prime',contractors:r=>r.contacts.some(c=>c.contractor&&!c.historic),bluebook:r=>r.contacts.some(c=>c.bluebook&&!c.historic),bluepeople:r=>r.contacts.some(bookPerson),pastfirms:r=>r.contacts.some(c=>c.contractor&&c.historic),contact:r=>r.contact,direct:r=>p.trade?r.direct:r.trades.length,watch:followed,upcoming:r=>Date.parse(r.due)<=now+14*day}
 const order={fit:byFit,due:(a,b)=>byDue(a,b)||byFit(a,b),contact:(a,b)=>b.contact-a.contact||byFit(a,b),recent:(a,b)=>latest(b)-latest(a)||byFit(a,b)}
 return rows.filter(r=>{
  if(view==='saved'&&!r.saved&&!tracking()[r.id])return false
  if(view==='saved'&&stages.includes(f)&&tracking()[r.id]?.stage!==f)return false
  if(view==='early'&&!r.early)return false
  if(!browseAll&&!['saved','firms'].includes(view)){
   if(!r.match)return false
   if(view!=='early'&&(p.mode==='early'&&!r.early||p.mode==='bids'&&!bid(r)))return false
  }
  if(view==='brief'&&!term&&(r.terminal||['Won','Lost'].includes(tracking()[r.id]?.stage)))return false
  if(!['changes','firms'].includes(view)&&tests[f]&&!tests[f](r))return false
  return !term||[r.name,r.city,r.address,r.type,r.ref,r.scope,r.publisher,...r.trades,...r.firms.flatMap(q=>[q.name,q.person,q.role]),...r.bids.map(b=>b.ref),...r.contacts.flatMap(q=>[q.name,q.person,q.role,q.email])].join(' ').toLowerCase().includes(term)
 }).sort(order[$('sort').value])
}
function recalc(){
 now=Date.now()
 rows=data.rows.map(item=>{
  const r=rank(classify(item,now),p,now)
  r.saved=stored(r);r.tracking=tracking()[r.id]
  return r
 })
}
function leadCard(r){
 const e=r.quotes[0]||r.events[0],item=tracking()[r.id]
 const scope=p.trade&&r.direct?'Published scope':p.trade&&r.inferred?'Possible match':r.package?'Finishes':r.trades[0]||r.suggested[0]||''
 const label=r.quotes.length?'Trade deadline':r.stage==='Sub-bids only'?'Sub-bids only':names[r.status]
 const date=r.boards.find(m=>m.listedDate&&!m.deadline&&!m.stale)?.listedDate
 const person=r.contacts.find(c=>keyPerson(c)&&!c.historic)
 const reason=r.dateWarning||person?.name||(r.quotes.length?'':r.requests[0]?.name||r.publisher)
 const details=item?[item.stage,range(item)]:[r.city,scope]
 return '<article class="lead"><div class="subject"><div class="metaLine"><span class="stage">'+esc(label)+'</span>'+tags(details)+'</div><h2>'+action('detail',r.name,r.id)+'</h2>'+
 '<div class="who">'+(r.contact?action('contact','Contacts',r.id,'under'):'')+
 '<span>'+tags([item?r.city:'',reason])+'</span></div></div>'+
 '<div class="timing">'+(e?'<small>'+esc(e.label)+'</small>'+action('timing',when(e.date),r.id,'when'):date?'<small>Time unconfirmed</small>'+action('timing',date,r.id,'when'):'<small>'+esc(r.status==='stale'?'Check with issuer':'No confirmed deadline')+'</small>')+
 (data.due[r.id]?'<small>Follow up '+esc(data.due[r.id])+'</small>':'')+'</div>'+
 action('save',r.saved?'Saved ✓':'Save',r.id,'save','aria-pressed="'+r.saved+'" aria-label="'+(r.saved?'Remove from saved':'Save')+' · '+esc(r.name)+'"')+'</article>'
}
function brief(){
 if(!results.length||$('query').value||$('filter').value)return ''
 const due=rows.filter(r=>data.due[r.id]&&data.due[r.id]<=datePT(now+day*6)).sort((a,b)=>data.due[a.id].localeCompare(data.due[b.id]))
 const changes=rows.filter(r=>(r.saved||followed(r)||tracking()[r.id])&&latest(r)>Math.max(now-7*day,p.reviewedAt))
 const deadlines=results.filter(r=>r.quotes.length).sort(byDue)
 const upcoming=results.filter(r=>r.due&&Date.parse(r.due)<now+day*7).sort(byDue)
 const pieces=[]
 if(due.length)pieces.push(action('detail','Follow up · '+due[0].name,due[0].id,'under'))
 if(changes.length)pieces.push(action('watchUpdates',changes.length+' on your watchlist changed','','under'))
 if(deadlines.length)pieces.push(action('narrow',deadlines.length+' with trade deadlines','quotes','under'))
 if(upcoming.length)pieces.push(action('narrow',upcoming.length+' with dates this week','week','under'))
 if(!pieces.length)return ''
 return '<div class="daily">'+pieces.slice(0,3).join('')+'</div>'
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
 if(h.after?.disposition)return 'Issuer status · '+h.after.disposition
 if(h.fields?.includes('addenda'))return h.after?.addenda?'Addenda · '+h.after.addenda:'Addenda changed · recheck notice'
 if(h.fields?.includes('listedDate'))return 'Listed date changed · '+(h.after?.listedDate||'Confirm date')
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
 return items.filter(h=>f==='new'?Date.parse(h.at)>p.reviewedAt:f==='saved'?h.r&&(h.r.saved||tracking()[h.r.id]||followed(h.r)):f==='deadline'?h.fields?.some(x=>['deadline','listedDate','walk'].includes(x)):f==='addenda'?h.fields?.includes('addenda'):f==='result'?!!(h.after?.disposition||['award','cancelled','results'].includes(h.r?.status)):true)
 .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).map(h=>'<div class="line"><small>'+when(h.at)+(h.stale?' · Recheck source':'')+'</small><strong>'+esc(changeText(h))+'</strong><p>'+
 (h.r?action('detail',h.r.name,h.r.id,'under'):esc(h.title))+'</p>'+src(h.url||h.r?.source)+'</div>')
}
function render(){
 const f=$('filter').value
 const here=new URL(location.href)
 if(f)here.searchParams.set('filter',f);else here.searchParams.delete('filter')
 if(p.trade)here.searchParams.set('trade',p.trade);else here.searchParams.delete('trade')
 if(p.trade&&p.exact)here.searchParams.set('exact','1');else here.searchParams.delete('exact')
 if(p.city)here.searchParams.set('city',p.city);else here.searchParams.delete('city')
 if(here.href!==location.href)history.replaceState(null,'',here)
 results=filterRows()
 $('quick-trade').value=p.trade
 const scoped=rows.filter(r=>(!r.signal||p.trade&&(r.direct||r.inferred))&&(!p.city||r.city===p.city)&&(!p.sector||r.type===p.sector))
 const direct=scoped.filter(r=>r.direct).length, possible=scoped.filter(r=>r.inferred).length
 $('scope-line').hidden=!p.trade||['firms','saved'].includes(view)
 const regional=data.regional?.[p.trade]
 const coverage=regional||{published:direct,possible}
 $('trade-coverage').innerHTML=(regional?'Across the East Bay · ':'')+'<strong>'+Number(coverage.published)+'</strong> sourced · <strong>'+Number(coverage.possible)+'</strong> possible'
 if(p.trade&&regional)$('trade-coverage').insertAdjacentHTML('beforeend','<small>Includes projects and public notices. Scope alone does not confirm an open bid.</small>')
 $('trade-directory').href='/directory'+(p.trade?'?trade='+encodeURIComponent(p.trade):'')
 $('profile').textContent=p.configured?'Preferences':'My trade'
 $('summary').textContent=[data.full?'':'Free preview',p.city,p.sector,p.mode==='bids'?'Bids':p.mode==='early'?'Early stages':'',p.exact&&p.trade?'Sourced matches only':''].filter(Boolean).join(' · ')
 $('filters').querySelector('span').textContent='Filters'+(f||$('sort').value!=='fit'?' •':'')
 $('map-link').href=p.trade?'/?'+new URLSearchParams({trade:p.trade,exact:p.exact?'1':'0'}):'/'
 const bar=$('filters')
 if(f&&bar.getAttribute('data-filter')!==f){$('tuning').hidden=false;bar.setAttribute('aria-expanded','true')}
 bar.setAttribute('data-filter',f)
 const intro={
  brief:view==='brief'?brief():'',
  all:({pastfirms:'Earlier bid rounds, attendance and closed packages. Expand Historical contacts in the project record to see the original evidence.',contractors:'Contractors with project evidence and a published business contact. Check each role and scope before calling.',bluepeople:'Named people at firms matched to The Blue Book. Check each source for the person’s role. Company staff can help route an inquiry even when the project record names only the firm.',bluebook:'Each match links The Blue Book to a firm with a documented project role. Office contacts can help identify the person handling a package.',packages:'Documented subcontractor packages, including scheduled invitations. Exact scopes and cutoff times must be confirmed in the plans and latest addenda.',quotes:'These contractors published a trade submission time. Confirm addenda and allow time for review. A prime bid deadline alone never qualifies.',requests:'Contractors requesting prices from trades. Where no trade deadline is listed, ask the estimator before pricing.',bidders:'Documented bids include closed and historical packages. A past bid does not establish current interest.',leads:'Project representatives, applicants, developers and estimating contacts with a published email or phone. Check their role before contacting them.'})[f]||'',
  early:'Projects at proposal, review or planning stage with no listed solicitation beyond a forecast. Contact the project team to ask about preconstruction.',
  changes:'Track project updates and bid changes from the past 30 days. An item leaving a board does not establish a cancellation.',
  firms:'Track competitors, developers, plan holders and award history. A plan holder has requested documents. That alone does not establish a submitted bid.',
  saved:'',
  reports:'Build a report from the opportunities below. Print a weekly brief or save it as a PDF, export all matches to CSV or add upcoming dates to your calendar.'
 }[view]
 const summary=stages.map(stage=>[stage,rows.filter(r=>tracking()[r.id]?.stage===stage).length]).filter(x=>x[1])
 $('briefing').innerHTML=(view==='brief'?intro:intro?'<p class="muted">'+intro+'</p>':'')+
  (view==='saved'&&summary.length?'<div class="daily">'+summary.map(([k,n])=>action('stage',k+' · '+n,k,'under','aria-pressed="'+(f===k)+'"')).join('')+'</div>':'')+
  (view==='changes'?'<div class="btns">'+action('review','Mark all reviewed','','bordered')+(p.reviewedAt?'<small>Last review · '+when(new Date(p.reviewedAt).toISOString())+'</small>':'')+'</div>':'')+
  (view==='reports'?'<div class="btns">'+action('export','Print / PDF','print','solid')+action('export','Download CSV','csv')+action('export','Calendar (.ics)','ics')+action('onlySaved','Saved only')+'</div>':'')
 const lines=view==='firms'?companies():view==='changes'?changes():null
 const n=lines?lines.length:results.length
 const limit=view==='brief'&&!$('query').value&&!f?Math.min(n,6):n
 $('meta').innerHTML='<strong>'+(limit<n?'Top '+limit+' of ':'')+n+' '+(view==='firms'?(n===1?'company':'companies'):view==='changes'?(n===1?'update':'updates'):(n===1?'match':'matches'))+'</strong>'+
 '<span class="muted">'+(view==='firms'?'All locations · published roles':view==='saved'?'Across your shortlist':browseAll?'All preferences paused':criteria())+'</span>'
 const empty=view==='saved'&&!rows.some(r=>r.saved||tracking()[r.id])?'Save an opportunity to put it on your shortlist.':view==='changes'?'No updates match this view.':view==='firms'&&f==='watch'?'Follow a company to track its projects here.':'Try another city or trade, or clear your filters.'
 const gated=!data.full&&view!=='saved'&&(!!p.trade||['requests','quotes','bidders','leads','bluepeople','bluebook','contractors','pastfirms'].includes(f))
 $('results').innerHTML=!n&&gated?'<div class="zero"><h2>Outside this preview</h2><p>Neither free example matches this filter. Check the map for coverage by city or open your account for access.</p><a class="solid" href="'+esc($('map-link').getAttribute('href'))+'">View coverage map</a> <a href="/account">Account</a> '+action('browse','See free projects','','under')+'</div>':n?(lines?lines.slice(0,cap):results.slice(0,Math.min(limit,cap)).map(leadCard)).join(''):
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
 return '<div class="line"><b>'+esc(c.name||c.role||'Published contact')+'</b><p>'+tags([c.role,c.projectNamed?'Named in project record':c.office?'Routing only':c.historic?'':c.person&&c.source?'Published name':'Published channel',c.historic?'Historical record':'',c.contractor&&(c.checkedRoute||c.listed)?'Reviewed '+(c.checkedRoute||c.listed):c.listed?'Source date '+dayOf(c.listed):c.asOf?'Checked '+dayOf(c.asOf):''])+'</p>'+
 (c.email&&/^[^\s<>@?]+@[^\s<>@?]+$/.test(c.email)?'<a href="mailto:'+esc(c.email)+'">'+(shared?'Shared inbox · ':'')+esc(c.email)+'</a>':'')+
 (phone?'<a href="tel:'+phone+'">'+(c.contractor&&c.office?'Business phone · ':'')+esc(c.phone)+'</a>':'')+(c.note?'<p>'+esc(c.note)+'</p>':'')+
 contactLinks(c)+'</div>'
}
function firmEntry(f){
 return '<div class="line"><div class="pair"><b>'+esc(f.name)+'</b>'+action('follow',p.following.includes(f.name)?'Following ✓':'Follow',f.name,'under')+'</div>'+
 '<p>'+tags([f.role,f.person,Number.isFinite(f.amount)?(f.amountLabel||'Recorded amount')+' '+currency(f.amount):'',f.historic?'Historical':'',dayOf(f.asOf)])+'</p>'+(f.note?'<p>'+esc(f.note)+'</p>':'')+
 src(f.source,'View evidence')+src(f.bluebook,'The Blue Book')+src(f.qualificationSource,'Prequalification')+src(f.additionalSource,'Additional evidence')+'<a href="/directory?q='+encodeURIComponent(f.name)+'">Search directory →</a></div>'
}
function showCompany(i){
 const f=firms[i]
 if(!f)return
 const n=role=>new Set(f.items.filter(e=>e.firm.role===role).map(e=>e.r.id)).size
 modal('Company activity',f.name,'<p>'+f.count+' linked projects · '+n('Bidder')+' documented bids · '+n('Awarded contractor')+' recorded awards</p>'+
  '<p class="muted">Based on the selected records. Coverage varies by issuer. Names are grouped by exact spelling.</p>'+
  [...f.items].sort((a,b)=>(Date.parse(b.firm.asOf)||0)-(Date.parse(a.firm.asOf)||0)).map(x=>'<div class="block">'+action('detail',x.r.name,x.r.id,'under')+'<p>'+tags([x.r.city,x.r.type,x.r.stage])+'</p></div>'+firmEntry(x.firm)).join(''))
}
const stages=['Watching','Contacted','Bidding','Submitted','Won','Lost']
const units=['unit','sq ft','linear ft','sq yd','hour','lot']
const reviewFields=['Quote deadline','Bidding contractors','Contact','Plans or addenda','Trade scope','Incorrect information']
const currency=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n)
const tracking=()=>data.full?data.pursuits||{}:p.pursuits||{}
const range=item=>item?.qty?currency(item.qty*item.low)+(item.high>item.low?' – '+currency(item.qty*item.high):''):''
function fold(key,name,body,open=false){
 return '<details class="section" id="'+key+'" '+(open?'open':'')+'><summary>'+esc(name)+'</summary><div class="fold-content">'+body+'</div></details>'
}
async function deskCall(endpoint,payload){
 const response=await fetch('/api/'+endpoint,{cache:'no-store',...(payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,owner:data.owner})}:{})})
 const answer=await response.json()
 if(!response.ok)throw Error(answer.error||'Please try again.')
 return answer
}
async function queue(){
 try{
  const {items}=await deskCall('requests')
  modal('Owner only','Review requests',items.map(x=>'<div class="line">'+action('detail',x.name,x.id,'under')+'<p>'+tags([x.field,when(x.at)])+'</p>'+action('resolve','Mark resolved',x.id,'bordered','data-field="'+esc(x.field)+'"')+'</div>').join('')||'<p>No requests waiting.</p>')
 }catch(e){message(e.message)}
}
function trackForm(r){
 const v=tracking()[r.id]
 const number=(k,name)=>'<label>'+name+'<input type="number" inputmode="decimal" min="0" max="100000000" step="0.01" name="'+k+'" value="'+esc(v?.[k]||'')+'" placeholder="0"></label>'
 return '<form id="estimate"><label>My status<select name="stage">'+options(stages.map(s=>[s,s]),v?.stage)+'</select></label>'+
 '<details '+(v?.qty?'open':'')+'><summary>Add a private estimate</summary><p class="muted">Enter the quantity from your takeoff and your own unit rates. No rates are assumed.</p><div class="numbers">'+number('qty','Quantity')+
 '<label>Unit<select name="unit">'+options(units.map(s=>[s,s]),v?.unit)+'</select></label>'+number('low','Low rate ($)')+number('high','High rate ($)')+'</div><output aria-live="polite"></output></details>'+
 '<div class="btns"><button class="solid" type="submit">'+(v?'Update tracking':'Start tracking')+'</button>'+(v?action('untrack','Stop tracking',r.id):'')+'</div><small>Shown in Saved · '+(data.signed?'Private to your account':'Saved in this browser')+'</small><p role="status"></p></form>'
}
function connectForm(r){
 const form=$('estimate')
 const read=()=>{
  const f=new FormData(form)
  const item={stage:f.get('stage'),unit:f.get('unit'),qty:+f.get('qty'),low:+f.get('low'),high:+f.get('high')||+f.get('low')}
  const valid=(!item.qty&&!item.low&&!item.high)||(item.qty>0&&item.low>0&&item.high>=item.low&&item.qty*item.high<=1e12)
  form.querySelector('output').textContent=valid&&item.qty?'My estimate · '+range(item):valid?'':'Enter a positive quantity and ordered rates.'
  return valid?item:false
 }
 form.oninput=read
 read()
 async function update(item){
  const controls=[...form.querySelectorAll('button')]
  controls.forEach(b=>b.disabled=true)
  try{
   if(data.full){
    const x=await deskCall('pursuit',{id:String(r.id),revision:data.workspaceRevision,item})
    data.workspaceRevision=x.revision;data.pursuits=x.items
    toast(item?'Tracking updated':'Tracking removed')
   }else{
    p.pursuits??={}
    if(item)p.pursuits[r.id]=item;else delete p.pursuits[r.id]
    save(item?'Tracking updated':'Tracking removed')
   }
   recalc();render();$('sheet').close()
  }catch(e){form.querySelector('[role=status]').textContent=e.message}
  finally{controls.forEach(b=>b.disabled=false)}
 }
 form.onsubmit=e=>{e.preventDefault();const v=read();if(v)update(v);else form.querySelector('details').open=true}
 const clear=form.querySelector('[data-do=untrack]')
 if(clear)clear.onclick=()=>update(null)
 if($('feedback'))$('feedback').onsubmit=async e=>{
  e.preventDefault()
  const f=e.currentTarget,btn=e.submitter,field=f.elements.field.value,output=f.querySelector('[role=status]')
  btn.disabled=true
  try{
   await deskCall('requests',{id:String(r.id),field})
   output.textContent='Added to the review queue. Check Recent changes for updates.'
  }catch(err){output.textContent=err.message}
  finally{btn.disabled=false}
 }
}
function evidenceLinks(r){
 const list=new Map()
 for(const m of r.boards.filter(m=>!m.stale)){
  for(const doc of m.documents||[])list.set(doc.url,doc.label)
  if(m.invitation)list.set(m.url,'Contractor invitation')
 }
 for(const b of r.bids){
  for(const d of b.documents||[])list.set(d.url,d.title)
  if(b.addenda)list.set(b.addenda,'Addenda')
  if(b.detail)list.set(b.detail,'Supporting record')
  if(b.source&&!list.has(b.source))list.set(b.source,'Procurement record')
 }
 if(!list.size)list.set(r.source,'Source notice')
 return [...list].map(([url,label])=>src(url,label)).join('')
}
function timeline(r){
 const due=r.events.map(e=>'<div class="line pair"><b>'+esc(e.label)+'</b>'+src(e.url,when(e.date))+'</div>').join('')
 const listed=r.boards.find(m=>m.listedDate&&!m.deadline&&!m.stale&&!m.package)
 const annotation=r.boards.filter(m=>!m.stale).map(m=>tags([m.eligibility,m.disposition,m.addenda,m.walk&&Date.parse(m.walk)<now?'Listed walk has passed. Confirm eligibility.':''])).filter(Boolean)
 return (r.dateWarning?'<p class="block">'+esc(r.dateWarning)+'</p>':'')+
 (due||'<p>'+(listed?'Listed '+esc(listed.listedDate)+' · exact time unconfirmed.':'No upcoming deadline confirmed.')+'</p>')+
 (!r.quotes.length&&!r.package?'<p class="muted">Ask the contractor for the trade cutoff before pricing.</p>':'')+
 (annotation.length?'<p>'+annotation.join(' · ')+'</p>':'')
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

 const trade=r.package?'Interior and exterior finishes are advertised. Possible related trades: '+r.suggested.join(', ')+'. Specific trade scopes must be confirmed in the package plans.':r.direct?'Source match for '+p.trade:r.signal&&r.trades.length?'Published trade terms · '+r.trades.join(', '):r.signal?'Possible trade · '+r.suggested.join(', '):r.inferred?p.trade+' may be relevant based on project type. No trade package confirmed.':r.trades.length?'Listed trade signals · '+r.trades.join(', '):'Review the plans for trade scope.'
 const evidence=r.clues.filter(c=>!r.direct||c.trade===p.trade)
 const pkg=r.package
 const packageNote=pkg?'<div class="block"><b>Direct trade invitation · '+esc(pkg.firm)+'</b><p>Opening: '+when(pkg.opens)+'</p><p>Notice body closing: '+when(pkg.bodyDeadline)+'</p><p>Listing header closing: '+when(pkg.headingDeadline)+'</p><p>'+esc(pkg.conflict?'Times conflict; no calendar cutoff is offered. Confirm the current invitation before pricing.':'Both fields agree; confirm any later addenda.')+'</p><p>Submission platform: '+esc(pkg.portal)+'</p>'+(pkg.reviewedAt?'<p class="muted">Invitation details reviewed '+when(pkg.reviewedAt)+'. '+(pkg.corroborated?'Alternate listing confirms the date only. ':r.boards.some(b=>b.manualOnly)?'Live listing unavailable. ':'')+'Confirm contacts and latest addenda.</p>':'')+src(pkg.alternate,'Alternate public listing')+src(pkg.award,'County design-build contract evidence')+'</div>':''
 const item=tracking()[r.id]
 const amounts=[...new Set([...r.boards.filter(m=>!m.stale&&m.estimate).map(m=>'Published project estimate · '+m.estimate),
   ...r.bids.filter(b=>Number.isFinite(b.amount)).map(b=>(b.amountLabel||'Published amount')+' · '+currency(b.amount))])]
 const docs=r.bids.map(b=>'<div class="line"><b>'+tags([names[b.status],b.title])+'</b><p>'+esc(b.note)+'</p>'+
   (b.eligibility?'<p>'+esc(b.eligibility)+'</p>':'')+'<small>'+tags([b.agency,b.checked?'Checked '+b.checked:''])+'</small>'+src(b.source,'Procurement record')+'</div>').join('')+
  r.boards.map(m=>'<div class="line">'+src(m.url,m.source)+(m.summary!==r.scope?'<p>'+esc(m.summary)+'</p>':'')+'<small>'+(m.stale?'Recheck source':'Checked '+when(m.checkedAt))+'</small></div>').join('')
 const parties=(people.length?people.map(person).join(''):'')+
  (contractors.length?'<p>Company contacts · check the individual’s role before pricing.</p>'+contractors.map(person).join(''):'')+
  (others.length?(people.length||contractors.length?'<details><summary>Other contacts ('+others.length+')</summary>'+others.map(person).join('')+'</details>':others.map(person).join('')):'')+
  (!contacts.length?'<p>No current project contact confirmed.</p>':'')+
  (r.office&&!restricted?person(r.office):'')+
  (historic.length?'<details><summary>Historical contacts ('+historic.length+')</summary>'+historic.map(person).join('')+'</details>':'')
 const scope='<p>'+esc(r.scope)+'</p><p>'+esc(trade)+'</p>'+evidence.map(c=>'<div>'+src(c.source,c.trade+' · '+c.term)+'</div>').join('')+
  (amounts.length?'<div class="block"><strong>'+amounts.map(esc).join(' · ')+'</strong><p>These figures cover the published contract. Enter your own scope under Track work.</p></div>':'')+
  (r.warning?'<p class="block">'+esc(r.warning)+'</p>':'')+packageNote
 const inquiry='<form id="feedback"><label>What should we check?<select name="field">'+options(reviewFields.map(s=>[s,s]),'')+'</select></label><button type="submit" class="bordered">Request review</button><p role="status"></p></form>'
 const log=r.changes.map(h=>'<div class="line">'+esc(changeText(h))+'<small>'+when(h.at)+'</small>'+src(h.url||r.source)+'</div>').join('')
 const rollup=contacts.length?'Contacts ('+contacts.length+')':r.office?'Department referral':'Contact information'
 modal(r.quotes.length?'Trade deadline':names[r.status],r.name,
  '<p>'+tags([r.city,r.address,r.ref])+'</p>'+
  '<div class="focus-line">'+(r.events.length?'<b>'+tags([r.events[0].label,when(r.events[0].date)])+'</b>':'')+'<p>'+esc(headline||r.nextStep)+'</p></div>'+
  '<div class="btns immediate">'+action('save',r.saved?'Saved ✓':'Save',r.id,'bordered','aria-pressed="'+r.saved+'"')+action('jump-track',item?item.stage:'Track work',r.id,'solid')+
  src(r.requests[0]?.source||r.bids[0]?.source||r.source,r.requests.length?'Invitation':'Source')+'</div>'+
  (latest?fold('requests','Where to send quotes',outreach,true):'')+
  fold('contact',rollup,parties,jump==='contact')+
  fold('timing','Dates & documents',timeline(r)+'<div class="direct-links">'+evidenceLinks(r)+'</div>'+docs,jump==='timing')+
  fold('scope','Scope & contract value',scope)+
  fold('people','Bidders & project team ('+r.firms.length+')','<p class="muted">Plan holders may never submit a bid. Only recorded submissions are labeled as bidders.</p>'+
    (r.firms.length?r.firms.map(firmEntry).join(''):'<p>No verified company roles yet.</p>'),jump==='people')+
  fold('track',item?'Track work · '+item.stage+(item.qty?' · '+range(item):''):'Track work & estimate',trackForm(r),jump==='track')+
  fold('events','Recent changes',log||'<p>No changes recorded in 30 days.</p>')+
  fold('scoring','Why this matches · '+r.score+'/100',scorecard(r))+
  (data.full?fold('review','Report missing or incorrect information',inquiry):'')+
  '<div class="btns secondary">'+(data.full&&!r.signal?'<a href="/app?project='+r.id+'">Project file</a><a href="/team?project='+r.id+'">Assign to team</a>':'')+src(r.source,'Original source')+action('pdf','Print brief',r.id)+'</div>'+
  '<small>'+tags([r.publisher,r.review?'Reviewed '+r.review:''])+'</small>')
 connectForm(r)
 if(jump)requestAnimationFrame(()=>$(jump)?.scrollIntoView({block:'start'}))
}
async function changeSaved(r){
 const adding=!r.saved
 if(data.full&&!r.signal){
  try{
   const res=await fetch('/api/shortlist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({owner:data.owner,id:r.id,adding})})
   if(!res.ok)throw Error()
   const answer=await res.json();data.workspace=answer.saved;data.workspaceRevision=answer.revision
   toast(adding?'Saved to your workspace':'Removed from your workspace')
  }catch{message('Couldn’t update the workspace. Refresh and try again.');if($('sheet').open)$('sheet').close();return}
 }else{
  p.saved=adding?[...p.saved,String(r.id)]:p.saved.filter(s=>s!==String(r.id))
  if(!data.signed&&r.ref)try{
   const refs=new Set(getLocal('tv-free-saves')||[])
   if(adding)refs.add(r.ref);else refs.delete(r.ref)
   localStorage.setItem('tv-free-saves',JSON.stringify([...refs]))
  }catch{}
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
$('filters').onclick=()=>{
 $('tuning').hidden=!$('tuning').hidden
 $('filters').setAttribute('aria-expanded',String(!$('tuning').hidden))
}
$('profile').onclick=configure
$('quick-trade').onchange=()=>{
 p.trade=$('quick-trade').value;p.configured=true;p.exact=false
 save('Trade preference saved');recalc()
 if(view==='saved'||view==='firms')openView('all')
 else{browseAll=false;cap=24;render()}
}
$('reset').onclick=reset
for(const k of ['query','filter','sort'])$(k).addEventListener(k==='query'?'input':'change',()=>{cap=24;render()})
document.addEventListener('click',async e=>{
 const btn=e.target.closest('button[data-do]')
 if(!btn||btn.disabled)return
 const {do:op,id}=btn.dataset,r=get(id)
 if(op==='queue')return queue()
 if(op==='resolve'){
  try{btn.disabled=true;await deskCall('requests',{id,field:btn.dataset.field,resolve:true});await queue()}catch(error){btn.disabled=false;btn.textContent=error.message}
  return
 }
 if(op==='stage'){$('filter').value=$('filter').value===id?'':id;cap=24;render()}
 if(op==='timing'&&r)detail(r,'timing')
 if(op==='jump-track'&&r){$('track').open=true;$('track').scrollIntoView({block:'start'});$('estimate').elements.stage.focus({preventScroll:true})}
 if(op==='narrow'){openView('all');$('filter').value=id;$('sort').value=['quotes','week'].includes(id)?'due':'fit';browseAll=false;render()}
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
 if(!data.signed){
  const saved=getLocal('tv-free-saves')
  if(Array.isArray(saved))p.saved=[...new Set([...p.saved,...data.rows.filter(r=>saved.includes(r.ref)).map(r=>String(r.id))])]
 }
 const requestedCity=url.searchParams.get('city')
 if(requestedCity!==null&&(!requestedCity||data.cities.includes(requestedCity)))p.city=requestedCity
 const requestedTrade=url.searchParams.get('trade')
 if(requestedTrade!==null&&(!requestedTrade||data.trades.includes(requestedTrade))&&requestedTrade!==p.trade){p.trade=requestedTrade;p.exact=false}
 if(requestedTrade&&p.trade===requestedTrade&&url.searchParams.has('exact'))p.exact=url.searchParams.get('exact')==='1'
 if(p.trade&&!data.trades.includes(p.trade))p.trade=''
 $('quick-trade').innerHTML=options([['','All trades'],...data.trades.map(a=>[a,a])],p.trade)
 $('today').textContent=fmt(new Date().toISOString(),{weekday:'short',day:'numeric',month:'short',year:'numeric'})
 $('fresh').textContent=data.healthy+'/'+data.sourceCount+' checks · '+short(data.at)
 $('fresh').classList.toggle('delay',!current(data.at,now,1)||data.healthy!==data.sourceCount)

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
