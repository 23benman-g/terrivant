// Read-only, bounded polling. Monitor results are agency listings, never a grant of bid eligibility.
import { createHash } from 'node:crypto';

const campus = 'https://capitalstrategies.berkeley.edu/';
const district = 'https://construction-bids.ebmud.com/CurrentorFutureBid.aspx?BidMode=';
const city = 'https://berkeleyca.gov/';
const alamedaBoard = 'https://www.alamedaca.gov/BUSINESS/Bid-on-City-Contracts';
const oakland = 'https://services.arcgis.com/9tC74aDHuml0x5Yz/arcgis/rest/services/Major_Projects/FeatureServer/0/query';
const ucb = 'UC Berkeley Capital Strategies';
const ebmud = 'East Bay Municipal Utility District';
const feeds = [
  ['ccc', 'Contra Costa County plan room', 'https://www.cccplanroom.com/projects/public', 'Contra Costa County', 'Contra Costa County', planRoom],
  ['dublin', 'Dublin plan room', 'https://www.dublinplanroom.com/projects/public', 'City of Dublin', 'Dublin', planRoom],
  ['berk', 'Berkeley bid opportunities', city+'doing-business/working-city/bid-proposal-opportunities', 'City of Berkeley', 'Berkeley', berkeleyBids],
  ['alameda', 'Alameda city contracts', alamedaBoard, 'City of Alameda', 'Alameda', alameda],
  ['ucbid', 'UC Berkeley current bids', campus+'current-bids', ucb, 'Berkeley', campusBids, 'Bid notice'],
  ['ucrfq', 'UC Berkeley qualifications', campus+'rfq', ucb, 'Berkeley', campusBids, 'RFQ'],
  ['ucpre', 'UC Berkeley prequalifications', campus+'prequalifications', ucb, 'Berkeley', campusBids, 'Prequalification'],
  ['eb', 'EBMUD construction notices', district+'Current', ebmud, 'East Bay', districtBids],
  ['ebplan', 'EBMUD upcoming construction', district+'Future', ebmud, 'East Bay', districtBids],
  ['bart', 'BART upcoming public works', 'https://www.bart.gov/about/business/procurement/lookahead', 'BART', 'East Bay', rail],
  ['overaa', 'Overaa bidding schedule', 'https://www.overaa.com/subcontractors/bidding-opportunities/', 'Overaa Construction', '', contractors],
  ['baycities', 'Bay Cities bid room', 'https://www.baycities.us/bid-room/', 'Bay Cities Paving & Grading', '', contractors],
  ['finishpack', 'Trade package watch · published notice', 'https://www.constructionbidsource.com/state/california/county/alameda/852571', 'County of Alameda', 'Oakland', tradePackage],
  ['oak', 'Oakland major development map', 'https://www.oaklandca.gov/Planning-Building/Major-Development-Projects', 'City of Oakland', 'Oakland', oaklandPlans],
  ['berkplan', 'Berkeley capital projects', city+'your-government/our-work/capital-projects', 'City of Berkeley', 'Berkeley', berkeleyPlans],
].map(([key,name,url,agency,city,parse,stage])=>({key,name,url,agency,city,parse,stage}));

export const sourceCount=feeds.length;
export const monitorEdition=4;

const pacific = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles',dateStyle:'short',timeStyle:'medium'});
const day = ms=>pacific.format(ms).slice(0,10);
const pad = n=>String(n).padStart(2,'0');
const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

