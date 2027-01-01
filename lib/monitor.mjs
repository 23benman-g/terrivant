// Read-only, bounded polling. Monitor results are agency listings, never a grant of bid eligibility.
import { createHash } from 'node:crypto';
import {invitationReview,checkRevisions,exchangeReview,planRegister,reportedCount} from './revision-check.mjs'

import {cityForBid,publishedJob,extraScope} from './regional-bids.mjs'
import {findCity} from '../public/markets.js'
import {norrisEvidence,reconcileNorris,notice as norrisNotice,countyNotice} from './norris-bids.mjs'
import {mhIndex,mhSchedule} from './mch-calendar.mjs'
import {ericksonTrades,ericksonEvidence,reconcileErickson} from './erickson-room.mjs'
import {ucsfOwners,ucsfTrades,ucsfEvidence,reconcileUcsf,ucsfDocument} from './ucsf-bids.mjs'
import {extraFeeds} from './extra-feeds.mjs'
import {crosschecks,reconcileOwners} from './issuer-crosscheck.mjs'
import {areaFeeds,countyFeeds,regionalListing} from './area-boards.mjs'
import {scheduleEvidence} from './schedule-evidence.mjs'
import {primeFeeds} from './prime-feeds.mjs'
import {adFeeds,conQuestOpening} from './trade-ads.mjs'
import {bayEvidence,discoverBayAds,reconcileBayAds} from './bay-ads.mjs'
import {bayProjects,marinIndex,sfTeams} from './bay-projects.mjs'
import {bayRoomFeeds,bayRoomOutreach,checkKenwood,reconcileBayRooms} from './bay-rooms.mjs'
import {northContractors,northContractorEvidence,reconcileNorthContractors,northContactDetails} from './north-contractors.mjs'
import {northPlans,northSeed} from './north-plans.mjs'
import {northTrades,northEvidence,northRooms,northSchedule,reconcileNorthTrades} from './north-trades.mjs'
import {northPublic,dedupeNorth} from './north-public.mjs'
import {campusCheck} from './campus-watch.mjs'
import {municipalChecks,municipalQueue} from './municipal.mjs'
const campus = 'https://capitalstrategies.berkeley.edu/';
const district = 'https://construction-bids.ebmud.com/CurrentorFutureBid.aspx?BidMode=';
const city = 'https://berkeleyca.gov/';
const alamedaBoard = 'https://www.alamedaca.gov/BUSINESS/Bid-on-City-Contracts';
const oakland = 'https://services.arcgis.com/9tC74aDHuml0x5Yz/arcgis/rest/services/Major_Projects/FeatureServer/0/query';
const ucb = 'UC Berkeley Capital Strategies';
const ebmud = 'East Bay Municipal Utility District';
const feeds = [
  ['overaaww','Brentwood · Overaa estimator and conference','https://www.overaa.com/subcontractor-bids/brentwood-wwtp-expansion-phase-ii-biosolids-drying-and-pyrolysis/','Overaa Construction','Brentwood',processPlant],
  ['agtrucking','Alameda GSA · rock and trucking RFQ','https://gsa.acgov.org/do-business-with-us/contracting-opportunities/current-bid/?bidid=3283','Alameda County General Services Agency','Alameda County',countyQuote],
  ['aglist','Alameda GSA · bid calendar','https://gsa.acgov.org/do-business-with-us/contracting-opportunities/','Alameda County General Services Agency','Alameda County',countyCalendar],
  ['bcbeals','Beals Martin, Inc. · public invitations','https://app.buildingconnected.com/public/54f3fa0075763607000c9745','Beals Martin, Inc.','',tradeRoom],
  ['compliance','Compliance News · trade journal','https://www.compliancenews.com/trade-journal','Compliance News','',journalIndex],
  ['bcbuildgroup','Build Group · public invitations','https://app.buildingconnected.com/public/5430e7b85cdc2e0300dd86f2','Build Group','',tradeRoom],
  ['bcamoroso','S.J. Amoroso · public invitations','https://app.buildingconnected.com/public/5549ad841c9ba80b008671e3','S.J. Amoroso Construction Co., LLC','',tradeRoom],
  ['bccreekside','Creekside Builders · public invitations','https://app.buildingconnected.com/public/5cf5604be4e52b001881cdc9','Creekside Builders','',tradeRoom],
  ['abide','Abide Builders · current bid list','https://abidebuilders.com/bidding/','Abide Builders','',leadTime],
  ['diede','Diede Construction · currently bidding','https://www.diedeconstruction.com/bidding/','Diede Construction','',leadTime],
  ['sbeindex','Small Business Exchange · subcontract requests','https://www.sbeinc.com/advertising/sub_bid_requests.cfm','Small Business Exchange','',subBidIndex],
  ['rados2182','EBMUD 2182 · Rados pricing request','https://www.sbeinc.com/advertising/cms.cfm?fuseaction=classified.detail&classifiedID=67947&pageID=52','Steve P. Rados, Inc.','East Bay',radosRequest],
  ['wickterm','Brookside · pricing instructions','https://www.sbeinc.com/advertising/cms.cfm?fuseaction=classified.detail&classifiedID=67980&pageID=52','Wickman Development & Construction','Richmond',shelterAd],
  ['bcbhm','BHM Construction · public invitations','https://app.buildingconnected.com/public/57ee7fc7a731980f0010956e','BHM Construction','',tradeRoom],
  ['bcplant','Plant Construction Company, L.P. · public invitations','https://app.buildingconnected.com/public/5627f791eb187c0700da7194','Plant Construction Company, L.P.','',tradeRoom],
  ['bcnibbi','Nibbi Brothers · public invitations','https://app.buildingconnected.com/public/5430e7b45cdc2e0300dd8318','Nibbi Brothers','',tradeRoom],
  ['bcquiring','Quiring General, LLC · public invitations','https://app.buildingconnected.com/public/564e0cb05820ee0a0051a133','Quiring General, LLC','',tradeRoom],
  ['bcdome','Dome Construction · public invitations','https://app.buildingconnected.com/public/5430e7ac5cdc2e0300dd7ad6','Dome Construction','',tradeRoom],
  ['bcgranite','Granite Construction Company · public invitations','https://app.buildingconnected.com/public/5430e7c95cdc2e0300dd96b4','Granite Construction Company','',tradeRoom],
  ['bcsuffolk','Suffolk Construction Company, Inc. · public invitations','https://app.buildingconnected.com/public/575ae0cb7ab9840f00ab9230','Suffolk Construction Company, Inc.','',tradeRoom],
  ['bcbnb','BNBuilders, Inc. · public invitations','https://app.buildingconnected.com/public/574e05f230a3c20a004957f5','BNBuilders, Inc.','',tradeRoom],
  ['bccore','CORE Construction · public invitations','https://app.buildingconnected.com/public/54af03498f1df60500ac6842','CORE Construction','',tradeRoom],
  ['bcatkinson','Guy F. Atkinson Construction, LLC · public invitations','https://app.buildingconnected.com/public/57352fafdf83a80a00578625','Guy F. Atkinson Construction, LLC','',tradeRoom],
  ['bcxl','XL Construction · public invitations','https://app.buildingconnected.com/public/5430e7ae5cdc2e0300dd7c7e','XL Construction','',tradeRoom],
  ['bclevel','Level 10 Construction · public invitations','https://app.buildingconnected.com/public/5430e7de5cdc2e0300ddac21','Level 10 Construction','',tradeRoom],
  ['bcskanska','Skanska USA Civil · public invitations','https://app.buildingconnected.com/public/59b1c0096ab4570007e09292','Skanska USA Civil','',tradeRoom],
  ['bcbay','Bay Cities · contractor invitations','https://app.buildingconnected.com/public/5430e7be5cdc2e0300dd8cb7','Bay Cities Paving & Grading, Inc.','',bayQuotes],
  ['dbeoutreach','DBE Journal · subcontractor outreach','https://www.dbejournal.com/','DBE Journal','',dbeOutreach],
  ['subnet','SBA SUBNet · California subcontracting opportunities','https://legacy.sba.gov/federal-contracting/contracting-guide/prime-subcontracting/subcontracting-opportunities?state=CA','SBA SUBNet','',subnet],
  ['abrail','A&B · Dublin / Pleasanton trade request','https://www.dbegoodfaith.com/item.php?ad_adid=68868&item_type=ads','A&B Construction','Pleasanton',abQuotes],
  ['abwater','EBMUD 2182 · trade request','https://www.dbegoodfaith.com/item.php?ad_adid=68817&item_type=ads','A&B Construction','Walnut Creek',abQuotes],
  ['dvbe','Miramonte · DVBE solicitation','https://www.compliancenews.com/trade-journal-detail/1/13659','Giant Construction, Inc.','Orinda',poolQuotes],
  ['saha','SAHA · housing in development','https://www.sahahomes.org/properties-in-development/','Satellite Affordable Housing Associates','',housing],
  ['alten','Alten Construction · trade outlook','https://docs.google.com/spreadsheets/d/1MANuJNKkrUYTtYfYCYaS819afHsH5NZSFTyIPzR7OcM/pubhtml/sheet?headers=false&gid=0','Alten Construction','',alten],
  ['bcbuhler','Buhler Commercial · public invitations','https://app.buildingconnected.com/public/59b3395c3982f00013dc8822','Buhler Commercial','',builderRoom],
  ['bccahill','Cahill Contractors LLC · public invitations','https://app.buildingconnected.com/public/5430e7b35cdc2e0300dd81eb','Cahill Contractors LLC','',builderRoom],
  ['bcclark','Clark Construction Group, LLC · public invitations','https://app.buildingconnected.com/public/5579ca47675b720a008b2c5a','Clark Construction Group, LLC','',builderRoom],
  ['bcflint','FLINT · public invitations','https://app.buildingconnected.com/public/56bcde5ca86f880a003ab19d','FLINT','',builderRoom],
  ['bcmarvin','Marvin Collins Construction · public invitations','https://app.buildingconnected.com/public/59c16aa142b64a001242cb82','Marvin Collins Construction','',builderRoom],
  ['bcmcguire','McGuire and Hester · public invitations','https://app.buildingconnected.com/public/5430e7a95cdc2e0300dd7778','McGuire and Hester','',builderRoom],
  ['bcswinerton','Swinerton Builders · public invitations','https://app.buildingconnected.com/public/565395ced928350a00e70b61','Swinerton Builders','',builderRoom],
  ['bcwebcor','Webcor · public invitations','https://app.buildingconnected.com/public/5430e7ba5cdc2e0300dd8923','Webcor','',builderRoom],
  ['bcrodan','Rodan Builders Inc. · public invitations','https://app.buildingconnected.com/public/5430e7cf5cdc2e0300dd9ceb','Rodan Builders Inc.','',builderRoom],
  ['idxala','Alameda County · plan service','https://login.onlineplanservice.com/ca/projects/bycounty/alameda','Online Plan Service','Alameda',countyIndex],
  ['idxcon','Contra Costa County · plan service','https://login.onlineplanservice.com/ca/projects/bycounty/contra-costa','Online Plan Service','Contra Costa',countyIndex],
  ['civorinda','Orinda · municipal bid postings','https://www.cityoforinda.gov/Bids.aspx','Orinda','Orinda',civic],
  ['civconcord','Concord · municipal bid postings','https://www.cityofconcord.org/Bids.aspx','Concord','Concord',civic],
  ['civdanville','Danville · municipal bid postings','https://www.danville.ca.gov/Bids.aspx','Danville','Danville',civic],
  ['civdublin','City of Dublin · municipal bid postings','https://www.dublin.ca.gov/Bids.aspx','Dublin','Dublin',civic],
  ['civelcerrito','El Cerrito · municipal bid postings','https://www.elcerrito.gov/Bids.aspx','El Cerrito','El Cerrito',civic],
  ['civmoraga','Moraga · municipal bid postings','https://www.moraga.ca.us/Bids.aspx','Moraga','Moraga',civic],
  ['bd2388','Rooftop chiller · notice','https://www.cccplanroom.com/projects/2388/details/rooftop-chiller-replacement-project-151-linus-pauling-drive','Contra Costa County','Hercules',notice],
  ['ph2388','Rooftop chiller · plan holders','https://www.cccplanroom.com/projects/2388/plan-holders/rooftop-chiller-replacement-project-151-linus-pauling-drive','Contra Costa County','Hercules',holderList],
  ['bd2386','Construction management RFQ · notice','https://www.cccplanroom.com/projects/2386/details/rfq-on-call-construction-management-services-2027-2030','Contra Costa County','Contra Costa County',notice],
  ['ph2386','Construction management RFQ · plan holders','https://www.cccplanroom.com/projects/2386/plan-holders/rfq-on-call-construction-management-services-2027-2030','Contra Costa County','Contra Costa County',holderList],
  ['bd2384','Center Avenue HVAC · notice','https://www.cccplanroom.com/projects/2384/details/hvac-replacement-597-center-ave','Contra Costa County','Martinez',notice],
  ['ph2384','Center Avenue HVAC · plan holders','https://www.cccplanroom.com/projects/2384/plan-holders/hvac-replacement-597-center-ave','Contra Costa County','Martinez',holderList],
  ['bd2381','Brookside shelters · notice','https://www.cccplanroom.com/projects/2381/details/brookside-cottages-emergency-sleeping-shelters-project-no-135-2505','Contra Costa County','Richmond',notice],
  ['ph2381','Brookside shelters · plan holders','https://www.cccplanroom.com/projects/2381/plan-holders/brookside-cottages-emergency-sleeping-shelters-project-no-135-2505','Contra Costa County','Richmond',holderList],
  ['bd2376','San Pablo Dam Road · notice','https://www.cccplanroom.com/projects/2376/details/san-pablo-dam-road-storm-drain-pavement-repair','Contra Costa County','Orinda',notice],
  ['ph2376','San Pablo Dam Road · plan holders','https://www.cccplanroom.com/projects/2376/plan-holders/san-pablo-dam-road-storm-drain-pavement-repair','Contra Costa County','Orinda',holderList],
  ['bd2382','Knightsen wetland · notice','https://www.bpxplanroom.com/projects/2382/details/rfp-construction-management-services-knightsen-wetland-restoration-phase-1-project','East Bay Regional Park District','Knightsen',notice],
  ['ph2382','Knightsen wetland · plan holders','https://www.bpxplanroom.com/projects/2382/plan-holders/rfp-construction-management-services-knightsen-wetland-restoration-phase-1-project','East Bay Regional Park District','Knightsen',holderList],
  ['bd2370','Powell Street design · notice','https://www.emeryvilleplanroom.com/projects/2370/details/rfq-powell-street-ss-main-rehab-project','City of Emeryville','Emeryville',notice],
  ['ph2370','Powell Street design · plan holders','https://www.emeryvilleplanroom.com/projects/2370/plan-holders/rfq-powell-street-ss-main-rehab-project','City of Emeryville','Emeryville',holderList],
  ['bd2389','Sewer phase 6 · notice','https://www.bpxplanroom.com/projects/2389/details/sanitary-sewer-rehabilitation-phase-6','City of Piedmont','Piedmont',notice],
  ['ph2389','Sewer phase 6 · plan holders','https://www.bpxplanroom.com/projects/2389/plan-holders/sanitary-sewer-rehabilitation-phase-6','City of Piedmont','Piedmont',holderList],
  ['ad2376','San Pablo Dam Road · addenda','https://www.cccplanroom.com/projects/2376/addenda/san-pablo-dam-road-storm-drain-pavement-repair','Contra Costa County','Orinda',planChanges],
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
  ['mhcalendar','McGuire and Hester · bid calendar',mhIndex,'McGuire and Hester','',(html,ctx)=>mhSchedule(html,ctx,record)],
  ['baycities', 'Bay Cities bid room', 'https://www.baycities.us/bid-room/', 'Bay Cities Paving & Grading', '', contractors],
  ['finishpack', 'Trade package watch · published notice', 'https://www.constructionbidsource.com/state/california/county/alameda/852571', 'County of Alameda', 'Oakland', tradePackage],
  ['oak', 'Oakland major development map', 'https://www.oaklandca.gov/Planning-Building/Major-Development-Projects', 'City of Oakland', 'Oakland', oaklandPlans],
  ['berkplan', 'Berkeley capital projects', city+'your-government/our-work/capital-projects', 'City of Berkeley', 'Berkeley', berkeleyPlans],
  ['bcgarney','Garney · public invitations','https://app.buildingconnected.com/public/547f7bd4e3bfa10500b559ad','Garney Companies, Inc.','',builderRoom],
  ['bckprs','KPRS · public invitations','https://app.buildingconnected.com/public/58ed61f3798a5a0b00ba35f6','KPRS Construction Services, LLC','',builderRoom],
  ...[...northPlans,...bayProjects].map(([key,name,url,agency,city,parse])=>[key,name,url,agency,city,northernFeed(parse,true)]),
  ...[...northPublic,...ucsfOwners].map(([key,name,url,agency,city,parse])=>[key,name,url,agency,city,northernFeed(parse,false)]),
  ...northRooms.map(r=>[...r,builderRoom]),...northEvidence,...ucsfEvidence,...ericksonEvidence,...norrisEvidence,...bayEvidence,...bayRoomOutreach,...northContractorEvidence,
  ...crosschecks,...areaFeeds(planRoom,notice,holderList),...countyFeeds(countyIndex),
  ...[...northTrades,...northContractors,...bayRoomFeeds,...adFeeds,...primeFeeds,...extraFeeds,...ucsfTrades,...ericksonTrades].map(([key,name,url,agency,city,parse])=>
   [key.toLowerCase(),name,url,agency,city,tradeNotice(parse)])
].map(([key,name,url,agency,city,parse,stage])=>({key,name,url,agency,city,parse,stage}));

