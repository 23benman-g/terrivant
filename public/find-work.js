import {markets,marketOf,marketName} from './markets.js'
import {bestContact,matchingLead,contactType,leader,firmLeads,todayList,monthlyTotals,trackDates,benchmarks,estimateBand} from './insights.js'
import {prepSchedule,prepRows} from './bid-prep.js'
import {agenda,performance as performanceTotals,activeRows} from './agenda.js'
import {rank,classify,tradePricing,pricingWeek,names,current,datePT,day,cityMatch} from './rank.js'
import {tradeOptions,resolveScope,syncScope,accountPath,previewMessage,agencyBidExample} from './find-work-filters.js'
import {quoteCopy,inquiry,needsTime,packageCheck,packageDraft,referralDraft} from './quote-inquiry.js'
import {suggest} from './invitation.js'
import {report} from './exports.js'
import {estimatePanel,chosenTrade} from './estimate-panel.js'
import {updateLines,reviewReason,heldDate} from './estimate-model.js'
import {quotePanel} from './quote-brief.js'
import {firstRequest,displayEvent,directoryLookup} from './start-work.js'

const $=id=>document.getElementById(id)
const showBrief=quotePanel($('quote-preview'))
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
const tabs={brief:'Today',all:'All work',early:'Early leads',changes:'Changes',firms:'Companies',saved:'My Bids',reports:'Calendar'}
const url=new URL(location.href)
let region=markets.find(([key])=>url.searchParams.get('market')===key)?.[0]||''
const activeMarket=()=>!['saved','firms'].includes(view)?region:''
function drawMarket(f){
 const info=data.marketSummary
 const key=activeMarket()
 const item=key?info?.regions?.[key]:info?.total
 $('regions').hidden=!!(!item||['saved','firms'].includes(view))
 if($('regions').hidden)return
 const trade=p.trade
 const amount=part=>trade?(part?.byTrade?.[trade]?.count||0):(part?.cutoffs||0)
 const list=[['','All markets'],...markets].map(([code,name])=>[code,name+' ('+amount(code?info.regions[code]:info.total)+')'])
 const choices=options(list,key)
 if($('market').dataset.choices!==choices){
  $('market').innerHTML=choices
  $('market').dataset.choices=choices
 }
 $('market').value=key
 const count=amount(item),week=trade?(item.byTrade?.[trade]?.week||0):item.week
 const plural=count===1?'':'s'
 $('market-count').textContent=count+(trade?' deadline'+plural+' mentioning '+trade:' trade deadline'+plural)+' · '+week+' in the next 7 days'
 const parts=[item.portal&&item.portal+' in plan rooms',item.notice&&item.notice+' in notices',item.lead&&item.lead+' calculated from lead times'].filter(Boolean)
 const breakdown=trade?item.cutoffs+' across all trades':parts.join(' · ')
 $('market-note').textContent=[p.city?'Entire market':'',view==='brief'?'':breakdown,data.full?'':data.trial?'Includes projects outside your trial':'Includes projects outside the preview'].filter(Boolean).join(' · ')
 $('market-note').dataset.breakdown=breakdown
 $('market-link').hidden=view==='all'&&f==='tradesonly'
}
$('market-link').onclick=()=>{openView('all',false,'tradesonly')}
$('market').onchange=()=>{
 region=$('market').value
 if(p.city&&region&&marketOf({city:p.city})!==region)p.city=''
 browseAll=false;cap=24;chosenDay='';recalc();render()
}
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
// Keep the displayed invitation bookmarkable. Only a catalog or board ID
// belongs in the link. Private invitations and estimator notes stay local.
function projectLocation(id){
 const current=new URL(location.href)
 if(id)current.searchParams.set('project',id)
 else current.searchParams.delete('project')
 if(current.href!==location.href)history.replaceState(history.state,'',current)
}
function modal(kind,name,html){
 $('sheet-body').innerHTML='<div class="trail"><span class="tag">'+esc(kind)+'</span>'+action('close','Close ×')+'</div><h2 id="sheet-title">'+esc(name)+'</h2>'+html
 projectLocation($('project-estimate')?.dataset.project)
 if(!$('sheet').open)$('sheet').showModal()
 $('sheet').scrollTop=0
}
function configure(){
 const field=(k,label,arr,first)=>'<label>'+label+'<select name="'+k+'">'+options([['',first],...arr.map(a=>[a,a])],p[k])+'</select></label>'
 modal('Set up Find Work','What work do you want?', '<p>Choose your trade and service area. Your morning brief will put matching leads and important dates first.</p>'+
 '<form id="setup">'+field('trade','Trade',data.trades,'All trades')+field('city','Service area',data.cities,'All cities')+
 field('sector','Project type',data.sectors,'All project types')+
 '<label>Work stage<select name="mode">'+options([['all','All stages'],['early','Early planning'],['bids','Bids and qualifications']],p.mode)+'</select></label>'+
 '<label class="check"><input type="checkbox" name="exact" '+(p.exact?'checked':'')+'>Only include explicit trade matches. Hide suggestions based on project type.</label>'+
 '<p class="muted">'+(data.signed?'These settings sync with your profile.':'Saved on this device. Sign in to sync your preferences.')+' Email alerts have separate controls under Account.</p>'+
 '<div class="btns"><button class="solid" type="submit">Show my matches</button>'+action('default','Clear preferences')+'</div></form>')
 $('setup').onsubmit=e=>{
  e.preventDefault()
  const f=new FormData(e.target)
  Object.assign(p,{trade:f.get('trade'),city:f.get('city'),sector:f.get('sector'),mode:f.get('mode'),exact:f.has('exact'),configured:true})
  $('sheet').close();save('Preferences saved');recalc();openView('brief')
 }
}
const keyPerson=c=>!c.filingContact&&!c.walkAttendee&&!c.nameMatch&&!c.historic&&!c.portalOnly&&(c.email||c.phone)&&!c.agencyReview&&!c.office&&/notice contact|soliciting quotes|project (?:manager|director|executive|lead|applicant)|estimato|procurement|work package manager|owner.s representative|developer|contract administrator|project sponsor|construction manager|bid contact|bidder-list contact|owner and applicant|entitlement applicant/i.test(c.role||'')
const bid=r=>r.requests.length||['open','restricted','qualification','prime','package','scheduled'].includes(r.status)||(r.status==='board'&&!!r.due||r.status==='listing')
const byDue=(a,b)=>(Date.parse(a.due)||Infinity)-(Date.parse(b.due)||Infinity)
const byFit=(a,b)=>Number(b.quotes.length>0)-Number(a.quotes.length>0)||(a.quotes.length&&b.quotes.length?Date.parse(a.quotes[0].date)-Date.parse(b.quotes[0].date):0)||b.score-a.score||byDue(a,b)||b.firms.length-a.firms.length||a.name.localeCompare(b.name)
const latest=r=>Date.parse(r.changes[0]?.at)||0
const criteria=()=>tags([p.trade||'All trades',p.city||marketName(activeMarket()),p.sector,p.mode==='early'?'Early planning':p.mode==='bids'?'Bidding':'',p.exact&&p.trade?'Explicit only':''])
const filterModes={
 saved:[['','Saved & tracked'],['tracking','All tracked'],...['Watching','Contacted','Bidding','Submitted','Won','Lost'].map(v=>[v,v])],
 firms:[['','All roles'],['staff','Companies with leads'],['competitors','Bidders & awards'],['leads','Plan holders & primes'],['watch','Following']],
 changes:[['','Last 30 days'],['new','Since last review'],['saved','Saved or followed'],['deadline','Date changes'],['addenda','Addenda'],['result','Awards and cancellations']],
 default:[['','All opportunities'],['sourcecheck','Check dates & addenda'],['held','Dates on hold'],['newwork','New work in 24 hours'],['todayquotes','Quotes due today'],['weekquotes','Trade quotes in 7 days'],['fresh','Changed in 24 hours'],['walks','Meetings and visits in 7 days'],['private','Commercial & multifamily'],['archive','Closed, awards & results'],['planning','Planning'],['award','Award recorded'],['building','In construction'],['bidcontacts','Bid contacts'],['recent','Updated this week'],['packages','Trade packages'],['tradesonly','Verified trade quotes'],['permits','Commercial & multifamily permits'],['permitfirms','Permits with named contractors'],['forecasts','Trade forecasts'],['regionalplans','Regional project plans'],['agencytimes','Agency deadlines'],['northagency','North Bay agency bids'],['northplans','North Bay project plans'],['quotes','All pricing deadlines'],['requests','Quote requests'],['ask','Confirm quote times'],['bidders','Documented bids'],['decision','Estimators & project leads'],['assigned','Project-specific leads'],['filings','Filing contacts'],['routes','Planning & team referrals'],['leads','Project contacts'],['open','Open bids'],['bids','Bids & qualifications'],['gc','Prime schedules'],['contractors','Contractor contacts'],['bluebook','Blue Book matches'],['bluepeople','Blue Book people'],['pastfirms','Past contractor records'],['contact','Published contacts'],['direct','Trade mentioned'],['watch','Followed companies'],['week','Dates in 7 days'],['upcoming','Dates in 14 days'],['listing','Listed date only']]
}
function openView(next,initial=false,filter=''){
 view=next;cap=24;browseAll=false;chosenDay='';calendarMonth=''
 const requested=initial?url.searchParams.get('filter'):filter
 $('filter').innerHTML=options(filterModes[view]||filterModes.default,requested)
 if(initial&&requested&&$('filter').value===requested&&!p.trade&&!p.city)browseAll=true
 $('query').value='';$('sort').value=['quotes','tradesonly','weekquotes'].includes(requested)?'due':'fit';$('sort').hidden=['changes','firms'].includes(view)
 $('query').placeholder=view==='firms'?'Company, staff, city or project':'Search projects, cities or companies'
 const u=new URL(location.href)
 u.searchParams.set('view',view);u.searchParams.delete('project');if(!initial)u.searchParams.delete('company')
 history.replaceState(null,'',u)
 document.dispatchEvent(new Event('work-view'))
 $('tuning').hidden=!requested&&view!=='reports'
 $('filters').setAttribute('aria-expanded',String(!$('tuning').hidden))
 $('tabs').innerHTML=Object.entries(tabs).filter(([key])=>['brief','all','saved',view].includes(key)).map(([k,v])=>action('tab',v,k,'',view===k?'aria-current="page"':'')).join('')
 $('tabs').classList.toggle('primary-views',['brief','all','saved'].includes(view))
 render()
 if(data.manager&&view==='changes')$('tabs').insertAdjacentHTML('beforeend',action('queue','Requests','','under'))
 if(!initial&&scrollY>$('ready').offsetTop)$('ready').scrollIntoView({block:'start'})
}
const staffNames=name=>{
 const members=data.companyContacts?.[name]
 return Array.isArray(members)?members.map(c=>[c.person,c.role,c.email].filter(Boolean).join(' ')).join(' '):''
}
const bookPerson=c=>!!(c.contractor&&c.bluebook&&c.person&&!c.historic)
function filterRows(f=$('filter').value){
 const term=$('query').value.trim().toLowerCase()
 const town=term&&view!=='firms'&&data.cities.find(city=>city.toLowerCase()===term)
 const tests={permits:r=>r.boards.some(b=>b.permit&&!b.stale),permitfirms:r=>r.boards.some(b=>b.permit&&!b.stale&&b.team?.some(t=>t.role==='Contractor on permit')),forecasts:r=>r.stage==='Trade forecast'&&!r.terminal,
  regionalplans:r=>r.boards.some(b=>b.regionalPlan&&!b.permit&&!b.stale)&&r.stage!=='Construction',
  agencytimes:r=>r.status==='open'&&!r.dateWarning&&r.boards.some(b=>b.ownerBid&&!b.stale&&Date.parse(b.deadline)>now),
  northagency:r=>marketOf(r)==='north'&&r.status==='open'&&r.boards.some(b=>b.ownerBid&&!b.stale&&Date.parse(b.deadline)>now),northplans:r=>marketOf(r)==='north'&&r.boards.some(b=>b.northPlan&&!b.stale)&&r.stage!=='Construction',held:r=>heldDate(r,now),sourcecheck:r=>!!reviewReason(r,now),newwork:r=>!r.terminal&&r.changes.some(h=>h.type==='new'&&current(h.at,now,1)),todayquotes:r=>r.quotes.some(q=>datePT(Date.parse(q.date))===datePT(now)),planning:r=>r.early,award:r=>r.status==='award',building:r=>r.stage==='Construction',bidcontacts:r=>r.bids.some(b=>b.source&&(b.contact?.email||b.contact?.phone)),recent:r=>r.recent,fresh:r=>!r.terminal&&r.changes.some(h=>current(h.at,now,1)),walks:r=>!r.terminal&&r.events.some(e=>/visit|meeting/i.test(e.label)&&Date.parse(e.date)<=now+7*day),private:r=>!r.terminal&&/^(Commercial|Multifamily|Mixed-use|Retail|Healthcare|Hospitality|Office|Industrial)$/i.test(r.type),archive:r=>r.terminal,packages:r=>r.requests.length||r.stage==='Sub-bids only'||['scheduled','package'].includes(r.status),week:r=>!r.terminal&&r.events.some(e=>Date.parse(e.date)<=now+7*day),tracking:r=>r.tracking,listing:r=>r.status==='listing',tradesonly:r=>r.quotes.length,weekquotes:r=>r.quotes.length,quotes:r=>r.quotes.length,requests:r=>r.requests.length,ask:r=>packageCheck(r,now)||r.requests.some(f=>needsTime(r,f)),bidders:r=>r.firms.some(f=>f.role==='Bidder'),leads:r=>r.contacts.some(keyPerson),filings:r=>r.contacts.some(c=>c.filingContact&&!c.nameMatch&&!c.historic),routes:r=>r.contacts.some(c=>referralDraft(r,c))&&!r.contacts.some(c=>!c.historic&&!c.programReferral&&!c.reportContact&&!c.nameMatch&&(c.phone||c.email)),saved:r=>r.saved,open:r=>r.status==='open',bids:bid,gc:r=>r.status==='prime',contractors:r=>r.contacts.some(c=>c.contractor&&!c.historic),bluebook:r=>r.contacts.some(c=>c.bluebook&&!c.historic),bluepeople:r=>r.contacts.some(bookPerson),pastfirms:r=>r.contacts.some(c=>c.contractor&&c.historic),contact:r=>r.contact,direct:r=>p.trade?r.direct:r.trades.length,watch:followed,upcoming:r=>Date.parse(r.due)<=now+14*day}
 const order={fit:byFit,due:(a,b)=>(['quotes','tradesonly','weekquotes'].includes(f)?Date.parse(a.quotes[0].date)-Date.parse(b.quotes[0].date):byDue(a,b))||byFit(a,b),contact:(a,b)=>b.contact-a.contact||byFit(a,b),recent:(a,b)=>latest(b)-latest(a)||byFit(a,b)}
 const candidates=f==='weekquotes'?rows.map(r=>pricingWeek(r,now)):f==='tradesonly'?rows.map(tradePricing):rows
 return candidates.filter(r=>{
  if(activeMarket()&&marketOf(r)!==region)return false
  if(['tradesonly','weekquotes'].includes(f)&&p.trade&&!browseAll&&(!r.trades.includes(p.trade)||!r.clues?.some(c=>c.trade===p.trade&&!c.historic&&!/^Closed work package/i.test(c.term))))return false
  if(view==='all'&&r.terminal&&!['archive','award','pastfirms','bidders','sourcecheck','held'].includes(f))return false
  if(view==='saved'&&!r.saved&&!r.tracking)return false
  if(view==='saved'&&stages.includes(f)&&r.tracking?.stage!==f)return false
  if(view==='early'&&(!r.early||r.terminal))return false
  if(!browseAll&&!['saved','firms'].includes(view)){
   if(!r.match)return false
   if(view!=='early'&&(p.mode==='early'&&!r.early||p.mode==='bids'&&!bid(r)&&!(['sourcecheck','held'].includes(f)&&heldDate(r,now))))return false
  }
  if(view==='brief'&&(r.terminal||['Won','Lost'].includes(r.tracking?.stage)))return false
  if(!['changes','firms'].includes(view)&&tests[f]&&!tests[f](r))return false
  if(['decision','assigned'].includes(f))return (!town||cityMatch(r,town))&&!!matchingLead(r,f,town?'':term)
  if(town)return cityMatch(r,town)
  return !term||[r.name,r.city,r.address,r.type,r.ref,r.scope,r.publisher,...r.trades,...r.firms.flatMap(q=>[q.name,q.person,q.role,view==='firms'?staffNames(q.name):'']),...r.bids.map(b=>b.ref),...r.contacts.flatMap(q=>[q.name,q.person,q.role,q.email])].join(' ').toLowerCase().includes(term)
 }).sort(order[$('sort').value])
}
function recalc(){
 now=Date.now()
 const tracked=tracking()
 rows=data.rows.map(item=>{
  const stale=item.boards.some(m=>!m.stale&&m.checkedAt&&!current(m.checkedAt,now,1))
  const record=stale?{...item,boards:item.boards.map(m=>m.checkedAt&&!current(m.checkedAt,now,1)?{...m,stale:true}:m)}:item
  const r=rank(classify(record,now),p,now)
  r.saved=stored(r);r.tracking=tracked[r.id];r.follow=data.full&&!r.signal?data.due[r.id]||r.tracking?.follow:r.tracking?.follow??data.due[r.id]
  return r
 })
}
function prepPanel(filter){
 if(!data.full&&!data.trial||!['all','saved'].includes(view)||
   !['','tradesonly','weekquotes','agencytimes','walks','requests','todayquotes'].includes(filter))return ''
 const {entries,prices,busy}=prepSchedule(results,now,p.trade)
 if(!entries.length)return ''
 const dayTitle=ms=>fmt(new Date(ms).toISOString(),{weekday:'short',month:'short',day:'numeric'})
 const next=entries[0],label=next.price?'Quote':next.kind
 const summary=[prices+' trade cutoff'+(prices===1?'':'s'),(entries.length-prices)+' prep dates'].join(' · ')
 const collision=busy.length?'<p class="prep-warning">'+busy.slice(0,3).map(d=>'<b>'+d.prices+' quotes</b> on '+dayTitle(Date.parse(d.date+'T12:00:00-08:00'))).join(' &nbsp; · &nbsp; ')+'. Schedule estimating time ahead.</p>':''
 let last=''
 const list=entries.map(({r,e,date,ms,price,kind})=>{
  const title=last!==date?'<h4>'+dayTitle(ms)+'</h4>':''
  last=date
  return title+'<div class="prep-line">'+
   '<time datetime="'+esc(e.date)+'">'+fmt(e.date,{hour:'numeric',minute:'2-digit'})+'<small>'+esc(kind)+'</small></time>'+
   '<div><b>'+esc(displayEvent(e.label))+'</b>'+action('timing',r.name,r.id,'under')+'<span>'+esc(r.city)+(p.trade&&!price&&r.inferred?' · Possible match':'')+'</span></div>'+src(e.url,'Source')+'</div>'
 }).join('')
 return '<details id="prep"'+($('prep')?.open?' open':'')+'><summary><b>21-day bid planner</b><span>'+esc(summary)+'</span><span>'+esc(label)+' next · '+when(next.e.date)+'</span></summary>'+
  '<div class="prep-body">'+collision+'<p>Pacific time for these results. Includes questions, walks, meetings and trade pricing. Agency closings stay in the project files. Submitted and finished jobs are omitted.</p>'+
  action('prep-ics','Export these dates (.ics snapshot)','','bordered')+list+'</div></details>'
}
function quoteTools(filter){
 if(filter==='sourcecheck'&&view==='all'){
  const n=results.filter(r=>heldDate(r,now)).length
  if(n)return '<div class="quote-tools"><div><strong>'+n+(n===1?' date on hold':' dates on hold')+'</strong><small>Excluded from your calendar pending verification.</small></div>'+action('narrow','Review held dates','held','bordered')+'</div>'
 }
 if(filter==='held'&&view==='all'&&results.length)return '<div class="daily">'+action('narrow','All date and addenda checks','sourcecheck','under')+'</div>'
 if(!results.length||!['tradesonly','weekquotes','quotes','ask'].includes(filter))return ''
 const pending=filter==='ask',weekly=filter==='weekquotes',verified=filter==='tradesonly'||weekly
 const count=results.reduce((n,r)=>n+(pending?openFirms(r).length:r.quotes.length),0)
 const limited=results.reduce((n,r)=>n+r.requests.filter(f=>f.priceProposal||f.priorAttendance).length,0)
 const title=pending?count+(count===1?' contractor to ask':' contractors to ask'):
  count+(verified?(count===1?' trade cutoff':' trade cutoffs'):(count===1?' pricing deadline':' pricing deadlines'))+' across '+results.length+(results.length===1?' bid file':' bid files')
 const note=limited&&!pending?'<small>'+(count-limited)+((count-limited)===1?' trade quote':' trade quotes')+' · '+limited+(limited===1?' proposal requires':' proposals require')+' prior attendance</small>':''
 return '<div class="quote-tools"><div><strong>'+title+'</strong>'+note+'</div><div class="btns">'+
  (verified?action('quote-window',weekly?'All trade deadlines':'Next 7 days',weekly?'tradesonly':'weekquotes','under'):'')+
  (pending?'':action('narrow',verified?'All pricing':'Verified trades only',verified?'quotes':'tradesonly','under'))+
  (pending?'':action('quote-ics','Quote dates (.ics snapshot)','','bordered'))+
  action('quote-csv',pending?'Contact list (.csv)':'Quote list (.csv)',pending?'ask':'quotes','bordered')+'</div></div>'
}
function openFirms(r){
 if($('filter').value!=='ask')return []
 const firm=packageCheck(r,now)
 return firm?[firm]:[...new Set(r.requests.filter(f=>needsTime(r,f)).map(f=>f.name))]
}
function leadCard(r){
 const ask=openFirms(r)
 const e=r.quotes[0]||r.events[0],item=r.tracking
 const scope=p.trade&&r.direct?'Published scope':p.trade&&r.inferred?'Possible match':r.package?'Finishes':r.trades[0]||(r.suggested[0]?'Possible '+r.suggested[0]:'')
 const label=heldDate(r,now)?'Date on hold':ask.length?'Confirm quote time':r.requests.some(f=>f.priceProposal||f.priorAttendance)?'Attendance required':r.requests.some(f=>f.tradeReview)?'Check eligibility':r.quotes.length?'Trade deadline':r.boards.some(b=>b.ownerBid)&&r.status==='open'?'Agency bid':r.stage==='County RFQ'?'County RFQ':r.stage==='Sub-bids only'?'Sub-bids only':r.status==='open'?'Prime bid':names[r.status]
 const date=!r.dateWarning&&!r.warning&&r.boards.find(m=>m.listedDate&&!m.deadline&&!m.stale)?.listedDate
 const person=selectedContact(r)||($('filter').value==='routes'&&r.contacts.find(c=>referralDraft(r,c)))||bestContact(r)
 const reason=$('filter').value==='sourcecheck'?reviewReason(r,now):ask.length?ask.join(' · '):r.dateWarning||(person?.person||person?.programReferral?(person.person||person.name)+' · '+contactType(person):person?.name)||(r.quotes.length?'':r.requests[0]?.name||r.publisher)
 const permit=r.boards.find(m=>!m.stale&&m.permit)
 const permitFirm=permit?.team?.find(t=>t.role==='Contractor on permit')?.name
 const estimate=r.boards.find(m=>!m.stale&&m.estimate)?.estimate
 const amount=r.bids.find(b=>Number.isFinite(b.amount)&&b.amountLabel)
 const value=permit?.valuation?'Permit valuation '+currency(permit.valuation):estimate?'Project estimate '+estimate:amount?amount.amountLabel+' '+currency(amount.amount):''
 const walk=r.events.find(e=>e.label==='Site visit · mandatory')
 const details=item?[item.stage,range(item)]:[scope,value,walk?'Mandatory walk '+short(walk.date):'']
 const area=(!r.signal||['north','peninsula','south','delta'].includes(marketOf(r)))&&r.city?'<a class="town-link" href="'+esc(mapPath(r.city))+'" aria-label="Show '+esc(r.city)+' on map">'+esc(r.city)+'</a>':'<span>'+esc(r.city)+'</span>'
 return '<article class="lead"><div class="subject"><div class="metaLine"><span class="stage">'+esc(label)+'</span>'+area+(details.some(Boolean)?'<span>'+tags(details)+'</span>':'')+'</div><h2>'+action('detail',r.name,r.id)+'</h2>'+
 '<div class="who">'+(r.contact?action('contact','Contacts',r.id,'under'):'')+
 '<span>'+tags(permit?[permitFirm?'Contractor on permit · '+permitFirm:reason,permit.permitDay]:[reason])+'</span></div></div>'+
 '<div class="timing">'+(ask.length?'<small>'+(r.package?'Times conflict':r.requests.some(f=>f.checkYear)?'Years conflict':'Trade time missing')+'</small>'+action('requests','Ask '+ask.length+(ask.length===1?' contractor':' contractors'),r.id,'when'):r.quotes.length?r.quotes.map(q=>'<small>'+esc(q.label)+'</small>'+action('requests',when(q.date),r.id,'when')).join(''):e?'<small>'+esc(displayEvent(e.label))+'</small>'+action('timing',when(e.date),r.id,'when'):date?'<small>'+(r.boards.some(b=>b.agencyDay&&!b.stale)?'Agency date only':'Time unconfirmed')+'</small>'+action('timing',date,r.id,'when'):'<small>'+esc(r.status==='stale'?'Check with issuer':permit?'Permit only · no bid listed':'No confirmed deadline')+'</small>')+
 (r.follow?'<small>Follow up '+esc(r.follow)+'</small>':'')+'</div>'+
 action('save',r.saved?'Saved ✓':'Save',r.id,'save','aria-pressed="'+r.saved+'" aria-label="'+(r.saved?'Remove from saved':'Save')+' · '+esc(r.name)+'"')+'</article>'
}
let calendarMonth='',chosenDay=''
function calendar(){
 const entries=agenda(results,now)
 if(view==='saved'){
  for(const q of matchedInvites().filter(upcoming))entries.push({day:q.date,time:q.deadline,label:'Private · '+q.company,r:{name:q.project,id:q.id,privateInvite:true}})
  entries.sort((a,b)=>a.day.localeCompare(b.day)||(Date.parse(a.time)||0)-(Date.parse(b.time)||0))
 }
 const currentDay=datePT(now)
 if(!calendarMonth&&view==='saved'&&!entries.some(e=>e.day.startsWith(currentDay.slice(0,7))))calendarMonth=entries.find(e=>e.day>currentDay)?.day.slice(0,7)||''
 const month=calendarMonth||currentDay.slice(0,7)
 const first=new Date(month+'-01T12:00Z')
 const count=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate()
 const byDay=new Map()
 for(const e of entries){
  if(!byDay.has(e.day))byDay.set(e.day,[])
  byDay.get(e.day).push(e)
 }
 const cells=Array.from({length:count},(_,i)=>{
  const k=month+'-'+String(i+1).padStart(2,'0'),n=byDay.get(k)?.length||0
  return action('pick-day',String(i+1),k,(n?'busy ':'')+(k===currentDay?'today':''),'aria-label="'+k+' · '+n+' events" aria-pressed="'+(chosenDay===k)+'" '+(!n?'disabled':''))
 }).join('')
 const filtered=entries.filter(e=>chosenDay?e.day===chosenDay:e.day.startsWith(month))
 const label=first.toLocaleString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})
 const list=filtered.map(e=>'<div class="appointment"><small>'+esc(e.time?when(e.time):short(e.day+'T12:00Z'))+'</small><div>'+esc(displayEvent(e.label))+'<br>'+action(e.r.privateInvite?'edit-invite':'detail',e.r.name,e.r.id,'under')+'</div></div>').join('')
 return '<section class="calendar"><div class="month"><div class="pair">'+action('month','‹','-1','','aria-label="Previous month"')+'<strong>'+esc(label)+'</strong>'+action('month','›','1','','aria-label="Next month"')+'</div><div class="dates">'+[...'SMTWTFS'].map(t=>'<small>'+t+'</small>').join('')+'<span></span>'.repeat(first.getUTCDay())+cells+'</div></div><div class="diary"><div class="pair"><strong>'+filtered.length+' scheduled · PT</strong>'+action('month',chosenDay?'Show month':'Today',chosenDay?'all':'0','under')+'</div>'+(list||'<p>No confirmed dates in this selection.</p>')+'</div></section>'
}
let selectedMonth=''
function monthlyLine(){
 const items=tracking(),thisMonth=datePT(now).slice(0,7)
 const months=new Set([thisMonth])
 for(const item of Object.values(items))for(const d of [item.started,item.submitted,item.awarded,...(item.cutoffs||[]).map(t=>datePT(Date.parse(t)))])if(d)months.add(d.slice(0,7))
 if(!months.has(selectedMonth))selectedMonth=thisMonth
 const stats=monthlyTotals(items,selectedMonth)
 const money=(lo,hi)=>currency(lo)+(lo===hi?'':' – '+currency(hi))
 const metrics=[['Started tracking',stats.tracked],['Quotes submitted',stats.submitted],['Quote cutoffs',stats.deadlines],['Won',stats.won]]
 return '<section class="month-review"><div class="pair"><h2>Monthly activity</h2><select aria-label="Reporting month" id="report-month">'+options([...months].sort().reverse().map(m=>[m,fmt(m+'-15T12:00Z',{month:'long',year:'numeric'})]),selectedMonth)+'</select></div>'+
 '<div class="metrics">'+metrics.map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('')+'</div>'+
 '<p>Won this month · <b>'+(stats.priced?currency(stats.value):'No amount recorded')+'</b></p>'+
 '<p>Current open pipeline · <b>'+(stats.active?money(stats.low,stats.high):'No estimates yet')+'</b></p>'+
 '<small>Counts use dated updates on tracked opportunities. Cutoffs reflect your last tracking update. The open pipeline sums your current estimates across all months.</small></section>'
}
$('briefing').addEventListener('change',e=>{if(e.target.id==='report-month'){selectedMonth=e.target.value;render();$('report-month').focus({preventScroll:true})}})
function performanceLine(){
 const s=performanceTotals(tracking())
 return '<div class="metrics">'+[['Submitted',s.pending],['Won',s.won],['Win rate',s.rate===null?'—':s.rate+'%'],['Won value',s.priced?currency(s.value):'—']].map(([label,n])=>'<div><small>'+label+'</small><strong>'+esc(n)+'</strong></div>').join('')+'</div><small>Win rate uses decided bids. Won value includes only the contract amounts you entered.</small>'
}
function quickFacts(r,contacts,trade,restricted){
 const c=selectedContact(r)||bestContact(r)||contacts.find(c=>c.projectNamed&&(c.phone||c.email)&&r.requests.some(f=>f.quoteDeadline&&[c.name,c.firm,c.name?.split(' · ').pop()].includes(f.name)))||contacts.find(c=>c.projectNamed&&(c.phone||c.email))||contacts.find(keyPerson)||contacts.find(c=>c.email||c.phone)
 const target=r.boards.flatMap(m=>m.stale?[]:m.documents||[]).find(d=>/plans|manual|specification|instructions|rfq/i.test(d.label))||r.bids.flatMap(b=>b.documents||[])[0]
 const quote=r.quotes[0]
 const dayOnly=r.boards.find(m=>!m.stale&&m.stage==='Sub-bids only'&&m.listedDate&&!m.deadline)
 const county=r.events.find(e=>!e.quote&&e.label==='Agency RFQ due'&&r.boards.some(m=>!m.stale&&m.agencySource===e.url&&m.deadline===e.date))
 const date=county?when(county.date):quote?when(quote.date)+' · '+quote.label:r.dateWarning?'Confirm timing':r.terminal?'No active quote':dayOnly?.agencyDay?'Ask for a quote cutoff':dayOnly?dayOnly.listedDate+' · Confirm time':r.requests.length?'Ask for cutoff':'No cutoff published'
 const route=r.contacts.find(c=>!c.historic&&c.portalOnly)
 const ref=route?.portal||target?.url||r.requests[0]?.source||r.bids[0]?.source||r.source
 const priority=route?contactType(route):restricted?'Use official channel':quote&&r.requests.find(f=>f.quoteDeadline)?.name?r.requests.find(f=>f.quoteDeadline).name:c?c.person||c.name||c.role:r.office?'Department referral':'No named contact'
 const missing=openFirms(r)
 const scoped=(r.scope||r.name).split(/(?<=\.)\s/)[0]
 return '<div class="facts"><p>'+esc(scoped.length>220?scoped.slice(0,217).replace(/\s+\S*$/,'')+'…':scoped)+'</p>'+
 '<div><span>Trade</span>'+action('jump',trade,'scope','under')+'</div><div><span>'+(county?'Agency RFQ due':'Quote due')+'</span>'+action('jump',missing.length?'Confirm with '+missing.length+(missing.length===1?' contractor':' contractors'):date,missing.length?'requests':'timing','under')+'</div>'+
 '<div><span>Contact</span>'+action('jump',missing.length?missing[0]:priority,route?'contact':restricted?'timing':quote&&!r.package||missing.length?'requests':'contact','under')+'</div>'+
 '<div><span>Documents</span>'+(missing.length?src(r.requests.find(f=>needsTime(r,f))?.source||r.source,'Quote instructions'):src(ref,route?'Issuer instructions':target?target.label||target.title||'Open plans':r.requests.length?'Contractor invitation':'Check original notice'))+'</div></div>'
}
function startWork(filter){
 const box=$('start-work')
 const term=$('query').value.trim()
 box.hidden=!['brief','all','firms'].includes(view)||!!filter&&!term
 if(box.hidden){box.replaceChildren();return}
 const company=/\b(manson|kelly blythe)\b/i.test(term)
 const lookup=company?'Manson Construction':term
 const bidSearch=[p.trade,p.city].filter(Boolean).join(' ')
 const network='<div class="start-network"><a href="'+esc(directoryLookup(lookup))+'" class="start-title">'+
  (term?(company?'Manson Construction →':'Search Contractor Network →'):'Contractor Network →')+'</a>'+
  (term?'<span>'+(company?'Company-confirmed estimating contact and vendor portal.':'Find company contacts and registration links.')+'</span>':
   '<div><a href="/directory?q=Manson%20Construction">Manson Construction</a><a href="/directory?view=opportunities'+(bidSearch?'&amp;q='+encodeURIComponent(bidSearch):'')+'">Current bids →</a></div>')+'</div>'
 box.classList.toggle('single-link',!!term||view==='firms')
 if(term||view==='firms'){box.innerHTML=network;return}
 const next=firstRequest(results,data.quoteBriefs||[],{...p,market:activeMarket()},now)
 let first=''
 if(next){
  const source=src(next.url,'Bid instructions')
  first='<div class="next-quote"><span>'+esc(next.kind)+' '+esc(next.buyer)+' · <time datetime="'+esc(next.date)+'">'+esc(when(next.date))+'</time></span>'+
   '<h2>'+esc(next.title)+'</h2>'+(next.tip?'<p class="scope-tip">'+esc(next.tip)+'</p>':'')+'<div>'+esc(next.area)+' '+source+
   (next.id!==undefined?action('detail',next.saved?'Saved project →':'Project file →',next.id,'under'):'')+'</div></div>'
 }else{
  const firstRow=results.find(r=>!r.terminal&&!r.warning&&!r.dateWarning)
  first='<div class="next-quote">'+(firstRow?'<span>'+(firstRow.quotes.length?'Review the listed time and eligibility':'Check scope and availability')+'</span><h2>'+esc(firstRow.name)+'</h2><div>'+esc(firstRow.city)+action('detail','Project file →',firstRow.id,'under')+'</div>':
   '<h2>Find work for your trade</h2><div>Choose a trade and city, or <a href="/directory?view=opportunities">see all current bids →</a></div>')+'</div>'
 }
 box.innerHTML=first+network
}
function morning(){
 if(!results.length||$('query').value||$('filter').value)return ''
 const active=results.filter(r=>!r.terminal),recent=active.filter(r=>r.changes.some(h=>current(h.at,now,1)))
 const dates=active.filter(r=>r.events.some(e=>Date.parse(e.date)<=now+7*day))
 const people=active.filter(r=>r.contacts.some(keyPerson))
 const watched=rows.filter(r=>(r.saved||r.tracking||followed(r))&&latest(r)>Math.max(now-7*day,p.reviewedAt))
 const due=rows.filter(r=>r.follow&&r.follow<=datePT(now+6*day)).sort((a,b)=>a.follow.localeCompare(b.follow))
 const walks=active.filter(r=>r.events.some(e=>/visit|meeting/i.test(e.label)&&Date.parse(e.date)<=now+7*day))
 const item=(list,label,k)=>action('narrow',list.length+' '+label,k,'under')
 const quoteToday=active.flatMap(r=>r.quotes).filter(q=>datePT(Date.parse(q.date))===datePT(now))
 const fresh=active.filter(r=>r.changes.some(h=>h.type==='new'&&current(h.at,now,1)))
 const leads=active.filter(r=>!r.bids.some(b=>b.restrictedContact)&&r.contacts.some(leader))
 const quick=(label,n,k)=>'<button type="button" data-do="narrow" data-id="'+k+'"><span>'+esc(label)+'</span><strong>'+n+'</strong></button>'
 const breakdown=$('regions').hidden?'':$('market-note').dataset.breakdown
 return (breakdown?'<p class="muted">'+esc(marketName(activeMarket())+' · '+breakdown)+'</p>':'')+
 '<section class="today-counts" aria-label="Your morning brief">'+quick('New in 24h',fresh.length,'newwork')+quick('Quotes today',quoteToday.length,'todayquotes')+quick('Lead contacts',leads.length,'decision')+quick('Changes in 24h',recent.length,'fresh')+'</section>'+
 '<div class="daily">'+(active.some(r=>r.quotes.length)?action('narrow',active.reduce((n,r)=>n+r.quotes.length,0)+' pricing deadlines','quotes','under'):'')+item(dates,dates.length===1?'date in 7 days':'dates in 7 days','week')+item(people,'with project contacts','leads')+
 (walks.length?item(walks,walks.length===1?'meeting or visit':'meetings or visits','walks'):'')+(watched.length?action('watchUpdates',watched.length+' watched changes','','under'):'')+
 (due.length?action('detail','Follow up · '+due[0].name,due[0].id,'under'):'')+'</div>'
}
const bidderRoles=['Bidder','Ranked proposer','Awarded contractor']
const partnerRoles=['Soliciting quotes','Pre-bid attendee','Prequalified contractor','Plan holder','Prequalified firm','Prequalification attendee','Prime schedule','General contractor']
function companies(){
 const map=new Map(),f=$('filter').value,term=$('query').value.trim().toLowerCase()
 for(const r of results)for(const firm of r.firms){
  if(f==='staff'&&!firmLeads(r,firm).length)continue
  if(f==='competitors'&&!bidderRoles.includes(firm.role)||f==='leads'&&!partnerRoles.includes(firm.role)||f==='watch'&&!p.following.includes(firm.name))continue
  if(term&&![firm.name,firm.person,firm.role,r.name,r.city,staffNames(firm.name),...firmLeads(r,firm).flatMap(c=>[c.person,c.role,c.email])].some(x=>(x||'').toLowerCase().includes(term)))continue
  if(!map.has(firm.name))map.set(firm.name,[])
  map.get(firm.name).push({r,firm})
 }
 firms=Array.from(map,([name,items])=>({name,items,count:new Set(items.map(i=>i.r.id)).size})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name))
 const roster=f=>{
  const names=new Map()
  for(const t of f.items)for(const c of firmLeads(t.r,t.firm)){
   if(!names.has(c.person)||contactType(c)==='Project lead')names.set(c.person,c)
  }
  const members=[...names.values()].sort((a,b)=>Number(b.projectNamed)-Number(a.projectNamed))
  if(term){
   const matches=c=>[c.person,c.role,c.email].some(v=>v?.toLowerCase().includes(term))
   members.sort((a,b)=>Number(matches(b))-Number(matches(a)))
  }
  if(!members.length)return ''
  return '<p class="company-roster">'+members.slice(0,2).map(c=>tags([c.person,c.role])).join('<br>')+
   (members.length>2?'<br>+'+(members.length-2)+' more':'')+'</p>'
 }
 return firms.map((f,i)=>'<article class="firm"><div class="pair"><h2>'+action('company',f.name,i)+'</h2>'+action('follow',p.following.includes(f.name)?'Following':'Follow',f.name,'bordered')+'</div>'+
 '<p>'+tags([f.count+' project'+(f.count===1?'':'s'),...new Set(f.items.map(x=>x.firm.role))])+'</p><p class="muted">'+esc([...new Set(f.items.map(x=>x.r.city))].join(', '))+'</p>'+roster(f)+action('company','View projects and sources →',i,'under')+'</article>')
}
function changeText(h){
 const updates=updateLines(h)
 if(updates.length)return updates.join(' · ')
 if(h.label)return h.label
 if(h.type==='removed')return 'Left the source board · check the issuer'
 if(h.type==='new')return 'New board listing'
 if(h.after?.disposition)return 'Issuer status · '+h.after.disposition
 if(h.fields?.includes('tradeRequests'))return 'Trade invitation changed · check current quote times'
 if(h.fields?.includes('addenda'))return h.after?.addenda?'Addenda · '+h.after.addenda:'Addenda changed · recheck notice'
 if(h.fields?.includes('listedDate'))return 'Listed date changed · '+(h.after?.listedDate||'Confirm date')
 if(h.fields?.includes('deadline'))return 'Deadline changed · '+(h.before.deadline?when(h.before.deadline):'Undated')+' → '+(h.after.deadline?when(h.after.deadline):'Recheck date')
 return 'Updated · '+(h.fields||[]).join(', ')
}
function changes(){
 const f=$('filter').value
 const items=results.flatMap(r=>r.changes.filter(h=>h.label||h.local).map(h=>({...h,r})))
 const idx=new Map(results.map(r=>[r.id,r]))
 for(const h of data.history){
  const r=idx.get(h.project)
  if(r||(!activeMarket()&&!get(h.project)&&(!p.city&&!p.trade&&!p.sector||browseAll)&&(!h.title||h.title.toLowerCase().includes($('query').value.toLowerCase()))))items.push({...h,r})
 }
 return items.filter(h=>f==='new'?Date.parse(h.at)>p.reviewedAt:f==='saved'?h.r&&(h.r.saved||h.r.tracking||followed(h.r)):f==='deadline'?h.fields?.some(x=>['deadline','listedDate','walkRegistration','walk','meeting','attendance','tradeRequests','questions','noticeDates'].includes(x)):f==='addenda'?h.fields?.includes('addenda'):f==='result'?!!(h.after?.disposition||['award','cancelled','results'].includes(h.r?.status)):true)
 .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).map(h=>'<div class="line"><small>'+when(h.at)+(h.stale?' · Recheck source':'')+'</small><strong>'+esc(changeText(h))+'</strong><p>'+
 (h.r?action('detail',h.r.name,h.r.id,'under'):esc(h.title))+'</p>'+src(h.documentUrl||h.url||h.r?.source)+'</div>')
}
function mapPath(city=p.city){
 const area=city?marketOf({city}):activeMarket()
 if(['north','peninsula','south','delta'].includes(area))return '/map?'+new URLSearchParams({market:area,trade:p.trade,city})
 return '/map?'+new URLSearchParams({trade:p.trade,exact:p.exact?'1':'0',city})
}
function previewNotices(f){
 return (!activeMarket()||region==='east')&&!data.trial&&!data.full&&!f&&p.trade&&!p.sector&&p.mode!=='early'&&['all','brief'].includes(view)&&!$('query').value.trim()?
  (data.publicNotices||[]).filter(n=>n.expires>Date.now()&&Object.hasOwn(n.scope,p.trade)&&(!p.city||p.city===n.city)):[]
}
function noPreviewMatches(f,removeFilter,notices=[]){
 const message=previewMessage(data,f,p.trade)
 const chosen=activeMarket()&&data.marketSummary?.regions?.[region]
 const total=p.trade?chosen?.byTrade?.[p.trade]?.count||0:chosen?.cutoffs
 const market=chosen||data.marketSummary?.total
 const week=p.trade?market?.byTrade?.[p.trade]?.week||0:market?.week||0
 const title=['permits','permitfirms','forecasts','regionalplans','agencytimes'].includes(f)?$('filter').selectedOptions[0].textContent+' · '+marketName(activeMarket()):f==='weekquotes'?marketName(activeMarket())+' · '+week+' trade deadline'+(week===1?'':'s')+' in 7 days':chosen&&f==='tradesonly'?marketName(region)+' · '+total+' regional deadline'+(total===1?'':'s'):message.title
 const body=chosen||f==='weekquotes'?(data.trial?'This selection is outside your trial files.':'This selection is outside the free examples.')+' Counts above cover the entire market. Each contractor or trade package can have its own cutoff.':message.body
 const account=esc(accountPath(p,!data.trial))
 const access=data.trial?'Account options':'Check trial eligibility'
 const all=data.trial?'See all trial projects':'See all free projects'
 const example=(!activeMarket()||region==='east')&&view==='all'&&f==='tradesonly'&&!$('query').value.trim()&&agencyBidExample(rows,p,now)
 const cards=notices.map(n=>'<article class="public-notice"><small>'+esc(n.city)+' · Public notice</small><h3>'+
  esc(n.title)+'</h3><p>'+esc(n.scope[p.trade])+'. '+esc(n.label)+' '+esc(when(n.date))+'.</p><p>'+esc(n.detail)+
  '</p><a href="'+esc(n.url)+'" target="_blank" rel="noopener noreferrer">Read Overaa’s notice ↗</a></article>').join('')
 // An aggregate is not a trial project. Keep the original trade/city on the
 // map and account routes until the visitor explicitly broadens the search.
 return '<div class="zero"><h2>'+esc(cards?p.trade+' in public notices':title)+'</h2>'+
  (cards?'<p>These notices are separate from the two free project files. Check current terms with the contractor.</p>'+cards:'<p>'+esc(body)+'</p>')+
  (example?'<p class="deadline-example"><strong>Agency bid due · '+esc(when(example.due))+'</strong><br>'+
   action('timing',example.name,example.id,'under')+'<br>Ask the contractor when trade quotes are due.<br><a href="/submit">Estimating this work? List your sub quote deadline for free →</a></p>':'')+
  removeFilter+(['north','peninsula','south','delta'].includes(activeMarket())?'<a class="solid" href="'+esc(mapPath())+'">Explore '+esc(marketName(region))+' map</a>':!activeMarket()||region==='east'?'<a class="solid" href="'+esc(mapPath())+'">View East Bay map</a>':action('browse','View free examples','','bordered'))+
  '<a href="'+account+'">'+access+'</a>'+
  (data.count&&(!activeMarket()||region==='east')?action('browse',all,'','under'):'')+'</div>'
}
function render(){
 const f=$('filter').value
 const here=new URL(location.href)
 drawMarket(f)
 if(activeMarket())here.searchParams.set('market',region)
 else here.searchParams.delete('market')
 if(f)here.searchParams.set('filter',f);else here.searchParams.delete('filter')
 syncScope(here.searchParams,p)
 $('account-link').href=accountPath(p)
 for(const a of document.querySelectorAll('.simple-nav a[href^="/find-work?"]')){
  const params=new URL(a.getAttribute('href'),location.href).searchParams
  syncScope(params,p)
  if(activeMarket())params.set('market',region)
  else params.delete('market')
  a.setAttribute('href','/find-work?'+params)
 }
 if(here.href!==location.href){history.replaceState(null,'',here);document.dispatchEvent(new Event('work-view'))}
 results=activeRows(filterRows())
 if(view==='brief'&&!f&&!$('query').value&&$('sort').value==='fit'){
  const first=todayList(results,now)
  results=[...first,...results.filter(r=>!first.includes(r))]
 }
 const heading={brief:'Today',all:'Find Work',saved:'My Bids',early:'Early leads',firms:'Company history',changes:'Recent changes',reports:'Bid calendar'}
 document.querySelector('h1').textContent=heading[view]
 document.title=heading[view]+' · Terrivant'
 $('quick-trade').hidden=view==='saved'||view==='firms'
 document.querySelector('.workbar').classList.toggle('no-trade',$('quick-trade').hidden)
 $('quick-trade').value=p.trade
 $('quick-city').hidden=$('quick-trade').hidden
 $('quick-city').value=p.city
 $('published').hidden=!p.trade||$('quick-trade').hidden
 $('published').setAttribute('aria-pressed',String(p.exact))
 $('published').textContent=p.exact?'✓ Sourced only':'Sourced only'
 const scoped=rows.filter(r=>(!activeMarket()||marketOf(r)===region)&&(!r.signal||p.trade&&(r.direct||r.inferred))&&cityMatch(r,p.city)&&(!p.sector||r.type===p.sector))
 const direct=scoped.filter(r=>r.direct).length, possible=scoped.filter(r=>r.inferred).length
 $('scope-line').hidden=!p.trade||['firms','saved'].includes(view)
 const regional=!activeMarket()&&!p.city&&data.regional?.[p.trade]
 const coverage=regional||{published:direct,possible}
 $('trade-coverage').innerHTML=(regional?'All markets · ':!data.full?(data.trial?'Trial files · ':'Free files · '):'')+'<strong>'+Number(coverage.published)+'</strong> sourced · <strong>'+Number(coverage.possible)+'</strong> possible'
 if(p.trade&&regional)$('trade-coverage').insertAdjacentHTML('beforeend','<small>Includes projects and public notices. Scope alone does not confirm an open bid.</small>')
 // A public demo sits outside the two preview files. For regional
 // pricing, show the market total even when neither free file is local.
 if(!data.full&&p.trade&&activeMarket()&&!p.city&&!p.sector&&['tradesonly','weekquotes'].includes(f)&&data.marketSummary?.regions?.[region]){
  const trade=data.marketSummary.regions[region].byTrade?.[p.trade]
  const count=(f==='weekquotes'?trade?.week:trade?.count)||0
  $('trade-coverage').textContent=marketName(region)+' · '+count+' deadline'+(count===1?'':'s')+' with published scope'+(f==='weekquotes'?' in 7 days':'')
 }
 $('trade-directory').href='/directory'+(p.trade?'?trade='+encodeURIComponent(p.trade):'')
 $('trade-directory').textContent='Find contractors →'
 document.querySelector('.nav-map').href=mapPath()
 startWork(f)
 $('profile').textContent=p.configured?'Preferences':'My trade'
 $('summary').textContent=[data.full?'':(data.trial?'7-day trial · ':'Free preview · ')+data.count+' of '+data.total+' projects',p.city,p.sector,p.mode==='bids'?'Bids':p.mode==='early'?'Early stages':'',p.exact&&p.trade?'Sourced matches only':''].filter(Boolean).join(' · ')
 $('filters').querySelector('span').textContent='Filters'+(f||$('sort').value!=='fit'?' •':'')
 $('map-link').href=mapPath()
 const bar=$('filters')
 if(f&&bar.getAttribute('data-filter')!==f){$('tuning').hidden=false;bar.setAttribute('aria-expanded','true')}
 bar.setAttribute('data-filter',f)
 const intro={
  brief:view==='brief'?morning():'',
  all:({permits:'Recent commercial and multifamily filings grouped by site. The stated value covers the permit. Confirm remaining packages with the project team.',permitfirms:'The agency lists a contractor on the permit. Check whether purchasing is still open for your scope.',forecasts:'Upcoming contractor packages. These stay off the calendar until a quote date and time are published.',regionalplans:'Design and capital project leads. Check the current phase with the issuer.',agencytimes:'Owner bid dates. The contractor sets any earlier trade pricing deadline.',northagency:'These are agency bid openings in the North Bay and nearby Lake County. Get a separate trade cutoff from the bidding contractor.',northplans:'Planning, permitting and capital project records. Check the project phase and the next procurement step before pricing.',held:'These dates are excluded from your calendar. Open a file to see the reason, then check the issuer’s current notice and addenda before committing to a bid.',sourcecheck:'These bid files have a date conflict, an incomplete check or no confirmed public addenda register. Open the original notice and compare the latest documents before pricing.',weekquotes:'Verified trade quotes due within the next seven days, in Pacific time. Check each invitation for addenda and eligibility before submitting.',tradesonly:'Verified trade cutoffs in Pacific time. Check the scope, addenda and eligibility for each contractor. Attendance-only proposals are listed under All pricing.',filings:'These names appear in earlier applications or project plans. Confirm who still works on the project before sending pricing.',routes:'Use these published offices and report contacts to find the current project team. Open Contacts to prepare a question. A referral does not establish purchasing authority.',ask:'These requests have missing or conflicting times. Open a project to copy a question or prepare an email. Nothing is sent automatically.',decision:'Named estimators, procurement and project leads with published business contacts. Company leads can route questions. Only a project lead has evidence linking the person to this work.',assigned:'Named contacts with a project role and a published phone or email. Check the notice for outreach restrictions.',pastfirms:'Earlier bid rounds, attendance and closed packages. Expand Historical contacts in the project record to see the original evidence.',contractors:'Contractors with project evidence and a published business contact. Check each role and scope before calling.',bluepeople:'Named people at firms matched to The Blue Book. Check each source for the person’s role. Company staff can help route an inquiry even when the project record names only the firm.',bluebook:'Each match links The Blue Book to a firm with a documented project role. Office contacts can help identify the person handling a package.',packages:'Documented subcontractor packages, including scheduled invitations. Exact scopes and cutoff times must be confirmed in the plans and latest addenda.',quotes:'Each contractor sets its own cutoff. Check the invitation for eligibility and addenda. All times are Pacific.',requests:'Contractors requesting prices from trades. Where no trade deadline is listed, ask the estimator before pricing.',bidders:'Documented bids include closed and historical packages. A past bid does not establish current interest.',leads:'Project representatives, applicants, developers and estimating contacts with a published email or phone. Check their role before contacting them.'})[f]||'',
  early:'Projects at proposal, review or planning stage with no listed solicitation beyond a forecast. Contact the project team to ask about preconstruction.',
  changes:'Track project updates and bid changes from the past 30 days. An item leaving a board does not establish a cancellation.',
  firms:f==='staff'?'Named leads at companies linked to these projects. Check the contact source for each role. Company referrals can direct you to the project team.':'Track competitors, developers, plan holders and award history. A plan holder has requested documents. That alone does not establish a submitted bid.',
  saved:'',
  reports:''
 }[view]
 const summary=stages.map(stage=>[stage,rows.filter(r=>r.tracking?.stage===stage).length]).filter(x=>x[1])
 const keepMore=$('briefing').querySelector('.morning-more')?.open
 $('briefing').innerHTML=(view==='brief'&&intro?'<details class="morning-more" '+(keepMore?'open':'')+'><summary>Activity, contacts &amp; upcoming dates</summary>'+intro+'</details>':intro?'<p class="muted">'+intro+'</p>':'')+
  (view==='saved'?monthlyLine()+privatePanel()+(summary.length?performanceLine():'')+(results.length||matchedInvites().some(upcoming)?calendar():''):'')+
  prepPanel(f)+
  quoteTools(f)+
  (view==='reports'?calendar():'')+
  (view==='all'&&!f&&!$('query').value?'<div class="daily">'+action('narrow','Verified trade quotes','tradesonly','under')+action('narrow','Quote requests','requests','under')+action('narrow','Estimators & project leads','decision','under')+'</div><details class="morning-more"><summary>More ways to find work</summary><div class="daily">'+action('narrow','Check dates & addenda','sourcecheck','under')+action('narrow','Confirm quote times','ask','under')+action('narrow','Team referrals','routes','under')+action('narrow','Commercial & multifamily','private','under')+action('tab','Early leads','early','under')+'</div></details>':'')+
  (view==='saved'&&summary.length?'<div class="daily">'+summary.map(([k,n])=>action('stage',k+' · '+n,k,'under','aria-pressed="'+(f===k)+'"')).join('')+'</div>':'')+
  (view==='changes'?'<div class="btns"><a class="under" href="/find-work?view=changes&amp;filter=addenda">Addenda</a><a class="under" href="/find-work?view=changes&amp;filter=deadline">Date changes</a><a class="under" href="/find-work?view=all&amp;filter=sourcecheck">Needs verification</a>'+action('review','Mark all reviewed','','bordered')+(p.reviewedAt?'<small>Last review · '+when(new Date(p.reviewedAt).toISOString())+'</small>':'')+'</div>':'')+
  (view==='reports'?'<div class="btns">'+action('export','Print / PDF','print','solid')+action('export','Download CSV','csv')+action('export','Calendar (.ics snapshot)','ics')+action('onlySaved','Saved only')+'</div>':'')
 const lines=view==='firms'?companies():view==='changes'?changes():null
 const n=lines?lines.length:results.length
 const onlyPrivate=view==='saved'&&!n&&!!document.querySelector('.invrow')
 const eligible=!data.full&&view==='all'&&!n&&(f==='tradesonly'||f==='weekquotes'||!f&&(p.trade||activeMarket()==='north'))&&!p.sector&&p.mode!=='early'&&!$('query').value.trim()
 const briefs=(data.quoteBriefs||[]).filter(b=>(!activeMarket()||region===(b.market||'east'))&&(f!=='weekquotes'||Date.parse(b.quote)<=now+7*day))
 showBrief(briefs,{hidden:!eligible,trade:p.trade,city:p.city,onExpire:render})
 const showingBrief=!$('quote-preview').hidden
 $('meta').hidden=onlyPrivate||showingBrief
 $('results').hidden=onlyPrivate
 const limit=view==='brief'&&!$('query').value&&!f?Math.min(n,3):n
 // Keep other matching public notices, without repeating the same invitation.
 const notices=n?[]:previewNotices(f).filter(notice=>!showingBrief||
  !data.quoteBriefs?.some(b=>b.expires>Date.now()&&b.links.some(([,url])=>url===notice.url)))
 $('meta').innerHTML='<strong>'+(limit<n?'Top '+limit+' of ':'')+n+' '+(view==='firms'?(n===1?'company':'companies'):view==='changes'?(n===1?'update':'updates'):(n===1?'match':'matches'))+'</strong>'+
 '<span class="muted">'+(view==='firms'?'All locations · published roles':view==='saved'?'Across your shortlist':browseAll?'All trades · '+esc(marketName(activeMarket())):criteria())+'</span>'
 const empty=view==='saved'&&!rows.some(r=>r.saved||r.tracking)?'Save an opportunity to put it on your shortlist.':view==='changes'?'No updates match this view.':view==='firms'&&f==='watch'?'Follow a company to track its projects here.':'Try another city or trade, or clear your filters.'
 if(notices.length)$('meta').querySelector('strong').textContent=notices.length+' public notice'+(notices.length===1?'':'s')
 const gated=!data.full&&['all','early','reports','brief'].includes(view)
 const removeFilter=!n&&view==='all'&&f&&filterRows('').length?action('remove-filter','Show matching work','','bordered'):''
 $('results').innerHTML=n?(lines?lines.slice(0,cap):results.slice(0,Math.min(limit,cap)).map(leadCard)).join(''):
  f==='held'&&view==='all'?'<div class="zero"><h2>No dates on hold in this selection</h2><p>Only upcoming dates in the files you can access are included. Check the latest documents before bidding.</p>'+action('narrow','Check dates & addenda','sourcecheck','bordered')+'</div>':
  f==='sourcecheck'&&view==='all'?'<div class="zero"><h2>No pending source checks here</h2><p>Only current bid files in your selection are included. Confirm the latest documents before submitting.</p>'+action('remove-filter','See all matching files','','bordered')+'</div>':
  showingBrief&&!notices.length?'<div class="daily btns">'+removeFilter+
   (data.trial?'':'<a class="solid" href="'+esc(accountPath(p,true))+'">Check '+(p.trade?esc(p.trade)+' ':'')+'trial eligibility →</a>')+
   action('browse',data.trial?'View trial projects':p.trade||p.city?'Clear filters and show free files':'View free projects','','under')+'</div>':
  gated?noPreviewMatches(f,removeFilter,notices):'<div class="zero"><h2>No matches here</h2><p>'+empty+'</p>'+removeFilter+action('browse',data.full?'Browse all opportunities':data.trial?'View trial projects':'View free projects','','bordered')+action('config','Edit preferences','','under')+'</div>'
 $('end').innerHTML=(limit<n?action('tab','See all opportunities →','all','bordered'):n>cap?action('more','Show '+Math.min(24,n-cap)+' more','','bordered'):'')+
  (data.full?'<p class="note">'+data.count+' active projects · '+(data.rows.length-data.count)+' additional board listings. Unlinked notices may refer to the same work. Confirm eligibility and addenda with the issuer.</p>':
   '<p class="note">'+data.count+(data.trial?' trial':' free')+' project '+(data.count===1?'file':'files')+' · '+(data.total-data.count)+' more in the full catalog. <a href="'+esc(accountPath(p,!data.trial))+'">Access and account options →</a></p>')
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
function referralTools(c,r){
 if(!r)return ''
 const draft=referralDraft(r,c)
 if(!draft)return ''
 return '<details class="ask-time team-referral"><summary>Ask for the project team</summary><p>'+esc(draft.subject)+'</p>'+
  '<textarea aria-label="Project contact question" rows="6" readonly>'+esc(draft.body)+'</textarea>'+
  '<div class="btns">'+action('copy-inquiry','Copy question','','bordered')+
  (draft.mailto?'<a href="'+esc(draft.mailto)+'">Open email draft</a>':'')+'</div>'+
  '<small>'+(draft.mailto?'Review before sending from your mail app.':'Use this question when calling the listed office.')+'</small></details>'
}
function person(c,project){
 if(c.portalOnly)return '<div class="line"><b>'+esc(c.name||c.role)+'</b><p>'+tags([c.role,contactType(c)])+'</p><p>'+esc(c.note)+'</p>'+src(c.portal,c.noticeOnly?'District notices and addenda':'Issuer procurement page')+contactLinks(c)+'</div>'
 const shared=c.sharedRoute||(c.contractor||c.office)&&/^(bids?|bidding|inbox|estimating|estimates|info|newbusiness|office|contact|support|bidroom|sales|general|marketing)@/i.test(c.email||'')
 const phone=(c.phone||'').replace(/(?:ext\.?|x)\s*(\d+)/i,',$1').replace(/[^0-9+,]/g,'')
 return '<div class="line"><b>'+esc(c.name||c.role||'Published contact')+'</b><p>'+tags([c.role,contactType(c)||'',c.historic?'Historical record':'',(c.fieldReview||c.contractor)&&(c.checkedRoute||c.listed)?'Reviewed '+(c.checkedRoute||c.listed):c.listed?'Source date '+dayOf(c.listed):c.asOf?'Checked '+dayOf(c.asOf):''])+'</p>'+
 (c.email&&/^[^\s<>@?]+@[^\s<>@?]+$/.test(c.email)?'<a href="mailto:'+esc(c.email)+'">'+(shared?'Shared inbox · ':'')+esc(c.email)+'</a>':'')+
 (phone?'<a href="tel:'+phone+'">'+(c.sharedRoute?'Office line · ':c.office?'Business phone · ':'')+esc(c.phone)+'</a>':'')+(c.note?'<p>'+esc(c.note)+'</p>':'')+
 contactLinks(c)+referralTools(c,project)+'</div>'
}
function firmEntry(f){
 return '<div class="line"><div class="pair"><b>'+esc(f.name)+'</b>'+action('follow',p.following.includes(f.name)?'Following ✓':'Follow',f.name,'under')+'</div>'+
 '<p>'+tags([f.role,f.person,Number.isFinite(f.amount)?(f.amountLabel||'Recorded amount')+' '+currency(f.amount):'',f.historic?'Historical':'',dayOf(f.asOf)])+'</p>'+(f.note?'<p>'+esc(f.note)+'</p>':'')+
 src(f.source,'View evidence')+src(f.bluebook,'The Blue Book')+src(f.qualificationSource,'Prequalification')+src(f.additionalSource,'Additional evidence')+'<a href="/directory?q='+encodeURIComponent(f.name)+'">Search directory →</a></div>'
}
function showCompany(i){
 const f=firms[i]
 if(!f)return
 const contacts=new Map()
 for(const {r,firm} of f.items){
  for(const c of r.contacts){
   if(r.bids.some(b=>b.restrictedContact)||c.historic||!(c.email||c.phone)||![c.firm,c.name,c.name?.split(' · ').pop()].includes(f.name))continue
   const key=[c.person,c.email,c.phone].join('|')
   if(!contacts.has(key)||contactType(c)==='Project lead')contacts.set(key,c)
  }
 }
 const roster=f.items.some(({r,firm})=>!firm.historic&&!r.bids.some(b=>b.restrictedContact))&&data.companyContacts?.[f.name]
 if(Array.isArray(roster))for(const c of roster){
  if(![...contacts.values()].some(p=>p.person===c.person))contacts.set(c.person,c)
 }
 const term=$('query').value.toLowerCase().trim()
 const priority=c=>(leader(c)?1:0)+(term&&[c.person,c.role,c.email].some(x=>x?.toLowerCase().includes(term))?2:0)
 const pages=[...new Set(f.items.map(({firm})=>firm.qualificationSource||firm.portal).filter(Boolean))]
 const asking=new Set(f.items.filter(({r})=>r.requests.some(x=>x.name===f.name)).map(({r})=>r.id)).size
 const n=role=>new Set(f.items.filter(e=>e.firm.role===role).map(e=>e.r.id)).size
 modal('Company activity',f.name,'<p>'+f.count+' linked projects · '+n('Bidder')+' documented bids · '+n('Awarded contractor')+' recorded awards</p>'+
  '<div class="direct-links"><a href="/directory?q='+encodeURIComponent(f.name)+'">Directory &amp; registration</a>'+pages.map(u=>src(u,'Registration or plan room')).join('')+'</div>'+
  (asking?'<p>'+asking+' current quote requests</p>':'')+
  (contacts.size?fold('firm-contact','Published contacts ('+contacts.size+')',[...contacts.values()].sort((a,b)=>priority(b)-priority(a)).map(c=>person(c)).join(''),$('filter').value==='staff'):'')+
  '<p class="muted">Based on the selected records. Coverage varies by issuer. Names are grouped by exact spelling.</p>'+
  [...f.items].sort((a,b)=>(Date.parse(b.firm.asOf)||0)-(Date.parse(a.firm.asOf)||0)).map(x=>'<div class="block">'+action('detail',x.r.name,x.r.id,'under')+'<p>'+tags([x.r.city,x.r.type,x.r.stage])+'</p></div>'+firmEntry(x.firm)).join(''))
}
const stages=['Watching','Contacted','Bidding','Submitted','Won','Lost']
const units=['unit','sq ft','linear ft','sq yd','hour','lot']
const reviewFields=['Quote deadline','Bidding contractors','Contact','Plans or addenda','Trade scope','Incorrect information']
const currency=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n)
const tracking=()=>data.full?{...p.pursuits,...data.pursuits}:p.pursuits||{}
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
 const v=r.tracking
 const quantities=r.clues.filter(c=>c.quantity>0&&units.includes(c.unit))
 const documented=quantities.length?'<label>Use a published line item<select name="sourceLine"><option value="">Choose a quantity</option>'+quantities.map((c,i)=>'<option value="'+i+'">'+esc(c.trade+' · '+c.term)+'</option>').join('')+'</select></label><div id="lineproof"></div>':''
 const selected=v?.trade||p.trade||r.trades[0]||''
 const number=(k,name)=>'<label>'+name+'<input type="number" inputmode="decimal" min="0" max="100000000" step="0.01" name="'+k+'" value="'+esc(v?.[k]||'')+'" placeholder="0"></label>'
 return '<form id="estimate"><label>My status<select name="stage">'+options(stages.map(s=>[s,s]),v?.stage)+'</select></label>'+
 '<div class="follow-fields"><label>Follow up<input type="date" name="follow" value="'+esc(r.follow||'')+'"></label><label id="won-field" '+(v?.stage==='Won'?'':'hidden')+'>Won amount ($)<input name="won" type="number" min="0" max="1000000000000" step="0.01" value="'+esc(v?.won||'')+'"></label></div>'+
 '<label>Private note<textarea name="memo" rows="2" maxlength="600" placeholder="Next step or call notes">'+esc(v?.memo||'')+'</textarea></label>'+
 '<details '+(v?.qty?'open':'')+'><summary>Estimate your trade package</summary><label>Trade<select name="trade">'+options([['','Choose trade'],...data.trades.map(t=>[t,t])],selected)+'</select></label><p class="muted">Enter the quantity from your takeoff and your own unit rates. No rates are assumed.</p>'+documented+'<div class="numbers">'+number('qty','Quantity')+
 '<label>Unit<select name="unit">'+options(units.map(s=>[s,s]),v?.unit)+'</select></label>'+number('low','Low rate ($)')+number('high','High rate ($)')+'</div><output aria-live="polite"></output></details>'+
 '<div class="btns"><button class="solid" type="submit">'+(v?'Update tracking':'Start tracking')+'</button>'+(v?action('untrack','Stop tracking',r.id):'')+'</div><small>My Bids · '+(data.signed?'Private to your account':'Saved in this browser')+'</small><p role="status"></p></form>'
}
function connectForm(r){
 const form=$('estimate')
 const read=()=>{
  const f=new FormData(form)
  $('won-field').hidden=f.get('stage')!=='Won'
  const item={stage:f.get('stage'),memo:String(f.get('memo')||'').trim(),follow:f.get('follow')||'',won:f.get('stage')==='Won'?+f.get('won'):0,unit:f.get('unit'),qty:+f.get('qty'),low:+f.get('low'),high:+f.get('high')||+f.get('low')}
  const valid=(!item.qty&&!item.low&&!item.high)||(item.qty>0&&item.low>0&&item.high>=item.low&&item.qty*item.high<=1e12)
  const estimate=valid&&estimateBand(item,r.trades.includes(f.get('trade')))
  form.querySelector('output').textContent=estimate?'Estimated package · '+range(item)+' · '+estimate.confidence+' confidence. '+estimate.reason:valid?'':'Enter a positive quantity and ordered rates.'
  return valid?{...trackDates(item,r.tracking,f.get('trade'),r.quotes,Date.now()),trade:f.get('trade')}:false
 }
 form.oninput=read
 const line=form.elements.sourceLine
 if(line)line.onchange=()=>{
  const c=line.value!==''&&r.clues.filter(c=>c.quantity>0&&units.includes(c.unit))[Number(line.value)]
  $('lineproof').innerHTML=c?src(c.source,'Check quantity and addenda'):''
  if(!c)return
  for(const k of ['trade','unit'])form.elements[k].value=c[k]
  form.elements.qty.value=c.quantity
  for(const k of ['low','high'])form.elements[k].value=''
  read()
 }
 read()
 async function update(item){
  const controls=[...form.querySelectorAll('button')]
  controls.forEach(b=>b.disabled=true)
  try{
   if(data.full){
    const x=await deskCall('pursuit',{id:String(r.id),revision:data.workspaceRevision,item})
    data.workspaceRevision=x.revision;data.pursuits=x.items;if(item&&!r.signal)data.due[r.id]=item.follow
    if(p.pursuits?.[r.id]){delete p.pursuits[r.id];save('My Bids updated')}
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
  for(const doc of [...(m.documents||[]),...(m.revisionCheck?.documents||[])])list.set(doc.url,doc.label)
  if(m.invitation)list.set(m.url,'Contractor invitation')
 }
 for(const b of r.bids){
  for(const d of b.documents||[])list.set(d.url,d.title)
  if(b.addenda)list.set(b.addenda,'Addenda')
  if(b.detail)list.set(b.detail,'Supporting record')
  if(b.source&&!list.has(b.source))list.set(b.source,'Procurement record')
 }
 for(const doc of r.catalogCheck?.documents||[])list.set(doc.url,doc.label)
 if(!list.size)list.set(r.source,'Source notice')
 return [...list].map(([url,label])=>src(url,label)).join('')
}
function timeline(r){
 const due=r.events.map(e=>'<div class="line pair"><b>'+esc(displayEvent(e.label))+'</b>'+src(e.url,when(e.date))+'</div>').join('')
 const listed=!r.dateWarning&&!r.warning&&r.boards.find(m=>m.listedDate&&!m.deadline&&!m.stale&&!m.package)
 const annotation=r.boards.filter(m=>!m.stale).map(m=>tags([m.eligibility,m.disposition,m.addenda,m.walk&&Date.parse(m.walk)<now?'Listed walk has passed. Confirm eligibility.':''])).filter(Boolean)
 return (r.dateWarning?'<p class="block">'+esc(r.dateWarning)+'</p>':'')+
 (due||'<p>'+(listed?.agencyDay?'Agency closing day · '+esc(listed.listedDate)+'. Request a separate quote time.':listed?'Listed '+esc(listed.listedDate)+' · exact time unconfirmed.':'No upcoming deadline confirmed.')+'</p>')+
 (r.boards.some(m=>m.agencySource&&!m.stale)?'<p class="muted">Direct county solicitation. Check the buyer’s instructions and current addenda before submitting.</p>':!r.quotes.length&&!r.package?'<p class="muted">Ask the contractor for the trade cutoff before pricing.</p>':'')+
 (annotation.length?'<p>'+annotation.join(' · ')+'</p>':'')
}

// Resolve the request again on click so a refresh or passed deadline cannot
// hand a private reminder to the wrong recipient.
function privateAction(r,f){
 if(!data.signed||inviteState!=='ready')return ''
 const item=quoteCopy(r,f,p.trade,now)
 if(!item)return ''
 return '<div class="quote-copy">'+action('copy-quote',item.date?'Save cutoff to My Bids':'Record a reply in My Bids',r.id,'bordered',
  'data-source="'+esc(f?.source||r.source)+'" data-firm="'+esc(f?.name||r.package.firm)+'" data-person="'+esc(f?.person||'')+'"')+
  '<small>'+(item.date?'Private copy · check for updates before bidding.':'Private · enter only the time the contractor confirmed.')+'</small></div>'
}
function askTime(r,f){
 const draft=inquiry(r,f,p.trade)
 if(!draft)return ''
 return '<details class="ask-time"><summary>Ask for a quote time</summary><p>'+esc(draft.subject)+'</p>'+
  '<textarea aria-label="Quote timing question" rows="6" readonly>'+esc(draft.body)+'</textarea>'+
  '<div class="btns">'+action('copy-inquiry','Copy question','','bordered')+
  (draft.mailto?'<a href="'+esc(draft.mailto)+'">Open email draft</a>':'')+'</div>'+
  '<small>'+(draft.mailto?'Review the draft in your mail app before sending.':'Use the contact channel in the invitation.')+'</small></details>'
}
function clarifyPackage(r){
 const draft=packageDraft(r,p.trade,now)
 if(!draft)return ''
 const pkg=r.package
 return '<div class="line"><b>'+esc(draft.firm)+'</b><p>The notice says '+when(pkg.bodyDeadline)+
  '. The listing header says '+when(pkg.headingDeadline)+'. Confirm the latest invitation before scheduling a bid.</p>'+
  src(r.source,'Bid notice')+'<details class="ask-time"><summary>Ask for the correct time</summary>'+
  '<p>'+esc(draft.subject)+'</p><textarea aria-label="Package timing question" rows="6" readonly>'+esc(draft.body)+'</textarea>'+
  '<div class="btns">'+action('copy-inquiry','Copy question','','bordered')+
  draft.links.map(c=>'<a href="'+esc(c.href)+'">Draft email to '+esc(c.person)+'</a>').join('')+'</div>'+
  '<small>'+(draft.links.length?'Choose one bidder-list contact. Review the draft before sending.':'Use the contact channel in the notice.')+'</small></details>'+privateAction(r,null)+'</div>'
}
function selectedContact(r){
 const filter=$('filter').value
 const term=$('query').value.trim().toLowerCase()
 const lead=matchingLead(r,filter,term)
 if(lead||r.bids.some(b=>b.restrictedContact)||r.contacts.some(c=>c.portalOnly&&!c.historic))return lead
 const eligible=r.contacts.filter(c=>!c.historic&&!c.portalOnly&&(c.phone||c.email)&&
  (filter!=='filings'||c.filingContact&&!c.nameMatch))
 if(term.length>=3){
  const hit=eligible.find(c=>[c.person,c.name,c.email].some(v=>v?.toLowerCase().includes(term)))
  if(hit)return hit
 }
 if(filter==='filings')return eligible[0]
}
function relatedPricing(r){
 const group=r.boards.find(m=>m.family&&!m.stale&&!m.disputed)?.family
 if(!group||!r.quotes.length)return ''
 const peers=rows.filter(x=>x.id!==r.id&&x.quotes.length&&x.boards.some(b=>b.family===group&&!b.stale&&!b.disputed))
 if(!peers.length)return ''
 const byPackage=['plant-100-mcallister','clark-sfmta-pehq','sfo-t3-west'].includes(group)
 const heading=byPackage?'Other packages on this project':'Other contractors asking for prices'
 const list=peers.sort((a,b)=>Date.parse(a.quotes[0].date)-Date.parse(b.quotes[0].date)).map(x=>{
  const label=byPackage?x.name.replace(/^UC Law SF - 100 McAllister: /,''):x.requests[0]?.name||x.publisher
  return '<div>'+action('detail',label,x.id,'under')+'<span>'+esc(when(x.quotes[0].date))+'</span></div>'
 }).join('')
 return '<details class="linked-prices"><summary>'+heading+' ('+peers.length+')</summary><p>Each invitation has its own scope, eligibility and delivery instructions. All times are Pacific.</p>'+list+'</details>'
}
function detail(r,jump=''){
 const picked=selectedContact(r)
 const contacts=r.contacts.filter(c=>!c.historic).sort((a,b)=>Number(b===picked)-Number(a===picked)||Number(leader(b))-Number(leader(a))||Number(!!keyPerson(b))-Number(!!keyPerson(a)))
 const historic=r.contacts.filter(c=>c.historic)
 const quotes=r.quotes
 const restricted=r.bids.some(b=>b.restrictedContact)||contacts.some(c=>c.portalOnly)
 const ask=openFirms(r)
 const requests=ask.length?[...r.requests].sort((a,b)=>Number(needsTime(r,b))-Number(needsTime(r,a))):r.requests
 const clarification=clarifyPackage(r)
 const outreach=clarification+requests.map(f=>{
  // Carry over only the named contact published on this exact invitation.
  const contact=f.person&&contacts.find(c=>!c.office&&!c.portalOnly&&c.projectNamed&&c.person===f.person&&c.source===f.source)
  const phone=f.phone||contact?.phone
  return '<div class="line"><b>'+esc(f.name)+'</b><p>'+esc(f.quoteDeadline?((f.priceProposal||f.priorAttendance)?'Subcontract proposal due ':f.tradeReview?'Subcontractor bids due ':f.leadMinutes?'Send quotes by ':f.planRoom?'Plan room due ':f.solicitation?'DVBE bids due ':'Submit before ')+when(f.quoteDeadline):f.checkYear?'Years conflict · confirm the trade cutoff':'Ask for the trade cutoff')+'</p>'+
  (f.eligibility?'<p><strong>'+esc(f.eligibility)+'</strong></p>':'')+'<p>'+esc(f.note)+'</p>'+(f.person?'<p>'+esc(f.person)+'</p>':'')+(!restricted&&f.email?'<a href="mailto:'+esc(f.email)+'">'+esc(f.email)+'</a> ':'')+(!restricted&&phone?'<a href="tel:'+esc(phone.replace(/[^+0-9]/g,''))+'">'+esc(phone)+'</a> ':'')+src(f.source,(f.priceProposal||f.priorAttendance)?'Official notice':'Quote instructions')+src(f.instructions,f.walkSheet?'Second notice · reviewed Dec 21, 2026':f.confirmOnly?'Contractor bid list':'Proposal instructions')+src(f.publication,'Sub-bid listings')+src(f.walkSheet,'Site walk sign-in')+src(f.primeSource,'Prime deadline')+src(f.portal,f.tradeReview?'Subcontractor bid list':'Contractor plan room')+askTime(r,f)+(!restricted?privateAction(r,f):'')+'</div>'
 }).join('')
 const contractors=contacts.filter(c=>c.contractor)
 const filter=$('filter').value
 if(filter==='bluebook'||filter==='bluepeople'){
  const priority=c=>Number(!!c.bluebook)+Number(bookPerson(c))
  contractors.sort((a,b)=>priority(b)-priority(a))
 }
 const referrals=contacts.filter(c=>c.referral&&!c.contractor)
 const people=contacts.filter(c=>!c.contractor&&!c.referral&&keyPerson(c))
 const others=contacts.filter(c=>!c.contractor&&!c.referral&&!keyPerson(c))
 const latest=!!r.requests.length||!!clarification
 
 const headline=restricted?'Use the prescribed submission channel only. Do not approach other project parties during this RFQ.':''

 const trade=r.package?'Interior and exterior finishes are advertised. Possible related trades: '+r.suggested.join(', ')+'. Specific trade scopes must be confirmed in the package plans.':r.direct?'Source match for '+p.trade:r.signal&&r.trades.length?'Published trade terms · '+r.trades.join(', '):r.signal?'Possible trade · '+r.suggested.join(', '):r.inferred?p.trade+' may be relevant based on project type. No trade package confirmed.':r.trades.length?'Listed trade signals · '+r.trades.join(', '):'Review the plans for trade scope.'
 const evidence=r.clues.filter(c=>!r.direct||c.trade===p.trade)
 const pkg=r.package
 const packageNote=pkg?'<div class="block"><b>Direct trade invitation · '+esc(pkg.firm)+'</b><p>Opening: '+when(pkg.opens)+'</p><p>Notice body closing: '+when(pkg.bodyDeadline)+'</p><p>Listing header closing: '+when(pkg.headingDeadline)+'</p><p>'+esc(pkg.conflict?'Times conflict. Confirm the current invitation before adding a deadline to your calendar.':'Both fields agree. Check for later addenda.')+'</p><p>Submission platform: '+esc(pkg.portal)+'</p>'+(pkg.reviewedAt?'<p class="muted">Invitation details reviewed '+when(pkg.reviewedAt)+'. '+(pkg.corroborated?'Alternate listing confirms the date only. ':r.boards.some(b=>b.manualOnly)?'Live listing unavailable. ':'')+'Confirm contacts and latest addenda.</p>':'')+src(pkg.alternate,'Alternate public listing')+src(pkg.award,'County design-build contract evidence')+'</div>':''
 const item=r.tracking
 const amounts=[...new Set([...r.boards.filter(m=>!m.stale&&m.estimate).map(m=>'Published project estimate · '+m.estimate),
   ...r.bids.filter(b=>Number.isFinite(b.amount)).map(b=>(b.amountLabel||'Published amount')+' · '+currency(b.amount))])]
 const docs=r.bids.map(b=>'<div class="line"><b>'+tags([names[b.status],b.title])+'</b><p>'+esc(b.note)+'</p>'+
   (b.eligibility?'<p>'+esc(b.eligibility)+'</p>':'')+'<small>'+tags([b.agency,b.checked?'Checked '+b.checked:''])+'</small>'+src(b.source,'Procurement record')+'</div>').join('')+
  r.boards.map(m=>'<div class="line">'+src(m.url,m.source)+(m.detail?.failed?'<p>Detail link unavailable at last check. Verify with the issuer.</p>':'')+(m.detail?.at?'<small>Detail checked '+when(m.detail.at)+'</small>':'')+(m.reviewed?'<small>District schedule reviewed '+esc(m.reviewed)+'</small>':'')+(m.summary!==r.scope?'<p>'+esc(m.summary)+'</p>':'')+'<small>'+(m.stale?'Recheck source':'Checked '+when(m.checkedAt))+'</small></div>').join('')
 const parties=(people.length?people.map(c=>person(c,r)).join(''):'')+
  (contractors.length?'<p>Company contacts · check the individual’s role before pricing.</p>'+contractors.map(c=>person(c)).join(''):'')+
  (referrals.length?'<details class="referrals" '+(filter==='decision'||referrals.includes(picked)||!people.length&&!contractors.length||$('query').value&&referrals.some(c=>c.name.toLowerCase().includes($('query').value.toLowerCase()))?'open':'')+'><summary>Company referrals ('+referrals.length+')</summary><p class="muted">These roles come from company staff pages. Confirm the project assignment before sending a quote.</p>'+referrals.map(c=>person(c)).join('')+'</details>':'')+
  (others.length?(people.length||contractors.length?'<details'+(others.includes(picked)?' open':'')+'><summary>Other contacts ('+others.length+')</summary>'+others.map(c=>person(c,r)).join('')+'</details>':others.map(c=>person(c,r)).join('')):'')+
  (!contacts.length?'<p>No current project contact confirmed.</p>':'')+
  (r.office&&!restricted?person(r.office):'')+
  (historic.length?'<details><summary>Historical contacts ('+historic.length+')</summary>'+historic.map(c=>person(c)).join('')+'</details>':'')
 const bands=benchmarks(r,p.trade).map(g=>'<div class="block"><b>'+esc(g.trade)+' · '+currency(g.low)+' – '+currency(g.high)+'</b><p>Historical range from '+g.n+' base bids for this package. Low confidence for future work. Check quantities, dates and inclusions.</p>'+src(g.source,'Tabulation')+'</div>').join('')
 const scope=bands+'<p>'+esc(r.scope)+'</p><p>'+esc(trade)+'</p>'+evidence.map(c=>'<div>'+src(c.source,c.trade+' · '+c.term)+'</div>').join('')+
  (amounts.length?'<div class="block"><strong>'+amounts.map(esc).join(' · ')+'</strong><p>These figures cover the published contract. Enter your own scope under Track work.</p></div>':'')+
  (r.warning?'<p class="block">'+esc(r.warning)+'</p>':'')+packageNote
 const inquiry='<form id="feedback"><label>What should we check?<select name="field">'+options(reviewFields.map(s=>[s,s]),'')+'</select></label><button type="submit" class="bordered">Request review</button><p role="status"></p></form>'
 const log=r.changes.map(h=>'<div class="line">'+esc(changeText(h))+'<small>'+when(h.at)+'</small>'+src(h.documentUrl||h.url||r.source)+'</div>').join('')
 const rollup=r.referralOnly?'Contacts · referral only':contacts.length?'Contacts ('+contacts.length+')':r.office?'Department referral':'Contact information'
 modal(ask.length?'Confirm quote time':r.requests.some(f=>f.priceProposal||f.priorAttendance)?'Attendance required':r.requests.some(f=>f.tradeReview)?'Check eligibility':r.quotes.length?'Trade deadline':names[r.status],r.name,
  '<p>'+tags([r.city,r.address,r.ref])+((!r.signal||['north','peninsula','south','delta'].includes(marketOf(r)))?' · <a href="'+esc(mapPath(r.city))+'">View town on map</a>':'')+'</p>'+
  quickFacts(r,contacts,r.package?'Finishes · confirm scope':r.direct?p.trade+' · sourced':r.inferred?p.trade+' · possible':r.trades.slice(0,3).join(', ')||'Check scope',restricted)+
  '<div class="focus-line"><p>'+esc(headline||r.dateWarning||r.requests.find(f=>f.tradeReview)?.eligibility||(ask.length?'Confirm the trade time with '+ask.join(' and ')+'. Each contractor sets its own cutoff.':'')||r.boards.find(m=>!m.stale&&m.eligibility)?.eligibility||r.nextStep)+'</p></div>'+
  '<div class="btns immediate">'+action('save',r.saved?'Saved ✓':'Save',r.id,'bordered','aria-pressed="'+r.saved+'"')+action('jump-track',item?item.stage:'Track work',r.id,'solid')+
  action('estimate-panel','Estimate checklist ↓',r.id,'under')+
  (data.signed&&inviteState==='ready'?action('add-invite','Add private invitation',r.id,'under'):'')+
  src(r.requests[0]?.source||r.bids[0]?.source||r.source,r.requests.length?'Invitation':'Source')+'</div>'+
  relatedPricing(r)+
  '<section id="project-estimate" data-project="'+esc(r.id)+'"></section>'+
  (latest?fold('requests',clarification?'Confirm the closing time':ask.length?'Contractors and quote times':'Where to send quotes',outreach,jump==='requests'||!jump&&(filter==='ask'||!!clarification)):'')+
  fold('contact',rollup,parties,jump==='contact')+
  fold('timing','Dates & documents',timeline(r)+'<div class="direct-links">'+evidenceLinks(r)+'</div>'+docs+
   (!quotes.length&&!restricted&&!r.terminal&&!r.dateWarning&&['east','north'].includes(marketOf(r))&&
    ['prime','open','scheduled'].includes(r.status)?'<p class="block">Gathering trade prices for this project? <a href="/submit">Prepare a free invitation for review →</a></p>':''),jump==='timing')+
  fold('scope','Scope & contract value',scope)+
  (r.firms.some(f=>f.packageTrade)?fold('pricing','Historical base bids','<p>Published bids include nonresponsive submissions. Award status requires separate confirmation.</p>'+r.firms.filter(f=>f.packageTrade).sort((a,b)=>Number(b.packageTrade===p.trade)-Number(a.packageTrade===p.trade)).map(f=>'<div class="line"><b>'+tags([f.packageTrade,currency(f.amount)])+'</b><p>'+tags([f.name,/Non-responsive/i.test(f.note)?'Nonresponsive':''])+'</p>'+src(f.source,'Bid results')+'</div>').join('')):'')+
  fold('people','Bidders & project team ('+r.firms.length+')','<p class="muted">Plan holders may never submit a bid. Only recorded submissions are labeled as bidders.</p>'+
    (r.firms.length?r.firms.map(firmEntry).join(''):'<p>No verified company roles yet.</p>'),jump==='people')+
  fold('track',item?'Track work · '+item.stage+(item.qty?' · '+range(item):''):'Track work & estimate',trackForm(r),jump==='track')+
  fold('events','Recent changes',log||'<p>No changes recorded in 30 days.</p>')+
  fold('scoring','Why this matches · '+r.score+'/100',scorecard(r))+
  (data.full?fold('review','Report missing or incorrect information',inquiry):'')+
  '<div class="btns secondary">'+(data.full&&!r.signal?'<a href="/app?project='+r.id+'">Project file</a><a href="/team?project='+r.id+'">Assign to team</a>':'')+src(r.source,'Original source')+action('pdf','Print brief',r.id)+'</div>'+
  '<small>'+tags([r.publisher,r.review?'Reviewed '+r.review:''])+'</small>')
 estimatePanel($('project-estimate'),r,p.trade,now)
 connectForm(r)
 if(jump)requestAnimationFrame(()=>$(jump)?.scrollIntoView({block:'start'}))
}
async function changeSaved(r){
 const adding=!r.saved
 if(data.full&&!r.signal){
  const unavailable='Couldn’t update the workspace. Please try again.'
  try{
   const res=await fetch('/api/shortlist',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({owner:data.owner,id:r.id,adding})})
   if(!res.ok)throw Error()
   const answer=await res.json();data.workspace=answer.saved;data.workspaceRevision=answer.revision
   if($('status').textContent===unavailable)message('')
   if(!adding&&p.saved.includes(String(r.id))){p.saved=p.saved.filter(id=>id!==String(r.id));save('Removed from saved')}
   toast(adding?'Saved to your workspace':'Removed from your workspace')
  }catch{message(unavailable);if($('sheet').open)$('sheet').close();return}
 }else{
  p.saved=adding?[...p.saved,String(r.id)]:p.saved.filter(s=>s!==String(r.id))
  save(adding?'Opportunity saved':'Removed from saved')
 }
 recalc();render()
 if($('sheet').open)detail(get(r.id))
}
function exportNow(format,source=results){
 try{
  const profile=source.length===1?{...p,trade:chosenTrade(source[0],p.trade)}:p
  const count=report(source,{...profile,market:marketName(activeMarket())},format)
  toast(count?format==='print'?'Print preview prepared':count+' items exported':format==='ics'?'No upcoming dates in this selection.':'No rows to export.')
 }catch{message('Export unavailable. Try a smaller selection or refresh.')}
}
function reset(){
 region=''
 Object.assign(p,{trade:'',city:'',sector:'',mode:'all',exact:false})
 recalc()
 $('filter').value='';$('query').value='';$('sort').value='fit';cap=24;browseAll=false;render()
}
$('quick-city').onchange=()=>{
 p.city=$('quick-city').value;p.configured=true
 if(region&&p.city&&marketOf({city:p.city})!==region)region=''
 save('Area saved');recalc();browseAll=false;cap=24;render()
}
$('published').onclick=()=>{
 p.exact=!p.exact;p.configured=true;browseAll=false;cap=24;save('Scope filter saved');recalc();render()
}
$('filters').onclick=()=>{
 $('tuning').hidden=!$('tuning').hidden
 $('filters').setAttribute('aria-expanded',String(!$('tuning').hidden))
}
$('profile').onclick=configure
// Switching between the main views uses the list already loaded in this tab.
document.querySelector('.simple-nav').addEventListener('click',e=>{
 const a=e.target.closest('a')
 if(!a||!data||$('ready').hidden||e.defaultPrevented||e.button||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return
 const target=new URL(a.getAttribute('href'),location.href)
 const next=target.searchParams.get('view')
 if(target.origin!==location.origin||target.pathname!=='/find-work'||!Object.hasOwn(tabs,next))return
 e.preventDefault()
 const filter=target.searchParams.get('filter')||''
 history.pushState(null,'',target)
 recalc()
 openView(next,false,filter)
 window.scrollTo({top:0,behavior:'instant'})
 document.querySelector('h1').focus({preventScroll:true})
})
window.addEventListener('popstate',()=>{
 if(location.hash||!data)return
 const params=new URLSearchParams(location.search),next=params.get('view')
 if(!Object.hasOwn(tabs,next))return
 if($('sheet').open)$('sheet').close()
 Object.assign(p,resolveScope(params,{...p,trade:'',city:'',exact:false},data).filters)
 region=markets.find(([key])=>params.get('market')===key)?.[0]||''
 recalc()
 openView(next,false,params.get('filter')||'')
})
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
 const {do:op,id}=btn.dataset
 if(['prep-ics','quote-ics','quote-csv','export','pdf','copy-quote'].includes(op)){
  if(!await updateMarket(true)){toast('Could not verify the current dates. Refresh and try again.');return}
  recalc();render()
 }
 const r=get(id)
 if(op==='copy-inquiry'){
  const field=btn.closest('.ask-time').querySelector('textarea')
  try{await navigator.clipboard.writeText(field.value);btn.textContent='Copied'}
  catch{field.focus();field.select();btn.textContent='Text selected · copy manually'}
  return
 }
 if(op==='prep-ics'){
  const plan=prepSchedule(filterRows(),now,p.trade)
  return exportNow('ics',prepRows(plan))
 }
 if(op==='quote-ics'||op==='quote-csv'){
  recalc()
  const selection=filterRows()
  if(op==='quote-ics')return exportNow('ics',selection.map(r=>({...r,events:r.quotes})))
  return exportNow(id,selection)
 }
 if(op==='copy-quote'){
  recalc()
  const row=get(id),{firm,source,person}=btn.dataset
  const f=row?.requests.find(x=>x.name===firm&&x.source===source&&(x.person||'')===person)
  const item=row&&(f||row.package?.firm===firm&&row.source===source)&&quoteCopy(row,f,p.trade,now)
  if(!item){toast('This invitation changed. Reopen the project to check it.');return}
  const same=(a,b)=>(a||'').trim().replace(/\s+/g,' ').toLowerCase()===(b||'').trim().replace(/\s+/g,' ').toLowerCase()
  const old=invites.items.find(x=>same(item.company,x.company)&&same(item.project,x.project)&&same(item.scope,x.scope))
  return inviteEditor(old||item,'',old?'You already have this project, company and scope. Review your saved invitation before updating it.':
   item.date?'Check the contractor, scope and cutoff. This private copy will stay as saved if the original notice changes.':
   'Enter the Pacific time confirmed by this contractor. Leave it blank until you have their reply. This stays private.')
 }
 if(op==='reload-invites')return loadInvites()
 if(op==='add-invite')return inviteEditor({},r?.name)
 if(op==='edit-invite'||op==='invite-ics'){
  const q=invites.items.find(x=>x.id===id)
  if(!q)return
  if(op==='edit-invite')return inviteEditor(q)
  return exportNow('ics',[{name:q.project,id:'private-'+q.id,nextStep:'Private invitation · check latest addenda',events:[{label:'Quote to '+q.company,date:q.deadline}]}])
 }
 if(op==='estimate-panel'){
  const panel=$('project-estimate')
  panel?.scrollIntoView({block:'start'})
  panel?.querySelector('select,input')?.focus({preventScroll:true})
  return
 }
 if(op==='jump'){const box=$(id);if(box){box.open=true;box.scrollIntoView({block:'start'});box.querySelector('summary').focus({preventScroll:true})}return}
 if(op==='pick-day'){chosenDay=chosenDay===id?'':id;render();return}
 if(op==='month'){
  chosenDay=''
  if(id!=='all'){
   const first=new Date((calendarMonth||datePT(now).slice(0,7))+'-01T12:00Z')
   first.setUTCMonth(first.getUTCMonth()+Number(id))
   calendarMonth=id==='0'?datePT(now).slice(0,7):first.toISOString().slice(0,7)
  }
  render();return
 }
 if(op==='queue')return queue()
 if(op==='resolve'){
  try{btn.disabled=true;await deskCall('requests',{id,field:btn.dataset.field,resolve:true});await queue()}catch(error){btn.disabled=false;btn.textContent=error.message}
  return
 }
 if(op==='stage'){$('filter').value=$('filter').value===id?'':id;cap=24;render()}
 if(op==='timing'&&r)detail(r,'timing')
 if(op==='jump-track'&&r){$('track').open=true;$('track').scrollIntoView({block:'start'});$('estimate').elements.stage.focus({preventScroll:true})}
 if(op==='narrow'&&btn.closest('.quote-tools')){
  $('filter').value=id;$('sort').value='due';cap=24;render();return
 }
 if(op==='quote-window'){
  $('filter').value=id;$('sort').value='due';cap=24;recalc();render()
 }
 if(op==='narrow'){openView('all');$('filter').value=id;$('sort').value=['quotes','tradesonly','weekquotes','week'].includes(id)?'due':'fit';browseAll=false;render()}
 if(op==='requests'&&r)detail(r,'requests')
 if(op==='tab')openView(id)
 if(op==='watchUpdates'){openView('changes');browseAll=true;$('filter').value='saved';render()}
 if(op==='close')$('sheet').close()
 if(op==='config')configure()
 if(op==='remove-filter'){$('filter').value='';cap=24;render();$('filters').focus({preventScroll:true})}
 if(op==='default'){
  Object.assign(p,{city:'',sector:'',trade:'',mode:'all',exact:false,configured:false})
  save('Preferences cleared');$('sheet').close();recalc();openView('brief')
 }
 if(op==='browse'){region='';Object.assign(p,{city:'',trade:'',sector:'',mode:'all',exact:false});recalc();openView('all');browseAll=true;render()}
 if(op==='more'){cap+=24;render()}
 if(op==='score'&&r)modal('Priority score',r.name,scorecard(r)+action('detail','View opportunity',r.id,'solid'))
 if(['detail','contact','people'].includes(op)&&r)detail(r,op==='detail'?'':op)
 if(op==='save'&&r){btn.disabled=true;try{await changeSaved(r)}finally{btn.disabled=false}}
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
let invites={items:[],version:0},inviteState='loading'
const upcoming=q=>Date.parse(q.deadline)>Date.now()
const privateDate=q=>q.deadline?(upcoming(q)?'Due ':'Passed · ')+when(q.deadline):q.date?q.date+' · Time unconfirmed':'Ask for cutoff'
async function loadInvites(){
 inviteState='loading'
 try{
  const res=await fetch('/api/invitations',{cache:'no-store',headers:{'X-Invitation-Owner':data.owner}})
  if(!res.ok)throw Error()
  const body=await res.json()
  if(!Array.isArray(body.items))throw Error()
  invites=body;inviteState='ready'
 }catch{inviteState='failed'}
 if(view==='saved')render()
}
function bidLists(){
 return '<details class="invite-links"><summary>Get on contractor bid lists</summary><p>Check eligibility and apply directly with each contractor. These links cover multiple regions.</p>'+
 [['Alameda County · qualified contractor list','https://gsa.acgov.org/do-business-with-us/construction-contractor-registration/'],['Beals Martin · public plan room','https://app.buildingconnected.com/public/54f3fa0075763607000c9745'],['Alten · bid room','https://www.altenconstruction.com/bid-room.html'],['Tilton Pacific · prequalification','https://www.tiltonpacific.com/subcontractors/'],['Cahill · bidders list','https://www.cahill-sf.com/bidders-list-prequalification-inquiry-form'],['Level 10 · subcontractors','https://level10gc.com/contact-us/subcontractors'],['Webcor · bid opportunities','https://www.webcor.com/bid-opportunities']].map(([name,href])=>src(href,name)).join('')+'<p>Alten plan room help · Karin Romeo, bid coordinator · <a href="tel:+15102344200,26">510-234-4200 ext. 26</a> · <a href="mailto:bids@altenconstruction.com">bids@altenconstruction.com</a></p></details>'
}
function matchedInvites(){
 const term=$('query').value.trim().toLowerCase()
 return invites.items.filter(q=>[q.project,q.company,q.contact,q.scope,q.email].join(' ').toLowerCase().includes(term))
}
function privatePanel(){
 const ready=data.signed&&inviteState==='ready'
 const info=!data.signed?'<a href="'+esc(accountPath(p,true))+'">Sign in to save invitations</a>':ready?action('add-invite','Add invitation','','solid'):inviteState==='loading'?'Loading…':action('reload-invites','Couldn’t load invitations · Retry','','under')
 const order=q=>upcoming(q)?Date.parse(q.deadline):q.deadline?4e13-Date.parse(q.deadline):2e13
 const list=matchedInvites().sort((a,b)=>order(a)-order(b))
 const line=q=>'<div class="invrow"><div><strong>'+esc(q.project)+'</strong><div>'+tags([q.company,q.scope])+'</div></div><div>'+esc(privateDate(q))+(q.previous?'<small>Previously '+when(q.previous)+'</small>':'')+'</div><div>'+action('edit-invite','View / edit',q.id,'under')+(upcoming(q)?action('invite-ics','Calendar',q.id,'under'):'')+'</div></div>'
 return '<section class="inbox"><div class="pair"><strong>Private invitations'+(ready?' · '+list.length:'')+'</strong>'+info+'</div><small>Only you can see these. Confirm times with the sender. Public counts exclude private quotes.</small>'+
 (ready?list.slice(0,4).map(line).join('')+(list.length>4?'<details><summary>Show '+(list.length-4)+' more</summary>'+list.slice(4).map(line).join('')+'</details>':''):'')+bidLists()+'</section>'
}
function inviteEditor(q={},prefill='',context=''){
 if(!data.signed||inviteState!=='ready'){toast('Open My Bids to load private invitations.');return}
 const field=(k,label,max,type='text',required=false)=>'<label>'+label+'<input name="'+k+'" type="'+type+'" maxlength="'+max+'" '+(required?'required':'')+' value="'+esc(q[k]||(k==='project'?prefill:''))+'"></label>'
 const reach=[q.email?'<a href="mailto:'+esc(q.email)+'">Email contact</a>':'',q.phone?'<a href="tel:'+esc(q.phone.replace(/x/gi,',').replace(/[^+0-9,]/g,''))+'">Call contact</a>':'',src(q.link,'Source')].filter(Boolean).join(' · ')
 modal('Private · My Bids',q.id?'Edit invitation':'Add invitation',
 '<form id="invform" autocomplete="off">'+(context?'<p class="invite-context">'+esc(context)+'</p>':'')+'<p>'+(q.id?esc(privateDate(q))+(q.previous?' · Previously '+when(q.previous):''):'Paste the relevant lines or enter details below. Leave out passwords and access links.')+'</p>'+reach+
 '<details '+(q.id||context?'':'open')+'><summary>Fill from invitation text</summary><label>Paste here · stays on this device<textarea id="invitepaste" maxlength="30000" spellcheck="false" rows="4" placeholder="Project, contractor, scope, quotes due…"></textarea></label>'+action('fill-invite','Fill from text','','bordered')+'<p id="fillmsg" role="status"></p></details>'+
 '<div class="invgrid">'+field('project','Project *',150,'text',true)+field('company','Inviting company *',120,'text',true)+field('scope','Trade / package',240)+field('contact','Contact name',100)+field('email','Email',180,'email')+field('phone','Phone',45,'tel')+field('date','Quote date · PT',10,'date')+field('time','Quote time · PT',5,'time')+'</div>'+
 '<small>Leave unknown times blank. Only exact Pacific times can go on your calendar.</small>'+field('link','Public source link (optional)',900,'url')+
 '<label>Private notes<textarea name="note" rows="2" maxlength="650">'+esc(q.note)+'</textarea></label><label class="confirm"><input required type="checkbox" id="invcheck"> I checked the details against the latest invitation.</label>'+
 '<p id="inverror" role="alert"></p><div class="btns"><button type="submit" class="solid">Save invitation</button>'+(q.id?action('del-invite','Delete',q.id,'under'):'')+'</div></form>')
 const form=$('invform'),el=form.elements
 form.oninput=e=>{if(e.target!==$('invcheck'))$('invcheck').checked=false}
 form.querySelector('[data-do="fill-invite"]').onclick=()=>{
  const s=suggest($('invitepaste').value)
  const mismatch=['project','company','scope'].some(k=>s[k]&&el.namedItem(k).value&&el.namedItem(k).value.trim().toLowerCase()!==s[k].toLowerCase())
  if(mismatch){
   $('invcheck').checked=false
   $('fillmsg').textContent='The project, company or scope differs. Check the recipient or start a separate invitation. No fields changed.'
   return
  }
  for(const [k,v] of Object.entries(s))if(v)el.namedItem(k).value=v
  if(!s.date){el.namedItem('date').value='';el.namedItem('time').value=''}
  $('invcheck').checked=false
  $('fillmsg').textContent=s.date?'Check the suggested time and recipient below.':'No single clear Pacific quote cutoff. Check the sender’s instructions and enter the date manually.'
 }
 const submit=async op=>{
  if(form.dataset.busy)return
  const payload={op,id:q.id||'',owner:data.owner,version:invites.version}
  if(op==='save'){
   payload.confirmed=$('invcheck').checked
   payload.item=Object.fromEntries(new FormData(form))
  }
  form.dataset.busy='1'
  const controls=form.querySelectorAll('button,input,textarea')
  controls.forEach(x=>x.disabled=true)
  try{
   const res=await fetch('/api/invitations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
   const reply=await res.json()
   if(!res.ok){$('inverror').textContent=reply.error||'Couldn’t save. Reload and retry.';return}
   invites=reply
   if(form.isConnected){$('sheet').close();$('sheet-body').replaceChildren()}
   if(op==='save'&&view==='saved')$('query').value=''
   calendarMonth='';chosenDay='';render();toast(op==='save'?'Saved privately in My Bids':'Invitation removed')
  }catch{$('inverror').textContent='Connection interrupted. Reload My Bids to check your changes.'}
  finally{delete form.dataset.busy;controls.forEach(x=>x.disabled=false)}
 }
 form.onsubmit=e=>{e.preventDefault();submit('save')}
 const del=form.querySelector('[data-do="del-invite"]')
 if(del)del.onclick=()=>{if(confirm('Delete this private invitation?'))submit('delete')}
}

async function init(){
 const res=await fetch('/api/work',{cache:'no-store'})
 if(!res.ok)throw Error()
 data=await res.json()
 data.trades=tradeOptions(data)
 const watch=getLocal('terrivant.watch.v1')
 const prefs=data.signed?data.settings:getLocal(key)
 p={...structuredClone(defaults),...prefs}
 if(data.trial&&data.trialScope&&!prefs?.configured){
  p.trade=data.trialScope.trade||''
  p.city=data.trialScope.city||''
 }
 p.saved=Array.isArray(p.saved)?[...new Set(p.saved.map(String))]:[]
 if(!Array.isArray(p.following))p.following=[]
 if(!prefs&&!data.signed&&watch){
  if(data.cities.includes(watch.city))p.city=watch.city
  if(data.trades.includes(watch.trade))p.trade=watch.trade
 }
 if(!data.signed){
  const saved=getLocal('tv-free-saves')
  if(Array.isArray(saved)&&saved.length&&data.rows.length){
   // Share one ID-based shortlist with the map. Only remove old reference
   // bookmarks after the current shortlist has actually been persisted.
   const ids=data.rows.filter(r=>r.ref&&saved.includes(r.ref)).map(r=>String(r.id))
   p.saved=[...new Set([...p.saved,...ids])]
   try{
    localStorage.setItem(key,JSON.stringify(p))
    localStorage.removeItem('tv-free-saves')
   }catch{}
  }
 }
 const {filters,missing}=resolveScope(url.searchParams,p,data)
 Object.assign(p,filters)
 if(['trial','home','watch'].includes(url.searchParams.get('from'))){
  syncScope(url.searchParams,p)
  url.searchParams.delete('from')
  history.replaceState(null,'',url)
 }
 $('quick-city').innerHTML=options([['','All cities'],...data.cities.map(a=>[a,a])],p.city)
 $('quick-trade').innerHTML=options([['','All trades'],...data.trades.map(a=>[a,a])],p.trade)
 $('today').textContent=fmt(new Date().toISOString(),{weekday:'short',day:'numeric',month:'short',year:'numeric'})
 $('fresh').textContent=data.healthy+'/'+data.sourceCount+' checks · '+short(data.at)
 $('fresh').classList.toggle('delay',!current(data.at,now,1)||data.healthy!==data.sourceCount)

 if(region&&p.city&&marketOf({city:p.city})!==region){
  if(url.searchParams.has('city'))region=''
  else p.city=''
 }
 recalc();openView(view,true)
 if(missing.length)message('The selected '+missing.join(' and ')+' could not be found. Choose a new option above the results.')
 else if(data.submissionsUnavailable)message('Contractor submissions are temporarily unavailable. Other sources are shown.')
 if(data.signed)loadInvites()
 if(view==='firms'&&url.searchParams.get('company')){
  const name=url.searchParams.get('company')
  $('query').value=name;render()
  const idx=firms.findIndex(f=>f.name===name)
  if(idx>=0)showCompany(idx)
  else message(data.full?'No published project history under this exact name.':'Company history requires a member account.')
 }
 $('ready').hidden=false;$('profile').disabled=false
 if(url.searchParams.has('project')){
  const r=get(url.searchParams.get('project'))
  if(r)detail(r)
  else message(data.full?'That record is no longer active.':data.trial?'That project requires Professional. Your trial includes '+data.count+' selected projects.':'That record is outside the free preview. Sign in to your workspace to view it.')
 }
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&data&&p){tickProject();updateMarket()}})
$('sheet').addEventListener('close',()=>{
 if($('sheet').open)return
 projectLocation()
 if($('invform'))$('sheet-body').replaceChildren()
})
init().catch(()=>{$('summary').textContent='Unable to open Find Work.';$('status').hidden=false;$('status').innerHTML='Refresh this page to try again or open <a href="/signals">Bid watch</a>.'})

setInterval(()=>{
 if(!data||!p||document.hidden)return
 if($('sheet').open){tickProject();return}
 // Reading a result or focusing a filter must not freeze its deadline clock.
 const focused=document.activeElement
 if(focused?.closest('#ready')&&!(focused.matches('select,input')||focused.id==='filters')){
  if(!rows.some(r=>r.events.some(e=>Date.parse(e.date)>now&&Date.parse(e.date)<=Date.now()))&&
     !data.publicNotices?.some(n=>n.expires>now&&n.expires<=Date.now())&&
     !data.quoteBriefs?.some(n=>n.expires>now&&n.expires<=Date.now()))return
 }
 recalc();render()
},60000)

// Public catalog refreshes have no authority over unsaved bids, workspace
// versions, profile edits or notes in the open estimate form.
let refreshing,lastPoll=Date.now()
function restoreDetail(row){
 const sheet=$('sheet'),scroll=sheet.scrollTop
 const expanded=[...sheet.querySelectorAll('details[open][id]')].map(d=>d.id)
 const inputs=[...sheet.querySelectorAll('#estimate [name],#feedback [name]')]
 const draft=inputs.map(e=>[e.form.id,e.name,e.value,e===document.activeElement,e.selectionStart])
 const previous=$('project-estimate').querySelector('select:focus')
 detail(row)
 for(const id of expanded){const el=$(id);if(el?.tagName==='DETAILS')el.open=true}
 for(const [id,key,value,focused,start] of draft){
  const el=$(id)?.elements.namedItem(key)
  if(!el||key==='sourceLine')continue
  if(el.tagName!=='SELECT'||Array.from(el.options).some(o=>o.value===value))el.value=value
  if(focused){el.focus({preventScroll:true});if(start!=null)el.setSelectionRange(start,start)}
 }
 $('estimate')?.oninput?.()
 if(previous)$('project-estimate').querySelector('select')?.focus({preventScroll:true})
 sheet.scrollTop=scroll
}
function tickProject(changed=false){
 const mount=$('sheet').open&&$('project-estimate')
 const id=mount?.dataset?.project,old=mount&&get(id)
 recalc()
 if(!mount)return
 const row=get(id)
 if(!row||!old||row.name!==old.name||row.ref!==old.ref){
  modal('Source update','This project has left the current list','<p>Verify its availability with the issuer before pricing.</p>')
  return
 }
 if(changed||row.status!==old.status||row.dateWarning!==old.dateWarning||JSON.stringify(row.events)!==JSON.stringify(old.events))restoreDetail(row)
}
async function updateMarket(force=false){
 if(!data||!p)return false
 if(refreshing)return refreshing
 if(!force&&Date.now()-lastPoll<60000)return true
 refreshing=(async()=>{
  try{
   const response=await fetch('/api/work',{cache:'no-store',headers:data.sourceVersion?{'X-Terrivant-Version':data.sourceVersion}:{},signal:AbortSignal.timeout(20000)})
   if(!response.ok)throw Error()
   const fresh=await response.json()
   lastPoll=Date.now()
   if(fresh.unchanged){
    $('fresh').textContent=data.healthy+'/'+data.sourceCount+' checks · '+short(data.at)
    $('fresh').classList.toggle('delay',!current(data.at,Date.now(),1)||data.healthy!==data.sourceCount)
    if(!current(data.at,Date.now(),1)){tickProject();render();return false}
    return true
   }
   if(!Array.isArray(fresh.rows))throw Error()
   if(fresh.owner!==data.owner||!!fresh.full!==!!data.full||!!fresh.trial!==!!data.trial){location.reload();return false}
   for(const k of ['rows','sourceVersion','at','revision','healthy','sourceCount','marketSummary','marketQuoteCount','publicNotices','quoteBriefs','count','total','history','cities','trades','sectors','regional','companyContacts'])data[k]=fresh[k]
   data.trades=tradeOptions(data)
   $('quick-city').innerHTML=options([['','All cities'],...data.cities.map(a=>[a,a])],p.city)
   $('quick-trade').innerHTML=options([['','All trades'],...data.trades.map(a=>[a,a])],p.trade)
   $('fresh').textContent=data.healthy+'/'+data.sourceCount+' checks · '+short(data.at)
   $('fresh').classList.toggle('delay',!current(data.at,Date.now(),1)||data.healthy!==data.sourceCount)
   tickProject(true);render()
   return current(data.at,Date.now(),1)
  }catch{
   $('fresh').classList.add('delay')
   $('fresh').textContent='Refresh delayed · Check the issuer'
   return false
  }
 })()
 try{return await refreshing}finally{refreshing=null}
}
setInterval(()=>{if(!document.hidden)updateMarket()},300000)