// Accept a single published Pacific wall time only. Round-trip both offsets to reject
// DST gaps and ambiguous fall-back times, and reject invalid calendar dates.
export function localDate(input) {
  const m = input.match(/\b(?:(\d{1,2})\/(\d{1,2})\/(20\d\d|\d\d)|([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(20\d\d))\b/i);
  if (!m) return {};
  const month = m[1] ? +m[1] : months.indexOf(m[4].toLowerCase().slice(0,3))+1;
  const year = +(m[3]||m[6]) % 100 + 2000;
  const date = year+'-'+pad(month)+'-'+pad(+(m[2]||m[5]));
  const check = Date.parse(date+'T00:00:00Z');
  if (!month || !isFinite(check) || new Date(check).toISOString().slice(0,10)!==date) return {};
  const time = input.slice(m.index + m[0].length).trim().match(/^(?:,|\-|@|by|at)?\s*(\d{1,2}):([0-5]\d)\s*([ap])\.?m\.?(?:\s*p[ds]?t)?$/i);
  if (!time || +time[1]<1 || +time[1]>12) return {date};
  const hour = +time[1]%12 + (/p/i.test(time[3])?12:0);
  const wall = date+'T'+pad(hour)+':'+time[2]+':00';
  const candidates = ['-07:00','-08:00'].map(zone=>wall+zone)
    .filter(iso=>pacific.format(Date.parse(iso)).replace(' ','T')===wall);
  return {date, deadline:candidates.length===1?candidates[0]:''};
}

function text(html='') {
  const entities={amp:'&',apos:"'",quot:'"',nbsp:' ',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”'};
  return String(html || '').replace(/<!--[\s\S]*?-->|<[^>]*>/g,' ')
    .replace(/&(#x[\da-f]+|#\d+|\w+);/ig,(all,k)=>{
      if(k[0]!=='#')return entities[k]??' ';
      const n=parseInt(k.slice(k[1]==='x'?2:1),k[1]==='x'?16:10);
      return n>31 && n<=0x10ffff && !(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):' ';
    }).replace(/[<>\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
}
const clip=(s,n)=>s.length>n?s.slice(0,n-1).trimEnd()+'…':s;
function rows(html) {
  return [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>
    [...m[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(x=>x[1]));
}
function link(html,base) {
  const m=html.match(/\bhref=["']([^"']+)["']/i);
  if(!m)return '';
  try{
    const u=new URL(text(m[1]),base);
    return u.origin===new URL(base).origin && !u.username && !u.password && u.href.length<1400 ? u.href:'';
  }catch{return '';}
}
const local=/\b(?:Alameda|Albany|Alamo|Antioch|Bay Point|Berkeley|Brentwood|Castro Valley|Clayton|Concord|Danville|Dublin|El Cerrito|El Sobrante|Emeryville|Fremont|Hayward|Hercules|Lafayette|Livermore|Martinez|Moraga|Newark|Oakland|Oakley|Orinda|Piedmont|Pinole|Pittsburg|Pleasant Hill|Pleasanton|Richmond|San Leandro|San Lorenzo|San Pablo|San Ramon|Union City|Walnut Creek)\b/ig;
function locations(s) {
  return [...new Set(s.match(local)||[])].slice(0,3).map(x=>x.toLowerCase().replace(/\b\w/g,k=>k.toUpperCase())).join(' / ');
}
function trade(s) {
  const trades=[
    [/waterproof|roofing/i,'Roofing & waterproofing'],
    [/hvac|cooling|mechanical|ventilation|chiller/i,'HVAC'],
    [/electri|lighting|power|generator|\bLED\b|wiring/i,'Electrical'],
    [/sewer|water|piping|drain|sedimentation|reservoir|meters|effluent/i,'Water & utilities'],
    [/curb|sidewalk|concrete|ramp/i,'Concrete'],
    [/pavement|road|bike|bicycle|crossing|intersection|marking|grating|boulevard|transit|street|asphalt|transportation|hwy/i,'Civil'],
    [/landscap|playground|park\b|vegetation/i,'Landscaping'],
    [/paint/i,'Painting'],[/elevator/i,'Elevators'],
    [/security|access control/i,'Security'],[/plumb|restroom/i,'Plumbing'],
    [/survey|construction management|engineer/i,'Professional services']
  ];
  return trades.find(([re])=>re.test(s))?.[1]||'General construction';
}
const closed = /\b(?:cancel(?:l)?ed|withdrawn|closed|awarded|on hold|postponed|bid results|rejected|rescheduled|suspended)\b/i;
function requireShape(ok){ if(!ok)throw Error('Source format changed or unavailable'); }
function record(ctx, data) {
  const {key,name,url,city,agency,stage,now} = ctx;
  const id = key+'-'+createHash('sha256').update(data.uid||data.ref||data.title).digest('hex').slice(0,20);
  if(!data.title || (data.deadline && !(Date.parse(data.deadline)>now)))return null;
  return {
    id,title:clip(data.title,220),city:data.city||city,stage:data.stage||stage||'Bid notice',source:name,
    url:data.url||url,deadline:data.deadline||'',listedDate:data.listedDate||'',summary:clip(data.summary||'',500),
    agency,trade:trade(data.title+' '+(data.scope||'')),ref:data.ref||''
  };
}
function dated(ctx,data,raw) {
  const {date,deadline}=localDate(raw);
  if (!date || (!deadline && date<=day(ctx.now))) return null;
  if (!deadline) data.summary+=' Listed date '+date+'. Confirm the exact time with the issuer.';
  return record(ctx,{...data,deadline,listedDate:deadline?'':date});
}

function planRoom(html,ctx) {
  const links=[...html.matchAll(/<a\b[^>]*class="project-row\b[^"]*"[^>]*>[\s\S]*?<\/a>/ig)];
  requireShape(links.length || /no (?:public )?projects (?:are |found|available)/i.test(html));
  return links.flatMap(([a])=>{
    if(!/notification bidding\b/i.test(a))return [];
    const field=k=>text(a.match(new RegExp('<div class="'+k+'(?: [^"]*)?">([\\s\\S]*?)</div>','i'))?.[1]);
    const title=field('name'),url=link(a,ctx.url),due=field('bid-date');
    requireShape(title && url && due);
    if(closed.test(title)) return [];
    const prebid=a.match(/Prebid:\s*([^"\n\r]+)/i)?.[1];
    const walk=prebid && localDate(prebid).deadline;
    const summary=(walk?(Date.parse(walk)>ctx.now?'Pre-bid meeting '+text(prebid)+' PT. Confirm attendance requirements. ':'The listed pre-bid date has passed. Confirm eligibility before quoting. '):'')+field('description');
    return dated(ctx,{uid:url,title,url,city:locations(field('location')),stage:/\bRFQ\b/.test(title)?'RFQ':'Bid notice',summary},due);
  });
}
// Track this specific public invitation. A matching date in two fields is not
// enough to settle conflicting times. Never scrape gated contact details.
const packageMirror='https://login.onlineplanservice.com/ca/projects/preview/advertisement-only-african-american-wellness-hub-aawh-bid-package-004-interior-and-exterior-finishes-oakland-sub-bids-only-oakland-2953062spoc';
function packageReview(now,raw=process.env.TV_PACKAGE_REVIEW_1){
  try {
    const p=JSON.parse(raw||'null');
    if(!p||!Number.isFinite(Date.parse(p.reviewedAt))||Date.parse(p.reviewedAt)>now||!Array.isArray(p.contacts)||p.contacts.length>4)return null;
    for(const k of ['opens','bodyDeadline','headingDeadline'])if(!/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d-0[78]:00$/.test(p[k])||!Number.isFinite(Date.parse(p[k])))return null;
    if(Date.parse(p.opens)>=Date.parse(p.bodyDeadline))return null;
    if(!p.contacts.every(c=>typeof c.person==='string'&&/^[A-Za-z '-]{2,65}$/.test(c.person)&&/^[A-Za-z0-9._+-]+@suffolk\.com$/i.test(c.email)&&/^[0-9 ()+.-]{7,22}$/.test(c.phone)))return null;
    return p;
  }catch{return null}
}
function packageContacts(names,ctx,review){
  const contactSource='https://govtribe.com/opportunity/state-local-contract-opportunity/african-american-wellness-hub-aawh-bid-package-001-demolition-abatement-226032';
  return names.map(person=>{
    const c=review?.contacts.find(c=>c.person===person);
    return {name:'Suffolk Construction',person,role:'Named bidder-list contact',source:ctx.url,contactSource:c?contactSource:ctx.url,
      ...(c?{phone:c.phone,email:c.email,listed:day(Date.parse(review.reviewedAt))}:{}),
      note:'Contact details as published; ask for the current BuildingConnected invitation.'};
  });
}
const packageAward='https://www.alamedacountyca.gov/board/bos_calendar/documents/DocsAgendaReg_09_15_26/GENERAL%20ADMINISTRATION/Regular%20Calendar/GSA_410838.pdf#page=5';
const packageSummary='Package 004: interior and exterior finishes. Submit through BuildingConnected. Ask listed contacts for inclusion in the bidder list. Prevailing wage requirements apply.';
export function packageFallback(ctx,body,review){
  if(!review)return [];
  const title='African American Wellness Hub (AAWH), Bid Package #004 - Interior and Exterior Finishes, Oakland, CA';
  const date=review.bodyDeadline.slice(0,10);
  if(date<day(ctx.now))return [];
  let corroborated=false;
  if(body){
    const header=text(body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]);
    requireShape(/African American Wellness Hub.*Bid Package #004.*Interior and Exterior Finishes.*Sub-Bids Only/i.test(header));
    const status=text(body.match(/<dt>\s*Status\s*<\/dt>\s*<dd>([\s\S]*?)<\/dd>/i)?.[1]);
    requireShape(status);
    if(status!=='Bidding')return [];
    const listed=body.match(/<dt>\s*Bid Date\s*<\/dt>\s*<dd>\s*<time datetime="(20\d\d-\d\d-\d\d)">/i)?.[1];
    requireShape(listed);
    if(listed!==date)throw Error('Source format changed or unavailable');
    corroborated=true;
  }
  const rec=record(ctx,{title,ref:'226032',uid:'226032-004',stage:'Trade package',listedDate:date,
    summary:packageSummary+' Closing time conflicts in original notice. '+(corroborated?'Builders Exchange confirms the listed date, not the time.':'Original and alternate sources unavailable; prior manual review only.')});
  return [{...rec,trade:'Interior & exterior finishes',manualOnly:!corroborated,reviewedAt:review.reviewedAt,package:{
    opens:review.opens,bodyDeadline:review.bodyDeadline,headingDeadline:review.headingDeadline,conflict:true,listedDate:date,
    contacts:packageContacts(review.contacts.map(c=>c.person),ctx,review),firm:'Suffolk Construction',award:packageAward,portal:'BuildingConnected',
    alternate:packageMirror,corroborated,reviewedAt:review.reviewedAt
  }}];
}
function tradePackage(html,ctx) {
  const header=text(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]);
  requireShape(/African American Wellness Hub.*Bid Package #004.*Interior and Exterior Finishes/i.test(header));
  if(/This posting has been archived|This (?:bid|bid notice|posting|solicitation) (?:has been|is) (?:cancelled|canceled|withdrawn|closed)/i.test(text(html))||closed.test(header))return [];
  const field=k=>text(html.match(new RegExp('<dt\\b[^>]*>\\s*'+k+'\\s*</dt>\\s*<dd\\b[^>]*>([\\s\\S]*?)</dd>','i'))?.[1]);
  const ref=field('Owner Reference'),owner=field('Owner');
  requireShape(ref==='226032'&&/County of Alameda/i.test(owner));
  const description=text(html.match(/<div\b[^>]*class="[^"]*\brich-description\b[^"]*"[^>]*>([\s\S]*?)<\/div>/i)?.[1]);
  const announcement=description.match(/Public Bidding for Bid Package #004[^.]*?will OPEN on (?:\w+,\s*)?(.+?) and will close on (?:\w+,\s*)?(.+?) through BuildingConnected/i);
  requireShape(announcement);
  const normalize=s=>s.replace(/(\d)(?:st|nd|rd|th)\b/gi,'$1');
  const opens=localDate(normalize(announcement[1])),body=localDate(normalize(announcement[2])),heading=localDate(field('Bid Date'));
  requireShape(opens.deadline&&body.deadline&&heading.deadline&&Date.parse(opens.deadline)<Date.parse(body.deadline));
  // Do not show a fixed deadline or calendar event while the two public
  // date/time fields disagree, including after any addendum changes them.
  const conflict=Date.parse(body.deadline)!==Date.parse(heading.deadline);
  const listedDate=body.date>heading.date?body.date:heading.date;
  if(listedDate<day(ctx.now)||(!conflict&&Date.parse(body.deadline)<=ctx.now))return [];
  const names=description.match(/please contact ([A-Za-z][A-Za-z '-]{1,65})\s*\([^)]*\)\s*or\s*([A-Za-z][A-Za-z '-]{1,65})\s*\(/i)?.slice(1).map(s=>s.trim())||[];
  const review=packageReview(ctx.now);
  const contacts=packageContacts(names,ctx,review);
  const summary='Package 004: interior and exterior finishes. Submit through BuildingConnected. '+(conflict?'The notice lists different closing times; confirm the current addendum. ':'')+'Ask listed contacts for inclusion in the bidder list. Prevailing wage requirements apply.';
  const item=record(ctx,{title:header,ref,stage:'Trade package',uid:ref+'-004',deadline:conflict?'':body.deadline,listedDate,summary});
  return item?[{...item,trade:'Interior & exterior finishes',package:{opens:opens.deadline,bodyDeadline:body.deadline,headingDeadline:heading.deadline,conflict,listedDate,contacts,firm:'Suffolk Construction',award:packageAward,portal:'BuildingConnected',alternate:packageMirror,reviewedAt:review?.reviewedAt}}]:[];
}
function campusBids(html,ctx) {
  const list=rows(html);
  requireShape(list.some(r=>r.length>=3 && text(r[2])==='Due' && text(r[0])==='Project Name'));
  return list.flatMap(r=>{
    if(r.length<3||closed.test(text(r[0]))||/<(?:del|strike|s)\b/i.test(r.join('')))return [];
    if(r[3] && !/^To Be Announced$|^TBD$|^$/i.test(text(r[3])))return [];
    const title=text(r[0].split(/<ul\b/i)[0]).replace(/\(link is external\)/ig,'')
      .replace('Memiorial Stadium','Memorial Stadium').replace('Economics Comple x','Economics Complex').trim();
    const ref=text(r[1].replace(/<br\s*\/?\s*>/ig,' / '));
    if(!/\d/.test(ref)||!title)return [];
    const summary='Campus reference '+ref+'. Check the campus documents for prequalification, mandatory meetings and addenda.';
    return dated(ctx,{uid:ref+'|'+title,title,ref,city:/Emeryville/i.test(title)?'Emeryville':'Berkeley',summary},text(r[2]));
  });
}
function berkeleyBids(html,ctx) {
  requireShape(/view-field-due-date-table-column/.test(html)||/no (?:open|current) (?:bids|opportunities)/i.test(text(html)));
  return rows(html).flatMap(r=>{
    if(r.length<3)return [];
    const title=text(r[0]),ref=text(r[1]),url=link(r[0],ctx.url);
    if(!url || closed.test(title) || !/improvement|construction|repair|maintenance|building|engineer|roof|marking|installation|paving|demolition|renovation|landscap|electrical|hvac|plumbing|construction|design|retrofit|sewer|concrete/i.test(title))return [];
    const raw=r[2].match(/datetime="(20\d\d-\d\d-\d\dT\d\d:\d\d:00Z)"/)?.[1];
    const date=localDate(text(r[2])).date;
    const iso=raw&&isFinite(Date.parse(raw))&&pacific.format(Date.parse(raw));
    // The date field and description conflict on the thermoplastic marking notice.
    const deadline=iso && iso.startsWith(date) && ref!=='26-11796-C' ?
      iso.replace(' ','T')+(Date.parse(iso.replace(' ','T')+'-07:00')===Date.parse(raw)?'-07:00':'-08:00'):'';
    if(!date || (!deadline && date<=day(ctx.now)))return [];
    const summary='Specification '+ref+'. '+(deadline?'Check the city notice for licensing, questions and addenda.':
      'Check the posted deadline and all addenda before quoting. The exact cutoff needs review.');
    return record(ctx,{title,ref,url,deadline,listedDate:deadline?'':date,summary});
  });
}
function alameda(html,ctx) {
  const list=rows(html);
  requireShape(list.some(r=>text(r[1])==='Deadline'));
  return list.flatMap(r=>{
    if(r.length!==2||/<(?:del|strike|s)\b/i.test(r.join('')))return [];
    const title=text(r[0]),url=link(r[0],ctx.url);
    if(!url || closed.test(title)||!/(?:maintenance|repair|improve|design|engineer|construct|plumb|renovation|roof|electri|handyman|installation|upgrade|landscap|painting|retrofit|inspection|sewer|asphalt|demolition|mechanical|sprinkler)/i.test(title))return [];
    return dated(ctx,{uid:url,title,url,stage:'RFP',summary:'City solicitation. Confirm proposal requirements and posted revisions before pricing.'},text(r[1]));
  });
}
function districtBids(html,ctx) {
  const future=ctx.key==='ebplan';
  const list=rows(html);
  requireShape(list.some(r=>text(r[3])===(future?'Anticipated Advertise Date':'Bid Opening Date')));
  return list.flatMap(r=>{
    if(r.length!==4||closed.test(text(r[3])))return [];
    const [title,ref,estimate,when]=r.map(text);
    const date=localDate(when).date;
    if(!date||date<=day(ctx.now)||/Pardee|Camanche|Mokelumne|Stockton|Lodi|Amador|Calaveras|San Joaquin/i.test(title))return [];
    const summary='Specification '+ref+'. '+(estimate.startsWith('$')?'Estimate '+estimate+'. ':'')+
      (future?'Anticipated advertisement '+date+'. This is a forecast.':'Listed opening '+date+'. Verify the actual submission cutoff and addenda with EBMUD.');
    return record(ctx,{title,ref,listedDate:date,stage:future?'Forecast':/prequalification/i.test(title)?'Prequalification':'Bid notice',summary});
  });
}
function rail(html,ctx) {
  requireShape(/PUBLIC WORKS CONTRACTS \(CONSTRUCTION\)/i.test(html));
  let section='';
  return rows(html).flatMap(row=>{
    const r=row.map(text);
    if(r.length===1)section='';
    if(r[0]==='Contract Number'&&r[2]==='Projected Advertisement'){section='forecast';return [];}
    if(r[0]==='Project Name'&&r[1]==='Contract Description'){section='project';return [];}
    if(!section || (section==='forecast'?r.length!==5:r.length!==3))return [];
    const forecast=section==='forecast',title=forecast?r[1]:r[0];
    const city=locations(title) || (/Lake Merritt|MacArthur Underpass/i.test(title)?'Oakland':'');
    if(!city || closed.test(title))return [];
    const summary=(forecast?'Contract '+r[0]+'. Projected advertisement '+r[2]+'. ':r[1]+' ')+'Estimated value '+r.at(-1)+'. Confirm timing with BART.';
    return record(ctx,{title,ref:forecast?r[0]:'',city,stage:'Forecast',summary});
  });
}
function contractors(html,ctx) {
  const overaa=ctx.key==='overaa';
  requireShape((overaa?/subcontractor-bid-list/i:/<th[^>]*>Bid Time<\/th>/i).test(html));
  return rows(html).flatMap(r=>{
    if(r.length!==(overaa?6:3))return [];
    const title=text(overaa?r[0]:r[0].match(/<strong>(.*?)<\/strong>/is)?.[1]);
    const city=locations(text(overaa?r[3]:title));
    if(!city||!title||closed.test(title))return [];
    const url=overaa?link(r[0],ctx.url):ctx.url;
    const contact=overaa?text(r[1]):text(r[0]).slice(title.length).trim();
    const summary='Prime bid schedule only. Ask the contractor for trade scope and its earlier quote cutoff. '+contact;
    return dated(ctx,{title,url,city,stage:'Prime bid date',summary},overaa?text(r[4]):text(r[1])+' '+text(r[2]));
  });
}
function oaklandPlans(body,ctx) {
  const data=JSON.parse(body);
  requireShape(Array.isArray(data.features)&&!data.exceededTransferLimit);
  return data.features.flatMap(({attributes:a})=>{
    const ref=text(a.USER_Recor),status=text(a.USER_Statu),address=text(a.USER_Addre),scope=text(a.USER_Rec_1);
    const when=a.USER_Sta_1;
    if(!ref || !address || !Number.isFinite(when) || !/^(Under Review|Assigned|Approved|Approved-Pending Appeal|Submitted|In Review)$/i.test(status))return [];
    if(when>ctx.now || when<ctx.now-365*86400000)return [];
    const summary=ref+' · '+status+' as of '+new Date(when).toISOString().slice(0,10)+'. '+scope;
    return record(ctx,{title:address,ref,stage:'Planning',scope,summary});
  });
}
function berkeleyPlans(html,ctx) {
  requireShape(/view-field-phase-table-column/.test(html));
  return rows(html).flatMap(r=>{
    if(r.length!==3)return [];
    const [title,scope,stage]=r.map(text),url=link(r[0],ctx.url);
    if(!url||!/^(Planning|Design|Construction|Pre-Construction)$/i.test(stage))return [];
    return record(ctx,{uid:url,title,url,stage,scope,summary:scope+' project. City phase listed as '+stage.toLowerCase()+'. Review the project page for scope and schedule.'});
  });
}

export function parseFeed(key,body,now=Date.now()) {
  const feed=feeds.find(x=>x.key===key);
  if(!feed)throw Error('Unknown source');
  const result=feed.parse(body,{...feed,now}).filter(Boolean);
  return [...new Map(result.map(r=>[r.id,r])).values()];
}

async function read(url,request,signal) {
  const headers={Accept:'text/html,application/json'};
  if(url.startsWith(alamedaBoard))headers['User-Agent']='Terrivant/1.0 (+https://terrivant.vercel.app/signals)';
  const res=await request(url,{signal,redirect:'error',headers});
  if(!res.ok)throw Error('HTTP '+res.status);
  const chunks=[];let size=0;
  for await(const chunk of res.body){
    if((size+=chunk.length)>2500000) throw Error('Response too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}
// The city publishes a "Proposal Due Date" panel on each RFP. If the index
// is unavailable, check only known public notices on that same official site.
// A detail page can refresh a deadline but cannot prove discovery is healthy.
async function checkAlamedaNotices(feed,previous,now,request,signal) {
  const candidates=previous.filter(r=>r.source===feed.name&&r.stage==='RFP'&&
    r.url?.startsWith(alamedaBoard+'/')&&/^[a-zA-Z0-9_-]{1,220}$/.test(r.url.slice(alamedaBoard.length+1))&&
    (!r.deadline||Date.parse(r.deadline)>now-86400000)).slice(0,6);
  const results=await Promise.all(candidates.map(async row=>{
    try{
      const page=await read(row.url,request,signal);
      const header=text(page.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]);
      if(!header||closed.test(header)||!/^Request for Proposals?\b/i.test(header))return;
      const canonical=page.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i)?.[1];
      if(canonical!==row.url)return;
      const panels=[...page.matchAll(/<h2\b[^>]*>\s*Proposal Due Date\s*<\/h2>([\s\S]{1,800}?)<\/div>/ig)];
      if(panels.length!==1||/<(?:del|strike|s)\b/i.test(panels[0][1]))return;
      const due=text(panels[0][1]).replace(/^Proposal Due Date\s+/i,'');
      const {deadline}=localDate(due);
      if(!deadline||Date.parse(deadline)<=now)return;
      const item=record({...feed,now},{uid:row.url,title:row.title,url:row.url,stage:'RFP',deadline,summary:row.summary});
      if(item?.id===row.id)return {...item,detailOnly:true};
    }catch{ /* Leave the original record stale when a notice cannot be verified. */ }
  }));
  return results.filter(Boolean);
}
async function poll(feed,now,request,signal,previous) {
  const {key,name,url}=feed;
  try {
    const source=key!=='oak'?url:oakland+'?'+new URLSearchParams({
      where:"USER_Sta_1 >= DATE '"+new Date(now-365*86400000).toISOString().slice(0,10)+"'",
      outFields:'USER_Recor,USER_Rec_1,USER_Statu,USER_Sta_1,USER_Addre',
      returnGeometry:'false',orderByFields:'USER_Sta_1 DESC',resultRecordCount:'500',f:'json'
    });
    const body=await read(source,request,signal);
    let records=parseFeed(key,body,now);
    if(key==='berkplan') {
      const last=Number(body.match(/href="\?page=(\d+)"\s+title="Go to last page"/i)?.[1]||0);
      requireShape(last<=15 && (last || !/Go to next page/i.test(body)));
      for(let i=1;i<=last;i+=3){
        const pages=await Promise.all(Array.from({length:Math.min(3,last-i+1)},async(_,n)=>{
          const page=await read(url+'?page='+(i+n),request,signal);
          requireShape(page.includes('href="?page='+(i+n)+'" title="Current page"'));
          return parseFeed(key,page,now);
        }));
        records.push(...pages.flat());
      }
    }
    records=[...new Map(records.map(r=>[r.id,r])).values()];
    return {source:{name,url,ok:true,count:records.length,error:''},records};
  }catch(e) {
    const error=signal.aborted?'Source timeout':/^(?:HTTP \d{3}|Source format changed or unavailable|Response too large)$/.test(e.message)?e.message:'Source unavailable';
    if(key==='finishpack'){
      const review=packageReview(now);
      if(review){
        try{
          const body=await read(packageMirror,request,signal);
          const records=packageFallback({...feed,now},body,review);
          return {source:{name,url:packageMirror,ok:true,count:records.length,error:'Original notice unavailable; alternate date/status checked'},records};
        }catch{
          const records=packageFallback({...feed,now},null,review);
          return {source:{name,url,ok:false,count:records.length,error:error+' · manual review retained'},records};
        }
      }
    }
    if(key==='alameda'&&!signal.aborted&&error!=='HTTP 429'){
      const records=await checkAlamedaNotices(feed,previous,now,request,signal);
      if(records.length){
        const note=records.length===1?'1 notice checked individually':records.length+' notices checked individually';
        return {source:{name,url,ok:false,count:records.length,error:error+' · '+note},records};
      }
    }
    return {source:{name,url,ok:false,count:0,error},records:[]};
  }
}
export async function monitor({request=fetch,now=Date.now(),timeoutMs=24000,previous=[]}={}) {
  const signal=AbortSignal.timeout(timeoutMs);
  const results=await Promise.all(feeds.map(feed=>poll(feed,now,request,signal,previous)));
  return {sources:results.map(x=>x.source),records:results.flatMap(x=>x.records)};
}