export const sourceCount=feeds.length;
export const monitorEdition=36;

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
const local=/\b(?:Alameda|Albany|Alamo|Antioch|Bay Point|Berkeley|Brentwood|Castro Valley|Clayton|Concord|Danville|Dublin|El Cerrito|El Sobrante|Emeryville|Fremont|Hayward|Hercules|Knightsen|Lafayette|Livermore|Martinez|Moraga|Newark|Oakland|Oakley|Orinda|Piedmont|Pinole|Pittsburg|Pleasant Hill|Pleasanton|Richmond|San Leandro|San Lorenzo|San Pablo|San Ramon|Union City|Walnut Creek)\b/ig;
function locations(s) {
  return [...new Set(s.match(local)||[])].slice(0,3).map(x=>x.toLowerCase().replace(/\b\w/g,k=>k.toUpperCase())).join(' / ');
}
function trade(s) {
  const trades=[
    [/\bwaterproof|\broofing/i,'Roofing & waterproofing'],
    [/hvac|cooling|mechanical|ventilation|chiller/i,'HVAC'],
    [/\b(?:instrumentation (?:and|&) controls?|low[- ]voltage|building automation|SCADA|access control systems?)\b/i,'Low voltage & controls'],
    [/\b(?:electrical|electricians?|lighting|generators?|LED (?:retrofit|fixtures?|lighting)|wiring|switchgear|power (?:supply|distribution|systems?|upgrades?))\b/i,'Electrical'],
    [/\b(?:re-?striping|striping|pavement markings?)\b/i,'Striping'],
    [/\btraffic control\b/i,'Traffic control'],
    [/\b(?:asphalt paving|street paving|pavement resurfacing)\b/i,'Paving'],
    [/\bstructural steel\b/i,'Steel'],
    [/\b(?:fire sprinkler|fire suppression)\b/i,'Fire protection'],
    [/\bdemolition\b/i,'Demolition'],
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
// The project phase and agency procurement calendar have separate semantics.
// A construction or capital-plan end date can never create a price request.
function northRecord(ctx,d,planning){
 const title=clip(text(d.title),220),city=clip(text(d.city||ctx.city),90)
 if(!title||!d.uid||!city||!/^https:\/\//.test(d.url||ctx.url))return null
 const address=clip(text(d.address),210)
 const market=['south','delta','peninsula'].includes(d.market)?d.market:'north'
 const point=Number.isFinite(d.lat)&&Number.isFinite(d.lng)&&d.lat>(market==='north'?37.7:36.8)&&d.lat<39.7&&d.lng>-124&&d.lng< -121.2?[d.lat,d.lng]:null
 const listedDate=!planning&&/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(d.listedDate||'')?d.listedDate:''
 const deadline=!planning&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(d.deadline||'')&&Date.parse(d.deadline)>ctx.now?d.deadline:''
 if(!planning&&!deadline&&!(listedDate>day(ctx.now)))return null
 const phase=planning?text(d.phase)||'Project watch':''
 const stage=planning?phase:deadline?'Bid notice':'Date only'
 const summary=text(d.summary)
 const rec=record(ctx,{title,uid:String(d.uid),url:d.url||ctx.url,ref:text(d.ref),city,deadline,listedDate,stage,summary,scope:summary})
 if(!rec)return null
 const row={...rec,agency:text(d.agency)||ctx.agency,market,
  ...(address?{address}:{}),...(point?{point}:{}),...(planning?{...(market==='north'?{northPlan:true}:{}),regionalPlan:true,phase}:{ownerBid:!!deadline})}
 if(planning&&d.suggestedTrade)row.trade=d.suggestedTrade
 if(planning&&d.permit){
  row.permit=true
  row.permitDay=d.day
  row.valuation=d.value
  row.team=d.team||[]
  // A street name is not evidence of a road package.
  row.trade=trade(d.scope||'')
 }
 if(Array.isArray(d.documents))row.documents=d.documents.filter(i=>/^https:\/\//.test(i.url||'')&&i.label).slice(0,12)
 if(!planning){
  for(const k of ['addenda','eligibility','questions','walk','requiresWalk','questionsURL','meeting','estimate','disputed','disposition','attendance','revisionCheck'])if(d[k])row[k]=d[k]
 }
 return row
}
function northernFeed(parse,planning){
 return (body,ctx)=>parse(body,ctx).map(d=>northRecord(ctx,d,planning)).filter(Boolean).map(r=>planning?r:northContactDetails(r,body,ctx))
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
    if(['fairfield','davis'].includes(ctx.key)){
     if(!url.startsWith('https://www.'+ctx.key+'planroom.com/projects/')||!/^https:\/\/www\.(?:fairfield|davis)planroom\.com\/projects\/\d{1,9}\/details\/[a-z0-9-]{1,240}$/.test(url)||
      /RFP|RFQ|consulting|prequalif|engineering services|consultant/i.test(title))return []
     const item=dated(ctx,{uid:url,title,url,summary},due)
     return item?[{...item,market:findCity(ctx.city).region}]:[]
    }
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
    const item=dated(ctx,{uid:ref+'|'+title,title,ref,city:/Emeryville/i.test(title)?'Emeryville':'Berkeley',summary},text(r[2]));
    const check=item&&campusCheck(r,ctx,item.deadline)
    if(check){
      const {attachments,...revisionCheck}=check
      Object.assign(item,{documents:attachments,revisionCheck})
    }
    return item||[];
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
const metersTitle='Water Treatment Plant Effluent Meters and Large Customer Meters Improvements and Circle Regulator Replacement'
const visibleNotice=html=>html.replace(/<!--[\s\S]*?-->|<(script|style|template|s|del|strike)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
function districtBids(html,ctx) {
  const future=ctx.key==='ebplan';
  const list=rows(visibleNotice(html)),today=day(ctx.now);
  requireShape(list.some(r=>text(r[3])===(future?'Anticipated Advertise Date':'Bid Opening Date')));
  // A district opening is normally date-only. Keep spec 2182 on the
  // morning of the opening so an independently verified price can still
  // attach. A repeated spec number must not win by table order.
  const meters=list.filter(r=>text(r[1])==='2182')
  return list.flatMap(r=>{
    if(r.length!==4||closed.test(text(r[3])))return [];
    const [title,ref,estimate,when]=r.map(text);
    const date=localDate(when).date;
    const currentMeters=!future&&ref==='2182'
    if(!date||date<today||date===today&&!currentMeters||/Pardee|Camanche|Mokelumne|Stockton|Lodi|Amador|Calaveras|San Joaquin/i.test(title))return [];
    if(currentMeters&&!title)return []
    if(currentMeters&&(meters.length!==1||title!==metersTitle||
      !/^(?:(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, 20\d\d|\d{1,2}\/\d{1,2}\/20\d\d)$/.test(when))){
      return [{...record(ctx,{title,ref,listedDate:date,stage:'Check timing',summary:'Verify the current specification and bid date with EBMUD before pricing.'}),disputed:true}]
    }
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
// An estimator can confirm a quote time. The plant's prime schedule is never
// substituted for it, even when the two publications have matching times.
const plant='overaa-05424cc7847b8ac162d7'
function processPlant(html,ctx){
 const s=text(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' '))
 const title='Brentwood WWTP Expansion Phase II- Biosolids Drying and Pyrolysis'
 const match=s.match(/Owner City of Brentwood Bid Time (.*?) Description /)
 requireShape(s.includes(title)&&s.includes('City of Brentwood'))
 if(!s.includes('2251 Elkins Way')||!match||closed.test(s)||
    !s.includes('Danny Holdren 510 234-0926 dannyh@overaa.com'))return []
 const due=localDate(match[1]).deadline
 if(!due||Date.parse(due)<=ctx.now)return []
 const visit=s.includes('Tuesday, January 5, 2027 at 2:00 p.m.')&&s.includes('conference is not mandatory')
 const item=record(ctx,{title,deadline:due})
 return [{...item,joinTo:plant,walk:visit?'2027-01-05T14:00:00-08:00':'',
  estimate:s.includes('Amount $28,000,000')?'$28,000,000 · contractor listing':''}]
}
function contractors(html,ctx) {
  const overaa=ctx.key==='overaa';
  if(!overaa)html=visibleNotice(html)
  requireShape((overaa?/subcontractor-bid-list/i:/<th[^>]*>Bid Time<\/th>/i).test(html));
  const table=rows(html)
  const calendar=!overaa&&bayCalendarReady(html)
  const parsed=table.flatMap(r=>{
    if(r.length!==(overaa?6:3))return [];
    const title=text(overaa?r[0]:r[0].match(/<strong>(.*?)<\/strong>/is)?.[1]);
    const city=locations(text(overaa?r[3]:title));
    if(!city||!title||closed.test(title))return [];
    const url=overaa?link(r[0],ctx.url):ctx.url;
    const contact=overaa?text(r[1]):text(r[0]).slice(title.length).trim();
    const summary='Prime bid schedule only. Ask the contractor for trade scope and its earlier quote cutoff. '+contact;
    if(!overaa&&bayJobs.some(j=>j.calendar===title)){
      if(table.filter(v=>text(v[0]?.match(/<strong>(.*?)<\/strong>/is)?.[1])===title).length!==1)return []
      const date=text(r[1]),clock=text(r[2])
      if(/^[A-Za-z]+, [A-Za-z]+ \d{1,2}$/.test(date)){
        // This row has no year. Keep it out of the board and calendar
        // unless the linked contractor room supplies the complete date.
        const job=bayJobs.find(j=>j.calendar===title)
        if(!calendar||!contact.startsWith(job.owner+' Prime | $')||closed.test(contact)||
          !/^\d{1,2}:[0-5]\d\s*[AP]M$/i.test(clock))return []
        return [{...record(ctx,{title,url,city,summary}),joinTo:'bay-calendar',date,clock}]
      }
    }
    const entry=dated(ctx,{title,url,city,stage:'Prime bid date',summary},overaa?text(r[4]):text(r[1])+' '+text(r[2]));
    if(overaa&&entry?.id===plant&&contact.includes('Danny Holdren')&&contact.includes('dannyh@overaa.com')&&
       text(html).includes('Please submit your bids to: bids@overaa.com'))entry.estimatorList=ctx.url
    return entry
  });
  return overaa?[...parsed,...northSchedule(html,ctx)]:parsed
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

// Only the contractor's own published plan room can create a live trade cutoff.
// Only follow scope words in the contractor's own invitation. Keep the
// matched text for independent review even if it falls past the excerpt.
const scopeTerms=[
 ['Tile',/\b(?:ceramic|porcelain|quarry|mosaic|wall|floor) til(?:e|ing)\b/i],
 ['Drywall',/\b(?:drywall|gypsum board)\b/i],['Painting',/\b(?:interior |exterior )?painting\b/i],
 ['Glazing',/\b(?:glazing|storefront glass)\b/i],['Concrete',/\b(?:cast.in.place|structural|site|portland cement) concrete\b/i],
 ['Millwork & finish carpentry',/\b(?:casework|millwork|finish carpentry)\b/i],
 ['Flooring',/\b(?:flooring|resilient floors|carpeting)\b/i],['Roofing',/\b(?:roofing|roof replacement)\b/i],
 ['Doors & hardware',/\b(?:door hardware|doors and hardware|hollow metal doors)\b/i],
 ['Steel',/\b(?:reinforcing|structural) steel\b/i],['Electrical',/\b(?:electrical|lighting fixtures)\b/i],
 ['Security',/\b(?:access control|security systems?)\b/i],['Plumbing',/\bplumbing\b/i],
 ['HVAC',/\b(?:HVAC|air conditioning|mechanical ventilation)\b/i],
 ['Fire protection',/\b(?:fire suppression|fire protection|fire sprinklers?)\b/i],
 ['Paving',/\b(?:paving|asphalt pavement)\b/i],['Landscaping',/\b(?:landscaping|irrigation)\b/i],
 ['Demolition',/\b(?:selective |interior )?demolition\b/i],['Fencing',/\bfencing\b/i]
]
export function invitationScopes(text){
 const results=[]
 for(const [trade,re] of scopeTerms){
  const m=re.exec(text)
  if(m&&!/\b(?:no|excludes?|excluding|except|by others|existing|without)\b[^.;]{0,65}$/i.test(text.slice(0,m.index))&&
   !/^.{0,16}\b(?:excluded|by others|not included|under separate contract)\b/i.test(text.slice(m.index+m[0].length)))results.push({trade,term:m[0]})
 }
 return results
}
function scopes(s){
 return [...new Map([...invitationScopes(s),...extraScope(s)].map(c=>[c.trade,c])).values()]
}
// Only a reviewed subcontract invitation can enter through this adapter.
// The source parser must verify its own identity, terms and deadline.
function tradeNotice(parse){
 return (html,ctx,bytes)=>parse(html,ctx,bytes).flatMap(o=>{
  const location=findCity(o.city.split(' / ')[0])
  const link=new URL(o.url||ctx.url)
  const origins=[new URL(ctx.url).origin,'https://sfcitypartner.sfgov.org']
  const timestamp=s=>typeof s==='string'&&/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.000)?(?:Z|[+-]\d\d:\d\d)$/.test(s)&&Number.isFinite(Date.parse(s))
  const at=Date.parse(o.deadline)
  if(!timestamp(o.deadline)||at<=ctx.now||at>ctx.now+180*86400000||!o.uid||!o.rule||!o.title||!o.agency||
    !location||!origins.includes(link.origin)||link.protocol!=='https:'||link.username||link.password)return []
  const data=record(ctx,{...o,url:link.href,stage:'Trade invitation',deadline:new Date(at).toISOString()})
  if(!data)return []
  const named=scopes(o.scope||'')
  // Reviewed trade lists can explicitly request standalone concrete or tile.
  for(const [trade,re] of [['Concrete',/\bconcrete\b/i],['Tile',/\btile\b/i],['Fencing',/\bfences\b/i],['Doors & hardware',/\bdoors\b/i]]){
    const term=re.exec(o.scope)?.[0]
    if(term&&!named.some(c=>c.trade===trade))named.push({trade,term})
  }
  const scopeClues=named.filter(c=>!(/fireproofing on structural steel/i.test(o.scope)&&c.trade==='Steel'))
  const row={...data,trade:scopeClues[0]?.trade||data.trade,market:location.region,agency:o.agency,invitation:true,rule:o.rule,quoteBasis:'notice',eligibility:o.eligibility||'',scopeClues,scopeText:clip(o.scope||'',420)}
  if(['adc13713','adc13680','wahlfortuna','sbawwc'].includes(ctx.key))row.quoteBasis='lead'
  if(o.email&&/^[^\s@]+@[^\s@]+\.\w+$/.test(o.email))row.quoteEmail=o.email
  if(ctx.key==='ucdsr05'||o.priorAttendance===true)row.priorAttendance=true
  if(ctx.key==='adsfo')row.family='sfo-t3-west'
  for(const key of ['walk','questions'])if(timestamp(o[key])&&Date.parse(o[key])<at)row[key]=new Date(o[key]).toISOString()
  return [row]
 })
}
function tradeRoom(html,ctx){
 return builderRoom(html,ctx,description=>/\b(?:subcontractors?|trade partners?|sub[- ]?bids?|trade bids?|subcontractor quotes?)\b/i.test(description))
}
function builderRoom(html,ctx,accept=()=>true){
 const payload=html.match(/\bBC\.publicPage\s*=\s*(\{[^\n]*\})\s*;?\s*$/m)
 requireShape(payload)
 const d=JSON.parse(payload[1])
 requireShape(d.company?._id===ctx.url.split('/').pop()&&Array.isArray(d.projects))
 if(ctx.key==='bcbay'&&d.company.name)requireShape(/^Bay Cities Paving (?:&|and) Grading(?:,? Inc\.?)?$/i.test(text(d.company.name)))
 return d.projects.flatMap(p=>{
  const title=text(p.name),description=text(p.description)
  if(!title||closed.test(title))return []
  if(ctx.key==='bcbay'&&(p.isClosed||p.isCanceled||p.isCancelled||p.isPrivate||p.isPaused||p.isActive===false||
    p.status&&!/^(?:active|open|bidding)$/i.test(p.status)))return []
  const info=publishedJob(ctx,d.company,p,title,description,accept,localDate)
  if(!info)return []
  if(ctx.key==='bcswinerton'&&checkKenwood(info,p,d.projects,ctx.now)===false)return []
  const {city,market,deadline,walk,rule,eligibility,hold,scope,note,family}=info
  const url=ctx.url+'/projects/'+p._id
  const clues=scopes(scope)
  const evidence=[...new Set(clues.map(c=>c.trade))].join(', ')
  const summary=market==='east'?(walk?'Job walk listed. Check attendance requirements. ':'')+description:
   [note||'Invitation from '+ctx.agency+'.',evidence?'Scope mentions '+evidence+'.':'',eligibility||'Verify package scope and site access before pricing.'].filter(Boolean).join(' ')
  const item=record(ctx,{uid:p._id,title,url,city,ref:p._id==='6b18a2c4aedb2f6e3d7a662a'?'':clip(text(p.number),75),stage:hold?'Check timing':'Trade invitation',deadline:hold?'':deadline,summary,scope})
  if(!item)return []
  if(info.documents)item.documents=info.documents
  if(hold)return [{...item,summary:hold,listedDate:day(Date.parse(deadline)),disputed:true,market,trade:'General construction'}]
  const revisionCheck=invitationReview(url,description,ctx.now)
  const instructionVersion=createHash('sha256').update((description+(info.supplement||'')).replace(/\s+/g,' ').trim()).digest('hex').slice(0,24)
  const loc=p.location,geo=loc?.coords
  if(['north','south','peninsula','delta'].includes(market)&&loc?.state==='CA'&&loc.city===city&&Number.isFinite(geo?.lat)&&Number.isFinite(geo.lng)&&
    geo.lat>=36.8&&geo.lat<39.6&&geo.lng>=-123.6&&geo.lng< -121.2){
   item.point=[geo.lat,geo.lng]
   if(loc.streetNumber&&loc.streetName)item.address=clip(text(loc.streetNumber+' '+loc.streetName),160)
  }
  return [{...item,market,rule,quoteBasis:'portal',eligibility,scopeClues:clues,invitation:true,walk,instructionVersion,revisionCheck,
   ...(family==='plant-100-mcallister'?{requiresWalk:true}:{}),
   ...(family?{family}:{}),published:new Date(p.datePublished).toISOString()}]
 })
}
// These sources confirm individual contractor requests for projects already
// indexed. Keep a single project, with a separate clock and link per recipient.
const station='baycities-b92be129b5734054f64d',road='baycities-4c97e8b970587e7c2203'
const water='eb-93989d0f14e7ec638a3c',pool='bcbuhler-757d846143ada7c21cb3'
const bayJobs=[
 {parent:station,calendar:'Dublin / Pleasanton Access Improvements',owner:'BART',
  id:'6afdf2dd71ced170d6aea47b',ref:'260254',city:'Pleasanton',title:'BART - Dublin/Pleasanton Pedestrian Access'},
 {parent:road,calendar:'CDOT 04-2Y3014 Hwy 123 Berkeley & Albany',owner:'Caltrans',
  id:'6b1093ebab8e8425ec77091a',ref:'260250',city:'Berkeley',title:'CDOT 04-2Y3014 Hwy 123 Berkeley & Albany'}
]
const bayDay=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',weekday:'long',month:'long',day:'numeric'})
function bayCalendarReady(html){
 const room=feeds.find(f=>f.key==='bcbay').url
 return [...html.matchAll(/<a\b[^>]*?\shref=["']([^"']+)["'][^>]*>/gi)].some(m=>m[1]===room)&&
   /submit all quotes prior to the deadline to estimating@baycities\.us\b/i.test(text(html))
}
function resolveBayCalendar(results){
 const calendar=feeds.find(f=>f.key==='baycities'),room=feeds.find(f=>f.key==='bcbay')
 const index=results.find(r=>r.source?.name===calendar.name)
 if(!index?.records.some(r=>r.joinTo==='bay-calendar'))return results
 const prices=results.find(r=>r.source?.name===room.name)
 const records=index.records.flatMap(r=>{
  if(r.joinTo!=='bay-calendar')return [r]
  if(!index.source.ok||!prices?.source.ok||r.url!==calendar.url)return []
  const job=bayJobs.find(j=>j.parent===r.id&&j.calendar===r.title)
  const matches=prices.records.filter(q=>q.joinTo===r.id)
  if(!job||matches.length!==1)return []
  const [q]=matches,at=Date.parse(q.deadline)
  if(!q.invitation||q.agency!==room.agency||q.stale||q.disputed||q.disposition||q.addenda||q.revisionCheck?.conflict||
     q.revisionCheck?.status==='failed'||q.url!==room.url+'/projects/'+job.id||q.ref!==job.ref||
     q.title!==job.title||q.city!==job.city||!Number.isFinite(at)||bayDay.format(at)!==r.date)return []
  const [year,month,date]=day(at).split('-')
  const {deadline}=localDate(month+'/'+date+'/'+year+' '+r.clock)
  if(!deadline||Date.parse(deadline)<=at)return []
  const {joinTo,date:label,clock,...parent}=r
  return [{...parent,stage:'Prime bid date',deadline,corroborated:q.url}]
 })
 return results.map(r=>r===index?{source:{...r.source,count:records.length},records}:r)
}
function bayQuotes(html,ctx){
 const room=builderRoom(html,ctx)
 return room.flatMap(item=>{
  const match=bayJobs.find(j=>item.url===ctx.url+'/projects/'+j.id&&item.ref===j.ref&&item.city===j.city&&item.title===j.title)
  if(match)return room.filter(r=>r.url===item.url||r.ref===item.ref||r.title===item.title).length===1?[{...item,joinTo:match.parent}]:[]
  if(item.market&&item.market!=='east')return [item]
  // A new local Caltrans invitation must match the published calendar
  // by contract number, location, contractor and day before it contributes.
  const code=item.title.match(/\b(?:CDOT|Caltrans)\s+(04-[0-9A-Z]{6})\b/i)?.[1]?.toUpperCase()
  if(!code||code==='04-2Y3014'||!item.ref)return []
  return [{...item,joinTo:'caltrans-match',contract:code}]
 })
}
// An outreach ad may repeat the owner's bid date. Date-only notices are
// discoverable under Trade packages, never in the pricing calendar.
function opportunity(ctx,title,agency,city,url,listedDate){
 if(!agency||!title||!city||!url||!listedDate||listedDate<day(ctx.now)||closed.test(title))return []
 const r=record(ctx,{uid:url,title,city,url,listedDate,stage:'Sub-bids only',
  summary:agency+' published a subcontracting opportunity. Check the notice for eligibility, current scope and the time to send quotes. The listed date alone does not establish a trade cutoff.'})
 return [{...r,agency:clip(agency,150)}]
}
const dedicated=new Set(['68659','68817','68868'])
// The journal publishes a calendar date, which can be the owner's opening.
// Show the original notice without creating a contractor price or a reminder.
function journalIndex(html,ctx){
 const ads=rows(html.replace(/<!--[\s\S]*?-->/g,'')).filter(a=>a.length===4&&a[0].includes('trade-journal-detail/'))
 requireShape(ads.length&&ads.some(a=>/^[A-Z]{2} \| .+/.test(text(a[0]))&&/^\d\d \| \d\d \| \d\d$/.test(text(a[1]))))
 return ads.flatMap(cells=>{
  const [where,date,job]=cells.map(text)
  const url=link(cells[0],ctx.url)
  if(!/^https:\/\/www\.compliancenews\.com\/trade-journal-detail\/1\/\d+$/.test(url)||
    !cells.every(c=>link(c,ctx.url)===url)||url===feeds.find(f=>f.key==='dvbe').url)return []
  const place=where.match(/^CA \| ([a-z ]+)$/i)?.[1]
  const parts=date.match(/^(\d\d) \| (\d\d) \| (\d\d)$/)
  const name=job.split(' | ')
  if(!place||locations(place).toLowerCase()!==place.toLowerCase()||!parts||name.length!==2||closed.test(job))return []
  const listed=localDate(parts[1]+'/'+parts[2]+'/20'+parts[3]).date
  if(!listed||Date.parse(listed)>ctx.now+366*86400000)return []
  return opportunity(ctx,name[1],name[0],locations(place),url,listed)
 })
}
function dbeOutreach(html,ctx){
 const ads=[...html.matchAll(/<a\b[^>]*\bhref=["']https:\/\/(?:www\.)?dbejournal\.com\/index\.php\?show_ad=(\d+)["'][^>]*>([\s\S]*?)<\/a>/gi)]
 requireShape(ads.length&&ads.some(([,id,ad])=>/Bid Date & Time/i.test(text(ad))&&/Project Name/i.test(ad)))
 return ads.flatMap(([,id,ad])=>{
  if(dedicated.has(id))return [] // Already tracked on their own project pages.
  const company=text(ad.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1])
  const values=text(ad).match(/is soliciting certified .+? Project Name (.+?) Bid Date & Time (\d{1,2}\/\d{1,2}\/20\d\d)(?: at [\d: ]+(?:[AP]M)?)? Location (.+?), CA$/i)
  if(!values)return []
  const [,title,when,site]=values
  return opportunity(ctx,title,company,locations(site),'https://dbejournal.com/index.php?show_ad='+id,localDate(when).date)
 })
}
function subnet(html,ctx){
 const list=rows(html).filter(a=>a.length===6&&a[0].includes('subnet_title'))
 requireShape(/SUBNet subcontracting opportunities/i.test(text(html))&&
  (list.length||/no (?:results|opportunities|records) (?:found|available)/i.test(text(html))))
 return list.flatMap(([item,when,,place,naics])=>{
  if(text(place)!=='California'||!/^23\d{4}\b/.test(text(naics)))return []
  const url=link(item,ctx.url)
  if(!url||!/^\/opportunity\/[a-z\d-]+$/.test(new URL(url).pathname))return []
  const title=text(item.match(/<a\b[^>]*>([\s\S]*?)<\/a>/i)?.[1])
  const company=text(item.match(/<span\b[^>]*class=["']subnet_business_name["'][^>]*>([\s\S]*?)<\/span>/i)?.[1])
  const body=text(item)
  const id=body.match(/(?:ad_adid|show_ad)=(\d+)\b/i)?.[1]
  if(dedicated.has(id))return []
  // Never locate a job from the bidder's name or address.
  const explicit=body.match(/\b(?:Project Location|Location|Place of Performance):\s*([^.;]{1,145})(?:, (?:CA|California))?(?:[.;]|$)/i)?.[1]
  const site=explicit||title.match(/\b(?:in|at|[-–,]) +([A-Za-z /]+), (?:CA|California)\b/i)?.[1]||''
  const city=locations(site.replace(/,\s*(Alameda|Contra Costa)(?: County)?(?:,\s*(?:California|CA))?$/i,''))
  if(!city)return []
  return opportunity(ctx,title,company,city,url,localDate(text(when)).date)
 })
}

// Only read the active table. A contractor's work location or the owning
// local district must identify the city. Never geolocate from the job title.
function leadTime(html,ctx){
 const isDiede=ctx.key==='diede'
 const header=isDiede?'Bid Date Bid Time Project Name Client Location Addenda Access':'Bid Due Date & Time Project Name Owner'
 const matches=[...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/ig)].filter(m=>text(m[0]).startsWith(header))
 const terms=text(html)
 const email=isDiede?'estimating@diedeconstruction.com':'bids@abidebuilders.com'
 const clause=isDiede?'submit your quotes at least one hour prior to the bid deadline':'Bids must be received no later than one-half hour prior to the closing time of the bid'
 requireShape(matches.length===1&&terms.includes(clause)&&terms.includes(email))
 const gap=isDiede?60:30
 const list=rows(matches[0][0]).filter(v=>v.length)
 const out=[]
 for(const cells of list){
  if(cells.length!==(isDiede?7:3))continue
  const v=cells.map(text)
  const [title,owner]=v.slice(isDiede?2:1)
  let place=isDiede?v[4]:owner.replace(/^City of /i,'').replace(/ (?:Unified School|Union High School|Elementary School|School) District$/i,'')
  if(!isDiede&&place===owner&&!/District$/i.test(owner))continue
  place=place.replace(/, (?:CA|California)$/i,'')
  const city=cityForBid(ctx.key,owner,title,place)
  if(!isDiede&&findCity(city?.split(' / ')[0])?.region!=='east'&&
    !/requests subcontractor bids.{0,190}for all projects listed on our current bid list/i.test(terms))continue
  if(!city||!title||!owner||
   closed.test(v.join(' '))||/\b(rfp|rfq|prequalification|budgets?|estimates?|tbd|hawaii|nevada|texas|indiana|georgia|virginia|ohio)\b/i.test(title+' '+owner))continue
  if(isDiede&&!/ \(PT\)$/.test(v[0]))continue
  const when=isDiede?v[0].replace(' (PT)','')+' '+v[1]:v[0].replace(/(\d{1,2})\s*([ap]m)$/i,(m,h,p,off)=>v[0][off-1]===':'?m:h+':00 '+p)
  if(!/^(?:[A-Za-z]+ \d{1,2}, 20\d\d |\d{1,2}\/\d{1,2}\/(?:20)?\d\d\s*@\s*)\d{1,2}:\d\d\s*[ap]m$/i.test(when))continue
  const prime=localDate(when).deadline
  const due=Date.parse(prime)-gap*60000
  if(!Number.isFinite(due)||due<=ctx.now||due>ctx.now+366*86400000||day(due)!==day(Date.parse(prime)))continue
  const note=ctx.agency+' asks for quotes at least '+gap+' minutes before the listed bid time. Confirm any addenda and eligibility with estimating.'
  const item=record(ctx,{uid:city+'|'+owner+'|'+title,title,city,stage:'Trade invitation',deadline:new Date(due).toISOString(),summary:note})
  if(ctx.key==='abide'&&owner==='Lodi Unified School District'&&/^Delta Sierra Middle School and Heritage Elementary School Bridge Portable Classroom$/i.test(title)){
   out.push({...item,deadline:'',listedDate:day(due),disputed:true,market:'valley',stage:'Check timing',
    summary:'The district addendum and contractor schedule conflict. Confirm the current close before pricing.'})
   continue
  }
  if(isDiede&&item)item.revisionCheck=reportedCount(ctx.url,v[5],ctx.now)
  const info=scheduleEvidence(ctx.key,title,city,prime)
  if(info)Object.assign(item,{corroborated:info.url,summary:info.summary,ref:info.ref})
  out.push({...item,invitation:true,pricingRule:{email,minutes:gap,prime},scopeClues:info?.scopeClues||scopes(title),market:findCity(city.split(' / ')[0])?.region,
   quoteBasis:'lead',rule:note,eligibility:info?.eligibility||'Verify addenda, exclusions, insurance and bond requirements with estimating.'})
 }
 return out.filter(r=>out.filter(other=>other.id===r.id).length===1)
}
// SBE's index is dated by publication. It proves the request is listed,
// never when pricing closes. Pair each ad with its own live bid documents.
function subBidIndex(html,ctx){
 const ads=rows(html).filter(r=>r.length===3&&/classifiedID=\d+/i.test(r[2]))
 requireShape(ads.length&&text(html).includes('Sub Bid Requests'))
 return ads.flatMap(([posted,region,anchor])=>{
  if(text(region)!=='CA')return []
  const url=link(anchor,ctx.url),title=text(anchor),published=localDate(text(posted)).date
  if(!url||!published||published>day(ctx.now)||closed.test(title))return []
  const key=url===feeds.find(s=>s.key==='wickterm').url&&/Wickman Development.*135-2505.*Brookside Cottages Emergency Sleeping Shelters/i.test(title)?shelter:
    url===feeds.find(s=>s.key==='rados2182').url&&/Steve P. Rados.*EBMUD.*Circle Regulator Replacement.*2182/i.test(title)?water:''
  if(!key)return []
  return [{...record(ctx,{uid:url,title,url}),joinTo:key,kind:'published',published,index:ctx.url}]
 })
}
function radosRequest(html,ctx){
 const s=text(visibleNotice(html))
 requireShape(s.includes('Spec No. 2182')&&s.includes('Steve P. Rados')&&s.includes('Circle Regulator Replacement'))
 if(closed.test(s)||!s.includes('requesting quotations')||!s.includes('bid@rados.com')||!s.includes('Lucy Gonzalez')||
   (s.match(/\bBid Date:/gi)||[]).length!==1||
   !s.includes('(714) 835-4612')||!s.includes('price quotes be provided at a reasonable time prior to the bid deadline'))return []
 const date=s.match(/Bid Date: (.*?) Email:/)?.[1]
 const deadline=date&&localDate(date).deadline
 if(deadline!=='2027-01-13T14:00:00-08:00'||Date.parse(deadline)<=ctx.now)return []
 return [{...record(ctx,{title:'EBMUD 2182',ref:'2182',deadline}),joinTo:water,kind:'confirmDistrict'}]
}
const shelter='ccc-ad169c40d6ccd0bc7f8d',shelterPrime='2027-01-13T14:00:00-08:00'
function shelterAd(html,ctx){
 if(ctx.now>=Date.parse(shelterPrime))return []
 const s=text(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' '))
 requireShape(/Brookside Cottages Emergency Sleeping Shelters/i.test(s)&&s.includes('135-2505')&&/Wickman Development/i.test(s))
 if(closed.test(s)||!s.includes('847H Brookside Drive, Richmond')||!s.includes('Jonathan Wickman'))return []
 const item=record(ctx,{title:'Brookside Cottages',ref:'135-2505',deadline:shelterPrime})
 if(!s.includes('will be accepting subcontractor bids')||!s.includes('Project Labor Agreement')||!s.includes('415-239-4500'))return []
 const year=s.match(/Bids Due: January 13, (202[67]) [–-] 2:00 PM/i)?.[1]
 if(!year||!s.includes('estimating@wickmandev.com')||!s.includes('email your bid proposal at least 4 hours before the deadline'))return []
 return [{...item,joinTo:shelter,kind:'term',year}]
}
// One solicitation, two publications. An inconsistent year allows a
// clarification only. All live evidence must agree to publish a cutoff.
function shelterRequest(records,requests){
 const matches=requests.filter(q=>q.joinTo===shelter)
 const notice=matches.find(q=>q.kind==='published'),term=matches.find(q=>q.kind==='term')
 const row=records.find(m=>m.id===shelter)
 if(!notice||!term||matches.length!==2||!row?.walkSheet||row.city!=='Richmond'||!row.title.includes('135-2505')||
    row.url!==feeds.find(f=>f.key==='bd2381').url||row.stale||row.disputed||row.disposition||row.addenda||
    notice.url!==term.url||row.deadline!==shelterPrime||term.deadline!==row.deadline)return
 const checkYear=term.year!=='2027'
 const quoteDeadline=checkYear?undefined:'2027-01-13T10:00:00-08:00'
 const entry={name:term.agency,person:'Jonathan Wickman',phone:'415-239-4500',email:'estimating@wickmandev.com',
  source:term.url,instructions:'https://www.constructionbidsource.com/ads/21255',publication:notice.index,
  primeSource:row.url,primeDeadline:row.deadline,walkSheet:row.walkSheet,
  checkYear,quoteDeadline,eligibility:'Check the project labor agreement, trade union rules and mandatory walk requirements.',
  note:checkYear?'The county lists January 13, 2027 at 2 PM Pacific. The contractor asks for four hours of review but prints 2026. Confirm the quote time directly.':'Email proposals at least four hours before the county deadline. Confirm eligibility and addenda with Wickman.'}
 row.tradeRequests=[...(row.tradeRequests||[]).filter(m=>m.source!==notice.url),entry]
}

function abQuotes(html,ctx){
 const s=text(visibleNotice(html)),rail=ctx.key==='abrail'
 const ref=rail?'57RR-112':'2182'
 requireShape(s.includes('Bid/Contract # '+ref+' Awarding Agency')&&/A\s*&\s*B Construction/i.test(s))
 const issuer=rail?/^Awarding Agency (?:BART|SAN FRANCISCO BAY AREA RAPID TRANSIT DISTRICT) (?:Project Location|Bid Date)\b/i:
  /^Awarding Agency (?:EBMUD|East Bay Municipal Utility District) (?:Project Location|Bid Date)\b/i
 const expected=rail?'DUBLIN / PLEASANTON ACCESS IMPROVEMENTS':metersTitle
 if(!s.includes(expected+' Bid/Contract # '+ref)||!issuer.test(s.slice(s.indexOf('Awarding Agency')))||
   (s.match(/\bBid\/Contract #/gi)||[]).length!==1||(s.match(/\b(?:noon|midnight|\d{1,2}(?::\d\d)?\s*[ap]\.?m\.?|\d{1,2}:\d\d)(?=\W|$)/gi)||[]).length!==2||
   closed.test(s)||/\b(?:extended|superseded|rescinded|disregard|revised|no longer|not accepting|do not submit|new bid date|addendum \d+)\b/i.test(s)||
   !/requests Subcontractor Quotes/i.test(s)||!/prior to 10:00 AM on the Bid Date(?:\.|$)/i.test(s)||!s.includes('bids@a-bconstruction.net')||!s.includes('Robert Rosas'))return []
 const bid=s.match(/Bid Date (\d\d\/\d\d\/\d{4}) at 14:00 Project Details/i)?.[1]
 if(!bid)return []
 const {deadline}=localDate(bid+' 10:00 AM')
 const primeDeadline=localDate(bid+' 2:00 PM').deadline
 if(!deadline||!primeDeadline||Date.parse(deadline)<=ctx.now)return []
 // The electrical takeoff note is specific to this prime's published list.
 // Do not infer a request from the agency's technical specifications alone.
 const meterElectrical=!rail&&/Crane\/Hoisting, Electrical, Fencing & Gates, Hot tap, Instrumentation & Controls,/i.test(s)
 return [{...record(ctx,{title:expected,ref,deadline}),joinTo:rail?station:water,primeDeadline,...(meterElectrical?{meterElectrical}: {})}]
}
function meterOpening(row,opening){
 const ms=Date.parse(opening)
 return Number.isFinite(ms)&&row?.id===water&&row.ref==='2182'&&row.url===district+'Current'&&
  !row.stale&&!row.disputed&&!row.disposition&&!row.addenda&&!row.revisionCheck?.conflict&&!row.detail?.failed&&
  (!row.listedDate||row.listedDate===day(ms))&&(!row.deadline||Date.parse(row.deadline)===ms)
}
// Con-Quest's fingerprinted notice has its own earlier cutoff. Never
// shift it along with a moved owner date or treat it as A&B's request.
function checkMeterAd(records,results){
 const ad=records.find(m=>m.id.startsWith('ads67991-')&&m.invitation&&m.ref==='EBMUD 2182')
 if(!ad)return
 const row=records.find(m=>m.id===water)
 const opening=localDate(conQuestOpening).deadline
 if(row?.listedDate&&meterOpening(row,opening)&&Date.parse(ad.deadline)<Date.parse(opening)&&
   results.some(r=>r.source?.ok&&r.source.name===row.source)){
  ad.corroborated=row.url
  return
 }
 ad.disputed=true
 ad.deadline=''
 ad.stage='Check timing'
 ad.rule=ad.summary='The current EBMUD opening could not be matched to the contractor’s notice. Confirm the schedule with Con-Quest before pricing.'
 delete ad.quoteEmail
 delete ad.corroborated
}
function poolQuotes(html,ctx){
 const s=text(html)
 const title='Miramonte High School Pool Repair Project - Phase 2'
 requireShape(s.includes('Giant Construction, Inc.')&&s.includes(title)&&s.includes('750 Moraga Way, Orinda'))
 if(closed.test(s.replace('subcontractors/vendors awarded work',''))||!s.includes('seeking certified and qualified DVBE subcontractors')||!s.includes('(510)972-8750')||!s.includes('BID DUE DATE: 01-05-2027 at 09:30 AM'))return []
 const deadline='2027-01-05T09:30:00-08:00'
 if(Date.parse(deadline)<=ctx.now)return []
 const row=record(ctx,{title,deadline,stage:'Trade invitation',summary:'DVBE subcontractor and supplier bids for pool access and locker room improvements. Contact the project manager to verify eligibility.'})
 // The other bidder's earlier quote window ends 90 minutes before this one.
 if(ctx.now>=Date.parse('2027-01-05T08:00:00-08:00'))return [{...row,invitation:true,people:[{role:'DVBE outreach · project manager',phone:'510-972-8750'}]}]
 return [{...row,joinTo:pool}]
}
export function mergeRequests(records,requests){
 shelterRequest(records,requests)
 for(const q of requests){
  if(q.joinTo===shelter||q.kind==='published')continue
  if(q.kind==='confirmDistrict'){
   const published=requests.find(p=>p.kind==='published'&&p.joinTo===water&&p.url===q.url)
   const row=records.find(r=>r.id===water&&r.ref==='2182'&&r.url===district+'Current')
   if(!published||!meterOpening(row,q.deadline))continue
   row.tradeRequests??=[]
   row.tradeRequests.push({name:q.agency,person:'Lucy Gonzalez',phone:'714-835-4612',email:'bid@rados.com',
    source:q.url,publication:published.index,primeSource:row.url,primeDeadline:q.deadline,confirmDistrict:true,
    note:'Rados asks for pricing early enough for evaluation. Confirm a cutoff with the estimator before submitting. The published time is the district deadline.'})
   continue
  }
  if(q.joinTo===plant){
   const row=records.find(r=>r.id===plant&&r.url===q.url&&r.city===q.city&&r.title===q.title&&r.estimatorList)
   if(!row||!row.deadline||row.deadline!==q.deadline||row.disputed||row.stale||row.disposition||row.addenda)continue
   row.estimate=q.estimate
   if(q.walk&&Date.parse(q.walk)<Date.parse(row.deadline))row.walk=q.walk
   row.tradeRequests=[{name:q.agency,person:'Danny Holdren',source:q.url,instructions:row.estimatorList,
    phone:'510-234-0926',email:'dannyh@overaa.com',primeDeadline:row.deadline,confirmOnly:true,
    eligibility:'Ask the estimator which trades are still open. Obtain the official contract documents directly from the City of Brentwood.',
    note:'The posted bid time is the prime schedule. Confirm when Overaa needs trade pricing.'+
      (row.walk?' The January 5 site conference at 2251 Elkins Way is optional.':'')}]
   continue
  }
  let row
  if(q.joinTo==='caltrans-match'){
   if(!q.id.startsWith('bcbay-')||!/^04-[0-9A-Z]{6}$/.test(q.contract)||!q.invitation||
      !q.url.startsWith('https://app.buildingconnected.com/public/5430e7be5cdc2e0300dd8cb7/projects/')||
      !q.deadline||!q.ref||q.disputed||q.stale||q.disposition||q.addenda)continue
   const code=new RegExp('\\b'+q.contract+'\\b','i')
   const eligible=records.filter(m=>m.id.startsWith('baycities-')&&m.url==='https://www.baycities.us/bid-room/'&&
    m.city===q.city&&code.test(m.title)&&code.test(q.title)&&!m.addenda)
   if(eligible.length!==1||requests.filter(v=>v.contract===q.contract).length!==1)continue
   row=eligible[0]
  }else row=records.find(m=>m.id===q.joinTo)
  if(!row||row.disputed||row.disposition||row.stale||!q.deadline)continue
  const entry={name:q.agency,quoteDeadline:q.deadline,source:q.url}
  if(q.joinTo===pool){
   if(!row.invitation||row.title!==q.title||row.city!=='Orinda'||row.deadline!=='2027-01-05T16:00:00.000Z')continue
   Object.assign(entry,{solicitation:true,phone:'510-972-8750',note:'DVBE subcontractors and suppliers. Giant lists 9:30 a.m. Pacific for its solicitation. Call the project manager to confirm eligibility and submission details. The district bid is separate.',primeSource:'https://www.noticeregistry.com/california/notice/bid-notice-orinda-1026989'})
  }else{
   if(q.joinTo===water){
    if(!row.listedDate||!meterOpening(row,q.primeDeadline))continue
    if(q.meterElectrical===true)entry.meterElectrical=true
   }else if(row.stage!=='Prime bid date'||!row.deadline||day(Date.parse(row.deadline))!==day(Date.parse(q.deadline))||Date.parse(q.deadline)>=Date.parse(row.deadline)||q.primeDeadline&&Date.parse(q.primeDeadline)!==Date.parse(row.deadline))continue
   Object.assign(entry,{primeDeadline:q.primeDeadline||row.deadline,primeSource:row.url})
   if(q.id.startsWith('bcbay-')){
    Object.assign(entry,{planRoom:true,email:'estimating@baycities.us',note:'Send trade and material pricing to Bay Cities by its plan room cutoff. Its public calendar gives the later prime deadline.'})
   }else{
    Object.assign(entry,{person:'Robert Rosas',email:'bids@a-bconstruction.net',phone:'510-999-6000',note:'Send pricing to the lead estimator before 10 a.m. Pacific on the bid date. Check the request for scope and bonding terms.'})
   }
  }
  row.tradeRequests??=[]
  if(!row.tradeRequests.some(r=>r.source===q.url))row.tradeRequests.push(entry)
  if(row.stage==='Prime bid date'&&entry.planRoom)row.summary='Prime bid schedule. The contractor requests trade prices earlier. See quote instructions for separate deadlines.'
 }
 return records
}
// Direct agency solicitation. The independent plan listing keeps its ID and
// its date-only status unless both county pages confirm this exact request.
const rockListing='idxala-d354a59c68657199d448'
const rockTitle='chip seal rock and trucking services'
function countyCalendar(html,ctx){
 const list=rows(html).filter(a=>a.length===4&&a[0].includes('/current-bid/?bidid='))
 requireShape(list.length&&/Current Contracting Opportunities/i.test(text(html)))
 const detail=feeds.find(f=>f.key==='agtrucking').url
 const found=list.filter(a=>link(a[0],ctx.url)===detail)
 if(found.length!==1)return []
 const [ref,title,date]=found[0].map(text)
 if(ref!=='RFQ #902822'||title.toLowerCase()!==rockTitle)return []
 const {deadline}=localDate(date)
 if(!deadline||Date.parse(deadline)<=ctx.now)return []
 return [{...record(ctx,{title,deadline,ref}),joinTo:rockListing,kind:'countyClock'}]
}
function countyQuote(html,ctx){
 const summary=text(html)
 requireShape(summary.includes('Contracting opportunity')&&summary.includes('Due Date/Time'))
 const clip=summary.split('Bid Number RFQ #902822 ')[1]?.split('BACK TO TOP')[0]
 if(!clip||closed.test(clip)||!clip.toLowerCase().startsWith(rockTitle+' category goods and services ')||
   /addendum|extension|revised|rescheduled|withdrawal/i.test(clip))return []
 const raw=clip.match(/Due Date\/Time (\d{2}\/\d{2}\/20\d\d \d{1,2}:\d\d [AP]M) Contact Person /)?.[1]
 if(!raw)return []
 const {deadline}=localDate(raw)
 if(!deadline||Date.parse(deadline)<=ctx.now)return []
 const contact=html.match(/>Contact Person<\/span>\s*<p>([\s\S]*?)<\/p>/i)?.[1]||''
 const person=text(contact.match(/<a\b[^>]*href="mailto:[^"]+"[^>]*>([^<>]+)<\/a>/i)?.[1])
 const email=contact.match(/href="mailto:([\w.-]+@acgov\.org)"/i)?.[1]
 const phone=text(contact.match(/href="tel:[^"]+"[^>]*>([()\d\s-]+)<\/a>/i)?.[1])
 const people=person&&email&&phone.replace(/\D/g,'').length===10?
  [{person,role:'County purchasing contact',email,phone,source:ctx.url}]:[]
 return [{...record(ctx,{title:rockTitle,deadline,ref:'902822'}),joinTo:rockListing,kind:'countyNotice',people}]
}
function applyCountyClock(records,input){
 const row=records.find(m=>m.id===rockListing&&m.title.toLowerCase()===rockTitle&&m.city==='Various Cities'&&
  m.url==='https://login.onlineplanservice.com/ca/projects/preview/chip-seal-rock-and-trucking-services-various-cities-8783062spoc')
 const only=kind=>{const list=input.filter(m=>m.joinTo===rockListing&&m.kind===kind);return list.length===1?list[0]:null}
 const clock=only('countyClock'),notice=only('countyNotice')
 if(!row||!clock||!notice||row.deadline||row.stale||row.disputed||clock.deadline!==notice.deadline||
   row.listedDate!==day(Date.parse(notice.deadline)))return
 Object.assign(row,{agency:notice.agency,stage:'County RFQ',ref:notice.ref,deadline:notice.deadline,people:notice.people,
   trade:'Hauling & trucking',agencySource:notice.url,documents:[{label:'County RFQ and buyer contact',url:notice.url},{label:'County bid calendar',url:clock.url}],
   summary:'Direct county request for chip seal rock and trucking services. Check the county notice for requirements and use the procurement portal for bid documents.'})
}
// Read the individual municipal notice, never a user-supplied link.
// A conflicting detail date holds the calendar until the next reconciliation.
async function cityDetails(records,feed,now,request,signal){
 const queue=records.slice(0,10)
 const title=s=>text(s).toLowerCase().replace(/[^a-z0-9]/g,'')
 for(const row of records.slice(10))row.detail={failed:true}
 await Promise.all(Array.from({length:2},async()=>{
  while(queue.length){
   const row=queue.shift(),ctx={...feed,now,url:row.url}
   const get=url=>read(url,request,AbortSignal.any([signal,AbortSignal.timeout(4800)]))
   try{
    const html=await get(row.url)
    const [file]=notice(html,ctx)
    if(!file||file.disposition||title(row.title)!==title(file.title)||Date.parse(file.deadline)!==Date.parse(row.deadline)){
     row.disputed=true
     continue
    }
    Object.assign(row,file,{market:row.market})
    const list=row.url.replace('/details/','/plan-holders/')
    if(row.documents.some(d=>d.url===list)){
     try{row.holders=holderList(await get(list),{...ctx,url:list})[0].holders}catch{row.holdersUnavailable=true}
    }
   }catch{row.detail={failed:true}}
  }
 }))
}
function countyIndex(html,ctx){
 const listing=rows(html).filter(a=>a.length===5&&a[0].includes('/ca/projects/preview/'))
 requireShape(/Construction projects filtered by county/i.test(text(html))&&listing.length)
 return listing.flatMap(([first,place,county,when,category])=>{
  const title=text(first),city=text(place),url=link(first,ctx.url),listedDate=localDate(text(when)).date
  if(!url||!title||!city||text(county)!==ctx.city||!listedDate||listedDate<day(ctx.now)||listedDate===day(ctx.now)&&!/sub.bids only/i.test(title)&&title.toLowerCase()!==rockTitle||closed.test(title)||
    /CUPCCAA|janitorial|custodial supplies|noise monitoring|disaster response|\b(?:UC Berkeley|EBMUD|BART)\b|Foothill HS APAC|Whitecotton Cottage|Miramonte High School Pool|African American Wellness Hub|Knightsen Wetland|Brookside Cottages|San Pablo Dam Road|Rooftop Chiller Replacement|HVAC Replacement 597|Sanitary Sewer Rehabilitation Phase 6|On-Call Construction Management Consulting Services \(2027|Non-Residential Meter Replacement|Secondary Sedimentation Basins Upgrades Project - Short/i.test(title))return []
  if(ctx.key.startsWith('reg')){
   const match=regionalListing(title,city,ctx.city,text(category))
   if(!match||!/^https:\/\/login\.onlineplanservice\.com\/ca\/projects\/preview\/[a-z0-9-]+$/i.test(url))return []
   const stage=match.tradeOnly&&/sub[- ]bids|trade bids only/i.test(title)?'Sub-bids only':'Date only'
   const summary=(match.tradeOnly?'Trade listing. ':'Construction listing. ')+ctx.city+' County. The index lists '+listedDate+' without a verified time. Confirm the current package, addenda and quote recipient before scheduling.'
   return [{...record(ctx,{uid:url,title,city,url,listedDate,stage,summary}),market:match.market}]
  }
  const stage=/sub.bids only/i.test(title)?'Sub-bids only':/\b(?:RFQ|RFP)\b/i.test(title)?'Proposal listing':'Date only'
  return [record(ctx,{uid:url,title,city,url,listedDate,stage,summary:'Listed date '+listedDate+'. No verified time. Confirm the current notice and submission instructions with the issuer.'})]
 })
}
function civic(raw,ctx){
 const html=raw.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/ig,' ')
 const body=text(html)
 requireShape(/open bids/i.test(body)&&/closed\/awarded\/cancelled|bid postings/i.test(body))
 // A contradictory empty state or partial list must not retire prior notices.
 const counts=[...html.matchAll(/<div\b[^>]*class=["']bidsHeader listHeader["'][^>]*>([\s\S]*?)<\/div>/ig)]
 const total=counts.reduce((sum,m)=>sum+Number(text(m[1]).match(/(\d+) bids?$/i)?.[1]),0)
 const origin=new URL(ctx.url).origin,seen=new Map()
 function posting(anchor,status){
  const url=link(anchor,ctx.url),title=text(anchor)
  requireShape(title&&/^\/bids\.aspx\?bidID=\d+$/i.test(url.slice(origin.length)))
  const id=url.toLowerCase(),previous=seen.get(id)
  if(previous){
   requireShape(previous.title===title&&previous.status===status)
   return []
  }
  seen.set(id,{title,status})
  if(/^(closed|cancell?ed|awarded|withdrawn)\b/i.test(status)||closed.test(title))return []
  const due=status.match(/^Open\s+(\d+\/\d+\/20\d\d(?:\s+\d+:\d\d\s*[ap]m)?)$/i)?.[1]
  const parsed=due&&localDate(due)
  requireShape(parsed?.date&&(!due.includes(':')||parsed.deadline))
  return [dated(ctx,{uid:url,title,url,summary:'City posting. Confirm the current documents and any addenda.'},due)]
 }
 // Some CivicPlus cities now group each notice in a responsive row. Only
 // read the labeled status panel, never dates mentioned in the description.
 const panels=html.split(/<div\b[^>]*\bclass=["'][^"']*\blistItemsRow\s+bid\b[^"']*["'][^>]*>/i).slice(1)
 if(/no open bid postings/i.test(body)){
  requireShape(/\bno open bid postings(?: at this time\.(?:\s|$)|\.?$)/i.test(body))
  requireShape(!panels.length&&total===0&&!/\bhref=["'][^"']*\bbidID=/i.test(html))
  return []
 }
 if(counts.length)requireShape(panels.length===total)
 if(panels.length)return panels.flatMap(panel=>{
  const anchor=panel.match(/<a\b[^>]*href=["'][^"']*\bbidID=\d+[^"']*["'][^>]*>[\s\S]*?<\/a>/i)?.[0]||''
  const status=panel.match(/<div\b[^>]*\bclass=["']bidStatus["'][^>]*>\s*<div\b[^>]*>([\s\S]*?)<\/div>\s*<div\b[^>]*>([\s\S]*?)<\/div>/i)
  requireShape(status&&/^Status:\s*Closes:$/i.test(text(status[1])))
  return posting(anchor,text(status[2]))
 })
 const list=rows(html).filter(a=>/bidID=/i.test(a[0]))
 requireShape(list.length)
 return list.flatMap(a=>{
  requireShape(a.length>=2)
  const anchor=a[0].match(/<a\b[^>]*bidID=\d+[^>]*>[\s\S]*?<\/a>/i)?.[0]||''
  return posting(anchor,text(a.at(-1)))
 })
}
function notice(html,ctx){
 const title=text(html.match(/<h1 class="project-name">([\s\S]*?)<\/h1>/i)?.[1])
 const status=text(html.match(/class="item status">[\s\S]*?<h3>([^<]+)<\/h3>/i)?.[1])
 const summary=text(html.match(/class="project-description">([\s\S]*?)<\/div>/)?.[1])
 const dates=Object.fromEntries(rows(html).filter(a=>a.length===2).map(a=>a.map(text)))
 const deadline=localDate(dates['Bid Date']||'').deadline
 const walk=localDate(dates['Prebid Date']||'').deadline
 requireShape(title&&status)
 const issued=closed.test(status+' '+title)
 if(!issued)requireShape(/accepting bids/i.test(status)&&deadline)
 if(!issued&&Date.parse(deadline)<=ctx.now)return []
 const links=[...html.matchAll(/<a\b[^>]*href="[^"]*\/projects\/\d+\/(plans|specs|addenda|plan-holders|bidding)\/[^"]+"[^>]*>/gi)]
 const documents=links.map(m=>({url:link(m[0],ctx.url),label:({plans:'Plans',specs:'Specifications',addenda:'Addenda','plan-holders':'Plan holders',bidding:'Submission portal'})[m[1]]})).filter(d=>d.label&&d.url)
 const contactSection=html.match(/class="item company-contacts">([\s\S]*?)<div class="item (?:location|documents)">/)?.[1]||''
 const person=text(contactSection.match(/class="contact">([^<]*)<\/div>/)?.[1])
 const email=contactSection.match(/mailto:([.\w+-]+@[.\w-]+\.[a-z]+)/i)?.[1]
 const people=[]
 if(person&&email&&!person.includes('@'))people.push({person,email})
 for(const m of person.matchAll(/([A-Z][\w'-]+ [A-Z][\w'-]+),\s*([.\w+-]+@[.\w-]+\.[a-z]+)/gi))people.push({person:m[1],email:m[2]})
 const full=text(html)
 if(ctx.key==='bd2388')for(const [person,email] of [['Diane Strassmaier','Diane.Strassmaier@pw.cccounty.us'],['Margaret Thorp','Margaret.Thorp@pw.cccounty.us'],['Bill Rowan','Bill.Rowan@6Dpmcm.com']]){
  if(full.toLowerCase().includes(email.toLowerCase()))people.push({person,email})
 }
 const estimate=full.match(/(?:engineer's (?:cost )?estimate:|estimated construction contract cost \(Base bid\) is)\s*(\$[\d,]+(?:\.\d\d)?)/i)?.[1]||''
 const item=record(ctx,{uid:ctx.url,title,summary,stage:issued?status:/^RF[QP]/.test(title)?'Proposal notice':'Bid notice',deadline:issued?'':deadline})
 const eligibility=/\bmandatory pre-bid/i.test(full)&&!/non[- ]mandatory pre-bid/i.test(full)?'Mandatory pre-bid meeting. Confirm attendance with the issuer.':''
 // A prebid field can be a virtual meeting, not the walk. Only label
 // special terms when the exact current notice still says so.
 let attendance='',visit=walk
 if(!issued&&ctx.key==='bd2376'&&walk==='2026-12-14T10:00:00-08:00'&&
   /virtual pre-bid meeting will be held on Monday, December 14, 2026 at 10:00 a\.m\./i.test(full)&&
   /site visit will be conducted on December 15, 2026, from 10am to 12pm/i.test(full)&&
   /attendance is recommended but not mandatory/i.test(full)){
  item.meeting=walk
  visit='2026-12-15T10:00:00-08:00'
  attendance='The virtual meeting and the following day’s site visit were optional. Review the latest drainage and paving revisions before pricing.'
 }
 if(!issued&&ctx.key==='bd2386'&&walk==='2027-01-07T10:00:00-08:00'&&
   /virtual non-mandatory pre-submittal meeting will be held via Microsoft Teams on January 7, 2027 at 10 a\.m\./i.test(full)){
  item.meeting=walk
  visit=''
  attendance='The pre-submittal meeting is optional and online. Use the county notice for registration. This RFQ is for construction management services.'
 }
 if(!issued&&ctx.key==='bd2388'&&walk==='2027-01-13T10:00:00-08:00'&&eligibility&&
   /January 13, 2027 at 10:00 a\.m\., at the project site, 151 Linus Pauling Drive/i.test(full)&&
   /previous bid walk in 2026 does not fulfill your obligation/i.test(full)){
  attendance='The 2026 walk does not count. Confirm who must attend the mandatory conference and inspection at 151 Linus Pauling Drive. Ask for equipment access and shutdown requirements.'
 }
 if(!issued&&ctx.key==='bd2388'){
  const match=[...full.matchAll(/All questions must be received no later than (\d{1,2}:\d{2}\s*[AP]M) on ([A-Za-z]+ \d{1,2}, 20\d\d)\./gi)]
  if(match.length===1){
   const questions=localDate(match[0][2]+' '+match[0][1]).deadline
   if(questions&&Date.parse(questions)<Date.parse(deadline))item.questions=questions
  }
 }
 if(!issued&&ctx.key==='bd2384'&&walk==='2027-01-12T10:00:00-08:00'&&eligibility&&
   /meet in the lobby/i.test(full)&&/Immediately following the pre-bid conference on January 12, 2027, there will be an in-person mandatory Job Site Visit at 597 CENTER AVENUE/i.test(full)){
  attendance='Meet in the lobby at 597 Center Avenue. The required job walk follows the mandatory conference. Confirm who must sign in before preparing an HVAC quote.'
 }
 if(ctx.key==='bd2381'&&html.includes('/preview/document/2381/26224')&&full.includes('Brookside_Emergency_Shelters_Bid_Sign-In.pdf')&&
    full.includes('December 18, 2026 at 10:00 a.m.')&&full.includes('847H Brookside Drive')){
  item.walkSheet='https://www.cccplanroom.com/preview/document/2381/26224'
  documents.push({url:item.walkSheet,label:'Mandatory walk sign-in'})
  // The body and the actual attendance sheet agree. The table says 2025.
  item.walkDiscrepancy=walk!=='2026-12-18T10:00:00-08:00'
  if(item.walkDiscrepancy)attendance='The pre-bid table and site visit instructions disagree. Check the mandatory walk sign-in sheet and confirm eligibility with the bidding prime before pricing.'
 }
 if(attendance)item.attendance=attendance
 if(!issued)item.attendanceChecked=true
 return [{...item,documents,people,estimate,walk:item.walkDiscrepancy?'':visit||'',eligibility,disposition:issued?status:''}]
}
function holderList(html,ctx){
 requireShape(/Plan Holders/i.test(html)&&html.includes('class="company"'))
 const holders=[],seen=new Set()
 const field=s=>text(s.match(/<strong>([^<]*)<\/strong>/i)?.[1])
 for(const fields of rows(html)){
  if(fields.length!==3)continue
  const name=field(fields[1]),person=field(fields[2])
  if(!name||!person||/exchange|bid ?(?:america|net|board|source)|construct ?connect|dodge data|reed construction|pwxpress|govguide|cmd group|contractor.?s association|sevenoutsource/i.test(name))continue
  const title=text(fields[2].match(/class="op-7[^"]*">([^<]+)<\/div>/)?.[1])
  const digits=(text(fields[2]).match(/Tel:\s*([()+\d. -]+)/)?.[1]||'').replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'')
  if(!/^[2-9]\d{9}$/.test(digits)||/^(\d)\1{9}$/.test(digits))continue
  const key=[name.toLowerCase().replace(/\W/g,''),person.toLowerCase(),digits].join('/')
  if(seen.has(key))continue
  seen.add(key)
  holders.push({name:clip(name,140),person:clip(person,100),title:clip(title,85),phone:digits.replace(/(\d{3})(\d{3})(\d{4})/,'$1-$2-$3'),source:ctx.url})
 }
 return [{...record(ctx,{title:'Plan holders',uid:ctx.url}),holders:holders.slice(0,150)}]
}

function planChanges(html,ctx){
 const revisionCheck=planRegister(html,ctx.url,ctx.now)
 return [{...record(ctx,{title:'Published addenda',uid:ctx.url}),addenda:revisionCheck.labels.join(', '),revisionCheck}]
}

// These are public owner-level deadlines. They must never be counted as trade cutoffs.
export function districtNotice(m,now){
 const hayward=m.title.match(/^RFP HUSD-Erate Cabling Group ([1-4])$/i)
 const oak=m.title==='RFQ/P Architectural Services - New School Construction at Elmhurst Middle School'
 const checked='2026-12-20'
 if(!m.id.startsWith('idxala-')||day(now)>'2026-12-26'||day(now)<checked)return m
 if(hayward&&m.city==='Hayward'&&m.listedDate==='2027-01-25'){
  const i=+hayward[1]
  const code='27.00'+(5+i)
  const sites=['Burbank and Stonebrae','Five elementary campuses','Brenkwitz','Ochoa and Helen Turner'][i-1]
  const source='https://www.husd.us/departments/purchasing/active-bids-proposals'
  return {...m,agency:'Hayward Unified School District',ref:code,stage:'Attendance required',trade:'Structured cabling',
   deadline:'2027-01-25T10:00:00-08:00',questions:'2027-01-11T10:00:00-08:00',reviewed:checked,
   walk:['2026-12-17T09:00:00','2026-12-17T12:00:00','2026-12-18T11:00:00','2026-12-18T09:00:00'][i-1]+'-08:00',
   eligibility:'Mandatory December walk has passed. Confirm eligibility with the district.',
   summary:'Structured cabling · '+sites+'. Sealed bids to Purchasing, 24411 Amador Street, Hayward. Check notice '+code+' for current terms.',
   people:[{person:'Purchasing · questions only',email:'vcoronado@husd.k12.ca.us',source}],
   documents:[{url:source,label:'District notices, manuals and addenda'}]}
 }
 if(oak&&m.city==='Oakland'&&m.listedDate==='2027-01-12'){
  const source='https://resources.finalsite.net/images/v1796396509/ousdorg/oshukqymgmdzvflts2xi/RFQ-PforArchitecturalServicesforElmhurstUnitedMiddleSchoolv18FINAL.pdf'
  return {...m,agency:'Oakland Unified School District',trade:'Professional services',stage:'Proposal notice',reviewed:checked,
   summary:'Elmhurst United Middle School · architectural services only. Submit electronically under the district RFQ/P instructions.',
   deadline:'2027-01-12T14:00:00-08:00',documents:[{url:source,label:'District RFQ/P and submission instructions'}],
   people:[['Colland Jang','colland.jang@ousd.org'],['Ramin Behrooz','ramin.behrooz@ousd.org'],['Linda Nieves','linda.nieves@ousd.org']].map(([person,email])=>({person,email,source}))}
 }
 return m
}
function housing(html,ctx){
 requireShape(/Properties in Development/.test(html))
 const results=[]
 for(const m of html.matchAll(/<a\b[^>]*href="https:\/\/www\.sahahomes\.org\/property\/[a-z0-9-]+\/"[^>]*>([\s\S]*?)<\/a>/gi)){
  const title=text(m[1].match(/<h3 class="h4">([\s\S]*?)<\/h3>/)?.[1])
  const city=text(m[1].match(/<li class="property-city">([^<]+)<\/li>/)?.[1])
  const url=link(m[0],ctx.url)
  if(!title||!city||locations(city)!==city||!url)continue
  const note=text(m[1].match(/<p class="line-clamp--4">([\s\S]*?)<\/p>/)?.[1])
  const count=note.match(/\b\d+ (?:affordable )?(?:apartments|homes|units)\b/i)?.[0]
  results.push(record(ctx,{uid:url,title,city,url,stage:'Developer listing',summary:'Multifamily development'+(count?' · '+count:'')+'. Check construction phase and purchasing status with the listed team.'}))
 }
 requireShape(results.length>0)
 return results
}
export function housingTeam(html,row){
 const section=html.split(/>\s*PROPERTY DETAILS\s*<|>\s*Property Details\s*</i)[1]||html
 const team=[]
 requireShape(text(html).includes(row.city)&&/tease-term-architect/.test(section))
 for(const m of section.matchAll(/<article class="tease-term tease-term-(architect|contractor) [^>]+>([^<]+)<\/article>/g)){
  const name=clip(text(m[2]),110)
  if(name)team.push({name,role:m[1]==='contractor'?'Listed contractor':'Architect'})
 }
 requireShape(team.length>0)
 return {team}
}

function alten(html,ctx){
 requireShape(/BID|DATE/i.test(html)&&/Alten Construction/i.test(html)&&/OWNER/.test(html))
 return rows(html).flatMap(fields=>{
  const [year,,raw,amount,owner]=fields.map(text)
  if(!/^(?:Feb\/Mar )?20\d\d$/.test(year)||+year.slice(-4)<+day(ctx.now).slice(0,4)||year.includes('/')&&day(ctx.now)>year.slice(-4)+'-03-31'||!raw?.includes('GMP Bid to Subcontractors')||!raw.includes('awarded to Alten Construction'))return []
  const city=({'City of Mill Valley':'Mill Valley','City of Petaluma':'Petaluma','Fremont Unified School District':'Fremont','Alameda Unified School District':'Alameda'})[owner]
  if(!city||closed.test(raw.split('This ')[0]))return []
  const title=raw.split('GMP Bid')[0].trim().replace(/ GMP$/,'')
  const item=record(ctx,{title,uid:title+owner,city,stage:'Trade forecast',summary:owner+' · '+year+' preliminary trade schedule. Confirm packages and invitations with Alten. No exact cutoff published.'})
  return [{...item,estimate:/^\$[\d.]+M$/.test(amount)?amount:'',documents:[{url:'https://www.altenconstruction.com/bid-room.html',label:'Contractor bid room and registration'}]}]
 })
}
export function capitalTeam(html,row){
 const heading=text(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1])
 const key=v=>v.toLowerCase().replace(/[^a-z0-9]/g,'')
 const parts=html.split(/<h3 class="title">\s*Project Team\s*<\/h3>/i)
 requireShape(heading&&key(heading)===key(row.title)&&parts.length===2)
 const section=parts[1].split(/<h[123]\b|field--node-field-strategic-plan-goal/)[0]
 const people=[]
 for(const piece of section.split('<h4 class="title">').slice(1)){
  const person=clip(text(piece.split('</h4>')[0]),100)
  const role=clip(text(piece.match(/<em>([^<]*)<\/em>/)?.[1]),110)
  const email=piece.match(/href="mailto:([\w.+-]+@[\w.-]+\.[a-z]+)"/i)?.[1]||''
  const phone=text(piece).match(/\(?[2-9]\d\d\)?[ .-]\d{3}[ .-]\d{4}/)?.[0]||''
  if(person&&(phone||email)&&!people.some(p=>p.person===person))people.push({person,role:role||'Listed project team',email,phone})
 }
 const body=html.split(/WHAT(?:&#039;|’)S HAPPENING<\/h2>/i)[1]?.split(/<h[23]\b|<!-- END CUSTOM TEMPLATE OUTPUT from '[^']*field--node--body/)[0]||''
 const docs=[...body.matchAll(/<a\b[^>]*href="[^"]+\.pdf[^"]*"[^>]*>([\s\S]*?)<\/a>/gi)].map(m=>({url:link(m[0],row.url),label:clip(text(m[1]),75)||'Project document'})).filter(d=>d.url).slice(0,10)
 return {people,documents:docs,scope:clip(text(body),500)}
}
export function listingCheck(body,row){
 const plain=text(body)
 const days=plain.match(/Key Project Details Status (.*?) Bid Date (.*?) Location (.*?) Project Type /i)
 requireShape(days&&plain.includes(row.title.replace(/…$/,''))&&days[3].includes(row.city))
 return {disputed:days[1]!=='Bidding'||localDate(days[2]).date!==row.listedDate,
  addenda:/Documents Addendum\b/.test(plain)?'Addendum listed · check the plan room':'',
  eligibility:/Pre-Bid Conference Scheduled/.test(plain)?'Pre-bid conference listed. Verify attendance rules.':''}
}
// Recheck the linked primary pages on a slower clock than the indexes.
// Each target must come from the same origin and expected path.
async function detailPages(list,prior,now,request,signal){
 const old=new Map(prior.map(r=>[r.url,r]))
 const queue=[]
 for(const row of list){
  const city=row.id.startsWith('berkplan-')&&/^https:\/\/berkeleyca\.gov\/your-government\/our-work\/capital-projects\/[\w-]+$/.test(row.url)
  const index=row.id.startsWith('idx')&&/^https:\/\/login\.onlineplanservice\.com\/ca\/projects\/preview\/[\w-]+$/.test(row.url)
  const developer=row.id.startsWith('saha-')&&/^https:\/\/www\.sahahomes\.org\/property\/[a-z0-9-]+\/$/.test(row.url)
  if(!city&&!index&&!developer)continue
  const last=old.get(row.url)
  const saved=!last?.stale&&last&&last.title===row.title&&last.listedDate===row.listedDate&&last.detail
  if(saved&&now-Date.parse(saved.at)<(city?12:3)*3600000&&!saved.failed){row.detail=city?{...saved,people:last.people,documents:last.documents,scope:last.summary}:saved;continue}
  queue.push({row,city:developer?'developer':city})
 }
 await Promise.all([true,false,'developer'].map(async type=>{
  const batch=queue.filter(q=>q.city===type).slice(0,100)
  await Promise.all(Array.from({length:4},async()=>{
   while(batch.length){
    const {row,city}=batch.shift()
    try{
     if(signal.aborted)throw Error()
     const body=await read(row.url,request,AbortSignal.any([signal,AbortSignal.timeout(6500)]))
     const extra=city==='developer'?housingTeam(body,row):city?capitalTeam(body,row):listingCheck(body,row)
     row.detail={...extra,at:new Date(now).toISOString()}
    }catch{row.detail={failed:true}}
   }
  }))
 }))
 for(const row of list){
  const d=row.detail
  if(row.id.startsWith('idx')&&d)exchangeReview(row,old.get(row.url),now)
  if(!d||d.failed)continue
  if(d.team)row.team=d.team
  if(d.people){
   row.people=d.people;row.documents=d.documents;row.detail={at:d.at}
   if(d.scope)row.summary=clip(d.scope,500)
  }else{
   if(d.disputed)row.disputed=true
   if(d.addenda)row.addenda=d.addenda
   if(d.eligibility)row.eligibility=d.eligibility
  }
 }
}

export function parseFeed(key,body,now=Date.now()) {
  const feed=feeds.find(x=>x.key===key);
  if(!feed)throw Error('Unknown source');
  const bytes=Buffer.isBuffer(body)?body:undefined
  const result=feed.parse(bytes?bytes.toString('utf8'):body,{...feed,now,localDate},bytes).filter(Boolean);
  return [...new Map(result.map(r=>[r.id,r])).values()];
}

async function read(url,request,signal) {
  const binary=/\.pdf$/i.test(url)||ucsfDocument(url)||url===norrisNotice
  const cityIndex=/\/bids\.aspx$/i.test(url)
  const headers={Accept:ucsfDocument(url)?'*/*':binary?'application/pdf':'text/html,application/json'};
  if(url.startsWith(alamedaBoard)||cityIndex)headers['User-Agent']='Terrivant/1.0 (+https://terrivant.com/signals)';
  const res=url===norrisNotice?await countyNotice(request,{signal,headers}):await request(url,{signal,redirect:'error',headers});
  if(!res.ok||cityIndex&&res.status!==200){
   const failure=Error('HTTP '+res.status)
   failure.hold=!!res.headers?.get?.('retry-after')
   await res.body?.cancel?.().catch(()=>{})
   throw failure
  }
  const chunks=[];let size=0;
  for await(const chunk of res.body){
    if((size+=chunk.length)>2500000) throw Error('Response too large');
    chunks.push(chunk);
  }
  return binary?Buffer.concat(chunks):Buffer.concat(chunks).toString('utf8');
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
function cityReader(request,now,signal,schedule,delayed=false){
  return municipalChecks({signal,schedule,delayed,
    read:(url,limit)=>read(url,request,limit),
    parse:(key,body)=>parseFeed(key,body,now)})
}
// One short recovery attempt for transient read errors only. A publisher's
// explicit denial, throttling, retry instructions or failed validation is final.
export async function sourceRead(url,request,signal,pause=0){
 const attempt=ms=>read(url,request,AbortSignal.any([signal,AbortSignal.timeout(ms)]))
 try{return await attempt(14500)}catch(e){
  const temporary=/^HTTP (408|502|503|504)$/.test(e.message)||e.name==='TimeoutError'||
    ['ETIMEDOUT','ECONNRESET','EAI_AGAIN','UND_ERR_SOCKET','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT'].includes(e.cause?.code)
  if(!temporary||e.hold||signal.aborted)throw e
  if(pause)await new Promise(resolve=>setTimeout(resolve,pause))
  signal.throwIfAborted()
  try{return await attempt(9000)}catch(last){
   if(last.name==='TimeoutError'||last.cause?.code==='UND_ERR_CONNECT_TIMEOUT')throw Error('Source timeout')
   throw last
  }
 }
}
async function poll(feed,now,request,signal,previous,index) {
  if(feed.key==='marinpermit')feed={...feed,url:marinIndex(now)}
  const {key,name,url}=feed;
  try {
    const source=key!=='oak'?url:oakland+'?'+new URLSearchParams({
      where:"USER_Sta_1 >= DATE '"+new Date(now-365*86400000).toISOString().slice(0,10)+"'",
      outFields:'USER_Recor,USER_Rec_1,USER_Statu,USER_Sta_1,USER_Addre',
      returnGeometry:'false',orderByFields:'USER_Sta_1 DESC',resultRecordCount:'500',f:'json'
    });
    const body=key==='alameda'?await read(source,request,signal):await index(source)
    let records=parseFeed(key,body,now)
    if(key==='dbeoutreach'||key==='sbeindex')records=await discoverBayAds({body,feed,records,now,previous,signal,read:(url,limit)=>read(url,request,limit),tradeNotice})
    if(key==='sfpermit')await sfTeams(records,url=>read(url,request,AbortSignal.any([signal,AbortSignal.timeout(9000)])))
    if(['davis','fairfield'].includes(key))await cityDetails(records,feed,now,request,signal)
    if(feed.parse===subnet){
      let page=body
      for(let i=1;page.includes('?state=CA&amp;page='+i+'"');i++){
        requireShape(i<=8)
        page=await read(url+'&page='+i,request,signal)
        records.push(...parseFeed(key,page,now))
      }
    }
    if(feed.parse===countyIndex){
      let page=body
      for(let i=2;page.includes('rel="next"');i++){
        requireShape(i<=6&&page.includes('href="?page='+i+'">Next'))
        page=await read(url+'?page='+i,request,signal)
        records.push(...parseFeed(key,page,now))
      }
    }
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
    const error=signal.aborted?'Source timeout':e.message==='Unconfirmed trade source'?'Source format changed or unavailable':/^(?:HTTP \d{3}|Source timeout|Source format changed or unavailable|Response too large)$/.test(e.message)?e.message:'Source unavailable';
    // Only a recently reviewed planning snapshot may bridge an unavailable
    // source on initial deployment. Preserve its timestamp and show the outage.
    if(Object.hasOwn(northSeed,key)&&!previous.some(r=>r.source===name)){
      const records=northSeed[key].flatMap(d=>{
        if(!(Date.parse(d.checkedAt)<=now&&now-Date.parse(d.checkedAt)<86400000))return []
        const row=northRecord({...feed,now},d,true)
        return row?[{...row,manualOnly:true,reviewedAt:d.checkedAt}]:[]
      })
      if(records.length)return {source:{name,url,ok:false,count:records.length,error:error+' · previous plan snapshot'},records}
    }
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
// A connection timeout can affect several cities on the same hosting
// service. A delayed retry checks only timed-out official sites. Each gets
// one request and a staggered start. Never retry an HTTP denial or a 429.
export function timedOutCities(sources){
 const timed=new Set(sources.filter(s=>!s.ok&&s.error==='Source timeout').map(s=>s.name))
 return feeds.filter(f=>f.parse===civic&&timed.has(f.name))
}
export async function retryCities(sources,{request=fetch,now=Date.now(),spacing=450,previous}={}){
 const schedule=municipalQueue(spacing)
 const municipal=cityReader(request,now,AbortSignal.timeout(32000),schedule,true)
 const results=await Promise.all(timedOutCities(sources).map(municipal))
 const records=results.flatMap(r=>r.records)
 // Restore issuer documents as well as the city listing. Otherwise a
 // successful retry would silently drop the last known register.
 if(previous&&records.length)await checkRevisions(records,previous,now,
   (url,limit)=>read(url,request,limit),AbortSignal.timeout(13000),localDate,schedule)
 return {sources:results.map(r=>r.source),records}
}
export async function monitor({request=fetch,now=Date.now(),timeoutMs=42000,previous=[]}={}) {
  const signal=AbortSignal.timeout(timeoutMs);
  const schedule=municipalQueue(request===fetch?450:0)
  const municipal=cityReader(request,now,signal,schedule)
  // Limit concurrent connections to each host. A slow host cannot stall others.
  const groups=new Map()
  for(const feed of feeds){
    const host=new URL(feed.url).host
    if(!groups.has(host))groups.set(host,[])
    groups.get(host).push(feed)
  }
  const byKey=new Map(),checks=[]
  await Promise.all([...groups.values()].map(async group=>{
    const queue=[...group],shared=new Map()
    // Multiple checks against one official register must see the same version.
    function index(url){
     if(shared.has(url))return shared.get(url)
     const body=sourceRead(url,request,signal,request===fetch?450:0)
     if(group.filter(f=>f.url===url).length>1)shared.set(url,body)
     return body
    }
    await Promise.all(Array.from({length:Math.min(queue.length,4)},async()=>{
      while(queue.length){
        const feed=queue.shift()
        const result=feed.parse===civic?municipal(feed):poll(feed,now,request,signal,previous,index)
        byKey.set(feed.key,await result)
      }
    }))
    // As soon as this issuer's indexes finish, use its remaining time for
    // document checks. A stalled unrelated board must not block the others.
    const input=group.flatMap(feed=>byKey.get(feed.key).records)
    // Keep a check in flight from mutating a bid while cross-board
    // invitations and agency records are still being joined.
    const rows=attachPlanDetails(input).map(row=>({...row}))
    const queueRead=group.some(f=>f.parse===civic)?schedule:undefined
    checks.push(checkRevisions(rows,previous,now,(url,limit)=>read(url,request,limit),signal,localDate,queueRead)
      .then(()=>rows.filter(r=>r.revisionCheck)))
  }))
  const results=feeds.map(x=>byKey.get(x.key))
  const out=assemble(results,now)
  const [,checked]=await Promise.all([
    detailPages(out.records,previous,now,request,signal),Promise.all(checks)
  ])
  // Joining a plan holder list creates a new object. Reattach the check by
  // board ID and exact URL, without replacing independently verified data.
  const revisions=new Map(checked.flat().map(r=>[r.id,r]))
  for(const row of out.records){
    const match=revisions.get(row.id)
    if(!match||match.url!==row.url)continue
    row.revisionCheck=match.revisionCheck
    if(row.revisionCheck.conflict)row.disputed=true
  }
  for(const r of out.records.filter(r=>r.developerURL)){
   const matched=out.records.find(d=>d.url===r.developerURL)
   if(matched?.team)r.team=matched.team
   if(matched)out.records=out.records.filter(d=>d!==matched)
  }
  return out
}
function attachPlanDetails(input){
  const pool=input.filter(x=>!x.joinTo)
  const holders=new Map(pool.filter(x=>x.holders&&!x.deadline).map(x=>[x.url.replace('/plan-holders/','/details/'),x.holders]))
  const all=pool.filter(m=>!m.holders||m.deadline).map(m=>holders.has(m.url)?{...m,holders:holders.get(m.url)}:m)
  const details=new Map(all.filter(m=>m.id.startsWith('bd')&&m.url.includes('cccplanroom.com')).map(m=>[m.url,m]))
  const register=all.find(m=>m.id.startsWith('ad2376-'))
  const addenda=register?.addenda
  return all.filter(m=>!m.id.startsWith('ad2376-')&&details.get(m.url)!==m).map(m=>{
    if(!m.id.startsWith('ccc-')||!details.has(m.url))return m
    const item=details.get(m.url)
    details.delete(m.url)
    const {people,documents,estimate,eligibility,walk,disposition}=item
    const disputed=!!(m.deadline&&Date.parse(m.deadline)!==Date.parse(item.deadline)&&!disposition)
    return {...m,people,documents,estimate,eligibility,walk,disposition,
      ...Object.fromEntries(['attendanceChecked','attendance','meeting','questions'].filter(k=>item[k]).map(k=>[k,item[k]])),
      ...(item.walkSheet?{walkSheet:item.walkSheet}:{}),
      ...(item.id.startsWith('bd2376-')&&addenda?{addenda}:{}),
      ...(item.id.startsWith('bd2376-')&&register?.revisionCheck?{revisionCheck:{...register.revisionCheck,url:m.url}}:{}),
      ...(disposition||disputed?{stage:disposition||'Dates disagree',deadline:'',disputed}:{} )}
  })
}
export function assemble(results,now=Date.now()){
  results=resolveBayCalendar(results)
  // The old solicitation still advertises the superseded January 5 price.
  // Never promote that legacy request after the earlier prime clock expires.
  const input=results.flatMap(x=>x.records).filter(r=>!(r.id.startsWith('dvbe-')&&r.deadline==='2027-01-05T09:30:00-08:00'))
  const unique=new Set()
  let records=attachPlanDetails(input).filter(m=>{
   if(!m.id.startsWith('reg'))return true
   const fingerprint=m.city.toLowerCase()+'|'+m.title.toLowerCase().replace(/[^a-z0-9]/g,'')
   if(unique.has(m.url)||unique.has(fingerprint))return false
   unique.add(m.url);unique.add(fingerprint)
   return true
  })
  // Same FLINT package, posted both in its plan room and a legal ad.
  // Keep the room as the canonical ID and hold conflicting times.
  const mill=records.find(r=>r.id.startsWith('bcflint-')&&r.city==='Mill Valley'&&/^Mill Valley Middle School - Phase 2$/i.test(r.title))
  const ad=records.find(r=>r.id.startsWith('adn1032553-'))
  if(mill&&ad){
    if(mill.deadline!==ad.deadline)mill.disputed=true
    else if(!mill.disputed)Object.assign(mill,{eligibility:ad.eligibility,rule:ad.rule,walk:ad.walk||mill.walk,corroborated:ad.url})
    records=records.filter(r=>r!==ad)
  }
  // A failed listing check must not fabricate a new opportunity for an already indexed job.
  // Reviewed project relationships preserve separate recipient deadlines.
  for(const r of records)if(r.invitation){
   if(r.city==='San Jose'&&/Coyote Percolation Dam/i.test(r.title))r.family='coyote-percolation-2'
   else if(r.city==='Burlingame'&&/treatment facility.*digester/i.test(r.title))r.family='burlingame-digesters'
   else if(r.city==='Stockton'&&/Van Buskirk Park Revitalization/i.test(r.title))r.family='van-buskirk'
   else if(r.city==='Mountain View'&&/simulator facility/i.test(r.title))r.family='moffett-simulator'
  }
  const developer=records.find(r=>r.url==='https://www.sahahomes.org/property/busd-workforce-housing/')
  const campus=records.find(r=>r.url==='https://berkeleyca.gov/your-government/our-work/capital-projects/berkeley-unified-school-district-busd-workforce-housing')
  if(developer&&campus)campus.developerURL=developer.url
  reconcileOwners(records,results,now)
  reconcileNorthTrades(records,results)
  records=reconcileBayRooms(records,results)
  records=reconcileBayAds(records,results,now)
  records=dedupeNorth(records)
  checkMeterAd(records,results)
  applyCountyClock(records,input)
  reconcileNorthContractors(records,results,now)
  records=reconcileUcsf(records,results,now)
  records=reconcileErickson(records,results,now)
  reconcileNorris(records,results,now)
  mergeRequests(records,input.filter(x=>x.joinTo&&x.joinTo!==rockListing))
  for(const m of records){
    const key=m.id===station?'abrail':m.id===water?'abwater':''
    if(key&&results.some(r=>r.source.name===feeds.find(f=>f.key===key).name&&r.source.ok))m.adChecked=true
  }
  return {sources:results.map(x=>x.source),records};
}
