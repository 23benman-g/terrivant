import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {randomBytes} from 'node:crypto'
import {installCatalog} from './fixture.mjs'

test('sign-in, one-time verification, trial, daily alert and unsubscribe on the custom domain',async t=>{
 const site='https://terrivant.com',from='Terrivant <alerts@terrivant.com>'
 const mail=[],rows=new Map(),email='estimator@example.invalid'
 let recipient=email
 const old={...process.env}
 t.after(()=>{for(const k of Object.keys(process.env))if(!(k in old))delete process.env[k];Object.assign(process.env,old)})
 Object.assign(process.env,{APP_URL:site,TV_SESSION:randomBytes(32).toString('hex'),ALERT_FROM:from,STRIPE_SECRET_KEY:'',
   RESEND_API_KEY:'re_local_fixture',SUPABASE_URL:'https://mock.invalid',SUPABASE_PUBLISHABLE_KEY:'demo',TV_DB_KEY:'demo'})
 let now=Date.parse('2026-12-21T15:12:00Z')
 t.mock.method(Date,'now',()=>now)
 rows.set('market/monitor',{revision:1,value:installCatalog(t,now)})
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   const b=JSON.parse(options.body)
   if(url==='https://api.resend.com/emails'){
     assert.equal(b.from,from)
     assert.deepEqual(b.to,[recipient])
     mail.push(b)
     return Response.json({id:'mocked'})
   }
   assert.equal(url,'https://mock.invalid/rest/v1/rpc/terrivant_store')
   const prev=rows.get(b.k)
   if(b.operation==='read')return Response.json(prev||{})
   assert.equal(b.operation,'write')
   if((prev?.revision??null)!==b.expected)return Response.json(false)
   rows.set(b.k,{value:b.v,revision:(prev?.revision||0)+1})
   return Response.json(true)
 })
 const {default:handler}=await import('../api/[action].js')
 const {stopLink}=await import('../lib/accounts.mjs')
 const {deliver}=await import('../lib/digest.mjs')
 let cookie=''
 async function call(path,body,origin=site,host='terrivant.com'){
   const req=Object.assign(Readable.from(body?[Buffer.from(JSON.stringify(body))]:[]),{url:path,method:body?'POST':'GET',
     headers:{host,cookie,origin,'content-type':'application/json','x-real-ip':'192.0.2.1'}})
   const res={setHeader(k,v){if(k==='Set-Cookie'){
     const part=v.split(';')[0]
     cookie=[...cookie.split('; ').filter(c=>c&&!c.startsWith(part.split('=')[0]+'=')),part].join('; ')
   }},end(s){this.data=s?.startsWith('{')?JSON.parse(s):s}}
   await handler(req,res)
   return [res.statusCode,res.data]
 }
 const selection={trade:'Striping',city:'Alamo'}
 const login=()=>call('/api/login',{email,...selection,returnTo:'https://other.invalid/'})
 const account=async()=>(await call('/api/account'))[1]
 const availability=data=>call('/api/availability',data)
 assert.equal((await availability())[0],403)
 assert.equal((await availability({enabled:true}))[0],403)
 const code=()=>new URL(mail.at(-1).text.split('\n').at(-1)).hash.slice(8)
 assert.equal((await call('/api/login',{email},'https://terrivant.vercel.app'))[0],403)
 assert.equal((await call('/api/login',{email},site,'other.invalid'))[0],403)
 for(const url of [site,'https://terrivant.vercel.app']){
   const host=new URL(url).hostname
   const [status,body]=await call('/api/passkey',{step:'login'},url,host)
   assert.equal(status,200)
   assert.equal(body.options.rpId,host)
 }
 cookie=''
 assert.equal((await login())[0],202)
 const signIn=mail[0]
 assert.equal(signIn.subject,'Sign in to Terrivant')
 assert.ok(signIn.text.includes(site+'/account#verify='))
 assert.doesNotMatch(signIn.text+signIn.html,/Striping|Alamo/)
 assert.ok(signIn.html.includes('src="'+site+'/assets/mail-logo.png?v=coastal2"'))
 assert.equal(signIn.html.match(/<a /g).length,1)
 assert.ok(signIn.html.includes('>Sign in to Terrivant</a>'))
 assert.ok(signIn.html.includes('works once and expires in 10&nbsp;minutes'))
 assert.ok(signIn.text.includes('works once and expires in 10 minutes'))
 assert.ok(!signIn.html.replace(/href="[^"]+"/g,'').includes(code()))
 assert.ok(!signIn.html.includes('Unsubscribe'))
 const button=()=>new URL(mail.at(-1).html.match(/href="([^"]+)"/)[1])
 assert.equal(button().href,signIn.text.split('\n').at(-1))
 assert.equal(button().origin,site)
 assert.equal(button().pathname,'/account')
 assert.equal(button().search,'')
 await login()
 assert.equal(mail.length,1)
 now+=600001
 assert.equal((await call('/api/verify',{code:code()}))[0],401)
 await login()
 const link=button().hash.slice(8)
 assert.equal(link,code())
 assert.deepEqual(await call('/api/verify',{code:link}),[200,{ok:true,...selection}])
 assert.deepEqual(rows.get('login/'+link.split('.')[0]).value,{expires:0})
 assert.equal((await call('/api/verify',{code:link}))[0],401)
 const a=await account(),owner=a.accountToken
 assert.ok(a.trialEligible&&!a.member&&owner)
 assert.deepEqual(await availability(),[200,{requested:false}])
 assert.equal((await availability({enabled:true}))[0],403)
 assert.equal((await availability({owner,enabled:'yes'}))[0],422)
 assert.deepEqual(await availability({owner,enabled:true,email:'other@example.invalid'}),[200,{requested:true}])
 assert.deepEqual(await availability({owner,enabled:true}),[200,{requested:true}])
 assert.deepEqual(await availability(),[200,{requested:true}])
 assert.deepEqual(rows.get('professional/requests').value,[{email,at:now}])
 assert.deepEqual(await account(),a)
 assert.equal(mail.length,2)
 const [publicStatus,preview]=await call('/api/work')
 assert.equal(publicStatus,200)
 assert.deepEqual(preview.rows.map(r=>r.id),[589,601])
 const trial={owner,confirm:true,reminder:true,email:'other@example.invalid',sample:true,...selection}
 assert.equal((await call('/api/trial',{owner,confirm:false}))[0],422)
 const [denied,reason]=await call('/api/trial',{...trial,city:'Fremont'})
 assert.equal(denied,409)
 assert.match(reason.error,/trial hasn.t started/i)
 assert.equal((await account()).trialEligible,true)
 assert.doesNotMatch(cookie,/__Host-tvtrial=/)
 assert.equal(mail.length,2)
 assert.equal((await call('/api/trial',trial))[0],200)
 assert.equal((await call('/api/trial',trial))[0],409)
 const active=await account()
 assert.equal(Date.parse(active.trialEnds),now+7*86400000)
 assert.equal(active.trialTrade,selection.trade)
 assert.equal(active.trialCity,selection.city)
 const [status,work]=await call('/api/work')
 assert.equal(status,200)
 assert.ok(work.trial&&!work.full)
 assert.equal(work.rows.length,10)
 assert.ok(work.total>work.rows.length)
 assert.deepEqual(work.rows.filter(r=>r.city===selection.city&&r.trades.includes(selection.trade)).map(r=>r.id).sort(),[700,701,702])
 const [,second]=await call('/api/work?trade=Electrical&city=Fremont')
 assert.deepEqual(second.rows.map(r=>r.id),work.rows.map(r=>r.id))
 const [mapStatus,map]=await call('/api/preview')
 assert.equal(mapStatus,200)
 assert.deepEqual(map.examples.map(r=>r.id),work.rows.map(r=>r.id))
 assert(!map.regions.some(r=>r.files))
 const [layerStatus,layers]=await call('/api/layers')
 assert.equal(layerStatus,200)
 assert.deepEqual(Object.keys(layers.trialById).sort(),work.rows.map(r=>String(r.id)).sort())
 assert.equal(layers.byId,undefined)
 assert.equal(Array.from(rows.entries()).find(([key])=>key.startsWith('trial/'))[1].value.reminderEmail,email)
 assert.equal((await call('/api/trial-reminders'))[0],401)
 assert.match(cookie,/__Host-tvtrial=/)
 for(const path of ['feed','workspace','explorer-js','requests'])
   assert.equal((await call('/api/'+path))[0],403,path)
 assert.equal((await call('/api/explorer'))[0],303)
 for(const path of ['shortlist','pursuit','flags'])
   assert.equal((await call('/api/'+path,{owner,id:589}))[0],403,path)
 assert.equal(mail.length,3)
 const welcome=mail[2]
 assert.equal(welcome.subject,'Welcome to Terrivant — your 7-day trial')
 assert.match(welcome.html,/Welcome to Terrivant/)
 assert.ok(welcome.html.includes(site+'/assets/mail-logo.png?v=coastal2'))
 for(const part of [welcome.text,welcome.html]){
   assert.ok(part.includes(site+'/find-work?view=all'))
   assert.ok(part.includes(site+'/account#filters'))
   assert.match(part,/December 28, 2026 at 7:22 AM PST/)
   assert.match(part,/won’t be charged/)
   assert.doesNotMatch(part,/verify=|Preview|unsubscribe|other@example/i)
 }
 assert.equal((await account()).alerts,null)
 assert.equal((await call('/api/alerts',{owner,enabled:true,city:'Oakland',trade:'Tile'}))[0],200)
 const pref=()=>Array.from(rows.entries()).find(([key])=>key.startsWith('alerts/'))[1].value
 const url=new URL(stopLink(pref().id))
 assert.equal(url.origin,site)
 const run=()=>deliver({accounts:[{...pref(),unsubscribe:url.href}],now,mark:async(_,day)=>{pref().lastDay=day},
   records:[{id:'local',city:'Oakland',title:'Tile replacement',trade:'Tile',stage:'Planning',url:'https://example.invalid/project',
     checkedAt:new Date(now).toISOString(),changedAt:new Date(now-1000).toISOString()}]})
 const limited=async trialRecords=>deliver({accounts:[{...pref(),unsubscribe:url.href,trial:true,trialRecords}],now,mark:async()=>true,
   records:[{id:'private',city:'Oakland',title:'Private tile work',trade:'Tile',stage:'Planning',url:'https://example.invalid/locked',checkedAt:new Date(now).toISOString(),changedAt:new Date(now-1000).toISOString()}]})
 assert.equal((await limited()).sent,0)
 assert.equal((await limited([])).sent,0)
 assert.equal((await run()).sent,1)
 assert.ok(mail.at(-1).text.includes(site+'/find-work'))
 assert.equal((await run()).sent,0)
 const stop=url.pathname+url.search
 assert.equal((await call(stop))[0],200)
 assert.equal(pref().enabled,true)
 assert.equal((await call(stop,{}))[0],200)
 assert.equal(pref().enabled,false)
 assert.deepEqual(await availability(),[200,{requested:true}])
 assert.deepEqual(await availability({owner,enabled:false}),[200,{requested:false}])
 assert.deepEqual(await availability(),[200,{requested:false}])
 assert.deepEqual(rows.get('professional/requests').value,[])
 assert.deepEqual(await availability({owner,enabled:true}),[200,{requested:true}])
 assert.equal(mail.length,4)
 assert.equal((await call('/api/logout',{}))[0],200)
 assert.match(cookie,/__Host-tvtrial=/)
 const {token}=await import('../lib/accounts.mjs')
 const fresh=()=>token({id:'another-account',email:'new@example.invalid'}).split(';')[0]
 cookie=cookie.split('; ').filter(c=>c.startsWith('__Host-tvtrial=')).concat(fresh()).join('; ')
 const other=await account()
 assert.equal(other.trialEligible,false)
 assert.equal(other.trialBlocked,true)
 assert.equal((await call('/api/trial',{...trial,owner:other.accountToken}))[0],409)
 assert.equal(mail.length,4)
 // A separate browser with a new mailbox can also start without any filters.
 const firstBrowser=cookie.split('; ')[0]
 cookie=''
 recipient='second@example.invalid'
 now+=12001
 assert.equal((await call('/api/login',{email:recipient,returnTo:'team'}))[0],202)
 assert.deepEqual(await call('/api/verify',{code:code()}),[200,{ok:true,returnTo:'team'}])
 const freshAccount=await account()
 assert.equal(freshAccount.trialEligible,true)
 assert.deepEqual(await availability(),[200,{requested:false}])
 assert.equal((await availability({owner,enabled:false}))[0],403)
 assert.deepEqual(await availability({owner:freshAccount.accountToken,enabled:true}),[200,{requested:true}])
 assert.deepEqual(await availability({owner:freshAccount.accountToken,enabled:false}),[200,{requested:false}])
 assert.deepEqual(rows.get('professional/requests').value.map(r=>r.email),[email])
 assert.equal((await call('/api/trial',{owner:freshAccount.accountToken,confirm:true}))[0],200)
 const noFilters=await account()
 assert.equal(noFilters.trialTrade,'')
 assert.equal(noFilters.trialCity,'')
 const [,all]=await call('/api/work')
 assert.equal(all.rows.length,10)
 assert.notDeepEqual(all.rows.map(r=>r.id),work.rows.map(r=>r.id))
 const trials=Array.from(rows.entries()).filter(([k])=>k.startsWith('trial/')).map(([,row])=>row.value)
 assert.equal(trials.length,2)
 assert.equal(trials.filter(t=>t.reminderEmail).length,1)
 assert.ok(trials.every(t=>t.picks.length===10))
 now+=30*86400000
 cookie=firstBrowser+'; '+fresh()
 assert.equal((await account()).trialEligible,true)
 assert.equal(mail.length,6)
})
