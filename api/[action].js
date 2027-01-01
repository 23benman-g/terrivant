import {workPayload} from '../lib/work-response.mjs'
import {networkPricing,withMemberNetwork} from '../lib/contractor-network.mjs'
import {northMap} from '../lib/north-map.mjs'
import {northCities} from '../public/markets.js'
import {submissions,withSubmissions} from '../lib/submissions.mjs'
import {notifyPriority} from '../lib/priority.mjs'
import {trialLimit,trialWork,trialAlerts,selectTrial,trialFit} from '../lib/trial.mjs'
import {feedChanges,versionOf} from '../lib/project-updates.mjs'
import {selectedEstimate,mapSchedule,mapUnavailable,withEstimateMount,withEstimateAssets} from '../lib/estimate-access.mjs'
import {quoteBriefs} from '../lib/quote-briefs.mjs'
import {tradeNotices} from '../lib/trade-notices.mjs'
import {availability} from '../lib/availability.mjs'
import {observe,acquisition} from '../lib/acquisition.mjs'
import {trialReminders} from '../lib/trial-reminder.mjs'
import {sendWelcome} from '../lib/welcome.mjs'
import {access,beginTrial} from '../lib/access.mjs'
import {inbox} from '../lib/inbox.mjs'
import {classify} from '../public/rank.js'
import {desk,pursuits} from '../lib/desk.mjs'
import {boardLinks} from '../lib/channel.mjs'
import {team} from '../lib/team.mjs'
import {passkey} from '../lib/passkeys.mjs'
import {guardBoard} from '../lib/research.mjs'
import {build,coverage,tradeCoverage,marketSummary,projects,layers,validSettings,reviewedAlerts} from '../lib/discovery.mjs'
import { read,write,db,mac,equal,prefs } from '../lib/store.mjs'
import { billing,billingReady,annualReady,testReceipt,sandboxReady,sandboxCheckout } from '../lib/billing.mjs'
import { deliver,digestDue,mailReady } from '../lib/digest.mjs'
import { waitUntil } from '@vercel/functions'
import { checkFreshness,inventory,active,reviewed,preview,refresh,signals,visible,initial } from '../lib/records.mjs'
import { sourceCount } from '../lib/monitor.mjs'
import { validProfile } from '../lib/profile.mjs'
import { origin,legacyOrigin,requestOrigin,gateway,random,cookie,session,token,allowed,entitlement,recentTrial,canClaim,trialCookie,verifyLaunch,login,verify,stopId,stopLink } from '../lib/accounts.mjs'
export const config={api:{bodyParser:false}}
const defaultProfile=()=>({name:'My workspace',company:'My company',trade:'General construction',role:'Estimator',digest:true,updates:true,eastBay:{saved:[],seen:[],pipe:{},notes:{},searches:[],due:{},pins:{},hidden:[]}})
const timeZone='America/Los_Angeles'
// The aggregate report is production-only. Its availability must never
// affect sign-in, billing, email preferences or access to project files.
function milestone(id,event,source){
 if(process.env.VERCEL_ENV!=='production')return
 try{waitUntil(observe({id,event,source,read,write,mac}).catch(()=>console.warn('Acquisition metric unavailable')))}
 catch{console.warn('Acquisition metric deferred')}
}
const onPayment=id=>milestone(id,'paid')
const short=v=>typeof v==='string'&&v.length<=90&&!/[<>\x00-\x1f]/.test(v)
const getRaw=async req=>{
 const chunks=[]
 let size=0
 for await(const chunk of req){if((size+=chunk.length)>1100000)throw RangeError();chunks.push(Buffer.from(chunk))}
 return Buffer.concat(chunks)
}
async function digest(urgent=false){
 const now=Date.now()
 const hour=new Intl.DateTimeFormat('en-US',{timeZone,hour:'2-digit',hourCycle:'h23'}).format(now)
 if(!mailReady()||!urgent&&hour!=='07')return {configured:mailReady(),sent:0}
 const accounts=[]
 for(const a of await prefs()){
  if(!(urgent?a.priority:digestDue(a,now))||!a.email)continue
  const {full,trial,picks}=await entitlement({id:a.id})
  if(full||trial)accounts.push({...a,trial,picks,unsubscribe:stopLink(a.id)})
 }
 const mark=async(id,lastDay)=>{
  const key='alerts/'+id,r=await read(key)
  if(r.value&&!await write(key,{...r.value,lastDay},r.revision))throw Error('Conflict')
 }
 const doc=await reviewed(),watch=await withSubmissions(guardBoard(visible(await signals(),true,now),doc),read,now)
 const updates=reviewedAlerts(inventory(),doc,watch,now)
 const rows=build(inventory(),doc,watch,true,now).rows
 if(urgent)return notifyPriority({accounts,rows,now,read,write,deliver})
 const allowedQuotes=new Set(rows.flatMap(r=>classify(r,now).quotes.map(q=>q.url)))
 const current=watch.records.filter(m=>!m.disputed&&!m.disposition&&(!m.invitation||allowedQuotes.has(m.url)))
 const records=[...current,...updates]
 for(const a of accounts)if(a.trial)a.trialRecords=trialAlerts(rows,records,a.picks)
 return deliver({accounts,now,records,mark,readPreference:async id=>(await read('alerts/'+id)).value})
}
export default async function handler(req,res){
 const send=(code,value,type='application/json; charset=utf-8')=>{
  res.statusCode=code;res.setHeader('Content-Type',type)
  res.end(type.startsWith('application/json')?JSON.stringify(value):value)
 }
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('Vercel-CDN-Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Referrer-Policy','no-referrer')
 const err=(code,error)=>send(code,{error})
 const redirect=loc=>{res.statusCode=303;res.setHeader('Location',loc);res.end()}
 try{
  const url=new URL(req.url,origin),action=req.query?.action||url.pathname.split('/').pop()
  const get=req.method==='GET',post=req.method==='POST'
  const user=session(req)
  if(action==='health'&&get){
   const snap=inventory(),n=active(snap.feed).length
   const obj=await read('market/monitor'),f=await reviewed()
   return send(200,{status:'ok',active:active(f).length,baseline:n,coverage:coverage(snap,f,await withSubmissions(guardBoard(visible(obj.value||initial(),true),f),read)),estimateExplorer:withEstimateMount(snap.js).includes('data-estimate-id='),revision:f.revision,monitorAt:obj.value?.at||null,monitorEdition:obj.value?.edition||1,municipalRetryAt:obj.value?.municipalRetryAt||null,monitorTrigger:obj.value?.trigger||null,healthy:obj.value?.sources.filter(s=>s.ok).length??null,scheduledSources:sourceCount,sandboxLastEvent:(await read('stripe-test/latest')).value?.receivedAt||null,email:mailReady(),billing:billingReady()})
  }
  if(['preview','signals','work','north-map','network'].includes(action)&&get){
   waitUntil(checkFreshness().catch(()=>console.warn('Background refresh did not complete')))
  }
  if(action==='north-map'&&get){
   const market=url.searchParams.get('market')||'north'
   if(!['north','peninsula','south','delta'].includes(market))return err(422,'Invalid area.')
   const trade=url.searchParams.get('trade')||''
   if(!short(trade))return err(422,'Invalid trade.')
   const [feed,source,{full}]=await Promise.all([reviewed(),signals(),entitlement(user)])
   const input=await withSubmissions(guardBoard(visible(source,true),feed),read)
   const catalog=build(inventory(),feed,input,true)
   return send(200,northMap(catalog.rows,{full:!!full,market,trade,at:input.at}))
  }
  if(action==='layers'&&get){
   const trade=url.searchParams.get('trade')||''
   if(!short(trade))return err(422,'Invalid trade.')
   const [doc,scope,monitor]=await Promise.all([reviewed(),entitlement(user),signals().catch(()=>null)])
   const watch=monitor?guardBoard(visible(monitor,true),doc):undefined
   return send(200,layers(inventory(),doc,Date.now(),trade,url.searchParams.get('exact')==='1',scope,watch))
  }
  if(action==='network'&&get){
   const [doc,monitor,{full,trial,picks}]=await Promise.all([reviewed(),signals(),entitlement(user)])
   const watch=guardBoard(visible(monitor,true),doc)
   const entitled=full||trial?build(inventory(),doc,watch,true):null
   const rows=full?entitled.rows:trial?trialWork(entitled,picks).rows:[]
   return send(200,{...networkPricing(watch,rows),access:full?'full':trial?'trial':'preview'})
  }
  if(action==='work'&&get){
   const snap=inventory()
   const [doc,rawWatch,{full,trial,picks,trialScope},prefs]=await Promise.all([reviewed(),signals(),entitlement(user),user?read('finder/'+user.id):{}])
   const sourceVersion=versionOf(rawWatch,doc)
   const accessKey=[sourceVersion,full?'full':trial?'trial':'public',user?mac('poll/'+user.id):'guest'].join('|')
   if(req.headers['x-terrivant-version']===accessKey&&!url.searchParams.has('estimate'))return send(200,{unchanged:true})
   const watch=await withSubmissions(guardBoard(visible(rawWatch,true),doc),read)
   const catalog=build(snap,doc,watch,true)
   const data=full?catalog:trial?trialWork(catalog,picks):build(snap,doc,watch,false)
   data.sourceVersion=accessKey
   if(trial&&trialScope)data.trialScope=trialScope
   if(url.searchParams.has('estimate')){
    const estimate=selectedEstimate(data,url.searchParams.get('estimate'))
    return estimate?send(200,estimate):err(404,'Project unavailable.')
   }
   if(!full&&!trial)data.publicNotices=tradeNotices(watch)
   data.marketSummary=marketSummary(catalog.rows)
   if(!full)data.quoteBriefs=quoteBriefs(watch)
   if(!full){
    // The list of choices is regional. The rows and history stay access-limited.
    data.trades=catalog.trades
    data.cities=catalog.cities
    data.regional=tradeCoverage(catalog.rows)
    data.marketQuoteCount=data.marketSummary.total.cutoffs
   }
   const workspace=full?(await read('workspace/'+user.id)).value:null
   const profile=workspace?.profile
   const payload=workPayload({...data,signed:!!user,owner:user?mac('finder/'+user.id):undefined,
    submissionsUnavailable:!!watch.submissionsUnavailable,manager:!!user?.owner,pursuits:pursuits(workspace),workspaceRevision:workspace?.revision||0,settings:prefs.value?.settings,version:prefs.value?.version||0,workspace:profile?.eastBay?.saved||[],due:profile?.eastBay?.due||{}},req.headers['accept-encoding'])
   res.setHeader('Vary','Accept-Encoding')
   res.setHeader('Content-Type','application/json; charset=utf-8')
   if(Buffer.isBuffer(payload))res.setHeader('Content-Encoding','gzip')
   res.statusCode=200
   return res.end(payload)
  }
  if(action==='preview'&&get){
   let feed,scope={},monitor
   try{[feed,scope,monitor]=await Promise.all([reviewed(),entitlement(user),signals().catch(()=>null)])}catch{feed=inventory().feed}
   const {full=false,trial=false}=scope
   const data=preview(feed,full,trial,scope.picks)
   // A monitor outage must leave map and free project access intact.
   data.quoteBriefs=[]
   if(monitor)try{
    const watch=guardBoard(visible(monitor,true),feed)
    data.quoteBriefs=quoteBriefs(watch)
    const work=build(inventory(),feed,watch,trial)
    mapSchedule(data,trial?trialWork(work,scope.picks):work)
   }catch{mapUnavailable(data);console.warn('Public quote examples unavailable')}
   else mapUnavailable(data)
   if(user){
    const [finder,workspace]=await Promise.all([read('finder/'+user.id),full?read('workspace/'+user.id):{}])
    // Trial bookmarks live in Find Work. Paid accounts also have workspace
    // bookmarks. Read both stores without silently changing either of them.
    const selected=new Set([...(finder.value?.settings?.saved||[]),...(workspace.value?.profile?.eastBay?.saved||[])].map(String))
    data.saved=data.examples.filter(p=>selected.has(String(p.id))).map(p=>p.ref)
    if(full)data.savedIds=(workspace.value?.profile?.eastBay?.saved||[]).map(String)
    data.owner=mac('finder/'+user.id)
    data.settings=finder.value?.settings
    data.version=finder.value?.version||0
   }
   return send(200,data)
  }
  if(action==='signals'&&get){
   let data
   try{data=await signals()}catch{data=initial();data.unavailable=true}
   const full=await allowed(user),result=guardBoard(visible(data,full),await reviewed())
   if(full){
    const snap=inventory(),ids=boardLinks(snap,projects(snap,await reviewed()),result)
    for(const r of [...result.records,...result.history])r.catalogId=ids[r.id]
   }
   delete result.catalogChecks
   delete result.fileChecks
   return send(200,{...result,unavailable:!!data.unavailable})
  }
  if(action==='start'&&get){
   if(requestOrigin(req)!==legacyOrigin)return redirect(legacyOrigin+'/api/start')
   const state=random()
   res.setHeader('Set-Cookie',cookie('state',state,600))
   return redirect(gateway+'/owner-launch?state='+state)
  }
  if(action==='return'&&get){
   if(!verifyLaunch(req,url))return redirect('/account?expired=1')
   res.setHeader('Set-Cookie',[cookie('state','',0),token({id:'owner',owner:true})])
   return redirect('/find-work')
  }
  if(['monitor','daily','priority','trial-reminders'].includes(action)){
   if(!get||!process.env.CRON_SECRET||!equal(req.headers.authorization,'Bearer '+process.env.CRON_SECRET))return err(401,'Scheduler only.')
   if(action==='trial-reminders'){
    const result=await trialReminders()
    return send(result.failed?503:200,result)
   }
   // The authenticated :13/:43 heartbeat follows :07/:37 scans. Retry only
   // timed-out municipal sources without delaying or invoking any mail job.
   if(action==='priority')waitUntil(checkFreshness({recoveryOnly:true}).catch(()=>console.warn('Municipal recheck deferred')))
   if(action==='daily'||action==='priority'){const stats=await digest(action==='priority');return send(stats.failed?503:200,stats)}
   const snap=await refresh(req.headers['user-agent']==='vercel-cron/1.0'?'scheduler':'manual'),ok=snap.sources.filter(s=>s.ok).length
   return send(ok?200:503,{at:snap.at,healthy:ok,total:snap.sources.length,count:snap.records.length})
  }
  if(action==='import'&&post){
   const at=req.headers['x-tv-time'],sig=req.headers['x-tv-mac']
   if(!process.env.TV_BRIDGE||!/^\d{13}$/.test(at)||Math.abs(Date.now()-Number(at))>120000)return err(401,'Signed feed required.')
   const raw=(await getRaw(req)).toString()
   if(!equal(mac('feed/'+at+'/'+raw,process.env.TV_BRIDGE),sig))return err(401,'Invalid source.')
   const doc=JSON.parse(raw),key='market/reviewed',prior=await read(key)
   if(!Number.isSafeInteger(doc.revision)||!Array.isArray(doc.rows)||!Array.isArray(doc.checks)||doc.rows.some(r=>!Number.isInteger(r.id)||!inventory().anchors[r.city]))return err(422,'Check feed.')
   if(doc.revision<(prior.value?.revision??inventory().feed.revision))return err(409,'Newer revision exists.')
   doc.estimateHistory=feedChanges(prior.value||inventory().feed,doc,new Date().toISOString())
   if(doc.revision!==prior.value?.revision&&!await write(key,doc,prior.revision))return err(409,'Concurrent update.')
   waitUntil(checkFreshness().catch(()=>console.warn('Review refresh did not complete')))
   return send(200,{revision:doc.revision,active:active(doc).length})
  }
  if(action==='stop'&&(get||post)){
   const id=stopId(url)
   if(!id)return err(400,'Check the unsubscribe link.')
   const page=message=>send(200,'<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Terrivant alerts</title><link rel="stylesheet" href="/pages.css"><main><h1>Terrivant alerts</h1>'+message+'</main></html>','text/html; charset=utf-8')
   if(get)return page('<form method="post"><button>Unsubscribe from project emails</button></form>')
   const key='alerts/'+id,prev=await read(key)
   if(prev.value&&!await write(key,{...prev.value,enabled:false,priority:false},prev.revision))return err(409,'Please retry.')
   return page('<p>Project briefs and priority emails are off.</p><a href="/account">Manage account</a>')
  }
  if(action==='sandbox-events'&&post){
   const receipt=testReceipt(await getRaw(req),req.headers['stripe-signature'])
   if(!receipt)return err(400,'Invalid sandbox event.')
   for(let i=0;i<3;i++){
    const key='stripe-test/latest',old=await read(key)
    if(old.value?.id===receipt.id||old.value?.created>receipt.created||await write(key,receipt,old.revision))return send(200,{received:true})
   }
   return err(503,'Retry delivery.')
  }
  if(action==='webhook'&&post)return await billing(req,res,{user:null,db,raw:await getRaw(req),onPayment})
  if(action==='acquisition'&&get)return await acquisition({user,read,send,err})
  if(!get&&(!['POST','PUT'].includes(req.method)||!req.headers.origin||req.headers.origin!==requestOrigin(req)||!req.headers['content-type']?.startsWith('application/json')))return err(403,'Open Terrivant and try again.')
  const raw=get?null:await getRaw(req),body=raw?.length?JSON.parse(raw.toString()):{}
  if(!body||typeof body!=='object'||Array.isArray(body))return err(400,'Invalid request.')
  if(action==='availability'&&(get||post)){
   return await availability({user,get,body,read,write,send,err,open:billingReady()&&mailReady(),onRequested:id=>milestone(id,'requested'),
    auth:()=>equal(body.owner,mac('finder/'+user.id))})
  }
  if(action==='submissions'&&(get||post)){
   if(raw?.length>7000||!body||typeof body!=='object')return err(422,'Invalid submission.')
   return await submissions({user,get,body,read,write,send,err,auth:()=>equal(body.owner,mac('finder/'+user.id)),
    options:async()=>{
     const snap=inventory(),list=build(snap,await reviewed(),{sources:[],records:[]},true)
     return {cities:[...new Set([...list.cities,...northCities])].sort(),trades:list.trades}
    }})
  }
  if(action==='invitations'&&(get||post)){
   if(raw?.length>12000)return err(413,'Invitation too long.')
   if(!body||typeof body!=='object')return err(422,'Invalid invitation.')
   return await inbox({user,body,get,read,write,send,err,auth:()=>equal(get?req.headers['x-invitation-owner']:body.owner,mac('finder/'+user.id))})
  }
  if(action==='passkey'&&post)return await passkey({req,res,user,body,read,write,mac,send,err})
  if(action==='finder'&&post){
   if(!user||!equal(body.owner,mac('finder/'+user.id)))return err(403,'Sign-in changed.')
   if(raw.length>128000||!validSettings(body.settings))return err(422,'Check the selected preferences.')
   const key='finder/'+user.id,r=await read(key),version=(r.value?.version||0)+1
   if(body.version!==version-1||!await write(key,{settings:body.settings,version},r.revision))return err(409,'Saved settings changed. Reload before editing.')
   return send(200,{version})
  }
  if(action==='team'&&(get||post)){
   if(!user)return err(401,'Please sign in first.')
   const full=await allowed(user)
   if(raw?.length>10000)return err(413,'Check the submitted details.')
   return await team({user,body,get,read,write,mac,send,err,full,allowed,projects:full?projects(inventory(),await reviewed()):[]})
  }
  if(action==='sandbox-checkout'&&post){
   if(!user?.owner||!sandboxReady())return err(403,'Owner sandbox unavailable.')
   return send(200,await sandboxCheckout(user,body.operation))
  }
  if(action==='login'&&post){
   const sent=await login(body.email,req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||req.socket?.remoteAddress,body)
   return sent?send(202,{ok:true}):err(503,'Check the email address or try again later.')
  }
  if(action==='verify'&&post){
   const account=await verify(body.code)
   if(!account)return err(401,'This link expired or has already been used.')
   const {context,...identity}=account
   milestone(identity.id,'verified',context?.source)
   res.setHeader('Set-Cookie',token(identity));return send(200,{ok:true,...context})
  }
  if(action==='logout'&&post){res.setHeader('Set-Cookie',cookie('session','',0));return send(200,{ok:true})}
  if(action==='trial-fit'&&get){
   if(!user?.email||user.passkey||user.owner)return err(403,'Sign in with a verified email.')
   const trade=url.searchParams.get('trade')||'',city=url.searchParams.get('city')||''
   if(!short(trade)||!short(city))return err(422,'Check your area and trade.')
   const [prior,billing]=await Promise.all([read('trial/'+user.id),db('billing_get',{user_id:user.id})])
   if(prior.value||billing?.subscription_id||access(billing,null).paid||!await canClaim(req,user))
    return err(409,'Reload to check trial eligibility.')
   const [doc,monitor]=await Promise.all([reviewed(),signals()])
   const watch=await withSubmissions(guardBoard(visible(monitor,true),doc),read)
   const work=build(inventory(),doc,watch,true)
   return send(200,trialFit(work.rows,trade,city))
  }
  if(action==='trial'&&post){
   if(!short(body?.trade??'')||!short(body?.city??''))return err(422,'Check your area and trade.')
   return await beginTrial({user,body,read,write,db,send,err,auth:()=>equal(body?.owner,mac('finder/'+user.id)),
     choose:async({trade,city})=>{
      const doc=await reviewed()
      const work=build(inventory(),doc,await withSubmissions(guardBoard(visible(await signals(),true),doc),read),true)
      return selectTrial(work.rows,trade,city)
     },
     claim:()=>canClaim(req,user,true),
     onStarted:trial=>{
      milestone(user.id,'trial')
      res.setHeader('Set-Cookie',trialCookie(trial.start))
      waitUntil(sendWelcome(trial).catch(()=>console.warn('Trial welcome delivery failed')))
     }})
  }
  if(action==='account'&&get){
   const sandbox=user?.owner&&process.env.TV_SANDBOX_CHECKOUT?JSON.parse(process.env.TV_SANDBOX_CHECKOUT):null
   const link=process.env.TV_SANDBOX_LINK
   const testURL=user?.owner&&link?.startsWith('https://buy.stripe.com/test_')?link:sandbox?.expires*1000>Date.now()&&['g','c'].some(s=>sandbox.url.startsWith('https://checkout.stripe.com/'+s+'/pay/cs_test_'))?sandbox.url:undefined
   const [row,trial,prefs]=await Promise.all([user?.email?db('billing_get',{user_id:user.id}):null,user?.email?read('trial/'+user.id):{},user?read('alerts/'+user.id):{}])
   const profile=prefs.value,rights=access(row,trial.value)
   const candidate=!!user?.email&&!rights.paid&&!rights.trialUsed&&!row?.subscription_id
   const trialBlocked=candidate&&!await canClaim(req,user)
   if(user?.email&&rights.trialEnds&&!recentTrial(req))res.setHeader('Set-Cookie',trialCookie(trial.value.start))
   const selection=rights.trialEnds?{trialTrade:trial.value.trade||'',trialCity:trial.value.city||''}:{}
   return send(200,{email:user?.email,passkey:!!user?.passkey,owner:!!user?.owner,sandboxKey:!!user?.owner&&sandboxReady(),testURL,
    testEvent:user?.owner?(await read("stripe-test/latest")).value?.type:undefined,...rights,...selection,
    member:!!user?.owner||rights.member,annual:annualReady(),accountToken:user?.email||user?.owner?mac('finder/'+user.id):undefined,
    trialLimit,trialBlocked,trialEligible:candidate&&!trialBlocked,billing:billingReady()&&mailReady(),mail:mailReady(),
    customer:!!row,portalAvailable:!!row&&billingReady(),
    alerts:profile?{enabled:profile.enabled,frequency:profile.frequency??'daily',priority:!!profile.priority,city:profile.city,trade:profile.trade}:null})
  }
  if(['checkout','portal','sync'].includes(action))return await billing(req,res,{user,db,raw,onPayment})
  const scope=await entitlement(user)
  if(action==='explorer'&&get&&!scope.full)return redirect(scope.trial?'/find-work?view=all&from=trial':'/account?access=1')
  if(!scope.full&&!(scope.trial&&action==='alerts'&&post))return err(user?403:401,'Professional access required.')
  if(action==='alerts'&&post){
   if(!equal(body?.owner,mac('finder/'+user.id)))return err(403,'Reload your account before editing alerts.')
   if(!short(body.city)||!short(body.trade)||typeof body.enabled!=='boolean'||((body.enabled||body.priority===true)&&(!mailReady()||!user.email)))return err(422,'A verified email and valid filters are required.')
   const key='alerts/'+user.id,prev=await read(key)
   const frequency=body.frequency===undefined?(prev.value?.frequency??'daily'):body.frequency
   if(!['daily','weekly'].includes(frequency))return err(422,'Choose daily or weekly alerts.')
   const next={id:user.id,email:user.email,city:body.city,trade:body.trade,enabled:body.enabled,frequency,priority:body.priority===true,
    since:prev.value?.priority&&prev.value.city===body.city&&prev.value.trade===body.trade?prev.value.since:Date.now(),lastDay:prev.value?.lastDay}
   return await write(key,next,prev.revision)?send(200,{ok:true}):err(409,'Reload to save your changes.')
  }
  if(['requests','pursuit'].includes(action)&&(get||post)){
   const available=async id=>{
    const snap=inventory(),doc=await reviewed()
    if(/^\d+$/.test(id))return projects(snap,doc).find(p=>p.id===Number(id))
    const watch=await withSubmissions(guardBoard(visible(await signals(),true),doc),read)
    const row=watch.records.find(r=>r.id===id)
    if(row&&boardLinks(snap,projects(snap,doc),watch)[id]==null)return {name:row.title}
   }
   return await desk({action,user,post,body,read,write,send,err,defaultProfile,available,auth:()=>equal(body.owner,mac('finder/'+user.id))})
  }
  if(action==='explorer'&&get)return send(200,withEstimateAssets(inventory().html),'text/html; charset=utf-8')
  if(action==='explorer-js'&&get)return send(200,withMemberNetwork(withEstimateMount(inventory().js)),'text/javascript; charset=utf-8')
  if(action==='shortlist'&&post){
   const {adding,id}=body
   if(!equal(body.owner,mac('finder/'+user.id)))return err(403,'Sign-in changed.')
   if(typeof adding!=='boolean'||!Number.isInteger(id)||!projects(inventory(),await reviewed()).some(p=>p.id===id))return err(422,'Project not available.')
   const key='workspace/'+user.id,record=await read(key)
   const value=record.value||{revision:0,profile:defaultProfile()}
   const list=new Set(value.profile.eastBay.saved)
   if(adding)list.add(id);else list.delete(id)
   const saved=Array.from(list)
   value.profile.eastBay.saved=saved
   const next={...value,revision:value.revision+1,profile:value.profile,updatedAt:new Date().toISOString()}
   if(!await write(key,next,record.revision))return err(409,'Workspace updated in another window.')
   return send(200,{saved,revision:next.revision})
  }
  if(action==='feed'&&get){
   const [doc,flags]=await Promise.all([reviewed(),read('flags/'+user.id)])
   return send(200,{...doc,flags:flags.value||{}})
  }
  if(action==='flags'&&post){
   const {id,category}=body,key='flags/'+user.id
   if(!Number.isInteger(id)||id<0||!(inventory().base[id]||(await reviewed()).rows.some(r=>r.id===id))||![null,'Project stage','Address or pin','Contact details','Funding or timing','Duplicate record','Broken source'].includes(category))return err(422,'Invalid flag.')
   const prev=await read(key),flags=prev.value||{}
   if(category===null)delete flags[id];else flags[id]={category,at:new Date().toISOString()}
   return await write(key,flags,prev.revision)?send(200,{flags,ok:true,revision:(await reviewed()).revision}):err(409,'Refresh first.')
  }
  if(action==='workspace'){
   const key='workspace/'+user.id,owner=mac(key),record=await read(key)
   const value=record.value||{revision:0,profile:defaultProfile()}
   if(get)return send(200,{...value,owner})
   if(req.method!=='PUT'||!equal(body.owner,owner))return err(403,'Sign-in changed.')
   if(raw.length>512000)return err(413,'Workspace too large.')
   if(!validProfile(body.profile))return err(422,'Check your saved changes.')
   if(value.revision!==body.revision)return err(409,'A newer version is available.')
   const opportunities={...value.opportunities}
   for(const id of Object.keys(opportunities))if(/^\d+$/.test(id)&&!(id in body.profile.eastBay.pipe))delete opportunities[id]
   const next={opportunities,revision:value.revision+1,profile:body.profile,updatedAt:new Date().toISOString()}
   return await write(key,next,record.revision)?send(200,next):err(409,'Another tab saved changes.')
  }
  return err(404,'Page not found.')
 }catch(e){
  if(e instanceof SyntaxError)return err(400,'Invalid request.')
  if(e instanceof RangeError)return err(413,'Request too large.')
  console.error('Terrivant operation failed',e.name,req.query?.action)
  return err(503,'Temporarily unavailable. Please retry.')
 }
}
